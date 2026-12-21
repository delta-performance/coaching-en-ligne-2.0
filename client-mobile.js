const CLIENT_MOBILE_TABS = ['home', 'programme', 'documents', 'tracking', 'nutrition', 'messages', 'settings'];
let _clientSwipeWorkout = null;
let _clientSwipeTouchStart = null;
let _clientSwipeAnimating = false;
let _clientGestureTutorialProgress = null;
let _clientTutorialGestureStart = null;
let _clientCircuitGestureStart = null;
let _clientWorkoutRpeTouched = false;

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

function _clientWorkoutTutorialKey() {
  const id = currentUser?.isCoach && window._clientAppPreviewMode
    ? currentClient?.id
    : currentUser?.id || currentUser?.uid;
  return `delta-workout-tutorial:${id || 'client'}`;
}

function getClientWorkoutTutorialPreference() {
  try { return localStorage.getItem(_clientWorkoutTutorialKey()) !== 'off'; } catch (_) { return true; }
}

function setClientWorkoutTutorialPreference(enabled) {
  const value = Boolean(enabled);
  try { localStorage.setItem(_clientWorkoutTutorialKey(), value ? 'on' : 'off'); } catch (_) {}
  const toggle = document.getElementById('client-workout-tutorial-toggle');
  if (toggle) toggle.checked = value;
}

function clientWorkoutTutorialGesture(axis, direction) {
  const progress = _clientGestureTutorialProgress;
  if (!progress || progress.phase !== 'gesture' || progress.complete) return;
  if (progress.step === 'vertical' && axis === 'vertical' && direction === 'up') {
    progress.step = progress.hasSuperset ? 'horizontal' : 'complete';
    progress.demoCarouselIndex = 0;
    if (!progress.hasSuperset) {
      progress.complete = true;
      progress.phase = 'confirm';
    }
  } else if (progress.step === 'horizontal' && axis === 'horizontal' && direction === 'left') {
    progress.demoCarouselIndex = 1;
    progress.step = 'complete';
    progress.complete = true;
    progress.phase = 'confirm';
  } else {
    const status = document.getElementById('client-tutorial-status');
    if (status) status.textContent = progress.step === 'vertical'
      ? 'Pour passer à la page suivante, glisse vers le haut.'
      : 'Tu es sur l’exercice A : glisse vers la gauche pour afficher l’exercice B.';
    return;
  }
  renderClientWorkoutIntro('next', true);
}

function clientWorkoutTutorialSkip() {
  if (!_clientGestureTutorialProgress) return;
  _clientGestureTutorialProgress.complete = true;
  _clientGestureTutorialProgress.step = 'complete';
  _clientGestureTutorialProgress.phase = 'confirm';
  renderClientWorkoutIntro('next', true);
}

function clientWorkoutTutorialReplay() {
  if (!_clientGestureTutorialProgress) return;
  Object.assign(_clientGestureTutorialProgress, {
    step: 'vertical',
    phase: 'gesture',
    demoCarouselIndex: 0,
    complete: false
  });
  renderClientWorkoutIntro('next', true);
}

function clientWorkoutTutorialConfirm() {
  const progress = _clientGestureTutorialProgress;
  if (!progress?.complete || progress.phase !== 'confirm') return;
  const showAgain = document.getElementById('client-tutorial-show-every-session')?.checked !== false;
  setClientWorkoutTutorialPreference(showAgain);
  progress.phase = 'done';
  renderClientSwipeSlide(-1, 'next', true);
}

function _attachClientWorkoutTutorialPad(pad) {
  if (!pad || pad.dataset.gestureBound) return;
  pad.dataset.gestureBound = 'true';
  const completeGesture = (dx, dy) => {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 35) return;
    if (Math.abs(dy) > Math.abs(dx) * 1.2) clientWorkoutTutorialGesture('vertical', dy > 0 ? 'down' : 'up');
    else if (Math.abs(dx) > Math.abs(dy) * 1.2) clientWorkoutTutorialGesture('horizontal', dx > 0 ? 'right' : 'left');
  };
  pad.addEventListener('touchstart', event => {
    event.stopPropagation();
    const touch = event.changedTouches[0];
    _clientTutorialGestureStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }, { passive: true });
  pad.addEventListener('touchend', event => {
    event.stopPropagation();
    const touch = event.changedTouches[0];
    if (_clientTutorialGestureStart && touch) completeGesture(touch.clientX - _clientTutorialGestureStart.x, touch.clientY - _clientTutorialGestureStart.y);
    _clientTutorialGestureStart = null;
  }, { passive: true });
  pad.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse') return;
    _clientTutorialGestureStart = { x: event.clientX, y: event.clientY };
    event.stopPropagation();
  });
  pad.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse' || !_clientTutorialGestureStart) return;
    completeGesture(event.clientX - _clientTutorialGestureStart.x, event.clientY - _clientTutorialGestureStart.y);
    _clientTutorialGestureStart = null;
    event.stopPropagation();
  });
  pad.addEventListener('wheel', event => {
    event.preventDefault();
    event.stopPropagation();
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) clientWorkoutTutorialGesture('vertical', event.deltaY > 0 ? 'down' : 'up');
    else clientWorkoutTutorialGesture('horizontal', event.deltaX > 0 ? 'right' : 'left');
  }, { passive: false });
}

function _clientMobileTabKey(tab) {
  return ({ today: 'home', planning: 'programme' })[tab] || tab;
}

function _placeClientProgrammeInHome(isPhone = window.matchMedia?.('(max-width: 760px)').matches) {
  if (currentUser?.isCoach && !window._clientAppPreviewMode) return;
  const preview = document.querySelector('#client-app-preview-mount');
  const programme = preview?.querySelector('#client-tab-programme') || document.getElementById('client-tab-programme');
  const home = preview?.querySelector('#client-tab-home') || document.getElementById('client-tab-home');
  if (!programme || !home) return;
  if (isPhone) {
    if (!home.contains(programme)) {
      if (!programme._clientHomeAnchor && programme.parentNode) {
        programme._clientHomeAnchor = document.createComment('client programme position');
        programme.parentNode.insertBefore(programme._clientHomeAnchor, programme);
      }
      const secondary = home.querySelector('.mobile-home-secondary');
      home.insertBefore(programme, secondary || null);
    }
    programme.classList.remove('hidden');
  } else if (!isPhone && programme._clientHomeAnchor?.parentNode) {
    programme._clientHomeAnchor.parentNode.insertBefore(programme, programme._clientHomeAnchor.nextSibling);
    programme._clientHomeAnchor.remove();
    delete programme._clientHomeAnchor;
  }
}

function switchClientMobileTab(tab) {
  const isPhone = window.matchMedia?.('(max-width: 760px)').matches;
  const normalized = isPhone && ['planning', 'programme'].includes(tab)
    ? 'home'
    : tab === 'planning' ? 'programme' : tab === 'today' ? 'home' : tab;
  if (!CLIENT_MOBILE_TABS.includes(normalized)) return;
  if (document.getElementById('view-client')?.classList.contains('client-workout-active') && normalized !== 'home') {
    if (typeof toast === 'function') toast('Ta séance est en cours. Termine-la ou quitte-la avant de changer d’onglet.', 'w');
    return;
  }
  if (normalized !== 'messages') {
    document.getElementById('client-tab-messages')?.classList.add('hidden');
    document.querySelector('#client-app-preview-mount #client-tab-messages')?.classList.add('hidden');
    document.getElementById('client-chat-view')?.classList.add('hidden');
    document.querySelector('#client-app-preview-mount #client-chat-view')?.classList.add('hidden');
  }
  _placeClientProgrammeInHome(isPhone);
  ['home', 'settings'].forEach(key => document.getElementById(`client-tab-${key}`)?.classList.add('hidden'));
  if (normalized === 'messages') {
    ['home', 'settings', 'programme', 'documents', 'tracking', 'nutrition'].forEach(key => {
      document.getElementById(`client-tab-${key}`)?.classList.add('hidden');
    });
    document.getElementById('client-tab-messages')?.classList.remove('hidden');
    document.getElementById('client-chat-view')?.classList.remove('hidden');
    document.querySelector('#client-app-preview-mount #client-chat-view')?.classList.remove('hidden');
    if (typeof renderClientChat === 'function') renderClientChat();
    if (typeof markClientMessagesAsRead === 'function') markClientMessagesAsRead();
  } else if (normalized === 'home' || normalized === 'settings') {
    const panelsToHide = ['documents', 'tracking', 'nutrition', 'messages'];
    if (!isPhone || normalized === 'settings') panelsToHide.unshift('programme');
    panelsToHide.forEach(key => {
      document.getElementById(`client-tab-${key}`)?.classList.add('hidden');
      const button = document.getElementById(`ctab-${key}`);
      if (button) button.className = 'sub-tab-pill off';
    });
    document.getElementById(`client-tab-${normalized}`)?.classList.remove('hidden');
    if (normalized === 'home') {
      _placeClientProgrammeInHome(isPhone);
      renderClientMobileHome();
      if (isPhone && ['planning', 'programme'].includes(tab)) {
        window.setTimeout(() => (document.getElementById('client-tab-programme') || document.querySelector('#client-app-preview-mount #client-tab-programme'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      }
    }
    if (normalized === 'settings') {
      const clientId = currentUser?.isCoach ? currentClient?.id : currentUser?.id;
      if (clientId) renderClientEquipmentPanel('client-equipment-panel', clientId, !currentUser?.isCoach);
      const select = document.getElementById('client-theme-mode');
      if (select) select.value = getThemeMode();
      const tutorialToggle = document.getElementById('client-workout-tutorial-toggle');
      if (tutorialToggle) tutorialToggle.checked = getClientWorkoutTutorialPreference();
      const wellnessToggle = document.getElementById('client-wellness-before-session-toggle');
      if (wellnessToggle && typeof getClientWellnessPromptPreference === 'function') {
        wellnessToggle.checked = getClientWellnessPromptPreference();
        wellnessToggle.disabled = Boolean(currentUser?.isCodeLogin);
      }
      const wellnessNote = document.getElementById('client-wellness-setting-note');
      if (wellnessNote && currentUser?.isCodeLogin) {
        wellnessNote.textContent = 'La connexion par code ne permet pas de partager ces données. Connecte-toi avec le compte e-mail associé.';
      }
    }
  } else {
    document.getElementById('client-tab-home')?.classList.add('hidden');
    document.getElementById('client-tab-settings')?.classList.add('hidden');
    const baseSwitch = window._clientMobileBaseSwitch;
    if (typeof baseSwitch === 'function') baseSwitch(normalized);
    if (normalized === 'tracking' && typeof renderClientPhysicalTests === 'function') renderClientPhysicalTests();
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

function _mobileProgramSessions() {
  let micros = typeof getVisibleMicros === 'function' ? getVisibleMicros() : [];
  if (!micros.length) micros = (clientProgram || []).map(cycle => ({ ...cycle }));
  micros = micros.slice().sort((a, b) =>
    Number(a.macroId || 0) - Number(b.macroId || 0)
    || Number(a.mesoId || 0) - Number(b.mesoId || 0)
    || Number(a.id || 0) - Number(b.id || 0)
  );
  return micros.flatMap(cycle => {
    if (clientArchived?.has(cycle.id)) return [];
    const sessions = typeof getAllClientSessions === 'function'
      ? getAllClientSessions(cycle)
      : typeof getActiveSessions === 'function' ? getActiveSessions(cycle) : Object.keys(cycle.sessions || {});
    const prefix = cycle.macroId != null && cycle.mesoId != null
      ? `${cycle.macroId}-${cycle.mesoId}-${cycle.id}` : `${cycle.id}`;
    const unlockKey = typeof getClientUnlockKey === 'function' ? getClientUnlockKey(cycle) : cycle.id;
    const unlocked = !clientUnlocked || clientUnlocked.has(unlockKey) || clientUnlocked.has(cycle.id);
    return sessions.map(sessionKey => ({
      cycle, sessionKey, prefix, unlocked,
      completed: Boolean(typeof clientSessionLog === 'function' && clientSessionLog(cycle, prefix, sessionKey))
    }));
  });
}

function renderClientMobileHome() {
  _placeClientProgrammeInHome();
  const root = document.getElementById('client-next-session-card');
  if (!root || (currentUser?.isCoach && !window._clientAppPreviewMode)) return;
  const candidates = _mobileSessionCandidates();
  const planned = _mobileProgramSessions();
  const next = candidates[0] || planned.find(item => !item.completed);
  const weekRoot = document.getElementById('client-mobile-week-summary');
  const planRoot = document.getElementById('client-mobile-plan-list');
  if (planRoot) {
    const upcoming = planned.filter(item => !(next && item.cycle.id === next.cycle.id && item.sessionKey === next.sessionKey)).slice(0, 12);
    planRoot.innerHTML = upcoming.length ? upcoming.map(({ cycle, sessionKey, unlocked, completed }) => {
      const session = getSessParams(cycle, sessionKey) || {};
      const exercises = getSessEx(cycle, sessionKey) || [];
      const expression = `handleSess(${JSON.stringify(cycle.id)},${JSON.stringify(sessionKey)},${cycle.macroId == null ? 'null' : JSON.stringify(cycle.macroId)},${cycle.mesoId == null ? 'null' : JSON.stringify(cycle.mesoId)})`;
      const status = completed ? 'FAITE' : unlocked ? 'À FAIRE' : 'VERROUILLÉE';
      return `<button type="button" class="client-home-plan-row ${completed ? 'is-complete' : ''}" ${unlocked && !completed ? `onclick="${h(expression)}"` : 'disabled'}><span><strong>${h(cycle.focus || `Cycle ${cycle.id}`)}</strong><small>Séance ${h(sessionKey)} · ${exercises.length} exercices</small></span><b>${status}</b><i aria-hidden="true">${completed ? '✓' : unlocked ? '→' : '•'}</i></button>`;
    }).join('') : '<p class="client-home-plan-empty">Aucune autre séance à afficher pour ce programme.</p>';
  }
  if (!next) {
    root.innerHTML = `<h2>Aucune séance à faire</h2><p>${planned.length ? 'Toutes les séances du programme affiché sont réalisées.' : 'Aucune séance n’est encore chargée pour ce compte.'}</p>
      <button class="btn btn-ghost" type="button" onclick="document.getElementById('client-mobile-plan-panel')?.scrollIntoView({behavior:'smooth'})">Voir le planning</button>`;
    if (weekRoot) weekRoot.innerHTML = `<strong>${candidates.length}</strong><p>séance${candidates.length === 1 ? '' : 's'} déverrouillée${candidates.length === 1 ? '' : 's'} reste${candidates.length === 1 ? '' : 'nt'} à faire.</p>`;
    return;
  }
  const { cycle, sessionKey } = next;
  const session = getSessParams(cycle, sessionKey);
  const exercises = getSessEx(cycle, sessionKey) || [];
  const isEnergetic = session.type === 'energetic';
  const label = isEnergetic ? 'Séance énergétique' : session.type === 'mental' ? 'Préparation mentale' : 'Musculation';
  const startExpression = `handleSess(${JSON.stringify(cycle.id)},${JSON.stringify(sessionKey)},${cycle.macroId == null ? 'null' : JSON.stringify(cycle.macroId)},${cycle.mesoId == null ? 'null' : JSON.stringify(cycle.mesoId)})`;
  const nextUnlocked = candidates.some(item => item.cycle.id === cycle.id && item.sessionKey === sessionKey);
  root.innerHTML = `<span class="mobile-eyebrow">${nextUnlocked ? 'À FAIRE · PROCHAINE SÉANCE' : 'PROCHAINE SÉANCE · À DÉBLOQUER'}</span>
    <h2>${h(cycle.focus || `Cycle ${cycle.id}`)}</h2>
    <p>${h(label)} · Séance ${h(sessionKey)}</p>
    <div class="mobile-session-meta"><span>${exercises.length} exercice${exercises.length === 1 ? '' : 's'}</span>
      ${session.rest ? `<span>Repos ${h(session.rest)}</span>` : ''}
      ${session.tours ? `<span>${h(session.tours)} tour${session.tours === '1' ? '' : 's'}</span>` : ''}
    </div>
    ${nextUnlocked ? `<button class="btn btn-primary" type="button" onclick="${h(startExpression)}">Commencer la séance <span aria-hidden="true">→</span></button>` : '<button class="btn btn-ghost" type="button" disabled>Séance verrouillée</button>'}
    <button class="mobile-link-button" type="button" onclick="document.getElementById('client-mobile-plan-panel')?.scrollIntoView({behavior:'smooth'})">Voir les autres séances</button>`;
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
  window._clientSetModes = {};
  window._clientSetCounts = {};
  _clientStopCircuitTimer();
  if (window._clientRestTimer?.interval) clearInterval(window._clientRestTimer.interval);
  window._clientRestTimer = null;
  _clientGestureTutorialProgress = null;
  _clientWorkoutRpeTouched = false;
  _installClientWorkoutKeyboard();
  const originTab = document.querySelector('[data-client-bottom-tab][aria-current="page"]')?.dataset.clientBottomTab || 'home';
  _clientSwipeWorkout = {
    groups,
    exercises,
    color: getSessColor(type),
    type,
    cycleId,
    session: sessionParams,
    focus: cycle?.focus || '',
    originTab,
    carouselIndex: 0,
    isCircuit: sessionParams.mode !== 'classic',
    isDesktop: !window._clientAppPreviewMode && window.matchMedia?.('(min-width: 900px)').matches
  };
  document.getElementById('view-client')?.classList.add('client-workout-active');
  document.getElementById('client-detail-view')?.classList.add('swipe-active');
  document.querySelectorAll('[data-client-bottom-tab]').forEach(button => {
    if (button.dataset.clientBottomTab === 'home') button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  renderClientSwipeSlide(-1, 'next');
  return true;
}

function _installClientWorkoutKeyboard() {
  if (window._clientWorkoutKeyboardBound) return;
  window._clientWorkoutKeyboardBound = true;
  document.addEventListener('keydown', event => {
    if (!_clientSwipeWorkout || event.target?.closest?.('input,textarea,select,button,a')) return;
    const index = Number.isInteger(_clientSwipeWorkout.index) ? _clientSwipeWorkout.index : -1;
    if (index === -1 && _clientGestureTutorialProgress?.phase === 'gesture') {
      if (event.key === 'ArrowUp' && _clientGestureTutorialProgress.step === 'vertical') {
        event.preventDefault();
        clientWorkoutTutorialGesture('vertical', 'up');
      } else if (event.key === 'ArrowLeft' && _clientGestureTutorialProgress.step === 'horizontal') {
        event.preventDefault();
        clientWorkoutTutorialGesture('horizontal', 'left');
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      transitionClientSwipeSlide(index + 1, 'next');
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      transitionClientSwipeSlide(index - 1, 'previous');
    } else if (event.key === 'ArrowLeft' && _clientSwipeWorkout.groups[index]?.type === 'superset') {
      event.preventDefault();
      clientMobileStepCarousel(1);
    } else if (event.key === 'ArrowRight' && _clientSwipeWorkout.groups[index]?.type === 'superset') {
      event.preventDefault();
      clientMobileStepCarousel(-1);
    }
  });
}

function _clientExerciseMedia(exercise) {
  const dbExercise = (Array.isArray(exerciseDb) ? exerciseDb : []).find(item => item.name === exercise?.name);
  return {
    photo: exercise?.photo || dbExercise?.photo || '',
    video: exercise?.video || dbExercise?.video || ''
  };
}

function _clientExercisePhotoMarkup(exercise, index, compact = false) {
  const { photo } = _clientExerciseMedia(exercise);
  if (!photo) {
    return `<div class="client-exercise-photo-placeholder ${compact ? 'is-compact' : ''}">
      <span aria-hidden="true">◉</span><small>${compact ? 'Photo' : 'Photo de démonstration non fournie'}</small>
    </div>`;
  }
  return `<button type="button" class="client-exercise-photo ${compact ? 'is-compact' : ''}" onclick="openClientExercisePhoto(${index})" aria-label="Agrandir la photo de ${h(String(exercise?.name || 'l’exercice'))}">
    <img src="${h(String(photo))}" alt="Démonstration : ${h(String(exercise?.name || 'exercice'))}" loading="lazy" onerror="this.closest('button').replaceWith(Object.assign(document.createElement('div'),{className:'client-exercise-photo-placeholder',textContent:'Photo indisponible'}))">
    <span>Voir la photo</span>
  </button>`;
}

function _clientWorkoutPreviewRow(exercise, index) {
  const { video } = _clientExerciseMedia(exercise);
  const reps = exercise?.reps ? `${h(String(exercise.reps))} reps` : 'Répétitions libres';
  const sets = exercise?.sets ? `${h(String(exercise.sets))} séries` : '';
  return `<article class="client-workout-preview-row">
    ${_clientExercisePhotoMarkup(exercise, index, true)}
    <div><strong>${h(String(exercise?.name || 'Exercice'))}</strong>
      <span>${[sets, reps].filter(Boolean).join(' · ')}</span>
      ${video ? `<a href="${h(String(video))}" target="_blank" rel="noopener">Voir la démo vidéo ↗</a>` : ''}
    </div>
  </article>`;
}

function _renderClientWorkoutTutorial(direction = 'next', animate = true) {
  const list = document.getElementById('exercise-list');
  const progress = _clientGestureTutorialProgress;
  if (!list || !progress) return;
  const onSupersetStep = progress.step === 'horizontal';
  const activeIndex = Math.min(1, Number(progress.demoCarouselIndex) || 0);
  const demoName = onSupersetStep && activeIndex === 1 ? 'Fente arrière' : 'Squat goblet';
  const photo = _clientExerciseMedia({ name: demoName }).photo;
  const totalSteps = progress.hasSuperset ? 2 : 1;
  const stageNumber = `${onSupersetStep ? '02' : '01'} / ${String(totalSteps).padStart(2, '0')}`;
  const instruction = onSupersetStep
    ? 'Glisse vers la gauche pour passer de A à B.'
    : 'Glisse vers le haut pour découvrir la page suivante.';
  const mockRail = onSupersetStep ? `<div class="client-tutorial-demo-rail" aria-label="Superset fictif">
    <span class="${activeIndex === 0 ? 'is-active' : ''}"><b>A</b><strong>Squat goblet</strong><small>3 × 8 · 24 kg</small></span>
    <span class="${activeIndex === 1 ? 'is-active' : ''}"><b>B</b><strong>Fente arrière</strong><small>3 × 10 · 12 kg</small></span>
  </div>` : '';
  const currentSet = activeIndex === 1 ? '12 kg' : '24 kg';
  const currentReps = activeIndex === 1 ? '10' : '8';
  const mockScreen = `<div id="client-tutorial-pad" class="client-tutorial-live-screen ${onSupersetStep ? 'is-horizontal' : ''}" role="group" tabindex="0" aria-label="Séance de démonstration fictive. Effectue le geste indiqué.">
    <div class="client-tutorial-screen-top"><span>DELTA · SÉANCE DÉMO</span><b>${stageNumber}</b></div>
    ${mockRail}
    <article class="client-tutorial-demo-card">
      <div class="client-tutorial-demo-media">
        ${photo ? `<img src="${h(String(photo))}" alt="" aria-hidden="true">` : '<span class="client-tutorial-demo-figure" aria-hidden="true">✦</span>'}
        <div><small>EXERCICE ${onSupersetStep ? (activeIndex === 0 ? 'A' : 'B') : '01'} · DÉMO</small><strong>${demoName}</strong></div>
      </div>
      <div class="client-tutorial-demo-body">
        <div class="client-tutorial-demo-prescription"><span>3 séries</span><span>${activeIndex === 1 ? '10 répétitions' : '8 répétitions'}</span><span>Repos 1 min</span></div>
        <div class="client-tutorial-demo-entry">
          <strong>${onSupersetStep ? `SAISIE · EXERCICE ${activeIndex === 0 ? 'A' : 'B'}` : 'SAISIE DES SÉRIES'}</strong>
          <div><span>CHARGE <b>${currentSet}</b></span><span>RÉPÉTITIONS <b>${currentReps}</b></span></div>
        </div>
        <small class="client-tutorial-demo-note">Exemple fictif · rien n’est enregistré</small>
      </div>
      <div class="client-tutorial-glass" aria-hidden="true">
        <span class="client-tutorial-motion">${onSupersetStep ? '←' : '↑'}</span>
        <strong>${onSupersetStep ? 'GLISSE LATÉRALEMENT' : 'GLISSE VERS LE HAUT'}</strong>
        <small>${instruction}</small>
      </div>
    </article>
  </div>`;
  list.innerHTML = `<section class="client-tutorial-full-page client-swipe-stage ${animate ? 'client-page-enter' : ''}" data-swipe-stage data-swipe-index="-1" data-swipe-direction="${direction}">
    <header class="client-tutorial-page-heading">
      <div><span class="mobile-eyebrow">TUTORIEL INTERACTIF · ÉTAPE ${onSupersetStep ? '2' : '1'}/${totalSteps}</span>
        <button type="button" class="client-tutorial-skip" onclick="clientWorkoutTutorialSkip()">Passer</button></div>
      <h2>Teste les gestes sur une séance fictive</h2>
      <p>${onSupersetStep
        ? 'Les deux exercices restent visibles. Le geste latéral change uniquement le panneau de saisie.'
        : 'La page défile comme pendant une vraie séance, mais aucune performance ne sera enregistrée.'}</p>
    </header>
    ${mockScreen}
    <p id="client-tutorial-status" class="client-tutorial-live-status" role="status" aria-live="polite">${instruction}</p>
    <div class="client-tutorial-page-progress" aria-hidden="true"><i class="${onSupersetStep ? 'is-done' : 'is-active'}"></i>${progress.hasSuperset ? `<i class="${onSupersetStep ? 'is-active' : ''}"></i>` : ''}</div>
  </section>`;
  _attachClientWorkoutTutorialPad(list.querySelector('#client-tutorial-pad'));
}

function _renderClientWorkoutTutorialConfirmation(direction = 'next', animate = true) {
  const list = document.getElementById('exercise-list');
  if (!list) return;
  list.innerHTML = `<section class="client-tutorial-full-page client-tutorial-confirmation client-swipe-stage ${animate ? 'client-page-enter' : ''}" data-swipe-stage data-swipe-index="-1" data-swipe-direction="${direction}">
    <header class="client-tutorial-page-heading">
      <span class="mobile-eyebrow">TUTORIEL TERMINÉ</span>
      <h2>Tu as compris les gestes ?</h2>
      <p>La démonstration était fictive. Tes séries réelles commenceront seulement après confirmation.</p>
    </header>
    <div class="client-tutorial-confirm-card">
      <span aria-hidden="true">✓</span>
      <div><strong>Page suivante</strong><small>Glisse du bas vers le haut</small></div>
      ${_clientGestureTutorialProgress?.hasSuperset ? `<div class="client-tutorial-confirm-superset"><strong>Après le swipe gauche</strong><b>Fente arrière · B</b><small>Le panneau B est maintenant sélectionné.</small></div>` : ''}
    </div>
    <label class="client-tutorial-repeat-toggle">
      <input id="client-tutorial-show-every-session" type="checkbox" ${getClientWorkoutTutorialPreference() ? 'checked' : ''}>
      <span>Me reproposer le tutoriel au début de chaque séance</span>
    </label>
    <div class="client-tutorial-confirm-actions">
      <button type="button" class="btn btn-primary" onclick="clientWorkoutTutorialConfirm()">Oui, j’ai compris · commencer</button>
      <button type="button" class="btn btn-ghost" onclick="clientWorkoutTutorialReplay()">Pas encore · refaire le tutoriel</button>
    </div>
  </section>`;
}

function _clientWorkoutProgressMarkup(step) {
  const count = _clientSwipeWorkout?.groups?.length || 0;
  const lastStep = count + 1;
  const bounded = Math.max(0, Math.min(lastStep, step));
  const percent = Math.round(bounded / lastStep * 100);
  const dots = Array.from({ length: lastStep + 1 }, (_, index) =>
    `<i class="${index === bounded ? 'is-current' : index < bounded ? 'is-done' : ''}" style="top:${index / lastStep * 100}%" aria-hidden="true"></i>`
  ).join('');
  return `<div class="client-swipe-progress" role="progressbar" aria-label="Progression de la séance" aria-valuemin="0" aria-valuemax="${lastStep}" aria-valuenow="${bounded}">
    <div class="client-swipe-progress-track"><span style="height:${percent}%"></span>${dots}</div><small>${bounded + 1} / ${lastStep + 1}</small>
  </div>`;
}

function renderClientWorkoutIntro(direction = 'next', animate = true) {
  const list = document.getElementById('exercise-list');
  if (!list || !_clientSwipeWorkout) return;
  document.getElementById('client-detail-view')?.classList.remove('client-workout-finished');
  _clientSwipeWorkout.index = -1;
  const { groups, type, cycleId, session } = _clientSwipeWorkout;
  const inCoachPreview = Boolean(currentUser?.isCoach && window._clientAppPreviewMode);
  const showTutorial = !inCoachPreview && !_clientSwipeWorkout.isDesktop && getClientWorkoutTutorialPreference();
  const hasSuperset = groups.some(group => group.type === 'superset');
  if (showTutorial && !_clientGestureTutorialProgress) {
    _clientGestureTutorialProgress = { step: 'vertical', phase: 'gesture', demoCarouselIndex: 0, complete: false, hasSuperset };
  }
  if (_clientGestureTutorialProgress) _clientGestureTutorialProgress.hasSuperset = hasSuperset;
  const tutorialProgress = _clientGestureTutorialProgress;
  if (showTutorial && tutorialProgress?.phase === 'confirm') {
    _renderClientWorkoutTutorialConfirmation(direction, animate);
    return;
  }
  if (showTutorial && tutorialProgress && tutorialProgress.phase !== 'done') {
    _renderClientWorkoutTutorial(direction, animate);
    return;
  }
  const overview = groups.map(group => {
    const items = group.type === 'superset' ? group.items : [{ ex: group.ex, idx: group.idx }];
    return `<div class="client-workout-preview-group">
      ${group.type === 'superset' ? '<span class="client-superset-pill">SUPERSET · PAGE COMMUNE</span>' : ''}
      ${items.map(item => _clientWorkoutPreviewRow(item.ex, item.idx)).join('')}
    </div>`;
  }).join('');
  list.innerHTML = `${_clientWorkoutProgressMarkup(0)}<section class="client-workout-intro client-swipe-stage ${animate ? 'client-page-enter' : ''}" data-swipe-stage data-swipe-index="-1" data-swipe-direction="${direction}">
    <header class="client-workout-intro-heading">
      <span class="mobile-eyebrow">APERÇU DE LA SÉANCE</span>
      <h2>${h(String(session?.focus || _clientSwipeWorkout.focus || `Cycle ${cycleId}`))}</h2>
      <p>${groups.length} page${groups.length === 1 ? '' : 's'} · ${groups.reduce((count, group) => count + (group.type === 'superset' ? group.items.length : 1), 0)} exercices · séance ${h(String(type))}</p>
    </header>
    <div class="client-workout-preview-list">${overview}</div>
    <button type="button" class="btn btn-primary client-workout-start" onclick="transitionClientSwipeSlide(0,'next')">Commencer la séance</button>
  </section>`;
  _scrollClientWorkoutToTop();
  const introStage = list.querySelector('[data-swipe-stage]');
  if (!_clientSwipeWorkout.isDesktop && (!showTutorial || tutorialProgress?.phase === 'done')) {
    _clientMountSwipeNeighbor(introStage, 0, 'next');
  }
  if (!_clientSwipeWorkout.isDesktop) _attachClientSwipeGestures(introStage, -1);
}

function _scrollClientWorkoutToTop() {
  const detail = document.getElementById('client-detail-view');
  if (detail?.scrollTop) detail.scrollTo({ top: 0, behavior: 'smooth' });
}

function _clientQuickSetGridContent(exercise, index) {
  const plannedCount = Math.max(1, Number.parseInt(exercise?.sets, 10) || 3);
  const count = clientMobileSetCount(index, exercise);
  const saved = workoutData?.[index];
  const mode = window._clientSetModes?.[index] || (saved?.type === 'individual' ? 'individual' : 'same');
  const savedSets = mode === 'individual' ? (saved?.sets || []) : [];
  const sameSet = mode === 'same' ? (saved?.sets?.[0] || {}) : {};
  const targetMode = { percent: '% 1RM', kg: 'kg', rpe: 'RPE', rir: 'RIR' }[exercise?.loadMode] || '';
  const target = exercise?.loadValue && targetMode ? `${exercise.loadValue} ${targetMode}` : '';
  const modeToggle = `<div class="client-set-mode" role="group" aria-label="Mode de saisie des séries">
    <button type="button" aria-pressed="${mode === 'same'}" class="${mode === 'same' ? 'is-active' : ''}" onclick="clientMobileSetEntryMode(${index},'same')">Même pour toutes</button>
    <button type="button" aria-pressed="${mode === 'individual'}" class="${mode === 'individual' ? 'is-active' : ''}" onclick="clientMobileSetEntryMode(${index},'individual')">Série par série</button>
  </div>`;
  const countControl = `<div class="client-series-count-control" role="group" aria-label="Nombre de séries">
    <button type="button" onclick="clientMobileChangeSetCount(${index},-1)" aria-label="Retirer une série" ${count <= 1 ? 'disabled' : ''}>−</button>
    <span><strong>${count}</strong> série${count === 1 ? '' : 's'}${count !== plannedCount ? '<small> · ajusté</small>' : ''}</span>
    <button type="button" onclick="clientMobileChangeSetCount(${index},1)" aria-label="Ajouter une série" ${count >= 20 ? 'disabled' : ''}>+</button>
  </div>`;
  const entryHeading = `<div class="client-entry-reveal-heading"><span>À TOI</span><strong>Renseigne tes séries</strong></div>`;
  if (mode === 'same') {
    return `<section class="client-entry-reveal" data-entry-reveal>
      ${entryHeading}
      <div class="client-quick-set-card" data-client-entry-card="${index}" data-entry-mode="same" data-set-count="${count}">
        <div class="client-quick-set-heading"><strong>${count} SÉRIES</strong><span>${target ? `Cible · ${h(String(target))}` : 'Même charge et répétitions'}</span></div>
        ${countControl}
        ${modeToggle}
        <button type="button" class="client-advanced-entry" onclick="clientMobileOpenDetailedPerf(${index})">Détails RPE · séries + <span aria-hidden="true">↗</span></button>
        <div class="client-same-set-fields">
          <label><span>Charge · kg</span><input class="client-same-set-input" data-same-field="weight" type="number" min="0" step="0.5" inputmode="decimal" value="${sameSet.weight || ''}" placeholder="${target ? `Cible ${h(String(target))}` : 'kg'}" aria-label="Charge commune à toutes les séries" oninput="clientMobileSaveQuickSets(${index})"></label>
          <label><span>Répétitions</span><input class="client-same-set-input" data-same-field="reps" type="number" min="0" step="1" inputmode="numeric" value="${sameSet.reps || ''}" placeholder="${h(String(exercise?.reps || '—'))}" aria-label="Répétitions communes à toutes les séries" oninput="clientMobileSaveQuickSets(${index})"></label>
        </div>
      </div>
    </section>`;
  }
  const setRows = Array.from({ length: count }, (_, setIndex) => {
    const existing = savedSets[setIndex] || {};
    const prescribedReps = exercise?.variableSeries
      ? exercise.seriesData?.[setIndex]?.reps ?? exercise.reps
      : exercise?.reps;
    return `<div class="client-individual-set-row">
      <strong>S${setIndex + 1}</strong>
      <label><span>Charge · kg</span><input data-set-field="weight" data-set-index="${setIndex}" type="number" min="0" step="0.5" inputmode="decimal" value="${existing.weight || ''}" placeholder="${target ? h(String(target)) : 'kg'}" aria-label="Charge de la série ${setIndex + 1}" oninput="clientMobileSaveQuickSets(${index})"></label>
      <label><span>Répétitions</span><input data-set-field="reps" data-set-index="${setIndex}" type="number" min="0" step="1" inputmode="numeric" value="${existing.reps || ''}" placeholder="${h(String(prescribedReps || '—'))}" aria-label="Répétitions de la série ${setIndex + 1}" oninput="clientMobileSaveQuickSets(${index})"></label>
    </div>`;
  }).join('');
  return `<section class="client-entry-reveal" data-entry-reveal>
    ${entryHeading}
    <div class="client-quick-set-card" data-client-entry-card="${index}" data-entry-mode="individual" data-set-count="${count}">
      <div class="client-quick-set-heading"><strong>TES SÉRIES</strong><span>${target ? `Cible · ${h(String(target))}` : `${count} séries prévues`}</span></div>
      ${countControl}
      ${modeToggle}
      <button type="button" class="client-advanced-entry" onclick="clientMobileOpenDetailedPerf(${index})">Détails RPE · séries + <span aria-hidden="true">↗</span></button>
      <div class="client-entry-scroll" data-no-swipe>${setRows}</div>
    </div>
  </section>`;
}

function _clientQuickSetGrid(exercise, index) {
  const count = clientMobileSetCount(index, exercise);
  const saved = workoutData?.[index];
  const complete = saved?.type === 'same' && (saved.sets?.[0]?.weight || saved.sets?.[0]?.reps)
    ? count
    : saved?.sets?.filter(set => set.weight || set.reps).length || 0;
  const exerciseName = String(exercise?.name || 'cet exercice');
  return `<section class="client-entry-reveal">
    <button type="button" class="client-entry-open-sheet" data-client-entry-open="${index}" onclick="clientMobileOpenSetSheet(${index})">
      <span>SAISIE · ${h(exerciseName)}</span><strong>${complete ? `Modifier les données de ${h(exerciseName)}` : `Remplir les données de ${h(exerciseName)}`}</strong><small>${complete}/${count} séries renseignées</small><i aria-hidden="true">＋</i>
    </button>
  </section>`;
}

function clientMobileOpenSetSheet(index) {
  const exercise = _clientSwipeWorkout?.exercises?.[index];
  if (!exercise) return;
  let sheet = document.getElementById('client-set-entry-sheet');
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = 'client-set-entry-sheet';
    sheet.className = 'client-set-entry-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.innerHTML = `<section class="client-set-entry-panel"><header><div><span>SAISIE · SÉANCE</span><strong id="client-set-entry-title"></strong></div><div class="client-set-entry-actions"><button type="button" class="client-workout-exit" onclick="clientMobileReturnToMenu(event)" aria-label="Quitter la séance">Quitter</button><button type="button" aria-label="Fermer" onclick="clientMobileCloseSetSheet()">×</button></div></header><div id="client-set-entry-content"></div></section>`;
    sheet.addEventListener('click', event => { if (event.target === sheet) clientMobileCloseSetSheet(); });
    document.body.appendChild(sheet);
  }
  sheet.dataset.exerciseIndex = String(index);
  document.getElementById('client-set-entry-title').textContent = exercise.name || 'Exercice';
  document.getElementById('client-set-entry-content').innerHTML = _clientQuickSetGridContent(exercise, index);
  sheet.classList.add('is-open');
  document.body.classList.add('client-set-entry-open');
  if (!window._clientSetSheetEscapeBound) {
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') clientMobileCloseSetSheet();
    });
    window._clientSetSheetEscapeBound = true;
  }
  sheet.querySelector('header button')?.focus({ preventScroll: true });
}

function clientMobileRefreshSetSheet(index) {
  const sheet = document.getElementById('client-set-entry-sheet');
  if (sheet?.classList.contains('is-open') && Number(sheet.dataset.exerciseIndex) === Number(index)) {
    clientMobileOpenSetSheet(index);
  }
}

function clientMobileCloseSetSheet() {
  const sheet = document.getElementById('client-set-entry-sheet');
  const index = Number(sheet?.dataset.exerciseIndex);
  const button = document.querySelector(`#exercise-list [data-client-entry-open="${index}"] strong`);
  const saved = workoutData?.[index];
  const count = clientMobileSetCount(index);
  const completed = saved?.type === 'same' && (saved.sets?.[0]?.weight || saved.sets?.[0]?.reps)
    ? count : saved?.sets?.filter(set => set.weight || set.reps).length || 0;
  const name = _clientSwipeWorkout?.exercises?.[index]?.name || 'cet exercice';
  if (button) button.textContent = completed ? `Modifier les données de ${name}` : `Remplir les données de ${name}`;
  const status = document.querySelector(`#exercise-list [data-client-entry-open="${index}"] small`);
  if (status) status.textContent = `${completed}/${count} séries renseignées`;
  sheet?.classList.remove('is-open');
  document.body.classList.remove('client-set-entry-open');
}

function clientMobileSetCount(index, exercise = _clientSwipeWorkout?.exercises?.[index]) {
  const saved = Number.parseInt(window._clientSetCounts?.[index], 10);
  return Math.min(20, Math.max(1, saved || Number.parseInt(exercise?.sets, 10) || 3));
}

function clientMobileChangeSetCount(index, delta) {
  window.workoutData ||= {};
  window._clientSetCounts ||= {};
  const exercise = _clientSwipeWorkout?.exercises?.[index];
  const card = document.querySelector(`#client-set-entry-content [data-client-entry-card="${index}"]`) ||
    document.querySelector(`#exercise-list [data-client-entry-card="${index}"]`);
  if (card) clientMobileSaveQuickSets(index);
  const current = clientMobileSetCount(index, exercise);
  const next = Math.min(20, Math.max(1, current + Math.sign(Number(delta) || 0)));
  if (next === current) return;
  window._clientSetCounts[index] = next;
  const saved = workoutData[index];
  if (saved?.type === 'individual' && Array.isArray(saved.sets)) {
    saved.sets = saved.sets.slice(0, next);
    saved.setCount = next;
    if (!saved.sets.some(set => set.weight || set.reps)) delete workoutData[index];
  } else if (saved?.type === 'same') {
    saved.setCount = next;
  }
  if (typeof updateTonnageDisplay === 'function') updateTonnageDisplay();
  const slide = _clientSwipeWorkout?.index;
  if (slide >= 0 && slide < _clientSwipeWorkout.groups.length) renderClientSwipeSlide(slide, 'next', false);
  clientMobileRefreshSetSheet(index);
}

function _clientFormatClock(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

function clientMobileStartRestTimer(button, seconds) {
  const duration = Math.max(1, Number(seconds) || 0);
  if (window._clientRestTimer?.interval) clearInterval(window._clientRestTimer.interval);
  window._clientRestTimer = { endsAt: Date.now() + duration * 1000, interval: null };
  const update = () => {
    const remaining = Math.max(0, Math.ceil((window._clientRestTimer.endsAt - Date.now()) / 1000));
    document.querySelectorAll('[data-rest-timer]').forEach(timerButton => {
      timerButton.textContent = remaining ? `⏱ ${_clientFormatClock(remaining * 1000)}` : '✓ Terminé';
      timerButton.classList.toggle('is-complete', remaining === 0);
    });
    if (!remaining) {
      clearInterval(window._clientRestTimer.interval);
      window._clientRestTimer.interval = null;
    }
  };
  window._clientRestTimer.interval = setInterval(update, 250);
  update();
}

function _clientStopCircuitTimer() {
  const timer = window._clientCircuitTimer;
  if (timer?.interval) clearInterval(timer.interval);
  window._clientCircuitTimer = { elapsedMs: 0, startedAt: 0, running: false, interval: null };
}

function clientMobileCircuitTimerToggle() {
  const timer = window._clientCircuitTimer ||= { elapsedMs: 0, startedAt: 0, running: false, interval: null };
  if (timer.running) {
    timer.elapsedMs += Date.now() - timer.startedAt;
    timer.running = false;
    clearInterval(timer.interval);
    timer.interval = null;
  } else {
    timer.startedAt = Date.now();
    timer.running = true;
    timer.interval = setInterval(_clientRenderCircuitClock, 250);
  }
  _clientRenderCircuitClock();
  const button = document.querySelector('[data-circuit-clock-toggle]');
  if (button) button.textContent = timer.running ? 'Pause' : 'Reprendre';
}

function clientMobileCircuitTimerReset() {
  _clientStopCircuitTimer();
  _clientRenderCircuitClock();
  const button = document.querySelector('[data-circuit-clock-toggle]');
  if (button) button.textContent = 'Démarrer';
}

function _clientRenderCircuitClock() {
  const timer = window._clientCircuitTimer || { elapsedMs: 0, startedAt: 0, running: false };
  const elapsed = timer.elapsedMs + (timer.running ? Date.now() - timer.startedAt : 0);
  document.querySelectorAll('[data-circuit-clock]').forEach(node => { node.textContent = _clientFormatClock(elapsed); });
}

function clientMobileSelectCircuitExercise(index, spinDirection = '', snapRotation = null) {
  if (window._clientSwipeGestureMoved) {
    window._clientSwipeGestureMoved = false;
    return;
  }
  const target = Math.max(0, Math.min(Number(index), _clientSwipeWorkout?.groups?.length - 1));
  if (!Number.isFinite(target) || target === _clientSwipeWorkout?.index) return;
  const forward = target > _clientSwipeWorkout.index ||
    (_clientSwipeWorkout.index === _clientSwipeWorkout.groups.length - 1 && target === 0);
  const direction = spinDirection || (forward ? 'clockwise' : 'counterclockwise');
  _clientSwipeWorkout.circuitSpin = direction;
  const step = 360 / _clientSwipeWorkout.groups.length;
  _clientSwipeWorkout.circuitSnapRotation = snapRotation == null
    ? direction === 'clockwise' ? -step : step
    : Number(snapRotation) || 0;
  transitionClientSwipeSlide(target, 'next');
}

function _renderClientCircuitWheel(activeIndex) {
  const groups = _clientSwipeWorkout.groups;
  const count = groups.length;
  const step = 360 / count;
  const rounds = Math.max(1, Number.parseInt(_clientSwipeWorkout.session?.tours, 10) || 3);
  const directionClass = _clientSwipeWorkout.circuitSpin === 'clockwise' ? 'is-clockwise'
    : _clientSwipeWorkout.circuitSpin === 'counterclockwise' ? 'is-counterclockwise' : '';
  const arrows = groups.map((_, index) => {
    const angle = (activeIndex - index - 0.5) * step;
    const radians = angle * Math.PI / 180;
    const x = 50 + 43 * Math.sin(radians);
    const y = 50 - 43 * Math.cos(radians);
    return `<path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(2)})" d="M0 0 -6 -3.5 -6 3.5Z"></path>`;
  }).join('');
  const nodes = groups.map((item, index) => {
    const exercise = item.type === 'superset' ? item.items[0]?.ex : item.ex;
    const angle = (activeIndex - index) * step;
    const active = index === activeIndex;
    const nodeSize = Math.max(36, Math.min(84, Math.floor((2 * Math.PI * 88 / count) * 0.72)));
    const { photo } = _clientExerciseMedia(exercise);
    const loadUnit = { percent: '%', kg: ' kg', rpe: ' RPE', rir: ' RIR' }[exercise?.loadMode] || '';
    const prescription = [
      exercise?.sets ? `${exercise.sets} séries` : '',
      exercise?.reps ? `${exercise.reps} reps` : '',
      exercise?.loadValue ? `${exercise.loadValue}${loadUnit}` : ''
    ].filter(Boolean).join(' · ');
    return `<button type="button" class="client-circuit-node ${active ? 'is-active' : ''}" data-base-angle="${angle}" data-node-index="${index}" style="--node-angle:${angle}deg;--node-size:${nodeSize}px;--drag-node-size:${active ? 112 : 76}px" aria-current="${active ? 'step' : 'false'}" onclick="clientMobileSelectCircuitExercise(${index})">
      ${photo ? `<img class="client-circuit-node-photo" src="${h(String(photo))}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      <b>${String(index + 1).padStart(2, '0')}</b><strong>${h(String(exercise?.name || 'Exercice'))}</strong><small>${h(prescription || 'Voir les paramètres')}</small>
    </button>`;
  }).join('');
  const timer = window._clientCircuitTimer || { elapsedMs: 0, startedAt: 0, running: false };
  const elapsed = timer.elapsedMs + (timer.running ? Date.now() - timer.startedAt : 0);
  return `<div class="client-circuit-wheel ${directionClass}" style="--circuit-step:${step}deg;--circuit-snap-start:${Number(_clientSwipeWorkout.circuitSnapRotation) || 0}deg" aria-label="Roue des exercices du circuit">
    <div class="client-circuit-orbit" aria-hidden="true"></div>
    <svg class="client-circuit-direction-arrows" viewBox="0 0 100 100" aria-hidden="true">${arrows}</svg>
    ${nodes}
    <div class="client-circuit-clock">
      <small>${rounds === 1 ? 'TOUR' : 'TOURS'} À FAIRE</small><strong>${rounds}</strong>
      <span class="client-circuit-clock-time" data-circuit-clock>${_clientFormatClock(elapsed)}</span>
      <button type="button" data-circuit-clock-toggle onclick="clientMobileCircuitTimerToggle()">${timer.running ? 'Pause' : timer.elapsedMs ? 'Reprendre' : 'Démarrer'}</button>
      <button type="button" class="client-circuit-clock-reset" onclick="clientMobileCircuitTimerReset()">Réinitialiser</button>
    </div>
  </div>`;
}

function _clientCircuitExerciseDetails(exercise) {
  const loadUnit = { percent: '% 1RM', kg: 'kg', rpe: 'RPE', rir: 'RIR' }[exercise?.loadMode] || '';
  const load = exercise?.loadValue ? `Charge cible · ${exercise.loadValue} ${loadUnit}`.trim() : '';
  const intensity = exercise?.rpeTarget
    ? (/pdc/i.test(String(exercise.rpeTarget)) ? 'PDC' : /^rpe/i.test(String(exercise.rpeTarget)) ? String(exercise.rpeTarget) : `RPE ${exercise.rpeTarget}`)
    : '';
  const rows = [
    exercise?.sets || exercise?.reps ? `${exercise?.sets || '—'} séries × ${exercise?.reps || 'libre'} reps` : '',
    load,
    intensity,
    exercise?.restSet || exercise?.restEx ? `Repos · ${exercise.restSet || exercise.restEx}` : '',
    exercise?.tst ? `Tempo · ${exercise.tst}` : '',
    exercise?.variableSeries && exercise?.seriesData?.length
      ? `Séries variables · ${exercise.seriesData.map((row, i) => `S${i + 1}: ${row.reps ?? exercise.reps ?? 'max'} @ ${row.intensity ?? exercise.loadValue ?? '—'} ${loadUnit}`).join(' · ')}`
      : ''
  ].filter(Boolean);
  return `<section class="client-circuit-exercise-details">
    <strong>${h(String(exercise?.name || 'Exercice'))}</strong>
    ${rows.length ? `<div class="client-circuit-prescription">${rows.map(row => `<span>${h(String(row))}</span>`).join('')}</div>` : ''}
    ${exercise?.desc ? `<p><b>Repères</b> · ${h(String(exercise.desc))}</p>` : ''}
    ${exercise?.comment ? `<p><b>Consigne du coach</b> · ${h(String(exercise.comment))}</p>` : ''}
  </section>`;
}

function clientMobileFinishCircuit() {
  if (!_clientSwipeWorkout?.isCircuit) return;
  if (window._clientCircuitTimer?.running) clientMobileCircuitTimerToggle();
  _clientSwipeWorkout.circuitFinishing = true;
  transitionClientSwipeSlide(_clientSwipeWorkout.groups.length, 'next');
  _clientSwipeWorkout.circuitFinishing = false;
}

function _clientCircuitSlideMarkup(group, index) {
  const items = group.type === 'superset' ? group.items : [{ ex: group.ex, idx: group.idx }];
  const detailPanels = items.map(item => _clientCircuitExerciseDetails(item.ex)).join('');
  const entries = items.map(item => {
    const rest = item.ex?.restSet || item.ex?.restEx || '';
    const restTimer = rest ? `<button type="button" data-rest-timer class="client-rest-timer" onclick="clientMobileStartRestTimer(this,${_clientRestSeconds(rest)})">⏱ Lancer la récupération · ${h(String(rest))}</button>` : '';
    return `<div class="client-circuit-entry-item">${restTimer}${_clientQuickSetGrid(item.ex, item.idx)}</div>`;
  }).join('');
  return `<div class="client-circuit-layout" data-no-swipe>
    ${_renderClientCircuitWheel(index)}
    <div class="client-circuit-entry" data-no-swipe>${detailPanels}${entries}</div>
    <button type="button" class="btn btn-primary client-circuit-finish" onclick="clientMobileFinishCircuit()">Terminer le circuit · rapport →</button>
  </div>`;
}

function _clientRestSeconds(value) {
  const text = String(value || '').trim().toLowerCase().replace(',', '.');
  const clock = text.match(/(\d+):(\d{1,2})/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const compact = text.match(/(\d+(?:\.\d+)?)\s*min(?:ute)?s?\s*(\d{1,2})?/);
  if (compact) return Math.round(Number(compact[1]) * 60 + Number(compact[2] || 0));
  const seconds = text.match(/(\d+(?:\.\d+)?)\s*s(?:ec(?:onde)?s?)?/);
  if (seconds) return Math.round(Number(seconds[1]));
  const minutes = text.match(/(\d+(?:\.\d+)?)\s*m(?:in)?/);
  return minutes ? Math.round(Number(minutes[1]) * 60) : 0;
}

function renderClientMobileExercise(exercise, index, isSuperset = false) {
  if (exercise?.exType === 'energetique') {
    return `<div class="client-mobile-exercise-card">${exCard(exercise, index, _clientSwipeWorkout.type, _clientSwipeWorkout.color, false)}</div>`;
  }
  const { photo, video } = _clientExerciseMedia(exercise);
  const rest = exercise?.restSet || exercise?.restEx || '';
  const loadUnit = { percent: '% 1RM', kg: 'kg', rpe: 'RPE', rir: 'RIR' }[exercise?.loadMode] || '';
  const restButton = rest ? `<button type="button" class="client-inline-rest-timer" data-rest-timer onclick="clientMobileStartRestTimer(this,${_clientRestSeconds(rest)})" aria-label="Lancer la récupération de ${h(String(rest))}">⏱ Lancer · ${h(String(rest))}</button>` : '';
  const targetIntensity = exercise?.rpeTarget
    ? (/pdc/i.test(String(exercise.rpeTarget)) ? 'PDC' : /^rpe/i.test(String(exercise.rpeTarget)) ? String(exercise.rpeTarget) : `RPE ${String(exercise.rpeTarget)}`)
    : exercise?.loadMode === 'percent' && exercise?.loadValue
      ? `${String(exercise.loadValue)}% 1RM`
      : exercise?.loadMode === 'rpe' && exercise?.loadValue
        ? `RPE ${String(exercise.loadValue)}`
        : exercise?.loadMode === 'rir' && exercise?.loadValue
          ? `RIR ${String(exercise.loadValue)}`
          : exercise?.loadMode === 'kg' && exercise?.loadValue
            ? `${String(exercise.loadValue)} kg`
            : '';
  return `<article class="client-mobile-exercise-card">
    <div class="client-mobile-exercise-media">
      ${photo
        ? `<button type="button" class="client-exercise-photo" onclick="openClientExercisePhoto(${index})" aria-label="Voir la photo de ${h(String(exercise?.name || 'l’exercice'))}">
            <img class="client-exercise-photo-backdrop" src="${h(String(photo))}" alt="" aria-hidden="true" loading="lazy" onerror="this.remove()">
            <img class="client-exercise-photo-main" src="${h(String(photo))}" alt="Démonstration : ${h(String(exercise?.name || 'exercice'))}" onerror="this.closest('button').classList.add('is-missing');this.remove()">
            <span>Voir la photo</span>
          </button>`
        : `<div class="client-exercise-photo-placeholder"><span aria-hidden="true">◉</span><small>Pas de photo de démonstration pour cet exercice</small></div>`}
      <div class="client-mobile-exercise-label"><span>${isSuperset || exercise?.superset ? 'SUPERSET' : `EXERCICE ${String(index + 1).padStart(2, '0')}`}</span><strong>${h(String(exercise?.name || 'Exercice'))}</strong></div>
    </div>
    <div class="client-mobile-exercise-body">
      <div class="client-exercise-prescription-panel">
        <div class="client-exercise-target-row">
          <div class="client-exercise-target-copy">
            <strong>${h(String(exercise?.sets || '—'))}<small> séries</small> <i>×</i> ${h(String(exercise?.reps || 'Libre'))}<small> reps</small></strong>
            ${targetIntensity ? `<span class="client-exercise-intensity">${h(targetIntensity)}</span>` : ''}
          </div>
          ${restButton}
        </div>
      </div>
      ${exercise?.desc ? `<p class="client-exercise-coach-note">${h(String(exercise.desc))}</p>` : ''}
      ${exercise?.comment ? `<p class="client-exercise-coach-note client-exercise-coach-comment"><b>Consigne du coach</b> · ${h(String(exercise.comment))}</p>` : ''}
      ${video ? `<a class="client-exercise-video" href="${h(String(video))}" target="_blank" rel="noopener">▶ Voir la démo vidéo</a>` : ''}
      ${_clientQuickSetGrid(exercise, index)}
    </div>
  </article>`;
}

function clientMobileSaveQuickSets(index) {
  if (!window.workoutData) window.workoutData = {};
  const card = document.querySelector(`#client-set-entry-content [data-client-entry-card="${index}"]`) ||
    document.querySelector(`#exercise-list [data-client-entry-card="${index}"]`);
  if (card?.dataset.entryMode === 'same') {
    const weight = Number.parseFloat(card.querySelector('[data-same-field="weight"]')?.value) || 0;
    const reps = Number.parseInt(card.querySelector('[data-same-field="reps"]')?.value, 10) || 0;
    if (weight > 0 || reps > 0) workoutData[index] = { type: 'same', setCount: clientMobileSetCount(index), sets: [{ weight, reps, kind: 'Toutes les séries' }] };
    else delete workoutData[index];
    if (typeof updateTonnageDisplay === 'function') updateTonnageDisplay();
    return;
  }
  if (card?.dataset.entryMode === 'individual') {
    const count = Math.max(1, Number.parseInt(card.dataset.setCount, 10) || 3);
    const sets = Array.from({ length: count }, (_, setIndex) => ({
      weight: Number.parseFloat(card.querySelector(`[data-set-field="weight"][data-set-index="${setIndex}"]`)?.value) || 0,
      reps: Number.parseInt(card.querySelector(`[data-set-field="reps"][data-set-index="${setIndex}"]`)?.value, 10) || 0,
      kind: `Série ${setIndex + 1}`
    }));
    if (sets.some(set => set.weight > 0 || set.reps > 0)) workoutData[index] = { type: 'individual', setCount: count, sets };
    else delete workoutData[index];
    if (typeof updateTonnageDisplay === 'function') updateTonnageDisplay();
    return;
  }
  const rows = [...document.querySelectorAll(`#client-set-entry-content [data-client-quick-ex="${index}"], #exercise-list [data-client-quick-ex="${index}"]`)];
  const sets = rows.map((row, rowIndex) => {
    const inputs = row.querySelectorAll('input');
    return {
      weight: Number.parseFloat(inputs[0]?.value) || 0,
      reps: Number.parseInt(inputs[1]?.value, 10) || 0,
      kind: `Série ${rowIndex + 1}`
    };
  }).filter(set => set.weight > 0 || set.reps > 0);
  if (sets.length) workoutData[index] = { type: 'individual', sets };
  else delete workoutData[index];
  if (typeof updateTonnageDisplay === 'function') updateTonnageDisplay();
}

function clientMobileSetEntryMode(index, mode) {
  if (!['same', 'individual'].includes(mode)) return;
  window.workoutData ||= {};
  window._clientSetModes ||= {};
  window._clientSetModes[index] = mode;
  const exercise = _clientSwipeWorkout?.exercises?.[index];
  const existing = workoutData[index];
  const count = clientMobileSetCount(index, exercise);
  if (mode === 'same' && existing?.type === 'individual') {
    const first = existing.sets?.find(set => set.weight || set.reps) || {};
    if (first.weight || first.reps) workoutData[index] = { type: 'same', setCount: count, sets: [{ ...first, kind: 'Toutes les séries' }] };
    else delete workoutData[index];
  } else if (mode === 'individual' && existing?.type === 'same') {
    const same = existing.sets?.[0] || {};
    if (same.weight || same.reps) {
      workoutData[index] = {
        type: 'individual',
        setCount: count,
        sets: Array.from({ length: count }, (_, setIndex) => ({ ...same, kind: `Série ${setIndex + 1}` }))
      };
    } else {
      delete workoutData[index];
    }
  }
  const slide = _clientSwipeWorkout?.index;
  if (slide != null && slide >= 0 && slide < _clientSwipeWorkout.groups.length) {
    renderClientSwipeSlide(slide, 'next', false);
  }
  clientMobileRefreshSetSheet(index);
}

function clientMobileStepCarousel(delta) {
  const groupIndex = _clientSwipeWorkout?.index;
  const group = _clientSwipeWorkout?.groups?.[groupIndex];
  if (group?.type !== 'superset') return;
  const current = Number(_clientSwipeWorkout.carouselIndex || 0);
  const next = Math.max(0, Math.min(group.items.length - 1, current + Math.sign(delta)));
  if (next === current) return;
  _clientSwipeWorkout.carouselVisited ||= new Set([current]);
  _clientSwipeWorkout.carouselVisited.add(next);
  _clientSwipeWorkout.carouselDirection = next > current ? 'from-right' : 'from-left';
  _clientSwipeWorkout.carouselIndex = next;
  renderClientSwipeSlide(groupIndex, 'next', true);
}

function clientMobileSelectCarouselItem(index) {
  const groupIndex = _clientSwipeWorkout?.index;
  const group = _clientSwipeWorkout?.groups?.[groupIndex];
  if (group?.type !== 'superset') return;
  const current = Number(_clientSwipeWorkout.carouselIndex || 0);
  const target = Math.max(0, Math.min(group.items.length - 1, Number(index) || 0));
  if (target === current) return;
  _clientSwipeWorkout.carouselVisited ||= new Set([current]);
  _clientSwipeWorkout.carouselVisited.add(target);
  _clientSwipeWorkout.carouselDirection = target > current ? 'from-right' : 'from-left';
  _clientSwipeWorkout.carouselIndex = target;
  renderClientSwipeSlide(groupIndex, 'next', true);
}

function renderClientSupersetExerciseRail(items, activeIndex) {
  return `<div class="client-superset-pair-rail" data-no-swipe role="group" aria-label="Les exercices de ce superset">
    <span class="client-superset-pair-heading">EXERCICES DU SUPERSET</span>
    <div>${items.map((item, position) => {
      const { photo } = _clientExerciseMedia(item.ex);
      const active = position === activeIndex;
      const prescription = [item.ex?.sets ? `${item.ex.sets} séries` : '', item.ex?.reps ? `${item.ex.reps} reps` : ''].filter(Boolean).join(' · ');
      return `<button type="button" class="client-superset-pair-item ${active ? 'is-active' : ''}" aria-pressed="${active}" onclick="clientMobileSelectCarouselItem(${position})">
        <b class="client-superset-pair-letter">${String.fromCharCode(65 + position)}</b>
        <span class="client-superset-pair-thumb">${photo ? `<img src="${h(String(photo))}" alt="" loading="lazy">` : '<span aria-hidden="true">◉</span>'}</span>
        <span class="client-superset-pair-copy"><strong>${h(String(item.ex?.name || 'Exercice'))}</strong><small>${h(prescription || 'Répétitions libres')}</small><em>${active ? 'À renseigner' : 'À suivre'}</em></span>
      </button>`;
    }).join('')}</div>
  </div>`;
}

function clientMobileOpenDetailedPerf(index) {
  const exercise = _clientSwipeWorkout?.exercises?.[index];
  if (!exercise || typeof openPerfModal !== 'function') return;
  openPerfModal(index, String(exercise.name || 'Exercice'), Number.parseInt(exercise.sets, 10) || 3, String(exercise.reps || ''), exercise.exType || 'musculaire');
}

function openClientExercisePhoto(index) {
  if (window._clientSwipeGestureMoved) {
    window._clientSwipeGestureMoved = false;
    return;
  }
  const exercise = _clientSwipeWorkout?.exercises?.[index];
  const { photo } = _clientExerciseMedia(exercise);
  if (!photo) return;
  let viewer = document.getElementById('client-exercise-photo-viewer');
  if (!viewer) {
    viewer = document.createElement('div');
    viewer.id = 'client-exercise-photo-viewer';
    viewer.className = 'client-exercise-photo-viewer';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', 'Photo de démonstration');
    viewer.addEventListener('click', event => {
      if (event.target === viewer) closeClientExercisePhoto();
    });
    document.body.appendChild(viewer);
  }
  viewer.innerHTML = `<div class="client-photo-viewer-actions"><button type="button" class="client-workout-exit" onclick="clientMobileReturnToMenu(event)" aria-label="Quitter la séance">Quitter</button><button type="button" class="client-photo-viewer-close" onclick="closeClientExercisePhoto()" aria-label="Fermer">×</button></div>
    <img src="${h(String(photo))}" alt="Démonstration : ${h(String(exercise?.name || 'exercice'))}">`;
  viewer.classList.add('is-open');
  document.body.classList.add('client-photo-viewer-open');
}

function closeClientExercisePhoto() {
  document.getElementById('client-exercise-photo-viewer')?.classList.remove('is-open');
  document.body.classList.remove('client-photo-viewer-open');
}

function _attachClientSwipeGestures(stage, currentIndex) {
  if (!stage) return;
  stage.addEventListener('touchstart', event => {
    const touch = event.changedTouches[0];
    const circuitWheel = event.target.closest('.client-circuit-wheel');
    if (circuitWheel && touch) {
      const rect = circuitWheel.getBoundingClientRect();
      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const angle = Math.atan2(touch.clientY - center.y, touch.clientX - center.x) * 180 / Math.PI;
      _clientCircuitGestureStart = { wheel: circuitWheel, center, lastAngle: angle, rotation: 0 };
      _clientSwipeTouchStart = { x: touch.clientX, y: touch.clientY, startedAt: performance.now() };
      return;
    }
    if (event.target.closest('[data-no-swipe]')) {
      const scrollTarget = event.target.closest('.client-superset-pair-rail,.client-entry-scroll') || stage;
      window._clientWorkoutEntryScrollStart = { scrollTarget, x: touch.clientX, y: touch.clientY, scrollLeft: scrollTarget.scrollLeft, scrollTop: scrollTarget.scrollTop };
      _clientSwipeTouchStart = null;
      _clientCircuitGestureStart = null;
      return;
    }
    const control = event.target.closest('input,a,textarea,select,button:not(.client-exercise-photo)');
    if (control && !event.target.closest('.client-superset-pair-rail')) {
      window._clientWorkoutEntryScrollStart = { scrollTarget: stage, y: touch.clientY, scrollTop: stage.scrollTop };
      _clientSwipeTouchStart = null;
      _clientCircuitGestureStart = null;
      return;
    }
    _clientSwipeTouchStart = {
      x: touch.clientX,
      y: touch.clientY,
      startedAt: performance.now()
    };
  }, { passive: true });
  stage.addEventListener('touchmove', event => {
    const entryScroll = window._clientWorkoutEntryScrollStart;
    if (entryScroll) {
      const touch = event.changedTouches[0];
      const horizontal = entryScroll.scrollTarget.classList.contains('client-superset-pair-rail');
      const delta = horizontal ? touch.clientX - entryScroll.x : touch.clientY - entryScroll.y;
      if (Math.abs(delta) > 2) {
        if (horizontal) entryScroll.scrollTarget.scrollLeft = entryScroll.scrollLeft - delta;
        else entryScroll.scrollTarget.scrollTop = entryScroll.scrollTop - delta;
        event.preventDefault();
      }
      return;
    }
    if (!_clientSwipeTouchStart) return;
    const touch = event.changedTouches[0];
    if (_clientCircuitGestureStart) {
      const { center, wheel } = _clientCircuitGestureStart;
      const angle = Math.atan2(touch.clientY - center.y, touch.clientX - center.x) * 180 / Math.PI;
      let delta = angle - _clientCircuitGestureStart.lastAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      _clientCircuitGestureStart.rotation += delta;
      _clientCircuitGestureStart.lastAngle = angle;
      wheel.querySelectorAll('.client-circuit-node').forEach(node => {
        const baseAngle = Number(node.dataset.baseAngle) || 0;
        const offset = Number(node.dataset.nodeIndex) - currentIndex - _clientCircuitGestureStart.rotation / (360 / _clientSwipeWorkout.groups.length);
        const wrappedOffset = ((offset + _clientSwipeWorkout.groups.length / 2) % _clientSwipeWorkout.groups.length + _clientSwipeWorkout.groups.length) % _clientSwipeWorkout.groups.length - _clientSwipeWorkout.groups.length / 2;
        const focus = Math.max(0, 1 - Math.abs(wrappedOffset));
        node.style.setProperty('--node-angle', `${baseAngle + _clientCircuitGestureStart.rotation}deg`);
        node.style.setProperty('--drag-node-size', `${76 + focus * 36}px`);
        const label = node.querySelector('strong');
        const photo = node.querySelector('.client-circuit-node-photo');
        if (label) label.style.fontSize = `${0.56 + focus * 0.2}rem`;
        if (photo) photo.style.height = `${2.3 + focus * 1.5}rem`;
      });
      wheel.classList.add('is-dragging');
      event.preventDefault();
      return;
    }
      const dx = touch.clientX - _clientSwipeTouchStart.x;
      const dy = touch.clientY - _clientSwipeTouchStart.y;
    const group = currentIndex >= 0 ? _clientSwipeWorkout?.groups?.[currentIndex] : null;
    if (group?.type === 'superset' && Math.abs(dx) > Math.abs(dy) * 1.15) {
      const currentCarousel = Number(_clientSwipeWorkout.carouselIndex || 0);
      const targetCarousel = Math.max(0, Math.min(group.items.length - 1, currentCarousel + (dx < 0 ? 1 : -1)));
      if (targetCarousel !== currentCarousel) {
        const progress = Math.min(1, Math.abs(dx) / 130);
        stage.classList.add(dx < 0 ? 'is-dragging-carousel-next' : 'is-dragging-carousel-previous');
        stage.style.setProperty('--client-carousel-swipe-progress', progress.toFixed(3));
        stage.style.setProperty('--client-carousel-swipe-offset', `${dx}px`);
        event.preventDefault();
        return;
      }
    }
    if (Math.abs(dx) > Math.abs(dy) * .8) {
      _clearClientSwipeDrag(stage);
      return;
    }
    if (dy > 0 && currentIndex > -1) {
      event.preventDefault();
      stage.classList.add('is-dragging-previous');
      stage.style.setProperty('--client-swipe-offset', `${dy}px`);
      const livePrevious = stage.parentElement?.querySelector('.client-swipe-live-previous');
      if (livePrevious) {
        livePrevious.classList.add('is-dragging-previous');
        livePrevious.style.setProperty('--client-swipe-offset', `${dy}px`);
      }
      return;
    }
    if (dy >= 0) {
      _clearClientSwipeDrag(stage);
      return;
    }
    event.preventDefault();
    stage.classList.add('is-dragging-next');
    stage.style.setProperty('--client-swipe-offset', `${dy}px`);
    const liveNext = stage.parentElement?.querySelector('.client-swipe-live-next');
    if (liveNext) {
      liveNext.classList.add('is-dragging-next');
      liveNext.style.setProperty('--client-swipe-offset', `${dy}px`);
    }
  }, { passive: false });
  stage.addEventListener('touchend', event => {
    if (window._clientWorkoutEntryScrollStart) {
      window._clientWorkoutEntryScrollStart = null;
      return;
    }
    if (!_clientSwipeTouchStart) return;
    const start = _clientSwipeTouchStart;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const circuitGesture = _clientCircuitGestureStart;
    _clientSwipeTouchStart = null;
    if (circuitGesture) {
      _clientCircuitGestureStart = null;
      if (Math.abs(circuitGesture.rotation) > 20) {
        const delta = circuitGesture.rotation > 0 ? 1 : -1;
        const count = _clientSwipeWorkout.groups.length;
        const nextIndex = (currentIndex + delta + count) % count;
        const step = 360 / count;
        const snapRotation = circuitGesture.rotation - delta * step;
        clientMobileSelectCircuitExercise(nextIndex, delta > 0 ? 'clockwise' : 'counterclockwise', snapRotation);
        window._clientSwipeGestureMoved = true;
        window.setTimeout(() => { window._clientSwipeGestureMoved = false; }, 250);
      } else _clearClientSwipeDrag(stage);
      return;
    }
    const group = currentIndex >= 0 ? _clientSwipeWorkout?.groups?.[currentIndex] : null;
    if (group?.type === 'superset' && Math.abs(dx) > Math.abs(dy) * 1.15) {
      const elapsed = Math.max(1, performance.now() - (start.startedAt || performance.now()));
      const threshold = Math.min(180, Math.max(80, stage.getBoundingClientRect().width * .22));
      const committed = Math.abs(dx) >= threshold || (Math.abs(dx) > 32 && Math.abs(dx) / elapsed >= .65);
      if (committed) {
        _clearClientSwipeDrag(stage);
        window._clientSwipeGestureMoved = true;
        window.setTimeout(() => { window._clientSwipeGestureMoved = false; }, 250);
        clientMobileStepCarousel(dx < 0 ? 1 : -1);
      } else _clientSnapBackCarousel(stage);
      return;
    }
    const elapsed = Math.max(1, performance.now() - (start.startedAt || performance.now()));
    const threshold = Math.min(220, Math.max(110, stage.getBoundingClientRect().height * .26));
    const committed = Math.abs(dy) >= threshold || (Math.abs(dy) > 32 && Math.abs(dy) / elapsed >= .65);
    if (!committed || Math.abs(dx) > Math.abs(dy) * .8) {
      _clientSnapBackSwipe(stage);
      return;
    }
    if (dy < 0 && currentIndex < _clientSwipeWorkout.groups.length) {
      window._clientSwipeGestureMoved = true;
      window.setTimeout(() => { window._clientSwipeGestureMoved = false; }, 250);
      transitionClientSwipeSlide(currentIndex + 1, 'next');
    } else if (dy > 0 && currentIndex > -1) {
      window._clientSwipeGestureMoved = true;
      window.setTimeout(() => { window._clientSwipeGestureMoved = false; }, 250);
      transitionClientSwipeSlide(currentIndex - 1, 'previous');
    } else _clearClientSwipeDrag(stage);
  }, { passive: false });
  stage.addEventListener('touchcancel', () => {
    window._clientWorkoutEntryScrollStart = null;
    _clientSwipeTouchStart = null;
    _clientCircuitGestureStart = null;
    _clearClientSwipeDrag(stage);
  }, { passive: true });
  stage.addEventListener('wheel', event => {
    if (event.target?.closest?.('input,textarea,select')) return;
    if (Math.abs(event.deltaX) > 35 && Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.15) {
      if (_clientSwipeWorkout?.groups?.[currentIndex]?.type === 'superset') {
        event.preventDefault();
        clientMobileStepCarousel(event.deltaX > 0 ? 1 : -1);
      } else if (_clientSwipeWorkout?.isCircuit && currentIndex >= 0) {
        event.preventDefault();
        const count = _clientSwipeWorkout.groups.length;
        const delta = event.deltaX < 0 ? 1 : -1;
        clientMobileSelectCircuitExercise((currentIndex + delta + count) % count, delta > 0 ? 'clockwise' : 'counterclockwise');
      }
      return;
    }
    if (Math.abs(event.deltaY) < 35 || Math.abs(event.deltaY) < Math.abs(event.deltaX) * 1.15) return;
    event.preventDefault();
    const now = Date.now();
    if (now - (window._clientSwipeWheelAt || 0) < 420) return;
    window._clientSwipeWheelAt = now;
    transitionClientSwipeSlide(currentIndex + (event.deltaY < 0 ? 1 : -1), event.deltaY < 0 ? 'next' : 'previous');
  }, { passive: false });
}

function _clearClientSwipeDrag(stage) {
  stage?.classList.remove('is-dragging-next', 'is-dragging-previous', 'is-dragging-carousel-next', 'is-dragging-carousel-previous', 'is-snapping-back-carousel');
  stage?.style.removeProperty('--client-swipe-progress');
  stage?.style.removeProperty('--client-swipe-offset');
  stage?.style.removeProperty('--client-swipe-peek-offset');
  stage?.style.removeProperty('--client-carousel-swipe-progress');
  stage?.style.removeProperty('--client-carousel-swipe-offset');
  const liveNext = stage?.parentElement?.querySelector('.client-swipe-live-next');
  const livePrevious = stage?.parentElement?.querySelector('.client-swipe-live-previous');
  liveNext?.classList.remove('is-dragging-next', 'is-committing');
  liveNext?.style.removeProperty('--client-swipe-offset');
  livePrevious?.classList.remove('is-dragging-previous', 'is-committing');
  livePrevious?.style.removeProperty('--client-swipe-offset');
  const wheel = stage?.querySelector('.client-circuit-wheel');
  wheel?.classList.remove('is-dragging');
  wheel?.style.removeProperty('--circuit-drag-rotation');
  wheel?.querySelectorAll('.client-circuit-node').forEach(node => {
    node.style.setProperty('--node-angle', `${Number(node.dataset.baseAngle) || 0}deg`);
    node.style.setProperty('--drag-node-size', node.classList.contains('is-active') ? '112px' : '76px');
    node.querySelector('.client-circuit-node-photo')?.style.removeProperty('height');
    node.querySelector('strong')?.style.removeProperty('font-size');
  });
}

function _clientSnapBackSwipe(stage) {
  const next = stage?.parentElement?.querySelector('.client-swipe-live-next');
  const previous = stage?.parentElement?.querySelector('.client-swipe-live-previous');
  stage?.classList.remove('is-dragging-next', 'is-dragging-previous');
  stage?.classList.add('is-snapping-back');
  [next, previous].forEach(page => {
    page?.classList.remove('is-dragging-next', 'is-dragging-previous');
    page?.classList.add('is-snapping-back');
    page?.style.setProperty('--client-swipe-offset', '0px');
  });
  stage?.style.setProperty('--client-swipe-offset', '0px');
  window.setTimeout(() => {
    _clearClientSwipeDrag(stage);
    stage?.classList.remove('is-snapping-back');
    next?.classList.remove('is-snapping-back');
    previous?.classList.remove('is-snapping-back');
  }, 240);
}

function _clientSnapBackCarousel(stage) {
  stage?.classList.remove('is-dragging-carousel-next', 'is-dragging-carousel-previous');
  stage?.classList.add('is-snapping-back-carousel');
  stage?.style.setProperty('--client-carousel-swipe-offset', '0px');
  window.setTimeout(() => _clearClientSwipeDrag(stage), 240);
}
function _restoreClientReportCard() {
  const reportCard = document.getElementById('client-report-card');
  const slot = document.getElementById('client-report-slot');
  if (reportCard && slot && !slot.contains(reportCard)) slot.appendChild(reportCard);
}

function transitionClientSwipeSlide(index, direction = 'next') {
  if (!_clientSwipeWorkout || _clientSwipeAnimating) return;
  if (_clientSwipeWorkout.index < 0 && index >= 0 && getClientWorkoutTutorialPreference() &&
      _clientGestureTutorialProgress && !_clientGestureTutorialProgress.complete) {
    if (typeof toast === 'function') toast('Teste les gestes dans le tutoriel, ou passe-le pour cette séance.', 'i');
    return;
  }
  const list = document.getElementById('exercise-list');
  const stage = list?.querySelector('[data-swipe-stage]');
  if (!stage) {
    renderClientSwipeSlide(index, direction);
    return;
  }
  const target = Math.max(-1, Math.min(index, _clientSwipeWorkout.groups.length));
  if (_clientSwipeWorkout.isDesktop) {
    renderClientSwipeSlide(Math.max(0, target), direction, false);
    return;
  }
  const activeGroup = _clientSwipeWorkout.groups[_clientSwipeWorkout.index];
  if (!_clientSwipeWorkout.circuitFinishing && direction === 'next' && target > _clientSwipeWorkout.index && activeGroup?.type === 'superset') {
    const visited = _clientSwipeWorkout.carouselVisited || new Set([Number(_clientSwipeWorkout.carouselIndex || 0)]);
    const missing = activeGroup.items.findIndex((_, itemIndex) => !visited.has(itemIndex));
    if (missing >= 0) {
      clientMobileSelectCarouselItem(missing);
      if (typeof toast === 'function') toast('Superset : regarde et renseigne aussi le deuxième exercice.', 'i');
      return;
    }
  }
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (_clientSwipeWorkout.isCircuit && target >= 0 && target < _clientSwipeWorkout.groups.length &&
      target !== _clientSwipeWorkout.index && _clientSwipeWorkout.circuitSpin) {
    if (reducedMotion) {
      renderClientSwipeSlide(target, direction, false);
      return;
    }
    _clientSwipeAnimating = true;
    window.setTimeout(() => {
      _clientSwipeAnimating = false;
      renderClientSwipeSlide(target, direction, true);
    }, 210);
    return;
  }
  if (reducedMotion) {
    _clearClientSwipeDrag(stage);
    renderClientSwipeSlide(target, direction, false);
    return;
  }
  const livePrevious = direction === 'previous' ? stage.parentElement?.querySelector('.client-swipe-live-previous') : null;
  if (livePrevious && stage.classList.contains('is-dragging-previous')) {
    _clientSwipeAnimating = true;
    stage.classList.remove('is-dragging-previous');
    stage.classList.add('is-committing-previous');
    livePrevious.classList.remove('is-dragging-previous');
    livePrevious.classList.add('is-committing');
    stage.style.setProperty('--client-swipe-offset', `${stage.getBoundingClientRect().height}px`);
    livePrevious.style.setProperty('--client-swipe-offset', '0px');
    window.setTimeout(() => {
      _clientSwipeAnimating = false;
      renderClientSwipeSlide(target, direction, true);
    }, 190);
    return;
  }
  const liveNext = direction === 'next' ? stage.parentElement?.querySelector('.client-swipe-live-next') : null;
  if (liveNext && stage.classList.contains('is-dragging-next')) {
    _clientSwipeAnimating = true;
    stage.classList.remove('is-dragging-next');
    stage.classList.add('is-committing-next');
    liveNext.classList.remove('is-dragging-next');
    liveNext.classList.add('is-committing');
    stage.style.setProperty('--client-swipe-offset', `${-stage.getBoundingClientRect().height}px`);
    liveNext.style.setProperty('--client-swipe-offset', '0px');
    window.setTimeout(() => {
      _clientSwipeAnimating = false;
      renderClientSwipeSlide(target, direction, true);
    }, 190);
    return;
  }
  _clientSwipeAnimating = true;
  _clearClientSwipeDrag(stage);
  stage.classList.add(direction === 'next' ? 'client-page-leave-up' : 'client-page-leave-down');
  window.setTimeout(() => {
    _clientSwipeAnimating = false;
    renderClientSwipeSlide(target, direction, true);
  }, 150);
}

function _renderClientDesktopWorkout(requestedIndex = 0) {
  const list = document.getElementById('exercise-list');
  if (!list || !_clientSwipeWorkout) return;
  const { groups } = _clientSwipeWorkout;
  const cards = [];
  groups.forEach((group, groupIndex) => {
    const items = group.type === 'superset' ? group.items : [{ ex: group.ex, idx: group.idx }];
    items.forEach((item, itemIndex) => {
      const badge = group.type === 'superset'
        ? `<span class="client-desktop-superset-label">SUPERSET · ${String.fromCharCode(65 + itemIndex)} / ${items.length}</span>`
        : `<span class="mobile-eyebrow">EXERCICE ${String(groupIndex + 1).padStart(2, '0')}</span>`;
      cards.push(`<article class="client-desktop-exercise-card" data-desktop-card data-desktop-card-index="${cards.length}" data-workout-group-index="${groupIndex}">
        ${badge}${renderClientMobileExercise(item.ex, item.idx, group.type === 'superset')}
      </article>`);
    });
  });
  const reportIndex = cards.length;
  cards.push(`<article class="client-desktop-exercise-card client-desktop-report-card" data-desktop-card data-desktop-card-index="${reportIndex}" data-workout-group-index="${groups.length}">
    <span class="mobile-eyebrow">RAPPORT FINAL</span><h3>Ressenti et validation</h3><div id="client-desktop-report-mount"></div>
  </article>`);
  const activeGroup = Math.min(groups.length, Math.max(0, Number(requestedIndex) || 0));
  _clientSwipeWorkout.index = activeGroup;
  const completed = Math.min(groups.length, activeGroup + 1);
  const progress = Math.round(completed / groups.length * 100);
  list.innerHTML = `<section class="client-desktop-workout-shell">
    <header class="client-desktop-workout-toolbar">
      <div><span class="mobile-eyebrow">SÉANCE · DÉFILEMENT HORIZONTAL</span><strong>Fais défiler les exercices de gauche à droite</strong></div>
      <div class="client-desktop-workout-controls">
        <button type="button" aria-label="Exercice précédent" onclick="clientDesktopWorkoutStep(-1)">←</button>
        <span id="client-desktop-position">${String(completed).padStart(2, '0')} / ${String(groups.length).padStart(2, '0')}</span>
        <button type="button" aria-label="Exercice suivant" onclick="clientDesktopWorkoutStep(1)">→</button>
      </div>
    </header>
    <div class="client-swipe-progress" role="progressbar" aria-label="Progression de la séance" aria-valuemin="0" aria-valuemax="${groups.length}" aria-valuenow="${completed}">
      <div class="client-swipe-progress-track"><span style="width:${progress}%"></span></div>
    </div>
    <div class="client-desktop-workout-lane" onscroll="clientDesktopWorkoutTrackScroll(this)">${cards.join('')}</div>
  </section>`;
  const reportCard = document.getElementById('client-report-card');
  const reportMount = document.getElementById('client-desktop-report-mount');
  if (reportCard && reportMount) reportMount.appendChild(reportCard);
  const initialCard = cards.findIndex(card => card.includes(`data-workout-group-index="${activeGroup}"`));
  _clientSwipeWorkout.desktopCardIndex = Math.max(0, initialCard);
  document.getElementById('client-detail-view')?.classList.toggle('client-workout-finished', activeGroup >= groups.length);
  if (activeGroup >= groups.length) document.querySelector('.client-desktop-report-card')?.scrollIntoView({ block: 'nearest', inline: 'start' });
}

function clientDesktopWorkoutStep(delta) {
  const lane = document.querySelector('.client-desktop-workout-lane');
  const cards = [...(lane?.querySelectorAll('[data-desktop-card]') || [])];
  if (!cards.length) return;
  const next = Math.max(0, Math.min(cards.length - 1, Number(_clientSwipeWorkout?.desktopCardIndex || 0) + Math.sign(delta)));
  cards[next].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
}

function clientDesktopWorkoutTrackScroll(lane) {
  if (!_clientSwipeWorkout || !lane) return;
  const cards = [...lane.querySelectorAll('[data-desktop-card]')];
  if (!cards.length) return;
  const left = lane.getBoundingClientRect().left;
  let active = cards[0];
  for (const card of cards) {
    if (Math.abs(card.getBoundingClientRect().left - left) < Math.abs(active.getBoundingClientRect().left - left)) active = card;
  }
  _clientSwipeWorkout.desktopCardIndex = Number(active.dataset.desktopCardIndex) || 0;
  const groupIndex = Number(active.dataset.workoutGroupIndex) || 0;
  _clientSwipeWorkout.index = groupIndex;
  const finished = groupIndex >= _clientSwipeWorkout.groups.length;
  document.getElementById('client-detail-view')?.classList.toggle('client-workout-finished', finished);
  const progress = Math.round(Math.min(_clientSwipeWorkout.groups.length, groupIndex + 1) / _clientSwipeWorkout.groups.length * 100);
  const bar = document.querySelector('.client-desktop-workout-shell .client-swipe-progress');
  if (bar) {
    bar.setAttribute('aria-valuenow', String(Math.min(_clientSwipeWorkout.groups.length, groupIndex + 1)));
    const fill = bar.querySelector('.client-swipe-progress-track span');
    if (fill) fill.style.width = `${progress}%`;
  }
  const position = document.getElementById('client-desktop-position');
  if (position) position.textContent = `${String(Math.min(_clientSwipeWorkout.groups.length, groupIndex + 1)).padStart(2, '0')} / ${String(_clientSwipeWorkout.groups.length).padStart(2, '0')}`;
}

function _clientLiveSwipePreviewMarkup(index) {
  const groups = _clientSwipeWorkout?.groups || [];
  if (index >= groups.length) {
    return `<div class="client-swipe-live-next client-live-report-preview" aria-hidden="true" inert>
      <span class="mobile-eyebrow">FIN DE SÉANCE</span><strong>Rapport · RPE et commentaire</strong><small>La page de validation arrive ensuite.</small>
    </div>`;
  }
  const group = groups[index];
  if (!group) return '';
  if (_clientSwipeWorkout.isCircuit) {
    return `<div class="client-swipe-live-next client-live-exercise-preview" aria-hidden="true" inert>${_clientCircuitSlideMarkup(group, index)}</div>`;
  }
  const item = group.type === 'superset' ? group.items[0] : { ex: group.ex, idx: group.idx };
  const exerciseMarkup = _clientMakeInertDuplicateSafe(renderClientMobileExercise(item.ex, item.idx, group.type === 'superset'));
  const supersetRail = group.type === 'superset' ? renderClientSupersetExerciseRail(group.items, 0) : '';
  return `<div class="client-swipe-live-next client-live-exercise-preview" aria-hidden="true" inert>
    <div class="client-swipe-stage-head"><strong>${group.type === 'superset' ? 'Superset' : 'Exercice'} ${index + 1} / ${groups.length}</strong><span class="badge">${h(String(_clientSwipeWorkout.cycleId))} · ${h(String(_clientSwipeWorkout.type))}</span></div>
    ${supersetRail}${exerciseMarkup}
  </div>`;
}

function _clientLivePreviousMarkup(index) {
  if (index >= 0) {
    return _clientLiveSwipePreviewMarkup(index).replace('client-swipe-live-next', 'client-swipe-live-previous');
  }
  const groups = _clientSwipeWorkout?.groups || [];
  const overview = groups.map(group => {
    const items = group.type === 'superset' ? group.items : [{ ex: group.ex, idx: group.idx }];
    return `<div class="client-workout-preview-group">
      ${group.type === 'superset' ? '<span class="client-superset-pill">SUPERSET · PAGE COMMUNE</span>' : ''}
      ${items.map(item => _clientWorkoutPreviewRow(item.ex, item.idx)).join('')}
    </div>`;
  }).join('');
  return `<div class="client-swipe-live-previous client-workout-intro" aria-hidden="true" inert>
    <header class="client-workout-intro-heading"><span class="mobile-eyebrow">APERÇU DE LA SÉANCE</span><h2>${h(String(_clientSwipeWorkout.focus || 'Séance'))}</h2></header>
    <div class="client-workout-preview-list">${overview}</div>
  </div>`;
}

function _clientMountSwipeNeighbor(stage, index, direction) {
  if (!stage || _clientSwipeWorkout?.isDesktop) return;
  const markup = direction === 'previous' ? _clientLivePreviousMarkup(index) : _clientLiveSwipePreviewMarkup(index);
  if (!markup) return;
  stage.insertAdjacentHTML(direction === 'previous' ? 'beforebegin' : 'afterend', markup);
  const neighbor = stage.parentElement?.querySelector(direction === 'previous' ? '.client-swipe-live-previous' : '.client-swipe-live-next');
  if (neighbor) {
    neighbor.style.top = `${stage.offsetTop}px`;
    neighbor.style.setProperty('--client-swipe-stage-height', `${stage.getBoundingClientRect().height}px`);
  }
}

function _clientMakeInertDuplicateSafe(markup) {
  return markup.replace(/\sid=(["'])(.*?)\1/g, ' data-preview-id="$2"');
}

function renderClientSwipeSlide(index, direction = 'next', animate = true) {
  const list = document.getElementById('exercise-list');
  if (!list || !_clientSwipeWorkout) return;
  const { groups, type } = _clientSwipeWorkout;
  const bounded = Math.max(-1, Math.min(index, groups.length));
  if (bounded !== groups.length) _restoreClientReportCard();
  if (bounded === -1) {
    renderClientWorkoutIntro(direction, animate);
    return;
  }
  if (_clientSwipeWorkout.isDesktop) {
    _renderClientDesktopWorkout(bounded);
    return;
  }
  const previousIndex = _clientSwipeWorkout.index;
  if (bounded !== previousIndex) {
    _clientSwipeWorkout.carouselIndex = 0;
    _clientSwipeWorkout.carouselVisited = groups[bounded]?.type === 'superset' ? new Set([0]) : new Set();
  }
  document.getElementById('client-detail-view')?.classList.toggle('client-workout-finished', bounded === groups.length);
  _clientSwipeWorkout.index = bounded;
  const progressStep = bounded === groups.length ? groups.length + 1 : bounded + 1;
  const progress = _clientWorkoutProgressMarkup(progressStep);
  const exitControl = _clientSwipeWorkout.isDesktop
    ? ''
    : '<button type="button" class="client-workout-exit client-stage-exit" onclick="clientMobileReturnToMenu(event)" aria-label="Quitter la séance">Quitter</button>';
  if (bounded === groups.length) {
    list.innerHTML = `${progress}<section class="client-swipe-stage client-swipe-finish ${animate ? 'client-page-enter' : ''}" data-swipe-stage data-swipe-index="${bounded}" data-swipe-direction="${direction}">
      <header class="client-report-page-heading"><div><span class="mobile-eyebrow">SÉANCE TERMINÉE</span><strong>Ressenti et validation</strong><small>Glisse vers le bas pour revoir le dernier exercice.</small></div>${exitControl}</header>
      <div id="client-report-mount"></div>
    </section>`;
    const reportCard = document.getElementById('client-report-card');
    const reportMount = document.getElementById('client-report-mount');
    if (reportCard && reportMount) reportMount.appendChild(reportCard);
    _scrollClientWorkoutToTop();
    const finishStage = list.querySelector('[data-swipe-stage]');
    _clientMountSwipeNeighbor(finishStage, groups.length - 1, 'previous');
    _attachClientSwipeGestures(finishStage, bounded);
    return;
  }
  const group = groups[bounded];
  let cards;
  if (_clientSwipeWorkout.isCircuit) {
    cards = _clientCircuitSlideMarkup(group, bounded);
  } else if (group.type === 'superset') {
    const carouselIndex = Math.max(0, Math.min(group.items.length - 1, Number(_clientSwipeWorkout.carouselIndex || 0)));
    const item = group.items[carouselIndex];
    const directionClass = _clientSwipeWorkout.carouselDirection ? `client-carousel-${_clientSwipeWorkout.carouselDirection}` : '';
    const previousItem = group.items[carouselIndex - 1];
    const peekIndex = Math.min(group.items.length - 1, carouselIndex + 1);
    const peekItem = group.items[peekIndex];
    const carouselPreview = (previewItem, side) => {
      if (!previewItem) return '';
      const preview = _clientMakeInertDuplicateSafe(renderClientMobileExercise(previewItem.ex, previewItem.idx, true));
      return `<aside class="client-superset-drag-peek client-superset-drag-page ${side}" aria-hidden="true" inert>${preview}</aside>`;
    };
    cards = `<section class="client-superset-section" aria-label="Superset · ${group.items.length} exercices">
      ${renderClientSupersetExerciseRail(group.items, carouselIndex)}
      <div class="client-superset-carousel-viewport">
        <div class="client-superset-carousel-item ${directionClass}">${renderClientMobileExercise(item.ex, item.idx, true)}</div>
        ${carouselPreview(previousItem, 'is-previous')}
        ${carouselIndex < group.items.length - 1 ? carouselPreview(peekItem, '') : ''}
        ${carouselIndex === 0 && group.items.length > 1 ? '<span class="client-superset-swipe-hint" aria-hidden="true">→</span>' : ''}
      </div>
      <div class="client-carousel-controls">
        <button type="button" class="btn btn-ghost btn-sm" ${carouselIndex === 0 ? 'disabled' : ''} onclick="clientMobileStepCarousel(-1)" aria-label="Exercice précédent">←</button>
        <span>Glisse à gauche pour saisir B</span>
        <button type="button" class="btn btn-ghost btn-sm" ${carouselIndex === group.items.length - 1 ? 'disabled' : ''} onclick="clientMobileStepCarousel(1)" aria-label="Exercice suivant">→</button>
      </div>
      <div class="client-carousel-dots" aria-hidden="true">${group.items.map((_, i) => `<i class="${i === carouselIndex ? 'is-active' : ''}"></i>`).join('')}</div>
    </section>`;
    _clientSwipeWorkout.carouselDirection = '';
  } else {
    cards = renderClientMobileExercise(group.ex, group.idx, false);
  }
  list.innerHTML = `${progress}<section class="client-swipe-stage ${_clientSwipeWorkout.isCircuit ? 'client-circuit-stage' : ''} ${animate ? 'client-page-enter' : ''}" data-swipe-stage data-swipe-index="${bounded}" data-swipe-direction="${direction}">
    <div class="client-swipe-stage-head"><strong>${group.type === 'superset' ? 'Superset' : 'Exercice'} ${bounded + 1} / ${groups.length}</strong>
      <span class="badge">${h(String(_clientSwipeWorkout.cycleId))} · ${h(type)}</span>${exitControl}</div>
    ${cards}
  </section>`;
  _clientSwipeWorkout.circuitSpin = '';
  _scrollClientWorkoutToTop();
  const stage = list.querySelector('[data-swipe-stage]');
  if (!_clientSwipeWorkout.isDesktop) {
    _clientMountSwipeNeighbor(stage, bounded + 1, 'next');
    _clientMountSwipeNeighbor(stage, bounded - 1, 'previous');
  }
  _attachClientSwipeGestures(stage, bounded);
}

function clientRequestWorkoutFinalization() {
  closeModal('modal-exit-workout');
  if (!_clientSwipeWorkout) return;
  if (_clientSwipeWorkout.isDesktop) {
    renderClientSwipeSlide(_clientSwipeWorkout.groups.length, 'next', false);
    document.querySelector('.client-desktop-report-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
  } else {
    renderClientSwipeSlide(_clientSwipeWorkout.groups.length, 'next', true);
  }
}

function clientLeaveWorkoutUnvalidated() {
  closeModal('modal-exit-workout');
  window._clientWorkoutExitApproved = true;
  closeDetail();
  window._clientWorkoutExitApproved = false;
}

function clientMobileReturnToMenu(event) {
  event?.preventDefault();
  event?.stopPropagation();
  clientMobileCloseSetSheet();
  closeClientExercisePhoto();
  const active = _clientSwipeWorkout && _clientSwipeWorkout.index >= 0 &&
    !document.getElementById('client-detail-view')?.classList.contains('client-workout-finished') &&
    !(currentUser?.isCoach && window._clientAppPreviewMode);
  if (active) {
    openModal('modal-exit-workout');
    return false;
  }
  window._clientWorkoutExitApproved = true;
  if (typeof window.closeDetail === 'function') window.closeDetail();
  else {
    document.getElementById('client-detail-view')?.classList.add('hidden');
    document.getElementById('client-grid-view')?.classList.remove('hidden');
    _clientSwipeWorkout = null;
  }
  return false;
}

function _installClientMobileWrappers() {
  if (!window._clientMobileExitCaptureBound) {
    window._clientMobileExitCaptureBound = true;
    document.addEventListener('click', event => {
      const exitButton = event.target?.closest?.('.client-workout-exit');
      if (!exitButton) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      clientMobileReturnToMenu(event);
    }, true);
  }
  if (!window._clientMobileRpeTouchBound) {
    window._clientMobileRpeTouchBound = true;
    const rpeInput = document.getElementById('rpe-input');
    const markRpe = () => {
      if (_clientSwipeWorkout && !(currentUser?.isCoach && window._clientAppPreviewMode)) _clientWorkoutRpeTouched = true;
    };
    rpeInput?.addEventListener('input', markRpe);
    rpeInput?.addEventListener('pointerdown', markRpe);
    rpeInput?.addEventListener('keydown', markRpe);
  }
  if (typeof window.openConfirmModal === 'function' && !window._clientMobileOpenConfirm) {
    window._clientMobileOpenConfirm = window.openConfirmModal;
    window.openConfirmModal = function (...args) {
      if (_clientSwipeWorkout && !(currentUser?.isCoach && window._clientAppPreviewMode) && !_clientWorkoutRpeTouched) {
        toast('Renseigne ton RPE avant de valider la séance.', 'w');
        return;
      }
      return window._clientMobileOpenConfirm.apply(this, args);
    };
  }
  if (typeof window.handleSess === 'function' && !window._clientMobileHandleSession) {
    window._clientMobileHandleSession = window.handleSess;
    window.handleSess = function (...args) {
      const start = () => window._clientMobileHandleSession.apply(this, args);
      const isClientOrPreview = currentUser && (!currentUser.isCoach || window._clientAppPreviewMode);
      if (isClientOrPreview &&
          typeof getClientWellnessPromptPreference === 'function' && getClientWellnessPromptPreference() &&
          typeof clientOpenPreWorkoutWellness === 'function') {
        clientOpenPreWorkoutWellness(args, start);
        return;
      }
      return start();
    };
  }
  if (typeof window.switchClientTab === 'function' && !window._clientMobileBaseSwitch) {
    window._clientMobileBaseSwitch = window.switchClientTab;
    window.switchClientTab = switchClientMobileTab;
  }
  if (typeof window.renderClientGrid === 'function' && !window._clientMobileRenderClientGrid) {
    window._clientMobileRenderClientGrid = window.renderClientGrid;
    window.renderClientGrid = function (...args) {
      const result = window._clientMobileRenderClientGrid.apply(this, args);
      if (currentUser && (!currentUser.isCoach || window._clientAppPreviewMode)) {
        window.setTimeout(renderClientMobileHome, 0);
      }
      return result;
    };
  }
  if (typeof window.openDetail === 'function' && !window._clientMobileOpenDetail) {
    window._clientMobileOpenDetail = window.openDetail;
    window.openDetail = function (...args) {
      _restoreClientReportCard();
      const result = window._clientMobileOpenDetail.apply(this, args);
      if (currentUser && (!currentUser.isCoach || window._clientAppPreviewMode)) {
        const cycle = currentSess?.macroId && currentSess?.mesoId && typeof getMicroById === 'function'
          ? getMicroById(currentSess.macroId, currentSess.mesoId, currentSess.cycle)
          : clientProgram.find(item => String(item.id) === String(currentSess?.cycle));
        const params = cycle && getSessParams(cycle, currentSess.type);
        const started = params && renderClientSwipeWorkout(params, getSessEx(cycle, currentSess.type));
        if (!started) {
          document.getElementById('view-client')?.classList.remove('client-workout-active');
          document.getElementById('client-detail-view')?.classList.remove('swipe-active', 'client-workout-finished');
          _clientSwipeWorkout = null;
        }
      }
      return result;
    };
  }
  if (typeof window.closeDetail === 'function' && !window._clientMobileCloseDetail) {
    window._clientMobileCloseDetail = window.closeDetail;
    window.closeDetail = function (...args) {
      clientMobileCloseSetSheet();
      closeClientExercisePhoto();
      const workoutInProgress = _clientSwipeWorkout && _clientSwipeWorkout.index >= 0 &&
        !document.getElementById('client-detail-view')?.classList.contains('client-workout-finished');
      if (workoutInProgress && !window._clientWorkoutExitApproved &&
          !(currentUser?.isCoach && window._clientAppPreviewMode)) {
        openModal('modal-exit-workout');
        return;
      }
      window._clientWorkoutExitApproved = false;
      const returnTab = _clientSwipeWorkout?.originTab || 'home';
      _restoreClientReportCard();
      _clientStopCircuitTimer();
      if (window._clientRestTimer?.interval) clearInterval(window._clientRestTimer.interval);
      const result = window._clientMobileCloseDetail.apply(this, args);
      document.getElementById('view-client')?.classList.remove('client-workout-active');
      document.getElementById('client-detail-view')?.classList.remove('swipe-active', 'client-workout-finished');
      closeClientExercisePhoto();
      _clientSwipeWorkout = null;
      _clientSwipeAnimating = false;
      _clientWorkoutRpeTouched = false;
      document.querySelectorAll('[data-client-bottom-tab]').forEach(button => {
        if (button.dataset.clientBottomTab === returnTab) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      });
      if (window.matchMedia?.('(max-width: 760px)').matches) {
        switchClientMobileTab('home');
        window.setTimeout(() => document.getElementById('client-tab-programme')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      }
      return result;
    };
  }
  if (typeof window.savePerfModal === 'function' && !window._clientMobileSavePerfModal) {
    window._clientMobileSavePerfModal = window.savePerfModal;
    window.savePerfModal = function (...args) {
      const slideIndex = _clientSwipeWorkout?.index;
      const exerciseIndex = _perfModalExIdx;
      const result = window._clientMobileSavePerfModal.apply(this, args);
      if (slideIndex != null && document.getElementById('modal-perf')?.classList.contains('hidden')) {
        window.setTimeout(() => {
          if (_clientSwipeWorkout && _clientSwipeWorkout.index === slideIndex) {
            window._clientSetModes ||= {};
            window._clientSetModes[exerciseIndex] = workoutData[exerciseIndex]?.type === 'individual' ? 'individual' : 'same';
            renderClientSwipeSlide(slideIndex, 'next', false);
          }
        }, 0);
      }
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
  if (select) select.value = meal;
  nutritionOpenCaptureSheet(meal);
}

function nutritionOpenCaptureSheet(meal = 'snack') {
  const sheet = document.getElementById('nutrition-capture-sheet');
  const select = document.getElementById('nutrition-meal');
  if (!sheet) return;
  window._nutritionCaptureOpener = document.activeElement;
  if (select) select.value = meal;
  sheet.dataset.meal = meal;
  const label = NUTRITION_MEALS.find(([key]) => key === meal)?.[1] || 'Repas';
  const title = sheet.querySelector('[data-capture-title]');
  if (title) title.textContent = `Ajouter · ${label}`;
  sheet.classList.remove('hidden');
  sheet.setAttribute('aria-hidden', 'false');
  document.body.classList.add('nutrition-capture-open');
  sheet.querySelector('.nutrition-capture-close')?.focus();
}

function nutritionCloseCaptureSheet() {
  const sheet = document.getElementById('nutrition-capture-sheet');
  if (!sheet) return;
  sheet.classList.add('hidden');
  sheet.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('nutrition-capture-open');
  const opener = window._nutritionCaptureOpener;
  window._nutritionCaptureOpener = null;
  if (opener?.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
}

function nutritionSelectCaptureMode(mode) {
  const sheet = document.getElementById('nutrition-capture-sheet');
  const meal = sheet?.dataset.meal || 'snack';
  const select = document.getElementById('nutrition-meal');
  if (select) select.value = meal;
  nutritionCloseCaptureSheet();

  if (mode === 'manual') {
    const details = document.getElementById('nutrition-capture-details');
    if (details) details.open = true;
    details?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('nutrition-food')?.focus({ preventScroll: true });
    return;
  }
  if (mode === 'barcode') {
    const details = document.getElementById('nutrition-capture-details');
    if (details) details.open = true;
    if (typeof nutritionStartBarcodeScanner === 'function') nutritionStartBarcodeScanner();
    return;
  }
  if (mode === 'meal-photo') {
    const details = document.getElementById('nutrition-photo-details');
    if (details) details.open = true;
    window._nutritionMobileAutoAnalyzeNextPhoto = true;
    window.setTimeout(() => { window._nutritionMobileAutoAnalyzeNextPhoto = false; }, 60000);
    document.getElementById('nutrition-meal-photo')?.click();
  }
}

function nutritionAutoAnalyzeMobileMealPhoto() {
  if (!window._nutritionMobileAutoAnalyzeNextPhoto) return;
  window._nutritionMobileAutoAnalyzeNextPhoto = false;
  window.setTimeout(() => nutritionAnalyzeMealPhoto(), 0);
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
  photoDetails.id = 'nutrition-photo-details';
  photoDetails.className = 'nutrition-mobile-details';
  photoDetails.innerHTML = '<summary>Photo du repas · analyse sur cet appareil</summary>';
  photoDetails.appendChild(photoCard);
  entriesCard.classList.add('nutrition-logged-meals');
  dayView.append(summary, meals, score, entriesCard, captureDetails, photoDetails);
  const captureSheet = document.createElement('div');
  captureSheet.id = 'nutrition-capture-sheet';
  captureSheet.className = 'nutrition-capture-sheet hidden';
  captureSheet.setAttribute('role', 'dialog');
  captureSheet.setAttribute('aria-modal', 'true');
  captureSheet.setAttribute('aria-hidden', 'true');
  captureSheet.setAttribute('aria-labelledby', 'nutrition-capture-title');
  captureSheet.setAttribute('onclick', 'if(event.target===this)nutritionCloseCaptureSheet()');
  captureSheet.addEventListener('keydown', event => {
    if (event.key === 'Escape') nutritionCloseCaptureSheet();
  });
  captureSheet.innerHTML = `<div class="nutrition-capture-panel">
    <div class="nutrition-capture-grabber" aria-hidden="true"></div>
    <header class="nutrition-capture-heading">
      <div><span class="mobile-eyebrow">AJOUT RAPIDE</span><h2 id="nutrition-capture-title" data-capture-title>Ajouter un repas</h2><p>Choisis une capture. Tu vérifieras les informations avant l’enregistrement.</p></div>
      <button type="button" class="nutrition-capture-close" aria-label="Fermer" onclick="nutritionCloseCaptureSheet()">×</button>
    </header>
    <button type="button" class="nutrition-capture-choice" onclick="nutritionSelectCaptureMode('barcode')">
      <span class="nutrition-capture-choice-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5v14M7 5v14m3-14v14m4-14v14m3-14v14m3-14v14"/></svg></span>
      <span><strong>Scanner un code-barres</strong><small>Ouvre l’appareil photo pour lire l’étiquette du produit.</small></span><span aria-hidden="true">›</span>
    </button>
    <button type="button" class="nutrition-capture-choice" onclick="nutritionSelectCaptureMode('meal-photo')">
      <span class="nutrition-capture-choice-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7.5h3l1.4-2h7.2l1.4 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span>
      <span><strong>Photographier mon repas</strong><small>L’analyse reste sur cet appareil. Vérifie les aliments et les portions.</small></span><span aria-hidden="true">›</span>
    </button>
    <button type="button" class="nutrition-capture-manual" onclick="nutritionSelectCaptureMode('manual')">Saisie manuelle</button>
  </div>`;
  outer.replaceChildren(nav, dayView, statsView, progressView, recipesView, captureSheet);
  document.getElementById('nutrition-meal-photo')?.addEventListener('change', nutritionAutoAnalyzeMobileMealPhoto);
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
