// ── EDITOR ───────────────────────────────────────────

let editorBlocks = [];
let collapsedEditorBlocks = new Set();
const EDITOR_BLOCK_TYPES = [
  { id: 'warmup', label: 'Préparation', name: 'Échauffement' },
  { id: 'strength', label: 'Force', name: 'Force / technique' },
  { id: 'accessory', label: 'Assistance', name: 'Assistance' },
  { id: 'metcon', label: 'Conditioning', name: 'Conditioning' },
  { id: 'mobility', label: 'Retour au calme', name: 'Retour au calme' },
  { id: 'custom', label: 'Autre', name: 'Nouveau bloc' }
];

function makeEditorBlock(kind = 'strength') {
  const preset = EDITOR_BLOCK_TYPES.find(item => item.id === kind) || EDITOR_BLOCK_TYPES[1];
  return { id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, kind: preset.id, name: preset.name, comment: '', optional: false };
}

function normalizeEditorBlocks(blocks, exercises) {
  const result = (Array.isArray(blocks) ? blocks : []).map((block, index) => ({
    id: String(block.id || `blk_legacy_${index}`),
    kind: EDITOR_BLOCK_TYPES.some(item => item.id === block.kind) ? block.kind : 'strength',
    name: String(block.name || block.nom || `Bloc ${index + 1}`),
    comment: String(block.comment || ''),
    optional: !!block.optional
  }));
  if (!result.length) result.push({ id: 'blk_main', kind: 'strength', name: 'Bloc principal', comment: '', optional: false });
  const validIds = new Set(result.map(block => block.id));
  (Array.isArray(exercises) ? exercises : []).forEach(exercise => {
    if (!exercise || typeof exercise !== 'object') return;
    if (!validIds.has(exercise.blockId)) exercise.blockId = result[0].id;
  });
  // A superset links to the following exercise, so keep both in the same block.
  (Array.isArray(exercises) ? exercises : []).forEach((exercise, index) => {
    if (exercise?.superset && exercises[index + 1]) exercises[index + 1].blockId = exercise.blockId;
  });
  return result;
}

function editorExerciseGroups(blockId, color, isCircuit) {
  const indexed = editorExos.map((ex, index) => ({ ex, index })).filter(item => item.ex.blockId === blockId);
  return groupExercises(indexed.map(item => item.ex)).map(group => {
    if (group.type === 'superset') {
      const items = group.items.map(item => ({ ex: item.ex, idx: indexed[item.idx].index }));
      const startIdx = items[0]?.idx ?? 0;
      const sets = items[0]?.ex?.sets || '';
      const rest = items[0]?.ex?.restEx || '';
      return `<div class="ed-compact-superset">
        <div class="ed-compact-superset-head">
          <span>⇄ Superset · ${items.length} mouvements</span>
          <label>Séries <input type="number" value="${h(sets)}" aria-label="Séries du superset" oninput="edUpdateSupersetSets(${startIdx},${items.length},this.value)"></label>
          <label>Récup. <input type="text" value="${h(rest)}" aria-label="Récupération du superset" oninput="edUpdateSupersetRest(${startIdx},${items.length},this.value)"></label>
          <button type="button" class="ed-row-icon" title="Ajouter un mouvement au superset" aria-label="Ajouter un mouvement au superset" onclick="edAddToSuperset(${startIdx},${items.length})">＋</button>
          <button type="button" class="ed-row-icon" title="Dissocier ce superset" onclick="edBreakSupersetGroup(${startIdx},${items.length})">⛓</button>
        </div>
        ${items.map(item => singleExEditorCard(item.ex, item.idx, color, isCircuit, true)).join('')}
      </div>`;
    }
    const actualIndex = indexed[group.idx]?.index ?? group.idx;
    return singleExEditorCard(group.ex, actualIndex, color, isCircuit, false);
  }).join('');
}

function toggleEditorBlockCollapse(index) {
  const block = editorBlocks[index];
  if (!block) return;
  if (collapsedEditorBlocks.has(block.id)) collapsedEditorBlocks.delete(block.id);
  else collapsedEditorBlocks.add(block.id);
  renderEditorExos();
}

function editorMoveSelectHTML(index) {
  if (editorBlocks.length < 2) return '';
  const selected = editorExos[index]?.blockId;
  return `<select class="ed-ex-block-select" aria-label="Déplacer vers un bloc" title="Déplacer vers un bloc" onchange="moveExerciseToBlock(${index},this.value)">
    ${editorBlocks.map(block => `<option value="${h(block.id)}" ${block.id === selected ? 'selected' : ''}>${h(block.name)}</option>`).join('')}
  </select>`;
}

// Retourne TOUTES les sessions (actives ET inactives)
function getAllSessions(cycle) {
  return typeof getMusculationActiveSessions === 'function' ? getMusculationActiveSessions(cycle) : [];
}

function rebuildEditorSelects() {
  // Utiliser la hiérarchie si disponible
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  const currentCycle = _edSelectedCycle || (allMicros[0]?.id);
  _edSelectedCycle = currentCycle;
  
  // Les sélecteurs de cycle sont maintenant gérés par renderHierarchySelectors()
  // On met juste à jour les boutons de séance
  rebuildEditorSessSelect(currentCycle);
  rebuildCopyGrid();
}

function setEdCycle(cycleId) {
  _edSelectedCycle = cycleId;
  rebuildEditorSelects();
  syncEditor();
  if (typeof updateMusculationContext === 'function') updateMusculationContext();
}

function rebuildEditorSessSelect(cycleId) {
  // Utiliser le contexte hiérarchique pour trouver le bon cycle
  let c = null;
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  if (currentMacroId && currentMesoId && cycleId && typeof getMicroById === 'function') {
    c = getMicroById(currentMacroId, currentMesoId, cycleId);
  }
  
  // Fallback: filtrer allMicros par contexte hiérarchique si disponible
  if (!c) {
    const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
    if (currentMacroId && currentMesoId) {
      // Filtrer par macro/meso pour trouver le bon cycle
      c = allMicros.find(x => x.id === cycleId && x.macroId === currentMacroId && x.mesoId === currentMesoId);
    } else {
      c = allMicros.find(x => x.id === cycleId);
    }
  }
  
  const btns = document.getElementById('ed-sess-btns'); if (!btns) return;
  // Utiliser TOUTES les sessions (actives ET inactives)
  const isEnergetic = window._programDiscipline === 'energetique';
  const allSessions = c ? (isEnergetic ? getAllEnergeticSessions(c) : getAllSessions(c)) : [];
  const currentSess = _edSelectedSess || (allSessions[0] || (isEnergetic ? 'E1' : 'A'));
  _edSelectedSess = currentSess;
  btns.innerHTML = allSessions.map(s => {
    const isSel = s === currentSess;
    const col = getSessColor(s);
    return `<button onclick="setEdSess('${s}')" class="tab-pill ${isSel?'on':'off'}" style="padding:.4rem .75rem;font-size:.75rem;${isSel?`border-color:${col};background:${col}20;color:${col}`:''}">${s}</button>`;
  }).join('');
}

function setEdSess(sess) {
  const selectSession = () => {
    _edSelectedSess = sess;
    rebuildEditorSessSelect(_edSelectedCycle);
    syncEditor();
    if (typeof updateMusculationContext === 'function') updateMusculationContext();
  };
  if (_editorDirty && _edSelectedSess !== sess && typeof _confirmLeaveEditor === 'function') _confirmLeaveEditor(selectSession);
  else selectSession();
}

function getEdCycleId() {
  // Utiliser le contexte hiérarchique si disponible
  if (window._hierarchy?.currentMacro && window._hierarchy?.currentMeso && window._hierarchy?.currentMicro) {
    return window._hierarchy.currentMicro;
  }
  // Fallback: utiliser le premier micro disponible
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  return _edSelectedCycle || (allMicros[0]?.id);
}

function getEdSess() {
  return _edSelectedSess || (window._programDiscipline === 'energetique' ? 'E1' : 'A');
}

function rebuildCopyGrid() {
  const cg = document.getElementById('copy-grid'); if (!cg) return;
  const currentCycleId = getEdCycleId();
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  cg.innerHTML = allMicros.filter(c => c.id !== currentCycleId && !c.archived).map(c =>
    `<div class="copy-cycle-item" data-cycle-id="${c.id}" onclick="_toggleCopyCycle(this)" style="display:flex;align-items:center;justify-content:center;padding:.4rem .75rem;border-radius:.75rem;border:1px solid var(--border);background:var(--surface);cursor:pointer;font-family:'Barlow Condensed',sans-serif;font-size:.65rem;font-weight:900;font-style:italic;text-transform:uppercase;color:var(--muted);transition:all .2s;user-select:none">C${c.id} – ${h(c.focus.substring(0,12))}</div>`
  ).join('');
}

function _toggleCopyCycle(el) {
  el.classList.toggle('copy-sel');
  const isSelected = el.classList.contains('copy-sel');
  el.style.borderColor = isSelected ? 'rgba(240,165,0,.5)' : 'var(--border)';
  el.style.color = isSelected ? 'var(--gold)' : 'var(--muted)';
  el.style.background = isSelected ? 'rgba(240,165,0,.1)' : 'var(--surface)';
  el.dataset.selected = isSelected ? '1' : '0';
}

function syncEditor() {
  // Utiliser le contexte hiérarchique pour trouver le bon microcycle
  let c = null;
  const cId = getEdCycleId();
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  if (currentMacroId && currentMesoId && cId && typeof getMicroById === 'function') {
    c = getMicroById(currentMacroId, currentMesoId, cId);
  }
  
  // Fallback: filtrer allMicros par contexte hiérarchique si disponible
  if (!c) {
    const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
    if (currentMacroId && currentMesoId) {
      // Filtrer par macro/meso pour trouver le bon cycle
      c = allMicros.find(x => x.id === cId && x.macroId === currentMacroId && x.mesoId === currentMesoId);
    } else {
      c = allMicros.find(x => x.id === cId);
    }
  }
  
  if (!c) {
    console.warn('[syncEditor] Cannot find cycle:', cId, 'hierarchy:', window._hierarchy);
    return;
  }

  bindWorkoutEditorDirtyListeners();
  rebuildEditorSessSelect(cId);
  rebuildCopyGrid();
  
  const sess = getEdSess();
  const sp = getSessParams(c, sess);
  
  document.getElementById('ed-rest').value = sp.rest||'45s';
  document.getElementById('ed-tours').value = sp.tours||'3';
  document.getElementById('ed-sess-comment').value = sp.comment||'';
  const workoutFormat = document.getElementById('ed-workout-format');
  if (workoutFormat) workoutFormat.value = sp.workoutFormat || 'standard';
  const workoutConfig = sp.workoutConfig || {};
  const configInputs = {
    'ed-wod-time-cap': 'timeCap',
    'ed-wod-duration': 'durationMinutes',
    'ed-wod-rounds': 'rounds',
    'ed-wod-intervals': 'intervals',
    'ed-wod-cycle': 'cycleMinutes',
    'ed-wod-work': 'workSeconds',
    'ed-wod-rest': 'restSeconds',
    'ed-wod-attempts': 'attempts'
  };
  Object.entries(configInputs).forEach(([id, key]) => {
    const input = document.getElementById(id);
    if (input) input.value = workoutConfig[key] ?? '';
  });
  toggleWorkoutFormatFields();
  const typeEl = document.getElementById('ed-session-type');
  currentSessType = sp.type || 'physical';
  if (typeEl) typeEl.value = currentSessType;
  const energeticEl = document.getElementById('ed-energetic-blocks');
  if (energeticEl) energeticEl.value = formatEnergeticBlocks(sp.energetic?.blocks);
  const terrainEl = document.getElementById('ed-energetic-terrain');
  const sportEl = document.getElementById('ed-energetic-sport');
  const titleEl = document.getElementById('ed-energetic-title');
  const durationEl = document.getElementById('ed-energetic-duration');
  if (terrainEl) terrainEl.value = sp.energetic?.terrain || '';
  if (sportEl) sportEl.value = sp.energetic?.sport || '';
  if (titleEl) titleEl.value = sp.energetic?.title || '';
  if (durationEl) durationEl.value = sp.energetic?.durationMin || '';
  sessionTypeChanged('ed');
  setSessMode(sp.mode||'circuit', false, false);
  editorExos = JSON.parse(JSON.stringify(getSessEx(c, sess)));
  if ((sp.mode || 'circuit') === 'circuit') syncEditorCircuitRounds({ onlyMissing: true });
  collapsedEditorBlocks.clear();
  editorBlocks = normalizeEditorBlocks(sp.blocks, editorExos);
  edDropdownState = {};
  if (typeof clearEditorDirty === 'function') clearEditorDirty();
  renderEditorExos();
  if (typeof updateMusculationContext === 'function') updateMusculationContext();
  if (window._visuClientPreview && typeof renderCoachClientPreview === 'function') requestAnimationFrame(renderCoachClientPreview);
  if (!document.getElementById('musculation-planif-view')?.classList.contains('hidden') && typeof renderMusculationOverview === 'function') renderMusculationOverview();
}

function bindWorkoutEditorDirtyListeners() {
  if (window._workoutEditorDirtyListenersBound) return;
  ['ed-workout-format', 'ed-workout-format-fields', 'ed-exos-list', 'ed-energetic-fields', 'ed-sess-params', 'ed-session-type'].forEach(id => {
    const element = document.getElementById(id);
    if (!element) return;
    ['input', 'change'].forEach(eventName => element.addEventListener(eventName, () => {
      if (typeof markEditorDirty === 'function') markEditorDirty();
    }));
  });
  document.getElementById('ed-tours')?.addEventListener('input', () => {
    if (currentSessMode !== 'circuit') return;
    syncEditorCircuitRounds();
    renderEditorExos();
  });
  window._workoutEditorDirtyListenersBound = true;
}

function toggleWorkoutFormatFields() {
  const format = document.getElementById('ed-workout-format')?.value || 'standard';
  const visibleFields = {
    standard: [],
    'for-time': ['timeCap'],
    amrap: ['duration'],
    emom: ['duration', 'cycle'],
    tabata: ['intervals', 'work', 'rest'],
    rft: ['rounds', 'timeCap'],
    'for-load': ['timeCap', 'attempts']
  }[format] || [];
  document.querySelectorAll('#ed-workout-format-fields [data-wod-field]').forEach(field => {
    field.style.display = visibleFields.includes(field.dataset.wodField) ? '' : 'none';
  });
}

function readWorkoutConfig() {
  const values = {
    timeCap: document.getElementById('ed-wod-time-cap')?.value.trim(),
    durationMinutes: document.getElementById('ed-wod-duration')?.value,
    rounds: document.getElementById('ed-wod-rounds')?.value,
    intervals: document.getElementById('ed-wod-intervals')?.value,
    cycleMinutes: document.getElementById('ed-wod-cycle')?.value,
    workSeconds: document.getElementById('ed-wod-work')?.value,
    restSeconds: document.getElementById('ed-wod-rest')?.value,
    attempts: document.getElementById('ed-wod-attempts')?.value
  };
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value != null));
}

function setSessMode(mode, save=false, syncRounds=true) {
  const modeChanged = currentSessMode !== mode;
  currentSessMode = mode;
  const isCircuit = mode === 'circuit';
  const cbtn = document.getElementById('mode-circuit-btn');
  const kbtn = document.getElementById('mode-classic-btn');
  if (cbtn) { cbtn.style.borderColor=isCircuit?'rgba(240,165,0,.5)':'var(--border)'; cbtn.style.background=isCircuit?'rgba(240,165,0,.15)':'var(--surface)'; cbtn.style.color=isCircuit?'var(--gold)':'var(--muted)'; }
  if (kbtn) { kbtn.style.borderColor=!isCircuit?'rgba(59,130,246,.5)':'var(--border)'; kbtn.style.background=!isCircuit?'rgba(59,130,246,.15)':'var(--surface)'; kbtn.style.color=!isCircuit?'#60a5fa':'var(--muted)'; }
  const gp = document.getElementById('ed-circuit-global');
  if (gp) gp.style.display = isCircuit ? 'flex' : 'none';
  if (isCircuit && syncRounds) syncEditorCircuitRounds();
  if (syncRounds && modeChanged && typeof markEditorDirty === 'function') markEditorDirty();
  if (save) {
    const cId = getEdCycleId();
    const sess = getEdSess();
    
    // Utiliser la hiérarchie si disponible
    if (window._hierarchy?.currentMacro && window._hierarchy?.currentMeso && cId) {
      const micro = typeof getMicroById === 'function' ? 
        getMicroById(window._hierarchy.currentMacro, window._hierarchy.currentMeso, cId) : null;
      if (micro && micro.sessions && micro.sessions[sess] && !Array.isArray(micro.sessions[sess])) {
        micro.sessions[sess].mode = mode;
        saveHierarchy();
        return;
      }
    }
    
    // Fallback sur clientProgram
    const idx = clientProgram.findIndex(c => c.id === cId);
    if (idx !== -1) { const s = clientProgram[idx].sessions[sess]; if (s && !Array.isArray(s)) s.mode = mode; }
  }
  renderEditorExos();
}

function syncEditorCircuitRounds({ onlyMissing = false } = {}) {
  const rounds = Math.max(1, Number.parseInt(document.getElementById('ed-tours')?.value, 10) || 3);
  let changed = false;
  editorExos.forEach(exercise => {
    if (!exercise || (onlyMissing && String(exercise.sets || '').trim())) return;
    if (String(exercise.sets || '') !== String(rounds)) changed = true;
    exercise.sets = String(rounds);
  });
  if (changed && typeof markEditorDirty === 'function') markEditorDirty();
}

function renderEditorExos() {
  const el = document.getElementById('ed-exos-list'); if (!el) return;
  const isCircuit = currentSessMode === 'circuit';
  const isEnergetic = currentSessType === 'energetic' || currentSessType === 'energetique';
  el.classList.toggle('is-energetic', isEnergetic);
  const sess = getEdSess();
  const col = getSessColor(sess);
  const openRows = new Set([...el.querySelectorAll('.ed-row-more[open]')].map(details => details.dataset.exerciseIndex));
  editorBlocks = normalizeEditorBlocks(editorBlocks, editorExos);
  el.innerHTML = `
    <div class="ed-block-intro">
      <div><span class="ed-step">${isEnergetic ? 'PROGRAMMATION ÉNERGÉTIQUE' : 'CONSTRUIS TA SÉANCE'}</span><strong>${isEnergetic ? 'Compose le protocole par blocs' : 'Une étape après l’autre'}</strong><small>${isEnergetic ? 'Choisis une modalité, prescris distance ou durée, puis règle intensité et récupération dans « ••• ».' : 'Choisis un bloc, ajoute les mouvements, puis renseigne séries et répétitions. Tempo et séries spéciales sont dans « ••• ».'}</small><div class="ed-editor-summary"><span>${editorBlocks.length} bloc${editorBlocks.length === 1 ? '' : 's'}</span><span>${editorExos.length} ${isEnergetic ? 'exercice' : 'mouvement'}${editorExos.length === 1 ? '' : 's'}</span></div></div>
      <div class="ed-block-adds">
        ${EDITOR_BLOCK_TYPES.filter(item => item.id !== 'custom').map(item => `<button type="button" onclick="addEditorBlock('${item.id}')">+ ${h(item.label)}</button>`).join('')}
        <button type="button" class="ed-add-custom" onclick="addEditorBlock('custom')">+ Autre</button>
      </div>
    </div>
    ${editorBlocks.map((block, blockIndex) => {
      const count = editorExos.filter(ex => ex.blockId === block.id).length;
      const collapsed = collapsedEditorBlocks.has(block.id);
      return `<section class="ed-session-block${block.optional ? ' is-optional' : ''}" data-block-id="${h(block.id)}" data-block-kind="${h(block.kind)}">
        <header class="ed-session-block-head">
          <button type="button" class="ed-block-toggle" aria-label="${collapsed ? 'Déplier' : 'Replier'} le bloc ${h(block.name)}" aria-expanded="${!collapsed}" onclick="toggleEditorBlockCollapse(${blockIndex})">${collapsed ? '▸' : '▾'}</button>
          <span class="ed-block-number">${String(blockIndex + 1).padStart(2, '0')}</span>
          <div class="ed-block-title-wrap">
            <select class="ed-block-type" aria-label="Type de bloc" onchange="updateEditorBlock(${blockIndex},'kind',this.value)">
              ${EDITOR_BLOCK_TYPES.map(item => `<option value="${item.id}" ${item.id === block.kind ? 'selected' : ''}>${h(item.label)}</option>`).join('')}
            </select>
            <input class="ed-block-title" aria-label="Nom du bloc" value="${h(block.name)}" oninput="updateEditorBlock(${blockIndex},'name',this.value)">
          </div>
          <span class="ed-block-count">${count} mouvement${count === 1 ? '' : 's'}</span>
          <label class="ed-block-optional" title="Indiquer au client qu'il peut adapter ou sauter ce bloc"><input type="checkbox" ${block.optional ? 'checked' : ''} onchange="updateEditorBlock(${blockIndex},'optional',this.checked)"> Facultatif</label>
          <div class="ed-block-actions">
            <button type="button" title="Monter le bloc" onclick="moveEditorBlock(${blockIndex},-1)">↑</button>
            <button type="button" title="Descendre le bloc" onclick="moveEditorBlock(${blockIndex},1)">↓</button>
            <button type="button" title="Dupliquer le bloc" onclick="duplicateEditorBlock(${blockIndex})">⧉</button>
            <button type="button" title="Supprimer le bloc" onclick="removeEditorBlock(${blockIndex})">×</button>
          </div>
        </header>
        ${collapsed ? '' : `<div class="ed-block-body">
          ${count ? `<div class="ed-grid-head"><span>#</span><span>${isEnergetic ? 'Exercice / modalité' : 'Mouvement'}</span><span>Séries</span><span>${isEnergetic ? 'Volume' : 'Reps'}</span>${isEnergetic ? '<span>Unité / valeur</span>' : ''}<span>${isEnergetic ? 'Récup.' : 'Repos'}</span><span>${isEnergetic ? 'Intensité' : 'RPE'}</span><span></span></div>` : ''}
          <div class="ed-block-exercises">
            ${count ? editorExerciseGroups(block.id, col, isCircuit) : `<div class="ed-block-empty">${isEnergetic ? 'Ajoute un exercice pour prescrire sa modalité, son volume et ses temps de récupération.' : 'Commence simplement : ajoute un mouvement, puis renseigne séries et répétitions.'}</div>`}
          </div>
          <div class="ed-block-footer">
            <button type="button" class="ed-add-exercise" onclick="addExEditor('${h(block.id)}')">＋ Ajouter ${isEnergetic ? 'un exercice énergétique' : 'un mouvement'}</button>
            <details class="ed-block-note-edit" ${block.comment ? 'open' : ''}>
              <summary>＋ Consigne</summary>
              <input class="ed-block-note-input" type="text" aria-label="Consigne du bloc" placeholder="Consigne pour le client (facultative)" value="${h(block.comment)}" oninput="updateEditorBlock(${blockIndex},'comment',this.value)">
            </details>
          </div>
        </div>`}
      </section>`;
    }).join('')}`;
  openRows.forEach(index => {
    const details = el.querySelector(`.ed-row-more[data-exercise-index="${index}"]`);
    if (details) details.open = true;
  });
  // Update autocomplete datalist with current exerciseDb
  let dl = document.getElementById('db-exnames-list');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'db-exnames-list'; document.body.appendChild(dl); }
  dl.innerHTML = exerciseDb.map(e => `<option value="${h(e.name||'')}"></option>`).join('');
}

function addEditorBlock(kind) {
  editorBlocks.push(makeEditorBlock(kind));
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
  document.querySelector('#ed-exos-list .ed-session-block:last-child')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function updateEditorBlock(index, key, value) {
  const block = editorBlocks[index];
  if (!block) return;
  block[key] = value;
  if (typeof markEditorDirty === 'function') markEditorDirty();
  if (key === 'name') {
    const card = document.querySelectorAll('#ed-exos-list .ed-session-block')[index];
    const addButton = card?.querySelector('.ed-add-exercise');
    if (addButton) addButton.textContent = `＋ Ajouter un mouvement à « ${value || 'ce bloc'} »`;
  } else if (key === 'optional') {
    document.querySelectorAll('#ed-exos-list .ed-session-block')[index]?.classList.toggle('is-optional', !!value);
  }
}

function moveEditorBlock(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= editorBlocks.length) return;
  [editorBlocks[index], editorBlocks[target]] = [editorBlocks[target], editorBlocks[index]];
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function duplicateEditorBlock(index) {
  const source = editorBlocks[index];
  if (!source) return;
  const copy = { ...source, id: makeEditorBlock(source.kind).id, name: `${source.name} (copie)` };
  const exercises = editorExos.filter(ex => ex.blockId === source.id).map(ex => ({ ...JSON.parse(JSON.stringify(ex)), blockId: copy.id, superset: false }));
  const sourceLastIndex = editorExos.reduce((last, ex, exIndex) => ex.blockId === source.id ? exIndex : last, -1);
  editorBlocks.splice(index + 1, 0, copy);
  editorExos.splice(sourceLastIndex >= 0 ? sourceLastIndex + 1 : editorExos.length, 0, ...exercises);
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function removeEditorBlock(index) {
  if (editorBlocks.length < 2) return toast('Garde au moins un bloc dans la séance.', 'w');
  const block = editorBlocks[index];
  const next = editorBlocks[index - 1] || editorBlocks[index + 1];
  const count = editorExos.filter(ex => ex.blockId === block.id).length;
  if (count && !confirm(`Déplacer les ${count} mouvement(s) de « ${block.name} » vers « ${next.name} » ?`)) return;
  editorExos.forEach(ex => { if (ex.blockId === block.id) ex.blockId = next.id; });
  collapsedEditorBlocks.delete(block.id);
  editorBlocks.splice(index, 1);
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function moveExerciseToBlock(index, blockId) {
  const exercise = editorExos[index];
  if (!exercise || !editorBlocks.some(block => block.id === blockId)) return;
  if (index > 0 && editorExos[index - 1].superset) editorExos[index - 1].superset = false;
  exercise.blockId = blockId;
  exercise.superset = false;
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function _fillExFromDb(idx, name) {
  const dbEx = exerciseDb.find(e => e.name && e.name.toLowerCase() === name.toLowerCase());
  if (!dbEx) return;
  const ex = editorExos[idx]; if (!ex) return;
  if (!ex.photo && dbEx.photo) ex.photo = dbEx.photo;
  if (!ex.video && dbEx.video) ex.video = dbEx.video;
  if (!ex.desc && dbEx.desc) ex.desc = dbEx.desc;
}

function dbSelectorsHTML(idx, prefix) {
  const state = (edDropdownState || {})[idx] || {};
  const zones = [...new Set(exerciseDb.map(e => e.zone).filter(Boolean))].sort();
  const selZone = state.zone || '';
  const selPattern = state.pattern || '';
  const selExId = state.exId || '';
  const patterns = [...new Set(exerciseDb.filter(e => !selZone||e.zone===selZone).map(e => e.pattern).filter(Boolean))].sort();
  const filteredEx = exerciseDb.filter(e => (!selZone||e.zone===selZone) && (!selPattern||e.pattern===selPattern));
  const zOpts = '<option value="">Zone...</option>'+zones.map(z=>`<option value="${z}"${z===selZone?' selected':''}>${h(z)}</option>`).join('');
  const pOpts = '<option value="">Pattern...</option>'+patterns.map(p=>`<option value="${p}"${p===selPattern?' selected':''}>${h(p)}</option>`).join('');
  const eOpts = '<option value="">Exercice...</option>'+filteredEx.map(e=>`<option value="${e.id}"${e.id===selExId?' selected':''}>${h(e.name)}</option>`).join('');
  return `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.5rem;margin-bottom:.5rem">
    <select class="inp" style="font-size:.75rem;padding:.4rem" onchange="edUpdateZone(${idx},'${prefix}',this.value)">${zOpts}</select>
    <select class="inp" style="font-size:.75rem;padding:.4rem" onchange="edUpdatePattern(${idx},'${prefix}',this.value)">${pOpts}</select>
    <select class="inp" style="font-size:.75rem;padding:.4rem" onchange="edPickEx(${idx},'${prefix}',this.value)">${eOpts}</select>
  </div>`;
}

function singleExEditorCard(e, i, col, isCircuit, inSuperset = false) {
  const isEnergetic = currentSessType === 'energetic' || currentSessType === 'energetique';
  const sessionFieldType = document.getElementById('ed-energetic-terrain')?.value || 'rugby';
  const defaultFieldType = ['individuel', 'autre'].includes(sessionFieldType) ? 'generic' : sessionFieldType;
  const storedFieldType = e.fieldType || e.fieldTrace?.fieldType;
  const fieldType = ['individuel', 'autre'].includes(storedFieldType) ? 'generic' : (storedFieldType || defaultFieldType);
  const fieldOptions = (window.ENERGETIC_FIELD_OPTIONS || [
    { id:'rugby', label:'Rugby' }, { id:'football', label:'Football' }, { id:'basketball', label:'Basketball' },
    { id:'handball', label:'Handball' }, { id:'volleyball', label:'Volleyball' }, { id:'tennis', label:'Tennis' },
    { id:'natation', label:'Natation' }, { id:'athletisme', label:'Athlétisme' }, { id:'generic', label:'Terrain générique' }
  ]).map(field => `<option value="${field.id}" ${field.id === fieldType ? 'selected' : ''}>${h(field.label)}</option>`).join('');
  const loadUnit = { percent: '% 1RM', kg: 'kg', rpe: 'RPE', rir: 'RIR' }[e.loadMode] || '';
  const meta = [
    e.loadValue && loadUnit ? `${e.loadValue}${loadUnit === 'kg' ? ' kg' : ` ${loadUnit}`}` : '',
    e.restSet ? `${e.restSet} repos` : '',
    e.rpeTarget ? `RPE ${e.rpeTarget}` : ''
  ].filter(Boolean).join(' · ');
  return `<div class="ed-ex-row${inSuperset ? ' is-superset' : ''}" id="ex-card-${i}">
    <span class="ed-ex-number" style="color:${col}">${i + 1}</span>
    <div class="ed-ex-name">
      <input type="text" list="db-exnames-list" value="${h(e.name || '')}" placeholder="${isEnergetic ? 'Ex. course, rameur, navette…' : 'Ex. squat, développé couché…'}" aria-label="Nom du mouvement"
        oninput="editorExos[${i}].name=this.value;_fillExFromDb(${i},this.value);if(typeof markEditorDirty==='function')markEditorDirty()">
      <small class="ed-ex-mobile-meta">${h(meta || 'Options dans •••')}</small>
    </div>
    <label class="ed-ex-cell"><span class="ed-field-label">Séries</span><input type="number" min="1" value="${h(e.sets || '')}" placeholder="—" aria-label="Séries" title="Nombre de séries"
      oninput="editorExos[${i}].sets=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
    <label class="ed-ex-cell"><span class="ed-field-label">${isEnergetic ? 'Volume' : 'Reps'}</span><input type="text" value="${h(e.reps || '')}" placeholder="${isEnergetic ? '400 m / 30 s' : isCircuit ? '10' : '8-10'}" aria-label="${isEnergetic ? 'Volume énergétique' : 'Répétitions'}" title="${isEnergetic ? 'Volume énergétique' : 'Répétitions'}"
      oninput="editorExos[${i}].reps=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
    ${isEnergetic ? `<label class="ed-ex-cell ed-ex-cell--energy-target"><span class="ed-field-label">Unité / cible</span><span class="ed-energy-target-display">${h(e.energyTarget || '—')} ${h(e.energyUnit || '')}</span></label>` : ''}
    <label class="ed-ex-cell ed-ex-field--rest"><span class="ed-field-label">${isEnergetic ? 'Récup.' : 'Repos'}</span><input type="text" value="${h(e.restSet || '')}" placeholder="${isEnergetic ? '15 s' : '90s'}" aria-label="${isEnergetic ? 'Récupération' : 'Repos entre séries'}" title="${isEnergetic ? 'Récupération' : 'Repos entre séries'}"
      oninput="editorExos[${i}].restSet=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
    <label class="ed-ex-cell ed-ex-field--rpe"><span class="ed-field-label">${isEnergetic ? 'Intensité' : 'RPE'}</span><input type="text" value="${h(e.rpeTarget || '')}" placeholder="${isEnergetic ? '80% FCmax' : '7-8'}" aria-label="${isEnergetic ? 'Intensité cible' : 'RPE cible'}" title="${isEnergetic ? 'Intensité cible' : 'RPE cible'}"
      oninput="editorExos[${i}].rpeTarget=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
    <div class="ed-ex-actions">
      <button type="button" class="ed-row-icon ed-ex-action-move" title="Monter" aria-label="Monter le mouvement" onclick="edMoveUp(${i})">↑</button>
      <button type="button" class="ed-row-icon ed-ex-action-move" title="Descendre" aria-label="Descendre le mouvement" onclick="edMoveDown(${i})">↓</button>
      ${!isCircuit && !inSuperset ? `<button type="button" class="ed-row-icon ed-ex-action-superset" title="Lier au mouvement suivant" aria-label="Créer un superset" onclick="edAddSuperset(${i})">⇄</button>` : ''}
      ${isEnergetic ? `<button type="button" class="ed-row-icon ed-ex-action-map" title="Tracer sur un terrain" aria-label="Tracer l’exercice sur un terrain" onclick="openEnergeticFieldTrace(${i})">🗺</button>` : ''}
      <details class="ed-row-more" data-exercise-index="${i}">
        <summary class="ed-row-icon" title="Autres réglages" aria-label="Autres réglages">•••</summary>
        <div class="ed-row-advanced">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;margin-bottom:.55rem">
            <strong style="font-size:.72rem">Réglages du mouvement</strong>
            <button type="button" class="ed-row-icon ed-row-more-close" title="Fermer les réglages" aria-label="Fermer les réglages" onclick="edCloseExerciseSettings(this)">×</button>
          </div>
          ${dbSelectorsHTML(i, 's')}
          <div class="ed-row-advanced-grid">
            ${isEnergetic ? `<label>Modalité<select class="inp" onchange="editorExos[${i}].energyModality=this.value;if(typeof markEditorDirty==='function')markEditorDirty()">
              <option value="" ${!e.energyModality ? 'selected' : ''}>Choisir...</option>
              <option value="course" ${e.energyModality === 'course' ? 'selected' : ''}>Course</option>
              <option value="velo" ${e.energyModality === 'velo' ? 'selected' : ''}>Vélo</option>
              <option value="rameur" ${e.energyModality === 'rameur' ? 'selected' : ''}>Rameur</option>
              <option value="natation" ${e.energyModality === 'natation' ? 'selected' : ''}>Natation</option>
              <option value="corde" ${e.energyModality === 'corde' ? 'selected' : ''}>Corde à sauter</option>
              <option value="navette" ${e.energyModality === 'navette' ? 'selected' : ''}>Navettes</option>
              <option value="autre" ${e.energyModality === 'autre' ? 'selected' : ''}>Autre</option>
            </select></label>
            <label>Unité cible<select class="inp" onchange="editorExos[${i}].energyUnit=this.value;if(typeof markEditorDirty==='function')markEditorDirty()">
              <option value="" ${!e.energyUnit ? 'selected' : ''}>Aucune</option>
              <option value="m" ${e.energyUnit === 'm' ? 'selected' : ''}>Distance · m</option>
              <option value="km" ${e.energyUnit === 'km' ? 'selected' : ''}>Distance · km</option>
              <option value="cal" ${e.energyUnit === 'cal' ? 'selected' : ''}>Calories</option>
              <option value="min" ${e.energyUnit === 'min' ? 'selected' : ''}>Temps · min</option>
              <option value="s" ${e.energyUnit === 's' ? 'selected' : ''}>Temps · sec</option>
              <option value="reps" ${e.energyUnit === 'reps' ? 'selected' : ''}>Répétitions</option>
            </select></label>
            <label>Valeur cible<input class="inp" type="text" value="${h(e.energyTarget || '')}" placeholder="400" oninput="editorExos[${i}].energyTarget=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
            <label>Intensité énergétique<input class="inp" type="text" value="${h(e.energyIntensity || '')}" placeholder="80% FCmax, Z3, RPE 7…" oninput="editorExos[${i}].energyIntensity=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
            <label>Temps d’effort<input class="inp" type="text" value="${h(e.workTime || '')}" placeholder="30 s" oninput="editorExos[${i}].workTime=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
            <label>Temps de récupération<input class="inp" type="text" value="${h(e.restTime || '')}" placeholder="15 s" oninput="editorExos[${i}].restTime=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
            <label>Type de terrain<select class="inp" onchange="editorExos[${i}].fieldType=this.value;if(typeof markEditorDirty==='function')markEditorDirty()">${fieldOptions}</select></label>` : ''}
            ${editorBlocks.length > 1 ? `<label>Bloc${editorMoveSelectHTML(i)}</label>` : ''}
            ${!isEnergetic && e.exType === 'energetique' ? `<label>Temps d’effort<input class="inp" type="text" value="${h(e.workTime || '')}" placeholder="30 s" oninput="editorExos[${i}].workTime=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
              <label>Temps de récupération<input class="inp" type="text" value="${h(e.restTime || '')}" placeholder="15 s" oninput="editorExos[${i}].restTime=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>` : ''}
          </div>
          <label>Description du mouvement<textarea class="inp" rows="2" placeholder="Repères techniques (facultatifs)" oninput="editorExos[${i}].desc=this.value;if(typeof markEditorDirty==='function')markEditorDirty()">${h(e.desc || '')}</textarea></label>
          <label>Consigne pour le client<input class="inp" type="text" value="${h(e.comment || '')}" placeholder="Optionnel" oninput="editorExos[${i}].comment=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
          ${specialSetControlsHTML(e, i)}
          <div style="display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.55rem">
            <button type="button" class="btn btn-ghost btn-sm" onclick="edMoveUp(${i})">↑ Monter</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="edMoveDown(${i})">↓ Descendre</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="edShowCopyParams(${i})">Copier les réglages</button>
            ${!isCircuit && !inSuperset ? `<button type="button" class="btn btn-ghost btn-sm" onclick="edAddSuperset(${i})">Créer un superset</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" onclick="edRemoveEx(${i})">Supprimer le mouvement</button>
          </div>
        </div>
      </details>
      <button type="button" class="ed-row-icon ed-ex-action-copy" title="Copier les paramètres" aria-label="Copier les paramètres" onclick="edShowCopyParams(${i})">⧉</button>
      <button type="button" class="ed-row-icon ed-ex-action-delete danger" title="Supprimer le mouvement" aria-label="Supprimer le mouvement" onclick="edRemoveEx(${i})">🗑</button>
    </div>
    <div class="ed-ex-quick-settings" aria-label="Réglages rapides du mouvement">
      <label class="ed-ex-quick-field"><span>Travail</span><select class="inp" aria-label="Type de travail" onchange="editorExos[${i}].exType=this.value;if(typeof markEditorDirty==='function')markEditorDirty()">
        <option value="musculaire" ${(e.exType || 'musculaire') === 'musculaire' ? 'selected' : ''}>Musculaire</option>
        <option value="energetique" ${e.exType === 'energetique' ? 'selected' : ''}>Énergétique</option>
      </select></label>
      <label class="ed-ex-quick-field"><span>Charge</span><select class="inp" aria-label="Type de charge" onchange="editorExos[${i}].loadMode=this.value;if(typeof markEditorDirty==='function')markEditorDirty()">
        <option value="" ${!e.loadMode ? 'selected' : ''}>Sans cible</option>
        <option value="percent" ${e.loadMode === 'percent' ? 'selected' : ''}>% 1RM</option>
        <option value="kg" ${e.loadMode === 'kg' ? 'selected' : ''}>kg</option>
        <option value="rpe" ${e.loadMode === 'rpe' ? 'selected' : ''}>RPE</option>
        <option value="rir" ${e.loadMode === 'rir' ? 'selected' : ''}>RIR</option>
      </select></label>
      <label class="ed-ex-quick-field"><span>Cible</span><input class="inp" type="text" value="${h(e.loadValue || '')}" placeholder="80-85" aria-label="Cible de charge" oninput="editorExos[${i}].loadValue=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
      <label class="ed-ex-quick-field"><span>Tempo</span><input class="inp" type="text" value="${h(e.tst || '')}" placeholder="2-0-2" aria-label="Tempo" oninput="editorExos[${i}].tst=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
      <label class="ed-ex-quick-field"><span>Repos mouvement</span><input class="inp" type="text" value="${h(e.restEx || '')}" placeholder="2 min" aria-label="Repos après le mouvement" oninput="editorExos[${i}].restEx=this.value;if(typeof markEditorDirty==='function')markEditorDirty()"></label>
    </div>
  </div>`;
}

function edCloseExerciseSettings(button) {
  const details = button?.closest('.ed-row-more');
  if (details) details.open = false;
}

function edBreakSupersetGroup(startIdx, length) {
  for (let offset = 0; offset < length; offset++) {
    if (editorExos[startIdx + offset]) editorExos[startIdx + offset].superset = false;
  }
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function specialSetControlsHTML(ex, index) {
  const drop = ex.dropSet || {};
  const backoff = ex.backoffSet || {};
  const seriesLoadLabel = { percent: '% 1RM', kg: 'kg', rpe: 'RPE', rir: 'RIR' }[ex.loadMode] || '% 1RM';
  const seriesLoadMax = ex.loadMode === 'kg' ? '' : 'max="100"';
  const clusterText = data => (data.clusterSplit || []).map(part =>
    `${part.value}${part.type === 'time' ? 's' : part.type === 'meters' ? 'm' : ''}`).join('+');
  const mainSeriesRows = ex.variableSeries ? Array.from({ length: Math.max(1, Number(ex.sets) || 3) }, (_, rowIndex) => {
    const row = ex.seriesData?.[rowIndex] || {};
    return `<div style="display:grid;grid-template-columns:repeat(3,minmax(70px,1fr));gap:.35rem;align-items:end">
      <strong style="font-size:.55rem;color:var(--gold)">Série ${rowIndex + 1}</strong>
      <label style="font-size:.55rem;color:var(--muted)">Reps<input class="inp" type="text" value="${h(row.reps ?? ex.reps ?? '')}" ${ex.maxReps ? 'disabled' : ''} onchange="updateMainVariableSeriesRow(${index},${rowIndex},'reps',this.value)"></label>
      <label style="font-size:.55rem;color:var(--muted)">Intensité ${h(seriesLoadLabel)}<input class="inp" type="number" min="0" step="0.5" ${seriesLoadMax} value="${h(row.intensity ?? ex.loadValue ?? '')}" onchange="updateMainVariableSeriesRow(${index},${rowIndex},'intensity',this.value)"></label>
    </div>`;
  }).join('') : '';
  const renderSchemeRows = (kind, rows, bonus = false) => (rows || []).map((row, rowIndex) => `<div style="display:grid;grid-template-columns:repeat(3,minmax(70px,1fr));gap:.35rem;align-items:end">
    <strong style="font-size:.55rem;color:${bonus ? '#34d399' : '#60a5fa'}">${bonus ? 'Bonus' : 'Série'} ${rowIndex + 1}</strong>
    <label style="font-size:.55rem;color:var(--muted)">Reps<input class="inp" type="text" value="${h(row.reps ?? '')}" ${dataFor(kind).maxReps && !bonus ? 'disabled' : ''} onchange="updateSpecialSchemeRow(${index},'${kind}',${rowIndex},'reps',this.value,${bonus})"></label>
    <label style="font-size:.55rem;color:var(--muted)">Charge %<input class="inp" type="number" min="1" max="100" value="${h(row.intensity ?? '')}" onchange="updateSpecialSchemeRow(${index},'${kind}',${rowIndex},'intensity',this.value,${bonus})"></label>
  </div>`).join('');
  function dataFor(kind) { return kind === 'dropSet' ? drop : backoff; }
  const control = (kind, title, data) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:.5rem;align-items:end;padding:.65rem;background:var(--surface);border-radius:.75rem">
    <strong style="font-size:.65rem;color:${kind === 'dropSet' ? '#fb923c' : '#60a5fa'}">${title}</strong>
    <label style="font-size:.58rem;color:var(--muted)">Séries<input class="inp" type="number" min="1" value="${data.sets || (kind === 'dropSet' ? 1 : 3)}" onchange="updateSpecialSchemeCount(${index},'${kind}',this.value)" style="margin-top:.25rem"></label>
    <label style="font-size:.58rem;color:var(--muted)">Répétitions<input class="inp" type="text" value="${h(data.reps || (kind === 'dropSet' ? '10' : '8'))}" placeholder="8 ou 8-10" ${data.maxReps ? 'disabled' : ''} onchange="editorExos[${index}].${kind}.reps=this.value;if(typeof markEditorDirty==='function')markEditorDirty()" style="margin-top:.25rem"></label>
    <label style="font-size:.58rem;color:var(--muted)">Charge · % ${kind === 'dropSet' ? 'précédente' : 'Top set'}<input class="inp" type="number" min="1" max="100" value="${data.pct || (kind === 'dropSet' ? 70 : 80)}" onchange="editorExos[${index}].${kind}.pct=Math.min(100,Math.max(1,Number(this.value)||1));if(typeof markEditorDirty==='function')markEditorDirty()" style="margin-top:.25rem"></label>
    ${kind === 'backoffSet' ? `<label style="font-size:.58rem;color:var(--muted)">Variante<select class="inp" onchange="editorExos[${index}].backoffSet.variant=this.value;if(typeof markEditorDirty==='function')markEditorDirty()" style="margin-top:.25rem"><option value="" ${!data.variant ? 'selected' : ''}>Back-off</option><option value="plateau" ${data.variant === 'plateau' ? 'selected' : ''}>Plateau</option></select></label>` : ''}
    <label style="font-size:.58rem;color:var(--muted)">Unité<select class="inp" onchange="editorExos[${index}].${kind}.repsMode=this.value;if(typeof markEditorDirty==='function')markEditorDirty()" style="margin-top:.25rem"><option value="reps" ${!data.repsMode || data.repsMode === 'reps' ? 'selected' : ''}>Reps</option><option value="meters" ${data.repsMode === 'meters' ? 'selected' : ''}>Mètres</option><option value="time" ${data.repsMode === 'time' ? 'selected' : ''}>Secondes</option></select></label>
    <label style="font-size:.58rem;color:var(--muted)">Repos cluster<input class="inp" type="text" value="${h(data.clusterRest || '')}" placeholder="1:00" oninput="editorExos[${index}].${kind}.clusterRest=this.value;if(typeof markEditorDirty==='function')markEditorDirty()" style="margin-top:.25rem"></label>
    <label style="font-size:.58rem;color:var(--muted)">Cluster (ex. 4+4 ou 3+3s)<input class="inp" type="text" value="${h(clusterText(data))}" placeholder="Optionnel" onchange="updateSpecialSchemeCluster(${index},'${kind}',this.value)" style="margin-top:.25rem"></label>
    <label style="display:flex;align-items:center;gap:.35rem;font-size:.58rem;color:var(--muted)"><input type="checkbox" ${data.maxReps ? 'checked' : ''} onchange="toggleSchemeMaxReps(${index},'${kind}',this.checked)"> Max reps</label>
    <label style="display:flex;align-items:center;gap:.35rem;font-size:.58rem;color:var(--muted)"><input type="checkbox" ${data.variableSeries ? 'checked' : ''} onchange="toggleSpecialSchemeVariable(${index},'${kind}',this.checked)"> Charge/reps variables par série ⚡</label>
    <div style="display:grid;grid-column:1/-1;gap:.3rem">${data.variableSeries ? renderSchemeRows(kind, data.seriesData) : ''}</div>
    <div style="display:flex;grid-column:1/-1;align-items:center;gap:.35rem;flex-wrap:wrap">
      <button type="button" class="btn btn-ghost btn-sm" onclick="changeSpecialSchemeBonus(${index},'${kind}',1)">+⭐ ${kind === 'dropSet' ? 'D' : 'B'}</button>
      <button type="button" class="btn btn-ghost btn-sm" ${data.bonusSeriesData?.length ? '' : 'disabled'} onclick="changeSpecialSchemeBonus(${index},'${kind}',-1)">−⭐</button>
    </div>
    <div style="display:grid;grid-column:1/-1;gap:.3rem">${renderSchemeRows(kind, data.bonusSeriesData, true)}</div>
  </div>`;
  return `<section style="display:flex;flex-direction:column;gap:.5rem;padding:.75rem;border:1px solid var(--border);border-radius:.9rem">
    <div style="font-size:.62rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase">Séries spéciales · consignes de charge et de reps</div>
    <div style="display:flex;gap:.75rem;flex-wrap:wrap">
      <label style="display:flex;align-items:center;gap:.35rem;font-size:.65rem;color:var(--text)"><input type="checkbox" ${ex.maxReps ? 'checked' : ''} onchange="toggleExerciseMaxReps(${index},this.checked)"> Série principale en max reps</label>
      <label style="display:flex;align-items:center;gap:.35rem;font-size:.65rem;color:var(--text)"><input type="checkbox" ${ex.variableSeries ? 'checked' : ''} onchange="toggleMainVariableSeries(${index},this.checked)"> Intensité variable par série ⚡</label>
      <label style="display:flex;align-items:center;gap:.35rem;font-size:.65rem;color:var(--text)"><input type="checkbox" ${ex.chargeSuivi ? 'checked' : ''} onchange="editorExos[${index}].chargeSuivi=this.checked;markEditorDirty()"> Suivre la charge réalisée</label>
      <label style="display:flex;align-items:center;gap:.35rem;font-size:.65rem;color:var(--text)"><input type="checkbox" ${ex.dropSet ? 'checked' : ''} onchange="toggleExerciseScheme(${index},'dropSet',this.checked)"> Ajouter un drop set</label>
      <label style="display:flex;align-items:center;gap:.35rem;font-size:.65rem;color:var(--text)"><input type="checkbox" ${ex.backoffSet ? 'checked' : ''} onchange="toggleExerciseScheme(${index},'backoffSet',this.checked)"> Ajouter un back-off</label>
    </div>
    ${ex.variableSeries ? `<div style="display:grid;gap:.3rem">${mainSeriesRows}</div>` : ''}
    <label style="display:flex;flex-direction:column;gap:.3rem;font-size:.6rem;color:var(--muted)">Complexe haltéro · une ligne par mouvement
      <textarea class="inp" rows="2" placeholder="1 Power clean&#10;1 Jerk" onchange="updateHalteroComplex(${index},this.value)">${h((ex.haltereoComplex || []).map(step => `${step.reps || 1} ${step.movement || step.name || ''}`.trim()).join('\n'))}</textarea>
    </label>
    ${ex.dropSet ? control('dropSet','DROP SET',drop) : ''}
    ${ex.backoffSet ? control('backoffSet','BACK-OFF',backoff) : ''}
  </section>`;
}

function toggleMainVariableSeries(index, enabled) {
  const exercise = editorExos[index];
  if (!exercise) return;
  exercise.variableSeries = enabled;
  if (enabled) {
    exercise.loadMode ||= 'percent';
    exercise.seriesData = Array.from({ length: Math.max(1, Number(exercise.sets) || 3) }, (_, i) => exercise.seriesData?.[i] || {
    reps: exercise.reps || '', intensity: exercise.loadValue || ''
    });
  } else exercise.seriesData = [];
  markEditorDirty();
  renderEditorExos();
}

function updateMainVariableSeriesRow(index, rowIndex, field, value) {
  const exercise = editorExos[index];
  if (!exercise?.seriesData?.[rowIndex]) return;
  const numeric = Math.max(0, Number(value) || 0);
  exercise.seriesData[rowIndex][field] = field === 'intensity' && exercise.loadMode !== 'kg' ? Math.min(100, numeric) : (field === 'intensity' ? numeric : value);
  markEditorDirty();
}

function updateHalteroComplex(index, value) {
  const exercise = editorExos[index];
  if (!exercise) return;
  exercise.haltereoComplex = String(value || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const match = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    return match ? { reps: Math.max(1, Number(match[1]) || 1), movement: match[2].trim() } : { reps: 1, movement: line };
  });
  markEditorDirty();
}

function toggleExerciseMaxReps(index, enabled) {
  if (!editorExos[index]) return;
  editorExos[index].maxReps = enabled;
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function toggleExerciseScheme(index, kind, enabled) {
  const exercise = editorExos[index];
  if (!exercise) return;
  if (!enabled) delete exercise[kind];
  else exercise[kind] = kind === 'dropSet'
    ? { sets: 1, reps: 10, pct: 70, maxReps: false, repsMode: 'reps', clusterSplit: [], clusterRest: '', variableSeries: false, seriesData: [], bonusSeriesData: [] }
    : { sets: 3, reps: 8, pct: 80, maxReps: false, repsMode: 'reps', clusterSplit: [], clusterRest: '', variableSeries: false, seriesData: [], bonusSeriesData: [], variant: 'plateau' };
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function updateSpecialSchemeCount(index, kind, value) {
  const scheme = editorExos[index]?.[kind];
  if (!scheme) return;
  scheme.sets = Math.max(1, Number(value) || 1);
  if (scheme.variableSeries) {
    scheme.seriesData = Array.from({ length: scheme.sets }, (_, i) => scheme.seriesData?.[i] || {
      reps: scheme.reps || (kind === 'dropSet' ? 10 : 8), intensity: scheme.pct || (kind === 'dropSet' ? 70 : 80)
    });
  }
  markEditorDirty();
  renderEditorExos();
}

function toggleSpecialSchemeVariable(index, kind, enabled) {
  const scheme = editorExos[index]?.[kind];
  if (!scheme) return;
  scheme.variableSeries = enabled;
  if (enabled) scheme.seriesData = Array.from({ length: Math.max(1, Number(scheme.sets) || 1) }, (_, i) => scheme.seriesData?.[i] || {
    reps: scheme.reps || (kind === 'dropSet' ? 10 : 8), intensity: scheme.pct || (kind === 'dropSet' ? 70 : 80)
  });
  else scheme.seriesData = [];
  markEditorDirty();
  renderEditorExos();
}

function updateSpecialSchemeRow(index, kind, rowIndex, field, value, bonus = false) {
  const scheme = editorExos[index]?.[kind];
  const rows = bonus ? scheme?.bonusSeriesData : scheme?.seriesData;
  if (!rows?.[rowIndex]) return;
  rows[rowIndex][field] = field === 'intensity' ? Math.min(100, Math.max(1, Number(value) || 1)) : value;
  markEditorDirty();
}

function changeSpecialSchemeBonus(index, kind, amount) {
  const scheme = editorExos[index]?.[kind];
  if (!scheme) return;
  scheme.bonusSeriesData ||= [];
  if (amount > 0) scheme.bonusSeriesData.push({ reps: scheme.reps || (kind === 'dropSet' ? 10 : 8), intensity: scheme.pct || (kind === 'dropSet' ? 70 : 80) });
  else scheme.bonusSeriesData.pop();
  markEditorDirty();
  renderEditorExos();
}

function updateSpecialSchemeCluster(index, kind, value) {
  const scheme = editorExos[index]?.[kind];
  if (!scheme) return;
  scheme.clusterSplit = String(value || '').split('+').map(part => {
    const token = part.trim().toLowerCase();
    const type = token.endsWith('s') ? 'time' : token.endsWith('m') ? 'meters' : 'reps';
    return { type, value: parseFloat(token.replace(/[sm]$/, '')) || 0 };
  }).filter(part => part.value > 0);
  markEditorDirty();
}

function toggleSchemeMaxReps(index, kind, enabled) {
  if (!editorExos[index]?.[kind]) return;
  editorExos[index][kind].maxReps = enabled;
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
}

function supersetEditorCard(items, startIdx, col) {
  const num = startIdx+1;
  // Get common sets value from first item (or empty if different)
  const firstEx = items[0]?.ex;
  const commonSets = firstEx?.sets || '';
  // Rest after superset - stored in first exercise
  const restAfterSuperset = firstEx?.restEx || '';
  
  const itemsHTML = items.map((item, j) => {
    const e = item.ex; const i = item.idx;
    const letter = String.fromCharCode(65+j);
    return `<div style="padding:1rem;${j<items.length-1?'border-right:1px solid rgba(240,165,0,.2);':''}display:flex;flex-direction:column;gap:.6rem">
      <div style="display:flex;align-items:center;gap:.5rem;margin-bottom:.25rem">
        <span style="width:1.75rem;height:1.75rem;background:${j===0?'var(--gold)':'rgba(240,165,0,.3)'};color:${j===0?'#1a0900':'var(--gold)'};${j===0?'':'border:1px solid rgba(240,165,0,.5);'}border-radius:.5rem;display:flex;align-items:center;justify-content:center;font-family:'Barlow Condensed',sans-serif;font-size:.8rem;font-weight:900;flex-shrink:0">${num}${letter}</span>
        <span class="ex-title-span-${i}" style="font-family:'Barlow Condensed',sans-serif;font-size:.85rem;font-weight:900;font-style:italic;color:${e.name?'var(--text)':'var(--muted)'}">${h(e.name||'Exercice '+letter)}</span>
        ${editorMoveSelectHTML(i)}
      </div>
      ${dbSelectorsHTML(i,'ss')}
      <input type="text" class="inp" value="${h(e.name||'')}" placeholder="Nom exercice ${letter}" oninput="editorExos[${i}].name=this.value;document.querySelectorAll('.ex-title-span-${i}').forEach(s=>s.textContent=this.value||'Exercice ${letter}')" style="font-size:.8rem">
      ${supersetExFields(e,i)}
      ${specialSetControlsHTML(e,i)}
      <input type="text" class="inp" value="${h(e.comment||'')}" placeholder="Commentaire ${letter}..." oninput="editorExos[${i}].comment=this.value" style="font-size:.75rem">
    </div>`;
  }).join('');
  
  return `<div style="border:1px solid rgba(240,165,0,.35);border-radius:1.25rem;overflow:hidden;background:rgba(240,165,0,.03)" id="ex-card-${startIdx}">
    <div style="background:rgba(240,165,0,.12);border-bottom:1px solid rgba(240,165,0,.25);padding:.75rem 1rem;display:flex;align-items:center;gap:.75rem;flex-wrap:wrap">
      <span style="background:var(--gold);color:#1a0900;padding:.25rem .75rem;border-radius:.5rem;font-family:'Barlow Condensed',sans-serif;font-size:.8rem;font-weight:900;font-style:italic;flex-shrink:0">⇄ SUPERSET ${num}</span>
      
      <!-- Global Sets Field -->
      <div style="display:flex;align-items:center;gap:.5rem;margin-right:auto">
        <span style="font-size:.55rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted)">Séries:</span>
        <input type="number" class="inp" value="${h(commonSets)}" placeholder="4" 
               oninput="edUpdateSupersetSets(${startIdx}, ${items.length}, this.value)" 
               style="width:60px;font-size:.8rem;padding:.3rem .5rem">
      </div>
      
      <!-- Rest After Superset -->
      <div style="display:flex;align-items:center;gap:.5rem">
        <span style="font-size:.55rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted)">Récup après:</span>
        <input type="text" class="inp" value="${h(restAfterSuperset)}" placeholder="120s" 
               oninput="edUpdateSupersetRest(${startIdx}, ${items.length}, this.value)" 
               style="width:70px;font-size:.8rem;padding:.3rem .5rem">
      </div>
      
      <div style="display:flex;gap:.4rem;flex-shrink:0;flex-wrap:wrap;margin-left:auto">
        <button onclick="edMoveUp(${startIdx})" class="btn btn-ghost btn-sm" style="padding:.25rem .5rem">↑</button>
        <button onclick="edMoveDown(${startIdx+items.length-1})" class="btn btn-ghost btn-sm" style="padding:.25rem .5rem">↓</button>
        <button onclick="edAddToSuperset(${startIdx},${items.length})" class="btn btn-ghost btn-sm" style="padding:.25rem .5rem;color:var(--green);border-color:rgba(16,185,129,.3)">+ Ajouter</button>
        <button onclick="edBreakSuperset(${startIdx})" class="btn btn-ghost btn-sm" style="padding:.25rem .5rem;color:#f87171;border-color:rgba(248,113,113,.3)">Casser SS</button>
        ${items.map((item,j)=>`<button onclick="edRemoveEx(${item.idx})" class="btn btn-danger btn-sm" style="padding:.25rem .5rem">🗑 ${String.fromCharCode(65+j)}</button>`).join('')}
      </div>
    </div>
    <div style="display:grid;grid-template-columns:${items.map(()=>'1fr').join(' ')};gap:0">${itemsHTML}</div>
  </div>`;
}

function supersetExFields(e, i) {
  return `<div style="display:flex;flex-direction:column;gap:.5rem">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">
      <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Reps</label><input type="text" class="inp" value="${h(e.reps||'')}" placeholder="10-12" oninput="editorExos[${i}].reps=this.value" style="font-size:.8rem"></div>
      <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Tempo</label><input type="text" class="inp" value="${h(e.tst||'')}" placeholder="2-0-2" oninput="editorExos[${i}].tst=this.value" style="font-size:.8rem"></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">
      <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Séries (indiv.)</label><input type="number" class="inp" value="${h(e.sets||'')}" placeholder="4" oninput="editorExos[${i}].sets=this.value" style="font-size:.8rem"></div>
      <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">RPE cible</label><input type="text" class="inp" value="${h(e.rpeTarget||'')}" placeholder="7-8" oninput="editorExos[${i}].rpeTarget=this.value" style="font-size:.8rem"></div>
    </div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Récup série</label><input type="text" class="inp" value="${h(e.restSet||'')}" placeholder="90s" oninput="editorExos[${i}].restSet=this.value" style="font-size:.8rem"></div>
  </div>`;
}

// Update sets for all exercises in superset
function edUpdateSupersetSets(startIdx, groupLength, value) {
  for (let i = 0; i < groupLength; i++) {
    if (editorExos[startIdx + i]) {
      editorExos[startIdx + i].sets = value;
    }
  }
  if(typeof markEditorDirty==='function')markEditorDirty();
}

// Update rest after superset (stored in first exercise)
function edUpdateSupersetRest(startIdx, groupLength, value) {
  if (editorExos[startIdx]) {
    editorExos[startIdx].restEx = value;
  }
  if(typeof markEditorDirty==='function')markEditorDirty();
}

function circuitExFields(e, i) {
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Répétitions</label><input type="text" class="inp" value="${h(e.reps||'')}" placeholder="10-12" oninput="editorExos[${i}].reps=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Tempo</label><input type="text" class="inp" value="${h(e.tst||'')}" placeholder="20s" oninput="editorExos[${i}].tst=this.value" style="font-size:.8rem"></div>
  </div>`;
}

function classicExFields(e, i, compact=false) {
  const grid = compact ? 'grid-template-columns:1fr 1fr' : 'grid-template-columns:repeat(5,1fr)';
  return `<div style="display:grid;${grid};gap:.5rem">
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Reps</label><input type="text" class="inp" value="${h(e.reps||'')}" placeholder="10-12" oninput="editorExos[${i}].reps=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Tempo</label><input type="text" class="inp" value="${h(e.tst||'')}" placeholder="2-0-2" oninput="editorExos[${i}].tst=this.value" style="font-size:.8rem"></div>
    ${!compact?`<div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Séries</label><input type="number" class="inp" value="${h(e.sets||'')}" placeholder="4" oninput="editorExos[${i}].sets=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Récup série</label><input type="text" class="inp" value="${h(e.restSet||'')}" placeholder="90s" oninput="editorExos[${i}].restSet=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">RPE cible</label><input type="text" class="inp" value="${h(e.rpeTarget||'')}" placeholder="7-8" oninput="editorExos[${i}].rpeTarget=this.value" style="font-size:.8rem"></div>`:''}
  </div>
  ${!compact?`<div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Récup après cet exercice</label><input type="text" class="inp" value="${h(e.restEx||'')}" placeholder="120s" oninput="editorExos[${i}].restEx=this.value" style="font-size:.8rem"></div>`:''}`;
}

function energeticExFields(e, i) {
  return `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:.5rem">
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Temps effort</label><input type="text" class="inp" value="${h(e.workTime||'')}" placeholder="20s" oninput="editorExos[${i}].workTime=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Temps récup</label><input type="text" class="inp" value="${h(e.restTime||'')}" placeholder="10s" oninput="editorExos[${i}].restTime=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Reps</label><input type="text" class="inp" value="${h(e.reps||'')}" placeholder="10" oninput="editorExos[${i}].reps=this.value" style="font-size:.8rem"></div>
    <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Séries</label><input type="number" class="inp" value="${h(e.sets||'')}" placeholder="4" oninput="editorExos[${i}].sets=this.value" style="font-size:.8rem"></div>
  </div>
  <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">Récup entre séries</label><input type="text" class="inp" value="${h(e.restSet||'')}" placeholder="60s" oninput="editorExos[${i}].restSet=this.value" style="font-size:.8rem"></div>
  <div><label style="display:block;font-size:.55rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;margin-bottom:.3rem">RPE cible</label><input type="text" class="inp" value="${h(e.rpeTarget||'')}" placeholder="7-8" oninput="editorExos[${i}].rpeTarget=this.value" style="font-size:.8rem"></div>`;
}

// DB search
function edUpdateZone(idx, prefix, zone) {
  if (!edDropdownState[idx]) edDropdownState[idx] = {};
  edDropdownState[idx].zone = zone;
  edDropdownState[idx].pattern = '';
  edDropdownState[idx].exId = '';
  renderEditorExos();
}
function edUpdatePattern(idx, prefix, pattern) {
  if (!edDropdownState[idx]) edDropdownState[idx] = {};
  edDropdownState[idx].pattern = pattern;
  edDropdownState[idx].exId = '';
  renderEditorExos();
}
function edPickEx(idx, prefix, exId) {
  if (!exId) return;
  const ex = exerciseDb.find(e => e.id === exId); if (!ex||!editorExos[idx]) return;
  if (!edDropdownState[idx]) edDropdownState[idx] = {};
  edDropdownState[idx].exId = exId;
  editorExos[idx].name = ex.name;
  editorExos[idx].desc = ex.desc||'';
  editorExos[idx].video = ex.video||'';
  editorExos[idx].photo = ex.photo||'';
  renderEditorExos();
  toast(ex.name+' chargé','i');
}

function edMoveUp(i) { if(i<=0)return; [editorExos[i-1],editorExos[i]]=[editorExos[i],editorExos[i-1]]; edDropdownState={}; if(typeof markEditorDirty==='function')markEditorDirty(); renderEditorExos(); }
function edMoveDown(i) { if(i>=editorExos.length-1)return; [editorExos[i],editorExos[i+1]]=[editorExos[i+1],editorExos[i]]; edDropdownState={}; if(typeof markEditorDirty==='function')markEditorDirty(); renderEditorExos(); }
function edRemoveEx(i) { 
  if(editorExos.length<=1){toast('Au moins 1 exercice requis','w');return;} 
  
  // Vérifier si l'exercice supprimé avait superset=true (pointait vers un suivant)
  const removedHadSuperset = editorExos[i].superset === true;
  
  // Si l'exercice précédent pointait vers celui-ci
  const prevHadSuperset = (i > 0 && editorExos[i-1].superset === true);
  
  // Sauvegarder l'état du suivant avant suppression
  const nextHadSuperset = (i < editorExos.length - 1) && (editorExos[i+1].superset === true);
  
  // Supprimer l'exercice
  editorExos.splice(i,1); 
  
  // Gérer la cohérence du superset après suppression
  if (prevHadSuperset) {
    // L'exercice précédent pointait vers l'exercice supprimé
    if (removedHadSuperset && i < editorExos.length) {
      // L'exercice supprimé pointait aussi vers un suivant
      // On ne redonne superset=true au suivant que si le suivant était aussi un maillon intermédiaire
      if (nextHadSuperset) {
        editorExos[i].superset = true;
      }
      // Sinon, le suivant était le dernier du superset (superset=false)
      // On ne change rien, il reste le dernier
    } else {
      // L'exercice supprimé n'avait pas superset=true (c'était le dernier du superset)
      // Donc on a: prev -> removed (dernier)
      // Après suppression: prev devient le dernier, il ne doit plus avoir superset=true
      editorExos[i-1].superset = false;
    }
  }
  
  edDropdownState={}; 
  if(typeof markEditorDirty==='function')markEditorDirty(); 
  renderEditorExos(); 
}

function edAddSuperset(i) {
  const blockId = editorExos[i]?.blockId;
  editorExos[i].superset = true;
  // Insère un exercice vide après i (ne prend pas l'exercice suivant)
  editorExos.splice(i+1, 0, { name:'', desc:'', video:'', photo:'', reps:'', tst:'', sets:'', restSet:'', restEx:'', rpeTarget:'', comment:'', superset:false, exType:'musculaire', blockId });
  edDropdownState = {}; if(typeof markEditorDirty==='function')markEditorDirty(); renderEditorExos(); toast('Superset créé','i');
}

function edAddToSuperset(startIdx, groupLength) {
  const lastIdx = startIdx + groupLength - 1;
  editorExos[lastIdx].superset = true;
  editorExos.splice(lastIdx+1, 0, { name:'', desc:'', video:'', photo:'', reps:'', tst:'', sets:'', restSet:'', restEx:'', rpeTarget:'', comment:'', superset:false, exType:'musculaire', blockId:editorExos[lastIdx].blockId });
  edDropdownState = {}; if(typeof markEditorDirty==='function')markEditorDirty(); renderEditorExos(); toast('Exercice ajouté au superset','i');
}

function edBreakSuperset(startIdx) {
  if (editorExos[startIdx]) editorExos[startIdx].superset = false;
  edDropdownState = {}; if(typeof markEditorDirty==='function')markEditorDirty(); renderEditorExos(); toast('Superset cassé','i');
}

// Copie des paramètres d'un exercice à l'autre
function edShowCopyParams(fromIdx) {
  _copyParamsFrom = fromIdx;
  const list = document.getElementById('copy-params-list'); if (!list) return;
  list.innerHTML = editorExos.map((e,i) => i !== fromIdx
    ? `<button onclick="edDoCopyParams(${i})" class="btn btn-ghost" style="width:100%;text-align:left;margin-bottom:.5rem;font-size:.8rem">Exo ${i+1}: ${h(e.name||'Sans nom')}</button>`
    : '').join('');
  openModal('modal-copy-params');
}
function edDoCopyParams(toIdx) {
  if (_copyParamsFrom === -1) return;
  const from = editorExos[_copyParamsFrom]; const to = editorExos[toIdx];
  to.reps = from.reps; to.tst = from.tst; to.sets = from.sets;
  to.restSet = from.restSet; to.restEx = from.restEx; to.rpeTarget = from.rpeTarget;
  closeModal('modal-copy-params'); renderEditorExos(); toast('Paramètres copiés','s');
}

function addExEditor(blockId) {
  editorBlocks = normalizeEditorBlocks(editorBlocks, editorExos);
  const targetBlockId = editorBlocks.some(block => block.id === blockId) ? blockId : editorBlocks[editorBlocks.length - 1].id;
  const newIndex = editorExos.length;
  collapsedEditorBlocks.delete(targetBlockId);
  editorExos.push({ name:'', desc:'', video:'', photo:'', reps:'', tst:'', sets:'', restSet:'', restEx:'', rpeTarget:'', comment:'', superset:false, exType:'musculaire', blockId:targetBlockId });
  if (currentSessMode === 'circuit') syncEditorCircuitRounds({ onlyMissing: true });
  if (typeof markEditorDirty === 'function') markEditorDirty();
  renderEditorExos();
  setTimeout(() => {
    const row = document.getElementById(`ex-card-${newIndex}`);
    row?.scrollIntoView({ behavior:'smooth', block:'nearest' });
    row?.querySelector('.ed-ex-name input')?.focus();
  }, 80);
}

async function saveFullSession() {
  const cId = getEdCycleId();
  const sess = getEdSess();
  const rest = document.getElementById('ed-rest').value.trim()||'45s';
  const tours = document.getElementById('ed-tours').value.trim()||'3';
  const comment = document.getElementById('ed-sess-comment').value.trim();
  const type = document.getElementById('ed-session-type')?.value || currentSessType || 'physical';
  currentSessType = type;
  const workoutFormat = document.getElementById('ed-workout-format')?.value || 'standard';
  const workoutConfig = readWorkoutConfig();
  const energeticBlocks = parseEnergeticBlocks(document.getElementById('ed-energetic-blocks')?.value);
  const energetic = type === 'energetic' ? {
    blocks: energeticBlocks,
    terrain: document.getElementById('ed-energetic-terrain')?.value || '',
    sport: document.getElementById('ed-energetic-sport')?.value.trim() || '',
    title: document.getElementById('ed-energetic-title')?.value.trim() || '',
    durationMin: document.getElementById('ed-energetic-duration')?.value || '',
    source: 'energetique'
  } : null;
  const exercises = JSON.parse(JSON.stringify(editorExos));
  if (type === 'energetic') exercises.forEach(exercise => { exercise.exType = 'energetique'; });
  const sessionData = { type, rest, tours, mode:currentSessMode, comment, exercises, blocks:JSON.parse(JSON.stringify(editorBlocks)), energetic, mental: type === 'mental' ? { protocol: [], journalPrompt: '' } : null, workoutFormat, workoutConfig };
  
  // Utiliser la hiérarchie si disponible
  if (typeof getMicroById === 'function' && window._hierarchy) {
    const { currentMacro, currentMeso, currentMicro } = window._hierarchy;
    if (currentMacro && currentMeso && currentMicro) {
      const micro = getMicroById(currentMacro, currentMeso, currentMicro);
      if (micro) {
        micro.sessions = micro.sessions || {};
        micro.sessions[sess] = sessionData;
        if (type === 'energetic') {
          micro.energeticSessions_active ||= [];
          if (!micro.energeticSessions_active.includes(sess)) micro.energeticSessions_active.push(sess);
          micro.energeticSessions_active.sort((a, b) => Number(String(a).match(/\d+/)?.[0] || 0) - Number(String(b).match(/\d+/)?.[0] || 0));
        } else {
          micro.sessions_active ||= [];
          if (!micro.sessions_active.includes(sess)) {
            micro.sessions_active.push(sess);
            micro.sessions_active.sort();
          }
        }
        await saveHierarchy();
        if (typeof clearEditorDirty === 'function') clearEditorDirty();
        toast('Séance sauvegardée !','s');
        return true;
      }
    }
  }
  
  // Fallback sur l'ancienne structure
  const idx = clientProgram.findIndex(c => String(c.id) === String(cId)); if (idx===-1) return false;
  const cycle = clientProgram[idx];
  cycle.sessions ||= {};
  cycle.sessions[sess] = sessionData;
  if (type === 'energetic') cycle.energeticSessions_active = [...new Set([...(cycle.energeticSessions_active || []), sess])];
  else cycle.sessions_active = [...new Set([...(cycle.sessions_active || []), sess])].sort();
  try { await saveClientProgram(); if (typeof clearEditorDirty === 'function') clearEditorDirty(); toast('Séance sauvegardée !','s'); return true; } catch(e) { toast('Erreur sauvegarde','e'); return false; }
}

async function saveImportedSessionToEditor(importedSession, targetLetter) {
  if (!importedSession || !targetLetter) return false;
  const cycleId = getEdCycleId();
  const sessionData = {
    type: 'physical',
    rest: importedSession.rest || '45s',
    tours: importedSession.tours || '3',
    mode: importedSession.mode || 'classic',
    comment: importedSession.comment || '',
    exercises: JSON.parse(JSON.stringify(importedSession.exercises || [])),
    blocks: JSON.parse(JSON.stringify(importedSession.blocks || [])),
    energetic: null,
    mental: null,
    workoutFormat: importedSession.workoutFormat || 'standard',
    workoutConfig: JSON.parse(JSON.stringify(importedSession.workoutConfig || {}))
  };

  try {
    const hierarchy = window._hierarchy || {};
    const micro = hierarchy.currentMacro && hierarchy.currentMeso && cycleId && typeof getMicroById === 'function'
      ? getMicroById(hierarchy.currentMacro, hierarchy.currentMeso, cycleId)
      : null;
    if (micro) {
      micro.sessions = micro.sessions || {};
      micro.sessions[targetLetter] = sessionData;
      micro.sessions_active = [...new Set([...(micro.sessions_active || []), targetLetter])].sort();
      await saveHierarchy();
    } else {
      const cycle = clientProgram.find(item => String(item.id) === String(cycleId));
      if (!cycle) return false;
      cycle.sessions = cycle.sessions || {};
      cycle.sessions[targetLetter] = sessionData;
      cycle.sessions_active = [...new Set([...(cycle.sessions_active || []), targetLetter])].sort();
      await saveClientProgram();
    }
    rebuildEditorSessSelect(cycleId);
    rebuildCopyGrid();
    if (typeof renderClientGrid === 'function') renderClientGrid();
    return true;
  } catch (error) {
    console.error('Import SCApp vers DELTA impossible:', error);
    return false;
  }
}
window.saveImportedSessionToEditor = saveImportedSessionToEditor;

async function dupCycle() {
  const cId = getEdCycleId();
  
  // Utiliser la hiérarchie si disponible
  let original = null;
  let currentMacroId = window._hierarchy?.currentMacro;
  let currentMesoId = window._hierarchy?.currentMeso;
  
  if (currentMacroId && currentMesoId && cId && typeof getMicroById === 'function') {
    original = getMicroById(currentMacroId, currentMesoId, cId);
  }
  
  // Fallback sur clientProgram
  if (!original) {
    const cidx = clientProgram.findIndex(c => c.id === cId);
    if (cidx === -1) return;
    original = clientProgram[cidx];
  }
  
  // Utiliser addMicroCycle pour créer dans la hiérarchie si disponible
  if (currentMacroId && currentMesoId && typeof addMicroCycle === 'function') {
    const newMicroId = await addMicroCycle(currentMacroId, currentMesoId, original.focus + ' (copie)');
    const newMicro = getMicroById(currentMacroId, currentMesoId, newMicroId);
    if (newMicro) {
      newMicro.sessions = original.sessions ? JSON.parse(JSON.stringify(original.sessions)) : {};
      newMicro.sessions_active = original.sessions_active ? [...original.sessions_active] : [];
      await saveHierarchy();
      syncClientProgram();
      rebuildEditorSelects();
      renderClientGrid();
      if (typeof renderCycleStatus === 'function') renderCycleStatus();
      toast('Cycle dupliqué !', 's');
      return;
    }
  }
  
  // Fallback: créer dans clientProgram plat
  const newId = Math.max(...clientProgram.map(c => c.id)) + 1;
  const clone = {
    id: newId,
    focus: original.focus + ' (copie)',
    sessions: original.sessions ? JSON.parse(JSON.stringify(original.sessions)) : {},
    sessions_active: original.sessions_active ? [...original.sessions_active] : [],
    archived: false
  };
  
  clientProgram.push(clone);
  try { 
    await saveClientProgram(); 
    rebuildEditorSelects(); 
    renderClientGrid(); 
    if (typeof renderCycleStatus === 'function') renderCycleStatus();
    toast('Cycle dupliqué !', 's'); 
  } catch(e) { 
    toast('Erreur', 'e'); 
  }
}

async function dupSession() {
  const cId = getEdCycleId();
  const sess = getEdSess();
  const cidx = clientProgram.findIndex(c => c.id === cId); 
  if (cidx === -1) return;
  
  const currentCycle = clientProgram[cidx];
  const otherCycles = clientProgram.filter((c, i) => i !== cidx);
  const hasAvailableSlot = ['A', 'B', 'C', 'D'].some(l => !currentCycle.sessions_active.includes(l));
  
  const modalHtml = `
    <div id="modal-dup-session" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:420px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 40px rgba(0,0,0,0.3);border:1px solid var(--border)">
        <!-- Vue principale -->
        <div id="dup-main-view">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">⧉ Dupliquer ${sess}</h3>
            <button onclick="document.getElementById('modal-dup-session').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
          </div>
          
          <p style="color:var(--muted);margin-bottom:1.5rem;font-size:.9rem">Où souhaitez-vous dupliquer cette séance ?</p>
          
          <div style="display:flex;flex-direction:column;gap:.75rem;margin-bottom:1.5rem">
            ${hasAvailableSlot ? `
              <button onclick="_dupSessionSameCycle(${cId}, '${sess}')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem">
                <span style="font-size:1.75rem">📁</span>
                <div>
                  <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Dans ce cycle</div>
                  <div style="font-size:.75rem;color:var(--muted)">Cycle ${currentCycle.id}: ${h(currentCycle.focus)}</div>
                </div>
              </button>
            ` : ''}
            
            ${otherCycles.length > 0 ? `
              <button onclick="_showCycleSelectionView(${cId}, '${sess}')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem">
                <span style="font-size:1.75rem">🔄</span>
                <div>
                  <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Dans un autre cycle</div>
                  <div style="font-size:.75rem;color:var(--muted)">${otherCycles.length} cycle(s) existant(s)</div>
                </div>
              </button>
            ` : ''}
            
            <button onclick="_dupSessionNewCycle(${cId}, '${sess}')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem;background:rgba(16,185,129,0.08);border-color:rgba(16,185,129,0.25)">
              <span style="font-size:1.75rem">✨</span>
              <div>
                <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem;color:var(--green)">Nouveau cycle</div>
                <div style="font-size:.75rem;color:var(--muted)">Créer un cycle avec cette séance</div>
              </div>
            </button>
          </div>
          
          <button onclick="document.getElementById('modal-dup-session').remove()" class="btn" style="width:100%;padding:1rem">Annuler</button>
        </div>
        
        <!-- Vue sélection de cycle -->
        <div id="dup-cycles-view" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_showMainDupView()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Choisir un cycle</h3>
          </div>
          
          <div id="dup-cycles-list" style="display:flex;flex-direction:column;gap:.5rem;max-height:300px;overflow-y:auto;padding:.5rem;background:var(--surface);border-radius:1rem;margin-bottom:1.5rem">
            ${otherCycles.map(c => {
              const sessionsList = Array.isArray(c.sessions_active) ? c.sessions_active : Object.keys(c.sessions || {});
              return `
                <div onclick="_dupSessionToCycle(${cId}, '${sess}', ${c.id})" 
                     class="btn btn-ghost btn-sm dup-cycle-btn"
                     style="cursor:pointer;padding:1rem;border-radius:.75rem;display:flex;align-items:center;gap:1rem;text-align:left;width:100%;">
                  <div style="width:40px;height:40px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:.9rem;font-weight:900;color:#1a0900;flex-shrink:0">
                    ${c.id}
                  </div>
                  <div style="flex:1;min-width:0">
                    <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${h(c.focus)}</div>
                    <div style="font-size:.7rem;color:var(--muted)">${sessionsList.length} séance(s)</div>
                  </div>
                  <span style="font-size:1.2rem">→</span>
                </div>
              `;
            }).join('')}
          </div>
          
          <button onclick="_showMainDupView()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-dup-session');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function _showCycleSelectionView(cId, sess) {
  document.getElementById('dup-main-view').style.display = 'none';
  document.getElementById('dup-cycles-view').style.display = 'block';
}

function _showMainDupView() {
  document.getElementById('dup-cycles-view').style.display = 'none';
  document.getElementById('dup-main-view').style.display = 'block';
}

async function _dupSessionSameCycle(cId, sess) {
  document.getElementById('modal-dup-session').remove();
  
  // Utiliser le contexte hiérarchique
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  let currentCycle = null;
  if (currentMacroId && currentMesoId && typeof getMicroById === 'function') {
    currentCycle = getMicroById(currentMacroId, currentMesoId, cId);
  }
  
  // Fallback sur clientProgram
  if (!currentCycle) {
    const cidx = clientProgram.findIndex(c => c.id === cId);
    if (cidx === -1) return;
    currentCycle = clientProgram[cidx];
  }
  
  // Trouver la première lettre de séance disponible
  const allSessions = getAllSessions(currentCycle);
  const availableLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].filter(l => !allSessions.includes(l));
  if (availableLetters.length === 0) {
    toast('Ce cycle a déjà toutes les séances (A-H)', 'w');
    return;
  }
  
  const newSess = availableLetters[0];
  currentCycle.sessions_active = currentCycle.sessions_active || [];
  currentCycle.sessions_active.push(newSess);
  currentCycle.sessions_active.sort();
  currentCycle.sessions = currentCycle.sessions || {};
  currentCycle.sessions[newSess] = JSON.parse(JSON.stringify(currentCycle.sessions[sess] || {}));
  
  try { 
    if (currentMacroId && currentMesoId) {
      await saveHierarchy();
      syncClientProgram();
    } else {
      await saveClientProgram();
    }
    rebuildEditorSelects(); 
    _edSelectedSess = newSess;
    syncEditor();
    toast('Séance dupliquée dans ce cycle (' + newSess + ') !','s'); 
  } catch(e) { 
    toast('Erreur','e'); 
  }
}

async function _dupSessionToCycle(srcCId, sess, dstCId) {
  document.getElementById('modal-dup-session').remove();
  
  // Utiliser le contexte hiérarchique
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  // Trouver le cycle source
  let srcCycle = null;
  if (currentMacroId && currentMesoId && typeof getMicroById === 'function') {
    srcCycle = getMicroById(currentMacroId, currentMesoId, srcCId);
  }
  if (!srcCycle) {
    const srcIdx = clientProgram.findIndex(c => c.id === srcCId);
    if (srcIdx === -1) return;
    srcCycle = clientProgram[srcIdx];
  }
  
  // Trouver le cycle destination
  let dstCycle = null;
  let dstMacroId = currentMacroId;
  let dstMesoId = currentMesoId;
  
  // Chercher dans tous les micros pour trouver le contexte du destination
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  const dstMicro = allMicros.find(c => c.id === dstCId);
  
  if (dstMicro) {
    dstMacroId = dstMicro.macroId || currentMacroId;
    dstMesoId = dstMicro.mesoId || currentMesoId;
    
    if (dstMacroId && dstMesoId && typeof getMicroById === 'function') {
      dstCycle = getMicroById(dstMacroId, dstMesoId, dstCId);
    }
  }
  
  // Fallback sur clientProgram
  if (!dstCycle) {
    const dstIdx = clientProgram.findIndex(c => c.id === dstCId);
    if (dstIdx === -1) return;
    dstCycle = clientProgram[dstIdx];
  }
  
  // Récupérer les séances existantes du cycle destination
  const existingSessions = getAllSessions(dstCycle);
  
  // Trouver la prochaine lettre disponible (A-Z)
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let newSess = '';
  for (const l of letters) {
    if (!existingSessions.includes(l)) {
      newSess = l;
      break;
    }
  }
  
  if (!newSess) {
    toast('Le cycle destination est plein (A-Z utilisées)', 'w');
    return;
  }
  
  // S'assurer que sessions existe
  if (!dstCycle.sessions) dstCycle.sessions = {};
  
  // Ajouter la séance à la fin (pas besoin de trier, on ajoute à la fin)
  if (!dstCycle.sessions_active) dstCycle.sessions_active = [];
  dstCycle.sessions_active.push(newSess);
  dstCycle.sessions[newSess] = JSON.parse(JSON.stringify(srcCycle.sessions?.[sess] || {}));
  
  try { 
    if (dstMacroId && dstMesoId) {
      await saveHierarchy();
      syncClientProgram();
    } else {
      await saveClientProgram();
    }
    rebuildEditorSelects(); 
    renderClientGrid(); 
    if (typeof renderCycleStatus === 'function') renderCycleStatus();
    toast('Séance dupliquée dans le cycle ' + dstCId + ' (' + newSess + ') !','s'); 
  } catch(e) { 
    toast('Erreur','e'); 
  }
}

async function _dupSessionNewCycle(cId, sess) {
  document.getElementById('modal-dup-session').remove();
  
  // Utiliser le contexte hiérarchique
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  let original = null;
  if (currentMacroId && currentMesoId && typeof getMicroById === 'function') {
    original = getMicroById(currentMacroId, currentMesoId, cId);
  }
  
  // Fallback sur clientProgram
  if (!original) {
    const cidx = clientProgram.findIndex(c => c.id === cId);
    if (cidx === -1) return;
    original = clientProgram[cidx];
  }
  
  // Utiliser addMicroCycle pour créer dans la hiérarchie si disponible
  if (currentMacroId && currentMesoId && typeof addMicroCycle === 'function') {
    const newMicroId = await addMicroCycle(currentMacroId, currentMesoId, original.focus + ' (copie séance ' + sess + ')');
    const newMicro = getMicroById(currentMacroId, currentMesoId, newMicroId);
    if (newMicro) {
      newMicro.sessions = {
        [sess]: original.sessions?.[sess] ? JSON.parse(JSON.stringify(original.sessions[sess])) : {}
      };
      newMicro.sessions_active = [sess];
      await saveHierarchy();
      syncClientProgram();
      rebuildEditorSelects();
      renderClientGrid();
      if (typeof renderCycleStatus === 'function') renderCycleStatus();
      _edSelectedCycle = newMicroId;
      _edSelectedSess = sess;
      syncEditor();
      toast('Séance dupliquée dans un nouveau cycle !','s');
      return;
    }
  }
  
  // Fallback: créer dans clientProgram plat
  const newId = Math.max(...clientProgram.map(c => c.id)) + 1;
  
  // Créer une copie propre avec seulement la séance sélectionnée
  const clone = {
    id: newId,
    focus: original.focus + ' (copie séance ' + sess + ')',
    sessions: {
      [sess]: original.sessions?.[sess] ? JSON.parse(JSON.stringify(original.sessions[sess])) : {}
    },
    sessions_active: [sess],
    archived: false
  };
  
  clientProgram.push(clone);
  
  try { 
    await saveClientProgram(); 
    rebuildEditorSelects(); 
    renderClientGrid(); 
    if (typeof renderCycleStatus === 'function') renderCycleStatus();
    _edSelectedCycle = newId;
    _edSelectedSess = sess;
    syncEditor();
    toast('Séance dupliquée dans un nouveau cycle !','s'); 
  } catch(e) { 
    toast('Erreur','e'); 
  }
}

// ── COPIER VERS D'AUTRES CYCLES ───────────────────────
function setCopyMode(m) {
  copyMode = m;
  const descs = {
    sess:'Copie la séance sélectionnée vers les cycles cochés',
    cyc:window._programDiscipline === 'energetique'
      ? 'Copie les séances énergétiques vers les cycles cochés, sans toucher à la musculation'
      : 'Copie les séances de musculation vers les cycles cochés, sans toucher à l’énergétique'
  };
  ['sess','cyc'].forEach(k => {
    const btn = document.getElementById('cm-'+k); if (!btn) return;
    btn.style.borderColor = k===m?'rgba(240,165,0,.5)':'var(--border)';
    btn.style.background = k===m?'rgba(240,165,0,.15)':'var(--surface)';
    btn.style.color = k===m?'var(--gold)':'var(--muted)';
  });
  const desc = document.getElementById('copy-desc'); if (desc) desc.innerText = descs[m]||'';
}

async function doCopy() {
  const cId = getEdCycleId();
  const sess = getEdSess();
  const sel = Array.from(document.querySelectorAll('#copy-grid .copy-cycle-item[data-selected="1"]')).map(el => parseInt(el.dataset.cycleId));
  if (!sel.length) { toast('Sélectionnez au moins un cycle cible','w'); return; }
  
  // Utiliser le contexte hiérarchique pour trouver le cycle source
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  let srcCycle = null;
  if (currentMacroId && currentMesoId && typeof getMicroById === 'function') {
    srcCycle = getMicroById(currentMacroId, currentMesoId, cId);
  }
  
  // Fallback sur clientProgram
  if (!srcCycle) {
    const srcCidx = clientProgram.findIndex(c => c.id === cId);
    if (srcCidx === -1) return;
    srcCycle = clientProgram[srcCidx];
  }
  
  // Récupérer tous les micros pour trouver le contexte des cibles
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  const isEnergeticCopy = window._programDiscipline === 'energetique';
  
  if (copyMode === 'sess') {
    // Copier seulement la séance sélectionnée
    const srcS = JSON.parse(JSON.stringify(srcCycle.sessions?.[sess] || {}));
    
    sel.forEach(tId => { 
      // Trouver le cycle cible avec son contexte hiérarchique
      const targetMicro = allMicros.find(c => c.id === tId);
      if (!targetMicro) return;
      
      const tMacroId = targetMicro.macroId || currentMacroId;
      const tMesoId = targetMicro.mesoId || currentMesoId;
      
      let targetCycle = null;
      if (tMacroId && tMesoId && typeof getMicroById === 'function') {
        targetCycle = getMicroById(tMacroId, tMesoId, tId);
      }
      if (!targetCycle) {
        const ci = clientProgram.findIndex(c => c.id === tId);
        if (ci === -1) return;
        targetCycle = clientProgram[ci];
      }
      
      if (!targetCycle.sessions) targetCycle.sessions = {};
      
      let newSess;
      if (isEnergeticCopy) {
        const max = getAllEnergeticSessions(targetCycle).reduce((value, key) => Math.max(value, Number(String(key).match(/\d+/)?.[0] || 0)), 0);
        newSess = `E${max + 1}`;
        targetCycle.energeticSessions_active ||= [];
        targetCycle.energeticSessions_active.push(newSess);
        targetCycle.energeticSessions_active.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      } else {
        const existingSessions = getAllSessions(targetCycle);
        newSess = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(key => !existingSessions.includes(key));
        if (!newSess) {
          toast('Cycle ' + tId + ' plein (A-Z)', 'w');
          return;
        }
        targetCycle.sessions_active ||= [];
        targetCycle.sessions_active.push(newSess);
      }
      targetCycle.sessions[newSess] = JSON.parse(JSON.stringify(srcS));
    });
  } else {
    // Copier uniquement la discipline courante; l'autre ligne reste intacte.
    const srcKeys = isEnergeticCopy ? getAllEnergeticSessions(srcCycle) : getAllSessions(srcCycle);
    const srcSessions = Object.fromEntries(srcKeys.map(key => [key, JSON.parse(JSON.stringify(srcCycle.sessions?.[key] || {}))]));
    const srcSessionsActive = srcKeys.slice();
    const srcFocus = srcCycle.focus || '';
    
    sel.forEach(tId => {
      // Trouver le cycle cible avec son contexte hiérarchique
      const targetMicro = allMicros.find(c => c.id === tId);
      if (!targetMicro) return;
      
      const tMacroId = targetMicro.macroId || currentMacroId;
      const tMesoId = targetMicro.mesoId || currentMesoId;
      
      let targetCycle = null;
      if (tMacroId && tMesoId && typeof getMicroById === 'function') {
        targetCycle = getMicroById(tMacroId, tMesoId, tId);
      }
      if (!targetCycle) {
        const ci = clientProgram.findIndex(c => c.id === tId);
        if (ci === -1) return;
        targetCycle = clientProgram[ci];
      }
      
      if (isEnergeticCopy) {
        getAllEnergeticSessions(targetCycle).forEach(key => delete targetCycle.sessions[key]);
        targetCycle.sessions = { ...(targetCycle.sessions || {}), ...JSON.parse(JSON.stringify(srcSessions)) };
        targetCycle.energeticSessions_active = JSON.parse(JSON.stringify(srcSessionsActive));
      } else {
        getAllSessions(targetCycle).forEach(key => delete targetCycle.sessions[key]);
        targetCycle.sessions = { ...(targetCycle.sessions || {}), ...JSON.parse(JSON.stringify(srcSessions)) };
        targetCycle.sessions_active = JSON.parse(JSON.stringify(srcSessionsActive));
      }
      targetCycle.focus = srcFocus;
    });
  }
  
  try {
    if (currentMacroId && currentMesoId) {
      await saveHierarchy();
      syncClientProgram();
    } else {
      await saveClientProgram();
    }
    // Déselectionner après copie
    document.querySelectorAll('#copy-grid .copy-cycle-item.copy-sel').forEach(el => {
      el.classList.remove('copy-sel');
      el.style.borderColor = 'var(--border)';
      el.style.color = 'var(--muted)';
      el.style.background = 'var(--surface)';
      el.dataset.selected = '0';
    });
    toast('Copie vers '+sel.length+' cycle(s) effectuée !','s');
  } catch(e) { toast('Erreur copie','e'); }
}

// ── AJOUTER UNE SÉANCE ────────────────────────────────
function _nextSessLetter(active) {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < alpha.length; i++) { if (!active.includes(alpha[i])) return alpha[i]; }
  return 'S'+(active.length+1);
}

function openAddSessModal() {
  const cId = getEdCycleId();
  
  
  // Utiliser le contexte hiérarchique depuis window._hierarchy
  const currentMacroId = window._hierarchy?.currentMacro;
  const currentMesoId = window._hierarchy?.currentMeso;
  
  // Chercher le cycle avec le contexte hiérarchique
  let c = null;
  if (currentMacroId && currentMesoId && typeof getMicroById === 'function') {
    c = getMicroById(currentMacroId, currentMesoId, cId);
  }
  
  // Fallback: utiliser getAllMicros avec filtre hiérarchique
  if (!c) {
    const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
    if (currentMacroId && currentMesoId) {
      c = allMicros.find(x => x.id === cId && x.macroId === currentMacroId && x.mesoId === currentMesoId);
    } else {
      c = allMicros.find(x => x.id === cId);
    }
  }
  
  
  if (!c) {
    console.error('[AddSess] Could not find cycle!', cId, 'hierarchy:', window._hierarchy);
    return;
  }
  
  // Stocker le contexte hiérarchique (depuis le cycle trouvé ou window._hierarchy)
  _addSessCurrentMacroId = c.macroId || currentMacroId;
  _addSessCurrentMesoId = c.mesoId || currentMesoId;
  
  
  const currentCycle = c;
  // Utiliser le contexte stocké pour l'affichage si le cycle n'a pas macroId/mesoId
  const displayMacroId = currentCycle.macroId || _addSessCurrentMacroId;
  const displayMesoId = currentCycle.mesoId || _addSessCurrentMesoId;
  const hierarchyDisplay = displayMacroId && displayMesoId ? 
    `MA${displayMacroId} / ME${displayMesoId} / C${currentCycle.id}` : 
    `C${currentCycle.id}`;
  
  const otherCycles = clientProgram.filter(cp => {
    // Filtrer les autres cycles qui ne sont pas le cycle actuel
    // ET qui ont de la place pour une nouvelle séance
    if (cp.id === cId) {
      // Même ID mais vérifier si c'est le même macro/meso
      return cp.macroId !== _addSessCurrentMacroId || cp.mesoId !== _addSessCurrentMesoId;
    }
    return true;
  });
  const active = getAllSessions(c);
  
  // Générer les lettres disponibles
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let availableLetters = [];
  for (let i = 0; i < alpha.length && availableLetters.length < 8; i++) {
    if (!active.includes(alpha[i])) availableLetters.push(alpha[i]);
  }
  if (availableLetters.length < 4) {
    for (let i = 0; i < alpha.length && availableLetters.length < 8; i++) {
      const doubleLetter = alpha[i] + alpha[i];
      if (!active.includes(doubleLetter)) availableLetters.push(doubleLetter);
    }
  }
  
  // Stocker les données globales pour ce modal
  _addSessCurrentCycleId = cId;
  _addSessAvailableLetters = availableLetters;
  _addSessTargetCycleId = cId; // Par défaut: même cycle
  _addSessTargetLetter = availableLetters[0] || '';
  _addSessTargetType = 'blank'; // 'blank' ou 'copy'
  _addSessSourceClientId = '';
  _addSessSourceCycleId = 0;
  _addSessSourceSessType = '';
  _addSessSourceProgram = [];
  
  const modalHtml = `
    <div id="modal-add-sess" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:420px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 40px rgba(0,0,0,0.3);border:1px solid var(--border)">
        
        <!-- Vue 1: Choisir la destination -->
        <div id="add-sess-step1-dest">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">+ Ajouter une séance</h3>
            <button onclick="document.getElementById('modal-add-sess').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
          </div>
          
          <p style="color:var(--muted);margin-bottom:1.5rem;font-size:.9rem">Où souhaitez-vous ajouter cette séance ?</p>
          
          <div style="display:flex;flex-direction:column;gap:.75rem;margin-bottom:1.5rem">
            ${availableLetters.length > 0 ? `
              <button onclick="_addSessSelectDestination('same')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem">
                <span style="font-size:1.75rem">📁</span>
                <div>
                  <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Dans ce cycle</div>
                  <div style="font-size:.75rem;color:var(--muted)">${hierarchyDisplay} — ${h(currentCycle.focus)}</div>
                </div>
              </button>
            ` : `
              <div class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem;opacity:0.5;cursor:not-allowed">
                <span style="font-size:1.75rem">📁</span>
                <div>
                  <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Dans ce cycle</div>
                  <div style="font-size:.75rem;color:var(--muted)">Plus de place (A-Z utilisées)</div>
                </div>
              </div>
            `}
            
            ${otherCycles.length > 0 ? `
              <button onclick="_addSessShowOtherCycles()" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem">
                <span style="font-size:1.75rem">🔄</span>
                <div>
                  <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Dans un autre cycle</div>
                  <div style="font-size:.75rem;color:var(--muted)">${otherCycles.length} cycle(s) existant(s)</div>
                </div>
              </button>
            ` : ''}
            
            <button onclick="_addSessSelectDestination('new')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem;background:rgba(16,185,129,0.08);border-color:rgba(16,185,129,0.25)">
              <span style="font-size:1.75rem">✨</span>
              <div>
                <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem;color:var(--green)">Nouveau cycle</div>
                <div style="font-size:.75rem;color:var(--muted)">Créer un cycle avec cette séance</div>
              </div>
            </button>
          </div>
          
          <button onclick="document.getElementById('modal-add-sess').remove()" class="btn" style="width:100%;padding:1rem">Annuler</button>
        </div>
        
        <!-- Vue 1b: Liste des autres cycles -->
        <div id="add-sess-step1b-cycles" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_addSessBackToStep1()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Choisir un cycle</h3>
          </div>
          
          <div style="display:flex;flex-direction:column;gap:.5rem;max-height:300px;overflow-y:auto;padding:.5rem;background:var(--surface);border-radius:1rem;margin-bottom:1.5rem">
            ${otherCycles.map(cycle => {
              const cycleAllSessions = getAllSessions(cycle);
              const cycleAvailable = ['A','B','C','D','E','F','G','H'].filter(l => !cycleAllSessions.includes(l));
              const hasSpace = cycleAvailable.length > 0;
              const hierarchyPath = cycle.macroId && cycle.mesoId ? `MA${cycle.macroId} / ME${cycle.mesoId} / C${cycle.id}` : `C${cycle.id}`;
              return `
                <button onclick="${hasSpace ? `_addSessSelectOtherCycle(${cycle.id}, ${cycle.macroId || 'null'}, ${cycle.mesoId || 'null'})` : ''}" 
                        class="btn btn-ghost btn-sm" 
                        style="justify-content:flex-start;text-align:left;padding:1rem;border-radius:.75rem;${!hasSpace ? 'opacity:0.5;cursor:not-allowed' : ''}">
                  <div style="display:flex;align-items:center;gap:1rem;width:100%">
                    <div style="width:40px;height:40px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:.75rem;font-weight:900;color:#1a0900;flex-shrink:0;text-align:center;line-height:1.1">
                      ${cycle.id}
                    </div>
                    <div style="flex:1;min-width:0">
                      <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${h(cycle.focus)}</div>
                      <div style="font-size:.7rem;color:var(--muted)">${hierarchyPath} • ${cycleAllSessions.length} séance(s) ${!hasSpace ? '• Complet' : `• ${cycleAvailable[0]} dispo`}</div>
                    </div>
                    ${hasSpace ? '<span style="font-size:1.2rem">→</span>' : '<span style="font-size:1.2rem;color:var(--muted)">✕</span>'}
                  </div>
                </button>
              `;
            }).join('')}
          </div>
          
          <button onclick="_addSessBackToStep1()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
        <!-- Vue 2: Choisir le contenu -->
        <div id="add-sess-step2-content" style="display:none">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Contenu de la séance</h3>
            <button onclick="document.getElementById('modal-add-sess').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
          </div>
          
          <p style="color:var(--muted);margin-bottom:1.5rem;font-size:.9rem" id="add-sess-dest-summary">Destination: ...</p>
          
          <div style="display:flex;flex-direction:column;gap:.75rem;margin-bottom:1.5rem">
            <button onclick="_addSessSelectContent('blank')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem">
              <span style="font-size:1.75rem">📄</span>
              <div>
                <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Nouvelle séance vide</div>
                <div style="font-size:.75rem;color:var(--muted)">Créer à partir de zéro</div>
              </div>
            </button>
            
            <button onclick="_addSessSelectContent('copy')" class="btn btn-ghost" style="padding:1.25rem;display:flex;align-items:center;gap:1rem;text-align:left;border-radius:1rem">
              <span style="font-size:1.75rem">📋</span>
              <div>
                <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:1.1rem">Copier depuis une séance</div>
                <div style="font-size:.75rem;color:var(--muted)">Dupliquer une séance existante</div>
              </div>
            </button>
          </div>
          
          <button onclick="_addSessBackToStep1()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
        <!-- Vue 3: Copier - Sélection du client -->
        <div id="add-sess-step3-client" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_addSessBackToStep2()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Choisir un client</h3>
          </div>
          
          <p style="color:var(--muted);margin-bottom:1rem;font-size:.85rem">Sélectionnez le client qui contient la séance à copier :</p>
          
          <div id="add-sess-clients-list" style="display:flex;flex-direction:column;gap:.5rem;max-height:300px;overflow-y:auto;padding:.5rem;background:var(--surface);border-radius:1rem;margin-bottom:1.5rem">
            <!-- Rempli dynamiquement -->
          </div>
          
          <button onclick="_addSessBackToStep2()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
        <!-- Vue 4: Copier - Sélection du cycle et séance -->
        <div id="add-sess-step4-session" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_addSessBackToStep3()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Choisir la séance</h3>
          </div>
          
          <div style="margin-bottom:1rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Cycle</label>
            <select id="add-sess-src-cycle" class="inp" style="margin-bottom:1rem" onchange="_addSessLoadSessions(this.value)">
              <option value="">-- Choisir un cycle --</option>
            </select>
          </div>
          
          <div style="margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Séance à copier</label>
            <div id="add-sess-src-sessions" style="display:flex;gap:.5rem;flex-wrap:wrap;min-height:50px;padding:.5rem;background:var(--surface);border-radius:.75rem;margin-bottom:1rem">
              <p style="font-size:.75rem;color:var(--muted);font-style:italic;width:100%;text-align:center">Sélectionnez un cycle</p>
            </div>
          </div>
          
          <button id="btn-validate-sess-selection" onclick="_addSessValidateSessionSelection()" class="btn btn-primary" style="width:100%;padding:1rem;margin-bottom:.75rem;opacity:0.5" disabled>Valider la séance</button>
          <button onclick="_addSessBackToStep3()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
        <!-- Vue 5: Lettre et confirmation -->
        <div id="add-sess-step5-confirm" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_addSessBackFromConfirm()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Confirmer</h3>
          </div>
          
          <div style="background:var(--surface);padding:1rem;border-radius:1rem;margin-bottom:1.5rem">
            <div style="font-size:.75rem;color:var(--muted);margin-bottom:.25rem">Récapitulatif</div>
            <div id="add-sess-summary" style="font-size:.9rem"></div>
          </div>
          
          <div style="margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Lettre de la séance</label>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap" id="add-sess-letters-container">
              <!-- Rempli dynamiquement -->
            </div>
          </div>
          
          <button onclick="_addSessFinalize()" class="btn btn-primary" style="width:100%;padding:1rem;margin-bottom:.75rem" id="btn-finalize-add-sess">Créer la séance</button>
          <button onclick="_addSessBackFromConfirm()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-add-sess');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  const modal = document.getElementById('modal-add-sess');
  if (modal) modal.dataset.sessionType = window._addSessDefaultType || '';
  window._addSessDefaultType = null;
  
  // Charger la liste des clients pour l'étape 3
  _addSessLoadClientsList();
}

// Nouvelles fonctions pour le flux +Séance en 5 étapes
function _addSessSelectDestination(dest) {
  if (dest === 'same') {
    _addSessTargetCycleId = _addSessCurrentCycleId;
    // Préserver le contexte macro/meso du cycle actuel
    _addSessTargetMacroId = _addSessCurrentMacroId;
    _addSessTargetMesoId = _addSessCurrentMesoId;
    _addSessShowStep2();
  } else if (dest === 'new') {
    _addSessTargetCycleId = 'new';
    _addSessShowStep2();
  }
}

function _addSessShowOtherCycles() {
  document.getElementById('add-sess-step1-dest').style.display = 'none';
  document.getElementById('add-sess-step1b-cycles').style.display = 'block';
}

function _addSessSelectOtherCycle(cycleId, macroId, mesoId) {
  _addSessTargetCycleId = cycleId;
  // Stocker aussi le contexte macro/meso du cycle sélectionné
  if (macroId && mesoId) {
    _addSessTargetMacroId = macroId;
    _addSessTargetMesoId = mesoId;
  } else {
    // Fallback: trouver le cycle dans clientProgram pour récupérer macro/meso
    const cycle = clientProgram.find(c => c.id === cycleId);
    _addSessTargetMacroId = cycle?.macroId;
    _addSessTargetMesoId = cycle?.mesoId;
  }
  _addSessShowStep2();
}

function _addSessBackToStep1() {
  document.getElementById('add-sess-step1b-cycles').style.display = 'none';
  document.getElementById('add-sess-step2-content').style.display = 'none';
  document.getElementById('add-sess-step1-dest').style.display = 'block';
}

function _addSessShowStep2() {
  let targetCycle;
  
  // Toujours utiliser getAllMicros pour avoir le contexte complet
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  
  if (_addSessTargetCycleId === 'new') {
    targetCycle = null;
  } else if (_addSessTargetCycleId === _addSessCurrentCycleId) {
    // Cycle actuel - filtrer par contexte hiérarchique stocké
    targetCycle = allMicros.find(c => 
      c.id === _addSessCurrentCycleId && 
      c.macroId === _addSessCurrentMacroId && 
      c.mesoId === _addSessCurrentMesoId
    );
    // Fallback si pas trouvé avec le filtre
    if (!targetCycle) {
      targetCycle = allMicros.find(c => c.id === _addSessCurrentCycleId);
    }
  } else {
    // Autre cycle - filtrer par contexte target stocké
    targetCycle = allMicros.find(c => 
      c.id === _addSessTargetCycleId && 
      c.macroId === _addSessTargetMacroId && 
      c.mesoId === _addSessTargetMesoId
    );
    // Fallback si pas trouvé avec le filtre
    if (!targetCycle) {
      targetCycle = allMicros.find(c => c.id === _addSessTargetCycleId);
    }
  }
  
  let destText = '';
  if (_addSessTargetCycleId === 'new') {
    destText = 'Nouveau cycle';
  } else if (targetCycle) {
    // Utiliser le contexte stocké si le targetCycle n'a pas macroId/mesoId
    const displayMacroId = targetCycle.macroId || _addSessTargetMacroId || _addSessCurrentMacroId;
    const displayMesoId = targetCycle.mesoId || _addSessTargetMesoId || _addSessCurrentMesoId;
    const hierarchyPath = displayMacroId && displayMesoId ? 
      `MA${displayMacroId} / ME${displayMesoId} / C${targetCycle.id}` : 
      `C${targetCycle.id}`;
    destText = `${hierarchyPath} — ${targetCycle.focus}`;
  }
  
  document.getElementById('add-sess-dest-summary').innerText = `Destination: ${destText}`;
  
  document.getElementById('add-sess-step1-dest').style.display = 'none';
  document.getElementById('add-sess-step1b-cycles').style.display = 'none';
  document.getElementById('add-sess-step2-content').style.display = 'block';
}

function _addSessBackToStep2() {
  document.getElementById('add-sess-step3-client').style.display = 'none';
  document.getElementById('add-sess-step4-session').style.display = 'none';
  document.getElementById('add-sess-step5-confirm').style.display = 'none';
  document.getElementById('add-sess-step2-content').style.display = 'block';
}

function _addSessSelectContent(type) {
  _addSessTargetType = type;
  if (type === 'blank') {
    _addSessShowStep5('blank');
  } else {
    _addSessShowStep3();
  }
}

function _addSessShowStep3() {
  document.getElementById('add-sess-step2-content').style.display = 'none';
  document.getElementById('add-sess-step3-client').style.display = 'block';
}

function _addSessBackToStep3() {
  document.getElementById('add-sess-step4-session').style.display = 'none';
  document.getElementById('add-sess-step3-client').style.display = 'block';
}

function _addSessShowStep4(clientId, clientName) {
  _addSessSourceClientId = clientId;
  document.getElementById('add-sess-step3-client').style.display = 'none';
  document.getElementById('add-sess-step4-session').style.display = 'block';
  
  // Charger les cycles du client sélectionné
  _addSessLoadSourceCycles(clientId);
}

function _addSessBackFromConfirm() {
  if (_addSessTargetType === 'blank') {
    document.getElementById('add-sess-step5-confirm').style.display = 'none';
    document.getElementById('add-sess-step2-content').style.display = 'block';
  } else {
    document.getElementById('add-sess-step5-confirm').style.display = 'none';
    document.getElementById('add-sess-step4-session').style.display = 'block';
  }
}

function _addSessShowStep5(fromStep) {
  // Calculer les lettres disponibles pour la destination
  let targetCycle, availableLetters;
  
  // Toujours utiliser getAllMicros pour avoir le contexte complet
  const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  
  if (_addSessTargetCycleId === 'new') {
    // Nouveau cycle: toutes les lettres A-H disponibles
    availableLetters = ['A','B','C','D','E','F','G','H'];
  } else {
    // Trouver le cycle avec contexte hiérarchique stocké
    if (_addSessTargetCycleId === _addSessCurrentCycleId) {
      // Cycle actuel
      targetCycle = allMicros.find(c => 
        c.id === _addSessTargetCycleId && 
        c.macroId === _addSessCurrentMacroId && 
        c.mesoId === _addSessCurrentMesoId
      );
    } else {
      // Autre cycle
      targetCycle = allMicros.find(c => 
        c.id === _addSessTargetCycleId && 
        c.macroId === _addSessTargetMacroId && 
        c.mesoId === _addSessTargetMesoId
      );
    }
    // Fallback sans filtre hiérarchique
    if (!targetCycle) {
      targetCycle = allMicros.find(c => c.id === _addSessTargetCycleId);
    }
    
    // Utiliser TOUTES les sessions (actives ET inactives), pas seulement sessions_active
    const allSessions = targetCycle ? getAllSessions(targetCycle) : [];
    availableLetters = [];
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; i < alpha.length && availableLetters.length < 8; i++) {
      if (!allSessions.includes(alpha[i])) availableLetters.push(alpha[i]);
    }
  }
  
  if (availableLetters.length === 0) {
    toast('Plus de lettres disponibles dans ce cycle', 'w');
    return;
  }
  
  _addSessAvailableLetters = availableLetters;
  if (!_addSessAvailableLetters.includes(_addSessTargetLetter)) {
    _addSessTargetLetter = availableLetters[0];
  }
  
  // Mettre à jour le récapitulatif
  let summary = '';
  if (_addSessTargetType === 'blank') {
    summary = 'Nouvelle séance vide';
  } else {
    const srcClient = (allClients || []).find(c => c.id === _addSessSourceClientId);
    summary = `Copie depuis ${srcClient ? (srcClient.name || srcClient.code) : 'client'} • Cycle ${_addSessSourceCycleId} • Séance ${_addSessSourceSessType}`;
  }
  
  if (_addSessTargetCycleId === 'new') {
    summary += ' → Nouveau cycle';
  } else if (targetCycle) {
    // Utiliser le contexte stocké si le targetCycle n'a pas macroId/mesoId
    const displayMacroId = targetCycle.macroId || _addSessTargetMacroId || _addSessCurrentMacroId;
    const displayMesoId = targetCycle.mesoId || _addSessTargetMesoId || _addSessCurrentMesoId;
    const hierarchyPath = displayMacroId && displayMesoId ? 
      `MA${displayMacroId} / ME${displayMesoId} / C${targetCycle.id}` : 
      `C${targetCycle.id}`;
    summary += ` → ${hierarchyPath}`;
  }
  
  const summaryEl = document.getElementById('add-sess-summary');
  if (summaryEl) summaryEl.innerText = summary;
  
  // Générer les boutons de lettres
  const lettersContainer = document.getElementById('add-sess-letters-container');
  if (lettersContainer) {
    lettersContainer.innerHTML = availableLetters.map(l => `
      <button onclick="_addSessSelectFinalLetter(this, '${l}')" class="final-letter-btn btn btn-ghost" style="padding:1rem 1.5rem;font-size:1.2rem;border-radius:.75rem;${l === _addSessTargetLetter ? 'border-color:var(--gold);background:rgba(240,165,0,.15);color:var(--gold)' : ''}">${l}</button>
    `).join('');
  }
  
  // Navigation entre les étapes - gérer les éléments qui peuvent ne pas exister
  const step2 = document.getElementById('add-sess-step2-content');
  const step3 = document.getElementById('add-sess-step3-client');
  const step4 = document.getElementById('add-sess-step4-session');
  const step5 = document.getElementById('add-sess-step5-confirm');
  
  if (step2) step2.style.display = 'none';
  if (step3) step3.style.display = 'none';
  if (step4) step4.style.display = 'none';
  if (step5) step5.style.display = 'block';
}

function _addSessSelectFinalLetter(btn, letter) {
  document.querySelectorAll('.final-letter-btn').forEach(b => {
    b.style.borderColor = 'var(--border)';
    b.style.background = 'var(--surface)';
    b.style.color = 'var(--muted)';
  });
  btn.style.borderColor = 'var(--gold)';
  btn.style.background = 'rgba(240,165,0,.15)';
  btn.style.color = 'var(--gold)';
  _addSessTargetLetter = letter;
}

// Charger la liste des clients pour la copie
function _addSessLoadClientsList() {
  const container = document.getElementById('add-sess-clients-list');
  if (!container) return;
  
  // Coach: seulement ses clients. Admin: tous les clients visibles.
  let clientsList = [];
  if (isAdminUser()) {
    clientsList = getVisibleClients().filter(c => !c.archived);
  } else if (isCoachUser() && currentUser) {
    // Coach: seulement ses propres clients
    clientsList = (allClients || []).filter(c => !c.archived && c.coachUid === currentUser.uid);
  }
  
  if (clientsList.length === 0) {
    container.innerHTML = '<p style="font-size:.85rem;color:var(--muted);text-align:center;padding:1rem">Aucun client disponible pour la copie</p>';
    return;
  }
  
  container.innerHTML = clientsList.map(c => `
    <button onclick="_addSessShowStep4('${c.id}', '${h(c.name || c.code)}')" 
            class="btn btn-ghost btn-sm" 
            style="justify-content:flex-start;text-align:left;padding:1rem;border-radius:.75rem">
      <div style="display:flex;align-items:center;gap:1rem;width:100%">
        <div style="width:36px;height:36px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:.85rem;font-weight:900;color:#1a0900;flex-shrink:0">
          ${(c.name || c.code || 'C').charAt(0).toUpperCase()}
        </div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${h(c.name || c.code)}</div>
        </div>
        <span style="font-size:1.2rem">→</span>
      </div>
    </button>
  `).join('');
}

async function _addSessLoadSourceCycles(clientId) {
  const cycleSelect = document.getElementById('add-sess-src-cycle');
  if (!cycleSelect) return;
  
  // Vérification des permissions : coach peut uniquement charger depuis ses clients
  if (!isAdminUser()) {
    const sourceClient = allClients.find(c => c.id === clientId);
    if (!sourceClient || !canManageClient(sourceClient)) {
      toast('Vous ne pouvez pas copier depuis ce client', 'e');
      cycleSelect.innerHTML = '<option value="">Accès refusé</option>';
      return;
    }
  }
  
  cycleSelect.innerHTML = '<option value="">Chargement...</option>';
  cycleSelect.disabled = true;
  
  try {
    const doc = await window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId,'data','program'));
    _addSessSourceProgram = (doc.exists && doc.data().cycles) ? doc.data().cycles : [];
    
    if (_addSessSourceProgram.length > 0) {
      cycleSelect.innerHTML = '<option value="">-- Choisir un cycle --</option>' + 
        _addSessSourceProgram.map(c => {
          const activeCount = (c.sessions_active || []).length;
          const sessionsCount = c.sessions ? Object.keys(c.sessions).length : 0;
          const totalCount = Math.max(activeCount, sessionsCount);
          const hierarchyPath = c.macroId && c.mesoId ? `MA${c.macroId} / ME${c.mesoId} / C${c.id}` : `C${c.id}`;
          return `<option value="${c.id}">${hierarchyPath} – ${h(c.focus)} (${totalCount} séances)</option>`;
        }).join('');
      cycleSelect.disabled = false;
    } else {
      cycleSelect.innerHTML = '<option value="">Aucun cycle disponible</option>';
    }
    
    document.getElementById('add-sess-src-sessions').innerHTML = '<p style="font-size:.75rem;color:var(--muted);font-style:italic;width:100%;text-align:center">Sélectionnez un cycle</p>';
    _addSessSourceCycleId = 0;
    _addSessSourceSessType = '';
  } catch(e) {
    console.error(e);
    cycleSelect.innerHTML = '<option value="">Erreur de chargement</option>';
  }
}

function _addSessLoadSessions(cycleId) {
  if (!cycleId) return;
  _addSessSourceCycleId = parseInt(cycleId);
  
  const cycle = _addSessSourceProgram.find(c => c.id === _addSessSourceCycleId);
  const container = document.getElementById('add-sess-src-sessions');
  if (!container || !cycle) return;
  
  const allSessions = getAllSessions(cycle);
  
  if (allSessions.length === 0) {
    container.innerHTML = '<p style="font-size:.75rem;color:var(--muted);font-style:italic;width:100%;text-align:center">Aucune séance dans ce cycle</p>';
    return;
  }
  
  // Toutes les séances sont affichées de la même manière (pas de distinction inactive)
  container.innerHTML = allSessions.map(s => {
    const safeS = s.replace(/'/g, "\\'");
    return `
    <button onclick="_addSessSelectSourceSession(this, '${safeS}')" 
            class="src-sess-btn btn btn-ghost" 
            style="padding:.75rem 1.25rem;border-radius:.75rem;font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:1.1rem">
      ${s}
    </button>
  `;}).join('');
  
  // Plus d'auto-sélection, l'utilisateur doit choisir manuellement
  _addSessSourceSessType = '';
}

function _addSessSelectSourceSession(btn, sessType) {
  document.querySelectorAll('.src-sess-btn').forEach(b => {
    b.style.borderColor = 'var(--border)';
    b.style.background = 'var(--surface)';
    b.style.color = 'var(--muted)';
  });
  btn.style.borderColor = 'var(--gold)';
  btn.style.background = 'rgba(240,165,0,.15)';
  btn.style.color = 'var(--gold)';
  _addSessSourceSessType = sessType;
  
  // Activer le bouton valider
  const validateBtn = document.getElementById('btn-validate-sess-selection');
  if (validateBtn) {
    validateBtn.disabled = false;
    validateBtn.style.opacity = '1';
  }
}

function _addSessValidateSessionSelection() {
  if (!_addSessSourceSessType) {
    toast('Veuillez sélectionner une séance', 'w');
    return;
  }
  
  // Calculer la lettre automatiquement (après la dernière séance existante)
  const targetCycle = _addSessTargetCycleId === 'new' ? null : 
                      clientProgram.find(c => c.id === _addSessTargetCycleId);
  
  let existingSessions = [];
  if (_addSessTargetCycleId === 'new') {
    // Pour nouveau cycle, commence à A
    existingSessions = [];
  } else if (targetCycle) {
    // Fusionner sessions_active ET sessions pour avoir TOUTES les séances existantes
    existingSessions = getAllSessions(targetCycle);
  }
  
  // Trouver la prochaine lettre disponible
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let nextLetter = 'A';
  for (const l of letters) {
    if (!existingSessions.includes(l)) {
      nextLetter = l;
      break;
    }
  }
  
  _addSessTargetLetter = nextLetter;
  
  // Créer directement la séance
  _addSessFinalize();
}

async function _addSessFinalize() {
  const letter = _addSessTargetLetter;
  if (!letter) { toast('Choisissez une lettre', 'w'); return; }
  window._addSessCreatingSessionType = document.getElementById('modal-add-sess')?.dataset.sessionType || '';
  
  // Vérification des permissions si on copie depuis un autre client
  if (_addSessTargetType === 'copy' && _addSessSourceClientId && _addSessSourceClientId !== currentClient?.id) {
    if (!isAdminUser()) {
      const sourceClient = allClients.find(c => c.id === _addSessSourceClientId);
      if (!sourceClient || !canManageClient(sourceClient)) {
        toast('Vous ne pouvez pas copier depuis ce client', 'e');
        return;
      }
    }
  }
  
  try {
    if (_addSessTargetCycleId === 'new') {
      // Créer un nouveau cycle
      await _addSessCreateNewCycle(letter);
    } else {
      // Ajouter à un cycle existant
      await _addSessAddToExistingCycle(_addSessTargetCycleId, letter);
    }
    document.getElementById('modal-add-sess').remove();
    // Rafraîchir la visualisation automatiquement
    if (typeof renderVisu === 'function') renderVisu();
  } catch(e) {
    console.error(e);
    toast('Erreur lors de la création', 'e');
  } finally {
    window._addSessCreatingSessionType = '';
  }
}

async function _addSessCreateNewCycle(letter) {
  const currentCId = _addSessCurrentCycleId;
  
  // Utiliser getMicroById avec le chemin complet pour trouver le bon cycle
  let currentCycle;
  if (typeof getMicroById === 'function' && _addSessCurrentMacroId && _addSessCurrentMesoId) {
    currentCycle = getMicroById(_addSessCurrentMacroId, _addSessCurrentMesoId, currentCId);
  } else {
    currentCycle = clientProgram.find(c => c.id === currentCId);
  }
  
  if (!currentCycle) {
    console.error('[AddSess] Cannot find current cycle:', currentCId, 'macro:', _addSessCurrentMacroId, 'meso:', _addSessCurrentMesoId);
    return;
  }
  
  let sessionData;
  if (_addSessTargetType === 'blank') {
    sessionData = { rest: '45s', tours: '3', mode: 'circuit', comment: '', exercises: [] };
  } else {
    const srcCycle = _addSessSourceProgram.find(c => c.id === _addSessSourceCycleId);
    sessionData = srcCycle ? JSON.parse(JSON.stringify(srcCycle.sessions[_addSessSourceSessType] || {})) : { rest: '45s', tours: '3', mode: 'circuit', comment: '', exercises: [] };
  }
  if (window._addSessCreatingSessionType === 'energetic') {
    sessionData.type = 'energetic';
    sessionData.energetic ||= { blocks: [], terrain: '', sport: '', title: '', durationMin: '', source: 'energetique' };
  }
  
  // Utiliser addMicroCycle pour créer le nouveau cycle dans la hiérarchie
  let newId;
  if (typeof addMicroCycle === 'function' && _addSessCurrentMacroId && _addSessCurrentMesoId) {
    newId = await addMicroCycle(_addSessCurrentMacroId, _addSessCurrentMesoId, currentCycle.focus + ' (avec ' + letter + ')');
    // Ajouter la séance au nouveau cycle
    const newCycle = getMicroById(_addSessCurrentMacroId, _addSessCurrentMesoId, newId);
    if (newCycle) {
      newCycle.sessions_active = [letter];
      newCycle.sessions = { [letter]: sessionData };
      await saveHierarchy();
      syncClientProgram();
    }
  } else {
    // Fallback: créer dans clientProgram plat
    newId = Math.max(...clientProgram.map(c => c.id), 0) + 1;
    const newCycle = {
      id: newId,
      focus: currentCycle.focus + ' (avec ' + letter + ')',
      sessions_active: [letter],
      sessions: { [letter]: sessionData }
    };
    clientProgram.push(newCycle);
    await saveClientProgram();
  }
  
  rebuildEditorSelects();
  _edSelectedCycle = newId;
  _edSelectedSess = letter;
  syncEditor();
  
  toast(`Cycle ${newId} créé avec séance ${letter} !`, 's');
}

async function _addSessAddToExistingCycle(cycleId, letter) {
  const targetMacroId = _addSessTargetMacroId || _addSessCurrentMacroId;
  const targetMesoId = _addSessTargetMesoId || _addSessCurrentMesoId;
  // Utiliser getMicroById avec le chemin complet macro/meso/micro pour trouver le bon cycle
  let cycle;
  if (typeof getMicroById === 'function' && targetMacroId && targetMesoId) {
    cycle = getMicroById(targetMacroId, targetMesoId, cycleId);
  } else {
    // Fallback sur getAllMicros
    const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
    cycle = allMicros.find(c => c.id === cycleId);
  }
  
  if (!cycle) {
    console.error('[AddSess] Cannot find cycle to add session:', cycleId, 'macro:', _addSessCurrentMacroId, 'meso:', _addSessCurrentMesoId);
    return;
  }
  
  
  let sessionData;
  if (_addSessTargetType === 'blank') {
    sessionData = { rest: '45s', tours: '3', mode: 'circuit', comment: '', exercises: [] };
  } else {
    const srcCycle = _addSessSourceProgram.find(c => c.id === _addSessSourceCycleId);
    sessionData = srcCycle ? JSON.parse(JSON.stringify(srcCycle.sessions[_addSessSourceSessType] || {})) : { rest: '45s', tours: '3', mode: 'circuit', comment: '', exercises: [] };
  }
  if (window._addSessCreatingSessionType === 'energetic') {
    sessionData.type = 'energetic';
    sessionData.energetic ||= { blocks: [], terrain: '', sport: '', title: '', durationMin: '', source: 'energetique' };
  }
  
  if (!cycle.sessions_active) cycle.sessions_active = [];
  if (!cycle.sessions_active.includes(letter)) {
    cycle.sessions_active.push(letter);
    cycle.sessions_active.sort();
  }
  
  cycle.sessions = cycle.sessions || {};
  cycle.sessions[letter] = sessionData;
  
  // Sauvegarder dans la hiérarchie (pas dans clientProgram plat)
  if (typeof saveHierarchy === 'function') {
    await saveHierarchy();
    // Mettre à jour clientProgram à partir de la hiérarchie
    if (typeof syncClientProgram === 'function') {
      syncClientProgram();
    }
  } else {
    // Fallback: sauvegarder normalement
    await saveClientProgram();
  }
  
  rebuildEditorSelects();
  if (cycleId === _addSessCurrentCycleId) {
    _edSelectedSess = letter;
    syncEditor();
  }
  
  toast(`Séance ${letter} ajoutée au cycle ${cycleId} !`, 's');
}

// Legacy functions (stubs for compatibility)
function _showBlankSessView() {}
function _showCopySessView() {}
function _showMainAddSessView() {}
function _selectSessLetter() {}
function _selectTargetLetter() {}
async function _loadCopyCycles() {}
function _loadCopySessions() {}
function _updateCopyButtonState() {}
async function _addBlankSession() {}
async function _addCopySession() {}

// Gestion globale des variables pour le modal +Séance
let _addSessCurrentCycleId = 0;
let _addSessCurrentMacroId = null;
let _addSessCurrentMesoId = null;
let _addSessAvailableLetters = [];
let _addSessTargetCycleId = 0;
let _addSessTargetLetter = '';
let _addSessTargetType = 'blank';
let _addSessSourceClientId = '';
let _addSessSourceCycleId = 0;
let _addSessSourceSessType = '';
let _addSessSourceProgram = [];

let _addSessTargetMacroId = null;
let _addSessTargetMesoId = null;

// Legacy stubs pour compatibilité
function startAddSess(mode) {}
async function loadCopySrcCycles() {}
function loadCopySrcSessions() {}
async function addBlankSession() {}
async function addCopySession() {}
async function _addBlankSession() {}
async function _addCopySession() {}
function _selectSrcSession() {}
function _updateCopyButtonState() {}

// Supprime une séance (appelé depuis visualisation uniquement)
async function deleteSession(cycleId, sessType, macroId, mesoId) {
  if (!confirm('Supprimer la séance '+sessType+' du cycle '+cycleId+' ? Cette action est irréversible.')) return;
  
  // Si macroId et mesoId sont fournis, utiliser la hiérarchie pour trouver le bon micro
  let c;
  if (macroId && mesoId && typeof getMicroById === 'function') {
    c = getMicroById(macroId, mesoId, cycleId);
  } else {
    // Fallback sur l'ancienne méthode
    const dataSource = typeof getVisibleMicros === 'function' ? getVisibleMicros() : clientProgram;
    c = dataSource.find(x => x.id === cycleId);
  }
  
  if (!c) {
    console.error('Cycle non trouvé:', cycleId, 'macro:', macroId, 'meso:', mesoId);
    return;
  }

  if (/^E\d+$/i.test(String(sessType)) || c.sessions?.[sessType]?.type === 'energetic') {
    if (c.sessions) delete c.sessions[sessType];
    c.energeticSessions_active = (c.energeticSessions_active || []).filter(key => key !== sessType);
    if (_edSelectedSess === sessType) _edSelectedSess = getAllEnergeticSessions(c)[0] || 'E1';
    if (macroId && mesoId && typeof syncClientProgram === 'function') syncClientProgram();
    try {
      await saveHierarchy();
      rebuildEditorSelects();
      renderVisu();
      renderClientGrid();
      toast(`Séance ${sessType} supprimée`, 'w');
    } catch (error) {
      console.error(error);
      toast('Erreur', 'e');
    }
    return;
  }
  
  // Sauvegarder l'ordre des séances avant suppression
  getAllEnergeticSessions(c);
  const allSessions = getAllSessions(c);
  const energeticEntries = Object.entries(c.sessions || {}).filter(([key, session]) =>
    /^E\d+$/i.test(String(key)) || session?.type === 'energetic'
  );
  
  // Supprimer la séance de sessions et sessions_active
  if (c.sessions && c.sessions[sessType]) {
    delete c.sessions[sessType];
  }
  if (c.sessions_active) {
    c.sessions_active = c.sessions_active.filter(s => s !== sessType);
  }
  
  // Réorganiser les lettres : décaler toutes les séances après celle supprimée
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const newSessions = {};
  const newSessionsActive = [];
  
  // Réassigner les lettres en ordre A, B, C...
  let letterIndex = 0;
  allSessions.forEach((oldKey) => {
    if (oldKey === sessType) return; // Skip la séance supprimée
    const newKey = letters[letterIndex++];
    newSessions[newKey] = c.sessions[oldKey];
    if (c.sessions_active && c.sessions_active.includes(oldKey)) {
      newSessionsActive.push(newKey);
    }
  });
  
  energeticEntries.forEach(([key, session]) => { newSessions[key] = session; });
  c.sessions = newSessions;
  c.sessions_active = newSessionsActive;
  
  // Synchroniser avec clientProgram si on utilise la hiérarchie
  if (macroId && mesoId && typeof syncClientProgram === 'function') {
    syncClientProgram();
  }
  
  try { 
    await saveClientProgram(); 
    rebuildEditorSelects(); 
    renderVisu(); 
    renderClientGrid(); 
    toast('Séance '+sessType+' supprimée','w'); 
  }
  catch(e) { 
    console.error(e);
    toast('Erreur','e'); 
  }
}

// Legacy stubs
function syncEditorEx() {}
function liveRecap() {}
function saveSessParams() { saveFullSession(); }
async function saveEx() { saveFullSession(); }
async function addEx() { addExEditor(); }
async function dupEx() {
  const i = editorExos.length-1; if(i<0)return;
  const copy = Object.assign({}, editorExos[i], { name:editorExos[i].name+' (copie)' });
  editorExos.push(copy); renderEditorExos();
}
async function delEx() { if(editorExos.length>1){editorExos.pop();renderEditorExos();}else toast('Au moins 1 exercice','w'); }
async function toggleSuperset() { if(editorExos.length>=2){ edAddSuperset(editorExos.length-1); } }

function updateDbFilters() {}
function populateEditorDbFilters() {}
function pickFromDb() {}

// Fonction pour ouvrir le modal +Séance directement à l'étape 3 (sélection client)
function _openAddSessModalAtStep3(currentCycle) {
  const modalHtml = `
    <div id="modal-add-sess" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:420px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 40px rgba(0,0,0,0.3);border:1px solid var(--border)">
        
        <!-- Vue 3: Copier - Sélection du client -->
        <div id="add-sess-step3-client">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Copier une séance</h3>
            <button onclick="document.getElementById('modal-add-sess').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
          </div>
          
          <p style="color:var(--muted);margin-bottom:1rem;font-size:.85rem">Destination: ${_addSessTargetCycleId === 'new' ? 'Nouveau cycle' : (currentCycle.macroId && currentCycle.mesoId ? `MA${currentCycle.macroId} / ME${currentCycle.mesoId} / C${currentCycle.id}` : `C${currentCycle.id}`)} — ${h(currentCycle.focus)}<br>Sélectionnez le client source :</p>
          
          <div id="add-sess-clients-list" style="display:flex;flex-direction:column;gap:.5rem;max-height:300px;overflow-y:auto;padding:.5rem;background:var(--surface);border-radius:1rem;margin-bottom:1.5rem">
            <!-- Rempli dynamiquement -->
          </div>
          
          <button onclick="document.getElementById('modal-add-sess').remove()" class="btn btn-ghost" style="width:100%;padding:1rem">Annuler</button>
        </div>
        
        <!-- Vue 4: Copier - Sélection du cycle et séance -->
        <div id="add-sess-step4-session" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_addSessBackToStep3()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Choisir la séance</h3>
          </div>
          
          <div style="margin-bottom:1rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Cycle</label>
            <select id="add-sess-src-cycle" class="inp" style="margin-bottom:1rem" onchange="_addSessLoadSessions(this.value)">
              <option value="">-- Choisir un cycle --</option>
            </select>
          </div>
          
          <div style="margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Séance à copier</label>
            <div id="add-sess-src-sessions" style="display:flex;gap:.5rem;flex-wrap:wrap;min-height:50px;padding:.5rem;background:var(--surface);border-radius:.75rem;margin-bottom:1rem">
              <p style="font-size:.75rem;color:var(--muted);font-style:italic;width:100%;text-align:center">Sélectionnez un cycle</p>
            </div>
          </div>
          
          <button id="btn-validate-sess-selection" onclick="_addSessValidateSessionSelection()" class="btn btn-primary" style="width:100%;padding:1rem;margin-bottom:.75rem;opacity:0.5" disabled>Valider la séance</button>
          <button onclick="_addSessBackToStep3()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
        <!-- Vue 5: Lettre et confirmation -->
        <div id="add-sess-step5-confirm" style="display:none">
          <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
            <button onclick="_addSessBackFromConfirm()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem;padding:.5rem">←</button>
            <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">Confirmer</h3>
          </div>
          
          <div style="background:var(--surface);padding:1rem;border-radius:1rem;margin-bottom:1.5rem">
            <div style="font-size:.75rem;color:var(--muted);margin-bottom:.25rem">Récapitulatif</div>
            <div id="add-sess-summary" style="font-size:.9rem"></div>
          </div>
          
          <div style="margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Lettre de la séance</label>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap" id="add-sess-letters-container">
              <!-- Rempli dynamiquement -->
            </div>
          </div>
          
          <button onclick="_addSessFinalize()" class="btn btn-primary" style="width:100%;padding:1rem;margin-bottom:.75rem" id="btn-finalize-add-sess">Créer la séance</button>
          <button onclick="_addSessBackFromConfirm()" class="btn btn-ghost" style="width:100%;padding:1rem">← Retour</button>
        </div>
        
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-add-sess');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  
  // Charger la liste des clients
  _addSessLoadClientsList();
}

// Exports
window.deleteSession = deleteSession;
