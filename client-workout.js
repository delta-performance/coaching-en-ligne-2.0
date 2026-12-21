// ── WORKOUT PERFORMANCE LOGGING ──────────────────────
// Guard: ensure workoutData exists even if state.js loaded before this
if (typeof workoutData === 'undefined') window.workoutData = {};
if (typeof _clientPRData === 'undefined') window._clientPRData = { records:{} };
if (typeof _perfModalExIdx === 'undefined') window._perfModalExIdx = -1;
if (typeof _perfModalSets === 'undefined') window._perfModalSets = 3;
if (typeof _perfMode === 'undefined') window._perfMode = 'same';
if (typeof _perfPlannedReps === 'undefined') window._perfPlannedReps = '';
if (typeof _perfExType === 'undefined') window._perfExType = 'musculaire';
if (typeof _perfModalSetPlan === 'undefined') window._perfModalSetPlan = [];

function _getLastWeight(exName) {
  const pr = _clientPRData && _clientPRData.records && _clientPRData.records[exName];
  if (!pr || !pr.history || !pr.history.length) return '';
  const sorted = pr.history.slice().sort((a,b) => new Date(b.date)-new Date(a.date));
  return sorted[0].weight || '';
}

function openPerfModal(exIdx, exName, setsCount, plannedReps, exType) {
  _perfModalExIdx = exIdx;
  _perfModalSets = parseInt(setsCount) || 3;
  _perfPlannedReps = plannedReps || '';
  _perfExType = exType || 'musculaire';
  const cycle = clientProgram.find(item => item.id === currentSess.cycle);
  const exercise = cycle ? getSessEx(cycle, currentSess.type)[exIdx] : null;
  _perfModalSetPlan = buildPerfSetPlan(exercise, _perfModalSets);
  const requiresIndividualSets = _perfModalSetPlan.some(set => set.kind !== 'Série') || exercise?.maxReps;
  _perfMode = workoutData[exIdx] ? workoutData[exIdx].type : (_perfExType === 'energetique' ? 'energetique' : (requiresIndividualSets ? 'individual' : 'same'));
  if (requiresIndividualSets && _perfMode === 'same') _perfMode = 'individual';
  document.getElementById('perf-ex-name').innerText = exName;
  document.getElementById('perf-modal-content').innerHTML = buildPerfForm(workoutData[exIdx], exName);
  openModal('modal-perf');
}

function buildPerfSetPlan(exercise, baseCount) {
  const plan = [];
  const mainCount = Math.max(1, Number(baseCount) || 3);
  for (let i = 0; i < mainCount; i++) {
    const setData = exercise?.variableSeries ? exercise.seriesData?.[i] : null;
    const setReps = setData?.reps ?? exercise?.reps ?? '';
    const mode = { percent: '% 1RM', kg: 'kg', rpe: 'RPE', rir: 'RIR' }[exercise?.loadMode] || '';
    const intensity = setData?.intensity != null && mode
      ? `${setData.intensity} ${mode}`
      : exercise?.loadValue && mode ? `${exercise.loadValue} ${mode}` : '';
    plan.push({
      kind: 'Série',
      label: `S${i + 1}${exercise?.maxReps ? ' · max reps' : setReps ? ` · ${setReps}` : ''}${intensity ? ` · ${intensity}` : ''}`,
      reps: exercise?.maxReps ? '' : setReps
    });
  }
  [['dropSet', 'D', 'Drop'], ['backoffSet', 'B', 'Back-off']].forEach(([key, prefix, kind]) => {
    const scheme = exercise?.[key];
    if (!scheme) return;
    const count = Math.max(1, Number(scheme.sets) || 1);
    const unit = scheme.repsMode === 'time' ? 's' : scheme.repsMode === 'meters' ? 'm' : ' reps';
    const cluster = (scheme.clusterSplit || []).map(part => `${part.value}${part.type === 'time' ? 's' : part.type === 'meters' ? 'm' : ''}`).join('+');
    const variantLabel = key === 'backoffSet' && scheme.variant === 'plateau' ? ' · plateau' : '';
    const clusterLabel = scheme.clusterRest ? ` · cluster ${scheme.clusterRest}` : '';
    for (let i = 0; i < count; i++) {
      const setData = scheme.variableSeries ? scheme.seriesData?.[i] : null;
      const setReps = setData?.reps ?? scheme.reps ?? (key === 'dropSet' ? 10 : 8);
      const intensity = setData?.intensity ?? scheme.pct ?? (key === 'dropSet' ? 70 : 80);
      const maxLabel = scheme.maxReps ? 'max reps' : `${setReps}${unit}`;
      plan.push({
        kind,
        label: `${prefix}${i + 1} · ${maxLabel} · ${intensity}%${variantLabel}${cluster ? ` · ${cluster}` : ''}${clusterLabel}`,
        reps: scheme.maxReps ? '' : setReps
      });
    }
    (scheme.bonusSeriesData || []).forEach((bonus, i) => {
      const reps = bonus.reps ?? scheme.reps ?? (key === 'dropSet' ? 10 : 8);
      const unitSuffix = scheme.repsMode === 'time' ? 's' : scheme.repsMode === 'meters' ? 'm' : ' reps';
      plan.push({
        kind: 'Bonus',
        label: `${prefix}★${i + 1} · ${scheme.maxReps ? 'max reps' : `${reps}${unitSuffix}`} · ${bonus.intensity ?? scheme.pct ?? 80}%${variantLabel}${clusterLabel}`,
        reps: scheme.maxReps ? '' : reps
      });
    });
  });
  return plan;
}

function buildPerfForm(existing, exName) {
  if (_perfExType === 'energetique') return _buildEnergeticForm(existing);
  const requiresIndividualSets = _perfModalSetPlan.some(set => set.kind !== 'Série') || _perfModalSetPlan.some(set => set.label.includes('max reps'));
  const type = requiresIndividualSets ? 'individual' : (existing ? existing.type : _perfMode);
  const sets = existing ? existing.sets : [];
  const lastW = exName ? _getLastWeight(exName) : '';
  return `${requiresIndividualSets ? '' : `<div style="display:flex;gap:.5rem;margin-bottom:1.25rem">
    <button id="perf-mode-same" onclick="setPerfMode('same')" style="flex:1;padding:.6rem;border-radius:.75rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;font-size:.75rem;text-transform:uppercase;cursor:pointer;border:1px solid ${type==='same'?'rgba(240,165,0,.5)':'var(--border)'};background:${type==='same'?'rgba(240,165,0,.15)':'var(--surface)'};color:${type==='same'?'var(--gold)':'var(--muted)'}">Même charge</button>
    <button id="perf-mode-individual" onclick="setPerfMode('individual')" style="flex:1;padding:.6rem;border-radius:.75rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;font-size:.75rem;text-transform:uppercase;cursor:pointer;border:1px solid ${type==='individual'?'rgba(59,130,246,.5)':'var(--border)'};background:${type==='individual'?'rgba(59,130,246,.15)':'var(--surface)'};color:${type==='individual'?'#60a5fa':'var(--muted)'}">Par série</button>
  </div>`}
  <div id="perf-fields">${type==='same' ? _buildSameFields(sets[0], lastW) : _buildIndivFields(sets, _perfModalSets, lastW)}</div>`;
}

function _buildEnergeticForm(existing) {
  const rpe = existing ? (existing.rpe || '') : '';
  const comment = existing ? (existing.comment || '') : '';
  _perfMode = 'energetique';
  return `<div style="text-align:center;padding:.5rem 0 1rem">
    <div style="display:inline-flex;align-items:center;gap:.5rem;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.3);border-radius:.75rem;padding:.4rem .875rem;margin-bottom:1.25rem">
      <span style="font-size:.75rem">⚡</span>
      <span style="font-family:'Barlow Condensed',sans-serif;font-size:.6rem;font-weight:900;text-transform:uppercase;letter-spacing:.1em;color:#60a5fa">Exercice énergétique</span>
    </div>
    <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">RPE ressenti (1–10)</label>
    <input type="number" min="1" max="10" step="0.5" id="perf-rpe-val" class="inp" value="${rpe}" placeholder="7" style="font-size:2.5rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-align:center;padding:1rem;width:100%;max-width:200px;margin:0 auto;display:block">
    <p style="margin-top:.5rem;font-size:.65rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif">1 = très facile · 10 = effort maximal</p>
  </div>
  <div style="margin-top:1rem">
    <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Commentaire (optionnel)</label>
    <textarea id="perf-energy-comment" class="inp" rows="3" placeholder="Ressenti, difficulté, notes...">${comment}</textarea>
  </div>`;
}

function _buildSameFields(s, lastW) {
  const weightVal = (s && s.weight) ? s.weight : (lastW || '');
  const repsVal = (s && s.reps) ? s.reps : _perfPlannedReps;
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
    <div>
      <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Poids (kg)</label>
      <input type="number" step="0.5" min="0" id="perf-weight-0" class="inp" value="${weightVal}" placeholder="80" style="font-size:1.75rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-align:center;padding:1rem">
    </div>
    <div>
      <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Reps</label>
      <input type="number" min="0" id="perf-reps-0" class="inp" value="${repsVal}" placeholder="10" style="font-size:1.75rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-align:center;padding:1rem">
    </div>
  </div>
  <div id="perf-rm-preview" style="margin-top:1rem;text-align:center;padding:.75rem;background:rgba(240,165,0,.05);border:1px solid rgba(240,165,0,.15);border-radius:.875rem;display:none">
    <span style="font-size:.6rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase">1RM théorique :</span>
    <span id="perf-rm-val" style="font-family:'Barlow Condensed',sans-serif;font-size:1.5rem;font-weight:900;font-style:italic;color:var(--gold);margin-left:.5rem">—</span>
  </div>`;
}

function _buildIndivFields(sets, count, lastW) {
  let html = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem">
    <label style="font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted)">Poids kg × Reps</label>
    <div style="display:flex;align-items:center;gap:.5rem">
      <button onclick="_addPerfSet()" style="background:rgba(240,165,0,.15);border:1px solid rgba(240,165,0,.3);color:var(--gold);border-radius:.5rem;padding:.2rem .6rem;font-family:'Barlow Condensed',sans-serif;font-size:.65rem;font-weight:900;cursor:pointer">+ Série</button>
    </div>
  </div>
  <div id="perf-indiv-rows">`;
  const n = Math.max(_perfModalSetPlan.length, count, sets.length || count);
  for (let i = 0; i < n; i++) {
    const s = sets[i] || {};
    const planned = _perfModalSetPlan[i] || { kind: 'Série', label: `S${i + 1}`, reps: _perfPlannedReps };
    const w = s.weight || (i === 0 ? lastW : '') || '';
    const r = s.reps || planned.reps || '';
    html += _indivRow(i, w, r, planned.label);
  }
  html += `</div>`;
  return html;
}

function _indivRow(i, weight, reps, label = `S${i + 1}`) {
  return `<div id="perf-row-${i}" style="display:flex;align-items:center;gap:.75rem;margin-bottom:.5rem">
    <span style="font-family:'Barlow Condensed',sans-serif;font-size:.7rem;font-weight:900;font-style:italic;color:var(--muted);min-width:5rem">${h(label)}</span>
    <input type="number" step="0.5" min="0" id="perf-weight-${i}" class="inp" value="${weight}" placeholder="kg" style="text-align:center;padding:.5rem">
    <span style="font-size:.8rem;color:var(--muted)">×</span>
    <input type="number" min="0" id="perf-reps-${i}" class="inp" value="${reps}" placeholder="reps" style="text-align:center;padding:.5rem">
    <button onclick="document.getElementById('perf-row-${i}').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1rem;padding:.25rem">✕</button>
  </div>`;
}

function _addPerfSet() {
  const rows = document.getElementById('perf-indiv-rows'); if (!rows) return;
  const count = rows.children.length;
  rows.insertAdjacentHTML('beforeend', _indivRow(count, '', _perfPlannedReps || '', `S${count + 1}`));
}

function setPerfMode(mode) {
  const requiresIndividualSets = _perfModalSetPlan.some(set => set.kind !== 'Série') || _perfModalSetPlan.some(set => set.label.includes('max reps'));
  if (mode === 'same' && requiresIndividualSets) return;
  _perfMode = mode;
  const existing = workoutData[_perfModalExIdx];
  const exName = document.getElementById('perf-ex-name')?.innerText || '';
  const lastW = _getLastWeight(exName);
  document.getElementById('perf-fields').innerHTML = mode === 'same'
    ? _buildSameFields(existing?.sets?.[0], lastW)
    : _buildIndivFields(existing?.sets || [], _perfModalSets, lastW);
  ['same','individual'].forEach(m => {
    const btn = document.getElementById('perf-mode-'+m); if (!btn) return;
    const on = m === mode;
    if (m === 'same') { btn.style.borderColor = on?'rgba(240,165,0,.5)':'var(--border)'; btn.style.background = on?'rgba(240,165,0,.15)':'var(--surface)'; btn.style.color = on?'var(--gold)':'var(--muted)'; }
    else { btn.style.borderColor = on?'rgba(59,130,246,.5)':'var(--border)'; btn.style.background = on?'rgba(59,130,246,.15)':'var(--surface)'; btn.style.color = on?'#60a5fa':'var(--muted)'; }
  });
  if (mode === 'same') {
    const wi = document.getElementById('perf-weight-0');
    const ri = document.getElementById('perf-reps-0');
    if (wi) wi.addEventListener('input', _updateRMPreview);
    if (ri) ri.addEventListener('input', _updateRMPreview);
  }
}

function _updateRMPreview() {
  const w = parseFloat(document.getElementById('perf-weight-0')?.value) || 0;
  const r = parseInt(document.getElementById('perf-reps-0')?.value) || 0;
  const preview = document.getElementById('perf-rm-preview');
  if (!preview) return;
  if (w > 0 && r > 0) {
    const rm = Math.round(w * (1 + r/30) * 10) / 10;
    document.getElementById('perf-rm-val').innerText = rm + ' kg';
    preview.style.display = 'block';
  } else { preview.style.display = 'none'; }
}

function savePerfModal() {
  if (_perfExType === 'energetique') {
    const rpe = parseFloat(document.getElementById('perf-rpe-val')?.value) || 0;
    if (rpe === 0) { toast('Entrez un RPE','w'); return; }
    const comment = document.getElementById('perf-energy-comment')?.value.trim() || '';
    workoutData[_perfModalExIdx] = { type: 'energetique', rpe, comment };
    closeModal('modal-perf');
    const btn = document.getElementById('perf-btn-'+_perfModalExIdx);
    if (btn) { btn.style.background='rgba(59,130,246,.2)'; btn.style.borderColor='rgba(59,130,246,.4)'; btn.style.color='#60a5fa'; btn.innerText='⚡ RPE MODIF.'; }
    toast('RPE enregistré','s');
    return;
  }
  let sets = [];
  if (_perfMode === 'same') {
    const w = parseFloat(document.getElementById('perf-weight-0')?.value) || 0;
    const r = parseInt(document.getElementById('perf-reps-0')?.value) || 0;
    if (w === 0 && r === 0) { toast('Entrez au moins le poids ou les reps','w'); return; }
    sets.push({ weight: w, reps: r });
  } else {
    const rows = document.getElementById('perf-indiv-rows');
    if (!rows) return;
    rows.querySelectorAll('[id^="perf-row-"]').forEach(row => {
      const idx = row.id.replace('perf-row-','');
      const w = parseFloat(document.getElementById('perf-weight-'+idx)?.value) || 0;
      const r = parseInt(document.getElementById('perf-reps-'+idx)?.value) || 0;
      if (w > 0 || r > 0) {
        const planned = _perfModalSetPlan[Number(idx)] || { kind: 'Série' };
        sets.push({ weight: w, reps: r, kind: planned.kind });
      }
    });
    if (!sets.length) { toast('Entrez au moins une série','w'); return; }
  }
  workoutData[_perfModalExIdx] = { type: _perfMode, sets };
  closeModal('modal-perf');
  updateTonnageDisplay();
  const btn = document.getElementById('perf-btn-'+_perfModalExIdx);
  if (btn) { btn.style.background='rgba(240,165,0,.25)'; btn.style.borderColor='rgba(240,165,0,.5)'; btn.style.color='var(--gold)'; btn.innerText='📊 MODIF.'; }
  toast('Performance enregistrée','s');
}

function updateTonnageDisplay() {
  const el = document.getElementById('tonnage-display'); if (!el) return;
  const t = calcTonnage();
  if (t > 0) {
    el.classList.remove('hidden');
    document.getElementById('tonnage-value').innerText = t.toLocaleString('fr-FR', {maximumFractionDigits:1})+' kg';
  } else el.classList.add('hidden');
}

function workoutScoreFields(format) {
  const numberField = (key, label, suffix = '') =>
    `<label style="display:block;font-size:.65rem;color:rgba(255,255,255,.7);font-weight:800;text-transform:uppercase">${label}<span style="display:flex;align-items:center;gap:.5rem;margin-top:.35rem"><input data-score-key="${key}" type="number" min="0" inputmode="decimal" class="inp" style="background:rgba(255,255,255,.08);color:white;border-color:rgba(255,255,255,.2);font-size:1.2rem;padding:.8rem;min-width:0" placeholder="0">${suffix ? `<span>${suffix}</span>` : ''}</span></label>`;
  const timeFields = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">${numberField('minutes','Minutes','min')}${numberField('seconds','Secondes','s')}</div>`;
  if (format === 'standard') return '';
  const fields = {
    'for-time': `${timeFields}${numberField('rounds','Tours terminés (si incomplet)')}`,
    amrap: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">${numberField('rounds','Tours')}${numberField('reps','Répétitions')}</div>`,
    emom: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">${numberField('intervals','Intervalles validés')}${numberField('reps','Répétitions totales')}</div>`,
    tabata: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">${numberField('intervals','Intervalles réalisés')}${numberField('reps','Répétitions totales')}</div>`,
    rft: `${numberField('rounds','Tours terminés')}${timeFields}`,
    'for-load': `<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">${numberField('loadKg','Meilleure charge','kg')}${numberField('successfulAttempts','Tentatives réussies')}</div>`
  }[format] || '';
  return `<section style="margin-bottom:1.5rem;padding:1rem;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);border-radius:1rem">
    <div style="margin-bottom:.8rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;text-transform:uppercase;color:white">${h(workoutFormatLabel(format))} · Ton résultat</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:.75rem">${fields}</div>
  </section>`;
}

function readWorkoutScore() {
  const container = document.getElementById('wod-score-fields');
  if (!container?.querySelector('[data-score-key]')) return null;
  const score = {};
  container.querySelectorAll('[data-score-key]').forEach(input => {
    if (input.value !== '') score[input.dataset.scoreKey] = Number(input.value);
  });
  return Object.keys(score).length ? score : null;
}

function formatWorkoutScore(score, format) {
  if (!score || format === 'standard') return '';
  if (format === 'for-time' || format === 'rft') {
    const parts = [];
    if (score.minutes != null || score.seconds != null) {
      const minutes = Number(score.minutes) || 0;
      const seconds = String(Number(score.seconds) || 0).padStart(2, '0');
      parts.push(`${minutes}:${seconds}`);
    }
    if (score.rounds != null) parts.push(`${score.rounds} tours`);
    return parts.join(' · ');
  }
  if (format === 'amrap') return `${score.rounds ?? 0} tours + ${score.reps ?? 0} reps`;
  if (format === 'emom') return `${score.intervals ?? 0} intervalles · ${score.reps ?? 0} reps`;
  if (format === 'tabata') return `${score.intervals ?? 0} intervalles · ${score.reps ?? 0} reps`;
  if (format === 'for-load') return `${score.loadKg ?? 0} kg · ${score.successfulAttempts ?? 0} réussite(s)`;
  return '';
}

function renderWorkoutScoreForm(session, log) {
  const fields = document.getElementById('wod-score-fields');
  if (fields) fields.innerHTML = workoutScoreFields(session.workoutFormat || 'standard');
  const summary = document.getElementById('wod-score-summary');
  if (!summary) return;
  const result = formatWorkoutScore(log?.score, session.workoutFormat || 'standard');
  summary.innerHTML = result
    ? `<div style="display:inline-flex;flex-direction:column;gap:.25rem;padding:.75rem 1rem;background:rgba(255,255,255,.1);border-radius:.75rem;color:white"><span style="font-size:.6rem;text-transform:uppercase;opacity:.7">${h(workoutFormatLabel(session.workoutFormat))}</span><strong style="font-size:1.2rem">${h(result)}</strong></div>`
    : '';
}

function buildWorkoutLogSnapshot() {
  const cycle = clientProgram.find(item => item.id === currentSess.cycle);
  const exercises = cycle ? getSessEx(cycle, currentSess.type) : [];
  return Object.entries(workoutData || {}).map(([index, result]) => {
    const exercise = exercises[Number(index)];
    const loggedSets = result.type === 'same'
      ? Array(Math.max(1, Number(result.setCount) || Number(exercise?.sets) || 3)).fill(result.sets?.[0] || {}).map((set, setIndex) => ({ ...set, kind: `S${setIndex + 1}` }))
      : (Array.isArray(result.sets) ? result.sets.filter(set => set.weight || set.reps) : []);
    return {
      exercise: exercise?.name || `Exercice ${Number(index) + 1}`,
      type: result.type,
      rpe: result.rpe || null,
      comment: result.comment || '',
      sets: loggedSets.map(set => ({ weight: set.weight || 0, reps: set.reps || 0, kind: set.kind || 'Série' }))
    };
  });
}

function calcTonnage() {
  let total = 0;
  const { cycle, type } = currentSess;
  const c = clientProgram.find(x => x.id === cycle); if (!c) return 0;
  const exs = getSessEx(c, type);
  Object.entries(workoutData).forEach(([idx, data]) => {
    if (data.type === 'energetique') return;
    const ex = exs[parseInt(idx)];
    if (data.type === 'same') {
      const s = data.sets[0] || {};
      const setsCount = Number(data.setCount) || parseInt(ex?.sets) || 3;
      total += (s.weight||0) * (s.reps||0) * setsCount;
    } else {
      data.sets.forEach(s => { total += (s.weight||0) * (s.reps||0); });
    }
  });
  return total;
}

async function saveWorkoutAndPR(cid, key) {
  if (!Object.keys(workoutData).length) return 0;
  const { cycle, type } = currentSess;
  const c = clientProgram.find(x => x.id === cycle);
  const exs = c ? getSessEx(c, type) : [];
  const tonnage = calcTonnage();
  try {
    const prDoc = await window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',cid,'data','personalRecords'));
    const prData = (prDoc.exists && prDoc.data()) ? prDoc.data() : { records: {} };
    const records = prData.records || {};
    Object.entries(workoutData).forEach(([idx, data]) => {
      const ex = exs[parseInt(idx)]; if (!ex || !ex.name) return;
      if (data.type === 'energetique') return;
      const allSets = data.type === 'same'
        ? Array(Number(data.setCount) || parseInt(ex.sets) || 3).fill(null).map(()=>({...data.sets[0]}))
        : data.sets;
      allSets.forEach(s => {
        if (!s || (!s.weight && !s.reps)) return;
        const w = s.weight||0; const r = s.reps||0;
        const rm1 = r > 0 && w > 0 ? Math.round(w*(1+r/30)*10)/10 : w;
        if (!records[ex.name]) records[ex.name] = { history:[], best1RM:0 };
        records[ex.name].history.push({ date:new Date().toISOString(), weight:w, reps:r, theoreticalMax:rm1, sessionKey:key });
        if (rm1 > (records[ex.name].best1RM||0)) records[ex.name].best1RM = rm1;
      });
    });
    await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',cid,'data','personalRecords'), { records });
    window._clientPRData = { records };
  } catch(e) { console.error('PR save error', e); }
  return tonnage;
}
