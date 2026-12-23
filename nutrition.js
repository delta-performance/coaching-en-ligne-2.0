// ── JOURNAL NUTRITIONNEL CLIENT / COACH ───────────────────
let _clientNutritionEntries = [];
let _nutritionRecentEntries = [];
let _nutritionRecentClientId = null;
let _coachNutritionEntries = [];
let _nutritionEntrySource = 'manual';
let _nutritionTargets = {};
let _nutritionProfile = {};
let _nutritionProfileClientId = null;
let _nutritionClientCustomGoalValues = {};
let _coachNutritionPlan = null;
let _coachNutritionPlanClientId = null;
let _coachNutritionWeek = 1;
let _coachNutritionMealDraft = null;
let _coachNutritionMealDraftClientId = null;
let _nutritionFoodItems = null;
let _nutritionFoodItemsPromise = null;
let _nutritionFoodSearchResults = [];
let _nutritionFoodSearchIndex = -1;
let _nutritionFoodSearchRequest = 0;
let _nutritionMealDraftItems = [];
let _nutritionPlateDraft = [];
let _nutritionPlateDrag = null;
let _nutritionPlateSuppressClick = false;
let _nutritionMealFlowTemplates = [];
let _nutritionMealFlowMeal = 'snack';
let _nutritionMealFlowActive = false;
let _nutritionWeightHistory = [];
let _nutritionWeightHistoryClientId = null;
let _nutritionCoachReports = [];
let _nutritionClientPreference = {};
let _nutritionSegmenter = null;
let _nutritionSegmenterPromise = null;
let _nutritionBarcodeStream = null;
let _nutritionBarcodeFrame = 0;
let _nutritionBarcodeDetector = null;
let _nutritionZXingReader = null;
let _nutritionBarcodeLoopBusy = false;
let _nutritionBarcodeLastScanAt = 0;
let _nutritionBarcodeNativeFailures = 0;
let _nutritionMealPhotoUrl = '';
let _nutritionSpeechRecognition = null;
window._nutritionPhotoSuggestions = [];

const NUTRITION_SEGMENTER_SIZE = 513;
const NUTRITION_TFLITE_VERSION = '0.0.1-alpha.10';
const NUTRITION_TFLITE_BASE = `https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-tflite@${NUTRITION_TFLITE_VERSION}`;
const NUTRITION_ENTRY_MODES = [
  ['photo-ai', 'Photo · analyse par le coach'],
  ['foods', 'Aliments & codes-barres'],
  ['voice-ai', 'Dictée · estimation par le coach'],
  ['plate', 'Composition de l’assiette']
];
const NUTRITION_DRINKS = [
  ['water', 'Eau', 0, 0, 0, 0],
  ['soda', 'Soda sucré', 42, 0, 10.6, 0],
  ['soda-zero', 'Soda sans sucre', 1, 0, 0, 0],
  ['energy', 'Boisson énergisante', 45, 0, 11, 0],
  ['sport-drink', 'Boisson énergétique / isotonique', 25, 0, 6, 0],
  ['coffee', 'Café', 2, 0.1, 0, 0],
  ['tea', 'Thé / infusion', 1, 0, 0, 0],
  ['juice', 'Jus de fruits', 45, 0.5, 10, 0],
  ['milk', 'Lait', 64, 3.3, 4.8, 3.6],
  ['wine', 'Vin', 83, 0.1, 2.6, 0],
  ['beer', 'Bière', 43, 0.5, 3.6, 0],
  ['spirits', 'Alcool fort / cocktail', 220, 0, 0, 0]
];
const NUTRITION_FOOD_GROUPS = [
  null,
  { label: 'Légumes-feuilles', grams: 80, example: 'ex. salade, épinards' },
  { label: 'Légumes-tiges', grams: 100, example: 'ex. asperges, céleri' },
  { label: 'Légumes-racines', grams: 100, example: 'ex. carotte, betterave' },
  { label: 'Autres légumes', grams: 100, example: 'ex. courgette, tomate' },
  { label: 'Fruits', grams: 120, example: 'ex. pomme, banane' },
  { label: 'Viande', grams: 120, example: 'ex. boeuf, steak' },
  { label: 'Volaille', grams: 120, example: 'ex. poulet, dinde' },
  { label: 'Poisson / fruits de mer', grams: 120, example: 'ex. saumon, crevettes' },
  { label: 'Oeufs', grams: 60, example: 'ex. oeuf dur, omelette' },
  { label: 'Légumineuses / noix', grams: 100, example: 'ex. lentilles, pois chiches' },
  { label: 'Pain / produits céréaliers', grams: 60, example: 'ex. pain, baguette' },
  { label: 'Céréales / féculents', grams: 150, example: 'ex. riz, quinoa, semoule' },
  { label: 'Pâtes / nouilles', grams: 150, example: 'ex. pâtes cuites' },
  { label: 'Légumes féculents', grams: 150, example: 'ex. pomme de terre' },
  { label: 'Autres féculents', grams: 150, example: 'ex. céréales cuites' },
  { label: 'Soupe / plat mijoté', grams: 200, example: 'ex. soupe de légumes' },
  { label: 'Herbes / épices', grams: 3, example: 'ex. herbes, épices' },
  { label: 'Produits laitiers', grams: 125, example: 'ex. yaourt, fromage' },
  { label: 'Collation', grams: 60, example: 'à préciser' },
  { label: 'Dessert', grams: 100, example: 'ex. gâteau, glace' },
  { label: 'Boisson', grams: 200, example: 'à préciser' },
  { label: 'Sauce / huile', grams: 40, example: 'ex. sauce tomate, huile' },
  null,
  null,
  { label: 'Autre aliment', grams: 100, example: 'à préciser' }
];

const NUTRITION_PHOTO_DEFAULT_CODES = {
  12: '9104',
  14: '4003',
  22: '25525'
};

const NUTRITION_MEALS = [
  ['breakfast', 'Petit-déjeuner'],
  ['lunch', 'Déjeuner'],
  ['dinner', 'Dîner'],
  ['snack', 'Collation']
];

function nutritionLocalDate(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function nutritionClientId() {
  return currentUser?.isCoach ? currentClient?.id : (currentUser?.id || currentUser?.uid);
}

function nutritionActorId() {
  return currentUser?.uid || currentUser?.id || null;
}

function nutritionFormat(value) {
  return Number(value || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}

function nutritionTotals(entries) {
  return (entries || []).reduce((totals, entry) => {
    totals.kcal += Number(entry.calories) || 0;
    totals.protein += Number(entry.protein) || 0;
    totals.carbs += Number(entry.carbs) || 0;
    totals.fat += Number(entry.fat) || 0;
    return totals;
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

function nutritionTotalsMarkup(entries) {
  const totals = nutritionTotals(entries);
  return `<div class="grid-2" style="grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:.65rem">
    ${[
      ['Énergie', `${nutritionFormat(totals.kcal)} kcal`],
      ['Protéines', `${nutritionFormat(totals.protein)} g`],
      ['Glucides', `${nutritionFormat(totals.carbs)} g`],
      ['Lipides', `${nutritionFormat(totals.fat)} g`]
    ].map(([label, value]) => `<div class="card" style="padding:1rem">
      <div style="font-size:.62rem;color:var(--muted);font-weight:800;text-transform:uppercase;letter-spacing:.08em">${label}</div>
      <div style="font-family:'Barlow Condensed',sans-serif;font-size:1.35rem;font-weight:900;color:var(--gold);margin-top:.25rem">${value}</div>
    </div>`).join('')}
  </div>`;
}

function nutritionProgressMarkup(entries, targets) {
  const totals = nutritionTotals(entries);
  const goals = [
    ['Énergie', 'kcal', totals.kcal, 'kcal'],
    ['Protéines', 'protein', totals.protein, 'g'],
    ['Glucides', 'carbs', totals.carbs, 'g'],
    ['Lipides', 'fat', totals.fat, 'g']
  ].filter(([, key]) => Number(targets?.[key]) > 0);
  if (!goals.length) {
    if ((targets?.customGoals || []).some(goal => goal.name)) return '';
    return '<p style="font-size:.65rem;color:var(--muted);margin-top:.75rem">Aucun objectif quotidien défini par le coach pour le moment.</p>';
  }
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.65rem;margin-top:.8rem">
    ${goals.map(([label, key, actual, unit]) => {
      const target = Number(targets[key]);
      const percent = Math.min(100, Math.max(0, actual / target * 100));
      return `<div class="card" style="padding:.85rem">
        <div style="display:flex;justify-content:space-between;gap:.4rem;font-size:.62rem;color:var(--muted)">
          <span style="font-weight:800;text-transform:uppercase">${label}</span>
          <span>${nutritionFormat(actual)} / ${nutritionFormat(target)} ${unit}</span>
        </div>
        <div style="height:5px;background:var(--border);border-radius:99px;margin-top:.55rem;overflow:hidden">
          <div style="height:100%;width:${percent}%;background:var(--gold);border-radius:99px"></div>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function nutritionCustomGoalsInputMarkup(targets, values) {
  const goals = (targets?.customGoals || []).filter(goal => goal.name);
  if (!goals.length) return '';
  return `<section class="card" style="padding:.85rem;margin-top:.8rem">
    <h5 style="font-size:.68rem;font-weight:800;text-transform:uppercase;margin-bottom:.55rem">Autres objectifs du jour</h5>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.55rem">
      ${goals.map((goal, index) => `<label style="font-size:.62rem;color:var(--muted)">${h(goal.name)} · objectif ${nutritionFormat(goal.value)} ${h(goal.unit || '')}
        <input class="inp nutrition-custom-actual" data-goal-index="${index}" type="number" min="0" max="100000" step="any" value="${values?.[goal.name] ?? ''}" placeholder="Saisir le réalisé" style="margin-top:.25rem">
      </label>`).join('')}
    </div>
    <button type="button" class="btn btn-ghost btn-sm" onclick="nutritionSaveCustomGoals()" style="margin-top:.6rem">Enregistrer ces objectifs</button>
  </section>`;
}

function nutritionCustomGoalsProgressMarkup(targets, values) {
  const goals = (targets?.customGoals || []).filter(goal => goal.name);
  if (!goals.length) return '';
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.5rem;margin-top:.55rem">
    ${goals.map(goal => {
      const actual = values?.[goal.name];
      const target = Number(goal.value) || 0;
      const percent = Number.isFinite(Number(actual)) && target > 0 ? Math.min(100, Math.max(0, Number(actual) / target * 100)) : 0;
      return `<div class="card" style="padding:.65rem;font-size:.62rem">
        <strong style="text-transform:uppercase">${h(goal.name)}</strong>
        <div style="color:var(--muted);margin-top:.2rem">Objectif ${nutritionFormat(target)} ${h(goal.unit || '')} · réalisé ${actual == null ? '—' : `${nutritionFormat(actual)} ${h(goal.unit || '')}`}</div>
        <div style="height:4px;background:var(--border);border-radius:99px;margin-top:.4rem;overflow:hidden"><div style="height:100%;width:${percent}%;background:var(--gold)"></div></div>
      </div>`;
    }).join('')}
  </div>`;
}

function nutritionClientPlanMarkup(plan, date) {
  const guidance = plan?.guidance || {};
  const weekdayIndex = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
  const aiDay = plan?.aiMealSuggestions?.days?.[weekdayIndex];
  const hasGuidance = Object.values(guidance).some(value => String(value || '').trim());
  const activity = plan?.activity;
  const hasActivity = Boolean(activity?.neatLevel || activity?.sportHoursPerWeek);
  if (!hasGuidance && !aiDay && !hasActivity) return '';
  return `<section class="card" style="padding:1rem;margin-top:.85rem">
    <h4 style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;text-transform:uppercase">Repères & idées pour aujourd’hui</h4>
    ${hasActivity ? `<p style="font-size:.63rem;color:var(--muted);margin-top:.35rem">Repères estimés avec activité quotidienne (${h(activity.neatLevel || 'non renseignée')}), ${Number(activity.sportHoursPerWeek) || 0} h de sport / semaine${Number(activity.stepsPerDay) ? ` et environ ${nutritionFormat(activity.stepsPerDay)} pas / jour` : ''}. À ajuster avec ton coach.</p>` : ''}
    ${guidance.general ? `<p style="font-size:.7rem;color:var(--muted);margin-top:.35rem">${h(guidance.general).replace(/\n/g, '<br>')}</p>` : ''}
    ${NUTRITION_MEALS.map(([meal, label]) => {
      const advice = guidance[meal] || '';
      const suggestion = aiDay?.meals?.[meal] || '';
      if (!advice && !suggestion) return '';
      return `<div style="border-top:1px solid var(--border);padding:.5rem 0;margin-top:.4rem">
        <strong style="font-size:.65rem;text-transform:uppercase">${label}</strong>
        ${advice ? `<p style="font-size:.67rem;margin-top:.2rem"><span style="color:var(--gold);font-weight:800">CONSEIL</span> · ${h(advice).replace(/\n/g, '<br>')}</p>` : ''}
        ${suggestion ? `<p style="font-size:.67rem;margin-top:.2rem"><span style="color:#8ab4f8;font-weight:800">IDÉE REPAS</span> · ${h(suggestion).replace(/\n/g, '<br>')}</p>` : ''}
      </div>`;
    }).join('')}
    ${aiDay ? '<p style="font-size:.58rem;color:var(--muted);margin-top:.35rem">Les idées sont des suggestions à adapter à ta faim, tes préférences et ton quotidien.</p>' : ''}
  </section>`;
}

function nutritionMealLabel(meal) {
  return NUTRITION_MEALS.find(([key]) => key === meal)?.[1] || 'Collation';
}

function nutritionPortionLabel(size) {
  return ({ small: 'Petite', medium: 'Moyenne', large: 'Grande' })[size] || '';
}

function nutritionHungerLabel(level) {
  return ({ none: 'Pas du tout', some: 'Un peu', much: 'Beaucoup' })[level] || '';
}

function nutritionEntriesPath(clientId) {
  return window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries');
}

async function nutritionFetchTargets(clientId) {
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionTargets');
    const snapshot = await window.fdb.getDoc(ref);
    return snapshot.exists ? (snapshot.data() || {}) : {};
  } catch (error) {
    console.warn('Chargement des objectifs nutritionnels impossible', error);
    return {};
  }
}

async function nutritionFetchProfile(clientId) {
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionProfile');
    const snapshot = await window.fdb.getDoc(ref);
    if (!snapshot.exists) return {};
    const data = snapshot.data() || {};
    return { ...data, estimate: nutritionCalculateProfile(data) };
  } catch (error) {
    console.warn('Chargement du profil nutritionnel impossible', error);
    return {};
  }
}

async function nutritionFetchWeightHistory(clientId) {
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'weightHistory');
    const snapshot = await window.fdb.getDoc(ref);
    const entries = snapshot.exists ? snapshot.data()?.entries : [];
    return (Array.isArray(entries) ? entries : [])
      .filter(entry => entry?.date && Number.isFinite(Number(entry.weight)) && Number(entry.weight) > 0)
      .map(entry => ({
        date: String(entry.date),
        weight: Number(entry.weight),
        ...(Number.isFinite(Number(entry.bodyFat)) && Number(entry.bodyFat) > 0
          ? { bodyFat: Number(entry.bodyFat) } : {})
      }))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .slice(-200);
  } catch (error) {
    console.warn('Chargement de la courbe de poids impossible', error);
    return [];
  }
}

async function nutritionFetchClientPreference(clientId) {
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionPreference');
    const snapshot = await window.fdb.getDoc(ref);
    return snapshot.exists ? (snapshot.data() || {}) : {};
  } catch (error) {
    console.warn('Chargement du mode nutritionnel préféré impossible', error);
    return {};
  }
}

async function nutritionFetchDailyGoalValues(clientId, date) {
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', `nutritionDailyGoals_${date}`);
    const snapshot = await window.fdb.getDoc(ref);
    return snapshot.exists ? (snapshot.data()?.values || {}) : {};
  } catch (error) {
    console.warn('Chargement des objectifs quotidiens complémentaires impossible', error);
    return {};
  }
}

async function nutritionFetchPlan(clientId) {
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionPlan');
    const snapshot = await window.fdb.getDoc(ref);
    return snapshot.exists ? (snapshot.data() || {}) : {};
  } catch (error) {
    console.warn('Chargement du plan alimentaire impossible', error);
    return {};
  }
}

async function nutritionFetchEntries(clientId, startDate, endDate) {
  if (!clientId) return [];
  const query = nutritionEntriesPath(clientId)
    .where('date', '>=', startDate)
    .where('date', '<=', endDate);
  const snapshot = await window.fdb.getDocs(query);
  const entries = [];
  snapshot.forEach(doc => entries.push({ id: doc.id, ...doc.data() }));
  return entries.sort((a, b) =>
    String(a.date).localeCompare(String(b.date)) ||
    String(a.meal).localeCompare(String(b.meal)) ||
    String(a.createdAt).localeCompare(String(b.createdAt))
  );
}

function nutritionEntryMarkup(entry, editable) {
  const sourceLabel = entry.source === 'barcode' ? 'Code-barres'
    : entry.source === 'photo-estimate' ? 'Suggestion photo'
      : entry.source === 'voice-estimate' ? 'Estimation dictée'
        : entry.source === 'drink' ? 'Boisson'
          : entry.source === 'repeat' ? 'Repas repris'
          : 'Saisie manuelle';
  return `<article class="card" style="padding:1rem;margin-top:.6rem">
    <div style="display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;flex-wrap:wrap">
      <div style="min-width:0;flex:1">
        <strong style="font-family:'Barlow Condensed',sans-serif;font-size:1.1rem;font-weight:900;text-transform:uppercase">${h(entry.food || 'Aliment')}</strong>
        <div style="font-size:.68rem;color:var(--muted);margin-top:.2rem">${nutritionFormat(entry.grams)} ${h(entry.unit || 'g')} · ${sourceLabel}${entry.barcode ? ` · ${h(entry.barcode)}` : ''}</div>
        ${entry.portionSize || entry.hungerAfter ? `<div style="font-size:.58rem;color:var(--muted);margin-top:.15rem">Portion ${h(nutritionPortionLabel(entry.portionSize) || '—')} · faim après : ${h(nutritionHungerLabel(entry.hungerAfter) || '—')}</div>` : ''}
        <div style="font-size:.75rem;margin-top:.45rem">${nutritionFormat(entry.calories)} kcal <span style="color:var(--muted)">· P ${nutritionFormat(entry.protein)} g · G ${nutritionFormat(entry.carbs)} g · L ${nutritionFormat(entry.fat)} g</span></div>
      </div>
      ${editable ? `<div style="display:flex;gap:.4rem">
        <button class="btn btn-ghost btn-sm" onclick="nutritionEditEntry('${entry.id}')">Modifier</button>
        <button class="btn btn-danger btn-sm" onclick="nutritionDeleteEntry('${entry.id}')">Supprimer</button>
      </div>` : ''}
    </div>
  </article>`;
}

function nutritionGroupedEntriesMarkup(entries, editable) {
  if (!entries.length) {
    return '<div class="card" style="padding:2rem;text-align:center;color:var(--muted);font-style:italic;margin-top:1rem">Aucun aliment enregistré pour cette période.</div>';
  }
  const groups = new Map();
  entries.forEach(entry => {
    const key = `${entry.date}|${entry.meal}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });
  return Array.from(groups.entries()).map(([key, items]) => {
    const [date, meal] = key.split('|');
    const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'long', day: '2-digit', month: 'long'
    });
    return `<section style="margin-top:1.25rem">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:.75rem;flex-wrap:wrap">
        <h4 style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;text-transform:uppercase">${h(dateLabel)} · ${nutritionMealLabel(meal)}</h4>
        <span style="font-size:.68rem;color:var(--muted)">${nutritionFormat(nutritionTotals(items).kcal)} kcal</span>
      </div>
      ${items.map(entry => nutritionEntryMarkup(entry, editable)).join('')}
    </section>`;
  }).join('');
}

function renderClientNutrition() {
  const root = document.getElementById('client-nutrition-section');
  if (!root || (currentUser?.isCoach && !window._clientAppPreviewMode)) return;
  const date = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  root.innerHTML = `<div style="display:flex;flex-direction:column;gap:1rem">
    <div class="card" style="padding:1.25rem">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1rem">
        <div>
          <h3 style="font-family:'Barlow Condensed',sans-serif;font-size:1.55rem;font-weight:900;font-style:italic;text-transform:uppercase">MON JOURNAL ALIMENTAIRE</h3>
          <p style="font-size:.72rem;color:var(--muted);margin-top:.2rem">Choisis la façon la plus simple de décrire chaque repas. Ton coach règle les modes disponibles.</p>
        </div>
        <label style="font-size:.68rem;color:var(--muted)">Date
          <input id="nutrition-date" class="inp" type="date" value="${h(date)}" onchange="loadClientNutritionEntries()" style="margin-top:.3rem">
        </label>
      </div>
      <div id="nutrition-day-totals"></div>
      <div id="nutrition-profile-entry"></div>
      <div id="nutrition-profile-trend"></div>
      <div id="nutrition-day-progress"></div>
      <div id="nutrition-client-plan"></div>
    </div>

    <div id="nutrition-entry-mode-picker" class="nutrition-entry-mode-picker" role="group" aria-label="Mode de saisie du repas"></div>
    <div id="nutrition-active-meal-toolbar" class="nutrition-active-meal-toolbar hidden">
      <div><span class="mobile-eyebrow">AJOUTER AU REPAS</span><strong id="nutrition-active-meal-label">Repas</strong></div>
      <div><button type="button" class="btn btn-ghost btn-sm" onclick="nutritionReturnToMealFlow()">Changer de repas ou de mode</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('nutrition-drinks-card')?.scrollIntoView({behavior:'smooth',block:'center'})">Ajouter une boisson</button></div>
    </div>
    <div class="nutrition-meal-context">
      <label>Repas
        <select id="nutrition-meal" class="inp" style="margin-top:.3rem">${NUTRITION_MEALS.map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select>
      </label>
      <label>Taille de portion
        <select id="nutrition-portion-size" class="inp"><option value="small">Petite</option><option value="medium" selected>Moyenne</option><option value="large">Grande</option></select>
      </label>
      <label>Faim après le repas
        <select id="nutrition-hunger-after" class="inp"><option value="none">Pas du tout</option><option value="some" selected>Un peu</option><option value="much">Beaucoup</option></select>
      </label>
    </div>

    <section id="nutrition-mode-foods" class="card nutrition-entry-mode-panel" style="padding:1.25rem">
      <h4 style="font-family:'Barlow Condensed',sans-serif;font-size:1.1rem;font-weight:900;text-transform:uppercase;margin-bottom:.9rem">
        <span id="nutrition-form-title">Ajouter un ingrédient</span>
      </h4>
      <input id="nutrition-entry-id" type="hidden">
      <div class="grid-2" style="gap:.75rem">
        <label style="font-size:.68rem;color:var(--muted)">Ingrédient de base
          <input id="nutrition-food" class="inp" maxlength="120" placeholder="Ex. poulet, riz cru, pâte à pizza" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="nutrition-food-suggestions" aria-expanded="false" oninput="nutritionSearchFoodInput()" onkeydown="nutritionFoodSearchKeydown(event)" onblur="setTimeout(nutritionHideFoodSuggestions,150)" style="margin-top:.3rem">
          <span style="display:block;margin-top:.25rem;font-size:.58rem">Base Ciqual ANSES · choisis un aliment pour l’ajouter, puis saisis sa quantité.</span>
          <div id="nutrition-food-suggestions" class="nutrition-food-suggestions hidden" role="listbox" aria-label="Aliments correspondants"></div>
          <span id="nutrition-food-search-status" class="nutrition-food-search-status" role="status" aria-live="polite"></span>
        </label>
      </div>
      <div style="display:flex;gap:.55rem;align-items:flex-end;flex-wrap:wrap;margin-top:.8rem">
        <label style="font-size:.68rem;color:var(--muted);flex:1;min-width:150px">Code-barres
          <input id="nutrition-barcode" class="inp" inputmode="numeric" autocomplete="off" placeholder="Saisir le code" style="margin-top:.3rem">
        </label>
        <button class="btn btn-ghost btn-sm" type="button" onclick="nutritionLookupBarcode()">Rechercher</button>
        <button class="btn btn-ghost btn-sm" type="button" onclick="nutritionStartBarcodeScanner()">Scanner</button>
        <button class="btn btn-ghost btn-sm" type="button" onclick="document.getElementById('nutrition-barcode-photo').click()">Photo du code</button>
        <input id="nutrition-barcode-photo" type="file" accept="image/*" capture="environment" class="hidden" onchange="nutritionDecodeBarcodePhoto(this.files?.[0])">
      </div>
      <p style="font-size:.62rem;color:var(--muted);margin-top:.35rem">Catalogue Open Food Facts. Si le produit est absent, renseigne les valeurs de l’étiquette ci-dessous.</p>

      <details id="nutrition-manual-values" class="nutrition-manual-values">
        <summary>Produit absent ? Ajouter les valeurs de l’étiquette</summary>
        <div class="nutrition-manual-fields">
          <label>Quantité (g)<input id="nutrition-grams" class="inp" type="number" min="0.1" max="10000" step="1" value="100" oninput="nutritionUpdatePreview()"></label>
          <label>kcal / 100 g<input id="nutrition-kcal-100" class="inp" type="number" min="0" max="1000" step="0.1" oninput="nutritionUpdatePreview()"></label>
          <label>Protéines / 100 g<input id="nutrition-protein-100" class="inp" type="number" min="0" max="100" step="0.1" oninput="nutritionUpdatePreview()"></label>
          <label>Glucides / 100 g<input id="nutrition-carbs-100" class="inp" type="number" min="0" max="100" step="0.1" oninput="nutritionUpdatePreview()"></label>
          <label>Lipides / 100 g<input id="nutrition-fat-100" class="inp" type="number" min="0" max="100" step="0.1" oninput="nutritionUpdatePreview()"></label>
        </div>
        <div id="nutrition-entry-preview">Renseigne les valeurs de l’étiquette pour calculer la portion.</div>
        <button id="nutrition-add-current-button" class="btn btn-ghost btn-sm" type="button" onclick="nutritionAddCurrentFoodToMeal()">Ajouter cet aliment au repas</button>
      </details>

      <section id="nutrition-meal-draft" class="nutrition-meal-draft" aria-label="Repas en cours">
        <header><div><h5>Repas en cours</h5><p id="nutrition-meal-draft-count">Choisis un aliment pour commencer.</p></div>
          <button id="nutrition-clear-meal-draft" class="btn btn-ghost btn-sm hidden" type="button" onclick="nutritionClearMealDraft()">Vider</button>
        </header>
        <div id="nutrition-meal-draft-list"></div>
        <div id="nutrition-meal-draft-total" class="nutrition-meal-draft-total"></div>
        <button id="nutrition-save-meal-button" class="btn btn-primary" type="button" onclick="nutritionSaveMealDraft()" disabled>Enregistrer le repas</button>
      </section>
      <div style="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem">
        <button id="nutrition-save-button" class="btn btn-primary hidden" type="button" onclick="nutritionSaveEntry()">Enregistrer les changements</button>
        <button id="nutrition-cancel-edit" class="btn btn-ghost hidden" type="button" onclick="nutritionResetForm()">Annuler la modification</button>
      </div>
    </section>

    <section id="nutrition-mode-photo-ai" class="card nutrition-entry-mode-panel hidden" style="padding:1.25rem">
      <span class="mobile-eyebrow">PHOTO · VALIDATION COACH</span>
      <h4>Une photo pour ce repas</h4>
      <p class="nutrition-mode-copy">L’IA n’analyse pas la photo côté client. Elle est transmise et conservée dans le suivi jusqu’à validation par ton coach, puis retirée de la demande. Une seule photo est gardée par repas et par date; ajoute les aliments oubliés dans le mode Aliments.</p>
      <label class="nutrition-photo-drop">Prendre ou choisir une photo
        <input id="nutrition-coach-meal-photo" type="file" accept="image/*" capture="environment" onchange="nutritionSubmitMealPhoto(this.files?.[0])">
      </label>
      <div id="nutrition-meal-report-status" class="nutrition-report-status" role="status" aria-live="polite"></div>
    </section>

    <section id="nutrition-mode-voice-ai" class="card nutrition-entry-mode-panel hidden" style="padding:1.25rem">
      <span class="mobile-eyebrow">DICTÉE · ESTIMATION COACH</span>
      <h4>Raconte ton repas</h4>
      <p class="nutrition-mode-copy">Dicte ou écris ce que tu as mangé, sans chercher la précision parfaite. Ton coach fera l’estimation avec l’IA puis la vérifiera.</p>
      <div class="nutrition-voice-row"><textarea id="nutrition-meal-dictation" class="inp" rows="4" maxlength="1200" placeholder="Ex. un bol de pâtes avec du poulet, un peu de sauce tomate et un yaourt"></textarea><button type="button" class="btn btn-ghost" onclick="nutritionStartDictation()">Dicter</button></div>
      <button class="btn btn-primary btn-sm" type="button" onclick="nutritionSubmitVoiceReport()">Envoyer au coach</button>
      <div id="nutrition-voice-report-status" class="nutrition-report-status" role="status" aria-live="polite"></div>
    </section>

    <section id="nutrition-mode-plate" class="card nutrition-entry-mode-panel hidden" style="padding:1.25rem">
      <span class="mobile-eyebrow">MODE ASSIETTE · TOUCHER OU GLISSER</span>
      <h4>Compose ton assiette</h4>
      <p class="nutrition-mode-copy">Fais glisser les aliments dans l’assiette, ou touche-les pour les ajouter. Déplace les portions dans le cercle; ajuste les quantités et les détails juste en dessous.</p>
      <div class="nutrition-plate-builder">
        <div id="nutrition-plate-surface" class="nutrition-plate-surface" role="group" aria-label="Assiette à composer"></div>
        <div class="nutrition-plate-palette" aria-label="Aliments à ajouter"></div>
        <section class="nutrition-plate-adjustments" aria-labelledby="nutrition-plate-adjustments-title">
          <header><div><span class="mobile-eyebrow">AJUSTEMENTS</span><h5 id="nutrition-plate-adjustments-title">Portions dans l’assiette</h5></div>
            <span id="nutrition-plate-count" class="nutrition-plate-count">0 portion</span></header>
          <div id="nutrition-plate-draft" class="nutrition-plate-draft"></div>
        </section>
        <details class="nutrition-plate-custom">
          <summary>Ajouter un aliment ou un extra personnalisé</summary>
          <div class="nutrition-plate-controls">
            <label>Famille<select id="nutrition-plate-category" class="inp"><option value="vegetables">Légumes</option><option value="protein">Sources de protéines</option><option value="legumes">Légumineuses</option><option value="carbs">Féculents / glucides</option><option value="extras">À côté · pain, chips, sauce…</option></select></label>
            <label>Aliment<input id="nutrition-plate-food" class="inp" maxlength="100" placeholder="Ex. courgettes, steak, semoule"></label>
            <label>Portion<select id="nutrition-plate-portion" class="inp"><option value="0.5">Petite · 1/2</option><option value="1" selected>Moyenne · 1</option><option value="1.5">Grande · 1 1/2</option><option value="2">Très grande · 2</option></select></label>
            <button class="btn btn-ghost btn-sm" type="button" onclick="nutritionAddPlatePortion()">Ajouter</button>
          </div>
        </details>
        <label class="nutrition-plate-description">Description et détails (facultatif)
          <textarea id="nutrition-plate-notes" class="inp" rows="3" maxlength="500" placeholder="Ex. légumes grillés, sauce à part, pain pris en plus…"></textarea>
        </label>
      </div>
      <button id="nutrition-save-plate-button" class="btn btn-primary btn-sm" type="button" onclick="nutritionSubmitPlateReport()" disabled>Envoyer la composition au coach</button>
      <div id="nutrition-plate-report-status" class="nutrition-report-status" role="status" aria-live="polite"></div>
    </section>

    <section id="nutrition-drinks-card" class="card nutrition-drinks-card" style="padding:1rem">
      <div><span class="mobile-eyebrow">AUSSI DANS CE REPAS</span><h4>Qu’est-ce que tu as bu ?</h4></div>
      <div class="nutrition-drink-controls">
        <label>Boisson<select id="nutrition-drink-type" class="inp" onchange="nutritionUpdateDrinkPreview()">${NUTRITION_DRINKS.map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
        <label>Verres<input id="nutrition-drink-count" class="inp" type="number" min="1" max="20" value="1" inputmode="numeric" oninput="nutritionUpdateDrinkPreview()"></label>
        <label>Volume / verre<select id="nutrition-drink-volume" class="inp" onchange="nutritionUpdateDrinkPreview()"><option value="40">Dose · 40 ml</option><option value="150">Petit · 150 ml</option><option value="200" selected>Verre · 200 ml</option><option value="250">Grand · 250 ml</option><option value="330">Canette · 330 ml</option><option value="500">Bouteille · 500 ml</option></select></label>
        <button id="nutrition-add-drink-button" class="btn btn-ghost btn-sm" type="button" onclick="nutritionAddDrinkToMeal()">Ajouter la boisson</button>
      </div>
      <p class="nutrition-mode-copy">Estimations moyennes; café/thé sans sucre. Ajoute le sucre ou le lait séparément si besoin.</p>
      <div id="nutrition-drink-preview" class="nutrition-drink-preview" role="status" aria-live="polite"></div>
      <div id="nutrition-drink-feedback" class="nutrition-report-status" role="status" aria-live="polite"></div>
    </section>

    <div>
      <h4 style="font-family:'Barlow Condensed',sans-serif;font-size:1.1rem;font-weight:900;text-transform:uppercase;margin-bottom:.5rem">Repas de la journée</h4>
      <div id="nutrition-day-entries"></div>
      </div>
  </div>`;
  nutritionBindProfileButtons(document.getElementById('nutrition-profile-entry'));
  nutritionHideFoodSuggestions();
  nutritionRenderMealDraft();
  nutritionRenderPlatePalette();
  nutritionRenderPlateDraft();
  nutritionUpdateDrinkPreview();
  loadClientNutritionEntries();
}

async function loadClientNutritionEntries() {
  const root = document.getElementById('client-nutrition-section');
  if (!root || (currentUser?.isCoach && !window._clientAppPreviewMode)) return;
  const clientId = nutritionClientId();
  const dateInput = document.getElementById('nutrition-date');
  if (!clientId || !dateInput) return;
  try {
    const selectedDate = dateInput.value || nutritionLocalDate();
    if (!dateInput.value) dateInput.value = selectedDate;
    const recentStart = nutritionPlanDate(selectedDate, -90);
    const [recentEntries, targets, customValues, plan, preference, profile, weightHistory] = await Promise.all([
      nutritionFetchEntries(clientId, recentStart, selectedDate),
      nutritionFetchTargets(clientId),
      nutritionFetchDailyGoalValues(clientId, selectedDate),
      nutritionFetchPlan(clientId),
      nutritionFetchClientPreference(clientId),
      nutritionFetchProfile(clientId),
      nutritionFetchWeightHistory(clientId)
    ]);
    if (document.getElementById('nutrition-date')?.value !== selectedDate || nutritionClientId() !== clientId) return;
    _nutritionRecentEntries = recentEntries;
    _nutritionRecentClientId = clientId;
    _clientNutritionEntries = recentEntries.filter(entry => entry.date === selectedDate);
    _nutritionTargets = targets;
    _nutritionProfile = profile;
    _nutritionProfileClientId = clientId;
    _nutritionWeightHistory = weightHistory;
    _nutritionWeightHistoryClientId = clientId;
    _nutritionClientPreference = preference;
    _nutritionClientCustomGoalValues = customValues || {};
    nutritionRenderClientModePicker(targets, preference);
    const totals = document.getElementById('nutrition-day-totals');
    const progress = document.getElementById('nutrition-day-progress');
    const planPanel = document.getElementById('nutrition-client-plan');
    const list = document.getElementById('nutrition-day-entries');
    const profilePanel = document.getElementById('nutrition-profile-entry');
    const entries = _clientNutritionEntries;
    if (totals) totals.innerHTML = nutritionTotalsMarkup(entries);
    if (profilePanel) profilePanel.innerHTML = nutritionClientProfileButtonMarkup(profile);
    nutritionBindProfileButtons(profilePanel);
    const trendPanel = document.getElementById('nutrition-profile-trend');
    if (trendPanel) trendPanel.innerHTML = nutritionWeightTrendMarkup(profile, weightHistory);
    if (progress) progress.innerHTML = nutritionProgressMarkup(entries, targets) + nutritionCustomGoalsInputMarkup(targets, customValues);
    if (planPanel) planPanel.innerHTML = nutritionClientPlanMarkup(plan, dateInput.value);
    if (list) list.innerHTML = nutritionGroupedEntriesMarkup(entries, true);
  } catch (error) {
    console.error('Chargement du journal nutritionnel impossible', error);
    const list = document.getElementById('nutrition-day-entries');
    if (list) list.innerHTML = '<div class="card" style="padding:1rem;color:var(--orange)">Impossible de charger le journal. Vérifie la connexion et les règles Firestore.</div>';
  }
}

function nutritionAllowedEntryModes(targets = _nutritionTargets) {
  const all = NUTRITION_ENTRY_MODES.map(([id]) => id);
  const configured = Array.isArray(targets?.entryModes)
    ? targets.entryModes.filter(mode => all.includes(mode))
    : [];
  return configured.length ? configured : all;
}

function nutritionCoachEntryModesMarkup(targets = _nutritionTargets) {
  const configured = Array.isArray(targets.entryModes) ? targets.entryModes : [];
  const enabled = configured.length ? configured : NUTRITION_ENTRY_MODES.map(([id]) => id);
  const defaultMode = enabled.includes(targets.defaultEntryMode) ? targets.defaultEntryMode : enabled[0] || 'foods';
  return `<section class="nutrition-coach-entry-modes">
    <h5>Modes de saisie autorisés pour ce client</h5>
    <p>Le client choisit parmi les modes cochés. Photo et dictée restent en attente jusqu’à validation côté coach.</p>
    <div>${NUTRITION_ENTRY_MODES.map(([id, label]) => `<label><input type="checkbox" data-nutrition-entry-mode="${id}" ${enabled.includes(id) ? 'checked' : ''}><span>${h(label)}</span></label>`).join('')}</div>
    <label>Mode proposé par défaut<select id="coach-nutrition-default-entry-mode" class="inp">${NUTRITION_ENTRY_MODES.map(([id, label]) => `<option value="${id}" ${defaultMode === id ? 'selected' : ''}>${h(label)}</option>`).join('')}</select></label>
  </section>`;
}

function nutritionClientModeStorageKey() {
  return `delta-nutrition-mode:${nutritionClientId() || 'client'}`;
}

function nutritionRenderClientModePicker(targets = _nutritionTargets, preference = _nutritionClientPreference) {
  const picker = document.getElementById('nutrition-entry-mode-picker');
  if (!picker) return;
  const allowed = nutritionAllowedEntryModes(targets);
  if (!allowed.length) {
    picker.innerHTML = '<p class="nutrition-mode-copy">Aucun mode de saisie n’est configuré. Contacte ton coach.</p>';
    return;
  }
  let selected = '';
  selected = preference?.entryMode || '';
  if (!selected) {
    try { selected = localStorage.getItem(nutritionClientModeStorageKey()) || ''; } catch (_) {}
  }
  if (!allowed.includes(selected)) selected = allowed.includes(targets?.defaultEntryMode)
    ? targets.defaultEntryMode
    : allowed.includes('foods') ? 'foods' : allowed[0];
  try { localStorage.setItem(nutritionClientModeStorageKey(), selected); } catch (_) {}
  picker.innerHTML = `<span class="nutrition-mode-picker-label">MODE DE SAISIE</span>${NUTRITION_ENTRY_MODES
    .filter(([id]) => allowed.includes(id))
    .map(([id, label]) => `<button type="button" class="nutrition-mode-chip ${id === selected ? 'is-active' : ''}" aria-pressed="${id === selected}" onclick="nutritionSetClientEntryMode('${id}')">${h(label)}</button>`)
    .join('')}`;
  nutritionSetClientEntryMode(selected, false);
}

function nutritionMealHistoryGroups(entries = null) {
  const history = entries || (_nutritionRecentClientId === nutritionClientId() ? _nutritionRecentEntries : []);
  const groups = new Map();
  history.forEach(entry => {
    if (!entry?.date || !NUTRITION_MEALS.some(([key]) => key === entry.meal)) return;
    const key = `${entry.date}|${entry.meal}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });
  return Array.from(groups.entries()).map(([key, items]) => {
    const [date, meal] = key.split('|');
    const ordered = items.slice().sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const signature = ordered.map(item =>
      `${String(item.food || '').trim().toLocaleLowerCase()}|${Math.round(Number(item.grams) || 0)}|${item.unit || 'g'}`
    ).sort().join('::');
    return {
      date, meal, items: ordered, signature, totals: nutritionTotals(ordered),
      lastLoggedAt: String(ordered[ordered.length - 1]?.createdAt || '')
    };
  }).sort((a, b) => b.date.localeCompare(a.date) || b.lastLoggedAt.localeCompare(a.lastLoggedAt));
}

function nutritionMealHistoryTitle(meal) {
  return NUTRITION_MEALS.find(([key]) => key === meal)?.[1] || 'Repas';
}

function nutritionMealHistoryCards(targetMeal, targetDate) {
  const groups = nutritionMealHistoryGroups().filter(group =>
    !(group.date === targetDate && group.meal === targetMeal)
  );
  const options = [];
  const add = (label, group, count = 1) => {
    if (!group || options.some(option => option.group.date === group.date && option.group.meal === group.meal)) return;
    options.push({ label, group, count });
  };

  const sameMeal = groups.filter(group => group.meal === targetMeal);
  const yesterday = sameMeal.find(group => group.date === nutritionPlanDate(targetDate, -1));
  const yesterdayCount = yesterday
    ? sameMeal.filter(group => group.signature && group.signature === yesterday.signature).length
    : 0;
  if (yesterday) add(`Comme hier${yesterdayCount > 1 ? ` · utilisé ${yesterdayCount} fois` : ''}`, yesterday, yesterdayCount);

  const templateCounts = new Map();
  sameMeal.forEach(group => {
    const key = group.signature || `${group.date}|${group.meal}`;
    const current = templateCounts.get(key) || { count: 0, latest: group };
    current.count += 1;
    if (group.date > current.latest.date) current.latest = group;
    templateCounts.set(key, current);
  });
  const mostUsed = [...templateCounts.values()].sort((a, b) =>
    b.count - a.count || b.latest.date.localeCompare(a.latest.date)
  )[0];
  if (mostUsed?.count > 1) add(`Le plus utilisé · ${mostUsed.count} fois`, mostUsed.latest, mostUsed.count);
  if (sameMeal[0]) add(`Dernier ${nutritionMealHistoryTitle(targetMeal).toLocaleLowerCase()}`, sameMeal[0]);

  const latestAny = groups[0];
  if (latestAny) add(`Dernier repas saisi · ${nutritionMealHistoryTitle(latestAny.meal)}`, latestAny);
  return options;
}

function nutritionCloseMealFlow() {
  const sheet = document.getElementById('nutrition-meal-flow-sheet');
  if (!sheet) return;
  sheet.remove();
  document.body.classList.remove('nutrition-meal-flow-open');
}

function nutritionChooseMealFlowMode(mode) {
  if (!nutritionAllowedEntryModes().includes(mode)) return;
  nutritionCloseMealFlow();
  _nutritionMealFlowActive = true;
  nutritionSetMealComposerVisibility(true, mode);
  nutritionSetClientEntryMode(mode);
  const panel = document.getElementById(`nutrition-mode-${mode}`);
  panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  panel?.querySelector('input,textarea,button')?.focus({ preventScroll: true });
}

function nutritionSetMealComposerVisibility(open, mode = '') {
  _nutritionMealFlowActive = Boolean(open);
  const mobileStoryFlow = Boolean(document.getElementById('nutrition-mobile-meals'));
  const selectedMode = mode || _nutritionClientPreference.entryMode || 'foods';
  const mealSelect = document.getElementById('nutrition-meal');
  if (mealSelect && _nutritionMealFlowMeal) mealSelect.value = _nutritionMealFlowMeal;
  const toolbar = document.getElementById('nutrition-active-meal-toolbar');
  const mealLabel = document.getElementById('nutrition-active-meal-label');
  if (mealLabel) mealLabel.textContent = nutritionMealHistoryTitle(_nutritionMealFlowMeal);
  toolbar?.classList.toggle('hidden', !open);
  document.querySelector('.nutrition-meal-context')?.classList.toggle('hidden', mobileStoryFlow && !open);
  document.getElementById('nutrition-drinks-card')?.classList.toggle('hidden', mobileStoryFlow && !open);
  if (mobileStoryFlow) {
    document.getElementById('nutrition-entry-mode-picker')?.classList.add('hidden');
    document.querySelectorAll('.nutrition-entry-mode-panel').forEach(panel => {
      panel.classList.toggle('hidden', !open || panel.id !== `nutrition-mode-${selectedMode}`);
    });
  } else if (!open && !mobileStoryFlow) {
    document.getElementById('nutrition-entry-mode-picker')?.classList.remove('hidden');
  }
}

function nutritionReturnToMealFlow() {
  const meal = document.getElementById('nutrition-meal')?.value || _nutritionMealFlowMeal;
  nutritionOpenMealFlow(meal);
}

function nutritionOpenMealFlow(meal) {
  const selectedMeal = NUTRITION_MEALS.some(([key]) => key === meal) ? meal : 'snack';
  const mealSelect = document.getElementById('nutrition-meal');
  if (mealSelect) mealSelect.value = selectedMeal;
  _nutritionMealFlowMeal = selectedMeal;
  nutritionSetMealComposerVisibility(false);
  _nutritionMealFlowTemplates = nutritionMealHistoryCards(selectedMeal, document.getElementById('nutrition-date')?.value || nutritionLocalDate());
  const date = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  const allowed = nutritionAllowedEntryModes();
  const label = nutritionMealHistoryTitle(selectedMeal);
  const sheet = document.createElement('div');
  sheet.id = 'nutrition-meal-flow-sheet';
  sheet.className = 'nutrition-meal-flow-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', 'nutrition-meal-flow-title');
  const templates = _nutritionMealFlowTemplates.length
    ? _nutritionMealFlowTemplates.map((option, index) => {
      const group = option.group;
      const foods = group.items.map(item => `${item.food || 'Aliment'}${item.grams ? ` · ${nutritionFormat(item.grams)} ${item.unit || 'g'}` : ''}`).slice(0, 4);
      const dateLabel = new Date(`${group.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
      return `<button type="button" class="nutrition-meal-template" data-template-index="${index}">
        <span class="nutrition-meal-template-heading"><strong>${h(option.label)}</strong><small>${h(dateLabel)} · ${nutritionFormat(group.totals.kcal)} kcal${option.count > 1 ? ` · ${option.count} utilisations` : ''}</small></span>
        <span class="nutrition-meal-template-foods">${h(foods.join(' · '))}${group.items.length > foods.length ? '…' : ''}</span>
        <span class="nutrition-meal-template-action">Reprendre ce repas <b aria-hidden="true">→</b></span>
      </button>`;
    }).join('')
    : '<p class="nutrition-meal-flow-empty">Tes repas enregistrés ici apparaîtront ensuite en raccourci : « comme hier », le dernier de cette catégorie et tes repas les plus utilisés.</p>';
  const modeCards = NUTRITION_ENTRY_MODES.filter(([id]) => allowed.includes(id)).map(([id, modeLabel]) =>
    `<button type="button" class="nutrition-meal-mode-choice" data-entry-mode="${id}">
      <strong>${h(modeLabel)}</strong><span>${h(nutritionMealModeDescription(id))}</span><b aria-hidden="true">→</b>
    </button>`
  ).join('');
  sheet.innerHTML = `<div class="nutrition-meal-flow-backdrop" data-flow-close></div>
    <section class="nutrition-meal-flow-panel">
      <header><div><span class="mobile-eyebrow">${h(date)} · AJOUT RAPIDE</span><h2 id="nutrition-meal-flow-title">${h(label)}</h2><p>Reprends un repas déjà noté, ou choisis comment ajouter celui-ci.</p></div>
        <button type="button" class="nutrition-meal-flow-close" aria-label="Fermer" data-flow-close>×</button></header>
      <div class="nutrition-meal-flow-history"><div><span class="mobile-eyebrow">TES REPAS RÉCURRENTS</span><h3>Déjà mangé ?</h3></div>${templates}</div>
      <div class="nutrition-meal-flow-modes"><div><span class="mobile-eyebrow">NOUVELLE SAISIE</span><h3>Choisir le mode</h3></div>${modeCards}</div>
    </section>`;
  sheet.addEventListener('click', event => {
    if (event.target.closest('[data-flow-close]')) nutritionCloseMealFlow();
    const modeButton = event.target.closest('[data-entry-mode]');
    if (modeButton) nutritionChooseMealFlowMode(modeButton.dataset.entryMode);
    const templateButton = event.target.closest('[data-template-index]');
    if (templateButton) {
      const template = _nutritionMealFlowTemplates[Number(templateButton.dataset.templateIndex)];
      if (template) nutritionRepeatMealTemplate(template.group.date, template.group.meal, _nutritionMealFlowMeal);
    }
  });
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Escape') nutritionCloseMealFlow();
  });
  document.body.appendChild(sheet);
  document.body.classList.add('nutrition-meal-flow-open');
  sheet.querySelector('.nutrition-meal-flow-close')?.focus();
}

function nutritionMealModeDescription(mode) {
  return ({
    'photo-ai': 'Une photo, revue par ton coach.',
    foods: 'Cherche un aliment ou scanne son code-barres.',
    'voice-ai': 'Dicte ou écris ton repas pour le coach.',
    plate: 'Compose les portions sur l’assiette.'
  })[mode] || '';
}

async function nutritionRepeatMealTemplate(sourceDate, sourceMeal, targetMeal) {
  const clientId = nutritionClientId();
  const targetDate = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  const items = _nutritionRecentEntries.filter(entry => entry.date === sourceDate && entry.meal === sourceMeal);
  if (!clientId || currentUser?.isCoach || !items.length) {
    toast('Ce repas ne peut pas être repris pour le moment.', 'w');
    return;
  }
  try {
    const batch = window.fdb.writeBatch(window.db);
    const timestamp = new Date().toISOString();
    const actorId = nutritionActorId();
    items.forEach(item => {
      const entryId = `nutr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const data = {
        date: targetDate,
        meal: targetMeal,
        food: String(item.food || 'Aliment').slice(0, 120),
        grams: Number(item.grams) || 0,
        unit: String(item.unit || 'g'),
        kcalPer100: Number(item.kcalPer100) || 0,
        proteinPer100: Number(item.proteinPer100) || 0,
        carbsPer100: Number(item.carbsPer100) || 0,
        fatPer100: Number(item.fatPer100) || 0,
        calories: Number(item.calories) || 0,
        protein: Number(item.protein) || 0,
        carbs: Number(item.carbs) || 0,
        fat: Number(item.fat) || 0,
        source: 'repeat',
        repeatedFrom: { date: sourceDate, meal: sourceMeal },
        portionSize: document.getElementById('nutrition-portion-size')?.value || 'medium',
        hungerAfter: document.getElementById('nutrition-hunger-after')?.value || 'some',
        createdAt: timestamp,
        updatedAt: timestamp,
        ...(item.barcode ? { barcode: String(item.barcode).slice(0, 32) } : {}),
        ...(item.ciqualCode ? { ciqualCode: String(item.ciqualCode).slice(0, 32) } : {}),
        ...(actorId ? { updatedBy: actorId } : {})
      };
      batch.set(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', entryId), data);
    });
    await batch.commit();
    nutritionCloseMealFlow();
    await loadClientNutritionEntries();
    toast(`${items.length} élément${items.length > 1 ? 's' : ''} repris dans ${nutritionMealHistoryTitle(targetMeal).toLocaleLowerCase()}.`, 's');
  } catch (error) {
    console.error('Reprise du repas impossible', error);
    toast('Impossible de reprendre ce repas. Vérifie la connexion.', 'e');
  }
}

function nutritionSetClientEntryMode(mode, persist = true) {
  const allowed = nutritionAllowedEntryModes();
  if (!allowed.includes(mode)) return;
  if (persist) {
    try { localStorage.setItem(nutritionClientModeStorageKey(), mode); } catch (_) {}
    _nutritionClientPreference = { ..._nutritionClientPreference, entryMode: mode };
    const clientId = nutritionClientId();
    const actorId = nutritionActorId();
    if (clientId && !currentUser?.isCoach) {
      window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionPreference'), {
        entryMode: mode,
        updatedAt: new Date().toISOString(),
        ...(actorId ? { updatedBy: actorId } : {})
      }).catch(error => console.warn('Enregistrement du mode nutritionnel impossible', error));
    }
  }
  const mobileStoryFlow = Boolean(document.getElementById('nutrition-mobile-meals'));
  if (mobileStoryFlow) {
    nutritionSetMealComposerVisibility(_nutritionMealFlowActive, mode);
  } else {
    document.querySelectorAll('.nutrition-entry-mode-panel').forEach(panel => {
      panel.classList.toggle('hidden', panel.id !== `nutrition-mode-${mode}`);
    });
  }
  document.querySelectorAll('.nutrition-mode-chip').forEach(button => {
    const active = button.getAttribute('onclick') === `nutritionSetClientEntryMode('${mode}')`;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function nutritionReportPath(clientId) {
  return window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, 'photos');
}

function nutritionReportContext() {
  return {
    date: document.getElementById('nutrition-date')?.value || nutritionLocalDate(),
    meal: document.getElementById('nutrition-meal')?.value || 'snack',
    portionSize: document.getElementById('nutrition-portion-size')?.value || 'medium',
    hungerAfter: document.getElementById('nutrition-hunger-after')?.value || 'some',
    updatedAt: new Date().toISOString()
  };
}

async function nutritionSubmitMealPhoto(file) {
  const status = document.getElementById('nutrition-meal-report-status');
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    if (status) status.textContent = 'Choisis une image.';
    return;
  }
  if (file.size > 18 * 1024 * 1024) {
    if (status) status.textContent = 'Cette photo est trop lourde. Choisis une image de moins de 18 Mo.';
    return;
  }
  if (status) status.textContent = 'Préparation et envoi sécurisé de la photo…';
  try {
    const clientId = nutritionClientId();
    if (!clientId || currentUser?.isCoach) throw new Error('Profil client indisponible.');
    if (!nutritionAllowedEntryModes().includes('photo-ai')) throw new Error('Ce mode n’est pas autorisé par ton coach.');
    const imageUrl = await nutritionCompressMealPhoto(file);
    if (imageUrl.length > 850000) throw new Error('La photo reste trop lourde. Choisis une image plus petite.');
    const context = nutritionReportContext();
    const id = `photo_${context.date}_${context.meal}`;
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'photos', id), {
      ...context,
      id,
      nutritionMode: 'photo-ai',
      reportType: 'meal-photo',
      photoData: imageUrl,
      status: 'pending',
      updatedBy: nutritionActorId()
    });
    if (status) status.textContent = 'Photo envoyée à ton coach. L’analyse sera faite et vérifiée côté coach.';
  } catch (error) {
    console.error('Envoi de photo nutritionnelle impossible', error);
    if (status) status.textContent = error.message || 'Envoi impossible. Réessaie avec une autre photo.';
  } finally {
    const input = document.getElementById('nutrition-coach-meal-photo');
    if (input) input.value = '';
  }
}

async function nutritionCompressMealPhoto(file) {
  let image;
  let objectUrl = '';
  try {
    if (window.createImageBitmap) image = await createImageBitmap(file);
    else {
      objectUrl = URL.createObjectURL(file);
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = reject;
        element.src = objectUrl;
      });
    }
    const scale = Math.min(1, 720 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.58);
  } finally {
    image?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function nutritionStartDictation() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = document.getElementById('nutrition-voice-report-status');
  if (!SpeechRecognition) {
    if (status) status.textContent = 'La dictée vocale n’est pas disponible ici. Tu peux écrire dans le champ.';
    document.getElementById('nutrition-meal-dictation')?.focus({ preventScroll: true });
    return;
  }
  if (_nutritionSpeechRecognition) {
    try { _nutritionSpeechRecognition.stop(); } catch (_) {}
  }
  const recognition = new SpeechRecognition();
  _nutritionSpeechRecognition = recognition;
  recognition.lang = 'fr-FR';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;
  recognition.onresult = event => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    const input = document.getElementById('nutrition-meal-dictation');
    if (input) input.value = `${input.value.trim()} ${transcript}`.trim().slice(0, 1200);
    if (status) status.textContent = 'Dictée ajoutée. Tu peux la corriger avant l’envoi.';
  };
  recognition.onerror = () => { if (status) status.textContent = 'Dictée interrompue. Tu peux écrire ta description.'; };
  recognition.onstart = () => { if (status) status.textContent = 'Je t’écoute…'; };
  recognition.onend = () => {
    if (_nutritionSpeechRecognition === recognition) _nutritionSpeechRecognition = null;
    if (status?.textContent === 'Je t’écoute…') status.textContent = 'Dictée terminée. Tu peux relire ou compléter le texte.';
  };
  try {
    recognition.start();
  } catch (error) {
    _nutritionSpeechRecognition = null;
    console.warn('Démarrage de la dictée impossible', error);
    if (status) status.textContent = 'Micro indisponible. Tu peux écrire ta description dans le champ.';
  }
}

async function nutritionSubmitVoiceReport() {
  const description = document.getElementById('nutrition-meal-dictation')?.value.trim() || '';
  const status = document.getElementById('nutrition-voice-report-status');
  if (description.length < 3 || description.length > 1200) {
    if (status) status.textContent = 'Décris ton repas en quelques mots.';
    return;
  }
  try {
    const clientId = nutritionClientId();
    if (!clientId || currentUser?.isCoach) throw new Error('Profil client indisponible.');
    if (!nutritionAllowedEntryModes().includes('voice-ai')) throw new Error('Ce mode n’est pas autorisé par ton coach.');
    const context = nutritionReportContext();
    const id = `voice_${context.date}_${context.meal}`;
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'photos', id), {
      ...context,
      id,
      nutritionMode: 'voice-ai',
      reportType: 'meal-dictation',
      description,
      status: 'pending',
      updatedBy: nutritionActorId()
    });
    if (status) status.textContent = 'Description envoyée. Ton coach pourra demander une estimation à l’IA.';
    document.getElementById('nutrition-meal-dictation').value = '';
  } catch (error) {
    console.error('Envoi de dictée nutritionnelle impossible', error);
    if (status) status.textContent = error.message || 'Envoi impossible.';
  }
}

const NUTRITION_PLATE_CATEGORIES = {
  vegetables: 'Légumes',
  protein: 'Sources de protéines',
  legumes: 'Légumineuses',
  carbs: 'Féculents / glucides',
  extras: 'À côté / extras'
};

const NUTRITION_PLATE_PALETTE = [
  { category: 'vegetables', label: 'Légumes', foods: ['Crudités', 'Légumes cuits', 'Salade'] },
  { category: 'protein', label: 'Protéines', foods: ['Poulet', 'Boeuf', 'Poisson', 'Oeufs'] },
  { category: 'legumes', label: 'Légumineuses', foods: ['Lentilles', 'Pois chiches'] },
  { category: 'carbs', label: 'Féculents', foods: ['Riz', 'Pâtes', 'Pommes de terre'] },
  { category: 'extras', label: 'Extras à côté', foods: ['Pain', 'Chips', 'Sauce'] }
];
const NUTRITION_PLATE_COLORS = {
  vegetables: '#73a37c',
  protein: '#d77b5c',
  legumes: '#bd9259',
  carbs: '#d4bd78',
  extras: '#9d8aac'
};

function nutritionRenderPlatePalette() {
  const root = document.querySelector('.nutrition-plate-palette');
  if (!root) return;
  root.innerHTML = NUTRITION_PLATE_PALETTE.map(group => `<section class="nutrition-plate-palette-group">
    <h5>${h(group.label)}</h5>
    <div>${group.foods.map(food => `<button type="button" data-plate-add data-category="${group.category}" data-food="${h(food)}"
      aria-label="Ajouter ${h(food)} à l’assiette" title="Touche pour ajouter ou glisse dans l’assiette">${h(food)}</button>`).join('')}</div>
  </section>`).join('');
  root.querySelectorAll('[data-plate-add]').forEach(button => {
    button.addEventListener('pointerdown', event => nutritionPlatePointerStart(event, 'add', button.dataset.category, button.dataset.food));
    button.addEventListener('click', event => {
      if (_nutritionPlateSuppressClick) { event.preventDefault(); return; }
      nutritionAddPlatePortion(button.dataset.category, button.dataset.food, 1);
    });
  });
}

function nutritionPlatePointerStart(event, kind, category, food, index = -1) {
  if (event.isPrimary === false || (event.button != null && event.button !== 0)) return;
  if (kind === 'divider') {
    const svg = event.currentTarget.closest('svg');
    if (!svg || !_nutritionPlateDraft[index + 1]) return;
    _nutritionPlateDrag = {
      kind, index, svg, pointerId: event.pointerId,
      startX: event.clientX, startY: event.clientY
    };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch (_) {}
    window.addEventListener('pointermove', nutritionPlatePointerMove, { passive: false });
    window.addEventListener('pointerup', nutritionPlatePointerEnd, { once: true });
    window.addEventListener('pointercancel', nutritionPlatePointerCancel, { once: true });
    return;
  }
  _nutritionPlateDrag = {
    kind, category, food, index,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    x: event.clientX,
    y: event.clientY,
    ghost: null
  };
  const ghost = document.createElement('div');
  ghost.className = 'nutrition-plate-drag-ghost';
  ghost.textContent = food;
  ghost.style.left = `${event.clientX}px`;
  ghost.style.top = `${event.clientY}px`;
  document.body.appendChild(ghost);
  _nutritionPlateDrag.ghost = ghost;
  try { event.currentTarget.setPointerCapture(event.pointerId); } catch (_) {}
  window.addEventListener('pointermove', nutritionPlatePointerMove, { passive: false });
  window.addEventListener('pointerup', nutritionPlatePointerEnd, { once: true });
  window.addEventListener('pointercancel', nutritionPlatePointerCancel, { once: true });
}

function nutritionPlatePointerMove(event) {
  const drag = _nutritionPlateDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  event.preventDefault();
  if (drag.kind === 'divider') {
    const rect = drag.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width * 320;
    const y = (event.clientY - rect.top) / rect.height * 320;
    const degrees = (Math.atan2(y - 160, x - 160) * 180 / Math.PI + 450) % 360;
    const totals = nutritionPlateTotals();
    const total = Object.values(totals).reduce((sum, value) => sum + value, 0);
    const before = _nutritionPlateDraft.slice(0, drag.index).reduce((sum, item) => sum + item.portions, 0);
    const first = _nutritionPlateDraft[drag.index];
    const second = _nutritionPlateDraft[drag.index + 1];
    const pairTotal = first.portions + second.portions;
    const minimum = Math.min(.25, pairTotal / 2);
    const desired = Math.max(before + minimum, Math.min(before + pairTotal - minimum, degrees / 360 * total));
    first.portions = desired - before;
    second.portions = pairTotal - first.portions;
    nutritionPlateUpdateSvgGeometry(drag.svg);
    return;
  }
  drag.x = event.clientX;
  drag.y = event.clientY;
  if (drag.ghost) drag.ghost.style.transform = 'translate(-50%,-50%) scale(1.04)';
  if (drag.ghost) {
    drag.ghost.style.left = `${drag.x}px`;
    drag.ghost.style.top = `${drag.y}px`;
  }
  document.getElementById('nutrition-plate-surface')?.classList.toggle(
    'is-drop-target',
    Boolean(document.elementFromPoint(drag.x, drag.y)?.closest('#nutrition-plate-surface'))
  );
}

function nutritionPlatePointerEnd(event) {
  const drag = _nutritionPlateDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 12;
  if (drag.kind === 'divider') {
    nutritionPlateEndDrag();
    nutritionRenderPlateDraft();
    return;
  }
  const surface = document.elementFromPoint(event.clientX, event.clientY)?.closest('#nutrition-plate-surface');
  if (moved) {
    _nutritionPlateSuppressClick = true;
    window.setTimeout(() => { _nutritionPlateSuppressClick = false; }, 0);
    if (surface) {
      if (drag.kind === 'add') nutritionAddPlatePortion(drag.category, drag.food, 1);
    }
  }
  nutritionPlateEndDrag();
}

function nutritionPlatePointerCancel(event) {
  if (_nutritionPlateDrag?.pointerId === event.pointerId) {
    const wasDivider = _nutritionPlateDrag.kind === 'divider';
    nutritionPlateEndDrag();
    if (wasDivider) nutritionRenderPlateDraft();
  }
}

function nutritionPlateEndDrag() {
  if (!_nutritionPlateDrag) return;
  _nutritionPlateDrag.ghost?.remove();
  document.getElementById('nutrition-plate-surface')?.classList.remove('is-drop-target');
  window.removeEventListener('pointermove', nutritionPlatePointerMove);
  window.removeEventListener('pointerup', nutritionPlatePointerEnd);
  window.removeEventListener('pointercancel', nutritionPlatePointerCancel);
  _nutritionPlateDrag = null;
}

function nutritionAddPlatePortion(category, food, portions) {
  const custom = !food;
  const value = String(food || document.getElementById('nutrition-plate-food')?.value || '').trim().slice(0, 100);
  const group = category || document.getElementById('nutrition-plate-category')?.value || 'vegetables';
  const amount = Number(portions ?? document.getElementById('nutrition-plate-portion')?.value);
  if (!value || !Object.hasOwn(NUTRITION_PLATE_CATEGORIES, group) || !(amount > 0 && amount <= 8)) {
    toast('Choisis un aliment et vérifie la quantité de sa portion.', 'w');
    return;
  }
  _nutritionPlateDraft.push({
    id: `portion_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category: group,
    food: value,
    portions: amount
  });
  if (custom) {
    const input = document.getElementById('nutrition-plate-food');
    if (input) input.value = '';
  }
  nutritionRenderPlateDraft();
}

function nutritionUpdatePlatePortion(index, field, value, render = false) {
  const item = _nutritionPlateDraft[index];
  if (!item) return;
  if (field === 'food') {
    item.food = String(value || '').slice(0, 100);
    const chip = document.querySelector(`.nutrition-plate-item-chip[data-plate-index="${index}"]`);
    const label = chip?.querySelector('span');
    if (label) label.textContent = item.food;
    if (chip) chip.setAttribute('aria-label', `${item.food}, ${nutritionFormat(item.portions)} portion(s); faire glisser pour déplacer`);
  }
  else if (field === 'category' && Object.hasOwn(NUTRITION_PLATE_CATEGORIES, value)) item.category = value;
  else if (field === 'portions') {
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0 && amount <= 8) item.portions = amount;
  }
  const save = document.getElementById('nutrition-save-plate-button');
  if (save) save.disabled = !_nutritionPlateDraft.length || _nutritionPlateDraft.some(portion => !String(portion.food || '').trim());
  if (render) nutritionRenderPlateDraft();
}

function nutritionAdjustPlatePortion(index, delta) {
  const item = _nutritionPlateDraft[index];
  if (!item) return;
  item.portions = Math.max(.25, Math.min(8, Math.round((item.portions + delta) * 4) / 4));
  nutritionRenderPlateDraft();
}

function nutritionPlateTotals() {
  return Object.fromEntries(Object.keys(NUTRITION_PLATE_CATEGORIES).map(key => [
    key, _nutritionPlateDraft.filter(item => item.category === key)
      .reduce((sum, item) => sum + (Number(item.portions) || 0), 0)
  ]));
}

function nutritionPlateGeometry() {
  const total = _nutritionPlateDraft.reduce((sum, item) => sum + (Number(item.portions) || 0), 0);
  let angle = -90;
  return _nutritionPlateDraft.map((item, index) => {
    const start = angle;
    const sweep = total ? item.portions / total * 360 : 0;
    const end = start + sweep;
    angle = end;
    const point = degrees => {
      const radians = degrees * Math.PI / 180;
      return { x: 160 + 139 * Math.cos(radians), y: 160 + 139 * Math.sin(radians) };
    };
    const first = point(start);
    const last = point(end);
    const largeArc = sweep > 180 ? 1 : 0;
    const path = _nutritionPlateDraft.length === 1
      ? 'M 160 21 A 139 139 0 1 1 160 299 A 139 139 0 1 1 160 21 Z'
      : `M 160 160 L ${first.x.toFixed(2)} ${first.y.toFixed(2)} A 139 139 0 ${largeArc} 1 ${last.x.toFixed(2)} ${last.y.toFixed(2)} Z`;
    const middle = point(start + sweep / 2);
    return { index, start, end, sweep, path, divider: last, label: { x: 160 + (middle.x - 160) * .64, y: 160 + (middle.y - 160) * .64 } };
  });
}

function nutritionPlateUpdateSvgGeometry(svg) {
  if (!svg) return;
  const geometry = nutritionPlateGeometry();
  const total = _nutritionPlateDraft.reduce((sum, item) => sum + (Number(item.portions) || 0), 0);
  svg.querySelectorAll('[data-plate-wedge-index]').forEach(path => {
    const index = Number(path.dataset.plateWedgeIndex);
    const item = _nutritionPlateDraft[index];
    const slice = geometry[index];
    if (!item || !slice) return;
    path.setAttribute('d', slice.path);
    path.setAttribute('fill', NUTRITION_PLATE_COLORS[item.category] || '#d4bd78');
  });
  svg.querySelectorAll('[data-plate-divider-line]').forEach(line => {
    const slice = geometry[Number(line.dataset.plateDividerLine)];
    if (slice) {
      line.setAttribute('x2', slice.divider.x.toFixed(2));
      line.setAttribute('y2', slice.divider.y.toFixed(2));
    }
  });
  svg.querySelectorAll('[data-divider-index]').forEach(handle => {
    const index = Number(handle.dataset.dividerIndex);
    const slice = geometry[index];
    if (!slice) return;
    handle.setAttribute('cx', slice.divider.x.toFixed(2));
    handle.setAttribute('cy', slice.divider.y.toFixed(2));
    handle.setAttribute('aria-valuenow', String(Math.round(_nutritionPlateDraft[index].portions * 100) / 100));
    handle.setAttribute('aria-valuetext', `${nutritionFormat(_nutritionPlateDraft[index].portions)} part(s)`);
  });
  svg.querySelectorAll('[data-plate-label-index]').forEach(label => {
    const index = Number(label.dataset.plateLabelIndex);
    const slice = geometry[index];
    const item = _nutritionPlateDraft[index];
    if (!slice || !item) return;
    label.setAttribute('x', slice.label.x.toFixed(2));
    label.setAttribute('y', slice.label.y.toFixed(2));
    label.textContent = String(item.food || '').slice(0, 16);
  });
  const totalLabel = svg.querySelector('[data-plate-total]');
  if (totalLabel) totalLabel.textContent = `${nutritionFormat(total)} part(s)`;
}

function nutritionAdjustPlateBoundary(index, delta) {
  const first = _nutritionPlateDraft[index];
  const second = _nutritionPlateDraft[index + 1];
  if (!first || !second) return;
  const pair = first.portions + second.portions;
  first.portions = Math.max(.25, Math.min(pair - .25, first.portions + delta));
  second.portions = pair - first.portions;
  nutritionRenderPlateDraft();
}

function nutritionRenderPlateDraft() {
  const surface = document.getElementById('nutrition-plate-surface');
  const root = document.getElementById('nutrition-plate-draft');
  const count = document.getElementById('nutrition-plate-count');
  const save = document.getElementById('nutrition-save-plate-button');
  if (!surface || !root || !save) return;
  const totals = nutritionPlateTotals();
  const totalPortions = Object.values(totals).reduce((sum, value) => sum + value, 0);
  const geometry = nutritionPlateGeometry();
  surface.setAttribute('aria-label', totalPortions
    ? `Assiette composée de ${_nutritionPlateDraft.map(item => `${item.food}, ${nutritionFormat(item.portions)} part(s)`).join(', ')}. Fais glisser les poignées pour ajuster les proportions.`
    : 'Assiette vide. Fais glisser ou touche un aliment pour l’ajouter.');
  surface.innerHTML = `<svg class="nutrition-plate-svg" viewBox="0 0 320 320" role="img" aria-label="${h(surface.getAttribute('aria-label'))}">
      <circle cx="160" cy="160" r="148" class="nutrition-plate-svg-base"></circle>
      ${_nutritionPlateDraft.map((item, index) => `<path data-plate-wedge-index="${index}" d="${geometry[index]?.path || ''}" fill="${NUTRITION_PLATE_COLORS[item.category] || '#d4bd78'}" class="nutrition-plate-wedge"></path>`).join('')}
      ${_nutritionPlateDraft.map((item, index) => geometry[index].sweep > 20 ? `<text data-plate-label-index="${index}" class="nutrition-plate-wedge-label" x="${geometry[index].label.x.toFixed(2)}" y="${geometry[index].label.y.toFixed(2)}">${h(String(item.food).slice(0, 16))}</text>` : '').join('')}
      ${_nutritionPlateDraft.length > 1 ? `<line x1="160" y1="160" x2="160" y2="21" class="nutrition-plate-divider-fixed"></line>` : ''}
      ${_nutritionPlateDraft.slice(0, -1).map((item, index) => `<g>
        <line data-plate-divider-line="${index}" x1="160" y1="160" x2="${geometry[index].divider.x.toFixed(2)}" y2="${geometry[index].divider.y.toFixed(2)}" class="nutrition-plate-divider-line"></line>
        <circle data-divider-index="${index}" cx="${geometry[index].divider.x.toFixed(2)}" cy="${geometry[index].divider.y.toFixed(2)}" r="10" class="nutrition-plate-divider-handle"
          role="slider" tabindex="0" aria-label="Proportion entre ${h(item.food)} et ${h(_nutritionPlateDraft[index + 1].food)}" aria-valuemin=".25"
          aria-valuemax="${Math.max(.25, item.portions + _nutritionPlateDraft[index + 1].portions - .25)}" aria-valuenow="${item.portions}"
          onkeydown="if(event.key==='ArrowLeft'||event.key==='ArrowDown'){event.preventDefault();nutritionAdjustPlateBoundary(${index},-.25)}else if(event.key==='ArrowRight'||event.key==='ArrowUp'){event.preventDefault();nutritionAdjustPlateBoundary(${index},.25)}"></circle>
      </g>`).join('')}
      <circle cx="160" cy="160" r="43" class="nutrition-plate-svg-center"></circle>
      <text x="160" y="155" class="nutrition-plate-center-title">${totalPortions ? 'PORTIONS' : 'À COMPOSER'}</text>
      <text x="160" y="173" class="nutrition-plate-center-total" data-plate-total>${totalPortions ? `${nutritionFormat(totalPortions)} part(s)` : 'Touche un aliment'}</text>
    </svg>`;
  surface.querySelectorAll('[data-divider-index]').forEach(handle =>
    handle.addEventListener('pointerdown', event => nutritionPlatePointerStart(
      event, 'divider', '', '', Number(handle.dataset.dividerIndex)
    ))
  );
  root.innerHTML = totalPortions
    ? `<div class="nutrition-plate-summary">${Object.entries(totals).filter(([, amount]) => amount > 0).map(([key, value]) =>
      `<span style="--category-color:${NUTRITION_PLATE_COLORS[key]}"><b></b>${h(NUTRITION_PLATE_CATEGORIES[key])}<strong>${nutritionFormat(value)} part(s)</strong></span>`).join('')}</div>
      ${_nutritionPlateDraft.map((item, index) => `<article class="nutrition-plate-adjust-row">
        <label>Aliment<input class="inp" type="text" maxlength="100" value="${h(item.food)}"
          oninput="nutritionUpdatePlatePortion(${index},'food',this.value)" onchange="setTimeout(nutritionRenderPlateDraft,0)"></label>
        <label>Famille<select class="inp" onchange="nutritionUpdatePlatePortion(${index},'category',this.value);setTimeout(nutritionRenderPlateDraft,0)">
          ${Object.entries(NUTRITION_PLATE_CATEGORIES).map(([key, label]) => `<option value="${key}" ${item.category === key ? 'selected' : ''}>${h(label)}</option>`).join('')}
        </select></label>
        <label>Portions<input class="inp" type="number" min="0.25" max="8" step="0.25" value="${Number(item.portions) || 1}"
          oninput="nutritionUpdatePlatePortion(${index},'portions',this.value)" onchange="setTimeout(nutritionRenderPlateDraft,0)"></label>
        <div class="nutrition-plate-adjust-actions">
          <button type="button" class="nutrition-plate-step" aria-label="Retirer un quart de portion de ${h(item.food)}" onclick="nutritionAdjustPlatePortion(${index},-.25)">−</button>
          <button type="button" class="nutrition-plate-step" aria-label="Ajouter un quart de portion de ${h(item.food)}" onclick="nutritionAdjustPlatePortion(${index},.25)">+</button>
          <button type="button" class="nutrition-plate-remove" aria-label="Retirer ${h(item.food)}" onclick="nutritionRemovePlatePortion(${index})">Retirer</button>
        </div>
      </article>`).join('')}`
    : '<p class="nutrition-mode-copy">Aucune portion pour le moment. Touche un aliment ou glisse-le dans l’assiette.</p>';
  if (count) count.textContent = `${nutritionFormat(totalPortions)} portion${totalPortions === 1 ? '' : 's'}`;
  save.disabled = !_nutritionPlateDraft.length || _nutritionPlateDraft.some(item => !String(item.food || '').trim());
}

function nutritionRemovePlatePortion(index) {
  _nutritionPlateDraft.splice(index, 1);
  nutritionRenderPlateDraft();
}

async function nutritionSubmitPlateReport() {
  if (!_nutritionPlateDraft.length) return;
  const status = document.getElementById('nutrition-plate-report-status');
  try {
    const clientId = nutritionClientId();
    if (!clientId || currentUser?.isCoach) throw new Error('Profil client indisponible.');
    if (!nutritionAllowedEntryModes().includes('plate')) throw new Error('Ce mode n’est pas autorisé par ton coach.');
    const context = nutritionReportContext();
    const id = `plate_${context.date}_${context.meal}_${Date.now()}`;
    const items = _nutritionPlateDraft.map(item => ({ ...item }));
    const description = document.getElementById('nutrition-plate-notes')?.value.trim().slice(0, 500) || '';
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'photos', id), {
      ...context,
      id,
      nutritionMode: 'plate',
      reportType: 'plate-composition',
      items,
      description,
      status: 'submitted',
      updatedBy: nutritionActorId()
    });
    _nutritionPlateDraft = [];
    const notes = document.getElementById('nutrition-plate-notes');
    if (notes) notes.value = '';
    nutritionRenderPlateDraft();
    if (status) status.textContent = 'Composition envoyée au coach.';
  } catch (error) {
    console.error('Envoi de composition nutritionnelle impossible', error);
    if (status) status.textContent = error.message || 'Envoi impossible.';
  }
}

function nutritionRenderCoachReports() {
  const root = document.getElementById('coach-nutrition-reports');
  if (!root) return;
  const reports = _nutritionCoachReports.filter(report =>
    ['meal-photo', 'meal-dictation', 'plate-composition'].includes(report.reportType)
  ).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  if (!reports.length) {
    root.innerHTML = '<section class="nutrition-coach-inbox"><h5>Repas à vérifier</h5><p>Aucune photo, dictée ou assiette en attente pour cette période.</p></section>';
    return;
  }
  const aiAvailable = typeof window.deltaGemini?.analyzeNutritionReport === 'function';
  root.innerHTML = `<section class="nutrition-coach-inbox"><h5>Repas décrits par le client</h5><p>Les estimations IA restent des propositions; vérifie-les avant de les ajouter au journal.</p>
    ${reports.map(report => {
      const title = report.reportType === 'meal-photo' ? 'Photo de repas'
        : report.reportType === 'meal-dictation' ? 'Repas dicté' : 'Composition d’assiette';
      const safeReportId = String(report.id || '').replace(/[^A-Za-z0-9_-]/g, '');
      const image = typeof report.photoData === 'string' &&
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(report.photoData)
        ? `<img class="nutrition-coach-report-photo" src="${report.photoData}" alt="Photo du repas envoyée par le client">` : '';
      const analysis = report.analysis;
      const plateItems = Array.isArray(report.items) ? report.items : [];
      return `<article class="nutrition-coach-report">
        <header><div><strong>${title} · ${h(nutritionMealLabel(report.meal))}</strong><small>${h(report.date || '')} · portion ${h(nutritionPortionLabel(report.portionSize) || '—')} · faim après : ${h(nutritionHungerLabel(report.hungerAfter) || '—')}</small></div>
          <span class="nutrition-report-badge">${h(report.status === 'approved' ? 'Ajouté au journal' : report.status === 'reviewed' ? 'À valider' : 'À analyser')}</span></header>
        ${image}
        ${report.description ? `<p class="nutrition-report-description">${h(report.description)}</p>` : ''}
        ${plateItems.length ? `<div class="nutrition-plate-summary">${plateItems.map(item => `<span>${h(item.food)} · ${h(NUTRITION_PLATE_CATEGORIES[item.category] || item.category)} · ${nutritionFormat(item.portions)} part(s)</span>`).join('')}</div>` : ''}
        ${analysis ? `<div class="nutrition-report-analysis"><strong>Proposition IA · à confirmer</strong><p>${h(analysis.summary || '')}</p>
          ${(analysis.items || []).map(item => `<small>${h(item.food)} · ${nutritionFormat(item.grams)} g · ${nutritionFormat(item.kcal)} kcal · P ${nutritionFormat(item.protein)} / G ${nutritionFormat(item.carbs)} / L ${nutritionFormat(item.fat)} g</small>`).join('')}</div>` : ''}
        <div class="nutrition-report-actions">
          ${!analysis && report.reportType !== 'plate-composition' ? `<button class="btn btn-ghost btn-sm" type="button" onclick="nutritionCoachAnalyzeReport('${safeReportId}')" ${aiAvailable ? '' : 'disabled'}>Analyser avec l’IA côté coach</button>` : ''}
          ${analysis && report.status !== 'approved' ? `<button class="btn btn-primary btn-sm" type="button" onclick="nutritionCoachApproveReport('${safeReportId}')">Vérifier et ajouter au journal</button>` : ''}
        </div>
        ${!aiAvailable && report.reportType !== 'plate-composition' && !analysis ? '<small>Analyse IA disponible dans l’application bureau du coach, avec sa clé Gemini configurée.</small>' : ''}
      </article>`;
    }).join('')}
  </section>`;
}

async function nutritionCoachAnalyzeReport(reportId) {
  const report = _nutritionCoachReports.find(item => item.id === reportId);
  if (!report || !currentUser?.isCoach || !window.deltaGemini?.analyzeNutritionReport) {
    toast('Ouvre DELTA sur l’application bureau coach pour analyser ce repas.', 'w');
    return;
  }
  const button = [...document.querySelectorAll('.nutrition-report-actions button')]
    .find(item => item.getAttribute('onclick') === `nutritionCoachAnalyzeReport('${reportId}')`);
  if (button) { button.disabled = true; button.textContent = 'Analyse en cours…'; }
  try {
    const photoData = typeof report.photoData === 'string' &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(report.photoData) ? report.photoData : '';
    const analysis = await window.deltaGemini.analyzeNutritionReport({
      reportType: report.reportType,
      description: report.description || '',
      portionSize: report.portionSize || 'medium',
      hungerAfter: report.hungerAfter || 'some',
      photoBase64: photoData ? photoData.slice(photoData.indexOf(',') + 1) : ''
    });
    const updated = { ...report, analysis, status: 'reviewed', analyzedAt: new Date().toISOString() };
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', currentClient.id, 'photos', reportId), updated);
    _nutritionCoachReports = _nutritionCoachReports.map(item => item.id === reportId ? updated : item);
    nutritionRenderCoachReports();
  } catch (error) {
    console.error('Analyse nutritionnelle coach impossible', error);
    toast(error.message || 'Analyse IA impossible.', 'e');
    if (button) { button.disabled = false; button.textContent = 'Analyser avec l’IA côté coach'; }
  }
}

async function nutritionCoachApproveReport(reportId) {
  const report = _nutritionCoachReports.find(item => item.id === reportId);
  const items = report?.analysis?.items;
  if (!report || !currentUser?.isCoach || !currentClient?.id || !Array.isArray(items) || !items.length) return;
  const validItems = items.slice(0, 12).filter(item =>
    String(item.food || '').trim() && Number(item.grams) > 0 &&
    ['grams', 'kcal', 'protein', 'carbs', 'fat'].every(key => Number.isFinite(Number(item[key]))) &&
    Number(item.grams) <= 10000 && Number(item.kcal) >= 0 && Number(item.kcal) <= Number(item.grams) * 10 &&
    ['protein', 'carbs', 'fat'].every(key => Number(item[key]) >= 0 && Number(item[key]) <= Number(item.grams))
  );
  if (!validItems.length) {
    toast('L’estimation ne contient pas de valeurs utilisables.', 'w');
    return;
  }
  const batch = window.fdb.writeBatch(window.db);
  const updatedAt = new Date().toISOString();
  validItems.forEach((item, index) => {
    const grams = Number(item.grams);
    const id = `nutr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${index}`;
    batch.set(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', currentClient.id, 'nutritionEntries', id), {
      date: report.date,
      meal: report.meal,
      food: String(item.food).slice(0, 120),
      grams,
      unit: 'g',
      kcalPer100: Number(item.kcal) * 100 / grams,
      proteinPer100: Number(item.protein) * 100 / grams,
      carbsPer100: Number(item.carbs) * 100 / grams,
      fatPer100: Number(item.fat) * 100 / grams,
      calories: Number(item.kcal),
      protein: Number(item.protein),
      carbs: Number(item.carbs),
      fat: Number(item.fat),
      source: report.reportType === 'meal-photo' ? 'photo-estimate' : 'voice-estimate',
      portionSize: report.portionSize || 'medium',
      hungerAfter: report.hungerAfter || 'some',
      createdAt: updatedAt,
      updatedAt,
      ...(nutritionActorId() ? { updatedBy: nutritionActorId() } : {})
    });
  });
  const approved = { ...report, status: 'approved', photoData: '', approvedAt: updatedAt, updatedAt };
  batch.set(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', currentClient.id, 'photos', reportId), approved);
  try {
    await batch.commit();
    _nutritionCoachReports = _nutritionCoachReports.map(item => item.id === reportId ? approved : item);
    nutritionRenderCoachReports();
    await loadCoachNutritionEntries();
    toast('Estimation vérifiée et ajoutée au journal.', 's');
  } catch (error) {
    console.error('Validation du repas nutritionnel impossible', error);
    toast('Impossible d’ajouter cette estimation au journal.', 'e');
  }
}

function nutritionUpdateDrinkPreview() {
  const preview = document.getElementById('nutrition-drink-preview');
  const button = document.getElementById('nutrition-add-drink-button');
  const drink = NUTRITION_DRINKS.find(item => item[0] === document.getElementById('nutrition-drink-type')?.value);
  const glasses = Number(document.getElementById('nutrition-drink-count')?.value);
  const volume = Number(document.getElementById('nutrition-drink-volume')?.value);
  const totalMl = glasses * volume;
  const valid = Boolean(drink) && Number.isInteger(glasses) && glasses >= 1 && glasses <= 20 &&
    volume >= 50 && volume <= 1000 && totalMl <= 5000;
  if (button) button.disabled = !valid;
  if (!preview) return;
  if (!valid) {
    preview.textContent = 'Choisis une boisson et un volume valide.';
    return;
  }
  const calories = drink[2] * totalMl / 100;
  preview.textContent = `${glasses} verre${glasses > 1 ? 's' : ''} · ${nutritionFormat(totalMl)} ml · environ ${nutritionFormat(calories)} kcal`;
}

async function nutritionAddDrinkToMeal() {
  const status = document.getElementById('nutrition-drink-feedback');
  const [, label, kcal, protein, carbs, fat] = NUTRITION_DRINKS.find(drink =>
    drink[0] === document.getElementById('nutrition-drink-type')?.value) || [];
  const glasses = Number(document.getElementById('nutrition-drink-count')?.value);
  const volume = Number(document.getElementById('nutrition-drink-volume')?.value);
  const ml = glasses * volume;
  if (!label || !Number.isInteger(glasses) || !(glasses >= 1 && glasses <= 20) ||
      !(volume >= 50 && volume <= 1000) || ml > 5000) {
    if (status) status.textContent = 'Vérifie le nombre de verres et leur volume.';
    return;
  }
  const clientId = nutritionClientId();
  if (!clientId || currentUser?.isCoach) return;
  const context = nutritionReportContext();
  const ratio = ml / 100;
  const idSuffix = Math.random().toString(36).slice(2, 8);
  const entryId = `nutr_${Date.now()}_${idSuffix}`;
  const actorId = nutritionActorId();
  try {
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', entryId), {
      date: context.date,
      meal: context.meal,
      food: `${label} · ${glasses} verre${glasses > 1 ? 's' : ''}`,
      unit: 'ml',
      grams: ml,
      kcalPer100: kcal,
      proteinPer100: protein,
      carbsPer100: carbs,
      fatPer100: fat,
      calories: Math.round(kcal * ratio * 10) / 10,
      protein: Math.round(protein * ratio * 10) / 10,
      carbs: Math.round(carbs * ratio * 10) / 10,
      fat: Math.round(fat * ratio * 10) / 10,
      source: 'drink',
      portionSize: context.portionSize,
      hungerAfter: context.hungerAfter,
      createdAt: context.updatedAt,
      updatedAt: context.updatedAt,
      ...(actorId ? { updatedBy: actorId } : {})
    });
    if (status) status.textContent = `${glasses} verre${glasses > 1 ? 's' : ''} de ${label.toLowerCase()} ajouté${glasses > 1 ? 's' : ''}.`;
    const countInput = document.getElementById('nutrition-drink-count');
    if (countInput) countInput.value = '1';
    nutritionUpdateDrinkPreview();
    await loadClientNutritionEntries();
  } catch (error) {
    console.error('Ajout boisson nutritionnelle impossible', error);
    if (status) status.textContent = 'Impossible d’ajouter la boisson. Vérifie ta connexion.';
  }
}

async function nutritionSaveCustomGoals() {
  const clientId = nutritionClientId();
  const date = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  if (!clientId || currentUser?.isCoach) return;
  const values = {};
  for (const [index, goal] of (_nutritionTargets.customGoals || []).entries()) {
    const raw = document.querySelector(`.nutrition-custom-actual[data-goal-index="${index}"]`)?.value ?? '';
    if (raw.trim() === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 100000) {
      toast(`Vérifie la valeur pour « ${goal.name} ».`, 'w');
      return;
    }
    values[goal.name] = value;
  }
  try {
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', `nutritionDailyGoals_${date}`);
    const actorId = nutritionActorId();
    await window.fdb.setDoc(ref, {
      date,
      values,
      updatedAt: new Date().toISOString(),
      ...(actorId ? { updatedBy: actorId } : {})
    });
    await loadClientNutritionEntries();
    toast('Objectifs complémentaires enregistrés.', 's');
  } catch (error) {
    console.error('Enregistrement des objectifs complémentaires impossible', error);
    toast('Impossible d’enregistrer ces objectifs.', 'e');
  }
}

function nutritionUpdatePreview() {
  const gramsValue = document.getElementById('nutrition-grams')?.value;
  const nutrientInputs = ['nutrition-kcal-100', 'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100']
    .map(id => document.getElementById(id)?.value ?? '');
  const grams = Number(gramsValue);
  const [kcal, protein, carbs, fat] = nutrientInputs.map(Number);
  const preview = document.getElementById('nutrition-entry-preview');
  if (!preview) return;
  if (!(grams > 0) || nutrientInputs.some(value => value.trim() === '') ||
      ![kcal, protein, carbs, fat].every(Number.isFinite)) {
    preview.textContent = 'Renseigne la quantité et les valeurs nutritionnelles pour voir le calcul de ta portion.';
    return;
  }
  const scale = grams / 100;
  preview.textContent = `Pour ${nutritionFormat(grams)} g : ${nutritionFormat(kcal * scale)} kcal · P ${nutritionFormat(protein * scale)} g · G ${nutritionFormat(carbs * scale)} g · L ${nutritionFormat(fat * scale)} g`;
}

function nutritionResetForm() {
  ['nutrition-entry-id', 'nutrition-food', 'nutrition-barcode', 'nutrition-kcal-100',
    'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100'].forEach(id => {
    const field = document.getElementById(id);
    if (field) field.value = '';
  });
  const grams = document.getElementById('nutrition-grams');
  if (grams) grams.value = '100';
  const meal = document.getElementById('nutrition-meal');
  if (meal) meal.value = 'breakfast';
  _nutritionFoodSearchResults = [];
  _nutritionFoodSearchIndex = -1;
  nutritionHideFoodSuggestions();
  const save = document.getElementById('nutrition-save-button');
  if (save) {
    save.textContent = 'Enregistrer les changements';
    save.classList.add('hidden');
  }
  document.getElementById('nutrition-add-current-button')?.classList.remove('hidden');
  const manualValues = document.getElementById('nutrition-manual-values');
  if (manualValues) manualValues.open = false;
  document.getElementById('nutrition-form-title').textContent = 'Ajouter un ingrédient';
  document.getElementById('nutrition-cancel-edit')?.classList.add('hidden');
  _nutritionEntrySource = 'manual';
  nutritionUpdatePreview();
}

function nutritionEditEntry(id) {
  const entry = _clientNutritionEntries.find(item => item.id === id);
  if (!entry) return;
  document.getElementById('nutrition-entry-id').value = entry.id;
  document.getElementById('nutrition-meal').value = entry.meal;
  document.getElementById('nutrition-food').value = entry.food;
  document.getElementById('nutrition-barcode').value = entry.barcode || '';
  document.getElementById('nutrition-grams').value = entry.grams;
  document.getElementById('nutrition-kcal-100').value = entry.kcalPer100;
  document.getElementById('nutrition-protein-100').value = entry.proteinPer100;
  document.getElementById('nutrition-carbs-100').value = entry.carbsPer100;
  document.getElementById('nutrition-fat-100').value = entry.fatPer100;
  const manualValues = document.getElementById('nutrition-manual-values');
  if (manualValues) manualValues.open = true;
  document.getElementById('nutrition-add-current-button')?.classList.add('hidden');
  document.getElementById('nutrition-form-title').textContent = 'Modifier un aliment';
  document.getElementById('nutrition-save-button').classList.remove('hidden');
  document.getElementById('nutrition-save-button').textContent = 'Enregistrer les changements';
  document.getElementById('nutrition-cancel-edit').classList.remove('hidden');
  _nutritionEntrySource = entry.source || 'manual';
  nutritionUpdatePreview();
  document.getElementById('nutrition-form-title').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function nutritionSaveEntry() {
  const entryId = document.getElementById('nutrition-entry-id')?.value;
  if (!entryId) {
    nutritionAddCurrentFoodToMeal();
    return;
  }
  const clientId = nutritionClientId();
  if (!clientId || currentUser?.isCoach) return;
  const food = document.getElementById('nutrition-food')?.value.trim();
  const gramsInput = document.getElementById('nutrition-grams')?.value || '';
  const nutrientInputs = ['nutrition-kcal-100', 'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100']
    .map(id => document.getElementById(id)?.value ?? '');
  const grams = Number(gramsInput);
  const [kcalPer100, proteinPer100, carbsPer100, fatPer100] = nutrientInputs.map(Number);
  const nutrientValues = [kcalPer100, proteinPer100, carbsPer100, fatPer100];
  if (!food || !(grams > 0 && grams <= 10000) || nutrientInputs.some(value => value.trim() === '') ||
      !nutrientValues.every(value => Number.isFinite(value) && value >= 0) ||
      kcalPer100 > 1000 || [proteinPer100, carbsPer100, fatPer100].some(value => value > 100)) {
    toast('Vérifie le nom, la quantité et les valeurs pour 100 g.', 'w');
    return;
  }
  const date = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  const scale = grams / 100;
  const actorId = nutritionActorId();
  const entry = {
    date,
    meal: document.getElementById('nutrition-meal')?.value || 'snack',
    food,
    barcode: document.getElementById('nutrition-barcode')?.value.trim() || '',
    grams,
    kcalPer100,
    proteinPer100,
    carbsPer100,
    fatPer100,
    calories: Math.round(kcalPer100 * scale * 10) / 10,
    protein: Math.round(proteinPer100 * scale * 10) / 10,
    carbs: Math.round(carbsPer100 * scale * 10) / 10,
    fat: Math.round(fatPer100 * scale * 10) / 10,
    source: _nutritionEntrySource,
    updatedAt: new Date().toISOString(),
    ...(actorId ? { updatedBy: actorId } : {})
  };
  if (!entryId) entry.createdAt = entry.updatedAt;
  try {
    const ref = entryId
      ? window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', entryId)
      : window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', `nutr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    await window.fdb.setDoc(ref, entry);
    nutritionResetForm();
    await loadClientNutritionEntries();
    toast(entryId ? 'Aliment modifié.' : 'Aliment ajouté au journal.', 's');
  } catch (error) {
    console.error('Enregistrement nutritionnel impossible', error);
    toast('Enregistrement impossible. Vérifie les règles Firestore.', 'e');
  }
}

function nutritionAddCurrentFoodToMeal() {
  const food = document.getElementById('nutrition-food')?.value.trim();
  const grams = document.getElementById('nutrition-grams')?.value || '';
  const values = ['nutrition-kcal-100', 'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100']
    .map(id => document.getElementById(id)?.value ?? '');
  const nutrients = values.map(Number);
  if (!food || !(Number(grams) > 0 && Number(grams) <= 10000) ||
      values.some(value => String(value).trim() === '') ||
      !nutrients.every(Number.isFinite) || nutrients[0] > 1000 || nutrients.slice(1).some(value => value > 100)) {
    toast('Renseigne l’aliment, la quantité et les valeurs de l’étiquette.', 'w');
    return;
  }
  nutritionAddMealDraftItem({
    food,
    barcode: document.getElementById('nutrition-barcode')?.value.trim() || '',
    grams: Number(grams),
    kcalPer100: nutrients[0],
    proteinPer100: nutrients[1],
    carbsPer100: nutrients[2],
    fatPer100: nutrients[3],
    source: _nutritionEntrySource
  }, { focusQuantity: false });
  document.getElementById('nutrition-manual-values').open = false;
  toast('Aliment ajouté au repas. Tu peux continuer à chercher.', 's');
}

function nutritionAddMealDraftItem(item, { focusQuantity = true } = {}) {
  _nutritionMealDraftItems.push({ ...item, grams: item.grams ?? '' });
  nutritionHideFoodSuggestions();
  const input = document.getElementById('nutrition-food');
  if (input) input.value = '';
  const barcode = document.getElementById('nutrition-barcode');
  if (barcode) barcode.value = '';
  ['nutrition-kcal-100', 'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100']
    .forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; });
  _nutritionEntrySource = 'manual';
  nutritionRenderMealDraft();
  if (focusQuantity) {
    const index = _nutritionMealDraftItems.length - 1;
    window.setTimeout(() => {
      const quantity = document.getElementById(`nutrition-meal-draft-grams-${index}`);
      quantity?.focus({ preventScroll: true });
      quantity?.select();
    }, 0);
  }
}

function nutritionMealDraftItemTotals(item) {
  const grams = Number(item.grams);
  if (!(grams > 0 && grams <= 10000) ||
      ![item.kcalPer100, item.proteinPer100, item.carbsPer100, item.fatPer100].every(Number.isFinite)) {
    return { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  }
  const ratio = grams / 100;
  return {
    kcal: item.kcalPer100 * ratio,
    protein: item.proteinPer100 * ratio,
    carbs: item.carbsPer100 * ratio,
    fat: item.fatPer100 * ratio
  };
}

function nutritionMealDraftTotals() {
  return _nutritionMealDraftItems.reduce((sum, item) => {
    const itemTotals = nutritionMealDraftItemTotals(item);
    sum.kcal += itemTotals.kcal;
    sum.protein += itemTotals.protein;
    sum.carbs += itemTotals.carbs;
    sum.fat += itemTotals.fat;
    return sum;
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

function nutritionMealDraftSummaryText() {
  const totals = nutritionMealDraftTotals();
  const complete = _nutritionMealDraftItems.length > 0 && _nutritionMealDraftItems.every(nutritionMealDraftItemIsComplete);
  const prefix = complete ? 'TOTAL DU REPAS' : 'TOTAL PARTIEL';
  const suffix = complete ? '' : ' · complète les quantités';
  return `${prefix} · ${nutritionFormat(totals.kcal)} kcal · P ${nutritionFormat(totals.protein)} g · G ${nutritionFormat(totals.carbs)} g · L ${nutritionFormat(totals.fat)} g${suffix}`;
}

function nutritionMealDraftItemMetrics(item) {
  const grams = Number(item.grams);
  if (!(grams > 0 && grams <= 10000)) return 'Saisis la quantité pour calculer les macros.';
  const totals = nutritionMealDraftItemTotals(item);
  return `${nutritionFormat(totals.kcal)} kcal · P ${nutritionFormat(totals.protein)} g · G ${nutritionFormat(totals.carbs)} g · L ${nutritionFormat(totals.fat)} g`;
}

function nutritionMealDraftItemIsComplete(item) {
  const grams = Number(item.grams);
  const values = [item.kcalPer100, item.proteinPer100, item.carbsPer100, item.fatPer100];
  return grams > 0 && grams <= 10000 &&
    values.every(Number.isFinite) && item.kcalPer100 >= 0 && item.kcalPer100 <= 1000 &&
    [item.proteinPer100, item.carbsPer100, item.fatPer100].every(value => value >= 0 && value <= 100);
}

function nutritionRenderMealDraft() {
  const list = document.getElementById('nutrition-meal-draft-list');
  const count = document.getElementById('nutrition-meal-draft-count');
  const total = document.getElementById('nutrition-meal-draft-total');
  const save = document.getElementById('nutrition-save-meal-button');
  const clear = document.getElementById('nutrition-clear-meal-draft');
  if (!list || !count || !total || !save) return;
  const items = _nutritionMealDraftItems;
  count.textContent = items.length
    ? `${items.length} ingrédient${items.length > 1 ? 's' : ''} · entre les quantités dans les lignes`
    : 'Choisis un aliment pour commencer.';
  if (clear) clear.classList.toggle('hidden', !items.length);
  list.innerHTML = items.map((item, index) => `
    <article class="nutrition-meal-draft-item" data-index="${index}">
      <div class="nutrition-meal-draft-item-heading">
        <strong>${h(item.food)}</strong>
        <button type="button" class="nutrition-meal-draft-remove" aria-label="Retirer ${h(item.food)}" onclick="nutritionRemoveMealDraftItem(${index})">×</button>
      </div>
      <div class="nutrition-meal-draft-item-details">
        <label>Quantité (${h(item.unit || 'g')})
          <input id="nutrition-meal-draft-grams-${index}" class="inp" type="number" min="0.1" max="10000" step="1" inputmode="decimal" placeholder="ex. 150" value="${h(item.grams)}" oninput="nutritionUpdateMealDraftQuantity(${index},this.value)">
        </label>
        <span id="nutrition-meal-draft-metrics-${index}" class="nutrition-meal-draft-item-metrics">${nutritionMealDraftItemMetrics(item)}</span>
      </div>
    </article>`).join('');
  const complete = items.length > 0 && items.every(nutritionMealDraftItemIsComplete);
  save.disabled = !complete;
  total.textContent = items.length ? nutritionMealDraftSummaryText() : '';
}

function nutritionUpdateMealDraftQuantity(index, value) {
  const item = _nutritionMealDraftItems[index];
  if (!item) return;
  item.grams = value;
  const metrics = document.getElementById(`nutrition-meal-draft-metrics-${index}`);
  if (metrics) metrics.textContent = nutritionMealDraftItemMetrics(item);
  const items = _nutritionMealDraftItems;
  const save = document.getElementById('nutrition-save-meal-button');
  if (save) save.disabled = !items.length || !items.every(nutritionMealDraftItemIsComplete);
  const total = document.getElementById('nutrition-meal-draft-total');
  if (total) total.textContent = nutritionMealDraftSummaryText();
}

function nutritionRemoveMealDraftItem(index) {
  _nutritionMealDraftItems.splice(index, 1);
  nutritionRenderMealDraft();
  document.getElementById('nutrition-food')?.focus({ preventScroll: true });
}

function nutritionClearMealDraft() {
  _nutritionMealDraftItems = [];
  nutritionRenderMealDraft();
  document.getElementById('nutrition-food')?.focus({ preventScroll: true });
}

async function nutritionSaveMealDraft() {
  const clientId = nutritionClientId();
  const items = _nutritionMealDraftItems;
  if (!clientId || currentUser?.isCoach || !items.length) return;
  if (!items.every(nutritionMealDraftItemIsComplete)) {
    toast('Vérifie les quantités et les macros de chaque ingrédient avant d’enregistrer.', 'w');
    return;
  }
  const date = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  const meal = document.getElementById('nutrition-meal')?.value || 'snack';
  const batch = window.fdb.writeBatch(window.db);
  const updatedAt = new Date().toISOString();
  const actorId = nutritionActorId();
  items.forEach((item, index) => {
    const grams = Number(item.grams);
    const ratio = grams / 100;
    const entryId = `nutr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${index}`;
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', entryId);
    batch.set(ref, {
      date,
      meal,
      food: item.food,
      barcode: item.barcode || '',
      unit: item.unit || 'g',
      grams,
      kcalPer100: item.kcalPer100,
      proteinPer100: item.proteinPer100,
      carbsPer100: item.carbsPer100,
      fatPer100: item.fatPer100,
      calories: Math.round(item.kcalPer100 * ratio * 10) / 10,
      protein: Math.round(item.proteinPer100 * ratio * 10) / 10,
      carbs: Math.round(item.carbsPer100 * ratio * 10) / 10,
      fat: Math.round(item.fatPer100 * ratio * 10) / 10,
      source: item.source || 'manual',
      portionSize: document.getElementById('nutrition-portion-size')?.value || 'medium',
      hungerAfter: document.getElementById('nutrition-hunger-after')?.value || 'some',
      ...(item.ciqualCode ? { ciqualCode: item.ciqualCode } : {}),
      updatedAt,
      createdAt: updatedAt,
      ...(actorId ? { updatedBy: actorId } : {})
    });
  });
  try {
    await batch.commit();
    const savedMeal = meal;
    _nutritionMealDraftItems = [];
    nutritionRenderMealDraft();
    nutritionResetForm();
    const mealSelect = document.getElementById('nutrition-meal');
    if (mealSelect) mealSelect.value = savedMeal;
    await loadClientNutritionEntries();
    toast(`Repas enregistré (${items.length} ingrédients).`, 's');
  } catch (error) {
    console.error('Enregistrement du repas impossible', error);
    toast('Repas non enregistré. Vérifie ta connexion puis réessaie.', 'e');
  }
}

async function nutritionDeleteEntry(id) {
  const clientId = nutritionClientId();
  if (!clientId || currentUser?.isCoach || !window.confirm('Supprimer cet aliment du journal ?')) return;
  try {
    await window.fdb.deleteDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', id));
    await loadClientNutritionEntries();
    toast('Aliment supprimé du journal.', 'i');
  } catch (error) {
    console.error('Suppression nutritionnelle impossible', error);
    toast('Suppression impossible.', 'e');
  }
}

async function nutritionLookupBarcode() {
  const input = document.getElementById('nutrition-barcode');
  const barcode = input?.value.trim();
  if (!barcode || !/^\d{8,14}$/.test(barcode)) {
    toast('Saisis un code-barres valide (8 à 14 chiffres).', 'w');
    return;
  }
  try {
    toast('Recherche du produit…', 'i');
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,code,nutriments`, {
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`Open Food Facts HTTP ${response.status}`);
    const result = await response.json();
    const product = result.product;
    if (result.status !== 1 || !product) {
      toast('Produit non trouvé. Tu peux saisir les valeurs de l’étiquette.', 'w');
      return;
    }
    const nutrients = product.nutriments || {};
    const kcal = Number(nutrients['energy-kcal_100g']);
    const kj = Number(nutrients['energy_100g']);
    const name = [product.product_name, product.brands].filter(Boolean).join(' — ');
    document.getElementById('nutrition-food').value = name || `Produit ${barcode}`;
    document.getElementById('nutrition-barcode').value = product.code || barcode;
    document.getElementById('nutrition-kcal-100').value = Number.isFinite(kcal) && kcal > 0
      ? kcal : Number.isFinite(kj) ? kj / 4.184 : '';
    document.getElementById('nutrition-protein-100').value = nutrients.proteins_100g ?? '';
    document.getElementById('nutrition-carbs-100').value = nutrients.carbohydrates_100g ?? '';
    document.getElementById('nutrition-fat-100').value = nutrients.fat_100g ?? '';
    _nutritionEntrySource = 'barcode';
    nutritionUpdatePreview();
    const values = ['nutrition-kcal-100', 'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100']
      .map(id => document.getElementById(id)?.value ?? '');
    if (values.every(value => String(value).trim() !== '' && Number.isFinite(Number(value)))) {
      nutritionAddMealDraftItem({
        food: name || `Produit ${barcode}`,
        barcode: product.code || barcode,
        grams: '',
        kcalPer100: Number(values[0]),
        proteinPer100: Number(values[1]),
        carbsPer100: Number(values[2]),
        fatPer100: Number(values[3]),
        source: 'barcode'
      });
      toast('Produit ajouté au repas. Saisis sa quantité pour continuer.', 's');
    } else {
      document.getElementById('nutrition-manual-values').open = true;
      toast('Produit trouvé, mais ses macros sont incomplètes. Complète les valeurs de l’étiquette.', 'w');
    }
  } catch (error) {
    console.error('Recherche code-barres impossible', error);
    toast('Recherche indisponible. Vérifie ta connexion ou saisis les valeurs manuellement.', 'e');
  }
}

function _nutritionBarcodeScannerUi() {
  let scanner = document.getElementById('nutrition-live-barcode-scanner');
  if (scanner) return scanner;
  scanner = document.createElement('div');
  scanner.id = 'nutrition-live-barcode-scanner';
  scanner.className = 'nutrition-live-barcode-scanner hidden';
  scanner.setAttribute('role', 'dialog');
  scanner.setAttribute('aria-modal', 'true');
  scanner.setAttribute('aria-labelledby', 'nutrition-live-barcode-title');
  scanner.innerHTML = `<section class="nutrition-live-barcode-panel">
    <header><div><span class="mobile-eyebrow">SCAN PRODUIT</span><h2 id="nutrition-live-barcode-title">Code-barres</h2></div>
      <button type="button" class="nutrition-capture-close" onclick="nutritionCloseBarcodeScanner()" aria-label="Fermer le scanner">×</button></header>
    <div class="nutrition-live-camera"><video id="nutrition-barcode-video" autoplay muted playsinline></video><div class="nutrition-live-scan-frame" aria-hidden="true"></div></div>
    <p id="nutrition-barcode-scan-status" role="status" aria-live="polite">Place le code au centre de l’image.</p>
    <div class="nutrition-live-barcode-actions">
      <button type="button" class="btn btn-ghost btn-sm" onclick="nutritionUseBarcodePhotoFallback()">Prendre une photo</button>
      <button type="button" class="btn btn-ghost btn-sm" onclick="nutritionManualBarcodeEntry()">Saisie manuelle</button>
    </div>
  </section>`;
  scanner.addEventListener('click', event => {
    if (event.target === scanner) nutritionCloseBarcodeScanner();
  });
  document.body.appendChild(scanner);
  return scanner;
}

async function nutritionEnsureZXingReader(status) {
  if (window.ZXing?.BrowserMultiFormatReader) return true;
  const nutritionScript = [...document.scripts].find(script => /(?:^|\/)nutrition\.js(?:[?#]|$)/.test(script.src));
  const localReaderUrl = new URL('zxing-barcode.js', nutritionScript?.src || document.baseURI).href;
  const sources = [
    ['nutrition-zxing-local', localReaderUrl],
    ['nutrition-zxing-jsdelivr', 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'],
    ['nutrition-zxing-unpkg', 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js']
  ];
  for (const [index, [id, src]] of sources.entries()) {
    if (status) {
      status.textContent = index === 0
        ? 'Caméra active · préparation du lecteur de codes-barres…'
        : 'Caméra active · nouvel essai de chargement du lecteur…';
    }
    try {
      await nutritionLoadScriptOnce(id, src, id === 'nutrition-zxing-local' ? 5000 : 7000);
      if (window.ZXing?.BrowserMultiFormatReader) return true;
    } catch (error) {
      console.warn('Lecteur code-barres indisponible sur cette source', error);
    }
  }
  return Boolean(window.ZXing?.BrowserMultiFormatReader);
}

async function nutritionStartZXingVideoReader(video, status) {
  if (_nutritionZXingReader) return true;
  if (!await nutritionEnsureZXingReader(status)) {
    if (status) status.textContent = 'Lecteur indisponible. Prends une photo du code ou saisis-le manuellement.';
    nutritionStopBarcodeCamera();
    return false;
  }
  const reader = new window.ZXing.BrowserMultiFormatReader();
  _nutritionZXingReader = reader;
  let startTimeout = 0;
  try {
    await Promise.race([
      reader.decodeFromVideoElementContinuously(video, result => {
        if (result) nutritionUseDetectedBarcode(result.getText());
      }),
      new Promise((_, reject) => {
        startTimeout = window.setTimeout(() => reject(new Error('Le lecteur ne reçoit pas le signal vidéo.')), 10000);
      })
    ]);
    window.clearTimeout(startTimeout);
    if (status) status.textContent = 'Scanner prêt · cadre le code-barres bien à plat.';
    return true;
  } catch (error) {
    window.clearTimeout(startTimeout);
    console.warn('Démarrage du lecteur vidéo code-barres impossible', error);
    _nutritionZXingReader = null;
    reader.reset?.();
    if (status) status.textContent = 'Lecteur vidéo indisponible. Prends une photo du code ou saisis-le manuellement.';
    nutritionStopBarcodeCamera();
    return false;
  }
}

async function nutritionStartBarcodeScanner() {
  _nutritionBarcodeNativeFailures = 0;
  const details = document.getElementById('nutrition-capture-details');
  if (details) details.open = true;
  const scanner = _nutritionBarcodeScannerUi();
  scanner.classList.remove('hidden');
  document.body.classList.add('nutrition-barcode-scanning');
  const status = document.getElementById('nutrition-barcode-scan-status');
  const video = document.getElementById('nutrition-barcode-video');
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
    if (status) status.textContent = 'Autorise la caméra depuis une page sécurisée, ou saisis le code manuellement.';
    return;
  }
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('autoplay', '');
  video.setAttribute('muted', '');
  if (status) status.textContent = 'Demande l’autorisation de la caméra…';

  let cameraPermissionTimedOut = false;
  let permissionTimer = 0;
  const cameraRequest = navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
  }).then(stream => {
    if (cameraPermissionTimedOut) {
      stream.getTracks().forEach(track => track.stop());
      return null;
    }
    return stream;
  });
  const cameraPromise = Promise.race([
    cameraRequest,
    new Promise((_, reject) => {
      permissionTimer = window.setTimeout(() => {
        cameraPermissionTimedOut = true;
        reject(new Error('La demande d’autorisation caméra n’a pas abouti.'));
      }, 15000);
    })
  ]);

  // Request camera access directly from the tap; loading a decoder first can
  // lose the browser's permission prompt context on mobile.
  const decoderReady = (async () => {
    if (window.BarcodeDetector) {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats?.();
        const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(format => !supported || supported.includes(format));
        if (formats.length) {
          try { _nutritionBarcodeDetector = new window.BarcodeDetector({ formats }); }
          catch (error) { console.warn('BarcodeDetector indisponible, passage au lecteur de secours', error); }
        }
      } catch (error) {
        console.warn('Formats BarcodeDetector indisponibles, passage au lecteur de secours', error);
      }
    }
    if (_nutritionBarcodeDetector) return true;

    return nutritionEnsureZXingReader(status);
  })();

  try {
    _nutritionBarcodeStream = await cameraPromise;
    window.clearTimeout(permissionTimer);
    if (!_nutritionBarcodeStream) throw new Error('Caméra indisponible.');
    video.srcObject = _nutritionBarcodeStream;
    if (!_nutritionBarcodeDetector) {
      if (status) status.textContent = 'Caméra active · chargement du lecteur de codes-barres…';
      if (!await decoderReady) {
        if (status) status.textContent = 'Lecteur indisponible. Caméra arrêtée : prends une photo du code ou saisis-le manuellement.';
        nutritionStopBarcodeCamera();
        return;
      }
      if (!await nutritionStartZXingVideoReader(video, status)) return;
      return;
    }
    await video.play();
    if (!video.videoWidth) {
      await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('La vidéo de la caméra ne démarre pas.')), 5000);
        video.addEventListener('loadedmetadata', () => { window.clearTimeout(timeout); resolve(); }, { once: true });
      });
    }
    if (status) status.textContent = 'Caméra active · centre le code dans le cadre.';
    _nutritionBarcodeNativeFailures = 0;
    _nutritionBarcodeLoopBusy = false;
    _nutritionScanBarcodeFrame();
  } catch (error) {
    console.warn('Ouverture du scanner code-barres impossible', error);
    const message = error?.name === 'NotAllowedError' || error?.name === 'SecurityError'
      ? 'Accès caméra refusé. Autorise la caméra dans les réglages du navigateur, puis réessaie.'
      : error?.name === 'NotFoundError'
        ? 'Aucune caméra détectée. Prends une photo ou saisis le code manuellement.'
        : error?.name === 'NotReadableError'
          ? 'La caméra est déjà utilisée par une autre application. Ferme-la puis réessaie.'
          : 'La caméra n’a pas pu démarrer. Prends une photo ou saisis le code.';
    if (status) status.textContent = message;
    nutritionStopBarcodeCamera();
  } finally {
    window.clearTimeout(permissionTimer);
  }
}

async function _nutritionScanBarcodeFrame() {
  if (!_nutritionBarcodeStream || !_nutritionBarcodeDetector) return;
  const video = document.getElementById('nutrition-barcode-video');
  const now = performance.now();
  if (!_nutritionBarcodeLoopBusy && now - _nutritionBarcodeLastScanAt > 150 && video?.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    _nutritionBarcodeLastScanAt = now;
    _nutritionBarcodeLoopBusy = true;
    try {
      const codes = await _nutritionBarcodeDetector.detect(video);
      if (codes.length) {
        await nutritionUseDetectedBarcode(codes[0].rawValue);
        return;
      }
    } catch (error) {
      console.warn('Lecture de la caméra impossible', error);
      _nutritionBarcodeNativeFailures++;
      if (_nutritionBarcodeNativeFailures >= 3) {
        _nutritionBarcodeDetector = null;
        const status = document.getElementById('nutrition-barcode-scan-status');
        if (status) status.textContent = 'Le lecteur natif ne répond pas · démarrage du lecteur de secours…';
        await nutritionStartZXingVideoReader(video, status);
        return;
      }
    } finally {
      _nutritionBarcodeLoopBusy = false;
    }
  }
  _nutritionBarcodeFrame = window.requestAnimationFrame(_nutritionScanBarcodeFrame);
}

async function nutritionUseDetectedBarcode(value) {
  const barcode = String(value || '').replace(/\D/g, '');
  if (!/^\d{8,14}$/.test(barcode)) return;
  nutritionCloseBarcodeScanner();
  const input = document.getElementById('nutrition-barcode');
  if (input) input.value = barcode;
  await nutritionLookupBarcode();
}

function nutritionStopBarcodeCamera() {
  _nutritionZXingReader?.reset?.();
  _nutritionZXingReader = null;
  if (_nutritionBarcodeFrame) window.cancelAnimationFrame(_nutritionBarcodeFrame);
  _nutritionBarcodeFrame = 0;
  _nutritionBarcodeStream?.getTracks().forEach(track => track.stop());
  _nutritionBarcodeStream = null;
  _nutritionBarcodeDetector = null;
  _nutritionBarcodeLoopBusy = false;
  _nutritionBarcodeNativeFailures = 0;
  const video = document.getElementById('nutrition-barcode-video');
  if (video) video.srcObject = null;
}

function nutritionCloseBarcodeScanner() {
  nutritionStopBarcodeCamera();
  document.getElementById('nutrition-live-barcode-scanner')?.classList.add('hidden');
  document.body.classList.remove('nutrition-barcode-scanning');
}

function nutritionManualBarcodeEntry() {
  nutritionCloseBarcodeScanner();
  const input = document.getElementById('nutrition-barcode');
  input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  input?.focus({ preventScroll: true });
}

window.addEventListener('pagehide', nutritionStopBarcodeCamera);

function nutritionUseBarcodePhotoFallback() {
  nutritionCloseBarcodeScanner();
  const details = document.getElementById('nutrition-capture-details');
  if (details) details.open = true;
  const input = document.getElementById('nutrition-barcode-photo');
  if (input) {
    input.value = '';
    input.click();
  }
}

async function nutritionDecodeBarcodePhoto(file) {
  if (!file) return;
  let bitmap;
  let barcode = '';
  try {
    if (window.BarcodeDetector && typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        const supported = await window.BarcodeDetector.getSupportedFormats?.();
        const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(format => !supported || supported.includes(format));
        if (formats.length) {
          const codes = await new window.BarcodeDetector({ formats }).detect(bitmap);
          barcode = codes[0]?.rawValue || '';
        }
      } catch (error) {
        console.warn('Lecture native de la photo impossible, passage à ZXing', error);
      } finally {
        bitmap?.close();
        bitmap = null;
      }
    }

    if (!barcode && await nutritionEnsureZXingReader()) {
      const imageUrl = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.decoding = 'async';
        image.src = imageUrl;
        await image.decode();
        const reader = new window.ZXing.BrowserMultiFormatReader();
        const result = await reader.decodeFromImageElement(image);
        barcode = result?.getText?.() || '';
        reader.reset?.();
      } finally {
        URL.revokeObjectURL(imageUrl);
      }
    }
    if (!barcode) {
      toast('Code non détecté. Essaie avec plus de lumière ou saisis-le manuellement.', 'w');
      return;
    }
    const input = document.getElementById('nutrition-barcode');
    if (input) input.value = barcode;
    await nutritionLookupBarcode();
  } catch (error) {
    console.warn('Décodage photo du code-barres impossible', error);
    toast('Impossible de lire cette photo. Réessaie avec le code bien net ou saisis-le manuellement.', 'w');
  } finally {
    bitmap?.close();
  }
}

function nutritionLoadScriptOnce(id, src, timeoutMs = 10000) {
  const existing = document.getElementById(id);
  if (existing?.dataset.loaded === 'true') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = existing || document.createElement('script');
    const timeout = window.setTimeout(() => {
      script.remove();
      reject(new Error('Délai dépassé pendant le chargement du lecteur.'));
    }, timeoutMs);
    const onLoad = () => {
      window.clearTimeout(timeout);
      script.dataset.loaded = 'true';
      resolve();
    };
    const onError = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('La bibliothèque de reconnaissance ne peut pas être chargée.'));
    };
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    if (!existing) {
      script.id = id;
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

async function nutritionLoadSegmenter() {
  if (_nutritionSegmenter) return _nutritionSegmenter;
  if (_nutritionSegmenterPromise) return _nutritionSegmenterPromise;
  _nutritionSegmenterPromise = (async () => {
    await nutritionLoadScriptOnce(
      'nutrition-tfjs-core',
      'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-core@4.9.0/dist/tf-core.min.js'
    );
    await nutritionLoadScriptOnce(
      'nutrition-tfjs-cpu',
      'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-cpu@4.9.0/dist/tf-backend-cpu.min.js'
    );
    await nutritionLoadScriptOnce(
      'nutrition-tfjs-tflite',
      `${NUTRITION_TFLITE_BASE}/dist/tf-tflite.min.js`
    );
    if (!window.tf || !window.tflite) throw new Error('Le moteur local de reconnaissance est indisponible.');
    await window.tf.setBackend('cpu');
    await window.tf.ready();
    window.tflite.setWasmPath(`${NUTRITION_TFLITE_BASE}/wasm/`);
    const modelUrl = new URL('models/mobile_food_segmenter_v1.tflite', document.baseURI).href;
    _nutritionSegmenter = await window.tflite.loadTFLiteModel(modelUrl);
    return _nutritionSegmenter;
  })().catch(error => {
    _nutritionSegmenterPromise = null;
    throw error;
  });
  return _nutritionSegmenterPromise;
}

async function nutritionLoadFoodDatabase() {
  if (_nutritionFoodItems) return _nutritionFoodItems;
  if (_nutritionFoodItemsPromise) return _nutritionFoodItemsPromise;
  _nutritionFoodItemsPromise = (async () => {
    const url = new URL('nutrition-foods.json', document.baseURI).href;
    const response = await fetch(url);
    if (!response.ok) throw new Error('La base alimentaire locale est indisponible.');
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('Le fichier des aliments est invalide.');
    _nutritionFoodItems = data.items;
    return _nutritionFoodItems;
  })().catch(error => {
    _nutritionFoodItemsPromise = null;
    throw error;
  });
  return _nutritionFoodItemsPromise;
}

function nutritionNormalizeFoodName(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function nutritionFindFoodExact(value) {
  const normalized = nutritionNormalizeFoodName(value);
  if (!normalized || !_nutritionFoodItems) return null;
  return _nutritionFoodItems.find(item => nutritionNormalizeFoodName(item.name) === normalized) || null;
}

function nutritionFindFoodByCode(code) {
  return _nutritionFoodItems?.find(item => String(item.code) === String(code)) || null;
}

function nutritionSearchFoods(value, limit = 5) {
  const query = nutritionNormalizeFoodName(value);
  if (!query || query.length < 2 || !_nutritionFoodItems) return [];
  const wantsFreshCream = /\bcreme\b/.test(query) && /\bfraiche\b/.test(query);
  const terms = query.split(/\s+/).filter(term => !(term === 'fraiche' && query.includes('creme')));
  const searchableQuery = terms.join(' ');
  return _nutritionFoodItems.map(item => {
    const name = nutritionNormalizeFoodName(item.name);
    const matches = terms.filter(term => name.includes(term)).length;
    if (matches !== terms.length) return null;
    if (wantsFreshCream && (!name.startsWith('creme ') ||
        !(/\b\d{1,2}.*mg\b/.test(name) || name.includes('base de creme legere')))) return null;
    const prepared = /\b(cuit|cuite|bouilli|bouillie|grille|grillee|roti|rotie)\b/.test(name);
    const startsAtWordBoundary = name === searchableQuery || name.startsWith(`${searchableQuery} `) ||
      name.startsWith(`${searchableQuery},`);
    const freshCreamPriority = wantsFreshCream
      ? (name.startsWith('creme 30 ') ? 100 : name.startsWith('creme 12 ') || name.startsWith('creme 25 ') ? 70 : 0)
      : 0;
    const milkPriority = query === 'lait'
      ? (name.startsWith('lait demi ecreme ') ? 100 : name.startsWith('lait entier ') ? 80 : name.startsWith('lait ecreme ') ? 50 : 0)
      : 0;
    const staplePriority = query === 'poulet' && name.includes('filet') ? 35
      : query === 'boeuf' && name.includes('steak hache') ? 35
        : 0;
    const rawPriority = /\b(cru|crue)\b/.test(name) ? 8 : 0;
    return {
      item,
      score: (startsAtWordBoundary ? 100 : 0) + freshCreamPriority + milkPriority +
        staplePriority + rawPriority + (prepared ? 5 : 0) - name.length
    };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, limit).map(result => result.item);
}

async function nutritionSearchFoodInput() {
  const input = document.getElementById('nutrition-food');
  const list = document.getElementById('nutrition-food-suggestions');
  const status = document.getElementById('nutrition-food-search-status');
  if (!input || !list) return;
  const query = input.value.trim();
  const request = ++_nutritionFoodSearchRequest;
  _nutritionFoodSearchIndex = -1;
  _nutritionFoodSearchResults = [];
  if (_nutritionEntrySource === 'ciqual' || _nutritionEntrySource === 'barcode') {
    ['nutrition-kcal-100', 'nutrition-protein-100', 'nutrition-carbs-100', 'nutrition-fat-100']
      .forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; });
    const barcode = document.getElementById('nutrition-barcode');
    if (barcode) barcode.value = '';
    _nutritionEntrySource = 'manual';
    nutritionUpdatePreview();
  }
  if (query.length < 2) {
    nutritionHideFoodSuggestions();
    if (status) status.textContent = '';
    return;
  }

  list.classList.remove('hidden');
  list.innerHTML = '<div class="nutrition-food-search-note">Recherche dans la base Ciqual…</div>';
  input.setAttribute('aria-expanded', 'true');
  try {
    await nutritionLoadFoodDatabase();
    if (request !== _nutritionFoodSearchRequest) return;
    _nutritionFoodSearchResults = nutritionSearchFoods(query, 8);
    if (!_nutritionFoodSearchResults.length) {
      list.innerHTML = '<div class="nutrition-food-search-note">Aucun résultat. Essaie un nom plus simple ou continue en saisie manuelle.</div>';
      if (status) status.textContent = 'Aucun aliment trouvé dans la base Ciqual.';
      return;
    }
    list.innerHTML = _nutritionFoodSearchResults.map((item, index) => `
      <button type="button" id="nutrition-food-option-${index}" class="nutrition-food-option" role="option" aria-selected="false" onclick="nutritionSelectFood(${index})">
        <span class="nutrition-food-option-name">${h(item.name)}</span>
        <span class="nutrition-food-option-macros">${nutritionFormat(item.kcal)} kcal · P ${nutritionFormat(item.protein)} g · G ${nutritionFormat(item.carbs)} g · L ${nutritionFormat(item.fat)} g / 100 g</span>
      </button>`).join('');
    if (status) status.textContent = `${_nutritionFoodSearchResults.length} aliments trouvés.`;
  } catch (error) {
    console.error('Chargement de la base Ciqual impossible', error);
    if (request !== _nutritionFoodSearchRequest) return;
    list.innerHTML = '<div class="nutrition-food-search-note">Base alimentaire indisponible. Tu peux saisir les valeurs manuellement.</div>';
    if (status) status.textContent = 'La base alimentaire est indisponible.';
  }
}

function nutritionSelectFood(index) {
  const item = _nutritionFoodSearchResults[index];
  if (!item) return;
  const editingEntry = document.getElementById('nutrition-entry-id')?.value;
  if (!editingEntry) {
    nutritionAddMealDraftItem({
      food: item.name,
      barcode: '',
      grams: '',
      kcalPer100: Number(item.kcal),
      proteinPer100: Number(item.protein),
      carbsPer100: Number(item.carbs),
      fatPer100: Number(item.fat),
      source: 'ciqual',
      ciqualCode: item.code
    });
    return;
  }
  document.getElementById('nutrition-food').value = item.name;
  document.getElementById('nutrition-kcal-100').value = item.kcal;
  document.getElementById('nutrition-protein-100').value = item.protein;
  document.getElementById('nutrition-carbs-100').value = item.carbs;
  document.getElementById('nutrition-fat-100').value = item.fat;
  const barcode = document.getElementById('nutrition-barcode');
  if (barcode) barcode.value = '';
  _nutritionEntrySource = 'ciqual';
  nutritionHideFoodSuggestions();
  document.getElementById('nutrition-manual-values').open = true;
  nutritionUpdatePreview();
}

function nutritionFoodSearchKeydown(event) {
  if (event.key === 'Escape') {
    nutritionHideFoodSuggestions();
    return;
  }
  if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key) || !_nutritionFoodSearchResults.length) return;
  if (event.key === 'Enter') {
    if (_nutritionFoodSearchIndex >= 0) {
      event.preventDefault();
      nutritionSelectFood(_nutritionFoodSearchIndex);
    }
    return;
  }
  event.preventDefault();
  const direction = event.key === 'ArrowDown' ? 1 : -1;
  _nutritionFoodSearchIndex = (_nutritionFoodSearchIndex + direction + _nutritionFoodSearchResults.length)
    % _nutritionFoodSearchResults.length;
  _nutritionFoodSearchResults.forEach((_, index) => {
    const option = document.getElementById(`nutrition-food-option-${index}`);
    const active = index === _nutritionFoodSearchIndex;
    option?.setAttribute('aria-selected', String(active));
    if (active) {
      document.getElementById('nutrition-food')?.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }
  });
}

function nutritionHideFoodSuggestions() {
  _nutritionFoodSearchRequest++;
  _nutritionFoodSearchResults = [];
  _nutritionFoodSearchIndex = -1;
  const input = document.getElementById('nutrition-food');
  const list = document.getElementById('nutrition-food-suggestions');
  if (list) {
    list.classList.add('hidden');
    list.innerHTML = '';
  }
  input?.setAttribute('aria-expanded', 'false');
  input?.removeAttribute('aria-activedescendant');
}

function nutritionPreviewMealPhoto(file) {
  const preview = document.getElementById('nutrition-photo-preview');
  const suggestions = document.getElementById('nutrition-photo-suggestions');
  const status = document.getElementById('nutrition-photo-status');
  if (_nutritionMealPhotoUrl) URL.revokeObjectURL(_nutritionMealPhotoUrl);
  _nutritionMealPhotoUrl = '';
  if (suggestions) suggestions.innerHTML = '';
  window._nutritionPhotoSuggestions = [];
  if (status) status.textContent = '';
  if (!preview) return;
  if (!file) {
    preview.innerHTML = '';
    return;
  }
  if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
    preview.innerHTML = '<p style="color:var(--orange);font-size:.7rem">Choisis une image valide de moins de 20 Mo.</p>';
    document.getElementById('nutrition-meal-photo').value = '';
    return;
  }
  _nutritionMealPhotoUrl = URL.createObjectURL(file);
  preview.innerHTML = `<img src="${_nutritionMealPhotoUrl}" alt="Aperçu du repas" style="display:block;max-width:min(100%,360px);max-height:280px;object-fit:contain;border-radius:.75rem;border:1px solid var(--border)">`;
}

function nutritionClearPhotoAnalysis() {
  if (_nutritionMealPhotoUrl) URL.revokeObjectURL(_nutritionMealPhotoUrl);
  _nutritionMealPhotoUrl = '';
  window._nutritionPhotoSuggestions = [];
  const input = document.getElementById('nutrition-meal-photo');
  const preview = document.getElementById('nutrition-photo-preview');
  const suggestions = document.getElementById('nutrition-photo-suggestions');
  const status = document.getElementById('nutrition-photo-status');
  if (input) input.value = '';
  if (preview) preview.innerHTML = '';
  if (suggestions) suggestions.innerHTML = '';
  if (status) status.textContent = 'Scan effacé · rien n’a été ajouté au journal.';
}

async function nutritionSegmentMealPhoto(file) {
  const [model] = await Promise.all([nutritionLoadSegmenter(), nutritionLoadFoodDatabase()]);
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = NUTRITION_SEGMENTER_SIZE;
  canvas.height = NUTRITION_SEGMENTER_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Impossible de préparer la photo sur cet appareil.');
  context.fillStyle = 'rgb(127, 127, 127)';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / bitmap.width, canvas.height / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  bitmap.close();

  // The bundled TFLite export expects RGB UINT8 pixels in the 0..255 range.
  const input = window.tf.expandDims(window.tf.browser.fromPixels(canvas), 0);
  let output;
  try {
    output = await model.predict(input);
    if (Array.isArray(output)) output = output[0];
    else if (output && typeof output.dataSync !== 'function') {
      output = Object.values(output).find(tensor => tensor && typeof tensor.dataSync === 'function');
    }
    if (!output || typeof output.dataSync !== 'function') {
      throw new Error('Le modèle n’a pas retourné de masque alimentaire exploitable.');
    }
    const shape = output.shape;
    const classes = shape[shape.length - 1];
    const heightOut = shape[shape.length - 3];
    const widthOut = shape[shape.length - 2];
    if (classes !== NUTRITION_FOOD_GROUPS.length || !heightOut || !widthOut) {
      throw new Error('Le format du modèle alimentaire n’est pas reconnu.');
    }
    const values = output.dataSync();
    const pixels = heightOut * widthOut;
    const counts = new Uint32Array(classes);
    const confidenceSums = new Float64Array(classes);
    for (let pixel = 0; pixel < pixels; pixel += 1) {
      const offset = pixel * classes;
      let bestClass = 0;
      let bestScore = -Infinity;
      for (let classIndex = 0; classIndex < classes; classIndex += 1) {
        const score = values[offset + classIndex];
        if (score > bestScore) {
          bestClass = classIndex;
          bestScore = score;
        }
      }
      counts[bestClass] += 1;
      confidenceSums[bestClass] += bestScore;
    }
    const excluded = new Set([0, 23, 24]);
    const minimumPixels = Math.max(400, Math.floor(pixels * 0.004));
    return Array.from(counts.keys())
      .filter(classId => !excluded.has(classId) && NUTRITION_FOOD_GROUPS[classId] && counts[classId] >= minimumPixels)
      .sort((a, b) => counts[b] - counts[a])
      .slice(0, 8)
      .map(classId => {
        const group = NUTRITION_FOOD_GROUPS[classId];
        const record = nutritionFindFoodByCode(NUTRITION_PHOTO_DEFAULT_CODES[classId]);
        return {
          groupId: classId,
          groupLabel: group.label,
          foodName: record?.name || '',
          foodRecord: record,
          grams: group.grams,
          confidence: confidenceSums[classId] / counts[classId],
          areaPercent: counts[classId] / pixels * 100
        };
      });
  } finally {
    input.dispose();
    if (output?.dispose) output.dispose();
  }
}

function nutritionPhotoFoodMetrics(item) {
  const record = item.foodRecord;
  const grams = Number(item.grams);
  if (!record || !(grams > 0)) {
    return '<div style="font-size:.65rem;color:var(--muted);margin-top:.45rem">Choisis un aliment de la table CIQUAL pour calculer ses macros.</div>';
  }
  const ratio = grams / 100;
  return `<div style="font-size:.65rem;color:var(--muted);margin-top:.45rem">
    CIQUAL · ${nutritionFormat(record.kcal)} kcal / 100 g · portion : ${nutritionFormat(record.kcal * ratio)} kcal
    <span style="display:block;margin-top:.15rem">P ${nutritionFormat(record.protein * ratio)} g · G ${nutritionFormat(record.carbs * ratio)} g · L ${nutritionFormat(record.fat * ratio)} g</span>
  </div>`;
}

function nutritionPhotoSearchMarkup(index, query) {
  const matches = nutritionSearchFoods(query);
  if (!query || query.trim().length < 2) return '';
  if (!matches.length) {
    return '<div style="font-size:.62rem;color:var(--muted);margin-top:.3rem">Aucun résultat exact dans CIQUAL. Tu peux saisir les valeurs dans le formulaire manuel.</div>';
  }
  return `<div style="display:flex;flex-direction:column;gap:.25rem;margin-top:.35rem">
    ${matches.map(item => `<button type="button" class="btn btn-ghost btn-sm" style="text-align:left;white-space:normal" onclick="nutritionPhotoSelectFood(${index},${Number(item.code) || 0})">${h(item.name)}</button>`).join('')}
  </div>`;
}

function nutritionRenderPhotoSuggestions() {
  const target = document.getElementById('nutrition-photo-suggestions');
  if (!target) return;
  const items = window._nutritionPhotoSuggestions || [];
  if (!items.length) {
    target.innerHTML = '';
    return;
  }
  target.innerHTML = `<div style="border-top:1px solid var(--border);margin-top:.8rem;padding-top:.8rem">
    <p style="font-size:.68rem;color:var(--muted);margin-bottom:.6rem">Suggestions à vérifier. Les portions en grammes sont des repères de départ. Supprime les éléments faux et ajoute ceux qui manquent.</p>
    ${items.map((item, index) => `<article class="card" style="padding:.8rem;margin-top:.55rem">
      <div style="display:flex;justify-content:space-between;gap:.5rem;align-items:center">
        <div style="font-size:.62rem;color:var(--muted);font-weight:800;text-transform:uppercase">${h(item.groupLabel || 'Ajout manuel')} · zone repérée ${nutritionFormat(item.areaPercent || 0)}%</div>
        <button type="button" class="btn btn-danger btn-sm" onclick="nutritionPhotoRemoveSuggestion(${index})" aria-label="Supprimer cette suggestion">Retirer</button>
      </div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(110px,.35fr);gap:.55rem;margin-top:.55rem;align-items:end">
        <label style="font-size:.64rem;color:var(--muted)">Aliment (modifiable)
          <input id="nutrition-photo-food-${index}" class="inp" type="text" maxlength="120" value="${h(item.foodName || '')}" placeholder="${h(NUTRITION_FOOD_GROUPS[item.groupId]?.example || 'Rechercher un aliment')}" oninput="nutritionPhotoUpdateFood(${index},this.value)" style="margin-top:.25rem">
        </label>
        <label style="font-size:.64rem;color:var(--muted)">Quantité (g)
          <input id="nutrition-photo-grams-${index}" class="inp" type="number" min="1" max="10000" step="1" value="${Number(item.grams) || 100}" oninput="nutritionPhotoUpdateGrams(${index},this.value)" style="margin-top:.25rem">
        </label>
      </div>
      <div id="nutrition-photo-search-${index}">${item.foodRecord ? '' : nutritionPhotoSearchMarkup(index, item.foodName || '')}</div>
      <div id="nutrition-photo-metrics-${index}">${nutritionPhotoFoodMetrics(item)}</div>
    </article>`).join('')}
    <div id="nutrition-photo-total" style="font-size:.72rem;margin-top:.7rem"></div>
    <label style="display:flex;gap:.55rem;align-items:flex-start;margin-top:.7rem;font-size:.68rem;color:var(--muted)">
      <input id="nutrition-photo-confirmed" type="checkbox" onchange="nutritionPhotoUpdateSummary()" style="margin-top:.12rem">
      <span>J’ai vérifié chaque aliment CIQUAL et chaque quantité. L’image ne mesure pas les grammes et les suggestions peuvent être erronées.</span>
    </label>
    <div style="display:flex;gap:.45rem;flex-wrap:wrap;margin-top:.65rem">
      <button type="button" class="btn btn-ghost btn-sm" onclick="nutritionPhotoAddSuggestion()">Ajouter un autre aliment</button>
      <button id="nutrition-photo-save-button" type="button" class="btn btn-primary btn-sm" onclick="nutritionSavePhotoSuggestions()">Confirmer et ajouter ce repas</button>
    </div>
  </div>`;
  nutritionPhotoUpdateSummary();
}

function nutritionPhotoUpdateFood(index, value) {
  nutritionPhotoResetConfirmation();
  const item = window._nutritionPhotoSuggestions?.[index];
  if (!item) return;
  item.foodName = String(value || '');
  item.foodRecord = nutritionFindFoodExact(item.foodName);
  const search = document.getElementById(`nutrition-photo-search-${index}`);
  if (search) search.innerHTML = item.foodRecord ? '' : nutritionPhotoSearchMarkup(index, item.foodName);
  const metrics = document.getElementById(`nutrition-photo-metrics-${index}`);
  if (metrics) metrics.innerHTML = nutritionPhotoFoodMetrics(item);
  nutritionPhotoUpdateSummary();
}

function nutritionPhotoSelectFood(index, code) {
  nutritionPhotoResetConfirmation();
  const item = window._nutritionPhotoSuggestions?.[index];
  const record = nutritionFindFoodByCode(code);
  if (!item || !record) return;
  item.foodName = record.name;
  item.foodRecord = record;
  nutritionRenderPhotoSuggestions();
}

function nutritionPhotoUpdateGrams(index, value) {
  nutritionPhotoResetConfirmation();
  const item = window._nutritionPhotoSuggestions?.[index];
  if (!item) return;
  item.grams = Number(value);
  const metrics = document.getElementById(`nutrition-photo-metrics-${index}`);
  if (metrics) metrics.innerHTML = nutritionPhotoFoodMetrics(item);
  nutritionPhotoUpdateSummary();
}

function nutritionPhotoUpdateSummary() {
  const total = document.getElementById('nutrition-photo-total');
  const save = document.getElementById('nutrition-photo-save-button');
  const confirmed = document.getElementById('nutrition-photo-confirmed')?.checked === true;
  const items = window._nutritionPhotoSuggestions || [];
  if (!total || !save) return;
  const complete = items.length > 0 && items.every(item =>
    item.foodRecord && Number(item.grams) > 0 && Number(item.grams) <= 10000
  );
  const totals = items.reduce((sum, item) => {
    if (!item.foodRecord || !(Number(item.grams) > 0)) return sum;
    const ratio = Number(item.grams) / 100;
    sum.kcal += item.foodRecord.kcal * ratio;
    sum.protein += item.foodRecord.protein * ratio;
    sum.carbs += item.foodRecord.carbs * ratio;
    sum.fat += item.foodRecord.fat * ratio;
    return sum;
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  total.innerHTML = `${complete ? 'Total du repas' : 'Choisis un aliment CIQUAL et une quantité pour chaque ligne'}${items.some(item => !item.foodRecord) ? '' : ` : ${nutritionFormat(totals.kcal)} kcal · P ${nutritionFormat(totals.protein)} g · G ${nutritionFormat(totals.carbs)} g · L ${nutritionFormat(totals.fat)} g`}`;
  total.style.color = complete ? 'var(--gold)' : 'var(--muted)';
  save.disabled = !complete || !confirmed;
}

function nutritionPhotoResetConfirmation() {
  const checkbox = document.getElementById('nutrition-photo-confirmed');
  if (checkbox?.checked) {
    checkbox.checked = false;
    nutritionPhotoUpdateSummary();
  }
}

function nutritionPhotoRemoveSuggestion(index) {
  nutritionPhotoResetConfirmation();
  window._nutritionPhotoSuggestions.splice(index, 1);
  nutritionRenderPhotoSuggestions();
}

function nutritionPhotoAddSuggestion() {
  nutritionPhotoResetConfirmation();
  window._nutritionPhotoSuggestions.push({
    groupId: null,
    groupLabel: 'Ajout manuel',
    foodName: '',
    foodRecord: null,
    grams: 100,
    areaPercent: 0
  });
  nutritionRenderPhotoSuggestions();
  const index = window._nutritionPhotoSuggestions.length - 1;
  document.getElementById(`nutrition-photo-food-${index}`)?.focus();
}

async function nutritionAnalyzeMealPhoto() {
  const file = document.getElementById('nutrition-meal-photo')?.files?.[0];
  const button = document.getElementById('nutrition-photo-analyze-button');
  const status = document.getElementById('nutrition-photo-status');
  if (!file) {
    toast('Prends ou sélectionne une photo du repas.', 'w');
    return;
  }
  if (!currentUser || (currentUser.isCoach && !window._clientAppPreviewMode)) {
    toast('Connecte-toi à ton espace client pour analyser un repas.', 'w');
    return;
  }
  if (button) button.disabled = true;
  if (status) status.textContent = 'Préparation du modèle local et analyse de la photo…';
  try {
    const suggestions = await nutritionSegmentMealPhoto(file);
    window._nutritionPhotoSuggestions = suggestions;
    if (!suggestions.length) {
      if (status) status.textContent = 'Aucune famille alimentaire nette détectée. Ajoute les aliments manuellement ci-dessous.';
      nutritionPhotoAddSuggestion();
      return;
    }
    if (status) status.textContent = 'Analyse terminée sur cet appareil. Vérifie les familles détectées, les aliments et les quantités avant confirmation.';
    nutritionRenderPhotoSuggestions();
  } catch (error) {
    console.error('Analyse locale de la photo impossible', error);
    if (status) status.textContent = 'Reconnaissance indisponible. La photo reste sur cet appareil; tu peux saisir le repas manuellement.';
    toast(error.message || 'Analyse indisponible. Ajoute les aliments manuellement.', 'w', 6000);
    if (!window._nutritionPhotoSuggestions.length) nutritionPhotoAddSuggestion();
  } finally {
    if (button) button.disabled = false;
  }
}

async function nutritionSavePhotoSuggestions() {
  const clientId = nutritionClientId();
  const items = window._nutritionPhotoSuggestions || [];
  if (!clientId || currentUser?.isCoach || !items.length) return;
  const valid = items.every(item => item.foodRecord &&
    Number(item.grams) > 0 && Number(item.grams) <= 10000
  );
  const confirmed = document.getElementById('nutrition-photo-confirmed')?.checked === true;
  if (!confirmed) {
    toast('Confirme que tu as vérifié les aliments et les quantités.', 'w');
    return;
  }
  if (!valid) {
    toast('Choisis un aliment dans les résultats CIQUAL et vérifie chaque quantité.', 'w');
    return;
  }
  const date = document.getElementById('nutrition-date')?.value || nutritionLocalDate();
  const meal = document.getElementById('nutrition-meal')?.value || 'snack';
  const batch = window.fdb.writeBatch(window.db);
  const updatedAt = new Date().toISOString();
  const actorId = nutritionActorId();
  items.forEach((item, index) => {
    const food = item.foodRecord;
    const grams = Number(item.grams);
    const ratio = grams / 100;
    const entryId = `nutr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${index}`;
    const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'nutritionEntries', entryId);
    batch.set(ref, {
      date,
      meal,
      food: food.name,
      barcode: '',
      grams,
      kcalPer100: food.kcal,
      proteinPer100: food.protein,
      carbsPer100: food.carbs,
      fatPer100: food.fat,
      calories: Math.round(food.kcal * ratio * 10) / 10,
      protein: Math.round(food.protein * ratio * 10) / 10,
      carbs: Math.round(food.carbs * ratio * 10) / 10,
      fat: Math.round(food.fat * ratio * 10) / 10,
      source: 'manual',
      ciqualCode: food.code,
      updatedAt,
      createdAt: updatedAt,
      ...(actorId ? { updatedBy: actorId } : {})
    });
  });
  try {
    await batch.commit();
    window._nutritionPhotoSuggestions = [];
    if (_nutritionMealPhotoUrl) URL.revokeObjectURL(_nutritionMealPhotoUrl);
    _nutritionMealPhotoUrl = '';
    const photoInput = document.getElementById('nutrition-meal-photo');
    const photoPreview = document.getElementById('nutrition-photo-preview');
    if (photoInput) photoInput.value = '';
    if (photoPreview) photoPreview.innerHTML = '';
    const confirmation = document.getElementById('nutrition-photo-confirmed');
    if (confirmation) confirmation.checked = false;
    const target = document.getElementById('nutrition-photo-suggestions');
    if (target) target.innerHTML = '<p style="font-size:.7rem;color:var(--gold);margin-top:.75rem">Repas confirmé et ajouté au journal. La photo n’a pas été enregistrée.</p>';
    await loadClientNutritionEntries();
    toast('Repas ajouté au journal.', 's');
  } catch (error) {
    console.error('Enregistrement du repas photo impossible', error);
    toast('Enregistrement impossible. Vérifie la connexion et les règles Firestore.', 'e');
  }
}

function nutritionPlanDate(value, dayOffset = 0) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + dayOffset);
  return nutritionLocalDate(date);
}

function nutritionGoalLabel(goal) {
  return ({
    performance: 'Performance',
    fatLoss: 'Perte de gras',
    fitness: 'Remise en forme',
    muscleGain: 'Prise de masse'
  })[goal] || 'Personnalisé';
}

function nutritionActivityValues(plan = _coachNutritionPlan || {}) {
  const saved = plan.activity || {};
  return {
    neatLevel: document.getElementById('coach-nutrition-neat')?.value || saved.neatLevel || 'moderate',
    stepsPerDay: Number(document.getElementById('coach-nutrition-steps')?.value ?? saved.stepsPerDay) || 0,
    sportHoursPerWeek: Number(document.getElementById('coach-nutrition-sport-hours')?.value ?? saved.sportHoursPerWeek) || 0,
    sportMet: Number(document.getElementById('coach-nutrition-sport-met')?.value ?? saved.sportMet) || 6
  };
}

function nutritionActivityValid(activity) {
  return ['sedentary','light','moderate','active','veryActive'].includes(activity.neatLevel)
    && Number.isFinite(activity.stepsPerDay) && activity.stepsPerDay >= 0 && activity.stepsPerDay <= 50000
    && Number.isFinite(activity.sportHoursPerWeek) && activity.sportHoursPerWeek >= 0 && activity.sportHoursPerWeek <= 40
    && Number.isFinite(activity.sportMet) && activity.sportMet >= 2 && activity.sportMet <= 12;
}

function nutritionCalculateProfile(profile = {}) {
  const weightKg = Number(profile.weightKg);
  const age = Number(profile.age);
  const heightCm = Number(profile.heightCm);
  const method = 'mifflin';
  const activity = profile.activity || {};
  if (!(weightKg >= 25 && weightKg <= 400) || !(age >= 13 && age <= 110) ||
      !(heightCm >= 80 && heightCm <= 250) || !['female', 'male'].includes(profile.sexForEquation)) return null;
  const neatMultipliers = { sedentary: 1.2, light: 1.35, moderate: 1.5, active: 1.65, veryActive: 1.8 };
  const neatLevel = neatMultipliers[activity.neatLevel] ? activity.neatLevel : 'moderate';
  const sportHours = Math.max(0, Math.min(40, Number(activity.sportHoursPerWeek) || 0));
  const sportMet = Math.max(2, Math.min(12, Number(activity.sportMet) || 6));
  const weightLb = weightKg * 2.2046226218;
  const mcdonaldFactor = [14, 15, 16].includes(Number(profile.mcdonaldFactor)) ? Number(profile.mcdonaldFactor) : 15;
  const mcdonaldKcal = weightLb * mcdonaldFactor;
  const mcdonaldRange = { low: Math.round(weightLb * 14), high: Math.round(weightLb * 16) };

  const sexConstant = profile.sexForEquation === 'male' ? 5 : -161;
  const mifflinBase = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const mifflinBmr = mifflinBase + sexConstant;
  const sportKcalPerDay = sportHours * 60 * 3.5 * weightKg * Math.max(0, sportMet - 1) / 200 / 7;
  const mifflinKcal = Math.max(0, mifflinBmr * neatMultipliers[neatLevel] + sportKcalPerDay);
  const mifflinRange = {
    low: Math.round(Math.max(0, (mifflinBase - 161) * neatMultipliers[neatLevel] + sportKcalPerDay)),
    high: Math.round(Math.max(0, (mifflinBase + 5) * neatMultipliers[neatLevel] + sportKcalPerDay))
  };
  const maintenanceKcal = Math.round((method === 'mcdonald' ? mcdonaldKcal : mifflinKcal) / 10) * 10;
  const goal = ['fatLoss', 'muscleGain', 'fitness', 'performance', 'maintenance'].includes(profile.goalType)
    ? profile.goalType : 'maintenance';
  const requestedTarget = Number(profile.goalTargetWeightKg);
  const hasRequestedTarget = Number.isFinite(requestedTarget) && requestedTarget >= 25 && requestedTarget <= 400;
  const legacyChangeKg = Math.max(0, Number(profile.goalChangeKg) || 0);
  const targetWeightKg = hasRequestedTarget
    ? requestedTarget
    : goal === 'fatLoss' || goal === 'fitness'
      ? Math.max(25, weightKg - legacyChangeKg)
      : goal === 'muscleGain' ? Math.min(400, weightKg + legacyChangeKg) : weightKg;
  const changeKg = goal === 'fatLoss' || goal === 'fitness'
    ? Math.max(0, weightKg - targetWeightKg)
    : goal === 'muscleGain' ? Math.max(0, targetWeightKg - weightKg) : 0;
  const weeks = Math.max(0, Math.min(104, Number(profile.targetWeeks) || 0));
  const safeForSelf = age >= 18;
  let bodyFatPercent = Number(profile.bodyFatPercent);
  const hasBodyFat = Number.isFinite(bodyFatPercent) && bodyFatPercent >= 2 && bodyFatPercent <= 70;
  const fatMassKg = safeForSelf && hasBodyFat ? weightKg * bodyFatPercent / 100 : null;
  const mcdonaldFatLossMaximumKg = fatMassKg == null ? null : fatMassKg * 31 * 7 / 3500;
  const cautiousFatLossMaximumKg = fatMassKg == null ? null : fatMassKg * 22 * 7 / 3500;
  const maximumDailyDeficitFromFatKcal = fatMassKg == null ? null : fatMassKg * 2.2046226218 * 31;
  const weeklyRatePercent = weeks && changeKg ? changeKg / weeks / weightKg * 100 : 0;
  const requestedDailyEnergyChange = weeks && changeKg ? changeKg * 7700 / (weeks * 7) : 0;
  const requestedWeeklyKg = weeks && changeKg ? changeKg / weeks : 0;
  const physiologicalWeeklyLossCapKg = Math.min(
    weightKg * .0075,
    mcdonaldFatLossMaximumKg ?? Infinity
  );
  const maximumLossDeficitKcal = Math.min(
    maintenanceKcal * .2,
    physiologicalWeeklyLossCapKg * 7700 / 7,
    maximumDailyDeficitFromFatKcal ?? Infinity
  );
  const maximumWeeklyLossKg = Math.min(physiologicalWeeklyLossCapKg, maximumLossDeficitKcal * 7 / 7700);
  const physiologicalWeeklyGainCapKg = weightKg * .0025;
  const maximumGainSurplusKcal = Math.min(maintenanceKcal * .1, physiologicalWeeklyGainCapKg * 7700 / 7);
  const maximumWeeklyGainKg = Math.min(physiologicalWeeklyGainCapKg, maximumGainSurplusKcal * 7 / 7700);
  const minimumWeeksAtLossCap = maximumWeeklyLossKg > 0 ? Math.ceil(changeKg / maximumWeeklyLossKg) : 0;
  const minimumWeeksAtGainCap = maximumWeeklyGainKg > 0 ? Math.ceil(changeKg / maximumWeeklyGainKg) : 0;
  let appliedDailyEnergyChangeKcal = 0;
  let targetKcal = maintenanceKcal;
  let goalAssessment = 'Maintien estimé; observe les tendances et ajuste avec le coach.';
  let feasibility = 'neutral';
  if (goal === 'fatLoss' || goal === 'fitness') {
    const requestedDeficit = requestedDailyEnergyChange || maintenanceKcal * (goal === 'fitness' ? .05 : .15);
    const cappedDeficit = Math.min(requestedDeficit, maximumLossDeficitKcal);
    appliedDailyEnergyChangeKcal = cappedDeficit;
    targetKcal -= cappedDeficit;
    const exceedsSafePace = requestedWeeklyKg > maximumWeeklyLossKg;
    const exceedsMcDonaldMaximum = mcdonaldFatLossMaximumKg != null && requestedWeeklyKg > mcdonaldFatLossMaximumKg;
    if (exceedsSafePace || exceedsMcDonaldMaximum) {
      feasibility = 'high';
      goalAssessment = `Rythme demandé supérieur au plafond de départ (${nutritionFormat(maximumWeeklyLossKg)} kg/semaine). La cible calorique est plafonnée; vise au moins ${minimumWeeksAtLossCap} semaines et réévalue avec le coach.`;
    } else if (weeklyRatePercent > .5 || requestedDeficit > maximumLossDeficitKcal ||
        (cautiousFatLossMaximumKg != null && requestedWeeklyKg > cautiousFatLossMaximumKg)) {
      feasibility = 'review';
      goalAssessment = 'Rythme soutenu; la proposition reste plafonnée à un déficit modéré. Réévalue la tendance après quelques semaines.';
    } else if (changeKg) {
      feasibility = 'reasonable';
      goalAssessment = 'Rythme indicatif progressif. Le poids réel évolue par paliers; réévalue après quelques semaines.';
    } else {
      goalAssessment = `Déficit de départ modéré de ${goal === 'fitness' ? '5' : '15'} %; ajuste le poids visé et le délai pour suivre la tendance.`;
    }
  } else if (goal === 'muscleGain') {
    const requestedSurplus = requestedDailyEnergyChange || maintenanceKcal * .05;
    appliedDailyEnergyChangeKcal = Math.min(requestedSurplus, maximumGainSurplusKcal);
    targetKcal += appliedDailyEnergyChangeKcal;
    if (requestedWeeklyKg > maximumWeeklyGainKg || requestedSurplus > maximumGainSurplusKcal) {
      feasibility = 'review';
      goalAssessment = `Surplus plafonné à ${nutritionFormat(maximumGainSurplusKcal)} kcal/j et à environ ${nutritionFormat(maximumWeeklyGainKg)} kg/semaine pour limiter le gras. Allonge le délai à environ ${minimumWeeksAtGainCap} semaines et ajuste selon les mesures.`;
    } else if (changeKg) {
      feasibility = 'reasonable';
      goalAssessment = 'Surplus modéré; le poids gagné n’est pas automatiquement du muscle. Ajuste selon la progression en entraînement et les mesures.';
    } else {
      goalAssessment = `Surplus de départ modéré de 5 % (plafond ${nutritionFormat(maximumGainSurplusKcal)} kcal/j); choisis un poids cible et une durée.`;
    }
  }
  if (!safeForSelf) {
    targetKcal = null;
    goalAssessment = 'Moins de 18 ans : pas de cible calorique automatique. Établis le suivi avec un professionnel qualifié et le coach.';
    feasibility = 'professional';
  }
  const targets = targetKcal == null ? null : (() => {
    const kcal = Math.round(targetKcal / 10) * 10;
    const proteinFactor = goal === 'fatLoss' ? 2 : 1.8;
    const protein = Math.round(weightKg * proteinFactor);
    const fat = Math.round(weightKg * .8);
    return { kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) };
  })();
  const methodLabel = method === 'mcdonald'
    ? `Règle de Lyle McDonald · ${mcdonaldFactor} kcal/lb`
    : `Mifflin–St Jeor + NEAT + sport`;
  return {
    maintenanceKcal,
    mcdonaldRange,
    mcdonaldKcal: Math.round(mcdonaldKcal),
    mifflinKcal: Math.round(mifflinKcal),
    mifflinRange,
    targets,
    method,
    methodLabel,
    goalAssessment,
    feasibility,
    weeklyRatePercent: Math.round(weeklyRatePercent * 100) / 100,
    requestedWeeklyKg: Math.round(requestedWeeklyKg * 100) / 100,
    requestedDailyEnergyChange: Math.round(requestedDailyEnergyChange),
    appliedDailyEnergyChangeKcal: Math.round(appliedDailyEnergyChangeKcal),
    fatMassKg: fatMassKg == null ? null : Math.round(fatMassKg * 10) / 10,
    mcdonaldFatLossMaximumKg: mcdonaldFatLossMaximumKg == null ? null : Math.round(mcdonaldFatLossMaximumKg * 100) / 100,
    cautiousFatLossMaximumKg: cautiousFatLossMaximumKg == null ? null : Math.round(cautiousFatLossMaximumKg * 100) / 100,
    maximumDailyDeficitFromFatKcal: maximumDailyDeficitFromFatKcal == null ? null : Math.round(maximumDailyDeficitFromFatKcal),
    practicalWeeklyRangeKg: {
      low: Math.round(weightKg * .005 * 100) / 100,
      high: Math.round(weightKg * .01 * 100) / 100
    },
    maximumWeeklyLossKg: Math.floor(maximumWeeklyLossKg * 100) / 100,
    maximumWeeklyGainKg: Math.floor(maximumWeeklyGainKg * 100) / 100,
    maximumLossDeficitKcal: Math.round(maximumLossDeficitKcal),
    maximumGainSurplusKcal: Math.round(maximumGainSurplusKcal),
    minimumWeeksAtLossCap,
    minimumWeeksAtGainCap,
    targetWeightKg,
    safeForSelf
  };
}

function nutritionEstimateTargets(goal, weight, activity = {}) {
  const savedProfile = _nutritionProfileClientId === nutritionClientId() ? _nutritionProfile : {};
  const currentWeight = Number(weight);
  const sameSavedGoal = savedProfile.goalType === goal;
  const savedTargetWeight = Number(savedProfile.goalTargetWeightKg);
  const birthday = currentClient?.birthday ? new Date(currentClient.birthday) : null;
  const currentGender = String(currentClient?.gender || currentUser?.gender || '').toLowerCase();
  const sexFromClient = ['homme', 'male', 'm'].includes(currentGender) ? 'male'
    : ['femme', 'female', 'f'].includes(currentGender) ? 'female' : '';
  const profile = {
    ...savedProfile,
    weightKg: currentWeight,
    age: Number(savedProfile.age) || (birthday && !Number.isNaN(birthday.getTime())
      ? Math.floor((Date.now() - birthday.getTime()) / 31557600000) : 0),
    heightCm: Number(savedProfile.heightCm) || Number(currentClient?.height) || 0,
    sexForEquation: ['female', 'male'].includes(savedProfile.sexForEquation) ? savedProfile.sexForEquation : sexFromClient,
    method: 'mifflin',
    activity,
    goalType: goal,
    goalChangeKg: sameSavedGoal ? Number(savedProfile.goalChangeKg) || 0 : 0,
    goalTargetWeightKg: sameSavedGoal && savedTargetWeight >= 25 && savedTargetWeight <= 400
      ? savedTargetWeight
      : goal === 'fatLoss' || goal === 'fitness' ? Math.max(25, currentWeight * .95)
        : goal === 'muscleGain' ? Math.min(400, currentWeight * 1.02) : currentWeight,
    targetWeeks: Number(savedProfile.targetWeeks) || 0
  };
  const estimate = nutritionCalculateProfile(profile);
  return estimate?.targets ? { ...estimate.targets, method: estimate.methodLabel } : null;
}

function nutritionProfileButtonMarkup(role, profile = _nutritionProfile) {
  const lastUpdate = profile?.updatedAt
    ? `Dernière mise à jour · ${new Date(profile.updatedAt).toLocaleDateString('fr-FR')}`
    : 'Questionnaire guidé · activité, profil, objectif et délai';
  return `<div class="nutrition-profile-entry-card">
    <div><span class="mobile-eyebrow">${role === 'coach' ? 'PROFIL CLIENT' : 'TES REPÈRES'}</span>
      <strong>${profile?.estimate?.targets ? `${nutritionFormat(profile.estimate.targets.kcal)} kcal · proposition personnelle` : 'Estimer mes besoins'}</strong>
      <small>${h(lastUpdate)}</small></div>
    <button type="button" class="btn btn-ghost btn-sm" data-open-nutrition-profile data-profile-role="${role}">${profile?.estimate ? 'Modifier' : 'Commencer'} · 4 étapes</button>
  </div>`;
}

function nutritionBindProfileButtons(root) {
  if (!root || root.dataset.profileWizardBound === 'true') return;
  root.dataset.profileWizardBound = 'true';
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-open-nutrition-profile]');
    if (!button || !root.contains(button)) return;
    event.preventDefault();
    try {
      nutritionOpenProfileWizard(button.dataset.profileRole || 'client');
    } catch (error) {
      console.error('Ouverture du questionnaire nutritionnel impossible', error);
      toast('Le questionnaire ne peut pas s’ouvrir. Recharge la page puis réessaie.', 'e');
    }
  });
}

function nutritionClientProfileButtonMarkup(profile = _nutritionProfile) {
  return nutritionProfileButtonMarkup('client', profile);
}

function nutritionPhysiqueTargetRange(profile = {}) {
  const weightKg = Number(profile.weightKg);
  let bodyFatPercent = Number(profile.bodyFatPercent);
  const age = Number(profile.age);
  const sex = profile.sexForEquation;
  const physique = ['athletic', 'fit', 'balanced', 'muscular'].includes(profile.physiqueGoal)
    ? profile.physiqueGoal : 'balanced';
  if (!(weightKg >= 25 && weightKg <= 400) || !(bodyFatPercent >= 2 && bodyFatPercent <= 70) ||
      !(age >= 18) || !['female', 'male'].includes(sex)) return null;

  const bands = {
    male: { athletic: [6, 13], fit: [14, 17], balanced: [18, 24] },
    female: { athletic: [14, 20], fit: [21, 24], balanced: [25, 31] }
  };
  const bandKey = physique === 'muscular' ? 'fit' : physique;
  const [lowBodyFat, highBodyFat] = bands[sex][bandKey];
  const currentLeanMassKg = weightKg * (1 - bodyFatPercent / 100);
  const rawLeanGain = Number(profile.targetLeanGainKg);
  const plannedLeanGainKg = physique === 'muscular' || profile.goalType === 'muscleGain'
    ? Number.isFinite(rawLeanGain) ? Math.max(0, Math.min(20, rawLeanGain)) : 2
    : 0;
  const targetLeanMassKg = currentLeanMassKg + plannedLeanGainKg;
  const minWeightKg = targetLeanMassKg / (1 - lowBodyFat / 100);
  const maxWeightKg = targetLeanMassKg / (1 - highBodyFat / 100);
  const recommendedWeightKg = targetLeanMassKg / (1 - ((lowBodyFat + highBodyFat) / 2) / 100);
  return {
    lowBodyFat,
    highBodyFat,
    minWeightKg: Math.round(minWeightKg * 10) / 10,
    maxWeightKg: Math.round(maxWeightKg * 10) / 10,
    recommendedWeightKg: Math.round(recommendedWeightKg * 10) / 10,
    currentLeanMassKg: Math.round(currentLeanMassKg * 10) / 10,
    targetLeanMassKg: Math.round(targetLeanMassKg * 10) / 10,
    plannedLeanGainKg
  };
}

function nutritionProfileSeed() {
  const saved = _nutritionProfileClientId === nutritionClientId() ? (_nutritionProfile || {}) : {};
  const plan = _coachNutritionPlanClientId === nutritionClientId() ? (_coachNutritionPlan || {}) : {};
  const birthDate = currentClient?.birthday || currentUser?.birthday;
  const birthday = birthDate ? new Date(birthDate) : null;
  const age = Number(saved.age) || (birthday && !Number.isNaN(birthday.getTime())
    ? Math.floor((Date.now() - birthday.getTime()) / 31557600000) : '');
  const activity = saved.activity || plan.activity || {};
  const gender = String(currentClient?.gender || currentUser?.gender || '').toLowerCase();
  const sexFromClient = ['homme', 'male', 'm'].includes(gender) ? 'male'
    : ['femme', 'female', 'f'].includes(gender) ? 'female' : '';
  const sexForEquation = ['female', 'male'].includes(saved.sexForEquation)
    ? saved.sexForEquation : sexFromClient;
  const physiqueGoal = saved.physiqueGoal || 'balanced';
  const goalType = saved.goalType || plan.goal || 'fatLoss';
  const weightKg = Number(saved.weightKg) || Number(plan.weight) || Number(currentClient?.weight) || Number(currentUser?.weight) || '';
  const seed = {
    age,
    sexForEquation,
    bodyType: saved.bodyType || 'unknown',
    heightCm: Number(saved.heightCm) || Number(currentClient?.height) || Number(currentUser?.height) || '',
    weightKg,
    bodyFatPercent: saved.bodyFatPercent ?? '',
    waistCm: saved.waistCm ?? '',
    method: 'mifflin',
    mcdonaldFactor: 15,
    physiqueGoal,
    targetLeanGainKg: saved.targetLeanGainKg != null
      ? Number(saved.targetLeanGainKg) : (physiqueGoal === 'muscular' || goalType === 'muscleGain' ? 2 : 0),
    activity: {
      workPattern: activity.workPattern || 'mostlySitting',
      neatLevel: activity.neatLevel || 'moderate',
      stepsPerDay: Number(activity.stepsPerDay) || 0,
      sportDaysPerWeek: Number(activity.sportDaysPerWeek) || 0,
      sportMinutesPerSession: Number(activity.sportMinutesPerSession) ||
        (Number(activity.sportHoursPerWeek) ? Math.round(Number(activity.sportHoursPerWeek) * 60 / Math.max(1, Number(activity.sportDaysPerWeek) || 3)) : 0),
      sportMet: Number(activity.sportMet) || 6
    },
    goalType,
    goalChangeKg: Number(saved.goalChangeKg) || 0,
    targetWeeks: Number(saved.targetWeeks) || Number(plan.weeks) || 12
  };
  const direction = goalType === 'muscleGain' ? 1 : goalType === 'fatLoss' || goalType === 'fitness' ? -1 : 0;
  const legacyTarget = weightKg && direction ? Number(weightKg) + direction * seed.goalChangeKg : Number(weightKg);
  const suggestion = nutritionPhysiqueTargetRange(seed);
  seed.goalTargetWeightKg = Number(saved.goalTargetWeightKg) ||
    (seed.goalChangeKg > 0 ? legacyTarget : suggestion?.recommendedWeightKg) ||
    (Number(weightKg) ? Number(weightKg) * (direction < 0 ? .95 : direction > 0 ? 1.02 : 1) : '');
  return seed;
}

function nutritionSilhouetteGeometry(sex, bodyFatPercent) {
  const fat = Math.max(0, Math.min(1, (Number(bodyFatPercent) - 8) / 62));
  const female = sex === 'female';
  const shoulder = (female ? 48 : 54) + fat * 5;
  const chest = (female ? 37 : 43) + fat * (female ? 9 : 6);
  const waist = (female ? 25 : 28) + fat * (female ? 22 : 23);
  const belly = waist + fat * 4;
  const hip = (female ? 42 : 34) + fat * (female ? 16 : 13);
  const thigh = (female ? 27 : 25) + fat * 11;
  const leftArm = `M 110 ${92} C ${110 - shoulder * .82} 94 ${110 - shoulder - 9} 104 ${110 - shoulder - 13} 121
    L ${110 - shoulder - 25} 171 C ${110 - shoulder - 29} 187 ${110 - shoulder - 26} 199 ${110 - shoulder - 19} 207
    L ${110 - shoulder - 11} 202 C ${110 - shoulder - 15} 192 ${110 - shoulder - 12} 180 ${110 - shoulder - 8} 168
    L ${110 - shoulder + 5} 128 C ${110 - shoulder + 10} 114 ${110 - shoulder + 15} 105 ${110 - shoulder * .45} 102 Z`;
  const leftLeg = `M 102 223 C 91 232 82 244 ${110 - thigh * 1.15} 258
    C 75 274 82 288 84 300 C 88 314 89 329 89 345 L 101 347
    C 106 329 107 314 107 299 C 107 282 105 263 110 246
    C 112 236 109 228 102 223 Z`;
  const leftFoot = 'M 89 339 C 86 345 82 347 77 350 C 73 353 75 356 80 356 L 108 356 C 111 352 109 346 101 340 Z';
  const torso = `M 110 77 C ${110 - shoulder * .42} 78 ${110 - shoulder} 88 ${110 - shoulder} 98
    C ${110 - shoulder} 108 ${110 - chest} 116 ${110 - chest} 133
    C ${110 - chest} 148 ${110 - waist} 158 ${110 - waist} 173
    C ${110 - belly} 187 ${110 - hip} 198 ${110 - hip} 215
    C ${110 - hip} 226 ${110 - hip * .72} 234 92 239
    C 98 241 103 229 110 231 C 117 229 122 241 128 239
    C ${110 + hip * .72} 234 ${110 + hip} 226 ${110 + hip} 215
    C ${110 + hip} 198 ${110 + belly} 187 ${110 + waist} 173
    C ${110 + waist} 158 ${110 + chest} 148 ${110 + chest} 133
    C ${110 + chest} 116 ${110 + shoulder} 108 ${110 + shoulder} 98
    C ${110 + shoulder} 88 ${110 + shoulder * .42} 78 110 77 Z`;
  return {
    torso,
    arms: leftArm,
    legs: leftLeg,
    feet: leftFoot,
    shoulderWidth: shoulder * 2,
    waistWidth: waist * 2,
    hipWidth: hip * 2,
    thighWidth: thigh * 2,
    female
  };
}

function nutritionProfileSilhouetteMarkup(profile = {}, visualFat = null) {
  const sex = ['female', 'male'].includes(profile.sexForEquation) ? profile.sexForEquation : 'male';
  const fat = Number(visualFat) || Number(profile.bodyFatPercent) || (sex === 'female' ? 28 : 20);
  const shape = nutritionSilhouetteGeometry(sex, fat);
  const mirrorPath = (path, id, className) => `<path id="${id}" class="${className}" d="${path}" transform="translate(220 0) scale(-1 1)"/>`;
  return `<div class="nutrition-silhouette-card">
    <div class="nutrition-silhouette-stage" id="nutrition-silhouette-stage" aria-label="Glisse pour faire pivoter le mannequin">
      <svg class="nutrition-silhouette-svg" id="nutrition-silhouette-svg" viewBox="0 0 220 365" role="img" aria-label="Silhouette 3D stylisée">
        <defs>
          <radialGradient id="nutrition-silhouette-shade" cx="38%" cy="24%" r="76%">
            <stop offset="0" stop-color="#faf7ef"/><stop offset=".42" stop-color="#d2d6d4"/>
            <stop offset=".78" stop-color="#9ba5a7"/><stop offset="1" stop-color="#65737c"/>
          </radialGradient>
          <radialGradient id="nutrition-silhouette-face" cx="38%" cy="28%" r="78%">
            <stop offset="0" stop-color="#fffdf7"/><stop offset=".7" stop-color="#c5cccb"/><stop offset="1" stop-color="#77858a"/>
          </radialGradient>
        </defs>
        <ellipse class="nutrition-silhouette-shadow" cx="110" cy="351" rx="52" ry="8"/>
        <g id="nutrition-silhouette-model" class="nutrition-silhouette-model">
          <path id="nutrition-silhouette-leg-left" class="nutrition-silhouette-limb" d="${shape.legs}"/>
          ${mirrorPath(shape.legs, 'nutrition-silhouette-leg-right', 'nutrition-silhouette-limb')}
          <path id="nutrition-silhouette-foot-left" class="nutrition-silhouette-limb" d="${shape.feet}"/>
          ${mirrorPath(shape.feet, 'nutrition-silhouette-foot-right', 'nutrition-silhouette-limb')}
          <path id="nutrition-silhouette-arm-left" class="nutrition-silhouette-limb" d="${shape.arms}"/>
          ${mirrorPath(shape.arms, 'nutrition-silhouette-arm-right', 'nutrition-silhouette-limb')}
          <path d="M 99 65 Q 110 72 121 65 L 123 91 Q 110 101 97 91 Z" class="nutrition-silhouette-limb"/>
          <path id="nutrition-silhouette-torso" class="nutrition-silhouette-torso" d="${shape.torso}"/>
          <g class="nutrition-silhouette-mesh" aria-hidden="true">
            <path d="M 72 117 Q 110 128 148 117 M 70 137 Q 110 148 150 137 M 78 158 Q 110 168 142 158 M 82 179 Q 110 190 138 179 M 78 199 Q 110 209 142 199"/>
            <path d="M 91 98 Q 101 145 98 220 M 110 91 L 110 236 M 129 98 Q 119 145 122 220"/>
            <path d="M 77 248 Q 92 256 105 251 M 115 251 Q 128 256 143 248 M 78 274 Q 92 280 103 276 M 117 276 Q 128 280 142 274"/>
          </g>
          <ellipse class="nutrition-silhouette-head" cx="110" cy="47" rx="${shape.female ? 15 : 16}" ry="20"/>
          <path class="${shape.female ? 'nutrition-silhouette-hair is-female' : 'nutrition-silhouette-hair'}" d="M 95 47 Q 94 25 110 24 Q 126 25 125 47 Q 121 35 110 34 Q 99 35 95 47 Z"/>
        </g>
      </svg>
      <span class="nutrition-silhouette-rotate-hint">GLISSE POUR PIVOTER</span>
    </div>
    <div class="nutrition-silhouette-readout"><span>${sex === 'female' ? 'FEMME' : 'HOMME'} · APERÇU 3D</span><strong><i id="nutrition-silhouette-fat-dot"></i> <span id="nutrition-silhouette-bodyfat-value">${nutritionFormat(fat)} %</span></strong></div>
  </div>`;
}

function nutritionProfileUpdateSilhouette({ useAsEstimate = false } = {}) {
  const sex = document.querySelector('input[name="nutrition-profile-sex"]:checked')?.value || 'male';
  const slider = document.getElementById('nutrition-profile-body-fat-range');
  const bodyFatInput = document.getElementById('nutrition-profile-body-fat');
  const source = document.getElementById('nutrition-profile-body-fat-source');
  const sexText = sex === 'female' ? 'FEMME' : 'HOMME';
  const visualFat = Number(slider?.value) || (sex === 'female' ? 28 : 20);
  const result = nutritionSilhouetteGeometry(sex, visualFat);
  const setPath = (id, d) => { const path = document.getElementById(id); if (path) path.setAttribute('d', d); };
  setPath('nutrition-silhouette-torso', result.torso);
  setPath('nutrition-silhouette-arm-left', result.arms);
  setPath('nutrition-silhouette-arm-right', result.arms);
  setPath('nutrition-silhouette-leg-left', result.legs);
  setPath('nutrition-silhouette-leg-right', result.legs);
  setPath('nutrition-silhouette-foot-left', result.feet);
  setPath('nutrition-silhouette-foot-right', result.feet);
  const model = document.getElementById('nutrition-silhouette-model');
  model?.setAttribute('data-sex', sex);
  document.querySelector('.nutrition-silhouette-hair')?.classList.toggle('is-female', sex === 'female');
  const svg = document.getElementById('nutrition-silhouette-svg');
  if (svg) svg.setAttribute('aria-label', `Silhouette 3D stylisée · ${sexText.toLowerCase()} · ${nutritionFormat(visualFat)} % simulés`);
  const value = document.getElementById('nutrition-silhouette-bodyfat-value');
  if (value) value.textContent = `${nutritionFormat(visualFat)} %`;
  const sliderLabel = document.getElementById('nutrition-profile-body-fat-label');
  if (sliderLabel) sliderLabel.textContent = `${nutritionFormat(visualFat)} %`;
  const readout = document.querySelector('.nutrition-silhouette-readout>span');
  if (readout) readout.textContent = `${sexText} · APERÇU 3D`;
  if (useAsEstimate && bodyFatInput) bodyFatInput.value = String(visualFat);
  if (source) source.textContent = bodyFatInput?.value
    ? 'Estimation choisie utilisée pour personnaliser la fourchette et le plafond théorique.'
    : 'Aperçu visuel uniquement; le taux n’entre pas dans les calculs tant que tu ne le choisis pas.';
  nutritionProfileWizardSyncGoalTarget();
}

function nutritionBindSilhouetteDrag(root = document) {
  const stage = root.querySelector('#nutrition-silhouette-stage');
  const model = root.querySelector('#nutrition-silhouette-model');
  if (!stage || !model) return;
  let startX = 0;
  let startYaw = 0;
  let dragging = false;
  stage.addEventListener('pointerdown', event => {
    dragging = true;
    startX = event.clientX;
    startYaw = Number(stage.dataset.yaw) || 0;
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (!dragging) return;
    const yaw = Math.max(-32, Math.min(32, startYaw + (event.clientX - startX) * .45));
    stage.dataset.yaw = String(yaw);
    model.style.transform = `rotateY(${yaw}deg) rotateX(${Math.max(-5, Math.min(5, (event.clientY - stage.getBoundingClientRect().top - stage.clientHeight / 2) * -.04))}deg)`;
  });
  const stop = () => { dragging = false; };
  stage.addEventListener('pointerup', stop);
  stage.addEventListener('pointercancel', stop);
  stage.addEventListener('lostpointercapture', stop);
}

let _nutritionMannequinController = null;
let _nutritionMannequinAssetsPromise = null;
const NUTRITION_MANNEQUIN_ZONES = [
  'Ventre', 'Poignées d’amour', 'Hanches', 'Fesses', 'Cuisses',
  'Bras', 'Pectoraux / poitrine', 'Dos', 'Menton'
];

function nutritionRefreshMannequinProfiles() {
  const select = document.getElementById('nutrition-profile-mannequin-profile');
  const wrap = document.getElementById('nutrition-profile-mannequin-profile-wrap');
  const profiles = window.listNutritionMannequinProfiles?.() || [];
  if (!select || !profiles.length) return;
  const selected = window.NUTRITION_MANNEQUIN_SELECTED_PROFILE ||
    window.NUTRITION_MANNEQUIN_DEFAULT_PROFILE || profiles[0].id;
  select.innerHTML = profiles.map(profile =>
    `<option value="${h(profile.id)}">${h(profile.label || profile.id)}</option>`).join('');
  select.value = selected;
  wrap?.classList.toggle('hidden', profiles.length < 2);
}

function nutritionProfileCompositionScenario(profile = {}) {
  const weightKg = Number(profile.weightKg);
  const bodyFatPercent = Number(profile.bodyFatPercent);
  if (Number(profile.age) < 18 || !(weightKg >= 25 && weightKg <= 400) ||
      !(bodyFatPercent >= 2 && bodyFatPercent <= 70) ||
      !['female', 'male'].includes(profile.sexForEquation)) return null;
  const range = nutritionPhysiqueTargetRange(profile);
  if (!range) return null;
  let targetBodyFatPercent = (range.lowBodyFat + range.highBodyFat) / 2;
  const requestedWeight = Number(profile.goalTargetWeightKg);
  const targetWeightKg = requestedWeight >= 25 && requestedWeight <= 400
    ? requestedWeight : range.recommendedWeightKg;
  const currentLimits = window.nutritionMannequinCompositionLimits?.({
    sex: profile.sexForEquation, heightCm: profile.heightCm, weightKg, bodyFatPercent
  });
  if (currentLimits) bodyFatPercent = Math.max(currentLimits.minBodyFatPercent,
    Math.min(currentLimits.maxBodyFatPercent, bodyFatPercent));
  const targetLimits = window.nutritionMannequinCompositionLimits?.({
    sex: profile.sexForEquation, heightCm: profile.heightCm, weightKg: targetWeightKg,
    bodyFatPercent: targetBodyFatPercent
  });
  const requestedTargetBodyFatPercent = targetBodyFatPercent;
  if (targetLimits) targetBodyFatPercent = Math.max(targetLimits.minBodyFatPercent,
    Math.min(targetLimits.maxBodyFatPercent, targetBodyFatPercent));
  const currentFatMassKg = weightKg * bodyFatPercent / 100;
  const currentLeanMassKg = weightKg - currentFatMassKg;
  const targetFatMassKg = targetWeightKg * targetBodyFatPercent / 100;
  const targetLeanMassKg = targetWeightKg - targetFatMassKg;
  const leanChangeKg = targetLeanMassKg - currentLeanMassKg;
  const fatChangeKg = currentFatMassKg - targetFatMassKg;
  return {
    currentFatMassKg,
    currentLeanMassKg,
    targetFatMassKg,
    targetLeanMassKg,
    targetBodyFatPercent,
    targetWeightKg,
    leanChangeKg,
    fatChangeKg,
    fatToLoseKg: Math.max(0, fatChangeKg),
    fatToGainKg: Math.max(0, -fatChangeKg),
    leanToGainKg: Math.max(0, leanChangeKg),
    leanToPreserveKg: Math.max(0, -leanChangeKg),
    range,
    targetOutsidePhysiqueRange: targetWeightKg < range.minWeightKg || targetWeightKg > range.maxWeightKg,
    targetOutsideCompositionLimits: requestedTargetBodyFatPercent !== targetBodyFatPercent
  };
}

function nutritionMannequinFatStatus(sex, bodyFatPercent) {
  const fat = Number(bodyFatPercent);
  const thresholds = sex === 'female'
    ? [[14, 'Très sec : définition très marquée'], [18, 'Athlétique : reliefs visibles'],
      [23, 'Tonus : reliefs modérés'], [30, 'Moyen : définition atténuée'],
      [36, 'Stockage marqué'], [56, 'Obésité : stockage important, définition masquée']]
    : [[7, 'Extrêmement sec : stries visibles, niveau compétition'], [10, 'Très sec : définition très marquée'], [13, 'Sec : définition visible'],
      [18, 'Athlétique : reliefs visibles'], [25, 'Moyen : définition atténuée'],
      [32, 'Stockage marqué'], [56, 'Obésité : stockage important, définition masquée']];
  const match = thresholds.find(([upper]) => fat < upper);
  if (match) return match[1];
  return 'Obésité : stockage important, définition masquée';
}

function nutritionProfileMannequinBeforeMarkup(profile = {}, visualFat = null) {
  const sex = ['female', 'male'].includes(profile.sexForEquation) ? profile.sexForEquation : 'male';
  const fat = Number(visualFat) || (sex === 'female' ? 28 : 18);
  const weight = Number(profile.weightKg);
  const height = Number(profile.heightCm);
  return `<div class="nutrition-mannequin-comparison is-before">
    <div class="nutrition-mannequin-measurements">
      <span>AVANT · POINT DE DÉPART</span>
      <strong>${weight > 0 ? `${nutritionFormat(weight)} kg` : 'Poids à renseigner'}</strong>
      <i>·</i>
      <strong>${height > 0 ? `${nutritionFormat(height)} cm` : 'Taille à renseigner'}</strong>
    </div>
    <p id="nutrition-mannequin-mass-estimate" class="nutrition-profile-help" aria-live="polite"></p>
    <div class="nutrition-mannequin-captions is-single"><span>TA SILHOUETTE ACTUELLE</span></div>
    <div id="nutrition-mannequin-before-slot" class="nutrition-mannequin-slot">
    <div id="nutrition-mannequin-view" class="nutrition-mannequin-view" aria-label="Mannequin 3D actuel">
      <p class="nutrition-mannequin-loading" role="status">Chargement du mannequin 3D MakeHuman…</p>
    </div></div>
    <div class="nutrition-mannequin-controls">
      <div class="nutrition-mannequin-buttons" role="group" aria-label="Options du mannequin">
        <button type="button" id="nutrition-mannequin-grid" aria-pressed="false">Quadrillage</button>
      </div>
      <label id="nutrition-profile-mannequin-profile-wrap" class="nutrition-mannequin-slider hidden" for="nutrition-profile-mannequin-profile">
        Profil du mannequin
        <select id="nutrition-profile-mannequin-profile" class="inp"></select>
      </label>
      <label class="nutrition-mannequin-slider" for="nutrition-profile-body-fat-range">
        <span>Masse grasse <output id="nutrition-profile-body-fat-label">${nutritionFormat(fat)} %</output></span>
        <input id="nutrition-profile-body-fat-range" type="range" min="4" max="55" step=".1" value="${fat}" aria-label="Ajouter ou retirer de la masse grasse">
        <small id="nutrition-profile-body-fat-status" aria-live="polite">${nutritionMannequinFatStatus(sex, fat)}</small>
        <small>Repères visuels des images : homme environ 4–25 %, femme environ 10–35 %. Les photos ne mesurent pas un taux individuel.</small>
      </label>
      <p class="nutrition-profile-help">Le volume musculaire est estimé automatiquement par le FMI/FFMI à partir du poids, de la taille et du taux de masse grasse; aucun curseur musculaire arbitraire.</p>
      <label class="nutrition-mannequin-slider" id="nutrition-profile-cup-row" for="nutrition-profile-breast-cup">
        <span>Poitrine (bonnet) <output id="nutrition-profile-cup-label">C</output></span>
        <input id="nutrition-profile-breast-cup" type="range" min="0" max="5" step="1" value="2" aria-label="Ajuster le volume de poitrine">
      </label>
      <label class="nutrition-mannequin-slider" for="nutrition-profile-fat-distribution">Répartition du gras
        <select id="nutrition-profile-fat-distribution" class="inp">
          <option value="balanced">Équilibrée</option><option value="android">Ventre (androïde)</option>
          <option value="gynoid">Hanches et cuisses (gynoïde)</option>
        </select>
      </label>
      <details class="nutrition-mannequin-zones"><summary>Zones de stockage de la masse grasse</summary>
        <div>${NUTRITION_MANNEQUIN_ZONES.map((zone, index) => `<label>${h(zone)}<input type="range" min="0" max="200" value="100" data-mannequin-zone="${index}" aria-label="Répartition simulée : ${h(zone)}"></label>`).join('')}</div>
        <small>Ces curseurs changent seulement la répartition visuelle, pas le calcul de la masse grasse.</small>
      </details>
    </div>
    <input id="nutrition-profile-body-fat" type="hidden" value="${h(profile.bodyFatPercent ?? '')}">
    <div id="nutrition-profile-body-fat-source" class="nutrition-profile-help" aria-live="polite"></div>
    <button type="button" class="nutrition-profile-silhouette-clear" id="nutrition-profile-body-fat-clear">Ne pas utiliser le pourcentage dans les calculs</button>
    <p class="nutrition-profile-disclaimer">Les images fournies servent de repères visuels, pas de mesures standardisées. Le modèle 3D reste une simulation, pas une analyse corporelle.</p>
  </div>`;
}

function nutritionProfileMannequinAfterMarkup() {
  return `<div class="nutrition-mannequin-comparison is-after">
    <div class="nutrition-mannequin-captions"><span id="nutrition-mannequin-caption-before">AVANT · ACTUEL</span><span id="nutrition-mannequin-caption-after">APRÈS · SCÉNARIO</span></div>
    <div id="nutrition-mannequin-after-slot" class="nutrition-mannequin-slot"></div>
    <div id="nutrition-mannequin-recommendation" class="nutrition-mannequin-recommendation" aria-live="polite"></div>
    <p class="nutrition-profile-disclaimer">Le scénario estime gras et masse maigre à partir du poids choisi et de la fourchette du physique. La masse maigre n’est pas une mesure directe du muscle; ce résultat n’est ni une prédiction ni un diagnostic.</p>
  </div>`;
}

function nutritionLoadMannequinScript(metaName, ready) {
  if (ready()) return Promise.resolve();
  const src = document.querySelector(`meta[name="${metaName}"]`)?.content;
  if (!src) return Promise.reject(new Error(`Ressource 3D manquante : ${metaName}.`));
  const existing = document.querySelector(`script[data-nutrition-mannequin="${metaName}"]`);
  if (existing) {
    if (existing.dataset.failed === 'true') existing.remove();
    else return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => ready() ? resolve() : reject(new Error(`Ressource 3D invalide : ${metaName}.`)), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Impossible de charger ${metaName}.`)), { once: true });
    });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.nutritionMannequin = metaName;
    script.onload = () => ready() ? resolve() : reject(new Error(`Ressource 3D invalide : ${metaName}.`));
    script.onerror = () => {
      script.dataset.failed = 'true';
      script.remove();
      reject(new Error(`Impossible de charger ${metaName}.`));
    };
    document.head.appendChild(script);
  });
}

async function nutritionEnsureMannequin() {
  const container = document.getElementById('nutrition-mannequin-view');
  if (!container || _nutritionMannequinController) return;
  if (!_nutritionMannequinAssetsPromise) {
    _nutritionMannequinAssetsPromise = Promise.all([
      nutritionLoadMannequinScript('nutrition-three-js', () => Boolean(window.THREE)),
      nutritionLoadMannequinScript('nutrition-mannequin-data', () => Boolean(window.NUTRITION_MAKEHUMAN_DATA)),
      nutritionLoadMannequinScript('nutrition-mannequin-breast-data', () => Boolean(window.NUTRITION_MAKEHUMAN_BREAST_DATA)),
      nutritionLoadMannequinScript('nutrition-mannequin-engine', () => typeof window.createNutritionMannequinComparison === 'function')
    ]).catch(error => {
      _nutritionMannequinAssetsPromise = null;
      throw error;
    });
  }
  try {
    await _nutritionMannequinAssetsPromise;
    const profileAdapters = [...document.querySelectorAll('meta[name^="nutrition-mannequin-profile-"]')];
    await Promise.all(profileAdapters.map(meta => {
      const id = meta.name.slice('nutrition-mannequin-profile-'.length);
      return nutritionLoadMannequinScript(meta.name, () => Boolean(window.getNutritionMannequinProfile?.(id)));
    }));
    nutritionRefreshMannequinProfiles();
    const liveContainer = document.getElementById('nutrition-mannequin-view');
    if (!liveContainer || !liveContainer.isConnected) return;
    const profile = nutritionProfileWizardRead();
    const fatSlider = document.getElementById('nutrition-profile-body-fat-range');
    const currentFat = Number(fatSlider?.value) || (profile.sexForEquation === 'female' ? 28 : 18);
    const before = {
      fat: currentFat,
      cup: Number.isFinite(Number(document.getElementById('nutrition-profile-breast-cup')?.value))
        ? Number(document.getElementById('nutrition-profile-breast-cup').value) : 2,
      sex: profile.sexForEquation,
      weightKg: Number(profile.weightKg),
      heightCm: Number(profile.heightCm)
    };
    const scenario = nutritionProfileCompositionScenario(profile);
    const after = scenario
      ? { ...before, fat: scenario.targetBodyFatPercent, weightKg: scenario.targetWeightKg }
      : before;
    _nutritionMannequinController = window.createNutritionMannequinComparison(liveContainer, {
      before, after, heightCm: profile.heightCm, comparisonMode: _nutritionProfileWizardStep === 12,
      profileId: window.NUTRITION_MANNEQUIN_SELECTED_PROFILE || window.NUTRITION_MANNEQUIN_DEFAULT_PROFILE
    });
    NUTRITION_MANNEQUIN_ZONES.forEach((_, index) => {
      const slider = document.querySelector(`[data-mannequin-zone="${index}"]`);
      if (slider) _nutritionMannequinController?.setZone(index, Number(slider.value) / 100);
    });
    nutritionUpdateMannequin();
  } catch (error) {
    const liveContainer = document.getElementById('nutrition-mannequin-view');
    if (liveContainer) liveContainer.innerHTML = `<p class="nutrition-mannequin-error" role="alert">${h(error.message)}<br><button type="button" id="nutrition-mannequin-retry">Réessayer</button></p>`;
    document.getElementById('nutrition-mannequin-retry')?.addEventListener('click', () => nutritionEnsureMannequin());
  }
}

function nutritionUpdateMannequin({ useAsEstimate = false } = {}) {
  const sex = document.querySelector('input[name="nutrition-profile-sex"]:checked')?.value || 'male';
  const fatSlider = document.getElementById('nutrition-profile-body-fat-range');
  const fatInput = document.getElementById('nutrition-profile-body-fat');
  let fat = Number(fatSlider?.value) || (sex === 'female' ? 28 : 18);
  const cupInput = document.getElementById('nutrition-profile-breast-cup');
  const cup = Number.isFinite(Number(cupInput?.value)) ? Number(cupInput.value) : 2;
  let profile = nutritionProfileWizardRead();
  const limits = window.nutritionMannequinCompositionLimits?.({
    sex, weightKg: profile.weightKg, heightCm: profile.heightCm, bodyFatPercent: fat
  });
  if (limits && fatSlider) {
    fatSlider.min = String(Math.max(4, limits.minBodyFatPercent));
    fatSlider.max = String(Math.min(55, limits.maxBodyFatPercent));
    fat = Math.max(Number(fatSlider.min), Math.min(Number(fatSlider.max), fat));
    fatSlider.value = String(fat);
  }
  if ((useAsEstimate || fatInput?.value) && fatInput) fatInput.value = String(fat);
  profile = nutritionProfileWizardRead();
  const scenario = nutritionProfileCompositionScenario(profile);
  const before = { fat, cup, sex, weightKg: Number(profile.weightKg), heightCm: Number(profile.heightCm) };
  const after = scenario
    ? { ...before, fat: scenario.targetBodyFatPercent, weightKg: scenario.targetWeightKg }
    : before;
  _nutritionMannequinController?.setStates(before, after);
  _nutritionMannequinController?.setHeight(nutritionProfileWizardRead().heightCm);
  _nutritionMannequinController?.setComparisonMode(_nutritionProfileWizardStep === 12);
  const fatLabel = document.getElementById('nutrition-profile-body-fat-label');
  const status = document.getElementById('nutrition-profile-body-fat-status');
  const source = document.getElementById('nutrition-profile-body-fat-source');
  const summary = document.querySelector('.nutrition-mannequin-measurements');
  const massEstimate = document.getElementById('nutrition-mannequin-mass-estimate');
  if (fatLabel) fatLabel.textContent = `${nutritionFormat(fat)} %`;
  const cupLabel = document.getElementById('nutrition-profile-cup-label');
  if (cupLabel) cupLabel.textContent = 'ABCDEF'[cup] || 'C';
  const cupRow = document.getElementById('nutrition-profile-cup-row');
  if (cupRow) cupRow.classList.toggle('hidden', sex !== 'female');
  if (status) status.textContent = nutritionMannequinFatStatus(sex, fat);
  if (source) source.textContent = fatInput?.value
    ? 'Ce taux choisi est utilisé pour estimer les kg de gras et la silhouette cible.'
    : 'Le modèle suit le curseur, mais le taux reste hors calcul tant que tu ne l’as pas choisi.';
  if (summary) {
    const profile = nutritionProfileWizardRead();
    const weight = Number(profile.weightKg);
    const height = Number(profile.heightCm);
    summary.innerHTML = `<span>POINT DE DÉPART</span><strong>${weight > 0 ? `${nutritionFormat(weight)} kg` : 'Poids à renseigner'}</strong><i>·</i><strong>${height > 0 ? `${nutritionFormat(height)} cm` : 'Taille à renseigner'}</strong>`;
  }
  if (massEstimate) {
    const weight = Number(profile.weightKg);
    const heightM = Number(profile.heightCm) / 100;
    if (weight > 0 && heightM > 0 && fatInput?.value) {
      const fatMassKg = weight * fat / 100;
      const leanMassKg = weight - fatMassKg;
      const fmi = fatMassKg / (heightM * heightM);
      const ffmi = leanMassKg / (heightM * heightM);
      const female = sex === 'female', correction = 6.1 * (1.8 - heightM);
      const adjustedFFMI = ffmi + correction;
      const ffmiMin = (female ? 12.8 + Math.max(0, fat - 30) * .17 : 15.5 + Math.max(0, fat - 20) * .15) - correction;
      const ffmiMax = (female ? 21.5 + Math.max(0, fat - 35) * .12 : 25 + Math.max(0, fat - 25) * .1) - correction;
      const minWeight = ffmiMin * heightM * heightM / (1 - fat / 100);
      const maxWeight = ffmiMax * heightM * heightM / (1 - fat / 100);
      const waterKg = leanMassKg * .73;
      const boneMineralKg = leanMassKg * .06;
      const skeletalMuscleKg = leanMassKg * (female ? .46 : .52);
      const plausibility = limits && !limits.feasible
        ? ' · profil hors plage de composition modélisée'
        : weight > maxWeight ? ' · au-dessus du repère FFMI haut; morphologie plafonnée'
          : weight < minWeight ? ' · sous le repère FFMI bas' : '';
      const validFatRange = limits
        ? `masse grasse permise ${nutritionFormat(limits.minBodyFatPercent)}–${nutritionFormat(limits.maxBodyFatPercent)} % · `
        : '';
      massEstimate.textContent = `Estimations : ${nutritionFormat(fatMassKg)} kg de graisse · ${nutritionFormat(leanMassKg)} kg de masse maigre · FMI ${nutritionFormat(fmi)} · FFMI ${nutritionFormat(ffmi)} (ajusté ${nutritionFormat(adjustedFFMI)}). ${validFatRange}Repère de poids ${nutritionFormat(minWeight)}–${nutritionFormat(maxWeight)} kg${plausibility}. Eau ≈ ${nutritionFormat(waterKg)} kg, minéraux osseux ≈ ${nutritionFormat(boneMineralKg)} kg, muscles squelettiques ≈ ${nutritionFormat(skeletalMuscleKg)} kg; repères inclus dans la masse maigre, non additionnables ni mesurés directement.`;
    } else {
      massEstimate.textContent = 'Choisis une estimation de masse grasse pour calculer les masses grasse et maigre.';
    }
  }
    const currentProfile = profile;
  const beforeCaption = document.getElementById('nutrition-mannequin-caption-before');
  const afterCaption = document.getElementById('nutrition-mannequin-caption-after');
  if (beforeCaption) beforeCaption.textContent = `AVANT · ${nutritionFormat(currentProfile.weightKg)} kg · ${nutritionFormat(fat)} %`;
  if (afterCaption) afterCaption.textContent = scenario
    ? `APRÈS · ${nutritionFormat(scenario.targetWeightKg)} kg · ${nutritionFormat(scenario.targetBodyFatPercent)} %`
    : 'APRÈS · estimation à compléter';
  const male = document.getElementById('nutrition-mannequin-sex-male');
  const female = document.getElementById('nutrition-mannequin-sex-female');
  if (male) male.setAttribute('aria-pressed', String(sex === 'male'));
  if (female) female.setAttribute('aria-pressed', String(sex === 'female'));
  const recommendation = document.getElementById('nutrition-mannequin-recommendation');
  if (!recommendation) return scenario;
  if (!fatInput?.value) {
    recommendation.innerHTML = '<strong>Avant / après à personnaliser</strong><p>Le curseur est une simulation visuelle. Choisis une mesure ou une estimation de masse grasse pour calculer les kg à perdre en gras et le changement de masse maigre.</p>';
  } else if (Number(nutritionProfileWizardRead().age) < 18) {
    recommendation.innerHTML = '<strong>Évaluation avec un professionnel</strong><p>Pour les moins de 18 ans, aucun scénario automatique de composition corporelle n’est proposé.</p>';
  } else if (!scenario) {
    recommendation.innerHTML = '<strong>Complète ton profil</strong><p>Renseigne le poids, la taille, le sexe et le taux de masse grasse pour afficher un scénario.</p>';
  } else {
    const fatText = scenario.fatToLoseKg >= .1
      ? `Environ ${nutritionFormat(scenario.fatToLoseKg)} kg de graisse à perdre`
      : scenario.fatToGainKg >= .1
        ? `Le poids visé implique environ ${nutritionFormat(scenario.fatToGainKg)} kg de graisse en plus`
        : 'Graisse estimée globalement maintenue';
    const leanText = scenario.leanToGainKg >= .1
      ? `et ${nutritionFormat(scenario.leanToGainKg)} kg de masse maigre estimée à gagner`
      : scenario.leanToPreserveKg >= .1
        ? `; la cible impliquerait aussi ${nutritionFormat(scenario.leanToPreserveKg)} kg de masse maigre en moins`
        : 'avec la masse maigre estimée préservée';
    const warnings = [];
    if (scenario.targetOutsidePhysiqueRange) {
      warnings.push(`Le poids choisi sort de la fourchette indicative ${nutritionFormat(scenario.range.minWeightKg)}–${nutritionFormat(scenario.range.maxWeightKg)} kg pour le physique sélectionné; vérifie la cible.`);
    }
    if (scenario.targetOutsideCompositionLimits) {
      warnings.push('Le taux cible a été ramené dans la plage de composition compatible avec le poids, la taille et les bornes FFMI.');
    }
    const warning = warnings.map(message => `<p class="nutrition-mannequin-warning">${h(message)}</p>`).join('');
    const massSummary = `Actuel : ${nutritionFormat(scenario.currentFatMassKg)} kg de graisse et ${nutritionFormat(scenario.currentLeanMassKg)} kg de masse maigre estimée. Cible : ${nutritionFormat(scenario.targetFatMassKg)} kg de graisse et ${nutritionFormat(scenario.targetLeanMassKg)} kg de masse maigre estimée.`;
    recommendation.innerHTML = `<strong>${h(fatText)} ${h(leanText)}</strong><p>${h(massSummary)}</p><p>Scénario à ${nutritionFormat(scenario.targetWeightKg)} kg et ${nutritionFormat(scenario.targetBodyFatPercent)} % de masse grasse, dérivé du poids et du physique choisis. La masse maigre inclut eau, os et organes : ce n’est pas une mesure du muscle.</p>${warning}`;
  }
  return scenario;
}

function nutritionProfileWizardMarkup(profile, role) {
  const activity = profile.activity || {};
  const select = (id, value, options) => `<select id="${id}" class="inp">${options.map(([key, label]) =>
    `<option value="${key}" ${String(value) === String(key) ? 'selected' : ''}>${h(label)}</option>`).join('')}</select>`;
  const sexChoices = [['female', 'Femme'], ['male', 'Homme']];
  const neatOptions = [['sedentary','Très sédentaire'],['light','Légère'],['moderate','Modérée'],['active','Active'],['veryActive','Très active']];
  const goalOptions = [['fatLoss','Perdre du poids'],['maintenance','Maintenir mon poids'],['muscleGain','Prendre du poids / masse'],['performance','Performance sportive'],['fitness','Remise en forme']];
  const physiqueOptions = [['athletic','Athlétique'],['fit','Tonique / fit'],['balanced','Équilibré(e)'],['muscular','Plus musclé(e)']];
  const initialVisualFat = Math.max(4, Math.min(55,
    Number(profile.bodyFatPercent) || (profile.sexForEquation === 'female' ? 28 : 18)));
  return `<div class="nutrition-profile-backdrop" data-profile-close></div>
    <section class="nutrition-profile-panel" role="dialog" aria-modal="true" aria-labelledby="nutrition-profile-title">
      <header class="nutrition-profile-heading"><div><span class="mobile-eyebrow">QUESTIONNAIRE NUTRITION · ${role === 'coach' ? 'COACH' : 'CLIENT'}</span>
        <h2 id="nutrition-profile-title">${role === 'coach' ? 'Profil client' : 'Ton profil nutrition'}</h2>
        <p>Une question à la fois. Tu peux revenir modifier tes réponses.</p></div>
        <button type="button" class="nutrition-profile-close" data-profile-close aria-label="Fermer">×</button></header>
      <div class="nutrition-profile-progress"><div><span id="nutrition-profile-step-label">Étape 1 sur 15</span><strong id="nutrition-profile-step-title">Sexe</strong></div><span class="nutrition-profile-progress-track"><i id="nutrition-profile-progress-bar"></i></span></div>
      <div id="nutrition-profile-error" class="nutrition-profile-error" role="status" aria-live="polite"></div>
      <section class="nutrition-profile-step" data-profile-step="0" data-profile-title="Sexe">
        <span class="nutrition-step-kicker">01 · PROFIL</span><h3 tabindex="-1">Quel est ton sexe ?</h3>
        <p>Utilisé uniquement pour choisir le coefficient de l’équation de dépense énergétique.</p>
        <fieldset class="nutrition-profile-choice-group"><legend>Choisis une réponse</legend><div class="nutrition-profile-sex-cards">
          ${sexChoices.map(([value, label]) => `<label class="nutrition-profile-sex-card"><input type="radio" name="nutrition-profile-sex" value="${value}" ${profile.sexForEquation === value ? 'checked' : ''}><span class="nutrition-sex-icon" aria-hidden="true">${value === 'male' ? '♂' : '♀'}</span><strong>${label}</strong></label>`).join('')}
        </div></fieldset>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="1" data-profile-title="Âge">
        <span class="nutrition-step-kicker">02 · PROFIL</span><h3 tabindex="-1">Quel âge as-tu ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-age" class="inp" type="number" min="13" max="110" value="${h(profile.age)}" inputmode="numeric" placeholder="Ex. 32"><span>ans</span></label>
        <p class="nutrition-profile-help">Aucune cible calorique automatique ne sera proposée avant 18 ans.</p>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="2" data-profile-title="Taille">
        <span class="nutrition-step-kicker">03 · PROFIL</span><h3 tabindex="-1">Quelle est ta taille ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-height" class="inp" type="number" min="80" max="250" step=".5" value="${h(profile.heightCm)}" inputmode="decimal" placeholder="Ex. 178"><span>cm</span></label>
        <p class="nutrition-profile-help">Elle complète l’équation Mifflin–St Jeor; la taille seule ne sert pas à proposer un poids cible.</p>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="3" data-profile-title="Poids actuel">
        <span class="nutrition-step-kicker">04 · PROFIL</span><h3 tabindex="-1">Quel est ton poids actuel ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-weight" class="inp" type="number" min="25" max="400" step=".1" value="${h(profile.weightKg)}" inputmode="decimal" placeholder="Ex. 86"><span>kg</span></label>
        <p class="nutrition-profile-help">Si possible, utilise une moyenne de plusieurs pesées plutôt qu’un seul jour.</p>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="4" data-profile-title="Activité quotidienne">
        <span class="nutrition-step-kicker">05 · ACTIVITÉ</span><h3 tabindex="-1">Quel est ton niveau d’activité hors sport ?</h3>
        <label class="nutrition-single-select">Ta semaine habituelle${select('nutrition-profile-neat', activity.neatLevel, neatOptions)}</label>
        <p class="nutrition-profile-help">Choisis une semaine habituelle, pas ta semaine la plus active.</p>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="5" data-profile-title="Pas quotidiens">
        <span class="nutrition-step-kicker">06 · ACTIVITÉ</span><h3 tabindex="-1">Combien de pas fais-tu en moyenne ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-steps" class="inp" type="number" min="0" max="50000" step="500" value="${h(activity.stepsPerDay || '')}" inputmode="numeric" placeholder="Facultatif"><span>pas/j</span></label>
        <p class="nutrition-profile-help">Tu peux laisser vide. Cette donnée aide à décrire ton activité; le calcul reste basé sur le niveau choisi.</p>
        <details class="nutrition-integration-note"><summary>Comment connecter Garmin ou Santé Apple ?</summary>
          <p><strong>Pour Garmin et plusieurs clients :</strong> l’organisation doit demander l’accès au <a href="https://developer.garmin.com/gc-developer-program/" target="_blank" rel="noopener">Garmin Connect Developer Program</a>. Après approbation, il faut configurer OAuth 2.0 et un endpoint serveur sécurisé; les identifiants secrets ne doivent jamais être placés dans cette page.</p>
          <p><strong>Pour un compte Garmin personnel :</strong> consulter le <a href="https://developer.garmin.com/gc-developer-program/" target="_blank" rel="noopener">programme Personal Garmin Connect API</a>. Ce parcours ne remplace pas l’accès business requis pour connecter les comptes de clients.</p>
          <p><strong>Apple Santé :</strong> nécessite une app iOS native et une permission HealthKit. Safari/PWA et l’app bureau ne peuvent pas lire ces données directement. En attendant, les pas peuvent être saisis ici.</p>
        </details>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="6" data-profile-title="Fréquence sportive">
        <span class="nutrition-step-kicker">07 · ENTRAÎNEMENT</span><h3 tabindex="-1">Combien de séances par semaine ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-sport-days" class="inp" type="number" min="0" max="14" step="1" value="${h(activity.sportDaysPerWeek)}" inputmode="numeric"><span>séances</span></label>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="7" data-profile-title="Durée sportive">
        <span class="nutrition-step-kicker">08 · ENTRAÎNEMENT</span><h3 tabindex="-1">Combien de temps dure une séance ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-sport-minutes" class="inp" type="number" min="0" max="300" step="5" value="${h(activity.sportMinutesPerSession)}" inputmode="numeric"><span>min</span></label>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="8" data-profile-title="Intensité">
        <span class="nutrition-step-kicker">09 · ENTRAÎNEMENT</span><h3 tabindex="-1">Quel est l’effort moyen de tes séances ?</h3>
        <label class="nutrition-single-select">Intensité${select('nutrition-profile-sport-met', activity.sportMet, [[3,'Légère'],[5,'Modérée'],[6,'Soutenue'],[7,'Intense'],[9,'Très intense']])}</label>
        <p class="nutrition-profile-help">L’estimation reste approximative; une semaine habituelle suffit.</p>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="9" data-profile-title="Objectif">
        <span class="nutrition-step-kicker">10 · OBJECTIF</span><h3 tabindex="-1">Que veux-tu travailler en priorité ?</h3>
        <fieldset class="nutrition-profile-choice-group"><legend>Choisis un objectif</legend><div class="nutrition-profile-goal-cards">
          ${goalOptions.map(([value, label]) => `<label class="nutrition-profile-goal-card"><input type="radio" name="nutrition-profile-goal" value="${value}" ${profile.goalType === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}
        </div></fieldset>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="10" data-profile-title="Physique souhaité">
        <span class="nutrition-step-kicker">11 · PHYSIQUE VISÉ</span><h3 tabindex="-1">Quel physique aimerais-tu viser ?</h3>
        <label class="nutrition-single-select">Silhouette${select('nutrition-profile-physique', profile.physiqueGoal, physiqueOptions)}</label>
        <div id="nutrition-profile-lean-gain-wrap" class="${profile.physiqueGoal === 'muscular' || profile.goalType === 'muscleGain' ? '' : 'hidden'}">
          <label class="nutrition-profile-optional-field">Masse maigre supplémentaire simulée (kg)<input id="nutrition-profile-lean-gain" class="inp" type="number" min="0" max="20" step=".5" value="${h(profile.targetLeanGainKg)}"></label>
          <small class="nutrition-profile-help">Scénario modifiable pour calculer la fourchette, pas une promesse de gain musculaire.</small>
        </div>
        <div id="nutrition-profile-physique-suggestion" class="nutrition-profile-physique-suggestion"></div>
      </section>
      <section class="nutrition-profile-step hidden nutrition-profile-silhouette-step" data-profile-step="11" data-profile-title="Avant">
        <span class="nutrition-step-kicker">12 · AVANT</span><h3 tabindex="-1">Ton point de départ</h3>
        <p>Fais glisser les curseurs pour représenter ta composition actuelle. Tu peux aussi faire tourner le mannequin.</p>
        ${nutritionProfileMannequinBeforeMarkup(profile, initialVisualFat)}
      </section>
      <section class="nutrition-profile-step hidden nutrition-profile-silhouette-step" data-profile-step="12" data-profile-title="Après">
        <span class="nutrition-step-kicker">13 · APRÈS</span><h3 tabindex="-1">Voici le scénario de ton objectif</h3>
        <p>Compare les deux silhouettes et les quantités estimées de gras et de masse maigre à modifier.</p>
        <label class="nutrition-single-answer"><span>Poids visé</span><input id="nutrition-profile-target-weight" class="inp" type="number" min="25" max="400" step=".1" value="${h(profile.goalTargetWeightKg)}" inputmode="decimal"><span>kg</span></label>
        <label class="nutrition-profile-target-range">Ajuster le poids visé
          <input id="nutrition-profile-target-weight-range" type="range" min="${Math.max(25, Math.floor((Number(profile.weightKg) || 70) * .65))}" max="${Math.min(400, Math.ceil((Number(profile.weightKg) || 70) * 1.35))}" step=".1" value="${h(profile.goalTargetWeightKg || profile.weightKg)}">
          <small>Déplace le curseur ou saisis le poids directement.</small>
        </label>
        <div id="nutrition-profile-goal-hint" class="nutrition-profile-help"></div>
        <div id="nutrition-profile-physique-after-suggestion" class="nutrition-profile-physique-suggestion"></div>
        ${nutritionProfileMannequinAfterMarkup()}
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="13" data-profile-title="Délai">
        <span class="nutrition-step-kicker">14 · DÉLAI</span><h3 tabindex="-1">En combien de semaines ?</h3>
        <label class="nutrition-single-answer"><input id="nutrition-profile-weeks" class="inp" type="number" min="1" max="104" step="1" value="${h(profile.targetWeeks)}" inputmode="numeric"><span>semaines</span></label>
        <input id="nutrition-profile-weeks-range" class="nutrition-profile-time-range" type="range" min="1" max="104" step="1" value="${h(profile.targetWeeks)}" aria-label="Ajuster le délai en semaines">
        <p class="nutrition-profile-help">Si le rythme demandé est trop rapide, la proposition calorique sera plafonnée et un délai plancher sera affiché.</p>
      </section>
      <section class="nutrition-profile-step hidden" data-profile-step="14" data-profile-title="Résultat">
        <span class="nutrition-step-kicker">15 · TON ESTIMATION</span><h3 tabindex="-1">Voici ton point de départ</h3>
        <div id="nutrition-profile-result"></div>
        <p class="nutrition-profile-disclaimer">Estimation indicative, non médicale : les équations et mesures corporelles ont une marge d’erreur. Le questionnaire client ne remplace pas les objectifs définis par le coach.</p>
        <label class="nutrition-profile-consent"><input id="nutrition-profile-consent" type="checkbox"> ${role === 'coach' ? 'Le client a été informé que ces données seront enregistrées et visibles par son coach.' : 'J’accepte d’enregistrer ces informations et de les partager avec mon coach.'}</label>
      </section>
      <footer class="nutrition-profile-actions">
        <button type="button" class="btn btn-ghost btn-sm hidden" id="nutrition-profile-back">Retour</button>
        <button type="button" class="btn btn-ghost btn-sm" data-profile-close>Annuler</button>
        <button type="button" class="btn btn-primary btn-sm" id="nutrition-profile-next">Continuer</button>
        <button type="button" class="btn btn-primary btn-sm hidden" id="nutrition-profile-save">${role === 'coach' ? 'Enregistrer le profil client' : 'Enregistrer mon profil'}</button>
        ${role === 'coach' ? '<button type="button" class="btn btn-ghost btn-sm hidden" id="nutrition-profile-apply">Appliquer au plan coach</button>' : ''}
      </footer>
    </section>`;
}

function nutritionPhysiqueSuggestionMarkup(profile = {}) {
  const suggestion = nutritionPhysiqueTargetRange(profile);
  if (!suggestion) {
    const reason = Number(profile.age) < 18
      ? 'Aucune cible morphologique automatique avant 18 ans.'
      : !['female', 'male'].includes(profile.sexForEquation)
        ? 'Choisis Femme ou Homme dans le profil pour afficher les fourchettes adultes de référence.'
        : 'Ajoute un taux de masse grasse mesuré ou estimé pour calculer une fourchette basée sur la masse maigre.';
    return `<div class="nutrition-profile-physique-note"><strong>Fourchette personnalisée indisponible</strong><p>${reason} Tu peux saisir librement ton poids cible; aucun IMC ne sera utilisé pour l’inventer.</p></div>`;
  }
  const labels = { athletic: 'athlétique', fit: 'tonique / fit', balanced: 'équilibré(e)', muscular: 'plus musclé(e)' };
  const extra = profile.physiqueGoal === 'muscular'
    ? ` La simulation ajoute ${nutritionFormat(suggestion.plannedLeanGainKg)} kg de masse maigre; c’est un scénario modifiable, pas une promesse de gain musculaire.`
    : '';
  return `<div class="nutrition-profile-target-recommendation">
    <div><span class="mobile-eyebrow">REPÈRE DE COMPOSITION · ${h(labels[profile.physiqueGoal] || 'choisi')}</span>
      <strong>${nutritionFormat(suggestion.minWeightKg)}–${nutritionFormat(suggestion.maxWeightKg)} kg</strong>
      <p>Fourchette calculée en conservant la masse maigre estimée, pour ${suggestion.lowBodyFat}–${suggestion.highBodyFat} % de masse grasse. Point de départ suggéré : ${nutritionFormat(suggestion.recommendedWeightKg)} kg.${extra}</p>
      <small>Repères ACE adultes génériques, non médicaux. <a href="https://www.acefitness.org/about-ace/press-room/in-the-news/8602/body-fat-percentage-charting-averages-in-men-and-women-very-well-health/" target="_blank" rel="noopener">Voir les catégories de référence</a></small>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" data-profile-target-suggest>Utiliser le poids suggéré</button>
  </div>`;
}

function nutritionProfileWizardRead() {
  const value = id => document.getElementById(`nutrition-profile-${id}`)?.value ?? '';
  const checked = name => document.querySelector(`input[name="${name}"]:checked`)?.value || '';
  const days = Number(value('sport-days')) || 0;
  const minutes = Number(value('sport-minutes')) || 0;
  const weightKg = Number(value('weight'));
  const goalTargetWeightKg = value('target-weight') === '' ? null : Number(value('target-weight'));
  const goalType = checked('nutrition-profile-goal');
  const goalChangeKg = goalTargetWeightKg == null ? 0
    : goalType === 'fatLoss' || goalType === 'fitness'
      ? Math.max(0, weightKg - goalTargetWeightKg)
      : goalType === 'muscleGain' ? Math.max(0, goalTargetWeightKg - weightKg) : 0;
  return {
    age: Number(value('age')),
    sexForEquation: checked('nutrition-profile-sex'),
    bodyType: 'unknown',
    heightCm: Number(value('height')),
    weightKg,
    bodyFatPercent: value('body-fat') === '' ? null : Number(value('body-fat')),
    waistCm: null,
    method: 'mifflin',
    mcdonaldFactor: 15,
    physiqueGoal: value('physique'),
    targetLeanGainKg: Number(value('lean-gain')) || 0,
    activity: {
      workPattern: 'mostlySitting',
      neatLevel: value('neat'),
      stepsPerDay: Number(value('steps')) || 0,
      sportDaysPerWeek: days,
      sportMinutesPerSession: minutes,
      sportHoursPerWeek: days * minutes / 60,
      sportMet: Number(value('sport-met')) || 6
    },
    goalType,
    goalTargetWeightKg,
    goalChangeKg,
    targetWeeks: Number(value('weeks')) || 0
  };
}

function nutritionProfileWizardValidate(step) {
  const profile = nutritionProfileWizardRead();
  if (step === 0 && !['female', 'male'].includes(profile.sexForEquation)) return 'Choisis Femme ou Homme pour continuer.';
  if (step === 1 && !(Number.isInteger(profile.age) && profile.age >= 13 && profile.age <= 110)) return 'Renseigne un âge valide.';
  if (step === 2 && !(profile.heightCm >= 80 && profile.heightCm <= 250)) return 'Renseigne une taille valide entre 80 et 250 cm.';
  if (step === 3 && !(profile.weightKg >= 25 && profile.weightKg <= 400)) return 'Renseigne un poids valide entre 25 et 400 kg.';
  if (step === 4 && !['sedentary','light','moderate','active','veryActive'].includes(profile.activity.neatLevel)) {
    return 'Choisis le niveau qui décrit une semaine habituelle.';
  }
  if (step === 5 && !(profile.activity.stepsPerDay >= 0 && profile.activity.stepsPerDay <= 50000)) return 'Vérifie le nombre de pas (0 à 50 000 par jour).';
  if (step === 6 && !(profile.activity.sportDaysPerWeek >= 0 && profile.activity.sportDaysPerWeek <= 14)) return 'Vérifie le nombre de séances (0 à 14 par semaine).';
  if (step === 7 && (!(profile.activity.sportMinutesPerSession >= 0 && profile.activity.sportMinutesPerSession <= 300) ||
      profile.activity.sportHoursPerWeek > 40)) {
    return 'Vérifie la durée de séance (maximum 300 minutes).';
  }
  if (step === 8 && (profile.activity.sportMet < 2 || profile.activity.sportMet > 12)) return 'Choisis une intensité d’entraînement.';
  if (step === 9 && !['fatLoss','muscleGain','fitness','performance','maintenance'].includes(profile.goalType)) {
    return 'Choisis un objectif pour continuer.';
  }
  if (step === 10 && (!['athletic', 'fit', 'balanced', 'muscular'].includes(profile.physiqueGoal) ||
      !(profile.targetLeanGainKg >= 0 && profile.targetLeanGainKg <= 20))) {
    return 'Vérifie le physique souhaité et la masse maigre envisagée (0 à 20 kg).';
  }
  if (step === 12 && (!(profile.goalTargetWeightKg >= 25 && profile.goalTargetWeightKg <= 400) ||
      (profile.goalType === 'fatLoss' && profile.goalTargetWeightKg >= profile.weightKg) ||
      (profile.goalType === 'fitness' && profile.goalTargetWeightKg > profile.weightKg) ||
      (profile.goalType === 'muscleGain' && profile.goalTargetWeightKg <= profile.weightKg))) {
    return 'Vérifie le poids visé : inférieur pour perdre, supérieur pour prendre, ou égal pour maintenir.';
  }
  if (step === 11 && profile.bodyFatPercent != null &&
      !(profile.bodyFatPercent >= 2 && profile.bodyFatPercent <= 70)) return 'Vérifie le pourcentage de masse grasse (2 à 70 %).';
  if (step === 13 && profile.goalChangeKg > 0 &&
      !(Number.isInteger(profile.targetWeeks) && profile.targetWeeks >= 1 && profile.targetWeeks <= 104)) {
    return 'Indique un délai de 1 à 104 semaines pour cet objectif.';
  }
  return '';
}

function nutritionProfileWizardSyncGoalTarget(source = '') {
  const modal = document.getElementById('nutrition-profile-wizard');
  if (!modal) return;
  const targetInput = document.getElementById('nutrition-profile-target-weight');
  const rangeInput = document.getElementById('nutrition-profile-target-weight-range');
  const selectedGoal = () => document.querySelector('input[name="nutrition-profile-goal"]:checked')?.value || '';
  const setGoal = value => {
    const radio = document.querySelector(`input[name="nutrition-profile-goal"][value="${value}"]`);
    if (radio) radio.checked = true;
  };
  const weight = Number(document.getElementById('nutrition-profile-weight')?.value);
  let target = Number(targetInput?.value);
  if (source === 'target' && rangeInput) rangeInput.value = targetInput.value;
  if (source === 'range' && targetInput) {
    targetInput.value = rangeInput.value;
    target = Number(targetInput.value);
  }
  const leanGainInput = document.getElementById('nutrition-profile-lean-gain');
  if (((source === 'physique' && document.getElementById('nutrition-profile-physique')?.value === 'muscular') ||
      (source === 'goal' && selectedGoal() === 'muscleGain')) &&
      leanGainInput && Number(leanGainInput.value) === 0) leanGainInput.value = '2';
  if (source === 'goal' && weight > 0) {
    if (selectedGoal() === 'muscleGain' && !(target > weight)) targetInput.value = (weight * 1.02).toFixed(1);
    else if (['fatLoss', 'fitness'].includes(selectedGoal()) && !(target < weight)) targetInput.value = (weight * .95).toFixed(1);
    else if (['maintenance', 'performance'].includes(selectedGoal())) targetInput.value = weight.toFixed(1);
  } else if (['target', 'range'].includes(source) && weight > 0 && ['maintenance', 'performance'].includes(selectedGoal())) {
    setGoal(target < weight ? 'fatLoss' : target > weight ? 'muscleGain' : selectedGoal());
  }
  const profile = nutritionProfileWizardRead();
  const suggestion = document.getElementById('nutrition-profile-physique-suggestion');
  if (suggestion) suggestion.innerHTML = nutritionPhysiqueSuggestionMarkup(profile);
  const afterSuggestion = document.getElementById('nutrition-profile-physique-after-suggestion');
  if (afterSuggestion) afterSuggestion.innerHTML = nutritionPhysiqueSuggestionMarkup(profile);
  const leanWrap = document.getElementById('nutrition-profile-lean-gain-wrap');
  leanWrap?.classList.toggle('hidden', profile.physiqueGoal !== 'muscular' && profile.goalType !== 'muscleGain');
  if (rangeInput && weight > 0) {
    rangeInput.min = String(Math.max(25, Math.floor(weight * .65)));
    rangeInput.max = String(Math.min(400, Math.ceil(weight * 1.35)));
    rangeInput.value = String(Math.max(Number(rangeInput.min), Math.min(Number(rangeInput.max), Number(targetInput?.value) || weight)));
  }
  nutritionProfileWizardPreview();
}

function nutritionProfileWizardApplyPhysiqueTarget() {
  const profile = nutritionProfileWizardRead();
  const suggestion = nutritionPhysiqueTargetRange(profile);
  if (!suggestion) return;
  const target = document.getElementById('nutrition-profile-target-weight');
  if (target) target.value = suggestion.recommendedWeightKg.toFixed(1);
  const goal = suggestion.recommendedWeightKg < profile.weightKg
    ? 'fatLoss' : suggestion.recommendedWeightKg > profile.weightKg ? 'muscleGain' : 'maintenance';
  const goalRadio = document.querySelector(`input[name="nutrition-profile-goal"][value="${goal}"]`);
  if (goalRadio) goalRadio.checked = true;
  nutritionProfileWizardSyncGoalTarget('target');
  nutritionProfileWizardPreview();
}

function nutritionProfileWizardSetStep(step) {
  const steps = [...document.querySelectorAll('.nutrition-profile-step')];
  const lastStep = steps.length - 1;
  _nutritionProfileWizardStep = Math.max(0, Math.min(lastStep, step));
  steps.forEach((panel, index) => {
    panel.classList.toggle('hidden', index !== _nutritionProfileWizardStep);
    panel.setAttribute('aria-hidden', String(index !== _nutritionProfileWizardStep));
  });
  const label = document.getElementById('nutrition-profile-step-label');
  const title = document.getElementById('nutrition-profile-step-title');
  const bar = document.getElementById('nutrition-profile-progress-bar');
  const back = document.getElementById('nutrition-profile-back');
  const next = document.getElementById('nutrition-profile-next');
  const save = document.getElementById('nutrition-profile-save');
  const apply = document.getElementById('nutrition-profile-apply');
  const activeStep = steps[_nutritionProfileWizardStep];
  if (label) label.textContent = `Étape ${_nutritionProfileWizardStep + 1} sur ${steps.length}`;
  if (title) title.textContent = activeStep?.dataset.profileTitle || 'Questionnaire';
  if (bar) bar.style.width = `${((_nutritionProfileWizardStep + 1) / steps.length) * 100}%`;
  if (back) back.classList.toggle('hidden', _nutritionProfileWizardStep === 0);
  if (next) next.classList.toggle('hidden', _nutritionProfileWizardStep === lastStep);
  if (save) save.classList.toggle('hidden', _nutritionProfileWizardStep !== lastStep);
  if (apply) apply.classList.toggle('hidden', _nutritionProfileWizardStep !== lastStep);
  if (_nutritionProfileWizardStep === lastStep) nutritionProfileWizardPreview();
  if ([11, 12].includes(_nutritionProfileWizardStep)) {
    const view = document.getElementById('nutrition-mannequin-view');
    const slotId = _nutritionProfileWizardStep === 12 ? 'nutrition-mannequin-after-slot' : 'nutrition-mannequin-before-slot';
    const slot = document.getElementById(slotId);
    if (view && slot && view.parentElement !== slot) slot.appendChild(view);
    _nutritionMannequinController?.setComparisonMode(_nutritionProfileWizardStep === 12);
    nutritionEnsureMannequin();
    nutritionUpdateMannequin();
  }
  document.querySelector('.nutrition-profile-panel')?.scrollTo({ top: 0, behavior: 'smooth' });
  activeStep?.querySelector('h3')?.focus();
}

function nutritionWeightTrendSvg(profile, history = []) {
  const measurements = (Array.isArray(history) ? history : [])
    .filter(entry => Number.isFinite(Date.parse(entry.date)) && Number.isFinite(Number(entry.weight)) && Number(entry.weight) > 0)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const currentWeight = Number(profile.weightKg) || Number(measurements.at(-1)?.weight);
  if (!(currentWeight > 0)) return '';

  const storedTarget = Number(profile.goalTargetWeightKg);
  const goalChange = Math.max(0, Number(profile.goalChangeKg) || 0);
  const weeks = Math.max(4, Math.min(104, Number(profile.targetWeeks) || 12));
  const hasStoredTarget = Number.isFinite(storedTarget) && storedTarget >= 25 && storedTarget <= 400;
  const hasWeightGoal = ['fatLoss', 'fitness', 'muscleGain'].includes(profile.goalType) &&
    (hasStoredTarget ? Math.abs(storedTarget - currentWeight) > .05 : goalChange > 0);
  const targetWeight = hasWeightGoal && hasStoredTarget
    ? storedTarget
    : hasWeightGoal ? Math.max(1, currentWeight + (profile.goalType === 'muscleGain' ? goalChange : -goalChange)) : currentWeight;
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const pastWeeks = 8;
  const actual = measurements.map(entry => {
    const offset = (Date.parse(entry.date) - now.getTime()) / 604800000;
    return { offset, weight: Number(entry.weight) };
  }).filter(point => point.offset >= -pastWeeks && point.offset <= 0);
  const values = [...actual.map(point => point.weight), currentWeight, targetWeight];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = Math.max(.6, (max - min) * .18);
  const minY = Math.max(0, min - padding);
  const maxY = max + padding;
  const x = offset => 42 + ((offset + pastWeeks) / (pastWeeks + weeks)) * 360;
  const y = weight => 22 + ((maxY - weight) / Math.max(.1, maxY - minY)) * 130;
  const actualPoints = actual.map(point => `${x(point.offset).toFixed(1)},${y(point.weight).toFixed(1)}`).join(' ');
  const currentX = x(0);
  const targetX = x(weeks);
  const currentY = y(currentWeight);
  const targetY = y(targetWeight);
  const grid = [0, .5, 1].map(ratio => {
    const gridY = 22 + ratio * 130;
    const label = nutritionFormat(maxY - ratio * (maxY - minY));
    return `<line x1="42" y1="${gridY}" x2="402" y2="${gridY}" class="nutrition-chart-grid"/><text x="4" y="${gridY + 3}" class="nutrition-chart-axis">${label}</text>`;
  }).join('');
  return `<svg class="nutrition-weight-trend-svg" viewBox="0 0 420 190" role="img" aria-label="Poids mesuré et trajectoire indicative vers l’objectif">
    ${grid}
    <line x1="${currentX}" y1="18" x2="${currentX}" y2="155" class="nutrition-chart-today"/>
    ${actualPoints ? `<polyline points="${actualPoints}" class="nutrition-chart-actual"/>${actual.map(point => `<circle cx="${x(point.offset)}" cy="${y(point.weight)}" r="3.5" class="nutrition-chart-actual-dot"><title>${nutritionFormat(point.weight)} kg mesurés</title></circle>`).join('')}` : ''}
    ${hasWeightGoal ? `<line x1="${currentX}" y1="${currentY}" x2="${targetX}" y2="${targetY}" class="nutrition-chart-projection"/>
      <circle cx="${targetX}" cy="${targetY}" r="5" class="nutrition-chart-target-dot"/>` : ''}
    <circle cx="${currentX}" cy="${currentY}" r="5" class="nutrition-chart-current-dot"/>
    <text x="42" y="176" class="nutrition-chart-axis">−8 sem.</text>
    <text x="${currentX}" y="176" text-anchor="middle" class="nutrition-chart-axis">Aujourd’hui</text>
    <text x="402" y="176" text-anchor="end" class="nutrition-chart-axis">${hasWeightGoal ? `Objectif · ${weeks} sem.` : 'Tendance'}</text>
  </svg>`;
}

function nutritionBodyFatTrendSvg(history = []) {
  const entries = (Array.isArray(history) ? history : [])
    .filter(entry => Number.isFinite(Date.parse(entry.date)) && Number(entry.bodyFat) >= 2 && Number(entry.bodyFat) <= 70)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (entries.length < 2) return '';
  const values = entries.map(entry => Number(entry.bodyFat));
  const min = Math.max(0, Math.min(...values) - .8);
  const max = Math.max(...values) + .8;
  const y = value => 95 - ((value - min) / Math.max(.1, max - min)) * 72;
  const points = entries.map((entry, index) => `${(24 + index / (entries.length - 1) * 372).toFixed(1)},${y(Number(entry.bodyFat)).toFixed(1)}`).join(' ');
  return `<div class="nutrition-body-fat-trend"><strong>Masse grasse mesurée</strong><svg viewBox="0 0 420 124" role="img" aria-label="Évolution des mesures de masse grasse">
    <line x1="24" y1="23" x2="396" y2="23" class="nutrition-chart-grid"/><line x1="24" y1="95" x2="396" y2="95" class="nutrition-chart-grid"/>
    <polyline points="${points}" class="nutrition-chart-body-fat"/>
    ${entries.map((entry, index) => `<circle cx="${(24 + index / (entries.length - 1) * 372).toFixed(1)}" cy="${y(Number(entry.bodyFat)).toFixed(1)}" r="3.5" class="nutrition-chart-body-fat-dot"><title>${nutritionFormat(entry.bodyFat)} %</title></circle>`).join('')}
    <text x="24" y="116" class="nutrition-chart-axis">${new Date(entries[0].date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</text>
    <text x="396" y="116" text-anchor="end" class="nutrition-chart-axis">${new Date(entries.at(-1).date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</text>
  </svg></div>`;
}

function nutritionWeightTrendMarkup(profile = {}, history = []) {
  const measurements = Array.isArray(history) ? history : [];
  const currentWeight = Number(profile.weightKg) || Number(measurements.at(-1)?.weight);
  if (!(currentWeight > 0)) {
    return '<div class="nutrition-profile-trend-empty">Ajoute ton profil ou une première mesure de poids pour commencer ta courbe.</div>';
  }
  const storedTarget = Number(profile.goalTargetWeightKg);
  const hasStoredTarget = Number.isFinite(storedTarget) && storedTarget >= 25 && storedTarget <= 400;
  const hasGoal = ['fatLoss', 'fitness', 'muscleGain'].includes(profile.goalType) &&
    (hasStoredTarget ? Math.abs(storedTarget - currentWeight) > .05 : Number(profile.goalChangeKg) > 0);
  const target = hasGoal && hasStoredTarget
    ? storedTarget
    : hasGoal ? Math.max(1, currentWeight + (profile.goalType === 'muscleGain' ? 1 : -1) * Number(profile.goalChangeKg)) : currentWeight;
  const model = nutritionCalculateProfile(profile);
  const maxWeekly = ['fatLoss', 'fitness'].includes(profile.goalType) ? model?.mcdonaldFatLossMaximumKg : null;
  return `<section class="nutrition-profile-trend-card">
    <header><div><span class="mobile-eyebrow">COURBE DE PROGRESSION</span><h3>Poids réel et trajectoire</h3>
      <p>Les points viennent des pesées enregistrées; la ligne dorée est une projection linéaire, pas une promesse.</p></div></header>
    <div class="nutrition-profile-trend-stats">
      <div><strong>${nutritionFormat(currentWeight)} kg</strong><small>Repère actuel</small></div>
      <div><strong>${hasGoal ? `${nutritionFormat(target)} kg` : 'À définir'}</strong><small>Poids visé</small></div>
      <div><strong>${measurements.length}</strong><small>Mesure${measurements.length === 1 ? '' : 's'}</small></div>
    </div>
    <div class="nutrition-weight-chart-legend"><span><i class="is-actual"></i>Mesures réelles</span><span><i class="is-projection"></i>Trajectoire indicative</span></div>
    ${nutritionWeightTrendSvg({ ...profile, weightKg: currentWeight }, measurements)}
    ${maxWeekly != null ? `<p class="nutrition-profile-trend-note">Plafond théorique du modèle de mobilisation des graisses : ${nutritionFormat(maxWeekly)} kg/semaine à partir du taux saisi. Ce n’est pas un rythme recommandé.</p>` : ''}
    ${nutritionBodyFatTrendSvg(measurements)}
  </section>`;
}

let _nutritionProfileWizardStep = 0;
let _nutritionProfileWizardRole = 'client';

function nutritionProfileWizardPreview() {
  const result = nutritionCalculateProfile(nutritionProfileWizardRead());
  const root = document.getElementById('nutrition-profile-result');
  const hint = document.getElementById('nutrition-profile-goal-hint');
  const profile = nutritionProfileWizardRead();
  if (document.getElementById('nutrition-mannequin-view')) nutritionUpdateMannequin();
  if (hint) {
    if (profile.goalType === 'fatLoss' || profile.goalType === 'fitness') {
      hint.textContent = `Poids visé ${nutritionFormat(profile.goalTargetWeightKg)} kg · rythme demandé ${profile.targetWeeks ? nutritionFormat(profile.goalChangeKg / profile.targetWeeks) : '—'} kg/semaine. Le déficit proposé ne dépassera pas ${nutritionFormat(result?.maximumLossDeficitKcal || 0)} kcal/j et le rythme de départ ${nutritionFormat(result?.maximumWeeklyLossKg || 0)} kg/semaine.`;
    } else if (profile.goalType === 'muscleGain') {
      hint.textContent = `Poids visé ${nutritionFormat(profile.goalTargetWeightKg)} kg · surplus proposé ${nutritionFormat(result?.appliedDailyEnergyChangeKcal || 0)} kcal/j, plafonné à ${nutritionFormat(result?.maximumGainSurplusKcal || 0)} kcal/j. Rythme de prise visé : ${profile.targetWeeks ? nutritionFormat(profile.goalChangeKg / profile.targetWeeks) : '—'} kg/semaine.`;
    } else {
      hint.textContent = 'Pour le maintien ou la performance, la cible calorique reste proche du maintien estimé.';
    }
  }
  if (!root) return;
  if (!result) {
    root.innerHTML = '<p class="nutrition-profile-error">Complète les étapes précédentes pour afficher l’estimation.</p>';
    return;
  }
  const crossCheck = `Comparaison Lyle McDonald : ${nutritionFormat(result.mcdonaldRange.low)}–${nutritionFormat(result.mcdonaldRange.high)} kcal/j (14–16 kcal/lb)`;
  const fatLossLimit = ['fatLoss', 'fitness'].includes(profile.goalType) && result.safeForSelf
    ? result.mcdonaldFatLossMaximumKg != null
      ? `<div class="nutrition-profile-loss-limit"><strong>Plafond théorique du modèle · ${nutritionFormat(result.mcdonaldFatLossMaximumKg)} kg de graisse/semaine</strong>
          <p>Calcul : environ 31 kcal par livre de masse grasse et par jour, converties en perte théorique hebdomadaire. Une hypothèse basse parfois rapportée (22 kcal/lb/j, sans consensus) donne ${nutritionFormat(result.cautiousFatLossMaximumKg)} kg/semaine. Ce modèle issu des travaux d’Alpert, souvent relayé dans le contexte de McDonald, estime la mobilisation de graisse — pas la variation totale sur la balance, ni une cible sûre ou une promesse.</p>
          <small><a href="https://doi.org/10.1016/j.jtbi.2004.08.029" target="_blank" rel="noopener">Étude d’Alpert (2005)</a> · <a href="https://bodyrecomposition.com/fat-loss/muscle-loss-single-digit-bodyfat" target="_blank" rel="noopener">Contexte Lyle McDonald</a></small>
        </div>`
      : '<div class="nutrition-profile-loss-limit"><strong>Plafond personnalisé indisponible</strong><p>Le curseur de silhouette ne mesure pas la masse grasse. Utilise une mesure ou une estimation que tu souhaites réellement inclure; sinon, aucun taux n’est inventé pour le calcul.</p></div>'
    : '';
  const gainLimit = profile.goalType === 'muscleGain' && result.safeForSelf
    ? `<div class="nutrition-profile-loss-limit is-gain"><strong>Prise de masse maîtrisée · surplus proposé ${nutritionFormat(result.appliedDailyEnergyChangeKcal)} kcal/j</strong>
        <p>Le modèle limite le départ à ${nutritionFormat(result.maximumGainSurplusKcal)} kcal/j et environ ${nutritionFormat(result.maximumWeeklyGainKg)} kg/semaine (0,25 % du poids). Un surplus plus grand n’accélère pas nécessairement la synthèse musculaire et peut surtout ajouter du gras. La progression en musculation et les mesures guident les ajustements.</p>
        <small>Repères issus d’une revue sur la prise de masse hors saison : <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6680710/" target="_blank" rel="noopener">off-season bodybuilding review</a>.</small>
      </div>` : '';
  root.innerHTML = `<div class="nutrition-profile-result-card">
    <div class="nutrition-profile-result-maintenance"><span>Maintien estimé</span><strong>${nutritionFormat(result.maintenanceKcal)} <small>kcal/j</small></strong><small>${h(result.methodLabel)}</small></div>
    <div class="nutrition-profile-result-check">${h(crossCheck)}</div>
    ${result.targets ? `<div class="nutrition-profile-result-target"><span>Repère de départ proposé</span><strong>${nutritionFormat(result.targets.kcal)} kcal/j</strong>
      <div>Protéines ${nutritionFormat(result.targets.protein)} g · Glucides ${nutritionFormat(result.targets.carbs)} g · Lipides ${nutritionFormat(result.targets.fat)} g</div></div>` : '<p class="nutrition-profile-error">Aucune cible calorique automatique pour les moins de 18 ans.</p>'}
    <p class="nutrition-profile-feasibility is-${h(result.feasibility)}">${h(result.goalAssessment)}</p>
    ${profile.goalChangeKg > 0 ? `<p class="nutrition-profile-result-check">Cible choisie : ${nutritionFormat(result.targetWeightKg)} kg en ${profile.targetWeeks} semaines · rythme demandé ${nutritionFormat(result.requestedWeeklyKg)} kg/semaine (${nutritionFormat(result.weeklyRatePercent)} % du poids/semaine). Le calcul à 7 700 kcal/kg est un repère linéaire, pas une prédiction.</p>` : ''}
    ${fatLossLimit}
    ${['fatLoss', 'fitness'].includes(profile.goalType) && result.safeForSelf
      ? `<p class="nutrition-profile-result-check">Pour éviter un départ trop agressif, le plan plafonne ici le déficit à ${nutritionFormat(result.maximumLossDeficitKcal)} kcal/j et la perte de départ à ${nutritionFormat(result.maximumWeeklyLossKg)} kg/semaine. ${result.minimumWeeksAtLossCap ? `Délai plancher indicatif pour cette cible : ${result.minimumWeeksAtLossCap} semaines.` : ''} Réduis le déficit si la récupération, l’énergie ou les performances se dégradent.</p>`
      : ''}
    ${gainLimit}
    ${!result.safeForSelf ? '<p class="nutrition-profile-result-check">Aucun rythme de perte ou cible calorique automatique n’est proposé aux moins de 18 ans; établis le suivi avec un professionnel qualifié.</p>' : ''}
  </div>${nutritionWeightTrendMarkup(profile, _nutritionWeightHistoryClientId === nutritionClientId() ? _nutritionWeightHistory : [])}`;
}

function nutritionProfileWizardNext() {
  const error = nutritionProfileWizardValidate(_nutritionProfileWizardStep);
  const status = document.getElementById('nutrition-profile-error');
  if (status) status.textContent = error;
  if (error) return;
  nutritionProfileWizardSetStep(_nutritionProfileWizardStep + 1);
}

function nutritionProfileWizardBack() {
  nutritionProfileWizardSetStep(_nutritionProfileWizardStep - 1);
}

function nutritionOpenProfileWizard(role = 'client') {
  const openWizard = document.getElementById('nutrition-profile-wizard');
  if (openWizard) {
    openWizard.querySelector('.nutrition-profile-close')?.focus();
    return;
  }
  const clientId = nutritionClientId();
  if (!clientId) {
    toast('Profil client indisponible.', 'w');
    return;
  }
  _nutritionProfileWizardRole = role === 'coach' && currentUser?.isCoach ? 'coach' : 'client';
  const modal = document.createElement('div');
  modal.id = 'nutrition-profile-wizard';
  modal.className = 'nutrition-profile-wizard';
  modal.innerHTML = nutritionProfileWizardMarkup(nutritionProfileSeed(), _nutritionProfileWizardRole);
  modal.addEventListener('click', event => {
    if (event.target.closest('[data-profile-target-suggest]')) {
      event.preventDefault();
      nutritionProfileWizardApplyPhysiqueTarget();
      return;
    }
    if (event.target.closest('[data-profile-close]')) nutritionCloseProfileWizard();
  });
  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') nutritionCloseProfileWizard();
  });
  document.body.appendChild(modal);
  document.body.classList.add('nutrition-profile-open');
  document.getElementById('nutrition-profile-next')?.addEventListener('click', nutritionProfileWizardNext);
  document.getElementById('nutrition-profile-back')?.addEventListener('click', nutritionProfileWizardBack);
  document.getElementById('nutrition-profile-save')?.addEventListener('click', nutritionSaveProfileWizard);
  document.getElementById('nutrition-profile-apply')?.addEventListener('click', nutritionProfileWizardApplyToCoach);
  modal.querySelectorAll('input,select').forEach(input => {
    input.addEventListener('input', nutritionProfileWizardPreview);
    input.addEventListener('change', nutritionProfileWizardPreview);
  });
  modal.querySelectorAll('input[name="nutrition-profile-goal"]').forEach(input => {
    input.addEventListener('change', () => nutritionProfileWizardSyncGoalTarget('goal'));
  });
  modal.querySelector('#nutrition-profile-target-weight')?.addEventListener('input', () => nutritionProfileWizardSyncGoalTarget('target'));
  modal.querySelector('#nutrition-profile-target-weight-range')?.addEventListener('input', () => nutritionProfileWizardSyncGoalTarget('range'));
  modal.querySelector('#nutrition-profile-weeks-range')?.addEventListener('input', event => {
    const weeks = modal.querySelector('#nutrition-profile-weeks');
    if (weeks) weeks.value = event.target.value;
    nutritionProfileWizardPreview();
  });
  modal.querySelector('#nutrition-profile-weeks')?.addEventListener('input', event => {
    const range = modal.querySelector('#nutrition-profile-weeks-range');
    if (range) range.value = event.target.value;
  });
  modal.querySelectorAll('#nutrition-profile-lean-gain,#nutrition-profile-weight,#nutrition-profile-body-fat,input[name="nutrition-profile-sex"]').forEach(input => {
    input.addEventListener('input', () => nutritionProfileWizardSyncGoalTarget());
    input.addEventListener('change', () => {
      nutritionProfileWizardSyncGoalTarget();
      if (input.name === 'nutrition-profile-sex') nutritionUpdateMannequin();
    });
  });
  modal.querySelector('#nutrition-profile-body-fat-range')?.addEventListener('input', () => {
    nutritionUpdateMannequin({ useAsEstimate: true });
    nutritionProfileWizardSyncGoalTarget('body-fat');
  });
  modal.querySelector('#nutrition-profile-breast-cup')?.addEventListener('input', () => nutritionUpdateMannequin());
  modal.querySelector('#nutrition-profile-mannequin-profile')?.addEventListener('change', event => {
    window.NUTRITION_MANNEQUIN_SELECTED_PROFILE = event.target.value;
    _nutritionMannequinController?.destroy();
    _nutritionMannequinController = null;
    nutritionEnsureMannequin();
  });
  modal.querySelector('#nutrition-profile-fat-distribution')?.addEventListener('change', event => {
    const presets = {
      balanced: [1, 1, 1, 1, 1, 1, 1, 1, 1],
      android: [1.5, 1.4, .6, .6, .6, .9, 1.2, 1.1, 1.1],
      gynoid: [.6, .7, 1.6, 1.6, 1.5, 1, .9, .8, .8]
    };
    presets[event.target.value]?.forEach((value, index) => {
      const input = modal.querySelector(`[data-mannequin-zone="${index}"]`);
      if (input) {
        input.value = String(Math.round(value * 100));
        _nutritionMannequinController?.setZone(index, value);
      }
    });
  });
  modal.querySelectorAll('[data-mannequin-zone]').forEach(input => {
    input.addEventListener('input', () => _nutritionMannequinController?.setZone(
      Number(input.dataset.mannequinZone), Number(input.value) / 100
    ));
  });
  modal.querySelector('#nutrition-mannequin-grid')?.addEventListener('click', event => {
    const button = event.currentTarget;
    const visible = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(visible));
    _nutritionMannequinController?.setGrid(visible);
  });
  [['male', 'nutrition-mannequin-sex-male'], ['female', 'nutrition-mannequin-sex-female']].forEach(([sex, id]) => {
    modal.querySelector(`#${id}`)?.addEventListener('click', () => {
      const radio = modal.querySelector(`input[name="nutrition-profile-sex"][value="${sex}"]`);
      if (!radio) return;
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
      nutritionUpdateMannequin();
    });
  });
  modal.querySelector('#nutrition-profile-body-fat-clear')?.addEventListener('click', () => {
    const bodyFat = modal.querySelector('#nutrition-profile-body-fat');
    if (bodyFat) bodyFat.value = '';
    nutritionUpdateMannequin();
    nutritionProfileWizardSyncGoalTarget('body-fat');
  });
  modal.querySelector('#nutrition-profile-physique')?.addEventListener('change', () => nutritionProfileWizardSyncGoalTarget('physique'));
  nutritionProfileWizardSyncGoalTarget();
  nutritionUpdateMannequin();
  _nutritionProfileWizardStep = 0;
  nutritionProfileWizardSetStep(0);
  modal.querySelector('.nutrition-profile-close')?.focus();
}

function nutritionCloseProfileWizard() {
  _nutritionMannequinController?.destroy();
  _nutritionMannequinController = null;
  document.getElementById('nutrition-profile-wizard')?.remove();
  document.body.classList.remove('nutrition-profile-open');
}

async function nutritionSaveProfileWizard() {
  const invalid = Array.from({ length: 15 }, (_, step) => ({ step, error: nutritionProfileWizardValidate(step) }))
    .find(result => result.error);
  const error = invalid?.error || '';
  const status = document.getElementById('nutrition-profile-error');
  if (!document.getElementById('nutrition-profile-consent')?.checked) {
    if (status) status.textContent = _nutritionProfileWizardRole === 'coach'
      ? 'Confirme que le client a été informé avant d’enregistrer ces données.'
      : 'Confirme le partage de ces informations avec ton coach.';
    return;
  }
  if (status) status.textContent = error || '';
  if (error) {
    nutritionProfileWizardSetStep(invalid.step);
    return;
  }
  const clientId = nutritionClientId();
  const data = nutritionProfileWizardRead();
  const estimate = nutritionCalculateProfile(data);
  const updatedAt = new Date().toISOString();
  const actorId = nutritionActorId();
  const saved = {
    ...data,
    estimate,
    schemaVersion: 1,
    updatedAt,
    ...(actorId ? { updatedBy: actorId } : {})
  };
  const persisted = {
    ...data,
    schemaVersion: 1,
    updatedAt,
    ...(actorId ? { updatedBy: actorId } : {})
  };
  try {
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionProfile'), persisted);
    _nutritionProfile = saved;
    _nutritionProfileClientId = clientId;
    const clientPanel = document.getElementById('nutrition-profile-entry');
    if (clientPanel) clientPanel.innerHTML = nutritionClientProfileButtonMarkup(saved);
    nutritionBindProfileButtons(clientPanel);
    const weightHistory = _nutritionWeightHistoryClientId === clientId ? _nutritionWeightHistory : [];
    const clientTrend = document.getElementById('nutrition-profile-trend');
    if (clientTrend) clientTrend.innerHTML = nutritionWeightTrendMarkup(saved, weightHistory);
    const coachPanel = document.getElementById('coach-nutrition-profile-entry');
    if (coachPanel) coachPanel.innerHTML = nutritionProfileButtonMarkup('coach', saved);
    nutritionBindProfileButtons(coachPanel);
    const coachTrend = document.getElementById('coach-nutrition-profile-trend');
    if (coachTrend) coachTrend.innerHTML = nutritionWeightTrendMarkup(saved, weightHistory);
    nutritionCloseProfileWizard();
    if (!currentUser?.isCoach) renderNutritionMobileDashboard(_clientNutritionEntries, _nutritionTargets);
    toast(estimate?.targets ? 'Profil enregistré. Les objectifs du coach restent prioritaires.' : 'Profil enregistré; fais valider les repères par le coach.', 's');
  } catch (saveError) {
    console.error('Enregistrement du profil nutritionnel impossible', saveError);
    if (status) status.textContent = 'Enregistrement impossible. Vérifie la connexion et les règles Firestore.';
  }
}

function nutritionProfileWizardApplyToCoach() {
  if (!currentUser?.isCoach) return;
  if (!document.getElementById('nutrition-profile-consent')?.checked) {
    const status = document.getElementById('nutrition-profile-error');
    if (status) status.textContent = 'Confirme que le client a été informé avant d’appliquer ces repères.';
    return;
  }
  const profile = nutritionProfileWizardRead();
  const estimate = nutritionCalculateProfile(profile);
  if (!estimate?.targets) {
    const status = document.getElementById('nutrition-profile-error');
    if (status) status.textContent = estimate ? estimate.goalAssessment : 'Complète un profil valide avant l’application.';
    return;
  }
  const goalMap = { maintenance: 'performance', fitness: 'fitness', performance: 'performance', fatLoss: 'fatLoss', muscleGain: 'muscleGain' };
  const set = (id, value) => { const node = document.getElementById(id); if (node) node.value = value; };
  set('coach-nutrition-goal', goalMap[profile.goalType] || 'performance');
  set('coach-nutrition-weight', profile.weightKg);
  set('coach-nutrition-plan-weeks', profile.targetWeeks);
  set('coach-nutrition-neat', profile.activity.neatLevel);
  set('coach-nutrition-steps', profile.activity.stepsPerDay);
  set('coach-nutrition-sport-hours', profile.activity.sportHoursPerWeek);
  set('coach-nutrition-sport-met', profile.activity.sportMet);
  Object.entries(estimate.targets).forEach(([key, value]) => set(`coach-nutrition-target-${key}`, value));
  const note = document.getElementById('coach-nutrition-estimate-note');
  if (note) note.textContent = `Appliqué depuis le questionnaire · ${estimate.methodLabel}. Relis puis enregistre les objectifs du plan.`;
  nutritionCloseProfileWizard();
}

function nutritionApplyEstimate() {
  const weight = document.getElementById('coach-nutrition-weight')?.value;
  const goal = document.getElementById('coach-nutrition-goal')?.value;
  const estimate = nutritionEstimateTargets(goal, weight, nutritionActivityValues());
  if (!estimate) {
    toast('Complète le profil âge, taille, poids et sexe pour calculer l’estimation Mifflin.', 'w');
    return;
  }
  Object.entries(estimate).filter(([key]) => ['kcal','protein','carbs','fat'].includes(key)).forEach(([key, value]) => {
    const input = document.getElementById(`coach-nutrition-target-${key}`);
    if (input) input.value = value;
  });
  const note = document.getElementById('coach-nutrition-estimate-note');
  if (note) note.textContent = `Proposition indicative · ${estimate.method}. Vérifie le résultat avec le questionnaire et les tendances du client.`;
}

function nutritionAddCustomGoalRow(goal = {}) {
  const list = document.getElementById('coach-nutrition-custom-goals');
  if (!list) return;
  const row = document.createElement('div');
  row.className = 'nutrition-custom-goal';
  row.style.cssText = 'display:grid;grid-template-columns:minmax(100px,1fr) minmax(70px,.5fr) minmax(60px,.35fr) auto;gap:.4rem;margin-top:.45rem;align-items:center';
  row.innerHTML = `<input class="inp nutrition-custom-goal-name" maxlength="50" placeholder="Ex. Fibres" value="${h(goal.name || '')}" aria-label="Nom de l’objectif">
    <input class="inp nutrition-custom-goal-value" type="number" min="0" max="100000" step="any" placeholder="Valeur" value="${Number(goal.value) || ''}" aria-label="Valeur de l’objectif">
    <input class="inp nutrition-custom-goal-unit" maxlength="12" placeholder="g, L…" value="${h(goal.unit || '')}" aria-label="Unité de l’objectif">
    <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.nutrition-custom-goal').remove()" aria-label="Retirer l’objectif">×</button>`;
  list.appendChild(row);
}

function nutritionPlanGuidanceMarkup(guidance) {
  const fields = [
    ['general', 'Repères généraux', 'Ex. garde une assiette équilibrée, sans pesée stricte.'],
    ['breakfast', 'Petit-déjeuner', 'Ex. protéines + fibres; glucides selon la faim et l’activité.'],
    ['lunch', 'Déjeuner', 'Ex. ½ légumes, ¼ protéines, ¼ féculents; ajuste selon l’entraînement.'],
    ['dinner', 'Dîner', 'Ex. adapte la part de glucides à l’activité du jour, sans interdits automatiques.'],
    ['snack', 'Collation', 'Ex. utile si faim ou entraînement; pas obligatoire.']
  ];
  return `<section style="margin-top:.85rem;padding:.85rem;border:1px solid var(--border);border-radius:.8rem">
    <h5 style="font-size:.75rem;font-weight:900;text-transform:uppercase">Conseils du coach — indications souples</h5>
    <p style="font-size:.63rem;color:var(--muted);margin:.3rem 0 .55rem">Note des indications simples (composition de l’assiette, portions, timing, aliments à limiter). L’IA pourra ensuite proposer des idées de repas à partir de ces repères.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:.6rem">
      ${fields.map(([key, label, placeholder]) => `<label style="display:block;font-size:.62rem;color:var(--muted)">${label}
        <textarea class="inp coach-nutrition-guidance" data-guidance="${key}" maxlength="1000" rows="${key === 'general' ? 3 : 2}" placeholder="${h(placeholder)}" style="margin-top:.25rem">${h(guidance?.[key] || '')}</textarea>
      </label>`).join('')}
    </div>
  </section>`;
}

function nutritionGeminiPanelMarkup() {
  const available = typeof window.deltaGemini?.generateNutritionPlan === 'function';
  return `<section style="margin-top:.85rem;padding:.85rem;border:1px solid rgba(66,133,244,.28);border-radius:.8rem;background:rgba(66,133,244,.035)">
    <h5 style="font-size:.75rem;font-weight:900;text-transform:uppercase">Idées de repas avec Gemini</h5>
    <p style="font-size:.63rem;color:var(--muted);margin:.3rem 0 .55rem">Génère une semaine d’idées alignées sur les objectifs et conseils ci-dessus. Tu peux les relire avant de les enregistrer; ce ne sont pas des prescriptions.</p>
    <label style="display:block;font-size:.62rem;color:var(--muted)">Préférences à prendre en compte (facultatif)
      <textarea id="coach-nutrition-gemini-preferences" class="inp" maxlength="1200" rows="2" placeholder="Ex. repas végétariens, recettes simples, budget limité…" style="margin-top:.25rem"></textarea>
    </label>
    <p style="font-size:.58rem;color:var(--muted);margin-top:.35rem">Gemini reçoit l’objectif, le poids, les macros, les conseils et tes préférences saisies — pas le nom ni les coordonnées. Ne renseigne pas d’information médicale. Disponible dans l’application bureau.</p>
    <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin-top:.55rem">
      <button id="coach-nutrition-gemini-generate" type="button" class="btn btn-ghost btn-sm" onclick="nutritionGenerateGeminiMealPlan()" ${available ? '' : 'disabled'}>✨ Générer une semaine d’idées</button>
      ${available ? '<button type="button" class="btn btn-ghost btn-sm" onclick="openGeminiSessionModal()">Configurer la clé Gemini</button>' : ''}
      <span id="coach-nutrition-gemini-status" role="status" aria-live="polite" style="font-size:.62rem;color:var(--muted)">${available ? '' : 'Ouvre l’application bureau DELTA pour utiliser Gemini.'}</span>
    </div>
    <div id="coach-nutrition-gemini-preview" style="margin-top:.65rem"></div>
  </section>`;
}

function nutritionRenderGeminiMealPreview(suggestions) {
  const target = document.getElementById('coach-nutrition-gemini-preview');
  if (!target) return;
  const days = Array.isArray(suggestions?.days) ? suggestions.days : [];
  if (!days.length) {
    target.innerHTML = '';
    return;
  }
  const isDraft = _coachNutritionMealDraftClientId === currentClient?.id && suggestions === _coachNutritionMealDraft;
  target.innerHTML = `<div class="card" style="padding:.8rem">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap">
      <strong style="font-size:.7rem;text-transform:uppercase">${isDraft ? 'Aperçu à valider' : 'Suggestions enregistrées'}</strong>
      ${isDraft ? '<button id="coach-nutrition-gemini-save" type="button" class="btn btn-primary btn-sm" onclick="nutritionSaveGeminiMealPlan()">Enregistrer ces idées</button>' : ''}
    </div>
    ${suggestions.summary ? `<p style="font-size:.65rem;color:var(--muted);margin-top:.35rem">${h(suggestions.summary)}</p>` : ''}
    <p style="font-size:.58rem;color:var(--muted);margin-top:.3rem">Cette semaine type est réutilisée dans les semaines du suivi; vérifie et adapte les idées avant de les partager.</p>
    ${days.map(day => `<details style="margin-top:.45rem;border:1px solid var(--border);border-radius:.55rem;padding:.45rem .6rem">
      <summary style="cursor:pointer;font-size:.67rem;font-weight:800">${h(day.day || '')}</summary>
      ${NUTRITION_MEALS.map(([key, label]) => `<p style="font-size:.62rem;margin-top:.35rem"><strong>${label} :</strong> ${h(day.meals?.[key] || 'Libre / facultatif')}</p>`).join('')}
    </details>`).join('')}
  </div>`;
}

function renderCoachNutrition() {
  const root = document.getElementById('sub-nutrition');
  if (!root || !currentClient) return;
  const today = nutritionLocalDate();
  const latestWeight = (_weightHistory || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.weight;
  const plan = _coachNutritionPlanClientId === currentClient.id ? (_coachNutritionPlan || {}) : {};
  const startDate = plan.startDate || today;
  const weekCount = Math.min(52, Math.max(1, Number(plan.weeks) || 8));
  _coachNutritionWeek = Math.min(weekCount, Math.max(1, _coachNutritionWeek));
  root.innerHTML = `<div class="card" style="padding:1.5rem">
    <header style="margin-bottom:1rem">
      <h4 style="font-family:'Barlow Condensed',sans-serif;font-size:1.5rem;font-weight:900;font-style:italic;text-transform:uppercase">CONSEILS & SUIVI NUTRITIONNEL</h4>
      <p style="font-size:.68rem;color:var(--muted);margin-top:.2rem">Pose un cadre et des repères souples; le suivi hebdomadaire montre ensuite ce que le client a réellement déclaré.</p>
    </header>
    <section style="padding:1rem;background:var(--surface);border:1px solid var(--border);border-radius:.8rem;margin-bottom:1rem">
      <h5 style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;text-transform:uppercase;margin-bottom:.65rem">Définir le cadre nutritionnel</h5>
      <div id="coach-nutrition-profile-entry">${nutritionProfileButtonMarkup('coach', _nutritionProfileClientId === currentClient.id ? _nutritionProfile : {})}</div>
      <div id="coach-nutrition-profile-trend"></div>
      ${nutritionCoachEntryModesMarkup(_nutritionTargets)}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.65rem">
        <label style="font-size:.62rem;color:var(--muted)">Objectif
          <select id="coach-nutrition-goal" class="inp" style="margin-top:.25rem">
            ${[['performance','Performance'],['fatLoss','Perte de gras'],['fitness','Remise en forme'],['muscleGain','Prise de masse']].map(([value,label]) => `<option value="${value}" ${(plan.goal || 'performance') === value ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </label>
        <label style="font-size:.62rem;color:var(--muted)">Poids de référence (kg)
          <input id="coach-nutrition-weight" class="inp" type="number" min="1" max="400" step=".1" value="${Number(plan.weight) || Number(latestWeight) || Number(currentClient.weight) || ''}" style="margin-top:.25rem">
        </label>
        <label style="font-size:.62rem;color:var(--muted)">Début du plan
          <input id="coach-nutrition-plan-start" class="inp" type="date" value="${h(startDate)}" style="margin-top:.25rem">
        </label>
        <label style="font-size:.62rem;color:var(--muted)">Durée (semaines)
          <input id="coach-nutrition-plan-weeks" class="inp" type="number" min="1" max="52" step="1" value="${weekCount}" style="margin-top:.25rem">
        </label>
      </div>
      <section class="nutrition-activity-card">
        <h5>Activité quotidienne · NEAT + sport</h5>
        <div>
          <label>Activité hors entraînement
            <select id="coach-nutrition-neat" class="inp">
              ${[['sedentary','Très sédentaire'],['light','Légère'],['moderate','Modérée'],['active','Active'],['veryActive','Très active']].map(([value,label]) => `<option value="${value}" ${(plan.activity?.neatLevel || 'moderate') === value ? 'selected' : ''}>${label}</option>`).join('')}
            </select>
          </label>
          <label>Pas moyens / jour
            <input id="coach-nutrition-steps" class="inp" type="number" min="0" max="50000" step="500" value="${Number(plan.activity?.stepsPerDay) || ''}" placeholder="Ex. 7500">
          </label>
          <label>Sport structuré (h / semaine)
            <input id="coach-nutrition-sport-hours" class="inp" type="number" min="0" max="40" step=".5" value="${Number(plan.activity?.sportHoursPerWeek) || 0}">
          </label>
          <label>Intensité moyenne
            <select id="coach-nutrition-sport-met" class="inp">
              ${[[3,'Légère'],[5,'Modérée'],[6,'Soutenue'],[7,'Intense'],[9,'Très intense']].map(([value,label]) => `<option value="${value}" ${Number(plan.activity?.sportMet || 6) === value ? 'selected' : ''}>${label}</option>`).join('')}
            </select>
          </label>
        </div>
        <p>Les pas servent de repère pour choisir le NEAT et ne sont pas ajoutés une deuxième fois. Le sport est estimé séparément à partir des heures et de l’intensité.</p>
      </section>
      <button type="button" class="btn btn-ghost btn-sm" onclick="nutritionApplyEstimate()" style="margin-top:.65rem">Calculer une proposition macros & calories</button>
      <p id="coach-nutrition-estimate-note" style="font-size:.61rem;color:var(--muted);margin-top:.35rem">Le questionnaire partagé fournit la méthode, le maintien, une comparaison et le délai estimé. Le calcul reste une approximation à ajuster selon les tendances; un profil incomplet n’est pas remplacé par une formule hasardeuse.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:.6rem;margin-top:.75rem">
        <label style="font-size:.62rem;color:var(--muted)">Calories (kcal)<input id="coach-nutrition-target-kcal" class="inp" type="number" min="0" max="20000" step="10" style="margin-top:.25rem"></label>
        <label style="font-size:.62rem;color:var(--muted)">Protéines (g)<input id="coach-nutrition-target-protein" class="inp" type="number" min="0" max="1000" step="1" style="margin-top:.25rem"></label>
        <label style="font-size:.62rem;color:var(--muted)">Glucides (g)<input id="coach-nutrition-target-carbs" class="inp" type="number" min="0" max="1000" step="1" style="margin-top:.25rem"></label>
        <label style="font-size:.62rem;color:var(--muted)">Lipides (g)<input id="coach-nutrition-target-fat" class="inp" type="number" min="0" max="1000" step="1" style="margin-top:.25rem"></label>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;margin-top:.8rem;flex-wrap:wrap">
        <strong style="font-size:.68rem">Objectifs complémentaires (ex. fibres, hydratation)</strong>
        <button type="button" class="btn btn-ghost btn-sm" onclick="nutritionAddCustomGoalRow()">+ Ajouter un objectif</button>
      </div>
      <div id="coach-nutrition-custom-goals"></div>
      ${nutritionPlanGuidanceMarkup(plan.guidance)}
      ${nutritionGeminiPanelMarkup()}
      <button class="btn btn-primary btn-sm" onclick="saveCoachNutritionTargets()" style="margin-top:.8rem">Enregistrer les conseils et objectifs</button>
    </section>
    <div id="coach-nutrition-reports"></div>
    <div style="margin:1rem 0">
      <h5 style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;text-transform:uppercase;margin-bottom:.55rem">Semaines du plan · ${nutritionGoalLabel(plan.goal || 'performance')} · ${weekCount} au total</h5>
      <div id="coach-nutrition-weeks" style="display:flex;gap:.4rem;overflow-x:auto;padding:.15rem 0 .5rem">
        ${Array.from({ length: weekCount }, (_, index) => `<button type="button" class="btn ${index + 1 === _coachNutritionWeek ? 'btn-primary' : 'btn-ghost'} btn-sm" onclick="selectCoachNutritionWeek(${index + 1})">S${String(index + 1).padStart(2, '0')}</button>`).join('')}
      </div>
    </div>
    <div id="coach-nutrition-week-summary"></div>
    <div id="coach-nutrition-week-days" style="margin-top:.8rem"></div>
  </div>`;
  nutritionBindProfileButtons(document.getElementById('coach-nutrition-profile-entry'));
  (plan.customGoals || []).forEach(goal => nutritionAddCustomGoalRow(goal));
  nutritionRenderGeminiMealPreview(
    _coachNutritionMealDraftClientId === currentClient.id ? _coachNutritionMealDraft : plan.aiMealSuggestions
  );
  loadCoachNutritionEntries();
}

function selectCoachNutritionWeek(week) {
  const weekCount = Math.max(1, Number(_coachNutritionPlan?.weeks) || 8);
  _coachNutritionWeek = Math.min(weekCount, Math.max(1, Number(week) || 1));
  document.querySelectorAll('#coach-nutrition-weeks button').forEach((button, index) => {
    button.classList.toggle('btn-primary', index + 1 === _coachNutritionWeek);
    button.classList.toggle('btn-ghost', index + 1 !== _coachNutritionWeek);
  });
  nutritionRenderCoachWeek(_coachNutritionEntries, _nutritionTargets, {
    ...(_coachNutritionPlan || {}),
    startDate: _coachNutritionPlan?.startDate || nutritionLocalDate()
  });
}

async function nutritionGenerateGeminiMealPlan() {
  const clientId = currentClient?.id;
  const button = document.getElementById('coach-nutrition-gemini-generate');
  const status = document.getElementById('coach-nutrition-gemini-status');
  if (!currentUser?.isCoach || !clientId || typeof window.deltaGemini?.generateNutritionPlan !== 'function') {
    if (status) status.textContent = 'La génération Gemini est disponible dans l’application bureau DELTA.';
    return;
  }
  if (button) button.disabled = true;
  if (status) status.textContent = 'Gemini prépare des idées de repas pour les 7 jours…';
  try {
    const keys = ['kcal', 'protein', 'carbs', 'fat'];
    const targets = Object.fromEntries(keys.map(key => [
      key,
      Number(document.getElementById(`coach-nutrition-target-${key}`)?.value) || Number(_nutritionTargets[key]) || null
    ]));
    const guidance = Object.fromEntries(Array.from(document.querySelectorAll('.coach-nutrition-guidance')).map(input => [
      input.dataset.guidance,
      input.value.trim()
    ]));
    const result = await window.deltaGemini.generateNutritionPlan({
      context: {
        goal: document.getElementById('coach-nutrition-goal')?.value || _coachNutritionPlan?.goal || 'performance',
        weightKg: Number(document.getElementById('coach-nutrition-weight')?.value) || Number(_coachNutritionPlan?.weight) || null,
        targets,
        guidance
      },
      preferences: document.getElementById('coach-nutrition-gemini-preferences')?.value || ''
    });
    if (currentClient?.id !== clientId) return;
    if (!Array.isArray(result?.days) || result.days.length !== 7) {
      throw new Error('La proposition Gemini ne contient pas les 7 jours attendus.');
    }
    _coachNutritionMealDraft = {
      summary: String(result.summary || '').slice(0, 500),
      days: result.days.map((day, index) => ({
        day: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'][index],
        meals: Object.fromEntries(NUTRITION_MEALS.map(([key]) => [key, String(day?.meals?.[key] || '').slice(0, 800)]))
      }))
    };
    _coachNutritionMealDraftClientId = clientId;
    nutritionRenderGeminiMealPreview(_coachNutritionMealDraft);
    if (status) status.textContent = 'Aperçu prêt : relis et enregistre les idées si elles te conviennent.';
  } catch (error) {
    console.error('Génération des idées de repas Gemini impossible', error);
    if (status) status.textContent = error.message || 'La génération a échoué.';
  } finally {
    const currentButton = document.getElementById('coach-nutrition-gemini-generate');
    if (currentButton) currentButton.disabled = false;
  }
}

async function nutritionSaveGeminiMealPlan() {
  const clientId = currentClient?.id;
  const draft = _coachNutritionMealDraft;
  if (!currentUser?.isCoach || !clientId || _coachNutritionMealDraftClientId !== clientId || !draft?.days?.length) return;
  const macroLimits = { kcal: 20000, protein: 1000, carbs: 1000, fat: 1000 };
  const targets = {};
  for (const [key, max] of Object.entries(macroLimits)) {
    const raw = document.getElementById(`coach-nutrition-target-${key}`)?.value ?? '';
    const value = raw.trim() === '' ? Number(_nutritionTargets[key]) || 0 : Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > max) {
      toast('Vérifie les objectifs macros avant d’enregistrer les idées.', 'w');
      return;
    }
    targets[key] = value;
  }
  const startDate = document.getElementById('coach-nutrition-plan-start')?.value || nutritionLocalDate();
  const weeks = Number(document.getElementById('coach-nutrition-plan-weeks')?.value) || 8;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isInteger(weeks) || weeks < 1 || weeks > 52) {
    toast('Vérifie la date de début et la durée du plan.', 'w');
    return;
  }
  const customGoals = Array.from(document.querySelectorAll('#coach-nutrition-custom-goals .nutrition-custom-goal')).map(row => ({
    name: row.querySelector('.nutrition-custom-goal-name')?.value.trim() || '',
    value: Number(row.querySelector('.nutrition-custom-goal-value')?.value),
    unit: row.querySelector('.nutrition-custom-goal-unit')?.value.trim() || ''
  })).filter(goal => goal.name && Number.isFinite(goal.value) && goal.value >= 0);
  const guidance = Object.fromEntries(Array.from(document.querySelectorAll('.coach-nutrition-guidance')).map(input => [
    input.dataset.guidance,
    input.value.trim()
  ]));
  const actorId = nutritionActorId();
  const updatedAt = new Date().toISOString();
  const basePlan = _coachNutritionPlanClientId === clientId ? (_coachNutritionPlan || {}) : {};
  const weight = Number(document.getElementById('coach-nutrition-weight')?.value) ||
    Number(basePlan.weight) || Number(currentClient.weight) || null;
  const activity = nutritionActivityValues(basePlan);
  if (!nutritionActivityValid(activity)) {
    toast('Vérifie le niveau NEAT, le nombre de pas et les heures de sport.', 'w');
    return;
  }
  const plan = {
    ...basePlan,
    goal: document.getElementById('coach-nutrition-goal')?.value || basePlan.goal || 'performance',
    weight,
    activity,
    startDate,
    weeks,
    guidance,
    customGoals,
    aiMealSuggestions: draft,
    aiMealSuggestionsUpdatedAt: updatedAt,
    updatedAt,
    ...(actorId ? { updatedBy: actorId } : {})
  };
  try {
    await Promise.all([
      window.fdb.setDoc(
        window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionPlan'),
        plan
      ),
      window.fdb.setDoc(
        window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionTargets'),
        { ..._nutritionTargets, ...targets, customGoals, updatedAt, ...(actorId ? { updatedBy: actorId } : {}) }
      )
    ]);
    _coachNutritionPlan = plan;
    _coachNutritionPlanClientId = clientId;
    _nutritionTargets = { ..._nutritionTargets, ...targets, customGoals };
    _coachNutritionMealDraft = null;
    _coachNutritionMealDraftClientId = null;
    nutritionRenderGeminiMealPreview(plan.aiMealSuggestions);
    await nutritionRenderCoachWeek(_coachNutritionEntries, _nutritionTargets, {
      ...plan,
      startDate: plan.startDate || nutritionLocalDate()
    });
    const status = document.getElementById('coach-nutrition-gemini-status');
    if (status) status.textContent = 'Les suggestions sont enregistrées et apparaissent dans le suivi hebdomadaire.';
    toast('Suggestions Gemini enregistrées.', 's');
  } catch (error) {
    console.error('Enregistrement des suggestions Gemini impossible', error);
    toast('Impossible d’enregistrer les suggestions Gemini.', 'e');
  }
}

async function nutritionRenderCoachWeek(entries, targets, plan) {
  const start = nutritionPlanDate(plan.startDate, (_coachNutritionWeek - 1) * 7);
  const dates = Array.from({ length: 7 }, (_, index) => nutritionPlanDate(start, index));
  const selectedWeek = _coachNutritionWeek;
  const clientId = currentClient?.id;
  const weekEntries = entries.filter(entry => dates.includes(entry.date));
  const totals = document.getElementById('coach-nutrition-week-summary');
  if (totals) {
    const range = `${new Date(`${dates[0]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${new Date(`${dates[6]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    totals.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:.5rem;flex-wrap:wrap"><h5 style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;text-transform:uppercase">Semaine ${_coachNutritionWeek}</h5><span style="font-size:.65rem;color:var(--muted)">${range}</span></div>${nutritionTotalsMarkup(weekEntries)}`;
  }
  const daysTarget = document.getElementById('coach-nutrition-week-days');
  if (!daysTarget) return;
  const customActuals = Object.fromEntries(await Promise.all(dates.map(async date => [
    date,
    await nutritionFetchDailyGoalValues(clientId, date)
  ])));
  if (currentClient?.id !== clientId || _coachNutritionWeek !== selectedWeek ||
      !document.getElementById('coach-nutrition-week-days')) return;
  daysTarget.innerHTML = dates.map((date, dayIndex) => {
    const dayEntries = weekEntries.filter(entry => entry.date === date);
    const weekdayIndex = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
    const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<details style="border:1px solid var(--border);border-radius:.8rem;padding:.75rem;margin-top:.6rem" ${dayIndex === 0 ? 'open' : ''}>
      <summary style="cursor:pointer;font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;text-transform:uppercase">${h(dateLabel)} <span style="font-size:.65rem;color:var(--muted);font-family:inherit;font-weight:600;text-transform:none">· ${nutritionFormat(nutritionTotals(dayEntries).kcal)} kcal consommées</span></summary>
      ${plan.guidance?.general ? `<p style="padding:.55rem .65rem;background:var(--surface);border-radius:.6rem;font-size:.68rem;margin-top:.55rem"><strong style="color:var(--gold)">REPÈRE</strong> · ${h(plan.guidance.general).replace(/\n/g, '<br>')}</p>` : ''}
      <div style="margin-top:.6rem">${nutritionProgressMarkup(dayEntries, targets)}</div>
      ${nutritionCustomGoalsProgressMarkup(targets, customActuals[date])}
      ${NUTRITION_MEALS.map(([meal, label]) => {
        const mealEntries = dayEntries.filter(entry => entry.meal === meal);
        const advice = plan.guidance?.[meal] || '';
        const mealIdea = (_coachNutritionMealDraftClientId === clientId
          ? _coachNutritionMealDraft
          : plan.aiMealSuggestions)?.days?.[weekdayIndex]?.meals?.[meal] || '';
        return `<section style="padding:.65rem 0;border-top:1px solid var(--border);margin-top:.55rem">
          <div style="display:flex;justify-content:space-between;gap:.5rem;align-items:baseline;flex-wrap:wrap">
            <strong style="font-size:.72rem;text-transform:uppercase">${label}</strong>
            <span style="font-size:.62rem;color:var(--muted)">${nutritionFormat(nutritionTotals(mealEntries).kcal)} kcal enregistrées</span>
          </div>
          <div style="font-size:.68rem;margin-top:.3rem"><span style="color:var(--gold);font-weight:800">CONSEIL</span> · ${advice ? h(advice).replace(/\n/g, '<br>') : '<span style="color:var(--muted);font-style:italic">Aucun conseil défini pour ce repas.</span>'}</div>
          ${mealIdea ? `<div style="font-size:.68rem;margin-top:.25rem"><span style="color:#8ab4f8;font-weight:800">IDÉE GEMINI</span> · ${h(mealIdea).replace(/\n/g, '<br>')}</div>` : ''}
          <div style="margin-top:.25rem"><span style="font-size:.62rem;color:var(--muted);font-weight:800">RÉALISÉ</span>${mealEntries.length ? mealEntries.map(entry => nutritionEntryMarkup(entry, false)).join('') : '<p style="font-size:.65rem;color:var(--muted);font-style:italic;margin-top:.25rem">Rien de déclaré pour ce repas.</p>'}</div>
        </section>`;
      }).join('')}
    </details>`;
  }).join('');
}

async function loadCoachNutritionEntries() {
  const clientId = currentClient?.id;
  if (!currentUser?.isCoach || !clientId) return;
  try {
    const [targets, plan, profile, weightHistory] = await Promise.all([
      nutritionFetchTargets(clientId), nutritionFetchPlan(clientId), nutritionFetchProfile(clientId),
      nutritionFetchWeightHistory(clientId)
    ]);
    const planStart = plan.startDate || nutritionLocalDate();
    const planEnd = nutritionPlanDate(planStart, Math.max(0, Math.min(52, Number(plan.weeks) || 8) * 7 - 1));
    const reportStart = [planStart, nutritionPlanDate(nutritionLocalDate(), -90)].sort()[0];
    const reportEndDates = [planEnd, nutritionPlanDate(nutritionLocalDate(), 14)].sort();
    const reportEnd = reportEndDates[reportEndDates.length - 1];
    const [entries, reportSnapshot] = await Promise.all([
      nutritionFetchEntries(clientId, planStart, planEnd),
      window.fdb.getDocs(nutritionReportPath(clientId).where('date', '>=', reportStart).where('date', '<=', reportEnd))
        .catch(error => {
          console.warn('Chargement des repas à vérifier impossible', error);
          return { forEach() {} };
        })
    ]);
    if (currentClient?.id !== clientId || !document.getElementById('coach-nutrition-week-days')) return;
    const reports = [];
    reportSnapshot.forEach(doc => reports.push({ id: doc.id, ...doc.data() }));
    const planNeedsRender = _coachNutritionPlanClientId !== clientId;
    if (_coachNutritionMealDraftClientId && _coachNutritionMealDraftClientId !== clientId) {
      _coachNutritionMealDraft = null;
      _coachNutritionMealDraftClientId = null;
    }
    _coachNutritionEntries = entries;
    _nutritionCoachReports = reports;
    _nutritionTargets = targets;
    _nutritionProfile = profile;
    _nutritionProfileClientId = clientId;
    _nutritionWeightHistory = weightHistory;
    _nutritionWeightHistoryClientId = clientId;
    _coachNutritionPlan = plan;
    _coachNutritionPlanClientId = clientId;
    if (planNeedsRender) {
      renderCoachNutrition();
      nutritionRenderCoachReports();
      return;
    }
    ['kcal', 'protein', 'carbs', 'fat'].forEach(key => {
      const input = document.getElementById(`coach-nutrition-target-${key}`);
      if (input && document.activeElement !== input) input.value = targets[key] || '';
    });
    const profilePanel = document.getElementById('coach-nutrition-profile-entry');
    if (profilePanel) profilePanel.innerHTML = nutritionProfileButtonMarkup('coach', profile);
    nutritionBindProfileButtons(profilePanel);
    const trendPanel = document.getElementById('coach-nutrition-profile-trend');
    if (trendPanel) trendPanel.innerHTML = nutritionWeightTrendMarkup(profile, weightHistory);
    nutritionRenderCoachWeek(entries, targets, plan.startDate ? plan : { ...plan, startDate: nutritionLocalDate() });
    nutritionRenderCoachReports();
  } catch (error) {
    console.error('Chargement du suivi nutritionnel coach impossible', error);
    const days = document.getElementById('coach-nutrition-week-days');
    if (days) days.innerHTML = '<p style="color:var(--orange)">Impossible de charger le journal. Vérifie la connexion et les règles Firestore.</p>';
  }
}

async function saveCoachNutritionTargets() {
  const clientId = currentClient?.id;
  if (!currentUser?.isCoach || !clientId) return;
  const keys = ['kcal', 'protein', 'carbs', 'fat'];
  const limits = { kcal: 20000, protein: 1000, carbs: 1000, fat: 1000 };
  const targets = {};
  for (const key of keys) {
    const raw = document.getElementById(`coach-nutrition-target-${key}`)?.value ?? '';
    const value = raw.trim() === '' ? 0 : Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > limits[key]) {
      toast('Vérifie les objectifs saisis.', 'w');
      return;
    }
    targets[key] = value;
  }
  const startDate = document.getElementById('coach-nutrition-plan-start')?.value;
  const weeks = Number(document.getElementById('coach-nutrition-plan-weeks')?.value);
  const weight = Number(document.getElementById('coach-nutrition-weight')?.value);
  if (!startDate || !Number.isInteger(weeks) || weeks < 1 || weeks > 52 || !(weight > 0 && weight <= 400)) {
    toast('Vérifie la date de début, la durée (1 à 52 semaines) et le poids.', 'w');
    return;
  }
  const customGoals = Array.from(document.querySelectorAll('#coach-nutrition-custom-goals .nutrition-custom-goal')).map(row => ({
    name: row.querySelector('.nutrition-custom-goal-name')?.value.trim() || '',
    value: Number(row.querySelector('.nutrition-custom-goal-value')?.value),
    unit: row.querySelector('.nutrition-custom-goal-unit')?.value.trim() || ''
  })).filter(goal => goal.name && Number.isFinite(goal.value) && goal.value >= 0);
  const entryModes = Array.from(document.querySelectorAll('[data-nutrition-entry-mode]:checked'))
    .map(input => input.dataset.nutritionEntryMode)
    .filter(mode => NUTRITION_ENTRY_MODES.some(([id]) => id === mode));
  const defaultEntryMode = document.getElementById('coach-nutrition-default-entry-mode')?.value || 'foods';
  if (!entryModes.length || !entryModes.includes(defaultEntryMode)) {
    toast('Choisis au moins un mode et un mode par défaut coché.', 'w');
    return;
  }
  const guidance = Object.fromEntries(Array.from(document.querySelectorAll('.coach-nutrition-guidance')).map(input => [
    input.dataset.guidance,
    input.value.trim()
  ]));
  const updatedAt = new Date().toISOString();
  const actorId = nutritionActorId();
  const existingPlan = _coachNutritionPlanClientId === clientId ? (_coachNutritionPlan || {}) : {};
  const activity = nutritionActivityValues(existingPlan);
  if (!nutritionActivityValid(activity)) {
    toast('Vérifie le niveau NEAT, le nombre de pas et les heures de sport.', 'w');
    return;
  }
  const plan = {
    ...existingPlan,
    goal: document.getElementById('coach-nutrition-goal')?.value || 'performance',
    weight,
    activity,
    startDate,
    weeks,
    guidance,
    customGoals,
    updatedAt,
    ...(actorId ? { updatedBy: actorId } : {})
  };
  try {
    await Promise.all([
      window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionTargets'),
        { ...targets, customGoals, entryModes, defaultEntryMode, updatedAt, ...(actorId ? { updatedBy: actorId } : {}) }),
      window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', 'nutritionPlan'), plan)
    ]);
    _nutritionTargets = { ...targets, customGoals, entryModes, defaultEntryMode };
    _coachNutritionPlan = plan;
    _coachNutritionPlanClientId = clientId;
    renderCoachNutrition();
    toast('Conseils et objectifs nutritionnels enregistrés.', 's');
  } catch (error) {
    console.error('Enregistrement du plan nutritionnel impossible', error);
    toast('Impossible d’enregistrer le plan. Vérifie les règles Firestore.', 'e');
  }
}
