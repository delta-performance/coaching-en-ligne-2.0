const CLIENT_MOBILE_TABS = ['home', 'programme', 'documents', 'tracking', 'nutrition', 'settings'];
let _clientSwipeWorkout = null;
let _clientSwipeTouchStart = null;

function setThemeMode(mode) {
  const next = ['light', 'dark', 'auto'].includes(mode) ? mode : 'auto';
  window._themePreference = next;
  try { localStorage.setItem('delta-theme-mode', next); } catch (_) {}
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = next === 'auto' ? prefersDark : next === 'dark';
  document.documentElement.classList.toggle('light-mode', !dark);
  document.documentElement.classList.toggle('dark-forced', dark);
  const select = document.getElementById('client-theme-mode');
  if (select) select.value = next;
  if (typeof _updateThemeBtn === 'function') _updateThemeBtn();
  return next;
}

function getThemeMode() {
  try {
    const value = localStorage.getItem('delta-theme-mode');
    return ['light', 'dark', 'auto'].includes(value) ? value : 'auto';
  } catch (_) { return 'auto'; }
}

function _clientMobileTabKey(tab) {
  return ({ today: 'home', planning: 'planning', programme: 'planning' })[tab] || tab;
}

function switchClientMobileTab(tab) {
  const normalized = tab === 'planning' ? 'programme' : tab === 'today' ? 'home' : tab;
  if (!CLIENT_MOBILE_TABS.includes(normalized)) return;
  ['home', 'settings'].forEach(key => document.getElementById(`client-tab-${key}`)?.classList.add('hidden'));
  if (normalized === 'home' || normalized === 'settings') {
    ['programme', 'documents', 'tracking', 'nutrition'].forEach(key => {
      document.getElementById(`client-tab-${key}`)?.classList.add('hidden');
      const button = document.getElementById(`ctab-${key}`);
      if (button) button.className = 'sub-tab-pill off';
    });
    document.getElementById(`client-tab-${normalized}`)?.classList.remove('hidden');
    if (normalized === 'home') renderClientMobileHome();
    if (normalized === 'settings') {
      const clientId = currentUser?.isCoach ? currentClient?.id : currentUser?.id;
      if (clientId) renderClientEquipmentPanel('client-equipment-panel', clientId, !currentUser?.isCoach);
      const select = document.getElementById('client-theme-mode');
      if (select) select.value = getThemeMode();
    }
  } else {
    document.getElementById('client-tab-home')?.classList.add('hidden');
    document.getElementById('client-tab-settings')?.classList.add('hidden');
    const baseSwitch = window._clientMobileBaseSwitch;
    if (typeof baseSwitch === 'function') baseSwitch(normalized);
  }
  document.querySelectorAll('#client-desktop-tabs button').forEach(button => {
    const active = button.id === `ctab-${normalized}`;
    button.className = `sub-tab-pill ${active ? 'on' : 'off'}`;
  });
  const activeTab = _clientMobileTabKey(tab);
  document.querySelectorAll('[data-client-bottom-tab]').forEach(button => {
    if (button.dataset.clientBottomTab === activeTab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function _mobileSessionCandidates() {
  let micros = typeof getVisibleMicros === 'function' ? getVisibleMicros() : [];
  if (!micros.length) {
    micros = (clientProgram || []).map(cycle => ({ ...cycle }));
  }
  micros = micros.slice().sort((a, b) =>
    Number(a.macroId || 0) - Number(b.macroId || 0)
    || Number(a.mesoId || 0) - Number(b.mesoId || 0)
    || Number(a.id || 0) - Number(b.id || 0)
  );
  const candidates = [];
  micros.forEach(cycle => {
    const unlockKey = typeof getClientUnlockKey === 'function' ? getClientUnlockKey(cycle) : cycle.id;
    if (clientArchived?.has(cycle.id) || !clientUnlocked?.has(unlockKey)) return;
    const sessions = typeof getAllClientSessions === 'function'
      ? getAllClientSessions(cycle)
      : getActiveSessions(cycle);
    const prefix = cycle.macroId && cycle.mesoId
      ? `${cycle.macroId}-${cycle.mesoId}-${cycle.id}`
      : `${cycle.id}`;
    sessions.forEach(sessionKey => {
      if (!clientSessionLog(cycle, prefix, sessionKey)) {
        candidates.push({ cycle, sessionKey, prefix });
      }
    });
  });
  return candidates;
}

function renderClientMobileHome() {
  const root = document.getElementById('client-next-session-card');
  if (!root || (currentUser?.isCoach && !window._clientAppPreviewMode)) return;
  const next = _mobileSessionCandidates()[0];
  const weekRoot = document.getElementById('client-mobile-week-summary');
  if (!next) {
    root.innerHTML = `<h2>Aucune séance à faire</h2><p>Il n’y a pas de séance déverrouillée en attente. Si cela semble incorrect, contacte ton coach.</p>
      <button class="btn btn-ghost" type="button" onclick="switchClientTab('planning')">Ouvrir le planning</button>`;
    if (weekRoot) weekRoot.innerHTML = '<strong>0</strong><p>séance en attente dans ton programme.</p>';
    return;
  }
  const { cycle, sessionKey } = next;
  const session = getSessParams(cycle, sessionKey);
  const exercises = getSessEx(cycle, sessionKey) || [];
  const isEnergetic = session.type === 'energetic';
  const label = isEnergetic ? 'Séance énergétique' : session.type === 'mental' ? 'Préparation mentale' : 'Musculation';
  const startExpression = `handleSess(${JSON.stringify(cycle.id)},${JSON.stringify(sessionKey)},${cycle.macroId == null ? 'null' : JSON.stringify(cycle.macroId)},${cycle.mesoId == null ? 'null' : JSON.stringify(cycle.mesoId)})`;
  root.innerHTML = `<span class="mobile-eyebrow">À FAIRE · PROCHAINE SÉANCE DÉVERROUILLÉE</span>
    <h2>${h(cycle.focus || `Cycle ${cycle.id}`)}</h2>
    <p>${h(label)} · Séance ${h(sessionKey)}</p>
    <div class="mobile-session-meta"><span>${exercises.length} exercice${exercises.length === 1 ? '' : 's'}</span>
      ${session.rest ? `<span>Repos ${h(session.rest)}</span>` : ''}
      ${session.tours ? `<span>${h(session.tours)} tour${session.tours === '1' ? '' : 's'}</span>` : ''}
    </div>
    <button class="btn btn-primary" type="button" onclick="${h(startExpression)}">Commencer la séance <span aria-hidden="true">→</span></button>
    <button class="mobile-link-button" type="button" onclick="switchClientTab('planning')">Voir tout le planning</button>`;
  if (weekRoot) {
    const count = _mobileSessionCandidates().length;
    weekRoot.innerHTML = `<strong>${count}</strong><p>${count === 1 ? 'séance déverrouillée reste à faire.' : 'séances déverrouillées restent à faire.'}</p>`;
  }
}

function _mobileJsValue(value) {
  return JSON.stringify(value == null ? null : value).replace(/</g, '\\u003c');
}

function renderClientSwipeWorkout(sessionParams, exercises) {
  const { cycle: cycleId, type, macroId, mesoId } = currentSess || {};
  if ((currentUser?.isCoach && !window._clientAppPreviewMode) || sessionParams?.type !== 'physical' || !exercises?.length) return false;
  const cycle = macroId && mesoId && typeof getMicroById === 'function'
    ? getMicroById(macroId, mesoId, cycleId)
    : clientProgram.find(item => String(item.id) === String(cycleId));
  const prefix = macroId && mesoId ? `${macroId}-${mesoId}-${cycleId}` : `${cycleId}`;
  if (clientSessionLog(cycle, prefix, type)) return false;
  const groups = groupExercises(exercises);
  if (!groups.length) return false;
  _clientSwipeWorkout = { groups, exercises, color: getSessColor(type), type, cycleId };
  document.getElementById('view-client')?.classList.add('client-workout-active');
  document.getElementById('client-detail-view')?.classList.add('swipe-active');
  renderClientSwipeSlide(0);
  return true;
}

function renderClientSwipeSlide(index) {
  const list = document.getElementById('exercise-list');
  if (!list || !_clientSwipeWorkout) return;
  const { groups, color, type } = _clientSwipeWorkout;
  const bounded = Math.max(0, Math.min(index, groups.length));
  _clientSwipeWorkout.index = bounded;
  const progress = `<div class="client-swipe-progress" aria-label="Progression de la séance">
    ${groups.map((_, i) => `<span class="${i < bounded ? 'is-done' : i === bounded ? 'is-current' : ''}"></span>`).join('')}
  </div>`;
  if (bounded === groups.length) {
    list.innerHTML = `${progress}<section class="client-swipe-stage client-swipe-finish">
      <span class="mobile-eyebrow">MOUVEMENTS TERMINÉS</span>
      <h3>Bien joué. Termine ton rapport.</h3>
      <p>Ajoute ton RPE et tes notes dans le formulaire juste en dessous, puis valide la séance.</p>
      <button type="button" class="btn btn-ghost btn-sm" onclick="renderClientSwipeSlide(${groups.length - 1})">Revoir le dernier exercice</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('rapport-form')?.scrollIntoView({behavior:'smooth',block:'center'})">Aller au rapport</button>
    </section>`;
    return;
  }
  const group = groups[bounded];
  const cards = group.type === 'superset'
    ? `<div class="superset-wrap"><div class="superset-label">⇄ SUPERSET · ${group.items.length} EXERCICES</div>
        <div class="client-swipe-exercises">${group.items.map(item => exCard(item.ex, item.idx, type, color, false)).join('')}</div></div>`
    : exCard(group.ex, group.idx, type, color, false);
  const restEx = group.type === 'superset' ? group.items[group.items.length - 1]?.ex?.restEx : group.ex?.restEx;
  list.innerHTML = `${progress}<section class="client-swipe-stage" data-swipe-stage>
    <div class="client-swipe-stage-head"><strong>${group.type === 'superset' ? 'Superset' : 'Exercice'} ${bounded + 1} / ${groups.length}</strong>
      <span class="badge">${h(String(_clientSwipeWorkout.cycleId))} · ${h(type)}</span></div>
    ${cards}
    ${restEx ? `<p class="client-swipe-rest">Repos avant la suite · ${h(restEx)}</p>` : ''}
    <div class="client-swipe-controls">
      <button type="button" class="btn btn-ghost btn-sm" ${bounded === 0 ? 'disabled' : ''} onclick="renderClientSwipeSlide(${bounded - 1})">← Précédent</button>
      <span class="client-swipe-hint">Glisse vers le bas pour continuer</span>
      <button type="button" class="btn btn-primary btn-sm" onclick="renderClientSwipeSlide(${bounded + 1})">${bounded + 1 === groups.length ? 'Terminer' : 'Suivant ↓'}</button>
    </div>
  </section>`;
  const stage = list.querySelector('[data-swipe-stage]');
  if (!stage) return;
  stage.addEventListener('touchstart', event => {
    const touch = event.changedTouches[0];
    _clientSwipeTouchStart = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  stage.addEventListener('touchend', event => {
    if (!_clientSwipeTouchStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - _clientSwipeTouchStart.x;
    const dy = touch.clientY - _clientSwipeTouchStart.y;
    _clientSwipeTouchStart = null;
    if (Math.abs(dy) < 65 || Math.abs(dx) > Math.abs(dy) * .8) return;
    renderClientSwipeSlide(bounded + (dy > 0 ? 1 : -1));
  }, { passive: true });
}

function _installClientMobileWrappers() {
  if (typeof window.switchClientTab === 'function' && !window._clientMobileBaseSwitch) {
    window._clientMobileBaseSwitch = window.switchClientTab;
    window.switchClientTab = switchClientMobileTab;
  }
  if (typeof window.openDetail === 'function' && !window._clientMobileOpenDetail) {
    window._clientMobileOpenDetail = window.openDetail;
    window.openDetail = function (...args) {
      const result = window._clientMobileOpenDetail.apply(this, args);
      if (currentUser && (!currentUser.isCoach || window._clientAppPreviewMode)) {
        const cycle = currentSess?.macroId && currentSess?.mesoId && typeof getMicroById === 'function'
          ? getMicroById(currentSess.macroId, currentSess.mesoId, currentSess.cycle)
          : clientProgram.find(item => String(item.id) === String(currentSess?.cycle));
        const params = cycle && getSessParams(cycle, currentSess.type);
        if (params) renderClientSwipeWorkout(params, getSessEx(cycle, currentSess.type));
      }
      return result;
    };
  }
  if (typeof window.closeDetail === 'function' && !window._clientMobileCloseDetail) {
    window._clientMobileCloseDetail = window.closeDetail;
    window.closeDetail = function (...args) {
      const result = window._clientMobileCloseDetail.apply(this, args);
      document.getElementById('view-client')?.classList.remove('client-workout-active');
      document.getElementById('client-detail-view')?.classList.remove('swipe-active');
      _clientSwipeWorkout = null;
      return result;
    };
  }
  if (typeof window.loadClientData === 'function' && !window._clientMobileLoadData) {
    window._clientMobileLoadData = window.loadClientData;
    window.loadClientData = async function (...args) {
      const result = await window._clientMobileLoadData.apply(this, args);
      if (currentUser && !currentUser.isCoach) {
        document.body.classList.add('client-mode');
        renderClientMobileHome();
        const themeSelect = document.getElementById('client-theme-mode');
        if (themeSelect) themeSelect.value = getThemeMode();
      }
      return result;
    };
  }
  if (typeof window.enterApp === 'function' && !window._clientMobileEnterApp) {
    window._clientMobileEnterApp = window.enterApp;
    window.enterApp = function (...args) {
      const result = window._clientMobileEnterApp.apply(this, args);
      if (currentUser && !currentUser.isCoach) {
        document.body.classList.add('client-mode');
        switchClientMobileTab('home');
      } else {
        document.body.classList.remove('client-mode');
      }
      return result;
    };
  }
}

function initClientMobileExperience() {
  setThemeMode(getThemeMode());
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemChange = () => {
    if (getThemeMode() === 'auto') setThemeMode('auto');
  };
  if (media.addEventListener) media.addEventListener('change', onSystemChange);
  else if (media.addListener) media.addListener(onSystemChange);
  _installClientMobileWrappers();
  window.switchClientTab = switchClientMobileTab;
}

initClientMobileExperience();

function renderNutritionMobileDashboard(entries = _clientNutritionEntries || [], targets = _nutritionTargets || {}) {
  const totalsRoot = document.getElementById('nutrition-day-totals');
  const mealsRoot = document.getElementById('nutrition-mobile-meals');
  const scoreRoot = document.getElementById('nutrition-mobile-score');
  if (!totalsRoot || !mealsRoot || !scoreRoot) return;
  const totals = nutritionTotals(entries);
  const kcalGoal = Number(targets.kcal) || 0;
  const kcalProgress = kcalGoal ? Math.min(100, Math.max(0, totals.kcal / kcalGoal * 100)) : 0;
  const macroSpecs = [
    ['carbs', 'Glucides', totals.carbs, 'g', '#eea16a'],
    ['protein', 'Protéines', totals.protein, 'g', '#ef6678'],
    ['fat', 'Graisses', totals.fat, 'g', '#6b9ce9']
  ];
  totalsRoot.innerHTML = `<div class="nutrition-overview">
    <div class="nutrition-kcal-side"><strong>${nutritionFormat(totals.kcal)}</strong><span>Consommées</span></div>
    <div class="nutrition-ring" style="--ring-progress:${kcalProgress}%;--nutrition-ring-color:#c9dda4" role="img" aria-label="${kcalGoal ? `${Math.round(kcalProgress)} % de l’objectif énergétique` : 'Objectif énergétique non défini'}">
      <div class="nutrition-ring-center"><strong>${kcalGoal ? nutritionFormat(Math.max(0, kcalGoal - totals.kcal)) : '—'}</strong><span>${kcalGoal ? 'kcal restantes' : 'objectif à définir'}</span></div>
    </div>
    <div class="nutrition-kcal-side"><strong>${kcalGoal ? nutritionFormat(kcalGoal) : '—'}</strong><span>Objectif</span></div>
  </div>
  <div class="nutrition-macro-grid">${macroSpecs.map(([key, label, actual, unit, color]) => {
    const target = Number(targets[key]) || 0;
    const width = target ? Math.min(100, Math.max(0, actual / target * 100)) : 0;
    return `<div class="nutrition-macro-item" style="--macro-color:${color}">
      <div class="nutrition-macro-label"><span aria-hidden="true">${key === 'carbs' ? '🌾' : key === 'protein' ? '●' : '◉'}</span>${label}</div>
      <div class="nutrition-macro-track"><span style="width:${width}%"></span></div>
      <small>${nutritionFormat(actual)} / ${target ? `${nutritionFormat(target)} ${unit}` : '—'}</small>
    </div>`;
  }).join('')}</div>`;
  mealsRoot.innerHTML = `<div class="nutrition-meals-card">
    <div class="nutrition-meals-heading"><strong>Repas</strong><button type="button" class="mobile-link-button" onclick="document.getElementById('nutrition-day-entries')?.scrollIntoView({behavior:'smooth',block:'start'})">Voir tout ›</button></div>
    <div class="nutrition-meals-grid">${NUTRITION_MEALS.map(([key, label], index) => {
      const mealEntries = entries.filter(entry => entry.meal === key);
      const kcal = nutritionTotals(mealEntries).kcal;
      return `<button type="button" class="nutrition-meal-button" style="--meal-color:${['#eea16a','#ef6678','#83a9de','#a68bd1'][index]}" onclick="nutritionSelectMobileMeal('${key}')">
        <span class="nutrition-meal-ring ${mealEntries.length ? 'has-food' : ''}"><span class="nutrition-meal-plus" aria-hidden="true">+</span></span>
        <strong>${label}</strong><small>${nutritionFormat(kcal)} kcal</small>
      </button>`;
    }).join('')}</div>
  </div>`;
  const mealsLogged = NUTRITION_MEALS.filter(([key]) => entries.some(entry => entry.meal === key)).length;
  scoreRoot.innerHTML = `<div class="nutrition-score-card">
    <div class="nutrition-meals-heading"><h3>Journal de la journée</h3><span>${mealsLogged}/4 repas notés</span></div>
    <p class="nutrition-journal-note">${mealsLogged ? 'Repères issus des aliments que tu as enregistrés.' : 'Enregistre un repas pour commencer ton journal.'} Ce résumé ne constitue pas une note médicale ni un jugement alimentaire.</p>
    <div class="nutrition-journal-track"><span style="width:${mealsLogged / 4 * 100}%"></span></div>
    ${kcalGoal ? `<p class="nutrition-journal-target">Énergie déclarée · ${nutritionFormat(totals.kcal)} / ${nutritionFormat(kcalGoal)} kcal</p>` : '<p class="nutrition-journal-target">Aucun objectif calorique défini par le coach.</p>'}
  </div>`;
}

function renderNutritionMobileWeekStrip() {
  const root = document.getElementById('nutrition-mobile-week-strip');
  const input = document.getElementById('nutrition-date');
  if (!root || !input?.value) return;
  const selected = new Date(`${input.value}T12:00:00`);
  const monday = new Date(selected);
  monday.setDate(selected.getDate() - ((selected.getDay() + 6) % 7));
  const labels = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  root.innerHTML = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    const value = nutritionLocalDate(day);
    return `<button type="button" class="nutrition-week-day ${value === input.value ? 'is-selected' : ''}" aria-label="${day.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}" aria-pressed="${value === input.value}" onclick="nutritionSetMobileDate('${value}')">
      <span>${labels[index]}</span><strong>${day.getDate()}</strong>
    </button>`;
  }).join('');
}

function nutritionSetMobileDate(value) {
  const input = document.getElementById('nutrition-date');
  if (!input) return;
  input.value = value;
  renderNutritionMobileWeekStrip();
  loadClientNutritionEntries();
}

function nutritionSelectMobileMeal(meal) {
  const select = document.getElementById('nutrition-meal');
  const details = document.getElementById('nutrition-capture-details');
  if (select) select.value = meal;
  if (details) details.open = true;
  document.getElementById('nutrition-food')?.focus({ preventScroll: true });
  details?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function switchNutritionMobileView(view) {
  const allowed = ['day', 'stats', 'progress', 'recipes'];
  if (!allowed.includes(view)) return;
  document.querySelectorAll('[data-nutrition-view]').forEach(panel => panel.classList.toggle('hidden', panel.dataset.nutritionView !== view));
  document.querySelectorAll('[data-nutrition-mobile-tab]').forEach(button => {
    button.setAttribute('aria-current', button.dataset.nutritionMobileTab === view ? 'page' : 'false');
  });
  if (view === 'stats') renderNutritionMobileStats();
}

let _nutritionMobileStatsCache = {};
async function renderNutritionMobileStats() {
  const root = document.getElementById('nutrition-mobile-stats');
  const date = document.getElementById('nutrition-date')?.value;
  const clientId = nutritionClientId();
  if (!root || !date || !clientId) return;
  const selected = new Date(`${date}T12:00:00`);
  const monday = new Date(selected);
  monday.setDate(selected.getDate() - ((selected.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const start = nutritionLocalDate(monday);
  const end = nutritionLocalDate(sunday);
  const cacheKey = `${clientId}:${start}`;
  root.innerHTML = '<p class="nutrition-journal-note">Chargement des statistiques…</p>';
  try {
    if (!_nutritionMobileStatsCache[cacheKey]) {
      _nutritionMobileStatsCache[cacheKey] = await nutritionFetchEntries(clientId, start, end);
    }
    const entries = _nutritionMobileStatsCache[cacheKey];
    const totalsByDay = new Map();
    for (let i = 0; i < 7; i++) {
      const day = new Date(monday);
      day.setDate(monday.getDate() + i);
      totalsByDay.set(nutritionLocalDate(day), 0);
    }
    entries.forEach(entry => totalsByDay.set(entry.date, (totalsByDay.get(entry.date) || 0) + (Number(entry.calories) || 0)));
    const values = [...totalsByDay.values()];
    const maxValue = Math.max(1, ...values);
    const loggedDays = values.filter(value => value > 0).length;
    const average = loggedDays ? values.reduce((sum, value) => sum + value, 0) / loggedDays : 0;
    root.innerHTML = `<div class="nutrition-stats-card">
      <span class="mobile-eyebrow">SEMAINE DU ${monday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
      <h3>${loggedDays ? nutritionFormat(average) : '—'} <small>kcal/jour déclaré</small></h3>
      <p class="nutrition-journal-note">${loggedDays} jour${loggedDays === 1 ? '' : 's'} avec au moins un repas enregistré. Les jours sans saisie ne sont pas interprétés comme zéro consommation.</p>
      <div class="nutrition-week-chart" role="img" aria-label="Calories enregistrées par jour">${[...totalsByDay.entries()].map(([day, value]) => {
        const height = value ? Math.max(5, value / maxValue * 100) : 3;
        return `<div class="nutrition-week-bar"><span>${value ? nutritionFormat(value) : ''}</span><i style="height:${height}%"></i><small>${new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 2)}</small></div>`;
      }).join('')}</div>
    </div>`;
  } catch (error) {
    console.error('Chargement des statistiques nutritionnelles impossible', error);
    root.innerHTML = '<p class="nutrition-journal-note">Statistiques indisponibles pour le moment.</p>';
  }
}

function decorateClientNutrition() {
  const root = document.getElementById('client-nutrition-section');
  const outer = root?.firstElementChild;
  if (!root || !outer || root.dataset.mobileDecorated === 'true') return;
  const children = [...outer.children];
  const summary = children[0];
  const formCard = children[1];
  const photoCard = children[2];
  const entriesCard = children[3];
  const totals = summary?.querySelector('#nutrition-day-totals');
  const progress = summary?.querySelector('#nutrition-day-progress');
  const plan = summary?.querySelector('#nutrition-client-plan');
  if (!summary || !formCard || !photoCard || !entriesCard || !totals || !progress || !plan) return;
  root.dataset.mobileDecorated = 'true';
  outer.classList.add('nutrition-mobile-shell');

  const header = summary.firstElementChild;
  const title = header?.querySelector('h3');
  if (title) title.textContent = 'Nutrition du jour';
  const explanatory = header?.querySelector('p');
  if (explanatory) explanatory.textContent = 'Des repères simples, basés sur ce que tu as enregistré.';
  const weekStrip = document.createElement('div');
  weekStrip.id = 'nutrition-mobile-week-strip';
  weekStrip.className = 'nutrition-week-strip';
  header?.insertAdjacentElement('afterend', weekStrip);
  renderNutritionMobileWeekStrip();

  const meals = document.createElement('div');
  meals.id = 'nutrition-mobile-meals';
  const score = document.createElement('div');
  score.id = 'nutrition-mobile-score';
  const nav = document.createElement('div');
  nav.className = 'nutrition-mobile-subnav';
  nav.setAttribute('role', 'tablist');
  nav.innerHTML = [
    ['day', 'Nutrition'], ['stats', 'Statistiques'], ['progress', 'Progrès'], ['recipes', 'Recettes']
  ].map(([key, label], index) => `<button type="button" role="tab" data-nutrition-mobile-tab="${key}" aria-current="${index === 0 ? 'page' : 'false'}" onclick="switchNutritionMobileView('${key}')">${label}</button>`).join('');

  const dayView = document.createElement('section');
  dayView.dataset.nutritionView = 'day';
  const statsView = document.createElement('section');
  statsView.dataset.nutritionView = 'stats';
  statsView.className = 'hidden';
  const progressView = document.createElement('section');
  progressView.dataset.nutritionView = 'progress';
  progressView.className = 'hidden';
  const recipesView = document.createElement('section');
  recipesView.dataset.nutritionView = 'recipes';
  recipesView.className = 'hidden';
  const statsRoot = document.createElement('div');
  statsRoot.id = 'nutrition-mobile-stats';
  statsView.appendChild(statsRoot);
  progressView.innerHTML = '<div class="nutrition-view-heading"><span class="mobile-eyebrow">REPÈRES DU COACH</span><h3>Progrès et objectifs</h3><p>Les objectifs affichés sont ceux configurés pour ton suivi.</p></div>';
  recipesView.innerHTML = '<div class="nutrition-view-heading"><span class="mobile-eyebrow">PROGRAMME ALIMENTAIRE</span><h3>Repas conseillés</h3></div>';
  progressView.appendChild(progress);
  recipesView.appendChild(plan);

  const captureDetails = document.createElement('details');
  captureDetails.id = 'nutrition-capture-details';
  captureDetails.className = 'nutrition-mobile-details';
  captureDetails.innerHTML = '<summary>+ Ajouter un aliment</summary>';
  captureDetails.appendChild(formCard);
  const photoDetails = document.createElement('details');
  photoDetails.className = 'nutrition-mobile-details';
  photoDetails.innerHTML = '<summary>Scanner un code ou une photo</summary>';
  photoDetails.appendChild(photoCard);
  entriesCard.classList.add('nutrition-logged-meals');
  dayView.append(summary, meals, score, entriesCard, captureDetails, photoDetails);
  outer.replaceChildren(nav, dayView, statsView, progressView, recipesView);
  renderNutritionMobileDashboard();
}

const _clientMobileOriginalRenderNutrition = window.renderClientNutrition;
if (typeof _clientMobileOriginalRenderNutrition === 'function') {
  window.renderClientNutrition = function (...args) {
    const root = document.getElementById('client-nutrition-section');
    if (root) delete root.dataset.mobileDecorated;
    const result = _clientMobileOriginalRenderNutrition.apply(this, args);
    decorateClientNutrition();
    return result;
  };
}

const _clientMobileOriginalLoadNutrition = window.loadClientNutritionEntries;
if (typeof _clientMobileOriginalLoadNutrition === 'function') {
  window.loadClientNutritionEntries = async function (...args) {
    const result = await _clientMobileOriginalLoadNutrition.apply(this, args);
    renderNutritionMobileWeekStrip();
    renderNutritionMobileDashboard();
    if (!document.getElementById('nutrition-view-stats')?.classList.contains('hidden')) renderNutritionMobileStats();
    return result;
  };
}
