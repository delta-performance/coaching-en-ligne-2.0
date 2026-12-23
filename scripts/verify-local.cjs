const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const requiredFiles = [
  'index.html',
  'nutrition-questionnaire-preview.html',
  'build-info.json',
  'client-data.js',
  'nutrition.js',
  'nutrition-mannequin-engine.js',
  'nutrition-mannequin-breast-data.js',
  'nutrition-mannequin-data.js',
  'three-r128.min.js',
  'THREE-LICENSE.txt',
  'NUTRITION-MANNEQUIN-ATTRIBUTION.md',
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
const nutritionContext = {
  window: { addEventListener() {}, _nutritionPhotoSuggestions: [] },
  document: {},
  console,
  h: value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])),
  currentUser: null,
  currentClient: null
};
vm.createContext(nutritionContext);
try {
  vm.runInContext(nutritionSource, nutritionContext, { timeout: 1000 });
  const profileChecks = vm.runInContext(`(() => {
    const base = { age: 32, sexForEquation: 'male', heightCm: 178, weightKg: 86, bodyFatPercent: 24,
      method: 'mifflin', activity: { neatLevel: 'moderate', sportHoursPerWeek: 3, sportMet: 6 } };
    const physique = nutritionPhysiqueTargetRange({ ...base, physiqueGoal: 'athletic' });
    const loss = nutritionCalculateProfile({ ...base, goalType: 'fatLoss', goalTargetWeightKg: 72, targetWeeks: 24 });
    const gain = nutritionCalculateProfile({ ...base, goalType: 'muscleGain', goalTargetWeightKg: 100, targetWeeks: 12 });
    const minor = nutritionCalculateProfile({ ...base, age: 17, goalType: 'fatLoss', goalTargetWeightKg: 72, targetWeeks: 24 });
    const fixedMethod = nutritionCalculateProfile({ ...base, method: 'mcdonald' });
    const missingSex = nutritionCalculateProfile({ ...base, sexForEquation: 'unspecified' });
    const mannequinLoss = nutritionProfileCompositionScenario({ ...base, physiqueGoal: 'athletic',
      goalType: 'fatLoss', goalTargetWeightKg: 72 });
    const mannequinGain = nutritionProfileCompositionScenario({ ...base, physiqueGoal: 'muscular',
      goalType: 'muscleGain', goalTargetWeightKg: 100, targetLeanGainKg: 2 });
    const silhouette = nutritionSilhouetteGeometry('female', 35);
    const wizard = nutritionProfileWizardMarkup({ ...base, age: 32, physiqueGoal: 'athletic',
      targetLeanGainKg: 0, goalType: 'fatLoss', goalTargetWeightKg: 72, targetWeeks: 24,
      activity: base.activity }, 'client');
    return { physique, loss, gain, minor, fixedMethod, missingSex, mannequinLoss, mannequinGain, silhouette, wizard };
  })()`, nutritionContext);
  if (!profileChecks.physique ||
      !(profileChecks.physique.minWeightKg <= profileChecks.physique.recommendedWeightKg &&
        profileChecks.physique.recommendedWeightKg <= profileChecks.physique.maxWeightKg)) {
    fail('physique target range is not ordered around its suggested weight');
  }
  if (!profileChecks.loss.targets ||
      profileChecks.loss.appliedDailyEnergyChangeKcal > profileChecks.loss.maximumLossDeficitKcal ||
      profileChecks.loss.maximumWeeklyLossKg > 86 * .0075 ||
      profileChecks.loss.minimumWeeksAtLossCap < 1) {
    fail('fat-loss estimate exceeds its conservative deficit or weekly-rate cap');
  }
  if (!profileChecks.gain.targets ||
      profileChecks.gain.appliedDailyEnergyChangeKcal > profileChecks.gain.maximumGainSurplusKcal ||
      profileChecks.gain.maximumGainSurplusKcal > profileChecks.gain.maintenanceKcal * .1 ||
      profileChecks.gain.maximumWeeklyGainKg > 86 * .0025) {
    fail('muscle-gain estimate exceeds its modest surplus or weekly-rate cap');
  }
  if (profileChecks.minor.targets) fail('minor profile should not receive automatic calorie targets');
  if (profileChecks.fixedMethod.method !== 'mifflin' || profileChecks.missingSex) {
    fail('questionnaire should use Mifflin automatically and require a male/female selection');
  }
  if (!profileChecks.silhouette.torso.includes('Z') || profileChecks.silhouette.female !== true) {
    fail('interactive silhouette geometry did not render a closed female model');
  }
  if (!profileChecks.mannequinLoss || profileChecks.mannequinLoss.fatToLoseKg < 0 ||
      profileChecks.mannequinLoss.targetBodyFatPercent < 4 ||
      !profileChecks.mannequinGain || profileChecks.mannequinGain.leanToGainKg <= 0) {
    fail('before/after composition scenario did not estimate fat and lean-mass changes');
  }
  if (Math.abs(profileChecks.mannequinLoss.currentFatMassKg - 20.64) > .01 ||
      Math.abs(profileChecks.mannequinLoss.currentLeanMassKg - 65.36) > .01 ||
      Math.abs(profileChecks.mannequinLoss.targetFatMassKg - 6.84) > .01) {
    fail('before/after scenario does not derive fat and lean mass from weight and body-fat percentage');
  }
  const mannequinEngine = fs.readFileSync(path.join(root, 'nutrition-mannequin-engine.js'), 'utf8');
  const mannequinData = fs.readFileSync(path.join(root, 'nutrition-mannequin-data.js'), 'utf8');
  if (!mannequinEngine.includes('createNutritionMannequinComparison') ||
      !mannequinData.includes('vertexCount: 13380') ||
      !mannequinEngine.includes('definitionScale') ||
      !mannequinEngine.includes('function bodyFactors(state)') ||
      !mannequinEngine.includes('fatMassIndex') ||
      !mannequinEngine.includes('correctedFFMI') ||
      !mannequinEngine.includes('setComparisonMode') ||
      !mannequinEngine.includes('const shapeMuscle = muscleMorph;') ||
      profileChecks.wizard.includes('nutrition-profile-muscle-volume') ||
      /volumeScale\s*=.*definition/.test(mannequinEngine) ||
      /definitionScale\s*=.*muscleScale/.test(mannequinEngine) ||
      !profileChecks.wizard.includes('nutrition-mannequin-mass-estimate') ||
      !profileChecks.wizard.includes('nutrition-mannequin-before-slot') ||
      !profileChecks.wizard.includes('nutrition-mannequin-after-slot')) {
    fail('MakeHuman 3D morph engine, shared body mesh, or fat-dependent definition model is missing');
  }
  const wizardSteps = (profileChecks.wizard.match(/data-profile-step=/g) || []).length;
  if (wizardSteps !== 15 || profileChecks.wizard.includes('nutrition-profile-method') ||
      (profileChecks.wizard.match(/name="nutrition-profile-sex"/g) || []).length !== 2) {
    fail('profile wizard should present fifteen question steps, two sex choices, and no formula selector');
  }
} catch (error) {
  fail(`nutrition profile calculations could not be verified: ${error.message}`);
}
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
