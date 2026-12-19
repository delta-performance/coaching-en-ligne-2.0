let rugbyImportRows = [];
let rugbyImportChoices = {};
let rugbyImportIndex = -1;

function openRugbyImportModal() {
  rugbyImportRows = [];
  rugbyImportChoices = {};
  rugbyImportIndex = -1;
  document.getElementById('rugby-import-file').value = '';
  document.getElementById('rugby-import-workspace').classList.add('hidden');
  document.getElementById('rugby-import-status').textContent = 'Export SCApp attendu : JSON contenant la collection « seances ».';
  openModal('modal-rugby-import');
}

function rugbyCollectionRows(payload) {
  const raw = payload?.collections?.seances || payload?.seances || payload?.sessions;
  if (Array.isArray(raw)) return raw.map((row, i) => ({ ...row, id: row.id || row._id || `seance_${i}` }));
  if (raw && typeof raw === 'object') return Object.entries(raw).map(([id, row]) => ({ ...row, id: row.id || row._id || id }));
  return [];
}

function rugbyBlocks(session) {
  return (Array.isArray(session.blocs) ? session.blocs : []).map((block, index) => {
    const groups = Array.isArray(block.groupes) ? block.groupes : (Array.isArray(block.exercices) ? [{ nom: 'Groupe principal', exercices: block.exercices }] : []);
    return { ...block, id: block.id || `bloc_${index}`, nom: block.nom || `Bloc ${index + 1}`, groups: groups.filter(group => Array.isArray(group.exercices) && group.exercices.some(ex => rugbyExerciseName(ex))) };
  }).filter(block => block.groups.length);
}

function rugbyExerciseName(ex) {
  return String(ex?.exercice || ex?.nom || ex?.name || ex?.mouvement || ex?.titre || '').trim();
}

async function onRugbyExportFileSelected(file) {
  if (!file) return;
  const status = document.getElementById('rugby-import-status');
  try {
    const payload = JSON.parse(await file.text());
    rugbyImportRows = rugbyCollectionRows(payload).filter(session => rugbyBlocks(session).length);
    if (!rugbyImportRows.length) throw new Error('Aucune séance avec mouvements trouvée dans collections.seances.');
    const select = document.getElementById('rugby-import-session');
    select.innerHTML = rugbyImportRows.map((session, index) => {
      const date = session.date ? ` · ${h(session.date)}` : '';
      return `<option value="${index}">${h(session.theme || session.nom || 'Séance Rugby')}${date} · ${rugbyBlocks(session).length} bloc(s)</option>`;
    }).join('');
    document.getElementById('rugby-import-workspace').classList.remove('hidden');
    status.textContent = `${rugbyImportRows.length} séance(s) détectée(s). Sélectionne une variante par bloc; aucune donnée joueur ne sera copiée.`;
    selectRugbyImportSession(select.value);
  } catch (error) {
    rugbyImportRows = [];
    document.getElementById('rugby-import-workspace').classList.add('hidden');
    status.textContent = error.message || 'Fichier JSON invalide.';
  }
}
window.onRugbyExportFileSelected = onRugbyExportFileSelected;

function selectRugbyImportSession(index) {
  rugbyImportIndex = Number(index);
  const session = rugbyImportRows[rugbyImportIndex];
  if (!session) return;
  rugbyImportChoices = {};
  rugbyBlocks(session).forEach((block, blockIndex) => {
    rugbyImportChoices[blockIndex] = { include: true, group: 0 };
  });
  renderRugbyImportPreview();
}
window.selectRugbyImportSession = selectRugbyImportSession;

function updateRugbyImportChoice(blockIndex, field, value) {
  if (!rugbyImportChoices[blockIndex]) return;
  rugbyImportChoices[blockIndex][field] = field === 'group' ? Number(value) : !!value;
  renderRugbyImportPreview();
}
window.updateRugbyImportChoice = updateRugbyImportChoice;

function renderRugbyImportPreview() {
  const session = rugbyImportRows[rugbyImportIndex];
  const target = document.getElementById('rugby-import-preview');
  if (!session || !target) return;
  const blocks = rugbyBlocks(session);
  target.innerHTML = blocks.map((block, index) => {
    const choice = rugbyImportChoices[index] || { include: true, group: 0 };
    const options = block.groups.map((group, groupIndex) =>
      `<option value="${groupIndex}" ${choice.group === groupIndex ? 'selected' : ''}>${h(group.nom || `Variante ${groupIndex + 1}`)} · ${group.exercices.length} mouvement(s)</option>`
    ).join('');
    const selected = block.groups[choice.group] || block.groups[0];
    const names = (selected?.exercices || []).map(ex => rugbyExerciseName(ex)).filter(Boolean);
    return `<section style="padding:.75rem;border:1px solid var(--border);border-radius:.8rem;background:var(--surface);opacity:${choice.include ? 1 : .55}">
      <div style="display:flex;align-items:center;gap:.65rem;flex-wrap:wrap">
        <label style="display:flex;align-items:center;gap:.4rem;font-size:.72rem;font-weight:800"><input type="checkbox" ${choice.include ? 'checked' : ''} onchange="updateRugbyImportChoice(${index},'include',this.checked)">${h(block.nom)}</label>
        <select class="inp" style="flex:1;min-width:190px;padding:.5rem" onchange="updateRugbyImportChoice(${index},'group',this.value)">${options}</select>
      </div>
      <div style="margin:.45rem 0 0 1.5rem;color:var(--muted);font-size:.68rem">${names.map(h).join(' · ')}</div>
    </section>`;
  }).join('');
}

function rugbyBlockKind(name) {
  const text = String(name || '').toLowerCase();
  if (/warm|échauff|prep/.test(text)) return 'warmup';
  if (/force|strength|muscu/.test(text)) return 'strength';
  if (/assistance|accessoire|hypertroph/.test(text)) return 'accessory';
  if (/metcon|conditioning|crossfit|wod|cardio/.test(text)) return 'metcon';
  if (/mobil|retour au calme|cool/.test(text)) return 'mobility';
  return 'custom';
}

function mapRugbyWod(config) {
  if (!config?.enabled) return { format: 'standard', config: {} };
  const aliases = { 'for-time': 'for-time', amrap: 'amrap', emom: 'emom', tabata: 'tabata', rft: 'rft', 'for-load': 'for-load', chipper: 'for-time', 'for-reps': 'amrap', 'for-tonnage': 'for-load', intervals: 'tabata' };
  const format = aliases[config.format] || 'standard';
  const mapped = {};
  ['timeCap', 'durationMinutes', 'rounds', 'intervals', 'cycleMinutes', 'workSeconds', 'restSeconds', 'attempts'].forEach(key => {
    if (config[key] !== undefined && config[key] !== null && config[key] !== '') mapped[key] = config[key];
  });
  if (format === 'for-load' && config.loadLimitType !== 'time' && config.attempts) mapped.attempts = config.attempts;
  return { format, config: mapped };
}

function mapRugbyExercise(ex, blockId, index) {
  const intensityUnit = ex.intensityUnit || 'RPE';
  const intensity = ex.rpe ?? ex.intensity ?? '';
  const prescription = intensity !== '' && intensityUnit !== 'RPE' ? `Intensité SCApp : ${intensity} ${intensityUnit}.` : '';
  const crossDetails = [
    ex.crossQuantity != null ? `Quantité WOD : ${ex.crossQuantity} ${ex.crossUnit || 'reps'}` : '',
    ex.crossTimeAvailable ? `Temps : ${ex.crossTimeAvailable}` : '',
    ex.crossMinute ? `Minute : ${ex.crossMinute}` : ''
  ].filter(Boolean).join(' · ');
  const note = [crossDetails, prescription].filter(Boolean).join(' · ');
  const mapScheme = (scheme, fallbackReps, fallbackPct) => scheme && typeof scheme === 'object' && scheme.enabled !== false ? ({
    sets: Number(scheme.nbSets ?? scheme.sets ?? 1),
    reps: scheme.nbReps ?? scheme.reps ?? fallbackReps,
    pct: Number(scheme.pct ?? scheme.intensity ?? fallbackPct),
    maxReps: !!scheme.maxReps
  }) : undefined;
  return {
    name: rugbyExerciseName(ex) || `Mouvement ${index + 1}`,
    desc: ex.description || ex.desc || '',
    reps: String(ex.crossQuantity ?? ex.nbReps ?? ex.reps ?? ''),
    sets: String(ex.nbSets ?? ex.sets ?? ''),
    rpeTarget: intensityUnit === 'RPE' && intensity !== '' ? String(intensity) : '',
    restSet: String(ex.recup || ex.rest || ''),
    tst: String(ex.tempo || ex.tst || ''),
    comment: note,
    superset: !!ex.isSuperset,
    maxReps: !!ex.maxReps,
    dropSet: mapScheme(ex.dropSet, 10, 70),
    backoffSet: mapScheme(ex.backoffSet, 8, 80),
    blockId
  };
}

function buildImportedRugbySession(session) {
  const blocks = [];
  const exercises = [];
  let wod = { format: 'standard', config: {} };
  rugbyBlocks(session).forEach((block, index) => {
    const choice = rugbyImportChoices[index];
    if (!choice?.include) return;
    const group = block.groups[choice.group] || block.groups[0];
    const id = `rugby_${index}_${Date.now()}`;
    const sourceExercises = group.exercices.filter(ex => rugbyExerciseName(ex));
    const blockExercises = sourceExercises.map((ex, exIndex) => mapRugbyExercise(ex, id, exIndex));
    blockExercises.forEach((exercise, exIndex) => {
      const current = sourceExercises[exIndex];
      const next = sourceExercises[exIndex + 1];
      exercise.superset = !!(current?.isSuperset && next?.isSuperset && String(current.numExo) === String(next.numExo));
    });
    if (!blockExercises.length) return;
    blocks.push({ id, name: block.nom, kind: rugbyBlockKind(block.nom), comment: '', optional: !!block.facultatif });
    exercises.push(...blockExercises);
    if (wod.format === 'standard' && group.crossTraining?.enabled) wod = mapRugbyWod(group.crossTraining);
  });
  return {
    blocks, exercises, workoutFormat: wod.format, workoutConfig: wod.config,
    mode: wod.format === 'standard' ? 'classic' : 'circuit',
    rest: '45s', tours: String(wod.config.rounds || 3),
    comment: `Import SCApp Rugby · ${session.theme || session.nom || 'Séance'}${session.date ? ` · ${session.date}` : ''}`
  };
}

function selectedEditorCycle() {
  const id = getEdCycleId();
  const hierarchy = window._hierarchy || {};
  if (hierarchy.currentMacro && hierarchy.currentMeso && id && typeof getMicroById === 'function') {
    const cycle = getMicroById(hierarchy.currentMacro, hierarchy.currentMeso, id);
    if (cycle) return cycle;
  }
  const cycles = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
  return cycles.find(cycle => String(cycle.id) === String(id));
}

async function confirmRugbySessionImport() {
  const source = rugbyImportRows[rugbyImportIndex];
  const cycle = selectedEditorCycle();
  if (!source || !cycle) return toast('Sélectionne d’abord un client et un cycle de destination.', 'w');
  const used = new Set(getAllSessions(cycle).map(String));
  const letter = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(key => !used.has(key));
  if (!letter) return toast('Ce cycle a déjà 26 séances; libère un emplacement avant l’import.', 'w');
  const imported = buildImportedRugbySession(source);
  if (!imported.exercises.length) return toast('Aucun mouvement dans les blocs sélectionnés.', 'w');
  if (!confirm(`Créer la séance ${letter} (nouvel emplacement) dans le cycle ${cycle.id} avec ${imported.blocks.length} bloc(s) et ${imported.exercises.length} mouvement(s) ?`)) return;
  try {
    const ok = await window.saveImportedSessionToEditor(imported, letter);
    if (ok) {
      closeModal('modal-rugby-import');
      toast(`Séance SCApp dupliquée en ${letter}.`, 's', 4500);
    } else toast('La séance n’a pas pu être enregistrée dans ce cycle.', 'e', 5000);
  } catch (error) {
    toast(error.message || 'Échec de la sauvegarde de la séance importée.', 'e', 5500);
  }
}
window.confirmRugbySessionImport = confirmRugbySessionImport;
