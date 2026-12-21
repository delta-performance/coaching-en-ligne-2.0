const coachInsightEscape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const coachInsightEncodeMessage = value => encodeURIComponent(String(value || '')).replace(/'/g, '%27');

window._coachInsightResults ||= {};

function coachInsightDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}

function coachInsightStats(logs) {
  const now = Date.now();
  const currentStart = now - 30 * 86400000;
  const previousStart = now - 60 * 86400000;
  const datedLogs = logs.map(log => ({ ...log, _date: coachInsightDate(log.timestamp) }))
    .filter(log => log._date)
    .sort((a, b) => b._date - a._date);
  const recent = datedLogs.filter(log => log._date.getTime() >= currentStart);
  const previous = datedLogs.filter(log => log._date.getTime() >= previousStart && log._date.getTime() < currentStart);
  const rpes = recent.map(log => Number(log.rpe)).filter(value => Number.isFinite(value) && value >= 1 && value <= 10);
  const averageRpe = rpes.length ? rpes.reduce((sum, value) => sum + value, 0) / rpes.length : null;
  const priorRpes = previous.map(log => Number(log.rpe)).filter(value => Number.isFinite(value) && value >= 1 && value <= 10);
  const priorAverageRpe = priorRpes.length ? priorRpes.reduce((sum, value) => sum + value, 0) / priorRpes.length : null;
  const dayGap = datedLogs.length ? Math.floor((now - datedLogs[0]._date.getTime()) / 86400000) : null;
  const performanceByExercise = new Map();
  logs.forEach(log => (log.performance || []).forEach(item => {
    const exercise = String(item.exercise || '').trim();
    if (!exercise) return;
    const bestLoad = (item.sets || []).reduce((max, set) => Math.max(max, Number(set.weight) || 0), 0);
    const bestReps = (item.sets || []).reduce((max, set) => Math.max(max, Number(set.reps) || 0), 0);
    if (!bestLoad && !bestReps) return;
    const list = performanceByExercise.get(exercise) || [];
    list.push({ date: coachInsightDate(log.timestamp), bestLoad, reps: bestReps });
    performanceByExercise.set(exercise, list);
  }));
  const performance = [...performanceByExercise.entries()].slice(0, 8).map(([exercise, entries]) => {
    const chronological = entries.filter(entry => entry.date).sort((a, b) => a.date - b.date);
    const first = chronological[0] || entries[0];
    const last = chronological.at(-1) || entries.at(-1);
    return {
      exercise,
      bestLoad: last.bestLoad,
      reps: last.reps,
      loadChange: first.bestLoad && last.bestLoad ? last.bestLoad - first.bestLoad : null,
      dates: entries.length
    };
  });
  return { recent, previous, averageRpe, priorAverageRpe, dayGap, performance };
}

function coachInsightAnonymizeText(value, client) {
  let text = String(value || '').slice(0, 400);
  const privateValues = [client?.name, client?.email, client?.phone, client?.code]
    .map(value => String(value || '').trim())
    .filter(value => value.length >= 3)
    .sort((a, b) => b.length - a.length);
  privateValues.forEach(value => {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(escaped, 'ig'), '[retiré]');
  });
  return text;
}

function coachInsightMetric(label, value, note, accent = '') {
  return `<article style="padding:1rem;border:1px solid var(--border);border-radius:1rem;background:var(--surface)">
    <span style="display:block;font-size:.62rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)">${label}</span>
    <strong style="display:block;margin:.25rem 0;font:900 1.65rem 'Barlow Condensed',sans-serif;color:${accent || 'var(--text)'}">${value}</strong>
    <small style="color:var(--muted)">${note}</small>
  </article>`;
}

function coachInsightActionButton(action, draft) {
  const type = action.type || 'checkin';
  const label = type === 'progression' ? 'Voir le suivi' : 'Préparer un message';
  const message = draft || action.action || '';
  return `<button type="button" class="btn ${type === 'progression' ? 'btn-ghost' : 'btn-gold'} btn-sm"
    onclick="coachInsightAction('${type}','${coachInsightEncodeMessage(message)}')">${label}</button>`;
}

function coachInsightAction(type, encodedMessage) {
  if (!currentClient || !canManageClient(currentClient)) return;
  let message = '';
  try { message = decodeURIComponent(encodedMessage || ''); } catch (_) {}
  if (type === 'progression') {
    switchSubTab('muscu-suivi');
    return;
  }
  if (type === 'checkin' || type === 'renewal') updateClientCoachStatus(currentClient.id, 'followup');
  if (typeof openCoachChat === 'function') {
    openCoachChat();
    const input = document.getElementById('coach-chat-input');
    if (input) {
      input.value = message;
      input.focus();
    }
  }
}

function renderCoachInsightResult(result) {
  if (!result) return '';
  const list = items => items?.length
    ? `<ul style="margin:.55rem 0 0;padding-left:1.1rem;display:grid;gap:.45rem;color:var(--muted);font-size:.8rem;line-height:1.5">${items.map(item => `<li>${coachInsightEscape(item)}</li>`).join('')}</ul>`
    : '<p style="color:var(--muted);font-size:.78rem;margin:.5rem 0 0">Aucun élément net à signaler dans les données disponibles.</p>';
  const actions = (result.nextActions || []).map(action => `<article style="padding:.85rem;border:1px solid var(--border);border-radius:.85rem;background:var(--surface)">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:.75rem;flex-wrap:wrap">
      <div style="flex:1;min-width:180px"><strong>${coachInsightEscape(action.title)}</strong>
        <p style="margin:.3rem 0;color:var(--muted);font-size:.75rem;line-height:1.5">${coachInsightEscape(action.reason)} ${coachInsightEscape(action.action)}</p></div>
      ${coachInsightActionButton(action, result.messageDraft)}
    </div>
  </article>`).join('');
  return `<section style="display:grid;gap:1rem;margin-top:1rem">
    <article class="card" style="padding:1.25rem;border-left:3px solid var(--gold)">
      <span style="font-size:.62rem;letter-spacing:.12em;text-transform:uppercase;color:var(--gold)">Lecture IA · à valider par le coach</span>
      <p style="font-size:.95rem;line-height:1.65;margin:.5rem 0 0">${coachInsightEscape(result.summary)}</p>
    </article>
    <div class="grid-2" style="align-items:start">
      <article class="card" style="padding:1rem"><h4 style="margin:0;text-transform:uppercase">Ce qui avance</h4>${list(result.highlights)}</article>
      <article class="card" style="padding:1rem"><h4 style="margin:0;text-transform:uppercase">À surveiller</h4>${list(result.watchouts)}</article>
    </div>
    <article class="card" style="padding:1rem"><h4 style="margin:0 0 .75rem;text-transform:uppercase">Prochaines actions</h4><div style="display:grid;gap:.55rem">${actions || '<p style="color:var(--muted)">Aucune action proposée.</p>'}</div></article>
      ${result.messageDraft ? `<article class="card" style="padding:1rem"><div style="display:flex;justify-content:space-between;gap:.75rem;align-items:center;flex-wrap:wrap"><h4 style="margin:0;text-transform:uppercase">Message à personnaliser</h4><button type="button" class="btn btn-ghost btn-sm" onclick="coachInsightAction('encouragement','${coachInsightEncodeMessage(result.messageDraft)}')">Ouvrir dans le chat</button></div><p style="line-height:1.6;color:var(--muted);margin:.6rem 0 0">${coachInsightEscape(result.messageDraft)}</p></article>` : ''}
  </section>`;
}

async function renderCoachClientInsights() {
  const root = document.getElementById('coach-client-insights');
  if (!root) return;
  if (!currentUser?.isCoach || !currentClient || !canManageClient(currentClient)) {
    root.innerHTML = '<p class="card" style="padding:1rem">Sélectionne un client autorisé pour consulter son bilan.</p>';
    return;
  }
  const client = currentClient;
  const clientId = String(client.id);
  const cached = window._coachInsightResults[clientId];
  root.innerHTML = `<div class="card" style="padding:1.5rem">
    <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
      <div><span class="musculation-eyebrow">COACHING · LECTURE DE PROGRESSION</span>
        <h3 style="margin:.25rem 0;font:900 clamp(1.7rem,4vw,2.6rem) 'Barlow Condensed',sans-serif;text-transform:uppercase">Faire le point, puis agir</h3>
        <p style="max-width:650px;color:var(--muted);font-size:.82rem;line-height:1.55">Un aperçu des séances récentes, des signaux de progression et des pistes de suivi. L’IA aide à préparer la conversation : le coach garde la décision.</p></div>
      <span class="badge">${coachInsightEscape(client.coachStatus === 'paused' ? 'En pause' : client.coachStatus === 'followup' ? 'À relancer' : 'Suivi actif')}</span>
    </header>
    <div id="coach-insight-metrics" class="grid-2" style="margin-top:1rem"></div>
    <div id="coach-insight-progress" style="margin-top:.75rem"></div>
    <div style="padding:1rem;margin-top:1rem;border:1px solid rgba(240,165,0,.3);border-radius:.9rem;background:rgba(240,165,0,.06)">
      <strong style="font-size:.75rem">Confidentialité avant génération</strong>
      <p style="font-size:.7rem;color:var(--muted);line-height:1.55;margin:.35rem 0 .7rem">Si tu lances le bilan, seules l’activité sportive récente, le RPE, quelques performances et l’objectif sont envoyés à Gemini via la clé configurée sur cet ordinateur. Le nom, les coordonnées, les commentaires libres et les mesures corporelles ne sont pas transmis. N’inclus pas de donnée médicale. Google traite la requête selon les conditions de ton compte et de ton modèle.</p>
      <label style="display:flex;gap:.55rem;align-items:flex-start;font-size:.74rem;line-height:1.45">
        <input id="coach-insight-consent" type="checkbox" style="margin-top:.15rem;accent-color:var(--gold)">
        <span>Je confirme l’envoi de ce contexte sportif anonymisé à Gemini pour produire une aide à la décision.</span>
      </label>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:.8rem">
        <button id="coach-insight-generate" class="btn btn-gold btn-sm" type="button" disabled onclick="generateCoachClientInsights()">Générer le bilan IA</button>
        <button id="coach-insight-key-config" class="btn btn-ghost btn-sm" type="button" onclick="toggleCoachInsightKeyForm()">Configurer la clé IA</button>
        <span id="coach-insight-key-status" role="status" style="font-size:.68rem;color:var(--muted)">Vérification de la clé…</span>
      </div>
      <div id="coach-insight-key-form" class="hidden" style="display:flex;gap:.45rem;flex-wrap:wrap;margin-top:.75rem">
        <input id="coach-insight-api-key" class="inp" type="password" autocomplete="off" placeholder="Clé Gemini API" style="flex:1;min-width:200px">
        <button class="btn btn-ghost btn-sm" type="button" onclick="saveCoachInsightKey()">Enregistrer sur cet ordinateur</button>
      </div>
      <p id="coach-insight-status" role="status" aria-live="polite" style="font-size:.72rem;margin:.65rem 0 0;color:var(--muted)"></p>
    </div>
    <div id="coach-insight-result">${renderCoachInsightResult(cached)}</div>
    <footer style="margin-top:1rem;padding-top:.75rem;border-top:1px solid var(--border);font-size:.66rem;color:var(--muted)">Aucun message ni renouvellement n’est envoyé automatiquement. Vérifie les données et adapte chaque proposition au contexte réel du client.</footer>
  </div>`;
  const status = document.getElementById('coach-insight-key-status');
  const generate = document.getElementById('coach-insight-generate');
  if (!window.deltaGemini) {
    status.textContent = 'Bilan IA disponible dans l’application bureau DELTA.';
    generate.disabled = true;
    document.getElementById('coach-insight-key-config').classList.add('hidden');
  } else {
    try {
      const keyStatus = await window.deltaGemini.keyStatus();
      status.textContent = keyStatus.configured ? 'Clé configurée sur cet ordinateur.' : 'Clé Gemini non configurée.';
      generate.disabled = !keyStatus.configured;
    } catch {
      status.textContent = 'Impossible de vérifier la clé Gemini.';
    }
  }
  if (clientId !== String(currentClient?.id)) return;
  const logs = Object.values(clientLogs || {});
  const stats = coachInsightStats(logs);
  const weightEntries = (window._weightHistory || [])
    .filter(entry => Number(entry.weight) > 0 && coachInsightDate(entry.date))
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const latestWeight = weightEntries.at(-1);
  const firstWeight = weightEntries[0];
  const weightChange = weightEntries.length > 1
    ? Number(latestWeight.weight) - Number(firstWeight.weight)
    : null;
  const deltaSessions = stats.recent.length - stats.previous.length;
  const sessionTrend = stats.previous.length
    ? `${deltaSessions > 0 ? '+' : ''}${deltaSessions} vs les 30 jours précédents`
    : 'pas de période précédente comparable';
  const rpeNote = stats.averageRpe == null
    ? 'pas de RPE récent'
    : stats.priorAverageRpe == null ? 'moyenne des séances récentes' : `vs ${stats.priorAverageRpe.toFixed(1)} auparavant`;
  document.getElementById('coach-insight-metrics').innerHTML = [
    coachInsightMetric('Séances · 30 jours', stats.recent.length, sessionTrend, 'var(--gold)'),
    coachInsightMetric('RPE moyen · 30 jours', stats.averageRpe == null ? '—' : stats.averageRpe.toFixed(1), rpeNote),
    coachInsightMetric('Dernière séance', stats.dayGap == null ? 'Aucune' : stats.dayGap === 0 ? 'Aujourd’hui' : `Il y a ${stats.dayGap} j`, stats.dayGap != null && stats.dayGap >= 14 ? 'Un point de contact peut aider' : 'Repère de régularité'),
    coachInsightMetric('Exercices suivis', stats.performance.length, 'avec charge ou répétitions enregistrées'),
    coachInsightMetric('Poids · suivi privé', latestWeight ? `${Number(latestWeight.weight)} kg` : '—',
      latestWeight ? weightChange == null ? `mesure du ${new Date(latestWeight.date).toLocaleDateString('fr-FR')}` : `${weightChange > 0 ? '+' : ''}${weightChange.toFixed(1)} kg depuis la première mesure` : 'aucune mesure enregistrée')
  ].join('');
  document.getElementById('coach-insight-progress').innerHTML = stats.performance.length
    ? `<div style="display:flex;gap:.4rem;flex-wrap:wrap">${stats.performance.map(item => `<span class="badge" title="${item.dates} relevé(s)">${coachInsightEscape(item.exercise)} · ${item.bestLoad ? `${item.bestLoad} kg${item.loadChange ? ` · ${item.loadChange > 0 ? '+' : ''}${item.loadChange} kg` : ''}` : `${item.reps} reps`}</span>`).join('')}</div>`
    : '<p style="margin:.5rem 0;color:var(--muted);font-size:.75rem">Les performances détaillées apparaîtront quand des charges ou répétitions seront enregistrées dans les rapports.</p>';
}

function toggleCoachInsightKeyForm() {
  document.getElementById('coach-insight-key-form')?.classList.toggle('hidden');
}

async function saveCoachInsightKey() {
  const input = document.getElementById('coach-insight-api-key');
  const key = input?.value.trim();
  const status = document.getElementById('coach-insight-key-status');
  if (!key || !window.deltaGemini) return;
  try {
    await window.deltaGemini.saveKey(key);
    input.value = '';
    status.textContent = 'Clé enregistrée de manière sécurisée sur cet ordinateur.';
    document.getElementById('coach-insight-generate').disabled = false;
  } catch (error) {
    status.textContent = error.message || 'Enregistrement de la clé impossible.';
  }
}

async function generateCoachClientInsights() {
  const client = currentClient;
  const status = document.getElementById('coach-insight-status');
  const button = document.getElementById('coach-insight-generate');
  if (!client || !canManageClient(client) || !window.deltaGemini) {
    if (status) status.textContent = 'Le bilan IA nécessite l’application bureau et un client autorisé.';
    return;
  }
  if (!document.getElementById('coach-insight-consent')?.checked) {
    status.textContent = 'Confirme la transmission du contexte anonymisé avant de lancer le bilan.';
    return;
  }
  button.disabled = true;
  status.textContent = 'Lecture des séances puis génération du bilan…';
  try {
    let logs = Object.values(clientLogs || {});
    try {
      const snapshot = await window.fdb.getDocs(window.fdb.collection(window.db, 'apps', APP_ID, 'clients', client.id, 'logs'));
      logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      if (!logs.length) throw error;
    }
    const stats = coachInsightStats(logs);
    const context = {
      goal: coachInsightAnonymizeText(client.objectif, client),
      status: client.coachStatus || 'active',
      weeks: client.createdAt && coachInsightDate(client.createdAt)
        ? Math.floor((Date.now() - coachInsightDate(client.createdAt).getTime()) / (7 * 86400000))
        : 0,
      recentWorkouts: stats.recent.slice(0, 16).map(log => ({
        date: log._date.toISOString().slice(0, 10),
        rpe: Number(log.rpe) || null,
        exerciseCount: (log.performance || []).length,
        performance: (log.performance || []).slice(0, 8).map(item => ({
          exercise: coachInsightAnonymizeText(String(item.exercise || '').slice(0, 60), client),
          bestLoad: (item.sets || []).reduce((max, set) => Math.max(max, Number(set.weight) || 0), 0),
          reps: (item.sets || []).reduce((max, set) => Math.max(max, Number(set.reps) || 0), 0)
        }))
      }))
    };
    const result = await window.deltaGemini.analyzeClientProgress({ context });
    if (String(currentClient?.id) !== String(client.id)) return;
    window._coachInsightResults[String(client.id)] = result;
    document.getElementById('coach-insight-result').innerHTML = renderCoachInsightResult(result);
    status.textContent = `Bilan prêt · ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}. À relire avant toute action.`;
  } catch (error) {
    status.textContent = error.message || 'Le bilan n’a pas pu être généré.';
  } finally {
    if (String(currentClient?.id) === String(client.id)) button.disabled = false;
  }
}
