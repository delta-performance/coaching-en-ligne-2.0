const projectId = process.env.FIREBASE_PROJECT_ID || 'demo-delta';
const authBase = process.env.FIREBASE_AUTH_EMULATOR_HOST
  ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`
  : 'http://127.0.0.1:9099';
const firestoreBase = process.env.FIRESTORE_EMULATOR_HOST
  ? `http://${process.env.FIRESTORE_EMULATOR_HOST}`
  : 'http://127.0.0.1:8080';
const apiKey = 'fake-api-key';
const documentBase = `${firestoreBase}/v1/projects/${projectId}/databases/(default)/documents`;
const ownerHeaders = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const uid = label => `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function responseJson(response) {
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (_) {}
  return { response, data, text };
}

async function signUp(email, password) {
  const result = await responseJson(await fetch(
    `${authBase}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) }
  ));
  if (!result.response.ok) throw new Error(`Auth emulator sign-up failed: ${result.text}`);
  return result.data;
}

async function anonymousSignIn() {
  const result = await responseJson(await fetch(
    `${authBase}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) }
  ));
  if (!result.response.ok) throw new Error(`Anonymous sign-in failed: ${result.text}`);
  return result.data;
}

function firestoreValue(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (value && typeof value === 'object') {
    return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, firestoreValue(nested)])) } };
  }
  throw new Error(`Unsupported Firestore test value: ${typeof value}`);
}

function fields(values) {
  return { fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, firestoreValue(value)])) };
}

async function seed(collectionPath, id, values) {
  const result = await responseJson(await fetch(
    `${documentBase}/${collectionPath}?documentId=${encodeURIComponent(id)}`,
    { method: 'POST', headers: ownerHeaders, body: JSON.stringify(fields(values)) }
  ));
  if (!result.response.ok) throw new Error(`Seed failed for ${collectionPath}/${id}: ${result.text}`);
}

async function call(method, path, token, body) {
  const url = path.startsWith(':') ? `${documentBase}${path}` : `${documentBase}/${path}`;
  const result = await responseJson(await fetch(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  }));
  return result;
}

async function expectStatus(label, result, statuses) {
  if (!statuses.includes(result.response.status)) {
    throw new Error(`${label}: expected ${statuses.join(' or ')}, received ${result.response.status}: ${result.text}`);
  }
}

async function main() {
  const admin = await signUp(`${uid('admin')}@example.test`, 'TestPassword123!');
  const coach = await signUp(`${uid('coach')}@example.test`, 'TestPassword123!');
  const otherCoach = await signUp(`${uid('other-coach')}@example.test`, 'TestPassword123!');
  const client = await signUp(`${uid('client')}@example.test`, 'TestPassword123!');
  const outsider = await signUp(`${uid('outsider')}@example.test`, 'TestPassword123!');
  const anonymous = await anonymousSignIn();
  const clientId = uid('client');
  const otherClientId = uid('other-client');
  const outsiderClientId = uid('email-unverified');
  const base = 'apps/delta-perf-v2';

  await seed(`${base}/users`, admin.localId, { role: 'admin', managedClientIds: [] });
  await seed(`${base}/users`, coach.localId, { role: 'coach', managedClientIds: [] });
  await seed(`${base}/users`, otherCoach.localId, { role: 'coach', managedClientIds: [] });
  await seed(`${base}/settings`, 'tunnel', { ownerUid: coach.localId });
  await seed(`${base}/prospects`, 'coach_owned_prospect', {
    name: 'Owned Prospect', email: 'owned@example.test', status: 'new', ownerUid: coach.localId
  });
  await seed(`${base}/prospects`, 'other_owned_prospect', {
    name: 'Other Prospect', email: 'other@example.test', status: 'new', ownerUid: otherCoach.localId
  });
  await seed(`${base}/appointments`, 'other_owned_appointment', {
    name: 'Other Appointment', email: 'other@example.test', date: '2030-01-01',
    time: '09:00', status: 'booked', ownerUid: otherCoach.localId
  });
  await seed(`${base}/clients`, clientId, {
    authUid: client.localId, email: client.email, coachUid: coach.localId, code: 'ABCD2345'
  });
  await seed(`${base}/clients`, otherClientId, {
    authUid: otherCoach.localId, email: otherCoach.email, coachUid: otherCoach.localId, code: 'EFGH2345'
  });
  await seed(`${base}/clients`, outsiderClientId, {
    email: outsider.email, coachUid: otherCoach.localId, code: 'JKLM2345'
  });
  const nutritionProfileTest = {
    age: 30, sexForEquation: 'male', bodyType: 'average', heightCm: 170, weightKg: 75,
    bodyFatPercent: null, waistCm: null, method: 'mcdonald', mcdonaldFactor: 15,
    activity: {
      workPattern: 'mostlySitting', neatLevel: 'moderate', stepsPerDay: 7000,
      sportDaysPerWeek: 3, sportMinutesPerSession: 45, sportHoursPerWeek: 2.25, sportMet: 6
    },
    goalType: 'fatLoss', goalChangeKg: 5, targetWeeks: 12,
    physiqueGoal: 'athletic', goalTargetWeightKg: 70, targetLeanGainKg: 0,
    schemaVersion: 1, updatedAt: new Date().toISOString(), updatedBy: client.localId
  };
  await seed(`${base}/clients/${clientId}/chat`, 'client_unread', {
    sender: 'client', senderUid: client.localId, text: 'Message client non lu', read: false, timestamp: new Date().toISOString()
  });
  await seed(`${base}/clients/${clientId}/chat`, 'client_read', {
    sender: 'client', senderUid: client.localId, text: 'Message client lu', read: true, timestamp: new Date().toISOString()
  });
  await seed(`${base}/clients/${clientId}/chat`, 'coach_unread', {
    sender: 'coach', senderUid: coach.localId, text: 'Message coach non lu', read: false, timestamp: new Date().toISOString()
  });
  await seed(`${base}/clients/${clientId}/chat`, 'other_coach_unread', {
    sender: 'coach', senderUid: otherCoach.localId, text: 'Message autre coach non lu', read: false, timestamp: new Date().toISOString()
  });
  await seed(`${base}/clients/${clientId}/chat`, 'coach_read', {
    sender: 'coach', senderUid: coach.localId, text: 'Message coach lu', read: true, timestamp: new Date().toISOString()
  });
  await seed(`${base}/clients/${clientId}/data`, 'weightHistory', { marker: 'seed' });
  await seed(`${base}/clients/${clientId}/data`, 'nutritionPreference', { entryMode: 'foods' });
  await seed(`${base}/clients/${clientId}/data`, 'nutritionProfile', nutritionProfileTest);
  await seed(`${base}/clients/${otherClientId}/data`, 'nutritionProfile', {
    ...nutritionProfileTest, updatedBy: otherCoach.localId
  });
  await seed(`${base}/clients/${clientId}/data`, 'hierarchy', { marker: 'seed' });
  await seed(`${base}/clients/${clientId}/data`, 'documentReads', { reads: {} });
  await seed(`${base}/clients/${clientId}/data`, 'physicalTests', {
    assignments: [{
      id: 'test_rules_cmj', name: 'Saut vertical', resultLabel: 'Hauteur', unit: 'cm',
      instructions: 'Réalise trois essais après échauffement et note le meilleur résultat.',
      assignedAt: new Date().toISOString(), archived: false
    }]
  });
  await seed(`${base}/clients/${clientId}/questionnaires`, 'q1', {
    title: 'Questionnaire test', description: '', dueDate: '', sensitive: false, version: 1,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    questions: [{ id: 'q1', label: 'Question', type: 'text', required: true, options: [] }]
  });
  await seed(`${base}/clients/${clientId}/questionnaires`, 'q2', {
    title: 'Questionnaire sensible', description: '', dueDate: '', sensitive: true, version: 1,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    questions: [{ id: 'q2', label: 'Question sensible', type: 'text', required: true, options: [] }]
  });
  await seed(`${base}/accessCodes`, 'ABCD2345', { clientId, createdAt: new Date().toISOString() });

  await expectStatus('client reads own profile',
    await call('GET', `${base}/clients/${clientId}`, client.idToken), [200]);
  await expectStatus('client cannot read another profile',
    await call('GET', `${base}/clients/${otherClientId}`, client.idToken), [403]);
  await expectStatus('unverified email cannot claim a profile by email',
    await call('GET', `${base}/clients/${outsiderClientId}`, outsider.idToken), [403]);
  await expectStatus('assigned coach reads assigned profile',
    await call('GET', `${base}/clients/${clientId}`, coach.idToken), [200]);
  const catalogWrite = await call('POST', `${base}/settings?documentId=physicalTestCatalog`, coach.idToken,
    fields({ tests: [{ id: 'cmj', name: 'CMJ' }], updatedAt: new Date().toISOString(), updatedBy: coach.localId }));
  await expectStatus('coach writes shared physical test catalog', catalogWrite, [200]);
  await expectStatus('another coach reads shared physical test catalog',
    await call('GET', `${base}/settings/physicalTestCatalog`, otherCoach.idToken), [200]);
  await expectStatus('outsider cannot read shared physical test catalog',
    await call('GET', `${base}/settings/physicalTestCatalog`, outsider.idToken), [403]);
  await expectStatus('coach cannot read unassigned profile',
    await call('GET', `${base}/clients/${otherClientId}`, coach.idToken), [403]);
  await expectStatus('admin reads any profile',
    await call('GET', `${base}/clients/${otherClientId}`, admin.idToken), [200]);
  await expectStatus('anonymous code session cannot read a client profile',
    await call('GET', `${base}/clients/${clientId}`, anonymous.idToken), [403]);
  await expectStatus('client can write own weight history',
    await call('PATCH', `${base}/clients/${clientId}/data/weightHistory`, client.idToken, fields({ marker: 'client-write' })), [200]);
  await expectStatus('client can save own nutrition mode preference',
    await call('PATCH', `${base}/clients/${clientId}/data/nutritionPreference`, client.idToken,
      fields({ entryMode: 'voice-ai', updatedAt: new Date().toISOString() })), [200]);
  await expectStatus('client can update own nutrition questionnaire',
    await call('PATCH', `${base}/clients/${clientId}/data/nutritionProfile`, client.idToken,
      fields({ ...nutritionProfileTest, weightKg: 74.5, updatedAt: new Date().toISOString() })), [200]);
  await expectStatus('client cannot save an out-of-range nutrition profile',
    await call('PATCH', `${base}/clients/${clientId}/data/nutritionProfile`, client.idToken,
      fields({ ...nutritionProfileTest, weightKg: 401, updatedAt: new Date().toISOString() })), [403]);
  await expectStatus('legacy client can update an older nutrition profile with unspecified sex',
    await call('PATCH', `${base}/clients/${clientId}/data/nutritionProfile`, client.idToken,
      fields({ ...nutritionProfileTest, sexForEquation: 'unspecified', updatedAt: new Date().toISOString() })), [200]);
  await expectStatus('client cannot set an out-of-range physique target',
    await call('PATCH', `${base}/clients/${clientId}/data/nutritionProfile`, client.idToken,
      fields({ ...nutritionProfileTest, goalTargetWeightKg: 401, updatedAt: new Date().toISOString() })), [403]);
  await expectStatus('client cannot write another nutrition questionnaire',
    await call('PATCH', `${base}/clients/${otherClientId}/data/nutritionProfile`, client.idToken,
      fields({ ...nutritionProfileTest, weightKg: 74.5, updatedAt: new Date().toISOString() })), [403]);
  await expectStatus('client cannot change coach-controlled hierarchy',
    await call('PATCH', `${base}/clients/${clientId}/data/hierarchy`, client.idToken, fields({ marker: 'forbidden' })), [403]);
  await expectStatus('client can save a document read receipt',
    await call('PATCH', `${base}/clients/${clientId}/data/documentReads`, client.idToken,
      fields({ reads: { doc_test: new Date().toISOString() } })), [200]);
  const pushSubscription = {
    token: 'test-web-push-token',
    uid: client.localId,
    updatedAt: new Date().toISOString()
  };
  await expectStatus('client can save its own push subscription',
    await call('POST', `${base}/clients/${clientId}/notificationTokens?documentId=device_test`, client.idToken,
      fields(pushSubscription)), [200]);
  await expectStatus('another client cannot read a push subscription',
    await call('GET', `${base}/clients/${clientId}/notificationTokens/device_test`, outsider.idToken), [403]);
  await expectStatus('client cannot register a push token under another uid',
    await call('POST', `${base}/clients/${clientId}/notificationTokens?documentId=device_forged`, client.idToken,
      fields({ ...pushSubscription, uid: outsider.localId })), [403]);
  await expectStatus('client cannot save extra push subscription fields',
    await call('POST', `${base}/clients/${clientId}/notificationTokens?documentId=device_extra`, client.idToken,
      fields({ ...pushSubscription, isCoach: true })), [403]);
  await expectStatus('client can read assigned physical tests',
    await call('GET', `${base}/clients/${clientId}/data/physicalTests`, client.idToken), [200]);
  await expectStatus('client cannot change coach-controlled physical tests',
    await call('PATCH', `${base}/clients/${clientId}/data/physicalTests`, client.idToken,
      fields({ assignments: [] })), [403]);
  await expectStatus('assigned coach can publish a physical test assignment',
    await call('PATCH', `${base}/clients/${clientId}/data/physicalTests`, coach.idToken,
      fields({ assignments: [{ id: 'test_rules_cmj', name: 'Saut vertical', unit: 'cm' }] })), [200]);
  const wellnessAt = new Date().toISOString();
  const wellnessPayload = {
    entries: [{
      id: `well_${Date.now()}`, date: wellnessAt.slice(0, 10), createdAt: wellnessAt,
      session: { cycle: 1, type: 'A' }, scores: { sleep: 3, energy: 4, soreness: 2, stress: 2 },
      pain: { locations: ['knee_left', 'lower_back'], intensity: 4, note: 'Gêne après la course' },
      sharedWithCoach: true, consentVersion: 'wellness-v1'
    }],
    updatedAt: wellnessAt
  };
  await expectStatus('client shares a valid pre-session wellness check-in',
    await call('POST', `${base}/clients/${clientId}/data?documentId=wellnessCheckins`, client.idToken,
      fields(wellnessPayload)), [200]);
  await expectStatus('client cannot write wellness without explicit sharing consent',
    await call('PATCH', `${base}/clients/${clientId}/data/wellnessCheckins`, client.idToken,
      fields({ ...wellnessPayload, entries: [{ ...wellnessPayload.entries[0], sharedWithCoach: false }] })), [403]);
  await expectStatus('client cannot submit an unsupported wellness body zone',
    await call('PATCH', `${base}/clients/${clientId}/data/wellnessCheckins`, client.idToken,
      fields({ ...wellnessPayload, entries: [{ ...wellnessPayload.entries[0], pain: { ...wellnessPayload.entries[0].pain, locations: ['unknown-area'] } }] })), [403]);
  const testAssignmentId = 'test_rules_cmj';
  const testResultAt = new Date().toISOString();
  const testResultPayload = {
    assignmentId: testAssignmentId,
    entries: [{ value: 42, unit: 'cm', note: 'Test emulator', completedAt: testResultAt }],
    sharedWithCoach: true,
    updatedAt: testResultAt,
    updatedBy: client.localId
  };
  await expectStatus('client submits a result for an assigned physical test',
    await call('POST', `${base}/clients/${clientId}/data?documentId=physicalTestResult_${testAssignmentId}`, client.idToken,
      fields(testResultPayload)), [200]);
  await expectStatus('assigned coach reads the submitted test result',
    await call('GET', `${base}/clients/${clientId}/data/physicalTestResult_${testAssignmentId}`, coach.idToken), [200]);
  await expectStatus('client cannot forge a coach-entered physical test result',
    await call('PATCH', `${base}/clients/${clientId}/data/physicalTestResult_${testAssignmentId}`, client.idToken,
      fields({ ...testResultPayload, entries: [{ ...testResultPayload.entries[0], recordedBy: 'coach' }] })), [403]);
  await expectStatus('client reads own questionnaire',
    await call('GET', `${base}/clients/${clientId}/questionnaires/q1`, client.idToken), [200]);
  await expectStatus('client cannot read another client questionnaire',
    await call('GET', `${base}/clients/${otherClientId}/questionnaires/q1`, client.idToken), [403]);
  await expectStatus('client cannot edit coach questionnaire',
    await call('PATCH', `${base}/clients/${clientId}/questionnaires/q1`, client.idToken,
      fields({ title: 'Changed', description: '', dueDate: '', version: 2, createdAt: '', updatedAt: '', questions: [] })), [403]);
  await expectStatus('client cannot write outside its document read marker',
    await call('PATCH', `${base}/clients/${clientId}/data/documentReads`, client.idToken,
      fields({ reads: {}, admin: true })), [403]);
  const responsePayload = {
    answers: { q1: 'Réponse test' }, respondentUid: client.localId,
    questionnaireVersion: 1, consentAccepted: false, consentAt: '',
    submittedAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  await expectStatus('client submits own questionnaire response',
    await call('POST', `${base}/clients/${clientId}/questionnaires/q1/responses?documentId=${client.localId}`, client.idToken,
      fields(responsePayload)), [200]);
  await expectStatus('client cannot submit a response under another account',
    await call('POST', `${base}/clients/${clientId}/questionnaires/q1/responses?documentId=${outsider.localId}`, client.idToken,
      fields({ ...responsePayload, respondentUid: outsider.localId })), [403]);
  await expectStatus('sensitive questionnaire requires explicit consent',
    await call('POST', `${base}/clients/${clientId}/questionnaires/q2/responses?documentId=${client.localId}`, client.idToken,
      fields(responsePayload)), [403]);
  await expectStatus('client can submit sensitive questionnaire after consent',
    await call('POST', `${base}/clients/${clientId}/questionnaires/q2/responses?documentId=${client.localId}`, client.idToken,
      fields({ ...responsePayload, consentAccepted: true, consentAt: new Date().toISOString(), answers: { q2: 'Réponse test' } })), [200]);
  await expectStatus('assigned coach reads questionnaire response',
    await call('GET', `${base}/clients/${clientId}/questionnaires/q1/responses/${client.localId}`, coach.idToken), [200]);
  await expectStatus('assigned coach can create a client questionnaire',
    await call('POST', `${base}/clients/${clientId}/questionnaires?documentId=q3`, coach.idToken,
      fields({ title: 'Coach questionnaire', description: '', dueDate: '', sensitive: false, version: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), questions: [{ id: 'q3', label: 'Question coach', type: 'text', required: false, options: [] }] })), [200]);
  await expectStatus('assigned coach can update hierarchy',
    await call('PATCH', `${base}/clients/${clientId}/data/hierarchy`, coach.idToken, fields({ marker: 'coach-write' })), [200]);
  await expectStatus('client deletes own unread chat message',
    await call('DELETE', `${base}/clients/${clientId}/chat/client_unread`, client.idToken), [200]);
  await expectStatus('client cannot delete own read chat message',
    await call('DELETE', `${base}/clients/${clientId}/chat/client_read`, client.idToken), [403]);
  await expectStatus('client cannot delete coach chat message',
    await call('DELETE', `${base}/clients/${clientId}/chat/coach_unread`, client.idToken), [403]);
  await expectStatus('assigned coach deletes own unread chat message',
    await call('DELETE', `${base}/clients/${clientId}/chat/coach_unread`, coach.idToken), [200]);
  await expectStatus('assigned coach cannot delete own read chat message',
    await call('DELETE', `${base}/clients/${clientId}/chat/coach_read`, coach.idToken), [403]);
  await expectStatus('assigned coach cannot delete another coach unread message',
    await call('DELETE', `${base}/clients/${clientId}/chat/other_coach_unread`, coach.idToken), [403]);
  await expectStatus('assigned coach cannot delete client chat message',
    await call('DELETE', `${base}/clients/${clientId}/chat/client_read`, coach.idToken), [403]);
  await expectStatus('admin deletes any chat message, including read messages',
    await call('DELETE', `${base}/clients/${clientId}/chat/client_read`, admin.idToken), [200]);
  await expectStatus('code lookup is unavailable to anonymous sessions',
    await call('GET', `${base}/accessCodes/ABCD2345`, anonymous.idToken), [403]);

  const leadId = `tunnel_${Date.now()}_abc123`;
  const createdAt = new Date().toISOString();
  const lead = {
    name: 'Test Prospect', email: 'prospect@example.test', phone: '',
    objectiveType: 'Préparation physique', objective: 'Test', blocker: '',
    date: '2030-01-01', time: '09:00', status: 'booked', source: 'tunnel',
    ownerUid: coach.localId, createdAt
  };
  await expectStatus('public tunnel prospect uses the allowed schema',
    await call('POST', `${base}/prospects?documentId=${leadId}`, null, fields(lead)), [200]);
  await expectStatus('public tunnel appointment references its prospect',
    await call('POST', `${base}/appointments?documentId=${leadId}`, null,
      fields({ ...lead, prospectId: leadId })), [200]);
  await expectStatus('public tunnel prospect rejects unexpected fields',
    await call('POST', `${base}/prospects?documentId=${leadId}_extra`, null,
      fields({ ...lead, privateNote: 'not allowed' })), [403]);
  await expectStatus('public tunnel cannot assign a lead to another coach',
    await call('POST', `${base}/prospects?documentId=${leadId}_wrong_owner`, null,
      fields({ ...lead, ownerUid: otherCoach.localId })), [403]);
  await expectStatus('CRM owner reads own prospect',
    await call('GET', `${base}/prospects/coach_owned_prospect`, coach.idToken), [200]);
  await expectStatus('coach cannot read another coach prospect',
    await call('GET', `${base}/prospects/other_owned_prospect`, coach.idToken), [403]);
  await expectStatus('coach cannot read another coach appointment',
    await call('GET', `${base}/appointments/other_owned_appointment`, coach.idToken), [403]);
  await expectStatus('admin can read another coach prospect',
    await call('GET', `${base}/prospects/other_owned_prospect`, admin.idToken), [200]);

  const query = await call('POST', ':runQuery', coach.idToken, {
    structuredQuery: {
      from: [{ collectionId: 'clients' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'coachUid' },
          op: 'EQUAL',
          value: { stringValue: coach.localId }
        }
      }
    }
  });
  await expectStatus('coach assignment query', query, [200]);
  const returnedIds = (query.data || []).map(row => row.document?.name?.split('/').pop()).filter(Boolean);
  if (!returnedIds.includes(clientId) || returnedIds.includes(otherClientId)) {
    throw new Error('Coach assignment query returned an unexpected client set.');
  }
  console.log('Firestore rules emulator tests passed.');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
