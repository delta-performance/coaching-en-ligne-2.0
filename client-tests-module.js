const DELTA_TEST_OBJECTIVES = { P: 'Performance', F: 'Remise en forme', M: 'Prise de masse', W: 'Perte de poids' };
const DELTA_TEST_TEMPLATE_KEY = 'delta-test-questionnaire-templates-v1';
let _deltaClientTestUnsubscribers = [];
let _deltaClientTestAssignments = [];
let _deltaClientLegacyTests = [];
let _deltaClientQuestionnaires = [];
let _deltaClientTestResults = {};
let _deltaClientQuestionnaireResponses = {};
let _deltaClientTestOpen = null;
let _deltaClientTestRenderToken = 0;
let _deltaClientSharedSeenIds = new Set();
let _deltaQuestionnaireDraft = [];
let _deltaQuestionnaireSelectedTemplateId = '';

function deltaTestEscape(value) {
  return typeof h === 'function' ? h(String(value ?? '')) : String(value ?? '');
}

function deltaTestId(prefix = 'test') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function deltaTestQuestionnaireMetadata(questionnaire) {
  return (questionnaire?.questions || []).find(question => question.type === 'test-result') || null;
}

function deltaTestQuestionnaireAssignment(questionnaire) {
  const metadata = deltaTestQuestionnaireMetadata(questionnaire);
  if (!metadata) return null;
  return {
    id: questionnaire.id,
    name: questionnaire.title,
    resultLabel: metadata.label || 'Résultat',
    unit: metadata.unit || '',
    instructions: questionnaire.description || '',
    dueDate: questionnaire.dueDate || '',
    message: metadata.message || '',
    frequency: metadata.frequency || '',
    category: metadata.category || 'Test',
    objectives: metadata.objectives || [],
    inputMode: metadata.inputMode || 'number',
    equipment: metadata.equipment || '',
    progress: metadata.progress || 'goal-dependent',
    plausible: metadata.plausible || null,
    maximalEffort: metadata.maximalEffort === true,
    questionnaireAssignment: true
  };
}

function deltaClientRebuildAssignedTests() {
  _deltaClientTestAssignments = [
    ..._deltaClientLegacyTests,
    ..._deltaClientQuestionnaires.map(deltaTestQuestionnaireAssignment).filter(Boolean)
  ];
}

function deltaClientFindTestAssignment(id) {
  return _deltaClientTestAssignments.find(item => String(item.id) === String(id)) ||
    deltaTestQuestionnaireAssignment(_deltaClientQuestionnaires.find(item => String(item.id) === String(id)));
}

function deltaTestQuestionnaireTemplates() {
  try {
    const templates = JSON.parse(localStorage.getItem(`${DELTA_TEST_TEMPLATE_KEY}:${clientAssessmentActorId() || 'coach'}`) || '[]');
    return Array.isArray(templates) ? templates : [];
  } catch (_) {
    return [];
  }
}

function deltaTestNewQuestion() {
  return { id: deltaTestId('field'), label: '', type: 'open', required: true, options: [], min: 1, max: 5, minLabel: '', maxLabel: '' };
}

function deltaTestQuestionnaireUpdate(index, field, value) {
  const question = _deltaQuestionnaireDraft[index];
  if (!question) return;
  if (field === 'options') question.options = String(value).split('\n').map(option => option.trim()).filter(Boolean).slice(0, 10);
  else if (field === 'required') question.required = value === true || value === 'true';
  else if (field === 'min' || field === 'max') question[field] = Math.max(0, Math.min(10, Number(value) || 0));
  else question[field] = String(value ?? '').slice(0, field === 'label' ? 250 : 120);
  if (field === 'type') deltaTestQuestionnaireRenderQuestions();
}

function deltaTestQuestionnaireAddQuestion() {
  if (_deltaQuestionnaireDraft.length >= 50) return;
  _deltaQuestionnaireDraft.push(deltaTestNewQuestion());
  deltaTestQuestionnaireRenderQuestions();
  document.querySelector('.delta-question-editor:last-child input[data-question-label]')?.focus();
}

function deltaTestQuestionnaireRemoveQuestion(index) {
  _deltaQuestionnaireDraft.splice(index, 1);
  if (!_deltaQuestionnaireDraft.length) _deltaQuestionnaireDraft.push(deltaTestNewQuestion());
  deltaTestQuestionnaireRenderQuestions();
}

function deltaTestQuestionnaireRenderQuestions() {
  const root = document.getElementById('coach-test-questionnaire-questions');
  if (!root) return;
  root.innerHTML = _deltaQuestionnaireDraft.map((question, index) => `
    <fieldset class="delta-question-editor">
      <legend>Question ${index + 1}</legend>
      <label>Intitulé
        <input class="inp" data-question-label maxlength="250" value="${deltaTestEscape(question.label)}"
          oninput="deltaTestQuestionnaireUpdate(${index},'label',this.value)" placeholder="Écris ta question">
      </label>
      <div class="client-assessment-fields">
        <label>Type de réponse
          <select class="inp" onchange="deltaTestQuestionnaireUpdate(${index},'type',this.value)">
            <option value="open"${question.type === 'open' ? ' selected' : ''}>Réponse ouverte</option>
            <option value="multiple"${question.type === 'multiple' ? ' selected' : ''}>Choix multiples (cases à cocher)</option>
            <option value="scale"${question.type === 'scale' ? ' selected' : ''}>Échelle</option>
            <option value="yes-no"${question.type === 'yes-no' ? ' selected' : ''}>Oui / Non</option>
          </select>
        </label>
        <label class="delta-question-required"><input type="checkbox" ${question.required ? 'checked' : ''}
          onchange="deltaTestQuestionnaireUpdate(${index},'required',this.checked)"> Réponse obligatoire</label>
      </div>
      ${question.type === 'multiple' ? `<label>Choix proposés (un par ligne, 2 à 10)
        <textarea class="inp" rows="3" maxlength="1200" oninput="deltaTestQuestionnaireUpdate(${index},'options',this.value)"
          placeholder="Option 1&#10;Option 2">${deltaTestEscape(question.options.join('\n'))}</textarea>
      </label>` : ''}
      ${question.type === 'scale' ? `<div class="client-assessment-fields">
        <label>Minimum<input class="inp" type="number" min="0" max="10" value="${question.min}"
          oninput="deltaTestQuestionnaireUpdate(${index},'min',this.value)"></label>
        <label>Maximum<input class="inp" type="number" min="1" max="10" value="${question.max}"
          oninput="deltaTestQuestionnaireUpdate(${index},'max',this.value)"></label>
        <label>Libellé du minimum<input class="inp" maxlength="120" value="${deltaTestEscape(question.minLabel)}"
          oninput="deltaTestQuestionnaireUpdate(${index},'minLabel',this.value)" placeholder="Pas du tout"></label>
        <label>Libellé du maximum<input class="inp" maxlength="120" value="${deltaTestEscape(question.maxLabel)}"
          oninput="deltaTestQuestionnaireUpdate(${index},'maxLabel',this.value)" placeholder="Tout à fait"></label>
      </div>` : ''}
      <button type="button" class="btn btn-ghost btn-sm" onclick="deltaTestQuestionnaireRemoveQuestion(${index})">Retirer cette question</button>
    </fieldset>`).join('');
}

function deltaTestQuestionnairePrepared() {
  const questions = _deltaQuestionnaireDraft.filter(question => question.label.trim()).slice(0, 50)
    .map((question, index) => ({
      ...question,
      id: `q${index + 1}`,
      label: question.label.trim().slice(0, 250),
      options: question.type === 'multiple'
        ? [...new Set(question.options.map(option => option.trim().slice(0, 120)).filter(Boolean))].slice(0, 10)
        : []
    }));
  if (!questions.length) {
    toast('Ajoute au moins une question avec un intitulé.', 'w');
    return null;
  }
  if (questions.some(question => question.type === 'multiple' && question.options.length < 2)) {
    toast('Chaque question à choix multiples doit proposer au moins deux options.', 'w');
    return null;
  }
  if (questions.some(question => question.type === 'scale' && question.min >= question.max)) {
    toast('Pour chaque échelle, le maximum doit être supérieur au minimum.', 'w');
    return null;
  }
  return questions;
}

function deltaTestFormatAnswer(question, value) {
  if (Array.isArray(value)) return value.join(', ');
  if (value === null || value === undefined || value === '') return '—';
  return question.type === 'scale' ? `${value} / ${question.max}` : String(value);
}

function deltaClientQuestionMarkup(question) {
  const questionId = deltaTestEscape(question.id);
  const required = question.required !== false;
  if (question.type === 'multiple') {
    return `<div class="delta-question-options" role="group" aria-label="${deltaTestEscape(question.label)}">
      ${(question.options || []).map(option => `<label><input type="checkbox" data-question-id="${questionId}" value="${deltaTestEscape(option)}"><span>${deltaTestEscape(option)}</span></label>`).join('')}
    </div>`;
  }
  if (question.type === 'scale') {
    const min = Number.isFinite(Number(question.min)) ? Number(question.min) : 1;
    const max = Number.isFinite(Number(question.max)) ? Number(question.max) : 5;
    const values = Array.from({ length: Math.max(0, max - min + 1) }, (_, index) => min + index);
    return `<div class="delta-question-scale" role="radiogroup" aria-label="${deltaTestEscape(question.label)}">
      <div>${values.map(value => `<label><input type="radio" name="answer-${questionId}" data-question-id="${questionId}" value="${value}" ${required ? 'required' : ''}><span>${value}</span></label>`).join('')}</div>
      <small><span>${deltaTestEscape(question.minLabel || String(min))}</span><span>${deltaTestEscape(question.maxLabel || String(max))}</span></small>
    </div>`;
  }
  if (question.type === 'yes-no') {
    return `<select class="inp" aria-label="${deltaTestEscape(question.label)}" data-question-id="${questionId}" ${required ? 'required' : ''}><option value="">Choisir</option><option value="non">Non</option><option value="oui">Oui</option></select>`;
  }
  return `<textarea class="inp" aria-label="${deltaTestEscape(question.label)}" rows="3" maxlength="1000" data-question-id="${questionId}" ${required ? 'required' : ''} placeholder="Ta réponse"></textarea>`;
}

function deltaTestSaveQuestionnaireTemplate() {
  const title = document.getElementById('coach-test-questionnaire-title')?.value.trim() || '';
  const description = document.getElementById('coach-test-questionnaire-description')?.value.trim() || '';
  const questions = deltaTestQuestionnairePrepared();
  if (title.length < 2 || !questions) {
    if (title.length < 2) toast('Ajoute un titre au questionnaire.', 'w');
    return;
  }
  const templates = deltaTestQuestionnaireTemplates();
  const saved = {
    id: _deltaQuestionnaireSelectedTemplateId || deltaTestId('questionnaire'),
    title: title.slice(0, 120),
    description: description.slice(0, 500),
    sensitive: document.getElementById('coach-test-questionnaire-sensitive')?.checked === true,
    questions
  };
  const existingIndex = templates.findIndex(template => template.id === saved.id);
  if (existingIndex >= 0) templates[existingIndex] = saved;
  else templates.unshift(saved);
  try {
    localStorage.setItem(`${DELTA_TEST_TEMPLATE_KEY}:${clientAssessmentActorId() || 'coach'}`, JSON.stringify(templates.slice(0, 30)));
    _deltaQuestionnaireSelectedTemplateId = saved.id;
    deltaTestRenderQuestionnaireTemplateOptions(saved.id);
    toast('Questionnaire enregistré sur cet appareil.', 's');
  } catch (error) {
    console.warn('Enregistrement local du modèle impossible', error);
    toast('Impossible d’enregistrer le modèle sur cet appareil.', 'e');
  }
}

function deltaTestRenderQuestionnaireTemplateOptions(selectedId = '') {
  const select = document.getElementById('coach-test-questionnaire-template');
  if (!select) return;
  const templates = deltaTestQuestionnaireTemplates();
  select.innerHTML = `<option value="">Nouveau questionnaire</option>${templates.map(item =>
    `<option value="${deltaTestEscape(item.id)}"${item.id === selectedId ? ' selected' : ''}>${deltaTestEscape(item.title)}</option>`
  ).join('')}`;
}

function deltaTestLoadQuestionnaireTemplate(templateId) {
  const template = deltaTestQuestionnaireTemplates().find(item => item.id === templateId);
  const title = document.getElementById('coach-test-questionnaire-title');
  const description = document.getElementById('coach-test-questionnaire-description');
  if (!template) {
    _deltaQuestionnaireSelectedTemplateId = '';
    if (title) title.value = '';
    if (description) description.value = '';
    const sensitive = document.getElementById('coach-test-questionnaire-sensitive');
    if (sensitive) sensitive.checked = true;
    _deltaQuestionnaireDraft = [deltaTestNewQuestion()];
    deltaTestQuestionnaireRenderQuestions();
    return;
  }
  _deltaQuestionnaireSelectedTemplateId = template.id;
  if (title) title.value = template.title || '';
  if (description) description.value = template.description || '';
  const sensitive = document.getElementById('coach-test-questionnaire-sensitive');
  if (sensitive && typeof template.sensitive === 'boolean') sensitive.checked = template.sensitive;
  _deltaQuestionnaireDraft = (template.questions || []).map((question, index) => ({
    id: `q${index + 1}`,
    label: question.label || '',
    type: ['multiple', 'scale', 'yes-no'].includes(question.type) ? question.type : 'open',
    required: question.required !== false,
    options: Array.isArray(question.options) ? question.options : [],
    min: Number.isFinite(Number(question.min)) ? Number(question.min) : 1,
    max: Number.isFinite(Number(question.max)) ? Number(question.max) : 5,
    minLabel: question.minLabel || '',
    maxLabel: question.maxLabel || ''
  }));
  if (!_deltaQuestionnaireDraft.length) _deltaQuestionnaireDraft = [deltaTestNewQuestion()];
  deltaTestQuestionnaireRenderQuestions();
}

function deltaTestSelectedClientIds() {
  return currentClient?.id ? [String(currentClient.id)] : [];
}

function deltaTestRenderCoachCatalog() {
  const select = document.getElementById('coach-test-catalog-select');
  if (!select) return;
  const category = document.getElementById('coach-test-category-filter')?.value || '';
  const objective = document.getElementById('coach-test-objective-filter')?.value || '';
  const catalog = window.DELTA_TEST_CATALOG || [];
  const filtered = catalog.filter(test =>
    (!category || test.category === category) && (!objective || test.objectives.includes(objective))
  );
  select.innerHTML = `<option value="">Créer un test personnalisé</option>${filtered.map(test =>
    `<option value="${deltaTestEscape(test.id)}">${deltaTestEscape(test.name)} · ${deltaTestEscape(test.category)}${test.maximal ? ' · EFFORT MAXIMAL' : ''}</option>`
  ).join('')}`;
}

function deltaTestApplyCatalog(testId) {
  const test = (window.DELTA_TEST_CATALOG || []).find(item => item.id === testId);
  const name = document.getElementById('coach-test-name');
  const label = document.getElementById('coach-test-label');
  const unit = document.getElementById('coach-test-unit');
  const instructions = document.getElementById('coach-test-instructions');
  const maximal = document.getElementById('coach-test-maximal');
  if (!test) {
    [name, label, unit, instructions].forEach(input => { if (input) input.value = ''; });
    if (maximal) maximal.checked = false;
    return;
  }
  if (name) name.value = test.name;
  if (label) label.value = test.inputMode === 'number' ? 'Valeur' : test.name;
  if (unit) unit.value = test.unit;
  if (instructions) instructions.value = `Matériel : ${test.equipment}. Résultat à noter : ${test.unit}. Progression : ${test.progress === 'lower' ? 'une valeur plus basse est préférable.' : test.progress === 'higher' ? 'une valeur plus haute est préférable.' : 'compare le résultat à ton objectif.'} Arrête en cas de douleur, vertige ou malaise.`;
  if (maximal) {
    maximal.checked = false;
    maximal.disabled = !test.maximal;
    maximal.parentElement?.classList.toggle('is-disabled', !test.maximal);
  }
}

function deltaTestCategoriesMarkup() {
  const categories = [...new Set((window.DELTA_TEST_CATALOG || []).map(test => test.category))];
  return `<label>Catégorie
      <select id="coach-test-category-filter" class="inp" onchange="deltaTestRenderCoachCatalog()">
        <option value="">Toutes</option>${categories.map(value => `<option value="${deltaTestEscape(value)}">${deltaTestEscape(value)}</option>`).join('')}
      </select>
    </label>
    <label>Objectif
      <select id="coach-test-objective-filter" class="inp" onchange="deltaTestRenderCoachCatalog()">
        <option value="">Tous</option>${Object.entries(DELTA_TEST_OBJECTIVES).map(([key, label]) => `<option value="${key}">${key} · ${label}</option>`).join('')}
      </select>
    </label>`;
}

function deltaTestQuestionnaireComposerMarkup() {
  return `<section class="delta-test-builder">
    <span class="mobile-eyebrow">QUESTIONNAIRE RÉUTILISABLE</span>
    <h4>Créer un questionnaire</h4>
    <p>Crée un modèle réutilisable. Dans une fiche client, l’envoi cible uniquement la cliente ouverte ; sélectionne le même modèle depuis une autre fiche pour le lui envoyer aussi.</p>
    <label>Modèles enregistrés
      <select id="coach-test-questionnaire-template" class="inp" onchange="deltaTestLoadQuestionnaireTemplate(this.value)"></select>
    </label>
    <div class="client-assessment-fields">
      <label>Titre<input id="coach-test-questionnaire-title" class="inp" maxlength="120" placeholder="Ex. Bilan de mobilité"></label>
      <label>Échéance facultative<input id="coach-test-questionnaire-due" class="inp" type="date"></label>
    </div>
    <label>Description<textarea id="coach-test-questionnaire-description" class="inp" rows="2" maxlength="500" placeholder="Contexte et consignes"></textarea></label>
    <div id="coach-test-questionnaire-questions" class="delta-question-list"></div>
    <button type="button" class="btn btn-ghost btn-sm" onclick="deltaTestQuestionnaireAddQuestion()">Ajouter une question</button>
    <label class="client-assessment-consent"><input id="coach-test-questionnaire-sensitive" type="checkbox" checked> Les réponses peuvent contenir des données de santé (consentement requis côté client).</label>
    <div class="delta-test-actions">
      <button type="button" class="btn btn-ghost btn-sm" onclick="deltaTestSaveQuestionnaireTemplate()">Enregistrer le modèle</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="deltaTestAssignQuestionnaire()">Envoyer à ${deltaTestEscape(currentClient?.name || 'la cliente')}</button>
    </div>
  </section>`;
}

async function renderCoachPhysicalTests() {
  const root = document.getElementById('sub-tests');
  const clientId = currentClient?.id;
  if (!root || !currentUser?.isCoach || !clientId) return;
  root.innerHTML = '<div class="card client-assessment-empty">Chargement des tests…</div>';
  try {
    const assignments = await clientAssessmentReadTests(clientId);
    if (currentClient?.id !== clientId) return;
    const active = assignments.filter(test => !test.archived);
    const [results, wellnessEntries, questionnaireSnapshot] = await Promise.all([
      Promise.all(active.map(async test => [test.id, await clientAssessmentReadResult(clientId, test.id)])),
      clientAssessmentReadWellness(clientId),
      window.fdb.getDocs(window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires'))
    ]);
    const resultMap = Object.fromEntries(results);
    const questionnaires = [];
    questionnaireSnapshot.forEach(doc => questionnaires.push({ id: doc.id, ...doc.data() }));
    const testQuestionnaires = questionnaires.filter(item => deltaTestQuestionnaireMetadata(item));
    const regularQuestionnaires = questionnaires.filter(item => !deltaTestQuestionnaireMetadata(item));
    const questionnaireResponses = await Promise.all(questionnaires.map(async questionnaire => {
      const responses = await window.fdb.getDocs(window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', questionnaire.id, 'responses'));
      const answers = [];
      responses.forEach(doc => answers.push(doc.data()));
      return [questionnaire.id, answers];
    }));
    const responseMap = Object.fromEntries(questionnaireResponses);
    root.innerHTML = `<div class="card client-assessment-panel">
      <header><span class="mobile-eyebrow">SUIVI DE PERFORMANCE</span><h3>Tests et questionnaires</h3>
      <p>Tu es dans la fiche de <strong>${deltaTestEscape(currentClient.name || 'la cliente')}</strong> : les envois ci-dessous ne ciblent qu’elle. Pour réutiliser un questionnaire, ouvre une autre fiche et sélectionne son modèle.</p></header>
      <form class="delta-test-builder" onsubmit="event.preventDefault();deltaTestAssignCatalogTest()">
        <span class="mobile-eyebrow">ASSIGNER UN TEST</span>
        <div class="client-assessment-fields">${deltaTestCategoriesMarkup()}
          <label>Test du catalogue<select id="coach-test-catalog-select" class="inp" onchange="deltaTestApplyCatalog(this.value)"></select></label>
          <label>Nom<input id="coach-test-name" class="inp" maxlength="100" placeholder="Nom du test"></label>
          <label>Résultat mesuré<input id="coach-test-label" class="inp" maxlength="40" placeholder="Ex. Hauteur"></label>
          <label>Unité<input id="coach-test-unit" class="inp" maxlength="12" placeholder="cm, s, m…"></label>
          <label>Fréquence<input id="coach-test-frequency" class="inp" maxlength="60" placeholder="Ex. toutes les 6 semaines"></label>
          <label>Échéance facultative<input id="coach-test-due" class="inp" type="date"></label>
        </div>
        <label>Consignes<textarea id="coach-test-instructions" class="inp" rows="3" maxlength="500" placeholder="Décris le protocole et les conditions."></textarea></label>
        <label>Message au client<textarea id="coach-test-message" class="inp" rows="2" maxlength="300" placeholder="Petit mot facultatif"></textarea></label>
        <p class="delta-test-effort-note">Les tests indiqués « effort maximal » demandent un effort intense : ils restent désactivés tant que tu ne les confirmes pas.</p>
        <label class="client-assessment-consent"><input id="coach-test-maximal" type="checkbox" disabled> J’active explicitement ce test maximal pour cette cliente.</label>
        <p class="delta-test-current-recipient">Ce test sera envoyé uniquement à <strong>${deltaTestEscape(currentClient.name || 'cette cliente')}</strong>.</p>
        <button class="btn btn-primary btn-sm" type="submit">Envoyer à ${deltaTestEscape(currentClient.name || 'la cliente')}</button>
      </form>
      ${deltaTestQuestionnaireComposerMarkup()}
      <h4>Tests assignés à ${deltaTestEscape(currentClient.name || 'ce client')}</h4>
      ${active.length || testQuestionnaires.length ? `${active.map(test => {
        const result = resultMap[test.id];
        const latest = result?.latest || result;
        return `<article class="client-assessment-assignment">
          <div><strong>${deltaTestEscape(test.name)}</strong><small>${deltaTestEscape(test.resultLabel)} · ${deltaTestEscape(test.unit)}${test.dueDate ? ` · échéance ${deltaTestEscape(test.dueDate)}` : ''}</small>
          <p>${deltaTestEscape(test.instructions)}</p>${test.message ? `<p><b>Message :</b> ${deltaTestEscape(test.message)}</p>` : ''}</div>
          <div class="client-assessment-result ${latest ? 'is-complete' : ''}">${latest ? `<strong>${deltaTestEscape(String(latest.value))} ${deltaTestEscape(test.unit)}</strong>` : '<strong>En attente</strong>'}</div>
          <button class="btn btn-ghost btn-sm" type="button" onclick="clientAssessmentArchiveAssignment('${deltaTestEscape(test.id)}')">Retirer</button>
        </article>`;
      }).join('')}${testQuestionnaires.map(questionnaire => {
        const response = responseMap[questionnaire.id]?.[0];
        const history = response?.answers?.history || [];
        const latest = history[history.length - 1] || response?.answers;
        const test = deltaTestQuestionnaireAssignment(questionnaire);
        return `<article class="client-assessment-assignment">
          <div><strong>${deltaTestEscape(test.name)}</strong><small>${deltaTestEscape(test.resultLabel)} · ${deltaTestEscape(test.unit)}${test.dueDate ? ` · échéance ${deltaTestEscape(test.dueDate)}` : ''}</small>
          <p>${deltaTestEscape(test.instructions)}</p>${test.message ? `<p><b>Message :</b> ${deltaTestEscape(test.message)}</p>` : ''}</div>
          <div class="client-assessment-result ${latest ? 'is-complete' : ''}">${latest ? `<strong>${deltaTestEscape(String(latest.value))} ${deltaTestEscape(test.unit)}</strong><small>${deltaTestEscape(response?.submittedAt || '')}</small>` : '<strong>En attente</strong>'}</div>
          <button class="btn btn-ghost btn-sm" type="button" onclick="deltaTestArchiveQuestionnaire('${deltaTestEscape(questionnaire.id)}')">Retirer</button>
        </article>`;
      }).join('')}` : '<p class="client-assessment-empty">Aucun test assigné à ce client.</p>'}
      <h4>Questionnaires envoyés à ce client</h4>
      ${regularQuestionnaires.length ? regularQuestionnaires.map(questionnaire => {
        const answers = responseMap[questionnaire.id] || [];
        const response = answers[0];
        return `<article class="client-assessment-assignment">
          <div><strong>${deltaTestEscape(questionnaire.title)}</strong><small>${response ? 'Réponse reçue' : 'En attente'}${questionnaire.dueDate ? ` · échéance ${deltaTestEscape(questionnaire.dueDate)}` : ''}</small>
          <p>${deltaTestEscape(questionnaire.description || '')}</p>
          ${response ? (questionnaire.questions || []).map(question => `<p><b>${deltaTestEscape(question.label)}</b><br>${deltaTestEscape(deltaTestFormatAnswer(question, response.answers?.[question.id]))}</p>`).join('') : ''}
          </div>
        </article>`;
      }).join('') : '<p class="client-assessment-empty">Aucun questionnaire envoyé.</p>'}
      <p class="client-assessment-privacy">Les modèles créés restent sur cet appareil. Chaque test et questionnaire assigné est conservé dans son propre document Firestore.</p>
    </div>${clientAssessmentWellnessMarkup(wellnessEntries, 'Wellness pré-séance')}`;
    deltaTestRenderCoachCatalog();
    deltaTestRenderQuestionnaireTemplateOptions(_deltaQuestionnaireSelectedTemplateId);
    if (!_deltaQuestionnaireDraft.length) _deltaQuestionnaireDraft = [deltaTestNewQuestion()];
    deltaTestQuestionnaireRenderQuestions();
  } catch (error) {
    console.error('Chargement des tests physiques impossible', error);
    root.innerHTML = '<div class="card client-assessment-empty">Impossible de charger les tests. Vérifie les règles Firestore pour les données client.</div>';
  }
}

async function renderCoachTestsDashboard() {
  const root = document.getElementById('coach-tests-dashboard');
  const summary = document.getElementById('coach-tests-summary');
  if (!root || !currentUser?.isCoach) return;
  const clients = (typeof getVisibleClients === 'function' ? getVisibleClients() : allClients || []).filter(client => !client.archived);
  const token = ++_coachTestsDashboardToken;
  if (!clients.length) {
    if (summary) summary.textContent = 'Aucun client actif accessible.';
    root.innerHTML = '<div class="card client-assessment-empty">Aucun client actif à suivre pour le moment.</div>';
    return;
  }
  if (summary) summary.textContent = `Chargement des tests pour ${clients.length} client${clients.length > 1 ? 's' : ''}…`;
  const rows = await Promise.all(clients.map(async client => {
    try {
      const [legacy, snapshot] = await Promise.all([
        clientAssessmentReadTests(client.id),
        window.fdb.getDocs(window.fdb.collection(window.db, 'apps', APP_ID, 'clients', client.id, 'questionnaires'))
      ]);
      const assigned = [];
      snapshot.forEach(doc => assigned.push({ id: doc.id, ...doc.data() }));
      return {
        client,
        assignments: [
          ...legacy.filter(item => !item.archived),
          ...assigned.map(item => ({ ...item, name: item.title }))
        ],
        error: false
      };
    } catch (error) {
      console.warn('Lecture des tests impossible pour un client', client.id, error);
      return { client, assignments: [], error: true };
    }
  }));
  if (token !== _coachTestsDashboardToken) return;
  _coachTestsDashboardRows = rows;
  filterCoachTestsDashboard();
}

async function deltaTestArchiveQuestionnaire(questionnaireId) {
  if (!currentUser?.isCoach || !currentClient?.id) return;
  if (!window.confirm('Retirer ce test et supprimer sa réponse éventuelle ?')) return;
  try {
    const responsesRef = window.fdb.collection(window.db, 'apps', APP_ID, 'clients', currentClient.id, 'questionnaires', questionnaireId, 'responses');
    const responses = await window.fdb.getDocs(responsesRef);
    const deletes = [];
    responses.forEach(doc => deletes.push(window.fdb.deleteDoc(doc.ref)));
    await Promise.all(deletes);
    await window.fdb.deleteDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', currentClient.id, 'questionnaires', questionnaireId));
    toast('Test retiré.', 's');
    await renderCoachPhysicalTests();
  } catch (error) {
    console.error('Retrait du test impossible', error);
    toast('Impossible de retirer ce test.', 'e');
  }
}

async function deltaTestAssignCatalogTest() {
  if (!currentUser?.isCoach) return;
  const testId = document.getElementById('coach-test-catalog-select')?.value || '';
  const catalogTest = (window.DELTA_TEST_CATALOG || []).find(test => test.id === testId);
  const name = document.getElementById('coach-test-name')?.value.trim() || '';
  const resultLabel = document.getElementById('coach-test-label')?.value.trim() || '';
  const unit = document.getElementById('coach-test-unit')?.value.trim() || '';
  const instructions = document.getElementById('coach-test-instructions')?.value.trim() || '';
  const maximalEffort = document.getElementById('coach-test-maximal')?.checked === true;
  const message = document.getElementById('coach-test-message')?.value.trim() || '';
  const dueDate = document.getElementById('coach-test-due')?.value || '';
  const targets = deltaTestSelectedClientIds();
  if (!targets.length || (typeof canManageClient === 'function' && !canManageClient(currentClient)) ||
      name.length < 2 || !resultLabel || !unit || instructions.length < 20 || instructions.length > 500) {
    toast('Vérifie la cliente ouverte, le protocole, la mesure et son unité.', 'w');
    return;
  }
  if (catalogTest?.maximal && !maximalEffort) {
    toast('Confirme explicitement l’activation du test maximal.', 'w');
    return;
  }
  try {
    const outcomes = await Promise.allSettled(targets.map(async targetId => {
      const assignmentId = deltaTestId();
      const now = new Date().toISOString();
      const healthQuestionnaireRef = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', targetId, 'questionnaires', 'health_parq_v1');
      const healthQuestionnaire = await window.fdb.getDoc(healthQuestionnaireRef);
      if (!healthQuestionnaire.exists) {
        await window.fdb.setDoc(healthQuestionnaireRef, {
          title: 'Questionnaire santé avant test',
          description: 'Réponds avant le premier test. En cas de réponse positive, demande un avis médical avant un effort intense.',
          dueDate: '', sensitive: true, version: 1, createdAt: now, updatedAt: now,
          questions: [
            { id: 'chest', label: 'As-tu ressenti une douleur ou oppression thoracique pendant un effort ?', type: 'yes-no', required: true },
            { id: 'breath', label: 'As-tu eu un essoufflement inhabituel au repos ou à faible effort ?', type: 'yes-no', required: true },
            { id: 'faint', label: 'As-tu eu un malaise, une perte de connaissance ou des vertiges importants ?', type: 'yes-no', required: true },
            { id: 'condition', label: 'Un professionnel de santé t’a-t-il signalé une maladie ou déconseillé l’exercice ?', type: 'yes-no', required: true },
            { id: 'medication', label: 'Prends-tu un traitement pouvant modifier ta réponse à l’effort ?', type: 'yes-no', required: true },
            { id: 'joint', label: 'As-tu une douleur articulaire ou musculaire qui pourrait s’aggraver ?', type: 'yes-no', required: true },
            { id: 'other', label: 'Y a-t-il une autre raison de santé pour laquelle tu devrais éviter un effort intense ?', type: 'yes-no', required: true }
          ]
        });
      }
      const metadata = {
        id: 'result', type: 'test-result', label: resultLabel, unit,
        testId: catalogTest?.id || 'custom',
        frequency: document.getElementById('coach-test-frequency')?.value.trim() || catalogTest?.frequency || '',
        category: catalogTest?.category || 'Personnalisé',
        objectives: catalogTest?.objectives || [],
        inputMode: catalogTest?.inputMode || 'number',
        equipment: catalogTest?.equipment || '',
        progress: catalogTest?.progress || 'goal-dependent',
        plausible: catalogTest?.plausible || null,
        maximalEffort,
        message
      };
      const payload = {
        title: name.slice(0, 120), description: instructions.slice(0, 500), dueDate,
        sensitive: true, questions: [metadata], version: 1, createdAt: now, updatedAt: now
      };
      await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', targetId, 'questionnaires', assignmentId), payload);
      return targetId;
    }));
    const sent = outcomes.filter(item => item.status === 'fulfilled').length;
    const failed = outcomes.length - sent;
    toast(failed ? `Envoi du test impossible pour ${currentClient.name || 'la cliente'}.` : `Test envoyé à ${currentClient.name || 'la cliente'}.`, failed ? 'w' : 's');
    await renderCoachPhysicalTests();
  } catch (error) {
    console.error('Assignation des tests impossible', error);
    toast('Impossible d’envoyer les tests. Vérifie les règles Firestore.', 'e');
  }
}

async function deltaTestAssignQuestionnaire() {
  if (!currentUser?.isCoach) return;
  const targetId = currentClient?.id;
  const title = document.getElementById('coach-test-questionnaire-title')?.value.trim() || '';
  const description = document.getElementById('coach-test-questionnaire-description')?.value.trim() || '';
  const questions = deltaTestQuestionnairePrepared();
  const dueDate = document.getElementById('coach-test-questionnaire-due')?.value || '';
  const sensitive = document.getElementById('coach-test-questionnaire-sensitive')?.checked === true;
  if (!targetId || (typeof canManageClient === 'function' && !canManageClient(currentClient)) || title.length < 2 || !questions) {
    if (title.length < 2) toast('Ajoute un titre au questionnaire.', 'w');
    else if (!targetId || (typeof canManageClient === 'function' && !canManageClient(currentClient))) toast('Aucune cliente accessible n’est ouverte.', 'w');
    return;
  }
  try {
    const now = new Date().toISOString();
    const questionnaireId = deltaTestId('q');
    const payload = {
      title: title.slice(0, 120), description: description.slice(0, 500), dueDate,
      sensitive, questions, version: 1, createdAt: now, updatedAt: now
    };
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', targetId, 'questionnaires', questionnaireId), payload);
    toast(`Questionnaire envoyé à ${currentClient.name || 'la cliente'}.`, 's');
    await renderCoachPhysicalTests();
  } catch (error) {
    console.error('Envoi du questionnaire impossible', error);
    toast('Impossible d’envoyer le questionnaire. Vérifie les règles Firestore.', 'e');
  }
}

function deltaClientSeenKey(clientId) {
  return `delta-client-seen-tests:${clientId}`;
}

function deltaClientSeenIds(clientId) {
  try {
    const value = JSON.parse(localStorage.getItem(deltaClientSeenKey(clientId)) || '[]');
    return new Set([...(Array.isArray(value) ? value : []), ..._deltaClientSharedSeenIds]);
  } catch (_) { return new Set(_deltaClientSharedSeenIds); }
}

function deltaClientMarkSeen(clientId, id) {
  const seen = deltaClientSeenIds(clientId);
  seen.add(String(id));
  _deltaClientSharedSeenIds.add(String(id));
  try { localStorage.setItem(deltaClientSeenKey(clientId), JSON.stringify([...seen].slice(-500))); } catch (_) {}
  deltaClientUpdateTestNotice();
  const ref = clientAssessmentDoc(clientId, 'documentReads');
  const matchingQuestionnaire = _deltaClientQuestionnaires.find(item => item.id === id);
  const readKey = `${matchingQuestionnaire && !deltaTestQuestionnaireMetadata(matchingQuestionnaire) ? 'questionnaire' : 'test'}_${id}`;
  const readAt = new Date().toISOString();
  window.db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const reads = snapshot.exists && snapshot.data()?.reads && typeof snapshot.data().reads === 'object'
      ? snapshot.data().reads : {};
    transaction.set(ref, { reads: { ...reads, [readKey]: readAt } });
  }).catch(error => console.warn('Synchronisation de lecture du test impossible', error));
}

function deltaClientTutorialKey(clientId) {
  return `delta-client-test-tutorials:${clientId}`;
}

function deltaClientHasUnderstoodTutorial(clientId, testId) {
  try {
    return (JSON.parse(localStorage.getItem(deltaClientTutorialKey(clientId)) || '[]') || []).includes(String(testId));
  } catch (_) { return false; }
}

function deltaClientShowTestTutorial(test) {
  document.getElementById('client-test-tutorial-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'client-test-tutorial-modal';
  modal.className = 'delta-test-tutorial-overlay';
  const isVideo = test.inputMode === 'video';
  modal.innerHTML = `<section class="delta-test-tutorial" role="dialog" aria-modal="true" aria-labelledby="delta-test-tutorial-title">
    <header><span class="mobile-eyebrow">TUTORIEL · ${deltaTestEscape(test.category || 'TEST')}</span>
      <h2 id="delta-test-tutorial-title">${deltaTestEscape(test.name)}</h2>
      <p>Prends le temps de lire chaque étape avant ton premier essai.</p></header>
    <figure class="delta-test-tutorial-illustration">
      <svg viewBox="0 0 320 150" role="img" aria-label="Schéma du placement du téléphone et de la zone de test">
        <path d="M16 126h288" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M42 116v10m236-10v10M42 108h236" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 5"/>
        <circle cx="144" cy="34" r="12" fill="none" stroke="currentColor" stroke-width="4"/>
        <path d="M144 48v37m0-24-21 17m21-17 19 15m-19 9-16 30m16-30 19 30" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
        <rect x="251" y="60" width="22" height="40" rx="4" fill="none" stroke="currentColor" stroke-width="3"/>
        <path d="M257 66h10m-8 28h6" fill="none" stroke="currentColor" stroke-width="2"/>
        <path d="M240 110h44m-35-5 4 5-4 5m26-10-4 5 4 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <text x="24" y="100" fill="currentColor" font-size="11">ZONE DE TEST</text>
        <text x="226" y="48" fill="currentColor" font-size="11">TÉLÉPHONE FIXE</text>
      </svg>
      <figcaption>Schéma indicatif · ajuste le cadrage au protocole ci-dessous.</figcaption>
    </figure>
    <ol class="delta-test-tutorial-steps">
      <li><strong>But</strong><span>Mesurer « ${deltaTestEscape(test.name)} » et comparer tes résultats à toi-même, dans des conditions similaires.</span></li>
      <li><strong>Matériel</strong><span>${deltaTestEscape(test.equipment || 'Téléphone et espace dégagé')} · unité : ${deltaTestEscape(test.unit)}.</span></li>
      <li><strong>Installation</strong><span>Pose ton téléphone sur un support stable, cadre toute la zone et vérifie que la surface n’est pas glissante.${isVideo ? ' Filme en paysage si possible. Pour les sauts, privilégie 120 ou 240 images/s. Tu choisiras les images repères toi-même : aucune détection automatique.' : ''}</span></li>
      <li><strong>Échauffement</strong><span>Prévois 5 à 10 minutes progressives et quelques répétitions faciles du geste, sans fatigue.</span></li>
      <li><strong>Protocole</strong><span>${deltaTestEscape(test.instructions || 'Suis la consigne donnée par ton coach.')}</span></li>
      <li><strong>Erreurs fréquentes</strong><span>Ne change pas de matériel, de surface ou de méthode entre les essais. Ne force pas pour obtenir un chiffre.</span></li>
      <li><strong>Sécurité</strong><span>Libère la zone, garde un appui stable à proximité et arrête immédiatement en cas de douleur, vertige ou malaise.</span></li>
    </ol>
    <footer><button type="button" class="btn btn-ghost" onclick="document.getElementById('client-test-tutorial-modal')?.remove()">Fermer</button>
      <button type="button" class="btn btn-primary" onclick="deltaClientAcknowledgeTutorial('${deltaTestEscape(test.id)}')">J’ai compris</button></footer>
  </section>`;
  document.body.appendChild(modal);
}

function deltaClientAcknowledgeTutorial(testId) {
  const clientId = clientAssessmentClientId();
  try {
    const seen = JSON.parse(localStorage.getItem(deltaClientTutorialKey(clientId)) || '[]');
    if (!seen.includes(String(testId))) seen.push(String(testId));
    localStorage.setItem(deltaClientTutorialKey(clientId), JSON.stringify(seen.slice(-200)));
  } catch (_) {}
  document.getElementById('client-test-tutorial-modal')?.remove();
  _deltaClientTestOpen = { id: testId, kind: 'test' };
  renderClientPhysicalTests();
  setTimeout(() => document.getElementById(`client-assigned-test-${testId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
}

function deltaClientToggleAssignedItem(id, kind) {
  if (_deltaClientTestOpen?.id === id && _deltaClientTestOpen?.kind === kind) {
    _deltaClientTestOpen = null;
    _clientAssessmentOpenId = null;
    renderClientPhysicalTests();
    return;
  }
  deltaClientOpenAssignedItem(id, kind);
}

function deltaClientUnreadItems() {
  const clientId = clientAssessmentClientId();
  if (!clientId) return [];
  const seen = deltaClientSeenIds(clientId);
  const tests = _deltaClientTestAssignments.filter(item => !item.archived && !seen.has(String(item.id)))
    .map(item => ({ id: item.id, kind: 'test', name: item.name || 'Nouveau test' }));
  const questionnaires = _deltaClientQuestionnaires.filter(item => !deltaTestQuestionnaireMetadata(item) && !seen.has(String(item.id)))
    .map(item => ({
      id: item.id,
      kind: deltaTestQuestionnaireMetadata(item) ? 'test' : 'questionnaire',
      name: item.title || 'Nouveau questionnaire'
    }));
  return [...tests, ...questionnaires];
}

function deltaClientUpdateTestNotice() {
  const unread = deltaClientUnreadItems();
  const badge = document.getElementById('client-tests-badge');
  if (badge) {
    badge.textContent = unread.length > 9 ? '9+' : String(unread.length);
    badge.hidden = unread.length === 0;
  }
  const mobileBadge = document.getElementById('client-tests-mobile-badge');
  if (mobileBadge) {
    mobileBadge.textContent = unread.length > 9 ? '9+' : String(unread.length);
    mobileBadge.hidden = unread.length === 0;
  }
  let banner = document.getElementById('client-test-live-banner');
  if (!unread.length) {
    banner?.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('button');
    banner.id = 'client-test-live-banner';
    banner.type = 'button';
    banner.className = 'client-test-live-banner';
    banner.addEventListener('click', () => {
      const first = deltaClientUnreadItems()[0];
      if (first) deltaClientOpenAssignedItem(first.id, first.kind);
    });
    document.body.appendChild(banner);
  }
  banner.textContent = `${unread.length > 1 ? `${unread.length} nouveaux tests ou questionnaires` : `Nouveau ${unread[0].kind === 'test' ? 'test' : 'questionnaire'} : ${unread[0].name}`} · Ouvrir`;
}

function stopClientTestNotifications() {
  _deltaClientTestUnsubscribers.forEach(unsubscribe => { try { unsubscribe(); } catch (_) {} });
  _deltaClientTestUnsubscribers = [];
  document.getElementById('client-test-live-banner')?.remove();
}

function initClientTestNotifications(clientId = clientAssessmentClientId()) {
  if (!clientId || currentUser?.isCoach) return;
  stopClientTestNotifications();
  _deltaClientTestAssignments = [];
  _deltaClientLegacyTests = [];
  _deltaClientQuestionnaires = [];
  _deltaClientSharedSeenIds = new Set();
  deltaClientUpdateTestNotice();
  const testsRef = clientAssessmentDoc(clientId, 'physicalTests');
  const questionnairesRef = window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires');
  const readsRef = clientAssessmentDoc(clientId, 'documentReads');
  const onTests = snapshot => {
    if (clientAssessmentClientId() !== clientId) return;
    _deltaClientLegacyTests = snapshot.exists && Array.isArray(snapshot.data()?.assignments) ? snapshot.data().assignments : [];
    deltaClientRebuildAssignedTests();
    deltaClientUpdateTestNotice();
  };
  const onQuestionnaires = snapshot => {
    if (clientAssessmentClientId() !== clientId) return;
    _deltaClientQuestionnaires = [];
    snapshot.forEach(doc => _deltaClientQuestionnaires.push({ id: doc.id, ...doc.data() }));
    deltaClientRebuildAssignedTests();
    deltaClientUpdateTestNotice();
  };
  const onReads = snapshot => {
    if (clientAssessmentClientId() !== clientId) return;
    const reads = snapshot.exists && snapshot.data()?.reads ? snapshot.data().reads : {};
    _deltaClientSharedSeenIds = new Set(Object.keys(reads).filter(key => key.startsWith('test_') || key.startsWith('questionnaire_'))
      .map(key => key.replace(/^(?:test|questionnaire)_/, '')));
    deltaClientUpdateTestNotice();
  };
  try {
    _deltaClientTestUnsubscribers = [
      window.fdb.onSnapshot(testsRef, onTests, error => console.warn('Écoute des tests impossible', error)),
      window.fdb.onSnapshot(questionnairesRef, onQuestionnaires, error => console.warn('Écoute des questionnaires impossible', error)),
      window.fdb.onSnapshot(readsRef, onReads, error => console.warn('Écoute des lectures impossible', error))
    ];
  } catch (error) {
    console.warn('Notifications de tests indisponibles', error);
  }
}

async function deltaClientOpenAssignedItem(id, kind) {
  const clientId = clientAssessmentClientId();
  deltaClientMarkSeen(clientId, id);
  if (kind === 'test') {
    const test = deltaClientFindTestAssignment(id);
    if (test?.questionnaireAssignment) {
      if (!currentAuthUser?.uid || currentAuthUser.isAnonymous) {
        toast('Connecte-toi avec ton compte e-mail pour remplir le questionnaire santé.', 'w');
        return;
      }
      const consentRef = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', 'health_parq_v1', 'responses', currentAuthUser.uid);
      const consent = await window.fdb.getDoc(consentRef);
      if (!consent.exists) {
        _deltaClientTestOpen = { id: 'health_parq_v1', kind: 'questionnaire' };
        deltaClientMarkSeen(clientId, 'health_parq_v1');
        if (typeof switchClientTab === 'function') switchClientTab('tracking');
        await renderClientPhysicalTests();
        document.getElementById('client-assigned-questionnaire-health_parq_v1')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('Complète le questionnaire santé avant de commencer un test.', 'i');
        return;
      }
    }
    if (test && !deltaClientHasUnderstoodTutorial(clientId, id)) {
      _deltaClientTestOpen = { id, kind: 'test' };
      await renderClientPhysicalTests();
      deltaClientShowTestTutorial(deltaClientFindTestAssignment(id) || test);
      return;
    }
  }
  _deltaClientTestOpen = { id, kind };
  if (typeof switchClientTab === 'function') switchClientTab('tracking');
  if (typeof clientMobileSwitchTab === 'function') clientMobileSwitchTab('tracking');
  await renderClientPhysicalTests();
  document.getElementById(`client-assigned-${kind}-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function renderClientPhysicalTests() {
  const root = document.getElementById('client-physical-tests');
  const clientId = clientAssessmentClientId();
  if (!root || !clientId || (currentUser?.isCoach && !window._clientAppPreviewMode)) return;
  const renderToken = ++_deltaClientTestRenderToken;
  root.innerHTML = '<div class="card client-assessment-empty">Chargement des tests envoyés par ton coach…</div>';
  try {
    const legacyAssignments = (await clientAssessmentReadTests(clientId)).filter(test => !test.archived);
    const questionnaireSnapshot = await window.fdb.getDocs(window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires'));
    const questionnaires = [];
    questionnaireSnapshot.forEach(doc => questionnaires.push({ id: doc.id, ...doc.data() }));
    const testQuestionnaires = questionnaires.filter(item => deltaTestQuestionnaireMetadata(item));
    const regularQuestionnaires = questionnaires.filter(item => !deltaTestQuestionnaireMetadata(item));
    const assignments = [
      ...legacyAssignments,
      ...testQuestionnaires.map(deltaTestQuestionnaireAssignment)
    ];
    const [results, responses, wellnessEntries] = await Promise.all([
      Promise.all(legacyAssignments.map(async test => [test.id, await clientAssessmentReadResult(clientId, test.id)])),
      Promise.all(questionnaires.map(async questionnaire => {
        const uid = currentAuthUser?.uid;
        if (!uid || currentAuthUser?.isAnonymous) return [questionnaire.id, null];
        const responseRef = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', questionnaire.id, 'responses', uid);
        const snapshot = await window.fdb.getDoc(responseRef);
        return [questionnaire.id, snapshot.exists ? snapshot.data() : null];
      })),
      clientAssessmentReadWellness(clientId)
    ]);
    if (renderToken !== _deltaClientTestRenderToken || clientAssessmentClientId() !== clientId) return;
    _deltaClientLegacyTests = legacyAssignments;
    _deltaClientQuestionnaires = questionnaires;
    deltaClientRebuildAssignedTests();
    _deltaClientTestResults = Object.fromEntries(results);
    _deltaClientQuestionnaireResponses = Object.fromEntries(responses);
    const seen = deltaClientSeenIds(clientId);
    const preview = Boolean(currentUser?.isCoach && window._clientAppPreviewMode);
    const testsMarkup = assignments.map(test => {
      const testResponse = test.questionnaireAssignment ? _deltaClientQuestionnaireResponses[test.id] : null;
      const testHistory = testResponse?.answers?.history || [];
      const latest = test.questionnaireAssignment
        ? testHistory[testHistory.length - 1] || (Number.isFinite(testResponse?.answers?.value)
          ? { ...testResponse.answers, completedAt: testResponse.submittedAt } : null)
        : (_deltaClientTestResults[test.id]?.latest || _deltaClientTestResults[test.id]);
      const isOpen = (_deltaClientTestOpen?.id === test.id || _clientAssessmentOpenId === test.id) && !preview;
      const isNew = !seen.has(String(test.id));
      const inputModeLabels = { video: 'Vidéo à images', beeps: 'Bips et saisie', 'timer-counter': 'Chrono et compteur', timer: 'Chrono', measurement: 'Mesure', measurements: 'Mensurations', ruffier: 'Chrono et pouls', 'load-reps': 'Charge et répétitions', photos: 'Photos', number: 'Saisie simple' };
      return `<article id="client-assigned-test-${deltaTestEscape(test.id)}" class="client-assessment-assignment">
        <div><strong>${deltaTestEscape(test.name)} ${isNew ? '<span class="delta-test-new">Nouveau</span>' : ''}</strong>
          <small>${deltaTestEscape(test.category || 'Test')} · ${deltaTestEscape(test.resultLabel)} · ${deltaTestEscape(test.unit)}${test.dueDate ? ` · échéance ${deltaTestEscape(test.dueDate)}` : ''}</small>
          <small>Mode : ${deltaTestEscape(inputModeLabels[test.inputMode] || 'Saisie simple')}${test.frequency ? ` · fréquence : ${deltaTestEscape(test.frequency)}` : ''}</small>
          <p>${deltaTestEscape(test.instructions)}</p>${test.equipment ? `<small>Matériel : ${deltaTestEscape(test.equipment)}</small>` : ''}
          ${test.message ? `<p class="delta-test-message">${deltaTestEscape(test.message)}</p>` : ''}
          ${test.maximalEffort ? '<p class="client-assessment-safety">Effort maximal : échauffe-toi soigneusement et arrête immédiatement en cas de douleur ou malaise.</p>' : ''}
        </div>
        <div class="client-assessment-result ${latest ? 'is-complete' : ''}">${latest
          ? `<strong>Dernier résultat · ${deltaTestEscape(String(latest.value))} ${deltaTestEscape(test.unit)}</strong><small>${deltaTestEscape(clientAssessmentSafeDate(latest.completedAt?.slice?.(0, 10) || latest.completedAt))}</small>`
          : '<strong>À réaliser</strong>'}</div>
        ${preview ? '<span class="client-assessment-preview-note">Aperçu en lecture seule</span>' : currentUser?.isCodeLogin ? '<span class="client-assessment-preview-note">Connexion e-mail requise pour transmettre un résultat.</span>' : `<div class="delta-test-actions"><button class="btn btn-primary btn-sm" type="button" onclick="deltaClientToggleAssignedItem('${deltaTestEscape(test.id)}','test')">${isOpen ? 'Fermer la saisie' : latest ? 'Ajouter un résultat' : 'Ouvrir le test'}</button><button class="btn btn-ghost btn-sm" type="button" onclick="deltaClientShowTestTutorial(deltaClientFindTestAssignment('${deltaTestEscape(test.id)}'))">Tutoriel</button></div>`}
        ${isOpen ? `<form class="client-assessment-result-form" onsubmit="event.preventDefault();clientAssessmentSubmitResult('${deltaTestEscape(test.id)}')">
          <label>${deltaTestEscape(test.resultLabel)} (${deltaTestEscape(test.unit)})<input id="client-test-value-${deltaTestEscape(test.id)}" class="inp" type="number" min="0" max="1000000" step="any" inputmode="decimal" value="${latest ? Number(latest.value) : ''}" required></label>
          <label>Conditions / note<textarea id="client-test-note-${deltaTestEscape(test.id)}" class="inp" maxlength="500" rows="2" placeholder="Surface, chaussures, heure, ressenti…"></textarea></label>
          <label class="client-assessment-consent"><input id="client-test-consent-${deltaTestEscape(test.id)}" type="checkbox"> Je confirme partager ce résultat avec mon coach.</label>
          <button class="btn btn-primary btn-sm" type="submit">Enregistrer le résultat</button>
        </form>` : ''}
      </article>`;
    }).join('');
    const questionnairesMarkup = regularQuestionnaires.map(questionnaire => {
      const response = _deltaClientQuestionnaireResponses[questionnaire.id];
      const isOpen = _deltaClientTestOpen?.id === questionnaire.id && _deltaClientTestOpen?.kind === 'questionnaire' && !preview;
      const isNew = !seen.has(String(questionnaire.id));
      const questions = Array.isArray(questionnaire.questions) ? questionnaire.questions : [];
      return `<article id="client-assigned-questionnaire-${deltaTestEscape(questionnaire.id)}" class="client-assessment-assignment delta-test-questionnaire">
        <div><strong>${deltaTestEscape(questionnaire.title)} ${isNew ? '<span class="delta-test-new">Nouveau</span>' : ''}</strong>
          <small>Questionnaire${questionnaire.dueDate ? ` · échéance ${deltaTestEscape(questionnaire.dueDate)}` : ''}</small>
          <p>${deltaTestEscape(questionnaire.description || 'Questionnaire envoyé par ton coach.')}</p>
        </div>
        ${response ? '<div class="client-assessment-result is-complete"><strong>Réponse envoyée</strong></div>' : '<div class="client-assessment-result"><strong>À remplir</strong></div>'}
        ${preview ? '<span class="client-assessment-preview-note">Aperçu en lecture seule</span>' : currentUser?.isCodeLogin ? '<span class="client-assessment-preview-note">Connexion e-mail requise pour répondre.</span>' : `<button class="btn btn-primary btn-sm" type="button" onclick="deltaClientToggleAssignedItem('${deltaTestEscape(questionnaire.id)}','questionnaire')">${response ? 'Voir les réponses' : isOpen ? 'Fermer' : 'Répondre'}</button>`}
        ${isOpen ? response
          ? `<div class="delta-test-answers">${questions.map(question => `<p><b>${deltaTestEscape(question.label)}</b><br>${deltaTestEscape(deltaTestFormatAnswer(question, response.answers?.[question.id]))}</p>`).join('')}</div>`
          : `<form class="client-assessment-result-form" onsubmit="event.preventDefault();deltaClientSubmitQuestionnaire('${deltaTestEscape(questionnaire.id)}')">
              ${questions.map(question => `<fieldset class="delta-client-question"><legend>${deltaTestEscape(question.label)}</legend>${deltaClientQuestionMarkup(question)}</fieldset>`).join('')}
              ${questionnaire.sensitive ? '<label class="client-assessment-consent"><input type="checkbox" id="client-questionnaire-consent"> J’accepte de transmettre ces réponses à mon coach.</label>' : ''}
              <button class="btn btn-primary btn-sm" type="submit">Envoyer mes réponses</button>
            </form>` : ''}
      </article>`;
    }).join('');
    const hasAssigned = assignments.length || regularQuestionnaires.length;
    root.innerHTML = `<section class="card client-assessment-panel">
      <header><span class="mobile-eyebrow">ESPACE TESTS</span><h3>Tests envoyés par ton coach</h3>
        <p>Seuls les tests et questionnaires qui te sont assignés apparaissent ici. Les vidéos ne sont pas envoyées.</p></header>
      ${hasAssigned ? `${testsMarkup}${questionnairesMarkup}` : '<p class="client-assessment-empty">Ton coach ne t’a pas encore envoyé de test ou questionnaire.</p>'}
      <p class="client-assessment-safety">Arrête un test si tu ressens une douleur, un vertige ou un malaise. Ces repères ne constituent pas un diagnostic médical.</p>
      ${(assignments.length || regularQuestionnaires.length) && !preview ? '<button type="button" class="btn btn-ghost btn-sm" onclick="deltaClientDeleteTestData()">Supprimer mes réponses et données de test</button>' : ''}
    </section>${clientAssessmentWellnessMarkup(wellnessEntries, 'Mes points wellness')}`;
    deltaClientUpdateTestNotice();
  } catch (error) {
    console.error('Chargement des tests assignés impossible', error);
    root.innerHTML = currentUser?.isCodeLogin
      ? '<div class="card client-assessment-empty">Connecte-toi avec le compte e-mail associé pour accéder aux tests envoyés par ton coach.</div>'
      : '<div class="card client-assessment-empty">Impossible de charger les tests. Vérifie la connexion et les règles Firestore.</div>';
  }
}

async function deltaClientSubmitQuestionnaire(questionnaireId) {
  if (!currentUser || currentUser.isCoach || !currentAuthUser?.uid || currentAuthUser.isAnonymous) return;
  const questionnaire = _deltaClientQuestionnaires.find(item => item.id === questionnaireId);
  if (!questionnaire) return;
  const root = document.getElementById(`client-assigned-questionnaire-${questionnaireId}`);
  const answers = {};
  for (const question of questionnaire.questions || []) {
    const controls = [...(root?.querySelectorAll(`[data-question-id="${question.id}"]`) || [])];
    let value;
    if (question.type === 'multiple') {
      value = controls.filter(input => input.checked).map(input => input.value);
    } else if (question.type === 'scale') {
      const selected = controls.find(input => input.checked);
      value = selected ? Number(selected.value) : '';
    } else {
      value = controls[0]?.value.trim() || '';
    }
    const unanswered = question.type === 'multiple' ? value.length === 0 : value === '';
    if (question.required !== false && unanswered) {
      controls[0]?.focus();
      toast('Réponds à toutes les questions obligatoires.', 'w');
      return;
    }
    answers[question.id] = typeof value === 'string' ? value.slice(0, 1000) : value;
  }
  const consentAccepted = questionnaire.sensitive ? document.getElementById('client-questionnaire-consent')?.checked === true : false;
  if (questionnaire.sensitive && !consentAccepted) {
    toast('Confirme ton consentement avant de transmettre ces réponses.', 'w');
    return;
  }
  const now = new Date().toISOString();
  const clientId = clientAssessmentClientId();
  const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', questionnaireId, 'responses', currentAuthUser.uid);
  try {
    await window.fdb.setDoc(ref, {
      answers, respondentUid: currentAuthUser.uid, questionnaireVersion: Number(questionnaire.version) || 1,
      consentAccepted, consentAt: consentAccepted ? now : '', submittedAt: now, updatedAt: now
    });
    deltaClientMarkSeen(clientId, questionnaireId);
    toast('Réponses envoyées à ton coach.', 's');
    await renderClientPhysicalTests();
  } catch (error) {
    console.error('Envoi des réponses impossible', error);
    toast('Impossible d’envoyer tes réponses. Vérifie la connexion.', 'e');
  }
}

async function deltaClientDeleteTestData() {
  const clientId = clientAssessmentClientId();
  const uid = currentAuthUser?.uid;
  if (!clientId || !uid || currentUser?.isCoach) return;
  if (!window.confirm('Supprimer tes résultats, tes réponses aux questionnaires et ton consentement santé ? Les tests assignés par ton coach resteront visibles.')) return;
  try {
    const responseRefs = new Map();
    for (const questionnaire of _deltaClientQuestionnaires) {
      responseRefs.set(`response:${questionnaire.id}`, window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', questionnaire.id, 'responses', uid));
    }
    for (const test of _deltaClientTestAssignments) {
      if (test.questionnaireAssignment) {
        responseRefs.set(`response:${test.id}`, window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', test.id, 'responses', uid));
      } else {
        responseRefs.set(`result:${test.id}`, clientAssessmentDoc(clientId, `physicalTestResult_${test.id}`));
      }
    }
    for (const ref of responseRefs.values()) {
      const snapshot = await window.fdb.getDoc(ref);
      if (snapshot.exists) await window.fdb.deleteDoc(ref);
    }
    const readsRef = clientAssessmentDoc(clientId, 'documentReads');
    await window.db.runTransaction(async transaction => {
      const snapshot = await transaction.get(readsRef);
      const reads = snapshot.exists && snapshot.data()?.reads ? snapshot.data().reads : {};
      const retained = Object.fromEntries(Object.entries(reads).filter(([key]) =>
        !key.startsWith('test_') && !key.startsWith('questionnaire_')
      ));
      transaction.set(readsRef, { reads: retained });
    });
    localStorage.removeItem(deltaClientSeenKey(clientId));
    localStorage.removeItem(deltaClientTutorialKey(clientId));
    _deltaClientSharedSeenIds = new Set();
    toast('Tes réponses et données de test ont été supprimées.', 's');
    await renderClientPhysicalTests();
  } catch (error) {
    console.error('Suppression des données de test impossible', error);
    toast('Impossible de supprimer toutes les données. Vérifie la connexion.', 'e');
  }
}

window.clientAssessmentSubmitResult = async function clientAssessmentSubmitResult(assignmentId) {
  if (currentUser?.isCoach || !currentUser || !currentAuthUser?.uid || currentAuthUser.isAnonymous) return;
  const clientId = clientAssessmentClientId();
  const assignment = _deltaClientTestAssignments.find(test => test.id === assignmentId);
  const value = Number(document.getElementById(`client-test-value-${assignmentId}`)?.value);
  const note = document.getElementById(`client-test-note-${assignmentId}`)?.value.trim().slice(0, 500) || '';
  const confirmed = document.getElementById(`client-test-consent-${assignmentId}`)?.checked === true;
  if (!clientId || !assignment || !Number.isFinite(value) || value < 0 || value > 1000000 || !confirmed) {
    toast('Vérifie la valeur et confirme le partage avec ton coach.', 'w');
    return;
  }
  const completedAt = new Date().toISOString();
  const entry = { value, unit: assignment.unit, note, completedAt };
  try {
    if (assignment.questionnaireAssignment) {
      const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId, 'questionnaires', assignmentId, 'responses', currentAuthUser.uid);
      await window.db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        const history = snapshot.exists && Array.isArray(snapshot.data()?.answers?.history) ? snapshot.data().answers.history : [];
        const nextHistory = [...history, entry].slice(-100);
        transaction.set(ref, {
          answers: { value, unit, note, history: nextHistory },
          respondentUid: currentAuthUser.uid, questionnaireVersion: 1,
          consentAccepted: true, consentAt: completedAt, submittedAt: completedAt, updatedAt: completedAt
        });
      });
    } else {
      const ref = clientAssessmentDoc(clientId, `physicalTestResult_${assignmentId}`);
      await window.db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        const entries = snapshot.exists && Array.isArray(snapshot.data()?.entries) ? snapshot.data().entries : [];
        transaction.set(ref, {
          assignmentId, entries: [...entries, entry].slice(-100), sharedWithCoach: true,
          updatedAt: completedAt, updatedBy: currentAuthUser.uid
        });
      });
    }
    _deltaClientTestOpen = null;
    _clientAssessmentOpenId = null;
    toast('Résultat transmis à ton coach.', 's');
    await renderClientPhysicalTests();
  } catch (error) {
    console.error('Enregistrement du résultat impossible', error);
    toast('Impossible d’enregistrer le résultat. Vérifie la connexion et les règles Firestore.', 'e');
  }
};
