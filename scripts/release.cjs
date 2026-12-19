const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...options
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} s’est terminé avec le code ${result.status ?? 'inconnu'}.`);
  }
  return result;
}

function git(args, capture = false) {
  const result = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = capture ? result.stderr.trim() : '';
    throw new Error(detail || `git ${args.join(' ')} a échoué.`);
  }
  return capture ? result.stdout.trim() : '';
}

function commitPendingChanges() {
  git(['add', '-A']);
  const staged = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: root });
  if (staged.error) throw staged.error;
  if (staged.status === 0) {
    console.log('Aucun nouveau fichier à committer.');
    return;
  }
  if (staged.status !== 1) throw new Error('Impossible de vérifier les changements à committer.');

  const date = new Date().toISOString().slice(0, 10);
  git(['commit', '-m', `release: web et desktop ${date}`]);
}

function writeBuildInfo() {
  const info = { builtAt: new Date().toISOString() };
  fs.writeFileSync(path.join(root, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
  console.log(`Marqueur de publication créé : ${info.builtAt}`);
  return info.builtAt;
}

async function waitForPages(builtAt) {
  const url = `https://delta-performance.github.io/coaching-en-ligne-2.0/build-info.json?release=${encodeURIComponent(builtAt)}`;
  const deadline = Date.now() + 5 * 60 * 1000;

  console.log('Attente du déploiement GitHub Pages...');
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok && (await response.json()).builtAt === builtAt) {
        console.log('GitHub Pages sert bien cette révision.');
        return;
      }
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error('Le push a réussi, mais GitHub Pages n’a pas confirmé le déploiement après 5 minutes.');
}

async function publish() {
  console.log('Synchronisation des assets et vérifications locales...');
  const builtAt = writeBuildInfo();
  run('npm', ['run', 'version-assets']);
  run('npm', ['run', 'verify:local']);
  commitPendingChanges();

  console.log('Récupération des dernières modifications de main...');
  git(['fetch', 'origin', 'main:refs/remotes/origin/main']);

  const unmerged = git(['status', '--porcelain', '--untracked-files=all'], true)
    .split('\n')
    .some(line => /^(?:UU|AA|DD|AU|UA|DU|UD)/.test(line));
  if (unmerged) throw new Error('Des conflits Git doivent être résolus avant la publication.');

  const merge = spawnSync('git', ['merge', '--no-edit', 'origin/main'], {
    cwd: root,
    stdio: 'inherit'
  });
  if (merge.error) throw merge.error;
  if (merge.status !== 0) {
    throw new Error('La fusion de main a des conflits. Aucun push n’a été effectué.');
  }

  run('npm', ['run', 'version-assets']);
  run('npm', ['run', 'verify:local']);
  commitPendingChanges();

  const ancestry = spawnSync('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD'], { cwd: root });
  if (ancestry.error) throw ancestry.error;
  if (ancestry.status !== 0) {
    throw new Error('La version locale ne contient pas origin/main. Aucun push ne sera tenté.');
  }

  console.log('Construction de l’application Electron...');
  run('npm', ['run', 'build:desktop']);

  console.log('Publication de cette même révision sur GitHub Pages...');
  git(['push', 'origin', 'HEAD:main']);
  await waitForPages(builtAt);
  console.log('Release terminée : Electron est dans dist/ et le site est publié depuis main.');
}

publish().catch(error => {
  console.error(`Build/publication interrompu : ${error.message}`);
  process.exitCode = 1;
});
