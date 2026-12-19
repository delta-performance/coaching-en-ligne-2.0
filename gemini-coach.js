const GEMINI_ALLOWED_BLOCKS = new Set(['warmup', 'strength', 'accessory', 'metcon', 'mobility', 'custom']);
const GEMINI_ALLOWED_FORMATS = new Set(['standard', 'for-time', 'amrap', 'emom', 'tabata', 'rft', 'for-load']);

function geminiEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function ensureGeminiSessionModal() {
  if (document.getElementById('modal-gemini-session')) return;
  const modal = document.createElement('div');
  modal.id = 'modal-gemini-session';
  modal.className = 'modal-bg hidden';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'gemini-session-title');
  modal.innerHTML = `
    <section class="card" style="padding:1.4rem;max-width:720px;width:min(100%,720px);max-height:92vh;overflow:auto" onclick="event.stopPropagation()">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem">
        <div><span class="musculation-eyebrow">ASSISTANT DE PROGRAMMATION</span><h3 id="gemini-session-title" style="margin:.2rem 0 1rem;font-size:1.5rem;font-weight:900;font-style:italic;text-transform:uppercase">Générer un programme</h3></div>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeGeminiSessionModal()" aria-label="Fermer">Fermer ×</button>
      </div>
      <div style="padding:.8rem;border:1px solid rgba(66,133,244,.28);border-radius:.7rem;background:rgba(66,133,244,.07);font-size:.7rem;line-height:1.5;color:var(--muted);margin-bottom:1rem">
        Le contexte envoyé est limité aux objectifs, habitudes, matériel, séances programmées et RPE récents. Le nom, les coordonnées, la date de naissance et les notes privées du profil ne sont pas transmis. Avec le quota gratuit Gemini, Google peut utiliser les requêtes pour améliorer ses produits : ne saisis pas de donnée médicale ou identifiable dans les champs d’habitudes.
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin-bottom:.7rem">
        <span id="gemini-key-status" role="status" style="flex:1;font-size:.7rem;color:var(--muted)">Vérification de la clé…</span>
        <button id="gemini-key-toggle" type="button" class="btn btn-ghost btn-sm" onclick="toggleGeminiKeyForm()">Configurer la clé</button>
      </div>
      <div id="gemini-key-form" class="hidden" style="padding:.8rem;border:1px solid var(--border);border-radius:.7rem;margin-bottom:1rem">
        <label for="gemini-api-key" style="display:block;font-size:.66rem;color:var(--muted);margin-bottom:.4rem">Clé Gemini API (stockée chiffrée sur cet ordinateur)</label>
        <div style="display:flex;gap:.45rem;flex-wrap:wrap">
          <input id="gemini-api-key" class="inp" type="password" autocomplete="off" spellcheck="false" placeholder="Colle ta clé Google AI Studio" style="flex:1;min-width:220px">
          <button type="button" class="btn btn-gold btn-sm" onclick="saveGeminiApiKey()">Enregistrer</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="removeGeminiApiKey()">Supprimer</button>
        </div>
        <small style="display:block;margin-top:.4rem;color:var(--muted)">La clé n’est jamais envoyée au JavaScript de la page ni sauvegardée dans Firestore.</small>
      </div>
      <div id="gemini-equipment-panel" style="margin-bottom:1rem"></div>
      <label for="gemini-generation-type" style="display:block;font-size:.66rem;color:var(--muted);margin-bottom:.35rem">Que veux-tu générer ?</label>
      <select id="gemini-generation-type" class="inp" onchange="renderGeminiGenerationFields()" style="margin-bottom:.8rem">
        <option value="session">Une séance à ajouter à un microcycle</option>
        <option value="microcycle">Un microcycle (une semaine)</option>
        <option value="mesocycle">Un mésocycle (plusieurs semaines)</option>
        <option value="macrocycle">Un macrocycle (plusieurs mésocycles)</option>
      </select>
      <div id="gemini-generation-target-wrap" style="margin-bottom:.8rem">
        <label id="gemini-generation-target-label" for="gemini-generation-target" style="display:block;font-size:.66rem;color:var(--muted);margin-bottom:.35rem">Ajouter dans le microcycle</label>
        <select id="gemini-generation-target" class="inp"></select>
      </div>
      <div id="gemini-generation-config" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.6rem;margin-bottom:.8rem"></div>
      <label for="gemini-session-focus" style="display:block;font-size:.66rem;color:var(--muted);margin-bottom:.4rem">Consigne complémentaire (facultatif)</label>
      <textarea id="gemini-session-focus" class="inp" rows="3" maxlength="1200" placeholder="Ex. travail force, priorité au haut du corps, rester cohérent avec le cycle précédent..."></textarea>
      <div id="gemini-session-status" role="status" aria-live="polite" style="min-height:1.3rem;margin:.65rem 0;font-size:.7rem;color:var(--muted)"></div>
      <div id="gemini-session-preview" style="margin:.5rem 0"></div>
      <div style="display:flex;justify-content:flex-end;gap:.5rem;flex-wrap:wrap;margin-top:1rem">
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeGeminiSessionModal()">Annuler</button>
        <button id="gemini-generate-button" type="button" class="btn btn-gold btn-sm" onclick="generateGeminiSession()">Générer un aperçu</button>
        <button id="gemini-apply-button" type="button" class="btn btn-primary btn-sm hidden" onclick="applyGeminiSession()">Ajouter au programme sans écraser</button>
      </div>
    </section>`;
  modal.addEventListener('click', event => {
    if (event.target === modal) closeGeminiSessionModal();
  });
  document.body.appendChild(modal);
}

function setGeminiStatus(message, isError = false) {
  const element = document.getElementById('gemini-session-status');
  if (!element) return;
  element.textContent = message;
  element.style.color = isError ? 'var(--danger)' : 'var(--muted)';
}

async function refreshGeminiKeyStatus() {
  const status = document.getElementById('gemini-key-status');
  const toggle = document.getElementById('gemini-key-toggle');
  const generate = document.getElementById('gemini-generate-button');
  if (!window.deltaGemini) {
    if (status) status.textContent = 'Disponible uniquement dans l’application bureau DELTA.';
    if (toggle) toggle.disabled = true;
    if (generate) generate.disabled = true;
    return;
  }
  try {
    const result = await window.deltaGemini.keyStatus();
    if (!result.available) {
      status.textContent = 'Le stockage sécurisé des clés est indisponible sur cet appareil.';
      if (toggle) toggle.disabled = true;
      if (generate) generate.disabled = true;
      return;
    }
    status.textContent = result.configured ? 'Clé Gemini configurée sur cet ordinateur.' : 'Clé Gemini non configurée.';
    if (generate) generate.disabled = !result.configured;
  } catch (error) {
    status.textContent = error.message || 'Impossible de vérifier la configuration Gemini.';
  }
}

function renderGeminiGenerationFields() {
  const type = document.getElementById('gemini-generation-type')?.value || 'session';
  const targetWrap = document.getElementById('gemini-generation-target-wrap');
  const targetLabel = document.getElementById('gemini-generation-target-label');
  const target = document.getElementById('gemini-generation-target');
  const config = document.getElementById('gemini-generation-config');
  if (!targetWrap || !targetLabel || !target || !config) return;

  const macros = typeof getAllMacros === 'function' ? getAllMacros() : [];
  const options = [];
  if (type === 'session' || type === 'microcycle') {
    macros.forEach(macro => (macro.mesos || []).forEach(meso => {
      if (type === 'microcycle') {
        options.push({
          value: `${macro.id}:${meso.id}`,
          label: `${macro.name || `Macro ${macro.id}`} · ${meso.name || `Méso ${meso.id}`}`
        });
      } else {
        (meso.micros || []).forEach(micro => options.push({
          value: `${macro.id}:${meso.id}:${micro.id}`,
          label: `${macro.name || `Macro ${macro.id}`} · ${meso.name || `Méso ${meso.id}`} · ${micro.focus || `Micro ${micro.id}`}`
        }));
      }
    }));
  } else if (type === 'mesocycle') {
    macros.forEach(macro => options.push({
      value: String(macro.id),
      label: macro.name || `Macrocycle ${macro.id}`
    }));
  }
  targetWrap.classList.toggle('hidden', type === 'macrocycle');
  targetLabel.textContent = type === 'session'
    ? 'Ajouter la nouvelle séance dans'
    : type === 'microcycle'
      ? 'Ajouter le nouveau microcycle dans'
      : 'Ajouter le nouveau mésocycle dans';
  const preferredTarget = type === 'session'
    ? `${window._hierarchy?.currentMacro ?? ''}:${window._hierarchy?.currentMeso ?? ''}:${window._hierarchy?.currentMicro ?? ''}`
    : type === 'microcycle'
      ? `${window._hierarchy?.currentMacro ?? ''}:${window._hierarchy?.currentMeso ?? ''}`
      : String(window._hierarchy?.currentMacro ?? '');
  target.innerHTML = options.length
    ? options.map(option => `<option value="${geminiEscape(option.value)}" ${option.value === preferredTarget ? 'selected' : ''}>${geminiEscape(option.label)}</option>`).join('')
    : '<option value="">Aucun emplacement disponible — crée d’abord le parent requis</option>';

  const field = (id, label, value, min, max) => `<label style="font-size:.64rem;color:var(--muted)">${label}
    <input id="${id}" class="inp" type="number" min="${min}" max="${max}" step="1" value="${value}" style="margin-top:.25rem">
  </label>`;
  if (type === 'microcycle') {
    config.innerHTML = field('gemini-sessions-per-week', 'Séances dans le microcycle', 3, 1, 7);
  } else if (type === 'mesocycle') {
    config.innerHTML = field('gemini-weeks', 'Nombre de semaines', 4, 1, 12) +
      field('gemini-sessions-per-week', 'Séances par semaine', 3, 1, 6);
  } else if (type === 'macrocycle') {
    config.innerHTML = field('gemini-weeks', 'Durée totale (semaines)', 12, 2, 24) +
      field('gemini-mesocycles', 'Nombre de mésocycles', 3, 1, 6) +
      field('gemini-sessions-per-week', 'Séances par semaine', 3, 1, 6);
  } else {
    config.innerHTML = '<p style="font-size:.65rem;color:var(--muted);margin:0">La séance sera ajoutée comme nouvelle séance libre dans le microcycle choisi.</p>';
  }
}

function openGeminiSessionModal() {
  if (!currentClient || !currentUser?.isCoach) {
    toast('Sélectionne un client dans ton espace coach.', 'w');
    return;
  }
  ensureGeminiSessionModal();
  document.getElementById('gemini-session-preview').innerHTML = '';
  document.getElementById('gemini-apply-button').classList.add('hidden');
  document.getElementById('gemini-session-focus').value = '';
  document.getElementById('gemini-generation-type').value = 'session';
  renderGeminiGenerationFields();
  setGeminiStatus('');
  document.getElementById('modal-gemini-session').classList.remove('hidden');
  refreshGeminiKeyStatus();
  loadClientEquipment(currentClient.id, true).then(() => {
    renderClientEquipmentPanel('gemini-equipment-panel', currentClient.id, true);
  });
}

function closeGeminiSessionModal() {
  document.getElementById('modal-gemini-session')?.classList.add('hidden');
}

function toggleGeminiKeyForm() {
  const form = document.getElementById('gemini-key-form');
  if (!form) return;
  form.classList.toggle('hidden');
  if (!form.classList.contains('hidden')) document.getElementById('gemini-api-key')?.focus();
}

async function saveGeminiApiKey() {
  const input = document.getElementById('gemini-api-key');
  const key = input?.value.trim();
  if (!key) {
    setGeminiStatus('Colle d’abord ta clé Gemini API.', true);
    return;
  }
  try {
    await window.deltaGemini.saveKey(key);
    input.value = '';
    document.getElementById('gemini-key-form')?.classList.add('hidden');
    setGeminiStatus('Clé enregistrée et chiffrée sur cet ordinateur.');
    await refreshGeminiKeyStatus();
  } catch (error) {
    setGeminiStatus(error.message || 'Impossible d’enregistrer la clé.', true);
  }
}

async function removeGeminiApiKey() {
  if (!window.confirm('Supprimer la clé Gemini stockée sur cet ordinateur ?')) return;
  try {
    await window.deltaGemini.deleteKey();
    document.getElementById('gemini-api-key').value = '';
    setGeminiStatus('Clé supprimée.');
    await refreshGeminiKeyStatus();
  } catch (error) {
    setGeminiStatus(error.message || 'Impossible de supprimer la clé.', true);
  }
}

function geminiSessionSummary(session) {
  return `<div class="card" style="padding:.9rem">
    <strong style="font-size:.8rem">${geminiEscape(session.comment || 'Proposition de séance')}</strong>
    <p style="font-size:.66rem;color:var(--muted);margin:.35rem 0">${geminiEscape(session.mode)} · ${geminiEscape(session.workoutFormat)} · ${session.exercises.length} mouvements</p>
    ${session.blocks.map((block, index) => {
      const exercises = session.exercises.filter(exercise => exercise.blockId === block.id);
      return `<div style="margin-top:.65rem"><strong style="font-size:.7rem">${geminiEscape(block.name)}</strong>
        <ul style="margin:.3rem 0 0;padding-left:1.2rem;font-size:.68rem;color:var(--muted)">
          ${exercises.map(exercise => `<li>${geminiEscape(exercise.name)} — ${geminiEscape(exercise.sets)} × ${geminiEscape(exercise.reps)}${exercise.rpeTarget ? ` · RPE ${geminiEscape(exercise.rpeTarget)}` : ''}</li>`).join('')}
        </ul>
      </div>`;
    }).join('')}
  </div>`;
}

function buildGeminiTrainingContext() {
  const client = currentClient;
  const equipment = window._clientEquipmentCache?.[String(client?.id)] || { status: 'unknown', items: [] };
  const macros = typeof getAllMacros === 'function' ? getAllMacros() : (window.clientProgramHierarchy?.macros || []);
  const sessionByLogKey = new Map();
  const planned = [];
  (macros || []).forEach(macro => (macro.mesos || []).forEach(meso => (meso.micros || []).forEach(micro => {
    Object.entries(micro.sessions || {}).forEach(([letter, session]) => {
      const exerciseNames = (session.exercises || []).map(exercise => typeof exercise === 'string'
        ? exercise
        : exercise?.name || exercise?.exercise || exercise?.exo || '').filter(Boolean).slice(0, 16);
      const compact = {
        focus: micro.focus || meso.focus || macro.focus || '',
        session: letter,
        format: session.workoutFormat || session.mode || 'standard',
        exercises: exerciseNames
      };
      sessionByLogKey.set(`${macro.id}-${meso.id}-${micro.id}-${letter}`, compact);
      sessionByLogKey.set(`${micro.id}-${letter}`, compact);
      planned.push(compact);
    });
  })));

  const recentWorkouts = Object.entries(clientLogs || {})
    .map(([key, log]) => ({ key: log.id || key, log }))
    .sort((a, b) => new Date(b.log.timestamp || 0) - new Date(a.log.timestamp || 0))
    .slice(0, 12)
    .map(({ key, log }) => ({
      date: log.timestamp ? new Date(log.timestamp).toISOString().slice(0, 10) : '',
      rpe: Number.isFinite(Number(log.rpe)) ? Number(log.rpe) : null,
      workout: sessionByLogKey.get(key) || null
    }));

  const allowedExercises = (window.exerciseDb || [])
    .map(exercise => typeof exercise === 'string' ? exercise : exercise?.name || exercise?.exercise || '')
    .filter(Boolean)
    .slice(0, 120);

  return {
    goal: String(client?.objectif || '').slice(0, 600),
    goalType: client?.goalType === 'poids' ? 'poids corporel' : 'performance',
    usualWeeklySessions: client?.aiTrainingDays || null,
    usualSessionMinutes: client?.aiSessionMinutes || null,
    equipmentStatus: equipment.status,
    availableEquipment: equipment.status === 'has' ? equipment.items.map(item => item.name) : [],
    trainingHabits: String(client?.aiTrainingHabits || '').slice(0, 1600),
    recentWorkouts,
    currentProgram: planned.slice(-16),
    allowedExerciseNames: allowedExercises
  };
}

function normalizeGeminiSession(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.exercises) || !raw.exercises.length) {
    throw new Error('La proposition ne contient pas de mouvements valides.');
  }
  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks.slice(0, 12) : [];
  const blocks = rawBlocks.length ? rawBlocks.map((block, index) => ({
    id: `gemini_${Date.now()}_${index}`,
    kind: GEMINI_ALLOWED_BLOCKS.has(block?.kind) ? block.kind : 'strength',
    name: String(block?.name || `Bloc ${index + 1}`).slice(0, 100),
    comment: String(block?.comment || '').slice(0, 500),
    optional: !!block?.optional
  })) : [{
    id: `gemini_${Date.now()}_0`,
    kind: 'strength',
    name: 'Bloc principal',
    comment: '',
    optional: false
  }];

  const exercises = raw.exercises.slice(0, 20).map((exercise, index) => {
    const blockIndex = Number.isInteger(Number(exercise?.blockIndex))
      ? Math.min(blocks.length - 1, Math.max(0, Number(exercise.blockIndex)))
      : 0;
    return {
      name: String(exercise?.name || '').trim().slice(0, 120) || `Mouvement ${index + 1}`,
      desc: String(exercise?.desc || '').slice(0, 500),
      video: '',
      photo: '',
      reps: String(exercise?.reps || '8-10').slice(0, 40),
      tst: String(exercise?.tst || '').slice(0, 40),
      sets: String(exercise?.sets || '3').slice(0, 20),
      restSet: String(exercise?.restSet || raw.rest || '90s').slice(0, 40),
      restEx: String(exercise?.restEx || '').slice(0, 40),
      rpeTarget: String(exercise?.rpeTarget || '').slice(0, 20),
      comment: String(exercise?.comment || '').slice(0, 500),
      superset: !!exercise?.superset,
      exType: 'musculaire',
      blockId: blocks[blockIndex].id
    };
  }).filter(exercise => exercise.name);
  if (!exercises.length) throw new Error('La proposition ne contient aucun mouvement exploitable.');

  const configKeys = ['timeCap', 'durationMinutes', 'rounds', 'intervals', 'cycleMinutes', 'workSeconds', 'restSeconds', 'attempts'];
  const workoutConfig = Object.fromEntries(configKeys.map(key => [
    key,
    String(raw.workoutConfig?.[key] ?? '').slice(0, 20)
  ]));
  return {
    type: 'physical',
    mode: raw.mode === 'circuit' ? 'circuit' : 'classic',
    workoutFormat: GEMINI_ALLOWED_FORMATS.has(raw.workoutFormat) ? raw.workoutFormat : 'standard',
    workoutConfig,
    rest: String(raw.rest || '90s').slice(0, 40),
    tours: String(raw.tours || '3').slice(0, 20),
    comment: String(raw.comment || 'Séance proposée par Gemini — à valider par le coach.').slice(0, 500),
    blocks,
    exercises
  };
}

function normalizeGeminiProgram(raw, type, config) {
  const normalizeSessions = (sessions, expectedCount) => {
    if (!Array.isArray(sessions) || sessions.length !== expectedCount) {
      throw new Error(`Gemini n’a pas renvoyé les ${expectedCount} séances demandées. Réessaie avec un programme plus court.`);
    }
    return sessions.map(normalizeGeminiSession);
  };
  const normalizeMicro = (micro, weekIndex) => ({
    focus: String(micro?.focus || `Semaine ${weekIndex}`).slice(0, 120),
    weekIndex,
    durationWeeks: 1,
    sessionsPerWeek: config.sessionsPerWeek || 1,
    sessions: normalizeSessions(micro?.sessions, config.sessionsPerWeek || 1)
  });

  if (type === 'session') return normalizeGeminiSession(raw);
  if (type === 'microcycle') return {
    focus: String(raw?.focus || 'Microcycle généré').slice(0, 120),
    weeks: 1,
    micros: [normalizeMicro({ ...raw, focus: raw?.focus || 'Semaine 1' }, 1)]
  };
  if (type === 'mesocycle') {
    if (!Array.isArray(raw?.micros) || raw.micros.length !== config.weeks) {
      throw new Error(`Gemini n’a pas renvoyé les ${config.weeks} semaines demandées.`);
    }
    return {
      name: String(raw.name || 'Nouveau mésocycle').slice(0, 120),
      focus: String(raw.focus || '').slice(0, 300),
      weeks: config.weeks,
      micros: raw.micros.map((micro, index) => normalizeMicro(micro, index + 1))
    };
  }
  if (type === 'macrocycle') {
    if (!Array.isArray(raw?.mesocycles) || raw.mesocycles.length !== config.mesocycles) {
      throw new Error(`Gemini n’a pas renvoyé les ${config.mesocycles} mésocycles demandés.`);
    }
    let weekIndex = 0;
    const mesocycles = raw.mesocycles.map((meso, mesoIndex) => {
      const weeks = config.weekDistribution[mesoIndex];
      if (!Array.isArray(meso?.micros) || meso.micros.length !== weeks) {
        throw new Error(`Le mésocycle ${mesoIndex + 1} ne contient pas les ${weeks} microcycles prévus.`);
      }
      const micros = meso.micros.map(micro => normalizeMicro(micro, ++weekIndex));
      return {
        name: String(meso.name || `Mésocycle ${mesoIndex + 1}`).slice(0, 120),
        focus: String(meso.focus || '').slice(0, 300),
        weeks,
        micros
      };
    });
    return {
      name: String(raw.name || 'Nouveau macrocycle').slice(0, 120),
      focus: String(raw.focus || '').slice(0, 300),
      weeks: config.weeks,
      mesocycles
    };
  }
  throw new Error('Type de programme inconnu.');
}

function geminiProgramSessions(draft) {
  const result = [];
  const addMicro = (micro, prefix) => (micro.micros || []).forEach((week, weekIndex) => {
    (week.sessions || []).forEach((session, sessionIndex) => {
      result.push({ label: `${prefix} · semaine ${week.weekIndex || weekIndex + 1} · séance ${sessionIndex + 1}`, session });
    });
  });
  if (draft.type === 'session') return [{ label: 'Nouvelle séance', session: draft.payload }];
  if (draft.type === 'microcycle') addMicro(draft.payload, draft.payload.focus);
  if (draft.type === 'mesocycle') addMicro(draft.payload, draft.payload.name);
  if (draft.type === 'macrocycle') {
    (draft.payload.mesocycles || []).forEach(meso => addMicro(meso, meso.name));
  }
  return result;
}

function geminiProgramSummary(draft) {
  const payload = draft.payload;
  const title = draft.type === 'session' ? 'Nouvelle séance'
    : draft.type === 'microcycle' ? `Microcycle · ${payload.focus}`
      : `${draft.type === 'mesocycle' ? 'Mésocycle' : 'Macrocycle'} · ${payload.name}`;
  const sessions = geminiProgramSessions(draft);
  const totalWeeks = draft.type === 'session' ? 1 : draft.type === 'microcycle' ? 1 : payload.weeks;
  const sessionRows = sessions.map(({ label, session }) => `<details style="margin-top:.45rem;border:1px solid var(--border);border-radius:.55rem;padding:.45rem .6rem">
    <summary style="cursor:pointer;font-size:.68rem;font-weight:800">${geminiEscape(label)} · ${session.exercises.length} mouvements</summary>
    <ul style="margin:.35rem 0 0;padding-left:1.1rem;font-size:.64rem;color:var(--muted)">
      ${session.exercises.map(exercise => `<li>${geminiEscape(exercise.name)} — ${geminiEscape(exercise.sets)} × ${geminiEscape(exercise.reps)}</li>`).join('')}
    </ul>
  </details>`).join('');
  return `<div class="card" style="padding:.9rem">
    <strong style="font-size:.82rem">${geminiEscape(title)}</strong>
    <p style="font-size:.66rem;color:var(--muted);margin:.35rem 0">${totalWeeks} semaine${totalWeeks === 1 ? '' : 's'} · ${sessions.length} séance${sessions.length === 1 ? '' : 's'} détaillée${sessions.length === 1 ? '' : 's'}</p>
    ${draft.type === 'macrocycle' ? `<p style="font-size:.66rem;color:var(--muted)">Mésocycles : ${payload.mesocycles.map(meso => geminiEscape(`${meso.name} (${meso.weeks} sem.)`)).join(' · ')}</p>` : ''}
    ${sessionRows}
  </div>`;
}

async function generateGeminiSession() {
  if (!window.deltaGemini) {
    setGeminiStatus('La génération Gemini nécessite l’application bureau DELTA.', true);
    return;
  }
  const button = document.getElementById('gemini-generate-button');
  button.disabled = true;
  document.getElementById('gemini-apply-button').classList.add('hidden');
  document.getElementById('gemini-session-preview').innerHTML = '';
  setGeminiStatus('Vérification du matériel et du contexte client…');
  try {
    const equipment = await loadClientEquipment(currentClient.id, true);
    renderClientEquipmentPanel('gemini-equipment-panel', currentClient.id, true);
    if (equipment.status === 'unknown') {
      throw new Error('Indique d’abord si le client a du matériel ou non.');
    }
    if (equipment.status === 'has' && !equipment.items.length) {
      throw new Error('Le client a indiqué avoir du matériel : ajoute au moins un équipement avant de générer.');
    }
    const type = document.getElementById('gemini-generation-type').value;
    const targetValue = document.getElementById('gemini-generation-target').value;
    if (type !== 'macrocycle' && !targetValue) {
      throw new Error('Choisis d’abord où ajouter le nouveau contenu.');
    }
    const readConfigInt = (id, fallback, min, max) => {
      const value = Number(document.getElementById(id)?.value ?? fallback);
      if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`Vérifie le paramètre « ${id === 'gemini-weeks' ? 'semaines' : id === 'gemini-mesocycles' ? 'mésocycles' : 'séances par semaine'} » (${min}–${max}).`);
      }
      return value;
    };
    const config = { sessionsPerWeek: 1, weeks: 1, mesocycles: 1 };
    if (type === 'microcycle') config.sessionsPerWeek = readConfigInt('gemini-sessions-per-week', 3, 1, 7);
    if (type === 'mesocycle') {
      config.weeks = readConfigInt('gemini-weeks', 4, 1, 12);
      config.sessionsPerWeek = readConfigInt('gemini-sessions-per-week', 3, 1, 6);
    }
    if (type === 'macrocycle') {
      config.weeks = readConfigInt('gemini-weeks', 12, 2, 24);
      config.mesocycles = readConfigInt('gemini-mesocycles', 3, 1, 6);
      config.sessionsPerWeek = readConfigInt('gemini-sessions-per-week', 3, 1, 6);
    }
    if (type === 'mesocycle' && config.weeks * config.sessionsPerWeek > 24) {
      throw new Error('Limite de 24 séances par génération de mésocycle. Réduis les semaines ou les séances par semaine.');
    }
    if (type === 'macrocycle' && config.weeks * config.sessionsPerWeek > 36) {
      throw new Error('Limite de 36 séances détaillées par génération de macrocycle. Réduis les semaines ou les séances par semaine.');
    }
    if (type === 'macrocycle' && config.mesocycles > config.weeks) {
      throw new Error('Le nombre de mésocycles ne peut pas dépasser le nombre de semaines.');
    }
    const context = buildGeminiTrainingContext();
    if (context.equipmentStatus === 'unknown') throw new Error('Indique d’abord si le client a du matériel ou non.');
    setGeminiStatus('Gemini prépare une proposition structurée avec le programme et l’historique…');
    const raw = await window.deltaGemini.generateProgram({
      type,
      config,
      focus: document.getElementById('gemini-session-focus')?.value || '',
      context
    });
    const weekDistribution = type === 'macrocycle'
      ? Array.from({ length: config.mesocycles }, (_, index) => Math.floor(config.weeks / config.mesocycles) + (index < config.weeks % config.mesocycles ? 1 : 0))
      : [];
    const normalizedConfig = { ...config, weekDistribution };
    const payload = normalizeGeminiProgram(raw, type, normalizedConfig);
    window._geminiProgramDraft = { type, payload, config: normalizedConfig, targetValue };
    document.getElementById('gemini-session-preview').innerHTML = geminiProgramSummary(window._geminiProgramDraft);
    document.getElementById('gemini-apply-button').classList.remove('hidden');
    setGeminiStatus('Aperçu prêt. L’ajout créera de nouveaux éléments et conservera tout le programme déjà enregistré.');
  } catch (error) {
    setGeminiStatus(error.message || 'La génération a échoué.', true);
  } finally {
    button.disabled = false;
  }
}

function createSessionsObject(sessions) {
  const sessionMap = {};
  const active = [];
  sessions.forEach(session => {
    let letter = 'A';
    while (Object.prototype.hasOwnProperty.call(sessionMap, letter)) letter = String.fromCharCode(letter.charCodeAt(0) + 1);
    sessionMap[letter] = JSON.parse(JSON.stringify(session));
    active.push(letter);
  });
  return { sessions: sessionMap, sessions_active: active };
}

function nextSessionLetter(micro) {
  const used = new Set([
    ...(micro.sessions_active || []),
    ...Object.keys(micro.sessions || {})
  ].map(String));
  for (let code = 65; code <= 90; code += 1) {
    const letter = String.fromCharCode(code);
    if (!used.has(letter)) return letter;
  }
  let suffix = 1;
  while (used.has(`S${suffix}`)) suffix += 1;
  return `S${suffix}`;
}

function makeGeneratedMicro(microDraft, index = 0) {
  const sessions = createSessionsObject(microDraft.sessions);
  return {
    id: index + 1,
    focus: microDraft.focus,
    weekIndex: microDraft.weekIndex || 1,
    durationWeeks: 1,
    sessionsPerWeek: microDraft.sessionsPerWeek || microDraft.sessions.length,
    sessions: sessions.sessions,
    sessions_active: sessions.sessions_active,
    archived: false
  };
}

async function applyGeminiSession() {
  const draft = window._geminiProgramDraft;
  if (!draft) return;
  const original = window.clientProgramHierarchy;
  const backup = JSON.parse(JSON.stringify(original || { macros: [] }));
  const previousClient = currentClient;
  let convertedSharedProgram = false;
  try {
    if (currentClient?.programMode === 'generic') {
      if (!window.confirm('Ce client utilise un programme partagé. Pour ne pas modifier les autres clients, sa génération sera ajoutée à une copie personnalisée de son programme actuel. Continuer ?')) return;
      const personalized = { ...currentClient, programMode: 'personalized', baseProgramId: null };
      await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', currentClient.id), personalized);
      currentClient = personalized;
      const clientIndex = (window.allClients || []).findIndex(client => client.id === currentClient.id);
      if (clientIndex >= 0) window.allClients[clientIndex] = personalized;
      convertedSharedProgram = true;
    }
    if (!window.clientProgramHierarchy) window.clientProgramHierarchy = { macros: [] };
    const macros = window.clientProgramHierarchy.macros || (window.clientProgramHierarchy.macros = []);
    if (draft.type === 'macrocycle') {
      const macro = {
        id: getNextMacroId(),
        name: draft.payload.name,
        focus: draft.payload.focus,
        weeks: draft.payload.weeks,
        archived: false,
        mesos: draft.payload.mesocycles.map((meso, index) => ({
          id: index + 1,
          name: meso.name,
          focus: meso.focus,
          weeks: meso.weeks,
          archived: false,
          micros: meso.micros.map((micro, microIndex) => makeGeneratedMicro(micro, microIndex))
        }))
      };
      macro.mesos.forEach((meso, index) => { meso.id = index + 1; });
      macros.push(macro);
    } else if (draft.type === 'mesocycle') {
      const macroId = Number(draft.targetValue);
      const macro = macros.find(item => String(item.id) === String(macroId));
      if (!macro) throw new Error('Choisis un macrocycle de destination valide.');
      macro.mesos ||= [];
      macro.mesos.push({
        id: Math.max(0, ...macro.mesos.map(item => Number(item.id) || 0)) + 1,
        name: draft.payload.name,
        focus: draft.payload.focus,
        weeks: draft.payload.weeks,
        archived: false,
        micros: draft.payload.micros.map((micro, index) => makeGeneratedMicro(micro, index))
      });
    } else {
      const ids = String(draft.targetValue || '').split(':').map(Number);
      const macro = macros.find(item => String(item.id) === String(ids[0]));
      const meso = macro?.mesos?.find(item => String(item.id) === String(ids[1]));
      const micro = draft.type === 'session'
        ? meso?.micros?.find(item => String(item.id) === String(ids[2]))
        : null;
      if (!macro || !meso || (draft.type === 'session' && !micro)) {
        throw new Error('Choisis un emplacement parent valide avant d’ajouter ce programme.');
      }
      if (draft.type === 'microcycle') {
        meso.micros ||= [];
        const generated = makeGeneratedMicro(draft.payload.micros[0]);
        generated.id = Math.max(0, ...meso.micros.map(item => Number(item.id) || 0)) + 1;
        meso.micros.push(generated);
      } else {
        micro.sessions ||= {};
        const letter = nextSessionLetter(micro);
        micro.sessions[letter] = JSON.parse(JSON.stringify(draft.payload));
        micro.sessions_active ||= [];
        micro.sessions_active.push(letter);
        micro.sessions_active.sort();
      }
    }

    if (await saveHierarchy() === false) throw new Error('La sauvegarde Firestore a échoué. Le programme existant a été conservé.');
    if (convertedSharedProgram && typeof loadClientData === 'function') {
      await loadClientData(currentClient.id);
    }
    if (typeof syncClientProgram === 'function') syncClientProgram();
    if (typeof renderHierarchy === 'function') renderHierarchy();
    if (typeof renderMusculationOverview === 'function') renderMusculationOverview();
    if (typeof renderPlanningView === 'function') renderPlanningView();
    closeGeminiSessionModal();
    toast('Nouveau contenu ajouté. Rien de préexistant n’a été remplacé.', 's');
  } catch (error) {
    window.clientProgramHierarchy = backup;
    if (convertedSharedProgram) {
      try {
        await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', previousClient.id), previousClient);
        currentClient = previousClient;
        const clientIndex = (window.allClients || []).findIndex(client => client.id === previousClient.id);
        if (clientIndex >= 0) window.allClients[clientIndex] = previousClient;
      } catch (rollbackError) {
        console.error('Retour au programme partagé impossible', rollbackError);
      }
    }
    if (typeof syncClientProgram === 'function') syncClientProgram();
    if (typeof renderHierarchy === 'function') renderHierarchy();
    if (typeof renderMusculationOverview === 'function') renderMusculationOverview();
    setGeminiStatus(error.message || 'Impossible d’ajouter la proposition.', true);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  if (!window.deltaGemini) {
    ['btn-gemini-session', 'btn-gemini-program'].forEach(id => {
      const button = document.getElementById(id);
      if (button) button.classList.add('hidden');
    });
  }
});
