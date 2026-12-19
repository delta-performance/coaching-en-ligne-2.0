const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const checkOnly = process.argv.includes('--check');
const htmlFiles = ['index.html', 'tunnel.html', 'electron-auth-bridge.html', 'privacy.html'];
const trackedFiles = [...htmlFiles, 'manifest.json', 'pwa.js', 'sw.js'];
const originals = Object.fromEntries(
  trackedFiles.map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')])
);
const overrides = new Map();

function digest(value) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 12);
}

function localAssetPath(url) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(url)) return null;
  const pathname = decodeURIComponent(url.split(/[?#]/, 1)[0]);
  const absolute = path.resolve(root, pathname);
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..') return null;
  return absolute;
}

function contentFor(absolutePath) {
  const relative = path.relative(root, absolutePath);
  if (overrides.has(relative)) return overrides.get(relative);
  return fs.readFileSync(absolutePath);
}

function versionedUrl(url) {
  const absolutePath = localAssetPath(url);
  if (!absolutePath) return url;
  const pathname = url.split(/[?#]/, 1)[0];
  if (!/\.(?:css|js|json|png|jpe?g|webp|svg|ico)$/i.test(pathname)) return url;

  const hash = digest(contentFor(absolutePath));
  const query = url.includes('?') ? url.split('?')[1].split('#', 1)[0] : '';
  const fragment = url.includes('#') ? `#${url.split('#').slice(1).join('#')}` : '';
  const params = new URLSearchParams(query);
  params.set('v', hash);
  return `${pathname}?${params.toString()}${fragment}`;
}

function versionResourceTags(html) {
  return html.replace(/<(?:script|link|meta)\b[^>]*>/gi, tag =>
    tag.replace(/\b(src|href|content)=(["'])(.*?)\2/i, (match, attribute, quote, url) =>
      `${attribute}=${quote}${versionedUrl(url)}${quote}`
    )
  );
}

function versionManifest(manifestText) {
  const manifest = JSON.parse(manifestText);
  manifest.icons = (manifest.icons || []).map(icon => ({
    ...icon,
    src: versionedUrl(icon.src)
  }));
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function versionPwaIcon(pwaText) {
  return pwaText.replace(/src=(["'])apple-touch-icon\.png(?:\?[^"']*)?\1/g, (match, quote) =>
    `src=${quote}${versionedUrl('apple-touch-icon.png')}${quote}`
  );
}

function collectLocalAssets(text) {
  const urls = [];
  for (const match of text.matchAll(/<(?:script|link|meta)\b[^>]*?\b(?:src|href|content)=(["'])(.*?)\1/gi)) {
    if (/\.(?:css|js|json|png|jpe?g|webp|svg|ico)(?:[?#]|$)/i.test(match[2])) {
      urls.push(match[2]);
    }
  }
  return urls.map(localAssetPath).filter(Boolean);
}

let nextManifest = versionManifest(originals['manifest.json']);
overrides.set('manifest.json', nextManifest);

let nextPwa = versionPwaIcon(originals['pwa.js']);
overrides.set('pwa.js', nextPwa);

const nextHtml = {};
for (const file of htmlFiles) {
  nextHtml[file] = versionResourceTags(originals[file]);
  overrides.set(file, nextHtml[file]);
}

const resourcePaths = new Set([
  ...htmlFiles.flatMap(file => collectLocalAssets(nextHtml[file])),
  ...collectLocalAssets(nextManifest),
  localAssetPath('apple-touch-icon.png'),
  localAssetPath('build-info.json')
].filter(Boolean));
const resourceFingerprint = [...resourcePaths]
  .sort()
  .map(absolutePath => `${path.relative(root, absolutePath)}:${digest(contentFor(absolutePath))}`)
  .concat(htmlFiles.map(file => `${file}:${digest(nextHtml[file])}`))
  .join('\n');
const normalizedSw = originals['sw.js'].replace(
  /const CACHE = ['"][^'"]+['"];/,
  "const CACHE = 'delta-performance-<build-hash>';"
);
const cacheVersion = digest(`${resourceFingerprint}\n${normalizedSw}`);
const nextSw = originals['sw.js'].replace(
  /const CACHE = ['"][^'"]+['"];/,
  `const CACHE = 'delta-performance-${cacheVersion}';`
);
overrides.set('sw.js', nextSw);

const nextFiles = {
  ...nextHtml,
  'manifest.json': nextManifest,
  'pwa.js': nextPwa,
  'sw.js': nextSw
};
const changes = trackedFiles.filter(file => originals[file] !== nextFiles[file]);

if (checkOnly) {
  if (changes.length) {
    console.error(`Asset versions need updating: ${changes.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log(`Asset versions are current (service-worker cache: delta-performance-${cacheVersion}).`);
  }
} else {
  for (const file of changes) fs.writeFileSync(path.join(root, file), nextFiles[file]);
  console.log(`Versioned local assets; updated ${changes.length} file(s) (service-worker cache: delta-performance-${cacheVersion}).`);
}
