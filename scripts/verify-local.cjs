const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const requiredFiles = [
  'index.html',
  'build-info.json',
  'client-data.js',
  'nutrition.js',
  'nutrition-foods.json',
  'models/mobile_food_segmenter_v1.tflite',
  'firestore.rules',
  'scripts/test-firestore-rules.cjs'
];

function fail(message) {
  console.error(`Local release check failed: ${message}`);
  process.exit(1);
}

for (const file of requiredFiles) {
  if (!fs.existsSync(path.join(root, file))) fail(`missing ${file}`);
}

for (const file of ['package.json', 'manifest.json', 'firebase.json', 'nutrition-foods.json', 'build-info.json']) {
  try {
    JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  } catch (error) {
    fail(`invalid JSON in ${file}: ${error.message}`);
  }
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const coachUi = fs.readFileSync(path.join(root, 'coach-extras.js'), 'utf8');
const nutritionUi = fs.readFileSync(path.join(root, 'nutrition.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
for (const id of ['bp-ed-workout-format', 'bp-ed-wod-time-cap', 'bp-ed-wod-attempts', 'doc-category', 'doc-valid-until']) {
  if ((html.match(new RegExp(`id="${id}"`, 'g')) || []).length !== 1) fail(`expected one ${id} control in index.html`);
}
for (const marker of ['function bpPreviewMobileSession', 'id="nutrition-photo-confirmed"', 'questionnaire-consent-', 'function showQuestionnaireVersions']) {
  const source = marker.includes('nutrition-photo') ? nutritionUi : marker.includes('questionnaire') || marker.includes('showQuestionnaire') ? coachUi : fs.readFileSync(path.join(root, 'coach-baseprograms-editor.js'), 'utf8');
  if (!source.includes(marker)) fail(`missing feature marker ${marker}`);
}
if (!rules.includes('match /questionnaires/{questionnaireId}') || !rules.includes('questionnaireConsentSatisfied')) {
  fail('questionnaire security rules are missing');
}

const foodData = JSON.parse(fs.readFileSync(path.join(root, 'nutrition-foods.json'), 'utf8'));
if (!Array.isArray(foodData.items) || !foodData.items.length) fail('nutrition food table is empty');
const foodCodes = new Set();
for (const [index, item] of foodData.items.entries()) {
  if (!item.code || !item.name) fail(`nutrition item ${index} has no code or name`);
  if (foodCodes.has(String(item.code))) fail(`duplicate nutrition code ${item.code}`);
  foodCodes.add(String(item.code));
  for (const key of ['kcal', 'protein', 'carbs', 'fat']) {
    if (!Number.isFinite(Number(item[key])) || Number(item[key]) < 0) {
      fail(`nutrition item ${item.code} has an invalid ${key} value`);
    }
  }
}
const nutritionSource = fs.readFileSync(path.join(root, 'nutrition.js'), 'utf8');
const defaultsMatch = nutritionSource.match(/const NUTRITION_PHOTO_DEFAULT_CODES\s*=\s*(\{[\s\S]*?\n\});/);
if (!defaultsMatch) fail('photo model defaults are missing');
const photoDefaults = vm.runInNewContext(`(${defaultsMatch[1]})`);
for (const code of Object.values(photoDefaults)) {
  if (!foodCodes.has(String(code))) fail(`photo model default CIQUAL code ${code} is not in the food table`);
}
if (fs.statSync(path.join(root, 'models/mobile_food_segmenter_v1.tflite')).size < 1024 * 1024) {
  fail('bundled food segmentation model is unexpectedly small');
}

const scriptFiles = fs.readdirSync(root)
  .filter(file => /\.(?:js|cjs)$/.test(file))
  .map(file => path.join(root, file))
  .concat(fs.readdirSync(__dirname).filter(file => /\.(?:js|cjs)$/.test(file)).map(file => path.join(__dirname, file)));
for (const file of [...new Set(scriptFiles)]) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) fail(`${path.relative(root, file)}: ${result.stderr || result.stdout}`);
}

const assets = spawnSync(process.execPath, [path.join(__dirname, 'version-assets.cjs'), '--check'], {
  cwd: root,
  encoding: 'utf8'
});
if (assets.status !== 0) fail(assets.stderr || assets.stdout);
process.stdout.write(`Local release checks passed (${scriptFiles.length} scripts, ${foodCodes.size} CIQUAL rows).\n`);
process.stdout.write('Firestore emulator and real-photo validation still require separate manual tests.\n');
