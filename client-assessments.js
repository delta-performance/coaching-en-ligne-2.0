const CLIENT_TEST_TEMPLATES = [
  {
    id: 'sprint-10m',
    name: 'Sprint 10 m',
    resultLabel: 'Temps',
    unit: 's',
    instructions: 'Après un échauffement complet, pars arrêté derrière la ligne. Chronomètre 10 m, réalise 2 à 3 essais avec récupération complète et note le meilleur temps. Utilise toujours le même départ et le même mode de chronométrage.'
  },
  {
    id: 'cmj',
    name: 'Saut vertical (CMJ)',
    resultLabel: 'Hauteur',
    unit: 'cm',
    instructions: 'Après échauffement, mains sur les hanches, effectue un contre-mouvement puis saute le plus haut possible. Réalise 3 essais séparés par 60 à 90 secondes et note le meilleur résultat, avec le même outil de mesure.'
  },
  {
    id: 'cooper-12min',
    name: 'Course 12 minutes',
    resultLabel: 'Distance',
    unit: 'm',
    instructions: 'Sur une surface plate et mesurée, couvre la plus grande distance régulière possible en 12 minutes. Note la distance totale et les conditions (surface, météo, chaussures). Arrête le test si tu ressens une douleur ou un malaise.'
  }
];

let _clientPhysicalTests = [];
let _clientAssessmentResults = {};
let _clientAssessmentOpenId = null;
let _clientAssessmentCoachOpenId = null;
let _clientPendingWellnessStart = null;

function clientAssessmentClientId() {
  if (currentUser?.isCoach && window._clientAppPreviewMode) return currentClient?.id || null;
  if (!currentUser?.isCoach) return currentUser?.id || currentUser?.uid || null;
  return currentClient?.id || null;
}

function clientAssessmentDoc(clientId, name) {
  return window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'data', name);
}

function clientAssessmentActorId() {
  return window.currentAuthUser?.uid || currentUser?.uid || currentUser?.id || null;
}

async function clientAssessmentReadTests(clientId) {
  const snapshot = await window.fdb.getDoc(clientAssessmentDoc(clientId, 'physicalTests'));
  return snapshot.exists() && Array.isArray(snapshot.data()?.assignments)
    ? snapshot.data().assignments
    : [];
}

async function clientAssessmentReadWellness(clientId) {
  const snapshot = await window.fdb.getDoc(clientAssessmentDoc(clientId, 'wellnessCheckins'));
  return snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
}

async function clientAssessmentReadResult(clientId, assignmentId) {
  const snapshot = await window.fdb.getDoc(clientAssessmentDoc(clientId, `physicalTestResult_${assignmentId}`));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  const entries = Array.isArray(data?.entries) ? data.entries : null;
  return { ...data, entries, latest: entries?.[entries.length - 1] || data };
}

function clientAssessmentWellnessMarkup(entries, title) {
  const recent = entries.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 5);
  return `<section class="client-assessment-panel client-wellness-history">
    <header><span class="mobile-eyebrow">RÉCUPÉRATION</span><h3>${title}</h3>
      <p>Auto-évaluations partagées volontairement avant les séances. Elles ne constituent pas un diagnostic.</p></header>
    ${recent.length ? recent.map(entry => `<article class="client-wellness-entry">
      <strong>${h(clientAssessmentSafeDate(entry.date))}${entry.session?.type ? ` · séance ${h(entry.session.type)}` : ''}</strong>
      <div>${[['sleep','Sommeil'],['energy','Énergie'],['soreness','Courbatures'],['stress','Stress']].map(([key,label]) => `<span>${label}<b>${Number(entry.scores?.[key]) || '—'}/5</b></span>`).join('')}</div>
    </article>`).join('') : '<p class="client-assessment-empty">Aucun point bien-être partagé pour le moment.</p>'}
  </section>`;
}

function clientAssessmentSafeDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

let _coachTestsDashboardRows = [];
let _coachTestsDashboardToken = 0;

async function renderCoachTestsDashboard() {
  const root = document.getElementById('coach-tests-dashboard');
  const summary = document.getElementById('coach-tests-summary');
  if (!root || !currentUser?.isCoach) return;
  const clients = (typeof getVisibleClients === 'function' ? getVisibleClients() : allClients || [])
    .filter(client => !client.archived);
  const token = ++_coachTestsDashboardToken;
  _coachTestsDashboardRows = [];
  if (!clients.length) {
    if (summary) summary.textContent = 'Aucun client actif accessible.';
    root.innerHTML = '<div class="card" style="padding:1rem;color:var(--muted)">Aucun client actif à suivre pour le moment.</div>';
    return;
  }
  if (summary) summary.textContent = `Chargement des tests pour ${clients.length} client${clients.length > 1 ? 's' : ''}…`;
  root.innerHTML = '<div class="card" style="padding:1rem;color:var(--muted)">Chargement des tests assignés…</div>';
  const rows = await Promise.all(clients.map(async client => {
    try {
      const assignments = (await clientAssessmentReadTests(client.id)).filter(test => !test.archived);
      return { client, assignments, error: false };
    } catch (error) {
      console.warn('Lecture du suivi de tests impossible pour un client', client.id, error);
      return { client, assignments: [], error: true };
    }
  }));
  if (token !== _coachTestsDashboardToken) return;
  _coachTestsDashboardRows = rows;
  filterCoachTestsDashboard();
}

function filterCoachTestsDashboard() {
  const root = document.getElementById('coach-tests-dashboard');
  const summary = document.getElementById('coach-tests-summary');
  if (!root) return;
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
  const query = normalize(document.getElementById('coach-tests-search')?.value).trim();
  const rows = _coachTestsDashboardRows.filter(({ client, assignments }) =>
    !query || [client.name, client.code, client.email, client.group, ...assignments.map(test => test.name)]
      .some(value => normalize(value).includes(query))
  );
  const testCount = rows.reduce((sum, row) => sum + row.assignments.length, 0);
  if (summary) summary.textContent = `${rows.length} client${rows.length === 1 ? '' : 's'} affiché${rows.length === 1 ? '' : 's'} · ${testCount} test${testCount === 1 ? '' : 's'} assigné${testCount === 1 ? '' : 's'}`;
  if (!rows.length) {
    root.innerHTML = '<div class="card" style="padding:1rem;color:var(--muted)">Aucun client ne correspond à cette recherche.</div>';
    return;
  }
  root.innerHTML = rows.map(({ client, assignments, error }) => `
    <article class="card" style="padding:1rem;min-width:0">
      <header style="display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem">
        <div style="min-width:0">
          <h4 style="margin:0;font-size:1.1rem;font-weight:900;font-style:italic;text-transform:uppercase;overflow-wrap:anywhere">${h(client.name || client.code || 'Client')}</h4>
          <p style="margin:.25rem 0;color:var(--muted);font-size:.68rem">${client.code ? `Code · ${h(client.code)}` : 'Client'}${client.group ? ` · ${h(client.group)}` : ''}</p>
        </div>
        <span class="badge">${error ? 'Indisponible' : `${assignments.length} test${assignments.length === 1 ? '' : 's'}`}</span>
      </header>
      ${error
        ? '<p style="margin:.75rem 0;color:var(--danger);font-size:.72rem">Lecture impossible. Vérifie les droits d’accès aux données de ce client.</p>'
        : assignments.length
          ? `<ul style="display:grid;gap:.35rem;margin:.75rem 0;padding-left:1.1rem;color:var(--muted);font-size:.72rem">
              ${assignments.map(test => `<li><strong style="color:var(--text)">${h(test.name)}</strong>${test.dueDate ? ` · échéance ${h(clientAssessmentSafeDate(test.dueDate))}` : ''}</li>`).join('')}
            </ul>`
          : '<p style="margin:.75rem 0;color:var(--muted);font-size:.72rem">Aucun test assigné.</p>'}
      <button class="btn btn-primary btn-sm" type="button" data-client-id="${h(String(client.id))}" onclick="openCoachClientTests(this.dataset.clientId)">Assigner / voir les résultats</button>
    </article>`).join('');
}

async function openCoachClientTests(clientId) {
  const client = (allClients || []).find(item => String(item.id) === String(clientId));
  if (!client || (typeof canManageClient === 'function' && !canManageClient(client))) {
    toast('Ce client n’est pas accessible depuis ce compte.', 'w');
    return;
  }
  const open = async () => {
    await openClientFiche(client.id);
    if (String(currentClient?.id) === String(client.id)) switchSubTab('tests');
  };
  if (typeof _editorDirty !== 'undefined' && _editorDirty) {
    _confirmLeaveEditor(open);
    return;
  }
  await open();
}

async function renderCoachPhysicalTests() {
  const root = document.getElementById('sub-tests');
  const clientId = currentClient?.id;
  if (!root || !currentUser?.isCoach || !clientId) return;
  root.innerHTML = '<div class="card" style="padding:1rem">Chargement des tests…</div>';
  try {
    const assignments = await clientAssessmentReadTests(clientId);
    if (currentClient?.id !== clientId) return;
    const active = assignments.filter(test => !test.archived);
    const [results, wellnessEntries] = await Promise.all([
      Promise.all(active.map(async test => [test.id, await clientAssessmentReadResult(clientId, test.id)])),
      clientAssessmentReadWellness(clientId)
    ]);
    if (currentClient?.id !== clientId) return;
    const resultMap = Object.fromEntries(results);
    root.innerHTML = `<div class="card client-assessment-panel">
      <header><div><span class="mobile-eyebrow">SUIVI DE PERFORMANCE</span><h3>Tests physiques</h3>
        <p>Assigne un protocole clair. Le client le réalise en autonomie et ses résultats reviennent ici.</p></div></header>
      <form id="coach-physical-test-form" onsubmit="event.preventDefault();clientAssessmentCreateAssignment()">
        <label>Modèle de test
          <select id="coach-physical-test-template" class="inp" onchange="clientAssessmentApplyTemplate(this.value)">
            <option value="">Choisir un test</option>
            ${CLIENT_TEST_TEMPLATES.map(test => `<option value="${test.id}">${h(test.name)}</option>`).join('')}
            <option value="custom">Test personnalisé</option>
          </select>
        </label>
        <div class="client-assessment-fields">
          <label>Nom du test<input id="coach-physical-test-name" class="inp" maxlength="100" placeholder="Ex. Test de mobilité cheville"></label>
          <label>Résultat mesuré<input id="coach-physical-test-label" class="inp" maxlength="40" placeholder="Ex. Distance"></label>
          <label>Unité<input id="coach-physical-test-unit" class="inp" maxlength="12" placeholder="cm, s, m…"></label>
          <label>Échéance (facultative)<input id="coach-physical-test-due" class="inp" type="date"></label>
        </div>
        <label>Protocole et consignes<textarea id="coach-physical-test-instructions" class="inp" rows="4" maxlength="2000" placeholder="Échauffement, matériel, nombre d’essais, récupération et méthode de mesure."></textarea></label>
        <button class="btn btn-primary btn-sm" type="submit">Assigner ce test à ${h(currentClient.name || 'ce client')}</button>
      </form>
      <h4>Tests assignés</h4>
      ${active.length ? active.map(test => {
        const result = resultMap[test.id];
        const latest = result?.latest || result;
        return `<article class="client-assessment-assignment">
          <div><strong>${h(test.name)}</strong><small>${h(test.resultLabel)} · ${h(test.unit)}${test.dueDate ? ` · à faire avant le ${h(clientAssessmentSafeDate(test.dueDate))}` : ''}</small>
          <p>${h(test.instructions)}</p></div>
          <div class="client-assessment-result ${latest ? 'is-complete' : ''}">${latest
            ? `<strong>${h(String(latest.value))} ${h(test.unit)}</strong><small>Réalisé le ${h(clientAssessmentSafeDate(latest.completedAt?.slice?.(0,10) || latest.completedAt))}</small>${latest.note ? `<p>${h(latest.note)}</p>` : ''}${result.entries?.length > 1 ? `<details><summary>Historique (${result.entries.length} essais)</summary>${result.entries.slice().reverse().map(entry => `<small>${h(clientAssessmentSafeDate(entry.completedAt?.slice?.(0,10) || entry.completedAt))} · ${h(String(entry.value))} ${h(test.unit)}</small>`).join('')}</details>` : ''}`
            : '<strong>En attente</strong><small>Le client n’a pas encore transmis son résultat.</small>'}</div>
          <button class="btn btn-ghost btn-sm" type="button" onclick="clientAssessmentToggleCoachForm('${h(test.id)}')">${_clientAssessmentCoachOpenId === test.id ? 'Fermer la saisie' : 'Saisir un résultat'}</button>
          <button class="btn btn-ghost btn-sm" type="button" onclick="clientAssessmentArchiveAssignment('${h(test.id)}')">Retirer</button>
          ${_clientAssessmentCoachOpenId === test.id ? `<form class="client-assessment-result-form" onsubmit="event.preventDefault();clientAssessmentSubmitCoachResult('${h(test.id)}')">
            <label>${h(test.resultLabel)} (${h(test.unit)})<input id="coach-test-value-${h(test.id)}" class="inp" type="number" min="0" max="1000000" step="any" value="${latest ? Number(latest.value) : ''}" required></label>
            <label>Contexte / note (facultatif)<textarea id="coach-test-note-${h(test.id)}" class="inp" maxlength="500" rows="2"></textarea></label>
            <button class="btn btn-primary btn-sm" type="submit">Enregistrer le résultat</button>
          </form>` : ''}
        </article>`;
      }).join('') : '<p class="client-assessment-empty">Aucun test assigné à ce client.</p>'}
      <p class="client-assessment-privacy">Les résultats sont des repères de performance, pas une évaluation médicale. Accès et conservation restent soumis aux règles Firestore du projet.</p>
    </div>${clientAssessmentWellnessMarkup(wellnessEntries, 'Wellness pré-séance')}`;
  } catch (error) {
    console.error('Chargement des tests physiques impossible', error);
    root.innerHTML = '<div class="card client-assessment-empty">Impossible de charger les tests. Vérifie les règles Firestore pour les données client.</div>';
  }
}

function clientAssessmentApplyTemplate(templateId) {
  const template = CLIENT_TEST_TEMPLATES.find(test => test.id === templateId);
  const name = document.getElementById('coach-physical-test-name');
  const label = document.getElementById('coach-physical-test-label');
  const unit = document.getElementById('coach-physical-test-unit');
  const instructions = document.getElementById('coach-physical-test-instructions');
  if (!template) {
    [name, label, unit, instructions].forEach(input => { if (input) input.value = ''; });
    return;
  }
  if (name) name.value = template.name;
  if (label) label.value = template.resultLabel;
  if (unit) unit.value = template.unit;
  if (instructions) instructions.value = template.instructions;
}

async function clientAssessmentCreateAssignment() {
  const clientId = currentClient?.id;
  if (!currentUser?.isCoach || !clientId) return;
  const name = document.getElementById('coach-physical-test-name')?.value.trim() || '';
  const resultLabel = document.getElementById('coach-physical-test-label')?.value.trim() || '';
  const unit = document.getElementById('coach-physical-test-unit')?.value.trim() || '';
  const instructions = document.getElementById('coach-physical-test-instructions')?.value.trim() || '';
  const dueDate = document.getElementById('coach-physical-test-due')?.value || '';
  if (name.length < 2 || !resultLabel || !unit || instructions.length < 20) {
    toast('Renseigne le nom, la mesure, l’unité et des consignes suffisamment précises.', 'w');
    return;
  }
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    toast('Vérifie la date d’échéance.', 'w');
    return;
  }
  try {
    const assignments = await clientAssessmentReadTests(clientId);
    const now = new Date().toISOString();
    const assignment = {
      id: `test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      templateId: document.getElementById('coach-physical-test-template')?.value || 'custom',
      name, resultLabel, unit, instructions, dueDate,
      assignedAt: now, updatedAt: now, archived: false
    };
    assignments.push(assignment);
    await window.fdb.setDoc(clientAssessmentDoc(clientId, 'physicalTests'), {
      assignments, updatedAt: now, updatedBy: currentUser.uid || currentUser.id || null
    });
    toast('Test assigné au client.', 's');
    await renderCoachPhysicalTests();
  } catch (error) {
    console.error('Assignation du test impossible', error);
    toast('Impossible d’assigner ce test. Vérifie les règles Firestore.', 'e');
  }
}

function clientAssessmentToggleCoachForm(assignmentId) {
  _clientAssessmentCoachOpenId = _clientAssessmentCoachOpenId === assignmentId ? null : assignmentId;
  renderCoachPhysicalTests();
}

async function clientAssessmentSubmitCoachResult(assignmentId) {
  if (!currentUser?.isCoach || !currentClient?.id) return;
  try {
    const assignment = await clientAssessmentReadTests(currentClient.id).then(items => items.find(test => test.id === assignmentId));
    const value = Number(document.getElementById(`coach-test-value-${assignmentId}`)?.value);
    const note = document.getElementById(`coach-test-note-${assignmentId}`)?.value.trim() || '';
    if (!assignment || !Number.isFinite(value) || value < 0 || value > 1000000) {
      toast('Vérifie la valeur du résultat.', 'w');
      return;
    }
    const completedAt = new Date().toISOString();
    const ref = clientAssessmentDoc(currentClient.id, `physicalTestResult_${assignmentId}`);
    const entry = { value, unit: assignment.unit, note, completedAt, recordedBy: 'coach' };
    if (typeof window.fdb.runTransaction === 'function') {
      await window.fdb.runTransaction(window.db, async transaction => {
        const snapshot = await transaction.get(ref);
        const entries = snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
        transaction.set(ref, {
          assignmentId, entries: [...entries, entry].slice(-100), sharedWithCoach: true,
          updatedAt: completedAt, updatedBy: clientAssessmentActorId()
        });
      });
    } else {
      const snapshot = await window.fdb.getDoc(ref);
      const entries = snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
      await window.fdb.setDoc(ref, {
        assignmentId, entries: [...entries, entry].slice(-100), sharedWithCoach: true,
        updatedAt: completedAt, updatedBy: clientAssessmentActorId()
      });
    }
    _clientAssessmentCoachOpenId = null;
    toast('Résultat coach enregistré.', 's');
    await renderCoachPhysicalTests();
  } catch (error) {
    console.error('Enregistrement coach du résultat impossible', error);
    toast('Impossible d’enregistrer le résultat. Vérifie les règles Firestore.', 'e');
  }
}

async function clientAssessmentArchiveAssignment(assignmentId) {
  if (!currentUser?.isCoach || !currentClient?.id) return;
  try {
    const assignments = await clientAssessmentReadTests(currentClient.id);
    const test = assignments.find(item => item.id === assignmentId);
    if (!test) return;
    test.archived = true;
    test.updatedAt = new Date().toISOString();
    await window.fdb.setDoc(clientAssessmentDoc(currentClient.id, 'physicalTests'), {
      assignments, updatedAt: test.updatedAt, updatedBy: currentUser.uid || currentUser.id || null
    });
    await renderCoachPhysicalTests();
  } catch (error) {
    console.error('Retrait du test impossible', error);
    toast('Impossible de retirer ce test.', 'e');
  }
}

async function renderClientPhysicalTests() {
  const root = document.getElementById('client-physical-tests');
  const clientId = clientAssessmentClientId();
  if (!root || !clientId || (currentUser?.isCoach && !window._clientAppPreviewMode)) return;
  root.innerHTML = '<div class="card client-assessment-empty">Chargement des tests…</div>';
  try {
    const assignments = (await clientAssessmentReadTests(clientId)).filter(test => !test.archived);
    const [results, wellnessEntries] = await Promise.all([
      Promise.all(assignments.map(async test => [test.id, await clientAssessmentReadResult(clientId, test.id)])),
      clientAssessmentReadWellness(clientId)
    ]);
    if (clientAssessmentClientId() !== clientId) return;
    const resultMap = Object.fromEntries(results);
    _clientPhysicalTests = assignments;
    _clientAssessmentResults = resultMap;
    const preview = Boolean(currentUser?.isCoach && window._clientAppPreviewMode);
    root.innerHTML = `<section class="card client-assessment-panel">
      <header><span class="mobile-eyebrow">OBJECTIFS DE PERFORMANCE</span><h3>Tests à réaliser</h3>
        <p>Lis le protocole avant de commencer. Les résultats partagés sont visibles par ton coach.</p></header>
      ${assignments.length ? assignments.map(test => {
        const result = resultMap[test.id];
        const latest = result?.latest || result;
        const isOpen = _clientAssessmentOpenId === test.id && !preview;
        return `<article class="client-assessment-assignment">
          <div><strong>${h(test.name)}</strong><small>${h(test.resultLabel)} · ${h(test.unit)}${test.dueDate ? ` · échéance ${h(clientAssessmentSafeDate(test.dueDate))}` : ''}</small>
          <p>${h(test.instructions)}</p><p class="client-assessment-safety">Arrête si tu ressens une douleur ou un malaise. Ce test ne remplace pas un avis médical.</p></div>
          <div class="client-assessment-result ${latest ? 'is-complete' : ''}">${latest
            ? `<strong>Dernier résultat · ${h(String(latest.value))} ${h(test.unit)}</strong><small>${h(clientAssessmentSafeDate(latest.completedAt?.slice?.(0,10) || latest.completedAt))}</small>${result.entries?.length > 1 ? `<details><summary>${result.entries.length} essais</summary>${result.entries.slice().reverse().map(entry => `<small>${h(clientAssessmentSafeDate(entry.completedAt?.slice?.(0,10) || entry.completedAt))} · ${h(String(entry.value))} ${h(test.unit)}</small>`).join('')}</details>` : ''}`
            : '<strong>À faire</strong>'}</div>
          ${preview ? '<span class="client-assessment-preview-note">Aperçu en lecture seule</span>' : currentUser?.isCodeLogin ? '<span class="client-assessment-preview-note">Connexion e-mail requise pour transmettre un résultat.</span>' : `<button class="btn btn-primary btn-sm" type="button" onclick="clientAssessmentToggleForm('${h(test.id)}')">${isOpen ? 'Fermer la saisie' : result ? 'Ajouter un résultat' : 'Réaliser le test'}</button>`}
          ${isOpen ? `<form class="client-assessment-result-form" onsubmit="event.preventDefault();clientAssessmentSubmitResult('${h(test.id)}')">
            <label>${h(test.resultLabel)} (${h(test.unit)})<input id="client-test-value-${h(test.id)}" class="inp" type="number" min="0" max="1000000" step="any" inputmode="decimal" value="${latest ? Number(latest.value) : ''}" required></label>
            <label>Conditions / note (facultatif)<textarea id="client-test-note-${h(test.id)}" class="inp" maxlength="500" rows="2" placeholder="Surface, matériel, ressenti…">${h(latest?.note || '')}</textarea></label>
            <label class="client-assessment-consent"><input id="client-test-consent-${h(test.id)}" type="checkbox"> Je confirme partager ce résultat avec mon coach.</label>
            <button class="btn btn-primary btn-sm" type="submit">Enregistrer le résultat</button>
          </form>` : ''}
        </article>`;
      }).join('') : '<p class="client-assessment-empty">Aucun test ne t’a encore été assigné.</p>'}
    </section>${clientAssessmentWellnessMarkup(wellnessEntries, 'Mes points wellness')}`;
  } catch (error) {
    console.error('Chargement des tests côté client impossible', error);
    root.innerHTML = currentUser?.isCodeLogin
      ? '<div class="card client-assessment-empty">Les tests nécessitent le compte e-mail associé au profil; la connexion par code ne permet pas de lire ces données.</div>'
      : '<div class="card client-assessment-empty">Impossible de charger les tests. Vérifie la connexion.</div>';
  }
}

function clientAssessmentToggleForm(assignmentId) {
  _clientAssessmentOpenId = _clientAssessmentOpenId === assignmentId ? null : assignmentId;
  renderClientPhysicalTests();
}

async function clientAssessmentSubmitResult(assignmentId) {
  if (currentUser?.isCoach || !currentUser) return;
  const clientId = clientAssessmentClientId();
  const assignment = _clientPhysicalTests.find(test => test.id === assignmentId);
  const value = Number(document.getElementById(`client-test-value-${assignmentId}`)?.value);
  const note = document.getElementById(`client-test-note-${assignmentId}`)?.value.trim() || '';
  const confirmed = document.getElementById(`client-test-consent-${assignmentId}`)?.checked === true;
  if (!clientId || !assignment || !Number.isFinite(value) || value < 0 || value > 1000000 || !confirmed) {
    toast('Vérifie la valeur et confirme le partage avec ton coach.', 'w');
    return;
  }
  const completedAt = new Date().toISOString();
  try {
    const ref = clientAssessmentDoc(clientId, `physicalTestResult_${assignmentId}`);
    const entry = { value, unit: assignment.unit, note, completedAt };
    if (typeof window.fdb.runTransaction === 'function') {
      await window.fdb.runTransaction(window.db, async transaction => {
        const snapshot = await transaction.get(ref);
        const entries = snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
        transaction.set(ref, {
          assignmentId, entries: [...entries, entry].slice(-100), sharedWithCoach: true,
          updatedAt: completedAt, updatedBy: clientAssessmentActorId()
        });
      });
    } else {
      const snapshot = await window.fdb.getDoc(ref);
      const entries = snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
      await window.fdb.setDoc(ref, {
        assignmentId, entries: [...entries, entry].slice(-100), sharedWithCoach: true,
        updatedAt: completedAt, updatedBy: clientAssessmentActorId()
      });
    }
    _clientAssessmentOpenId = null;
    toast('Résultat transmis à ton coach.', 's');
    await renderClientPhysicalTests();
  } catch (error) {
    console.error('Enregistrement du résultat impossible', error);
    toast('Impossible d’enregistrer le résultat. Vérifie les règles Firestore.', 'e');
  }
}

function clientWellnessPreferenceKey() {
  const id = currentUser?.isCoach && window._clientAppPreviewMode
    ? currentClient?.id
    : currentUser?.id || currentUser?.uid;
  return `delta-wellness-before-session:${id || 'client'}`;
}

function getClientWellnessPromptPreference() {
  try { return localStorage.getItem(clientWellnessPreferenceKey()) === 'on'; } catch (_) { return false; }
}

function setClientWellnessPromptPreference(enabled) {
  const value = Boolean(enabled);
  try { localStorage.setItem(clientWellnessPreferenceKey(), value ? 'on' : 'off'); } catch (_) {}
}

function clientOpenPreWorkoutWellness(sessionArgs, continueStart) {
  const scales = [
    { key: 'sleep', label: 'Sommeil', hint: '1 très mauvais · 5 très bon', values: ['Très mauvais','Mauvais','Moyen','Bon','Très bon'] },
    { key: 'energy', label: 'Énergie', hint: '1 très basse · 5 très élevée', values: ['Très basse','Basse','Moyenne','Bonne','Très élevée'] },
    { key: 'soreness', label: 'Courbatures', hint: '1 aucune · 5 très fortes', values: ['Aucune','Légères','Modérées','Fortes','Très fortes'] },
    { key: 'stress', label: 'Stress', hint: '1 très bas · 5 très élevé', values: ['Très bas','Bas','Moyen','Élevé','Très élevé'] }
  ];
  let modal = document.getElementById('modal-client-pre-workout-wellness');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal-client-pre-workout-wellness';
    modal.className = 'modal-bg hidden';
    modal.innerHTML = `<section class="card client-wellness-modal" role="dialog" aria-modal="true" aria-labelledby="client-wellness-title">
      <span class="mobile-eyebrow">AVANT TA SÉANCE</span><h2 id="client-wellness-title">Comment tu te sens ?</h2>
      <p>Petit point bien-être facultatif. Ce n’est pas un diagnostic médical. Tu choisis si tu partages ces repères avec ton coach.</p>
      ${scales.map(({key,label,hint,values}) => `<label class="client-wellness-scale"><span><strong>${label}</strong><small>${hint}</small></span><select id="client-wellness-${key}" class="inp">${values.map((value,index) => `<option value="${index + 1}" ${index === 2 ? 'selected' : ''}>${index + 1} · ${value}</option>`).join('')}</select></label>`).join('')}
      <label class="client-assessment-consent"><input id="client-wellness-consent" type="checkbox"> J’accepte de partager ce point avec mon coach.</label>
      ${currentUser?.isCodeLogin ? '<p class="client-assessment-privacy">La connexion par code ne permet pas de transmettre le wellness. Connecte-toi avec le compte e-mail associé pour partager ces données.</p>' : ''}
      <div class="client-wellness-actions">
        <button type="button" class="btn btn-ghost" onclick="clientAssessmentFinishWellness(false)">Continuer sans enregistrer</button>
        <button id="client-wellness-save" type="button" class="btn btn-primary" disabled onclick="clientAssessmentFinishWellness(true)">Enregistrer et commencer</button>
      </div>
      <p class="client-assessment-privacy">Facultatif · données bien-être accessibles au coach selon les règles du compte. Tu peux commencer sans réponse.</p>
    </section>`;
    modal.addEventListener('change', event => {
      if (event.target?.id === 'client-wellness-consent') {
        const save = document.getElementById('client-wellness-save');
        if (save) save.disabled = !event.target.checked || Boolean(currentUser?.isCodeLogin);
      }
    });
    document.body.appendChild(modal);
  }
  _clientPendingWellnessStart = { sessionArgs, continueStart };
  modal.classList.remove('hidden');
}

async function clientAssessmentFinishWellness(save) {
  const pending = _clientPendingWellnessStart;
  if (!pending) return;
  const previewOnly = Boolean(currentUser?.isCoach && window._clientAppPreviewMode);
  if (save && previewOnly) {
    toast('Aperçu coach : ce point ne sera pas enregistré.', 'i');
    save = false;
  }
  if (save && currentUser?.isCodeLogin) {
    toast('Connecte-toi avec le compte e-mail associé pour transmettre ce point.', 'w');
    return;
  }
  if (save && document.getElementById('client-wellness-consent')?.checked !== true) {
    toast('Confirme le partage ou choisis de continuer sans enregistrer.', 'w');
    return;
  }
  const clientId = clientAssessmentClientId();
  if (save && clientId) {
    const entry = {
      id: `well_${Date.now()}`,
      date: nutritionLocalDate(),
      createdAt: new Date().toISOString(),
      session: { cycle: pending.sessionArgs?.[0], type: pending.sessionArgs?.[1] },
      scores: Object.fromEntries(['sleep','energy','soreness','stress'].map(key => [
        key, Number(document.getElementById(`client-wellness-${key}`)?.value) || 3
      ])),
      sharedWithCoach: true,
      consentVersion: 'wellness-v1'
    };
    try {
      const ref = clientAssessmentDoc(clientId, 'wellnessCheckins');
      if (typeof window.fdb.runTransaction === 'function') {
        await window.fdb.runTransaction(window.db, async transaction => {
          const snapshot = await transaction.get(ref);
          const entries = snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
          transaction.set(ref, { entries: [...entries, entry].slice(-200), updatedAt: entry.createdAt });
        });
      } else {
        const snapshot = await window.fdb.getDoc(ref);
        const entries = snapshot.exists() && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
        await window.fdb.setDoc(ref, { entries: [...entries, entry].slice(-200), updatedAt: entry.createdAt });
      }
    } catch (error) {
      console.error('Enregistrement du point bien-être impossible', error);
      toast('Le point bien-être n’a pas été enregistré. La séance va quand même commencer.', 'w');
    }
  }
  document.getElementById('modal-client-pre-workout-wellness')?.classList.add('hidden');
  _clientPendingWellnessStart = null;
  pending.continueStart?.();
}
