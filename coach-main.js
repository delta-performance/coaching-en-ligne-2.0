async function loadAllData() {
  try {
    ensureCoachSelectInClientModal();
    const clientsRef = window.fdb.collection(window.db,'apps',APP_ID,'clients');
    if (isAdminUser()) {
      const snap = await window.fdb.getDocs(clientsRef);
      allClients = [];
      snap.forEach(d => allClients.push({ id:d.id, ...d.data() }));
    } else if (isCoachUser()) {
      const assignedQuery = window.fdb.where(clientsRef, 'coachUid', '==', currentUser.uid);
      const snap = await window.fdb.getDocs(assignedQuery);
      const clientsById = new Map();
      snap.forEach(d => clientsById.set(d.id, { id:d.id, ...d.data() }));
      const managedIds = currentUserAccess?.managedClientIds || currentUser.managedClientIds || [];
      await Promise.all(managedIds
        .filter(id => !clientsById.has(id))
        .map(async id => {
          try {
            const doc = await window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',id));
            if (doc.exists) clientsById.set(doc.id, { id:doc.id, ...doc.data() });
          } catch (_) {}
        }));
      allClients = [...clientsById.values()];
    } else {
      allClients = [];
    }
    if (typeof setupGlobalChatListeners === 'function') {
      setupGlobalChatListeners(allClients);
    }
    if (isAdminUser()) {
      const gsnap = await window.fdb.getDocs(window.fdb.collection(window.db,'apps',APP_ID,'groups'));
      allGroups = []; gsnap.forEach(d => allGroups.push({ id:d.id, ...d.data() }));
    } else {
      allGroups = [];
    }
    const dbsnap = await window.fdb.getDocs(window.fdb.collection(window.db,'apps',APP_ID,'exerciseDb'));
    window.exerciseDb = []; dbsnap.forEach(d => window.exerciseDb.push({ id:d.id, ...d.data() }));
    if (isAdminUser()) {
      const usnap = await window.fdb.getDocs(window.fdb.collection(window.db,'apps',APP_ID,'users'));
      coachesList = [];
      usnap.forEach(d => {
        const u = d.data() || {};
        if (u.role === 'coach' || u.role === 'admin') coachesList.push({ uid: d.id, role: u.role, name: u.displayName || d.id });
      });
    } else {
      coachesList = currentUser?.uid
        ? [{ uid: currentUser.uid, role: 'coach', name: currentUser.displayName || currentUser.name || 'Coach' }]
        : [];
    }
    renderCoachSelectOptions();
    renderClientsGrid(); populateGroupSelects(); populateTransferSelects();
    renderGroupes();
    const restoreOwner = currentUser?.uid || currentUser?.id || null;
    if (currentUser?.isCoach && window._coachLastClientRestoreOwner !== restoreOwner) {
      window._coachLastClientRestoreOwner = restoreOwner;
      try {
        const savedClientId = localStorage.getItem(`delta-last-client:${encodeURIComponent(currentUser.uid || currentUser.id || 'coach')}`);
        if (savedClientId && allClients.some(client => String(client.id) === savedClientId && canManageClient(client))) {
          window._coachLastClientId = savedClientId;
        }
      } catch (e) {}
    }
    if (typeof renderCoachToday === 'function') renderCoachToday();
  } catch(e) { console.error(e); toast('Erreur chargement','e'); }
}

function musculationWorkspaceStateKey(clientId = currentClient?.id) {
  const owner = currentUser?.uid || currentUser?.id || 'coach';
  return clientId ? `delta-musculation:${encodeURIComponent(owner)}:${encodeURIComponent(clientId)}` : null;
}

function saveMusculationWorkspaceState() {
  const key = musculationWorkspaceStateKey(window._musculationClientId || currentClient?.id);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify({
      expandedMacros: [...(window._musculationExpandedMacros || [])],
      expandedMesos: [...(window._musculationExpandedMesos || [])],
      expandedMicros: [...(window._musculationExpandedMicros || [])],
      macroId: window._hierarchy?.currentMacro ?? null,
      mesoId: window._hierarchy?.currentMeso ?? null,
      microId: window._hierarchy?.currentMicro ?? null,
      session: typeof getEdSess === 'function' ? getEdSess() : null,
      folderLevel: window._musculationFolderLevel || 'macros',
      location: !document.getElementById('musculation-editor-view')?.classList.contains('hidden')
        ? 'editor'
        : !document.getElementById('sub-muscu-suivi')?.classList.contains('hidden') ? 'suivi' : 'planif'
    }));
    if (currentUser?.isCoach && currentClient?.id) {
      localStorage.setItem(`delta-last-client:${encodeURIComponent(currentUser.uid || currentUser.id || 'coach')}`, String(currentClient.id));
    }
  } catch (e) {}
}

function readMusculationWorkspaceState(clientId) {
  const key = musculationWorkspaceStateKey(clientId);
  if (!key) return {};
  try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { return {}; }
}

function ensureCoachSelectInClientModal() {
  if (document.getElementById('nc-coach')) return;
  const container = document.querySelector('#modal-add-client .card div[style*="flex-direction:column"]');
  if (!container) return;
  const wrap = document.createElement('div');
  wrap.id = 'nc-coach-wrap';
  wrap.innerHTML = `<label style="display:block;font-size:.65rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);margin-bottom:.5rem">Coach assigné</label>
    <select id="nc-coach" class="inp"><option value="">Aucun coach</option></select>`;
  container.appendChild(wrap);
}

function renderCoachSelectOptions() {
  const sel = document.getElementById('nc-coach');
  const wrap = document.getElementById('nc-coach-wrap');
  if (!sel || !wrap) return;
  
  const admins = coachesList.filter(c => c.role === 'admin');
  const coaches = coachesList.filter(c => c.role === 'coach');
  
  let html = '<option value="">Aucun coach</option>';
  
  if (admins.length > 0) {
    html += '<optgroup label="👑 Administrateurs">';
    html += admins.map(c => `<option value="${c.uid}">${h(c.name)}</option>`).join('');
    html += '</optgroup>';
  }
  
  if (coaches.length > 0) {
    html += '<optgroup label="📋 Coachs">';
    html += coaches.map(c => `<option value="${c.uid}">${h(c.name)}</option>`).join('');
    html += '</optgroup>';
  }
  
  sel.innerHTML = html;
  if (isCoachUser()) {
    wrap.style.display = 'none';
    sel.value = currentUser.uid;
  } else {
    wrap.style.display = '';
  }
}

// ── CLIENTS GRID ──────────────────────────────────────
const COACH_FOLLOWUP_DAYS = [
  { value: 1, label: 'Lun', full: 'Lundi' },
  { value: 2, label: 'Mar', full: 'Mardi' },
  { value: 3, label: 'Mer', full: 'Mercredi' },
  { value: 4, label: 'Jeu', full: 'Jeudi' },
  { value: 5, label: 'Ven', full: 'Vendredi' },
  { value: 6, label: 'Sam', full: 'Samedi' },
  { value: 0, label: 'Dim', full: 'Dimanche' }
];

function renderClientsGrid() {
  const g = document.getElementById('clients-grid'); if (!g) return;
  const filterGroup = document.getElementById('filter-group').value;
  const showArchived = document.getElementById('show-archived').checked;
  const search = (document.getElementById('client-search')?.value || '').trim().toLocaleLowerCase('fr');
  const sort = document.getElementById('client-sort')?.value || 'name';
  const base = getVisibleClients();
  let list = base.filter(c => {
    if (!showArchived && c.archived) return false;
    if (filterGroup && c.group !== filterGroup) return false;
    if (search && ![c.name, c.email, c.phone, c.objectif, c.code]
      .some(value => String(value || '').toLocaleLowerCase('fr').includes(search))) return false;
    return true;
  });
  list.sort((a, b) => sort === 'newest'
    ? String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    : String(a.name || a.code || '').localeCompare(String(b.name || b.code || ''), 'fr', { sensitivity: 'base' }));
  if (!list.length) { g.innerHTML = '<p style="color:var(--muted);font-style:italic">Aucun client.</p>'; return; }
  g.innerHTML = list.map(c => `
    <div class="card-hover" onclick="openClientFiche('${c.id}')" style="${c.archived?'opacity:.6':''}">
      <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1rem">
        <div style="width:3rem;height:3rem;border-radius:1rem;background:linear-gradient(135deg,var(--brand),var(--brand2));display:flex;align-items:center;justify-content:center;font-family:'Barlow Condensed',sans-serif;font-size:1.4rem;font-weight:900;font-style:italic;color:white;flex-shrink:0">${((c.name||c.code||'?')[0]).toUpperCase()}</div>
        <div style="flex:1;min-width:0">
          <div style="font-family:'Barlow Condensed',sans-serif;font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${h(c.name||'—')}</div>
          <div style="font-size:.65rem;font-family:'Barlow Condensed',sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;letter-spacing:.1em;color:var(--gold)">CODE: ${h(c.code||'—')}</div>
        </div>
      </div>
      ${c.group?`<span class="badge badge-group" style="margin-bottom:.75rem;display:inline-block">${h(allGroups.find(g=>g.id===c.group)?.name||c.group)}</span>`:''}
      ${c.archived?`<span class="badge badge-archived" style="margin-bottom:.75rem;display:inline-block;margin-left:.5rem">Archivé</span>`:''}
      ${c.onboardingStatus==='invite-pending'?`<span class="badge" style="margin-bottom:.75rem;display:inline-block;margin-left:.5rem;color:var(--orange)">Invitation à renvoyer</span>`:''}
      ${c.objectif?`<p style="font-size:.75rem;color:var(--muted);font-style:italic;margin-bottom:.875rem">${h(c.objectif)}</p>`:''}
      <div style="display:flex;align-items:center;gap:.5rem;margin:.5rem 0" onclick="event.stopPropagation()">
        <span style="font-size:.7rem;color:var(--muted)">Suivi</span>
        <select class="inp" style="width:auto;padding:.35rem .55rem;font-size:.72rem" onchange="updateClientCoachStatus('${c.id}',this.value)">
          <option value="active"${(c.coachStatus || 'active') === 'active' ? ' selected' : ''}>Actif</option>
          <option value="followup"${c.coachStatus === 'followup' ? ' selected' : ''}>À relancer</option>
          <option value="paused"${c.coachStatus === 'paused' ? ' selected' : ''}>En pause</option>
        </select>
      </div>
      <details style="margin:.45rem 0" onclick="event.stopPropagation()">
        <summary style="cursor:pointer;color:var(--muted);font-size:.72rem">Jours de suivi : ${(Array.isArray(c.followUpDays) ? c.followUpDays : []).map(day => COACH_FOLLOWUP_DAYS.find(item => item.value === day)?.label).filter(Boolean).join(', ') || 'à planifier'}</summary>
        <div style="display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.5rem" onclick="event.stopPropagation()">
          ${COACH_FOLLOWUP_DAYS.map(day => {
            const selected = (Array.isArray(c.followUpDays) ? c.followUpDays : []).includes(day.value);
            return `<button type="button" class="btn btn-sm ${selected ? 'btn-gold' : 'btn-ghost'}" aria-pressed="${selected}" title="${day.full}" onclick="toggleClientFollowUpDay('${c.id}',${day.value})">${day.label}</button>`;
          }).join('')}
        </div>
      </details>
      ${isAdminUser() || c.onboardingStatus==='invite-pending' ? `<div style="display:flex;justify-content:flex-end;gap:.5rem" onclick="event.stopPropagation()">
        ${c.onboardingStatus==='invite-pending'?`<button class="btn btn-gold btn-sm" onclick="resendClientInvite('${c.id}')">Renvoyer l’invitation</button>`:''}
        ${isAdminUser()?`<button class="btn btn-ghost btn-sm" onclick="toggleArchiveClient('${c.id}')">${c.archived?'Désarchiver':'Archiver'}</button>
        <button class="btn btn-danger btn-sm" onclick="deleteClient('${c.id}')">Suppr.</button>`:''}
      </div>` : ''}
    </div>`).join('');
}

async function toggleClientFollowUpDay(clientId, day) {
  const client = allClients.find(item => item.id === clientId);
  if (!client || !canManageClient(client) || !COACH_FOLLOWUP_DAYS.some(item => item.value === day)) return;
  const previous = Array.isArray(client.followUpDays) ? [...client.followUpDays] : [];
  const next = previous.includes(day) ? previous.filter(value => value !== day) : [...previous, day];
  client.followUpDays = next.sort((a, b) => {
    const order = COACH_FOLLOWUP_DAYS.map(item => item.value);
    return order.indexOf(a) - order.indexOf(b);
  });
  try {
    await window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId).set({
      followUpDays: client.followUpDays,
      followUpScheduleUpdatedAt: new Date().toISOString()
    }, { merge: true });
    renderClientsGrid();
    if (typeof renderCoachToday === 'function') renderCoachToday();
  } catch (error) {
    client.followUpDays = previous;
    console.error(error);
    toast('Impossible d’enregistrer les jours de suivi.', 'e');
    renderClientsGrid();
  }
}

async function markClientFollowUpDone(clientId) {
  const client = allClients.find(item => item.id === clientId);
  if (!client || !canManageClient(client)) return;
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const previousDate = client.coachLastFollowUpDate;
  const previousAt = client.coachLastFollowUpAt;
  client.coachLastFollowUpDate = today;
  client.coachLastFollowUpAt = date.toISOString();
  try {
    await window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId).set({
      coachLastFollowUpDate: today,
      coachLastFollowUpAt: client.coachLastFollowUpAt
    }, { merge: true });
    if (typeof renderCoachToday === 'function') renderCoachToday();
    toast(`Suivi de ${h(client.name || client.code)} noté pour aujourd’hui.`, 's');
  } catch (error) {
    client.coachLastFollowUpDate = previousDate;
    client.coachLastFollowUpAt = previousAt;
    console.error(error);
    toast('Impossible d’enregistrer ce suivi.', 'e');
  }
}

async function openClientFiche(clientId) {
  const c = allClients.find(x => x.id === clientId); if (!c || !canManageClient(c)) return;
  currentClient = c;
  try {
    localStorage.setItem(`delta-last-client:${encodeURIComponent(currentUser?.uid || currentUser?.id || 'coach')}`, String(clientId));
  } catch (e) {}
  document.getElementById('fiche-client-name').innerText = c.name||c.code;
  document.getElementById('fiche-client-code').innerText = 'CODE: '+(c.code||'—');
  document.getElementById('ctab-fiche').style.display = '';
  switchCoachTab('fiche');
  await loadClientData(clientId);
  await Promise.all([loadClientPR(), loadClientDocuments(), loadWeightHistory()]);
  
  rebuildEditorSelects();
  const savedWorkspace = readMusculationWorkspaceState(clientId);
  const isSameWorkspace = String(window._musculationClientId) === String(clientId);
  if (isSameWorkspace && savedWorkspace.location === 'suivi') switchSubTab('muscu-suivi');
  else if (isSameWorkspace && savedWorkspace.location === 'editor' &&
      !document.getElementById('musculation-editor-view')?.classList.contains('hidden')) {
    openMusculationSession(savedWorkspace.microId, savedWorkspace.session, savedWorkspace.macroId, savedWorkspace.mesoId);
  } else switchSubTab('musculation');
  
  // Afficher le bouton de chat flottant pour ce client
  if (typeof showCoachChatButton === 'function') showCoachChatButton(clientId);
}

async function resendClientInvite(clientId) {
  const client = allClients.find(item => item.id === clientId);
  if (!client || !canManageClient(client) || !client.email) {
    toast('Adresse email client introuvable.', 'w');
    return;
  }
  const sent = await sendClientSetupEmail(client.email);
  if (!sent) {
    toast(`Impossible d’envoyer l’email à ${h(client.email)}.`, 'e');
    return;
  }
  const inviteSentAt = new Date().toISOString();
  client.onboardingStatus = 'invited';
  client.inviteSentAt = inviteSentAt;
  try {
    await window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId).set({
      onboardingStatus: 'invited',
      inviteSentAt
    }, { merge: true });
    renderClientsGrid();
    toast(`Lien de création du mot de passe envoyé à ${h(client.email)}.`, 's');
  } catch (e) {
    console.error(e);
    toast('Email envoyé, mais statut non actualisé. Actualise les clients.', 'w');
  }
}

async function updateClientCoachStatus(clientId, status) {
  const allowed = ['active', 'followup', 'paused'];
  if (!allowed.includes(status)) return;
  const client = allClients.find(item => item.id === clientId);
  if (!client || !canManageClient(client)) return;
  const previous = client.coachStatus || 'active';
  client.coachStatus = status;
  try {
    await window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId).set({
      coachStatus: status,
      coachStatusUpdatedAt: new Date().toISOString()
    }, { merge: true });
    if (typeof renderCoachToday === 'function') renderCoachToday();
  } catch (e) {
    client.coachStatus = previous;
    console.error(e);
    toast('Impossible de modifier le statut de suivi.', 'e');
    renderClientsGrid();
  }
}

async function toggleArchiveClient(clientId) {
  if (!isAdminUser()) { toast('Action reservee a l admin', 'w'); return; }
  const c = allClients.find(x => x.id === clientId); if (!c) return;
  c.archived = !c.archived;
  await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId), c);
  toast(c.archived?'Client archivé':'Client désarchivé', c.archived?'w':'s');
  renderClientsGrid();
}

let _delClientPending = null;
async function deleteClient(clientId) {
  if (!isAdminUser()) { toast('Action reservee a l admin', 'w'); return; }
  if (_delClientPending !== clientId) { _delClientPending = clientId; setTimeout(()=>_delClientPending=null, 3000); toast('Cliquez encore pour confirmer','w',3000); return; }
  _delClientPending = null;
  
  try {
    // Supprimer toutes les collections de données du client
    const clientRef = window.fdb.collection(window.db,'apps',APP_ID,'clients',clientId);
    const client = allClients.find(c => c.id === clientId);
    
    const deletePromises = [];
    const subCollections = ['logs', 'chat', 'nutritionEntries', 'photos', 'data', 'documents'];
    for (const subCol of subCollections) {
      const subSnap = await window.fdb.getDocs(clientRef.collection(subCol));
      deletePromises.push(...subSnap.docs.map(doc => window.fdb.deleteDoc(doc.ref)));
    }
    await Promise.all(deletePromises);
    if (client?.code) {
      await window.fdb.deleteDoc(window.fdb.doc(window.db,'apps',APP_ID,'accessCodes',client.code));
    }
    
    // Supprimer le document client principal
    await window.fdb.deleteDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId));
    
    // Si le client a un compte Firebase Auth, le supprimer aussi
    if (client?.authUid && isAdminUser()) {
      try {
        const sec = window.getSecondaryAuth();
        await sec.deleteUser(client.authUid);
        await sec.signOut();
      } catch (e) {
        console.warn('Impossible de supprimer le compte Firebase Auth:', e);
      }
    }
    
    allClients = allClients.filter(c => c.id !== clientId);
    toast('Client et toutes ses données supprimés','i'); 
    renderClientsGrid(); 
    populateTransferSelects();
  } catch (e) {
    console.error('Erreur suppression client:', e);
    toast('Erreur lors de la suppression','e');
  }
}

function generateClientAccessCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const values = new Uint8Array(12);
  crypto.getRandomValues(values);
  return Array.from(values, value => alphabet[value & 31]).join('');
}

async function createClient() {
  if (!currentUser || !currentUser.isCoach) return;
  const name = document.getElementById('nc-prenom').value.trim();
  const email = document.getElementById('nc-email')?.value.trim().toLowerCase() || '';
  const password = generateClientPassword();
  const code = document.getElementById('nc-code').value.trim().toUpperCase() || generateClientAccessCode();
  const objectif = document.getElementById('nc-objectif').value.trim();
  const phone = document.getElementById('nc-phone')?.value.trim() || '';
  const group = document.getElementById('nc-group').value;
  const selectedCoachUid = document.getElementById('nc-coach')?.value || '';
  
  if (!name || !email) { toast('Nom et email requis','w'); return; }
  if (!/^[A-Z0-9]{8,32}$/.test(code)) { toast('Le code doit contenir 8 à 32 lettres ou chiffres','w'); return; }
  if (code && allClients.find(c => c.code === code)) { toast('Code déjà utilisé','w'); return; }
  if (allClients.find(c => String(c.email || '').toLowerCase() === email)) { toast('Email déjà utilisé','w'); return; }
  
  const newId = 'client_'+Date.now();
  const coachUid = isCoachUser() ? currentUser.uid : selectedCoachUid;
  let authUid;
  try {
    authUid = await createClientAuthAccount(email, password);
  } catch (e) {
    toast(e.code === 'auth/email-already-in-use' ? 'Cet email existe déjà dans Firebase' : (e.message || 'Impossible de créer le compte client'), 'e');
    return;
  }
  const clientPayload = {
    name, email, authUid,
    phone,
    code,
    objectif,
    group,
    coachUid, 
    archived:false,
    coachStatus:'active',
    onboardingStatus:'invite-pending',
    createdAt:new Date().toISOString()
  };
  
  try {
    const clientRef = window.fdb.doc(window.db,'apps',APP_ID,'clients',newId);
    const codeRef = window.fdb.doc(window.db,'apps',APP_ID,'accessCodes',code);
    await window.db.runTransaction(async transaction => {
      const existingCode = await transaction.get(codeRef);
      if (existingCode.exists) throw new Error('Code déjà utilisé');
      transaction.set(codeRef, { clientId: newId, createdAt: clientPayload.createdAt });
      transaction.set(clientRef, clientPayload);
    });
  } catch (error) {
    console.error('Erreur création du profil client.', error);
    try { await deleteSecondaryAuthAccount(email, password); } catch (_) {}
    toast(error.message || 'Impossible de créer le profil client.', 'e');
    return;
  }
  
  // Crée automatiquement Cycle 1 sans séance
  const initProg = [{
    id: 1, focus: 'Cycle 1', sessions_active: [],
    sessions: {
      A: { rest:'45s', tours:'3', mode:'circuit', comment:'', exercises:[] },
      B: { rest:'45s', tours:'3', mode:'circuit', comment:'', exercises:[] },
      C: { rest:'45s', tours:'3', mode:'circuit', comment:'', exercises:[] },
      D: { rest:'45s', tours:'3', mode:'circuit', comment:'', exercises:[] }
    }
  }];
  
  // Créer la hiérarchie pour le nouveau client
  const initHierarchy = {
    macros: [{
      id: 1,
      name: "MacroCycle 1",
      focus: "",
      archived: false,
      mesos: [{
        id: 1,
        name: "MesoCycle 1",
        focus: "",
        archived: false,
        micros: [{
          id: 1,
          focus: "Cycle 1",
          sessions: initProg[0].sessions,
          sessions_active: [],
          archived: false
        }]
      }]
    }]
  };
  
  await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',newId,'data','hierarchy'), initHierarchy);
  await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',newId,'data','unlock'), { unlocked: ['1-1-1'], archived: [] });
  const invitationSent = await sendClientSetupEmail(email);
  const onboardingStatus = invitationSent ? 'invited' : 'invite-pending';
  await window.fdb.doc(window.db,'apps',APP_ID,'clients',newId).set({
    onboardingStatus,
    ...(invitationSent ? { inviteSentAt: new Date().toISOString() } : {})
  }, { merge: true });
  
  closeModal('modal-add-client');
  ['nc-prenom','nc-email','nc-phone','nc-code','nc-objectif'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  toast(invitationSent
    ? `${h(name)} créé·e : email d’activation envoyé à ${h(email)}. Code : ${h(code)}`
    : `${h(name)} créé·e, mais l’email d’activation n’a pas pu être envoyé. Renvoie le lien à ${h(email)} depuis sa fiche.`,
  invitationSent ? 's' : 'w', 10000);
  if (typeof crmAfterClientCreated === 'function') crmAfterClientCreated(email, newId);
  await loadAllData();
}

// ── GROUPES ───────────────────────────────────────────

async function toggleArchiveClient(clientId) {
  if (!isAdminUser()) { toast('Action reservee a l admin', 'w'); return; }
  const c = allClients.find(x => x.id === clientId); if (!c) return;
  const updated = { ...c, archived: !c.archived };
  await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId), updated);
  const idx = allClients.findIndex(x => x.id === clientId);
  if (idx !== -1) allClients[idx] = updated;
  if (currentClient?.id === clientId) currentClient = updated;
  toast(updated.archived ? 'Client archivé' : 'Client désarchivé', 'i');
  renderClientProfile();
  renderClientsGrid();
}
function populateGroupSelects() {
  const opts = allGroups.map(g => `<option value="${g.id}">${h(g.name)}</option>`).join('');
  ['filter-group','nc-group'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    const base = id==='filter-group' ? '<option value="">Tous les groupes</option>' : '<option value="">Aucun groupe</option>';
    el.innerHTML = base + opts;
  });
}

function renderGroupes() {
  const el = document.getElementById('groupes-list'); if (!el) return;
  if (!allGroups.length) { el.innerHTML = '<p style="color:var(--muted);font-style:italic">Aucun groupe créé.</p>'; return; }
  const groupClients = getVisibleClients();
  const activeCoaches = coachesList.filter(c => !c.archived);
  
  el.innerHTML = allGroups.map(g => {
    const members = groupClients.filter(c => c.group === g.id && !c.archived);
    const membersWithoutCoach = members.filter(c => !c.coachUid);
    
    return `<div class="card" style="padding:1.5rem">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;margin-bottom:1rem;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <h4 style="font-size:1.5rem;font-weight:900;font-style:italic;text-transform:uppercase">${h(g.name)}</h4>
          <p style="font-size:.75rem;color:var(--muted);margin-top:.25rem">${members.length} client(s)${membersWithoutCoach > 0 ? ` · <span style="color:var(--danger)">${membersWithoutCoach} sans coach</span>` : ''}</p>
        </div>
        <div style="display:flex;gap:.5rem;flex-wrap:wrap">
          ${members.length > 0 && isAdminUser() ? `
            <button class="btn btn-primary btn-sm" onclick="openAssignGroupCoachModal('${g.id}', '${h(g.name)}')">➕ Assigner coach</button>
          ` : ''}
          <button class="btn btn-danger btn-sm" onclick="deleteGroup('${g.id}')">Supprimer</button>
        </div>
      </div>
      
      ${members.length > 0 ? `
        <div style="display:flex;flex-direction:column;gap:.5rem">
          ${members.map(c => {
            const coach = activeCoaches.find(co => co.uid === c.coachUid);
            return `<div style="display:flex;justify-content:space-between;align-items:center;padding:.5rem .75rem;background:var(--surface);border-radius:.375rem">
              <div style="display:flex;align-items:center;gap:.5rem;cursor:pointer;flex:1;min-width:0" onclick="openClientFiche('${c.id}')">
                <span class="badge" style="background:var(--card);color:var(--text);border:1px solid var(--border);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px">${h(c.name||c.code)}</span>
              </div>
              <div style="display:flex;align-items:center;gap:.5rem">
                ${coach ? `
                  <span style="font-size:.7rem;color:var(--gold);white-space:nowrap">👤 ${h(coach.name)}</span>
                ` : `<span style="font-size:.7rem;color:var(--danger);white-space:nowrap">👤 Sans coach</span>`}
                ${isAdminUser() ? `
                  <button onclick="event.stopPropagation();openAssignSingleClientModal('${c.id}', '${h(c.name || c.code)}')" class="btn btn-ghost btn-sm" style="padding:.2rem .4rem;font-size:.65rem">➕</button>
                ` : ''}
              </div>
            </div>`;
          }).join('')}
        </div>
      ` : '<p style="font-size:.75rem;color:var(--muted);font-style:italic">Aucun membre actif.</p>'}
    </div>`;
  }).join('');
}

// ── ASSIGNATION COACH AUX GROUPES ─────────────────────────

function openAssignGroupCoachModal(groupId, groupName) {
  const groupClients = allClients.filter(c => c.group === groupId && !c.archived);
  const clientsWithoutCoach = groupClients.filter(c => !c.coachUid);
  const activeCoaches = coachesList.filter(c => !c.archived);
  
  if (groupClients.length === 0) { toast('Aucun client dans ce groupe', 'w'); return; }
  if (activeCoaches.length === 0) { toast('Aucun coach disponible', 'w'); return; }
  
  const modalHtml = `
    <div id="modal-assign-group-coach" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:500px;width:90%;max-height:85vh;overflow-y:auto;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
          <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">➕ Assigner coach à ${h(groupName)}</h3>
          <button onclick="document.getElementById('modal-assign-group-coach').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
        </div>
        
        <div style="background:var(--surface);padding:1rem;border-radius:.75rem;margin-bottom:1.5rem">
          <p style="font-size:.8rem;color:var(--muted);margin-bottom:.5rem"><strong>${groupClients.length}</strong> client(s) dans ce groupe</p>
          ${clientsWithoutCoach.length > 0 ? `<p style="font-size:.8rem;color:var(--danger)"><strong>${clientsWithoutCoach.length}</strong> sans coach</p>` : ''}
        </div>
        
        <div style="margin-bottom:1.5rem">
          <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Coach à assigner</label>
          <div style="display:flex;flex-direction:column;gap:.5rem">
            ${activeCoaches.map(c => `
              <button onclick="confirmAssignGroupCoach('${groupId}', '${c.uid}', '${h(c.name || c.uid)}')" 
                      class="btn btn-ghost" style="justify-content:flex-start;text-align:left;padding:1rem">
                <div style="display:flex;align-items:center;gap:.75rem">
                  <div style="width:32px;height:32px;border-radius:50%;background:${c.role === 'admin' ? 'var(--danger)' : 'var(--gold)'};display:flex;align-items:center;justify-content:center;font-size:.9rem;font-weight:900;color:#1a0900">
                    ${(c.name || 'C').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif">${h(c.name || c.uid)}${c.role === 'admin' ? ' <span style="color:var(--danger)">(Admin)</span>' : ''}</div>
                    <div style="font-size:.65rem;color:var(--muted)">${allClients.filter(cl => cl.coachUid === c.uid && !cl.archived).length} clients assignés</div>
                  </div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
        
        <div style="background:rgba(239,68,68,0.05);border:1px solid rgba(239,68,68,0.2);padding:1rem;border-radius:.75rem;margin-bottom:1.5rem">
          <p style="font-size:.75rem;color:var(--muted)">⚠️ Cela assignera le coach à <strong>tous les clients</strong> de ce groupe, y compris ceux qui ont déjà un coach.</p>
        </div>
        
        <button onclick="document.getElementById('modal-assign-group-coach').remove()" class="btn" style="width:100%">Annuler</button>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-assign-group-coach');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmAssignGroupCoach(groupId, coachUid, coachName) {
  const groupClients = allClients.filter(c => c.group === groupId && !c.archived);
  
  try {
    let assigned = 0;
    for (const client of groupClients) {
      client.coachUid = coachUid;
      await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
      assigned++;
    }
    
    toast(`${assigned} client(s) du groupe assigné(s) à ${coachName}`, 's');
    document.getElementById('modal-assign-group-coach').remove();
    renderGroupes();
    renderClientsGrid();
    renderCoachsList();
  } catch(e) {
    console.error('Erreur assignation groupe:', e);
    toast('Erreur lors de l\'assignation', 'e');
  }
}

async function createGroup() {
  if (!isAdminUser()) { toast('Action reservee a l admin', 'w'); return; }
  const name = document.getElementById('new-group-name').value.trim();
  if (!name) { toast('Nom requis','w'); return; }
  const newId = 'group_'+Date.now();
  await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'groups',newId), { name, createdAt:new Date().toISOString() });
  closeModal('modal-add-group');
  document.getElementById('new-group-name').value = '';
  toast('Groupe "'+name+'" créé !','s'); await loadAllData();
}

async function deleteGroup(groupId) {
  if (!isAdminUser()) { toast('Action reservee a l admin', 'w'); return; }
  await window.fdb.deleteDoc(window.fdb.doc(window.db,'apps',APP_ID,'groups',groupId));
  const affected = allClients.filter(c => c.group === groupId);
  for (const c of affected) { c.group = ''; await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',c.id), c); }
  toast('Groupe supprimé (clients conservés)','i'); await loadAllData();
}

// ── TABS ──────────────────────────────────────────────
// Fonction manquante isAdminUser
function isAdminUser() {
  return currentUser && (currentUser.role === 'admin' || currentUser.role === 'administrateur');
}

// Version simple de renderAllMessages au cas où chat.js ne se charge pas
async function renderAllMessages() {
  console.log('>>> renderAllMessages (backup) CALLED');
  
  // Ne forcer l'affichage que si le bouton Messages est actif
  const messagesBtn = document.getElementById('ctab-messages');
  const isMessagesActive = messagesBtn && messagesBtn.classList.contains('on');
  
  if (!isMessagesActive) {
    console.log('>>> Messages tab not active, skipping render');
    return;
  }
  
  // Forcer l'affichage du tab messages seulement si on est sur l'onglet Messages
  const messagesTab = document.getElementById('coach-messages');
  if (messagesTab && messagesTab.classList.contains('hidden')) {
    messagesTab.classList.remove('hidden');
    console.log('>>> Forced coach-messages visible');
  }
  
  const container = document.getElementById('messages-list');
  if (!container) {
    console.error('messages-list introuvable');
    return;
  }
  
  try {
    // Charger les clients depuis Firestore
    const clientsRef = window.fdb.collection(window.db, 'apps', APP_ID, 'clients');
    const clientsSnap = await window.fdb.getDocs(clientsRef);
    
    const clients = [];
    clientsSnap.forEach(doc => {
      const c = { id: doc.id, ...doc.data() };
      if (!c.archived) clients.push(c);
    });
    
    if (clients.length === 0) {
      container.innerHTML = '<p style="color:var(--muted);text-align:center;padding:2rem">Aucun client trouvé.</p>';
      return;
    }
    
    // Afficher les clients
    const html = clients.map(client => `
      <div onclick="openClientChatFromMessages('${client.id}')" 
           style="display:flex;align-items:center;gap:1rem;padding:1rem;background:var(--card);border:1px solid var(--border);border-radius:1rem;cursor:pointer;margin-bottom:.5rem;">
        <div style="width:3rem;height:3rem;border-radius:50%;background:var(--brand);display:flex;align-items:center;justify-content:center;font-size:1.25rem;font-weight:900;color:white;">
          ${(client.name || client.code || '?')[0].toUpperCase()}
        </div>
        <div style="flex:1">
          <div style="font-weight:900;font-size:1rem;text-transform:uppercase">${client.name || client.code}</div>
          <p style="font-size:.85rem;color:var(--muted);margin:0;">Cliquez pour ouvrir le chat</p>
        </div>
      </div>
    `).join('');
    
    container.innerHTML = html;
    console.log('>>> Messages rendered -', clients.length, 'clients');
    
  } catch (e) {
    console.error('>>> ERROR:', e);
    container.innerHTML = `<p style="color:var(--danger);text-align:center;padding:2rem">Erreur: ${e.message}</p>`;
  }
}

function switchCoachTab(tab) {
  console.log('>>> switchCoachTab called with:', tab);
  if (['clients', 'tests'].includes(tab) && _editorDirty) {
    _confirmLeaveEditor(() => switchCoachTab(tab));
    return;
  }
  
  console.log('>>> Step 1: Checking admin');
  if (!isAdminUser() && ['groupes','transfer','database','coachs','baseprograms'].includes(tab)) {
    console.log('>>> Redirecting to clients (not admin)');
    tab = 'clients';
  }
  
  console.log('>>> Step 2: Toggling tabs');
  ['today','clients','tests','fiche','groupes','transfer','database','coachs','baseprograms','crm','messages'].forEach(t => {
    const el = document.getElementById('coach-'+t); 
    if (el) {
      el.classList.toggle('hidden', t!==tab);
      console.log('>>> Toggled', t, 'hidden:', t!==tab);
    }
    const btn = document.getElementById('ctab-'+t); 
    if (btn) {
      btn.className = 'tab-pill '+(t===tab?'on':'off');
      console.log('>>> Set button', t, 'class:', btn.className);
    }
  });
  
  console.log('>>> Step 3: Running tab-specific functions');
  if (tab === 'today' && typeof renderCoachToday === 'function') renderCoachToday();
  if (tab==='crm' && typeof crmLoad === 'function') {
    crmLoad();
    openCrmTab('prospects');
  }
  if (tab==='transfer') {
    console.log('>>> Calling populateTransferSelects');
    populateTransferSelects();
  }
  if (tab==='coachs') {
    console.log('>>> Calling renderCoachsList');
    renderCoachsList();
  }
  if (tab==='database') {
    console.log('>>> Calling database functions');
    updateDbFilterDropdowns(); 
    renderDatabase(); 
  }
  if (tab==='baseprograms' && typeof loadBasePrograms === 'function') {
    console.log('>>> Calling loadBasePrograms');
    loadBasePrograms();
  }
  if (tab==='tests' && typeof renderCoachTestsDashboard === 'function') {
    renderCoachTestsDashboard();
  }
  
  // Cacher la bulle de chat quand on quitte la fiche client
  if (tab==='clients' && typeof hideCoachChatButton === 'function') {
    console.log('>>> Hiding coach chat button');
    hideCoachChatButton();
  }
  
  if (tab==='messages') {
    console.log('>>> Messages tab selected, renderAllMessages exists:', typeof renderAllMessages);
    if (typeof renderAllMessages === 'function') {
      console.log('>>> Scheduling renderAllMessages with delay');
      setTimeout(() => renderAllMessages(), 50);
    } else {
      console.error('>>> renderAllMessages does not exist!');
    }
  }
  
  console.log('>>> switchCoachTab completed');
}

let _editorDirty = false;
let _pendingCallback = null;

function markEditorDirty() { _editorDirty = true; }
function clearEditorDirty() { _editorDirty = false; }

function _confirmLeaveEditor(callback) {
  if (!_editorDirty) { callback(); return; }
  _pendingCallback = callback;
  
  const modalHtml = `
    <div id="modal-confirm-leave" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:450px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 40px rgba(0,0,0,0.3);border:1px solid var(--border)">
        <div style="display:flex;align-items:center;justify-content:center;margin-bottom:1.5rem">
          <div style="width:60px;height:60px;border-radius:50%;background:rgba(240,165,0,0.1);display:flex;align-items:center;justify-content:center;font-size:2rem">⚠️</div>
        </div>
        
        <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase;text-align:center;margin-bottom:1rem">Modifications non enregistrées</h3>
        <p style="color:var(--muted);text-align:center;margin-bottom:1.5rem;font-size:.9rem">Vous avez des modifications dans l'éditeur de séance. Que souhaitez-vous faire ?</p>
        
        <div style="display:flex;flex-direction:column;gap:.75rem">
          <button onclick="_saveAndLeaveEditor()" class="btn btn-primary" style="padding:1rem;display:flex;align-items:center;justify-content:center;gap:.5rem">
            💾 Enregistrer et quitter
          </button>
          <button onclick="_leaveWithoutSaving()" class="btn btn-warning" style="padding:1rem;display:flex;align-items:center;justify-content:center;gap:.5rem;background:rgba(239,68,68,0.1);color:var(--danger);border-color:rgba(239,68,68,0.3)">
            ⚠️ Quitter sans enregistrer
          </button>
          <button onclick="_cancelLeaveEditor()" class="btn btn-ghost" style="padding:1rem">
            ❌ Rester dans l'éditeur
          </button>
        </div>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-confirm-leave');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function _saveAndLeaveEditor() {
  // Sauvegarder puis quitter
  document.getElementById('modal-confirm-leave').remove();
  try {
    await saveFullSession();
    _editorDirty = false;
    if (_pendingCallback) {
      _pendingCallback();
      _pendingCallback = null;
    }
  } catch(e) {
    console.error('Erreur sauvegarde:', e);
    toast('Erreur lors de la sauvegarde', 'e');
  }
}

function _leaveWithoutSaving() {
  document.getElementById('modal-confirm-leave').remove();
  _editorDirty = false;
  if (_pendingCallback) {
    _pendingCallback();
    _pendingCallback = null;
  }
}

function _cancelLeaveEditor() {
  document.getElementById('modal-confirm-leave').remove();
  _pendingCallback = null;
}

function switchSubTab(tab) {
  const isProgramTab = tab === 'musculation' || tab === 'energetique';
  const musculationView = document.getElementById('sub-musculation');
  const editorView = document.getElementById('musculation-editor-view');
  if (isProgramTab && musculationView && !musculationView.classList.contains('hidden') &&
      window._programDiscipline === tab &&
      window._musculationClientId === currentClient?.id && editorView && !editorView.classList.contains('hidden')) {
    closeMusculationEditor();
    return;
  }
  if (tab === 'cycles') { toggleMusculationCycles(true); return; }
  if (tab === 'visu') { openClientAppPreview(); return; }
  if (tab === 'editor') {
    openMusculationSession(getEdCycleId(), getEdSess(), window._hierarchy?.currentMacro, window._hierarchy?.currentMeso);
    return;
  }
  if (['records','progression','logs'].includes(tab)) {
    const openTracking = () => {
      _doSwitchSubTab('muscu-suivi');
      openMusculationPerformance(tab);
    };
    if (_editorDirty) _confirmLeaveEditor(openTracking);
    else openTracking();
    return;
  }
  if (tab !== 'editor' && tab !== 'musculation' && _editorDirty) { _confirmLeaveEditor(() => _doSwitchSubTab(tab)); return; }
  _doSwitchSubTab(tab);
}

function _doSwitchSubTab(tab) {
  if (['cycles','editor','visu'].includes(tab)) tab = 'musculation';
  if (['records','progression','logs'].includes(tab)) tab = 'muscu-suivi';
  const programDiscipline = tab === 'energetique' ? 'energetique' : 'musculation';
  if (window._musculationClientId && !window._restoringMusculationLocation) saveMusculationWorkspaceState();
  const musculationView = document.getElementById('sub-musculation');
  if ((tab === 'musculation' || tab === 'energetique') && musculationView &&
      !musculationView.classList.contains('hidden') && window._musculationClientId === currentClient?.id &&
      window._programDiscipline === programDiscipline) return;
  window._programDiscipline = programDiscipline;
  ['musculation','muscu-suivi','profile','insights','tests','documents','nutrition','chat'].forEach(t => {
    const el = document.getElementById('sub-'+t); if (!el) return;
    el.classList.toggle('hidden', t === 'musculation' ? !['musculation','energetique'].includes(tab) : t !== tab);
    const btn = document.getElementById('stab-'+t);
    if (btn) btn.className = 'sub-tab-pill '+(t===tab?'on':'off');
  });
  const energeticTab = document.getElementById('stab-energetique');
  if (energeticTab) energeticTab.className = 'sub-tab-pill '+(tab==='energetique'?'on':'off');
  const title = document.getElementById('program-discipline-title');
  const eyebrow = document.getElementById('program-discipline-eyebrow');
  const planifTitle = document.getElementById('program-planif-title');
  const planifEyebrow = document.getElementById('program-planif-eyebrow');
  const planifDescription = document.getElementById('program-planif-description');
  const isEnergetic = programDiscipline === 'energetique';
  if (title) title.textContent = isEnergetic ? 'Énergétique' : 'Musculation';
  if (eyebrow) eyebrow.textContent = isEnergetic ? 'PLANIFICATION · ÉNERGÉTIQUE' : 'PLANIFICATION · MUSCULATION';
  if (planifTitle) planifTitle.textContent = isEnergetic ? 'Planification énergétique' : 'Planification';
  if (planifEyebrow) planifEyebrow.textContent = isEnergetic ? 'PLANIF · ÉNERGÉTIQUE' : 'PLANIF · MUSCULATION';
  if (planifDescription) planifDescription.textContent = isEnergetic
    ? 'Construis tes séances par blocs, avec volumes, intensités et récupérations inspirés de SCApp.'
    : 'Déplie les cycles; les cartes ouvrent l’application client en lecture seule.';
  musculationView?.classList.toggle('energetic-theme', isEnergetic);
  if (tab === 'musculation' || tab === 'energetique') {
    initMusculationWorkspace();
    if (window._programDiscipline === 'energetique') {
      document.getElementById('musculation-editor-view')?.classList.add('hidden');
      document.getElementById('musculation-planif-view')?.classList.remove('hidden');
    }
    const previousClientId = window._musculationClientId;
    const loadingClientId = currentClient?.id || null;
    const changedClient = String(previousClientId) !== String(loadingClientId);
    const savedState = readMusculationWorkspaceState(loadingClientId);
    if (Object.keys(savedState).length || changedClient) {
      window._musculationExpandedMacros = new Set((savedState.expandedMacros || []).map(String));
      window._musculationExpandedMesos = new Set((savedState.expandedMesos || []).map(String));
      window._musculationExpandedMicros = new Set((savedState.expandedMicros || []).map(String));
    }
    if (changedClient) {
      window._musculationPreviewSession = null;
      window._visuClientPreview = false;
      document.getElementById('sub-visu')?.classList.add('hidden');
      document.getElementById('musculation-preview-slot')?.classList.add('hidden');
      document.getElementById('musculation-program-grid')?.classList.remove('with-preview');
    }
    document.getElementById('musculation-planif-view')?.classList.remove('hidden');
    document.getElementById('musculation-editor-view')?.classList.add('hidden');
    if (changedClient) {
      window._musculationFolderLevel = 'macros';
      if (window._hierarchy) {
        window._hierarchy.currentMacro = null;
        window._hierarchy.currentMeso = null;
        window._hierarchy.currentMicro = null;
      }
    }
    window._musculationClientId = loadingClientId;
    loadHierarchy().then(() => {
      if ((currentClient?.id || null) !== loadingClientId) return;
      const restored = readMusculationWorkspaceState(loadingClientId);
      const macros = typeof getAllMacros === 'function' ? getAllMacros() : [];
      const macro = macros.find(item => String(item.id) === String(restored.macroId));
      const meso = macro?.mesos?.find(item => String(item.id) === String(restored.mesoId));
      const micro = meso?.micros?.find(item => String(item.id) === String(restored.microId));
      if (window._hierarchy) {
        window._hierarchy.currentMacro = micro ? macro.id : null;
        window._hierarchy.currentMeso = micro ? meso.id : null;
        window._hierarchy.currentMicro = micro ? micro.id : null;
      }
      window._musculationFolderLevel = micro ? 'sessions' : 'macros';
      if (micro) {
        _edSelectedCycle = micro.id;
        const sessions = window._programDiscipline === 'energetique' ? getAllEnergeticSessions(micro) : getAllSessions(micro);
        const fallbackSession = window._programDiscipline === 'energetique' ? 'E1' : 'A';
        _edSelectedSess = sessions.includes(restored.session) ? restored.session : (sessions[0] || fallbackSession);
      }
      renderHierarchy();
      rebuildEditorSelects();
      syncEditor();
      updateMusculationContext();
      renderMusculationOverview();
      if (window._visuClientPreview) renderCoachClientPreview();
      saveMusculationWorkspaceState();
      if (changedClient && restored.location === 'suivi') {
        window._restoringMusculationLocation = true;
        _doSwitchSubTab('muscu-suivi');
        window._restoringMusculationLocation = false;
      } else if (changedClient && restored.location === 'editor' && micro) {
        openMusculationSession(micro.id, _edSelectedSess, macro.id, meso.id);
      }
    });
  }
  if (tab === 'muscu-suivi') {
    initMusculationWorkspace();
    if (window._visuClientPreview) toggleMusculationPreview(false);
    renderClientPR();
    renderClientProgression();
    renderLogs();
    updateMusculationPerformanceMeta();
    saveMusculationWorkspaceState();
  }
  if (tab==='profile') renderClientProfile();
  if (tab==='insights' && typeof renderCoachClientInsights === 'function') renderCoachClientInsights();
  if (tab==='tests' && typeof renderCoachPhysicalTests === 'function') renderCoachPhysicalTests();
  if (tab==='documents') renderDocumentsTab();
  if (tab==='nutrition' && typeof renderCoachNutrition === 'function') renderCoachNutrition();
  if (tab==='chat') { /* Chat panel is handled separately via openCoachChat() */ }
}

function initMusculationWorkspace() {
  const move = (id, slotId, keepHidden = false) => {
    const node = document.getElementById(id);
    const slot = document.getElementById(slotId);
    if (!node || !slot || node.parentElement === slot) return;
    slot.appendChild(node);
    node.classList.toggle('hidden', keepHidden);
  };
  move('sub-editor', 'musculation-editor-slot');
  move('sub-visu', 'musculation-preview-slot', true);
  move('sub-records', 'musculation-records-slot');
  move('sub-progression', 'musculation-progression-slot');
  move('sub-logs', 'musculation-logs-slot');
  const editor = document.getElementById('sub-editor');
  if (editor && editor.dataset.previewBound !== '1') {
    editor.dataset.previewBound = '1';
    ['input','change','click'].forEach(type => editor.addEventListener(type, () => {
      if (window._visuClientPreview) requestAnimationFrame(renderCoachClientPreview);
    }));
  }
}

function toggleMusculationCycles(open) {
  const showPlanif = () => {
    document.getElementById('musculation-editor-view')?.classList.add('hidden');
    document.getElementById('musculation-planif-view')?.classList.remove('hidden');
    renderMusculationOverview();
    document.getElementById('musculation-planif-view')?.scrollIntoView({ behavior:'smooth', block:'start' });
  };
  if (document.getElementById('sub-musculation')?.classList.contains('hidden')) _doSwitchSubTab('musculation');
  if (!document.getElementById('musculation-editor-view')?.classList.contains('hidden') && _editorDirty) _confirmLeaveEditor(showPlanif);
  else showPlanif();
}

async function addMusculationMacro() {
  const id = await addMacroCycle();
  window._musculationExpandedMacros ||= new Set();
  if (id != null) window._musculationExpandedMacros.add(String(id));
  saveMusculationWorkspaceState();
  renderMusculationOverview();
}

async function addMusculationMeso(macroId) {
  const id = await addMesoCycle(macroId);
  window._musculationExpandedMacros ||= new Set();
  window._musculationExpandedMesos ||= new Set();
  window._musculationExpandedMacros.add(String(macroId));
  if (id != null) window._musculationExpandedMesos.add(`${macroId}-${id}`);
  saveMusculationWorkspaceState();
  renderMusculationOverview();
}

async function addMusculationMicro(macroId, mesoId) {
  const id = await addMicroCycle(macroId, mesoId);
  window._musculationExpandedMacros ||= new Set();
  window._musculationExpandedMesos ||= new Set();
  window._musculationExpandedMicros ||= new Set();
  window._musculationExpandedMacros.add(String(macroId));
  window._musculationExpandedMesos.add(`${macroId}-${mesoId}`);
  if (id != null) window._musculationExpandedMicros.add(`${macroId}-${mesoId}-${id}`);
  saveMusculationWorkspaceState();
  renderMusculationOverview();
}

function renameMusculationMacro(id) {
  const item = getMacroById(id);
  const value = window.prompt('Nom du macrocycle', item?.name || '');
  if (item && value != null && value.trim()) renameMacroCycle(id, value.trim());
}

function renameMusculationMeso(macroId, id) {
  const item = getMesoById(macroId, id);
  const value = window.prompt('Nom du mésocycle', item?.name || '');
  if (item && value != null && value.trim()) renameMesoCycle(macroId, id, value.trim());
}

function renameMusculationMicro(macroId, mesoId, id) {
  const item = getMicroById(macroId, mesoId, id);
  const value = window.prompt('Objectif du microcycle', item?.focus || '');
  if (item && value != null && value.trim()) renameMicroCycle(macroId, mesoId, id, value.trim());
}

function _selectMusculationSessionContext(macroId, mesoId, microId, session, discipline = 'musculation') {
  const macro = (typeof getAllMacros === 'function' ? getAllMacros() : []).find(item => String(item.id) === String(macroId));
  const meso = macro?.mesos?.find(item => String(item.id) === String(mesoId));
  const micro = meso?.micros?.find(item => String(item.id) === String(microId));
  if (!micro) return null;
  window._hierarchy.currentMacro = macro.id;
  window._hierarchy.currentMeso = meso.id;
  window._hierarchy.currentMicro = micro.id;
  window._musculationFolderLevel = 'sessions';
  _edSelectedCycle = micro.id;
  const sessions = discipline === 'energetique' ? getAllEnergeticSessions(micro) : getAllSessions(micro);
  _edSelectedSess = session || sessions[0] || (discipline === 'energetique' ? 'E1' : 'A');
  rebuildEditorSelects();
  syncEditor();
  updateMusculationContext();
  saveMusculationWorkspaceState();
  return micro;
}

function openMusculationAddSession(macroId, mesoId, microId) {
  const open = () => {
    if (_selectMusculationSessionContext(macroId, mesoId, microId) && typeof openAddSessModal === 'function') openAddSessModal();
  };
  if (_editorDirty) _confirmLeaveEditor(open);
  else open();
}

function openEnergeticAddSession(macroId, mesoId, microId) {
  const create = async () => {
    const micro = _selectMusculationSessionContext(macroId, mesoId, microId, null, 'energetique');
    if (!micro) return;
    const existing = getAllEnergeticSessions(micro);
    const nextNumber = existing.reduce((max, key) => Math.max(max, Number(String(key).match(/^E(\d+)$/i)?.[1] || 0)), 0) + 1;
    const session = `E${nextNumber}`;
    micro.sessions ||= {};
    micro.sessions[session] = {
      type: 'energetic', rest: '', tours: '', mode: 'circuit', comment: '', exercises: [], blocks: [],
      energetic: { blocks: [], terrain: '', sport: '', title: '', durationMin: '', source: 'energetique' }
    };
    micro.energeticSessions_active ||= [];
    micro.energeticSessions_active.push(session);
    micro.energeticSessions_active.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    await saveHierarchy();
    syncClientProgram();
    _edSelectedSess = session;
    rebuildEditorSelects();
    openMusculationSession(microId, session, macroId, mesoId);
  };
  if (_editorDirty) _confirmLeaveEditor(create);
  else create();
}

function duplicateMusculationSession(macroId, mesoId, microId, session) {
  const duplicate = async () => {
    const isEnergetic = /^E\d+$/i.test(String(session));
    const micro = _selectMusculationSessionContext(macroId, mesoId, microId, session, isEnergetic ? 'energetique' : 'musculation');
    if (!micro) return;
    if (isEnergetic) {
      const max = getAllEnergeticSessions(micro).reduce((value, key) => Math.max(value, Number(String(key).match(/\d+/)?.[0] || 0)), 0);
      const next = `E${max + 1}`;
      micro.sessions ||= {};
      micro.sessions[next] = JSON.parse(JSON.stringify(micro.sessions[session] || {}));
      micro.energeticSessions_active ||= [];
      micro.energeticSessions_active.push(next);
      micro.energeticSessions_active.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      await saveHierarchy();
      syncClientProgram();
      renderMusculationOverview();
      toast(`Séance ${session} dupliquée en ${next}`, 's');
      return;
    }
    if (typeof syncClientProgram === 'function') syncClientProgram();
    visuDupSession(microId, session);
  };
  if (_editorDirty) _confirmLeaveEditor(duplicate);
  else duplicate();
}

function previewMusculationSession(macroId, mesoId, microId, session) {
  const panel = document.getElementById('sub-visu');
  const isOpen = !!panel && !panel.classList.contains('hidden');
  const sameSession = String(window._hierarchy?.currentMacro) === String(macroId) &&
    String(window._hierarchy?.currentMeso) === String(mesoId) &&
    String(window._hierarchy?.currentMicro) === String(microId) &&
    getEdSess() === session;
  if (isOpen && sameSession) {
    toggleMusculationPreview(false);
    return;
  }
  const showPreview = () => {
    if (!_selectMusculationSessionContext(macroId, mesoId, microId, session)) return;
    window._musculationPreviewSession = { macroId, mesoId, microId, session };
    document.getElementById('musculation-editor-view')?.classList.add('hidden');
    document.getElementById('musculation-planif-view')?.classList.remove('hidden');
    toggleMusculationPreview(true);
  };
  if (_editorDirty) _confirmLeaveEditor(showPreview);
  else showPreview();
}

function guardClientAppPreviewEvent(event) {
  if (!window._clientAppPreviewMode) return;
  if (event.type === 'submit') {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  const target = event.target?.closest?.('button,a,input,textarea,select,[onclick],.accordion-header-macro,.accordion-header-meso');
  if (!target) return;
  const action = target.getAttribute('onclick') || '';
  const localNutritionFile = ['nutrition-barcode-photo', 'nutrition-meal-photo'].includes(target.id);
  const localNutritionEdit = target.id === 'nutrition-barcode'
    || target.id === 'nutrition-photo-confirmed'
    || /^nutrition-photo-(food|grams)-\d+$/.test(target.id || '');
  const localNutritionAction = localNutritionFile
    || localNutritionEdit
    || /nutrition(SelectCaptureMode|StartBarcodeScanner|CloseBarcodeScanner|ManualBarcodeEntry|UseBarcodePhotoFallback|DecodeBarcodePhoto|LookupBarcode|AnalyzeMealPhoto|ClearPhotoAnalysis|PhotoAddSuggestion|PhotoRemoveSuggestion|PhotoSelectFood|PhotoUpdateFood|PhotoUpdateGrams|PhotoUpdateSummary)/.test(action)
    || /setClientWorkoutTutorialPreference|setClientWellnessPromptPreference/.test(action);
  if (localNutritionAction && (!target.matches('input,textarea,select') || event.type !== 'submit')) return;
  const allowed = target.id?.startsWith('ctab-') ||
    target.classList.contains('cycle-sess-btn') ||
    target.classList.contains('accordion-header-macro') ||
    target.classList.contains('accordion-header-meso') ||
    /switchClientTab|handleSess|closeDetail|toggleArchive\(|openDocument|renderClientSwipeSlide|transitionClientSwipeSlide|clientMobileStepCarousel|clientMobileSelectCarouselItem|clientWorkoutTutorialSkip|switchNutritionMobileView|nutritionSetMobileDate|nutritionSelectMobileMeal|nutritionOpenCaptureSheet|nutritionCloseCaptureSheet|openClientExercisePhoto|closeClientExercisePhoto/.test(action);
  if (target.matches('input,textarea,select') || !allowed) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (typeof target.blur === 'function') target.blur();
  }
}

function openClientAppPreview(macroId, mesoId, microId, session) {
  if (!currentUser?.isCoach || !currentClient?.id) {
    toast('Sélectionne un client pour afficher son application.', 'i');
    return;
  }
  const overlay = document.getElementById('client-app-preview-overlay');
  const mount = document.getElementById('client-app-preview-mount');
  const view = document.getElementById('view-client');
  if (!overlay || !mount || !view) return;
  if (macroId != null && mesoId != null && microId != null) {
    window._hierarchy ||= {};
    window._hierarchy.currentMacro = macroId;
    window._hierarchy.currentMeso = mesoId;
    window._hierarchy.currentMicro = microId;
    window._musculationFolderLevel = 'sessions';
    _edSelectedCycle = microId;
    if (session != null) _edSelectedSess = session;
    saveMusculationWorkspaceState();
  }
  if (!window._clientAppPreviewParent) {
    window._clientAppPreviewParent = view.parentNode;
    window._clientAppPreviewNextSibling = view.nextSibling;
    window._clientAppPreviewWasHidden = view.classList.contains('hidden');
    window._clientAppPreviewScrollY = window.scrollY;
  }
  if (view.parentNode !== mount) mount.appendChild(view);
  view.classList.remove('hidden');
  if (!view.dataset.previewGuardBound) {
    view.dataset.previewGuardBound = '1';
    view.addEventListener('click', guardClientAppPreviewEvent, true);
    view.addEventListener('input', guardClientAppPreviewEvent, true);
    view.addEventListener('change', guardClientAppPreviewEvent, true);
    view.addEventListener('submit', guardClientAppPreviewEvent, true);
  }
  window._clientAppPreviewMode = true;
  document.body.classList.add('client-app-preview-mode');
  const title = document.getElementById('client-app-preview-title');
  if (title) title.textContent = `${currentClient.name || currentClient.code || 'Client'} · application client`;
  const greeting = document.getElementById('client-greeting');
  if (greeting) greeting.textContent = `SALUT, ${(currentClient.name || currentClient.code || 'CLIENT').split(' ')[0].toUpperCase()}.`;
  if (typeof closeDetail === 'function') closeDetail();
  if (typeof switchClientTab === 'function') switchClientTab('home');
  if (typeof renderClientGrid === 'function') renderClientGrid();
  overlay.classList.remove('hidden');
  if (microId != null && session != null && typeof openDetail === 'function') {
    currentSess = { cycle: microId, type: session, macroId, mesoId };
    openDetail();
  }
}

function closeClientAppPreview() {
  const overlay = document.getElementById('client-app-preview-overlay');
  const mount = document.getElementById('client-app-preview-mount');
  const view = document.getElementById('view-client');
  if (!overlay || !mount || !view || overlay.classList.contains('hidden')) return;
  if (typeof nutritionCloseCaptureSheet === 'function') nutritionCloseCaptureSheet();
  if (typeof nutritionCloseBarcodeScanner === 'function') nutritionCloseBarcodeScanner();
  if (typeof closeClientExercisePhoto === 'function') closeClientExercisePhoto();
  if (typeof closeDetail === 'function') closeDetail();
  const parent = window._clientAppPreviewParent;
  if (parent) {
    const next = window._clientAppPreviewNextSibling;
    if (next?.parentNode === parent) parent.insertBefore(view, next);
    else parent.appendChild(view);
  }
  view.classList.toggle('hidden', !!window._clientAppPreviewWasHidden);
  overlay.classList.add('hidden');
  document.body.classList.remove('client-app-preview-mode');
  if (Number.isFinite(window._clientAppPreviewScrollY)) {
    requestAnimationFrame(() => window.scrollTo(0, window._clientAppPreviewScrollY));
  }
  window._clientAppPreviewMode = false;
  window._clientAppPreviewParent = null;
  window._clientAppPreviewNextSibling = null;
  window._clientAppPreviewWasHidden = null;
  window._clientAppPreviewScrollY = null;
}

function openMusculationFolder(level, macroId, mesoId, microId) {
  const navigate = () => {
    const hierarchy = window._hierarchy;
    if (!hierarchy) return;
    const macros = typeof getAllMacros === 'function' ? getAllMacros() : [];

    if (level === 'macros') {
      hierarchy.currentMacro = hierarchy.currentMeso = hierarchy.currentMicro = null;
    } else {
      const macro = macros.find(item => String(item.id) === String(macroId));
      if (!macro) {
        window._musculationFolderLevel = 'macros';
        renderMusculationOverview();
        return;
      }
      hierarchy.currentMacro = macro.id;
      if (level === 'mesos') {
        hierarchy.currentMeso = hierarchy.currentMicro = null;
      } else {
        const meso = (macro.mesos || []).find(item => String(item.id) === String(mesoId));
        if (!meso) {
          window._musculationFolderLevel = 'mesos';
          renderMusculationOverview();
          return;
        }
        hierarchy.currentMeso = meso.id;
        if (level === 'micros') hierarchy.currentMicro = null;
        if (level === 'sessions') {
          const micro = (meso.micros || []).find(item => String(item.id) === String(microId));
          if (!micro) {
            window._musculationFolderLevel = 'micros';
            renderMusculationOverview();
            return;
          }
          hierarchy.currentMicro = micro.id;
          _edSelectedCycle = micro.id;
          const sessions = typeof getAllSessions === 'function' ? getAllSessions(micro) : [];
          _edSelectedSess = micro.sessions_active?.[0] || (sessions.includes(_edSelectedSess) ? _edSelectedSess : sessions[0]) || 'A';
          rebuildEditorSelects();
          syncEditor();
        }
      }
    }

    window._musculationFolderLevel = level;
    const cycleManager = document.getElementById('musculation-cycles-details');
    if (cycleManager) cycleManager.open = false;
    document.getElementById('musculation-editor-view')?.classList.add('hidden');
    document.getElementById('musculation-planif-view')?.classList.remove('hidden');
    updateMusculationContext();
    renderMusculationOverview();
  };
  if (_editorDirty) _confirmLeaveEditor(navigate);
  else navigate();
}

function openMusculationSession(cycleId, session, macroId, mesoId) {
  if (cycleId == null || !session) return;
  const editorView = document.getElementById('musculation-editor-view');
  const editorVisible = !!editorView && !editorView.classList.contains('hidden');
  if (editorVisible && window._visuClientPreview) toggleMusculationPreview(false);
  if (editorVisible && String(getEdCycleId()) === String(cycleId) && getEdSess() === session) return;
  const open = () => {
    let resolvedMacro = macroId || window._hierarchy?.currentMacro;
    let resolvedMeso = mesoId || window._hierarchy?.currentMeso;
    let resolvedCycleId = cycleId;
    if (typeof getAllMacros === 'function') {
      const macros = getAllMacros();
      let macro = macros.find(item => String(item.id) === String(resolvedMacro));
      let meso = macro?.mesos?.find(item => String(item.id) === String(resolvedMeso));
      let micro = meso?.micros?.find(item => String(item.id) === String(cycleId));
      if (!micro) {
        for (const candidate of macros) {
          const candidateMeso = (candidate.mesos || []).find(item => (item.micros || []).some(itemMicro => String(itemMicro.id) === String(cycleId)));
          const candidateMicro = candidateMeso?.micros?.find(item => String(item.id) === String(cycleId));
          if (candidateMicro) {
            macro = candidate;
            meso = candidateMeso;
            micro = candidateMicro;
            break;
          }
        }
      }
      if (micro) {
        resolvedMacro = macro.id;
        resolvedMeso = meso.id;
        resolvedCycleId = micro.id;
      }
    }
    if (window._hierarchy && resolvedMacro && resolvedMeso) {
      window._hierarchy.currentMacro = resolvedMacro;
      window._hierarchy.currentMeso = resolvedMeso;
      window._hierarchy.currentMicro = resolvedCycleId;
    }
    window._musculationFolderLevel = 'sessions';
    _edSelectedCycle = resolvedCycleId;
    _edSelectedSess = session;
    if (window._visuClientPreview) toggleMusculationPreview(false);
    document.getElementById('musculation-planif-view')?.classList.add('hidden');
    document.getElementById('musculation-editor-view')?.classList.remove('hidden');
    rebuildEditorSelects();
    syncEditor();
    const macro = resolvedMacro ? getMacroById(resolvedMacro) : null;
    const meso = resolvedMacro && resolvedMeso ? getMesoById(resolvedMacro, resolvedMeso) : null;
    const micro = resolvedMacro && resolvedMeso ? getMicroById(resolvedMacro, resolvedMeso, resolvedCycleId) : null;
    const breadcrumb = document.getElementById('musculation-session-breadcrumb');
    if (breadcrumb) breadcrumb.textContent = [macro?.name, meso?.name, micro?.focus || `Cycle ${resolvedCycleId}`, `Séance ${session}`].filter(Boolean).join(' · ');
    const editorEyebrow = document.getElementById('program-editor-eyebrow');
    if (editorEyebrow) editorEyebrow.textContent = window._programDiscipline === 'energetique' ? 'ÉNERGÉTIQUE · ÉDITEUR' : 'PLANIF · ÉDITEUR';
    updateMusculationContext();
    saveMusculationWorkspaceState();
    document.getElementById('musculation-editor-view')?.scrollIntoView({ behavior:'smooth', block:'start' });
  };
  if (_editorDirty && (String(getEdCycleId()) !== String(cycleId) || getEdSess() !== session)) _confirmLeaveEditor(open);
  else open();
}

function closeMusculationEditor() {
  const backToPlanif = () => {
    document.getElementById('musculation-editor-view')?.classList.add('hidden');
    document.getElementById('musculation-planif-view')?.classList.remove('hidden');
    renderMusculationOverview();
    saveMusculationWorkspaceState();
    document.getElementById('sub-musculation')?.scrollIntoView({ behavior:'smooth', block:'start' });
  };
  if (_editorDirty) _confirmLeaveEditor(backToPlanif);
  else backToPlanif();
}

function toggleMusculationPreview(open) {
  const view = document.getElementById('sub-musculation');
  const planif = document.getElementById('musculation-planif-view');
  const editor = document.getElementById('musculation-editor-view');
  const shouldClose = open === false;
  if (!shouldClose && (view?.classList.contains('hidden') || planif?.classList.contains('hidden') || !editor?.classList.contains('hidden'))) {
    toast('L’aperçu se trouve dans la liste des séances, pas dans l’éditeur.', 'i');
    return;
  }
  initMusculationWorkspace();
  const panel = document.getElementById('sub-visu');
  const slot = document.getElementById('musculation-preview-slot');
  const grid = document.getElementById('musculation-program-grid');
  if (!panel || !slot || !grid) return;
  const previewTarget = window._musculationPreviewSession;
  if (!shouldClose && (!previewTarget ||
      String(previewTarget.macroId) !== String(window._hierarchy?.currentMacro) ||
      String(previewTarget.mesoId) !== String(window._hierarchy?.currentMeso) ||
      String(previewTarget.microId) !== String(window._hierarchy?.currentMicro) ||
      previewTarget.session !== getEdSess())) {
    toast('Ouvre l’aperçu depuis la ligne de la séance.', 'i');
    return;
  }
  const shouldOpen = typeof open === 'boolean' ? open : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldOpen);
  slot.classList.toggle('hidden', !shouldOpen);
  grid.classList.toggle('with-preview', shouldOpen);
  window._visuClientPreview = shouldOpen;
  if (!shouldOpen) window._musculationPreviewSession = null;
  if (shouldOpen) {
    if (window._hierarchy) {
      window._visuSelectedMacro = window._hierarchy.currentMacro;
      window._visuSelectedMeso = window._hierarchy.currentMeso;
    }
    window._visuSelectedCycle = typeof getEdCycleId === 'function' ? getEdCycleId() : null;
    renderCoachClientPreview();
    panel.scrollIntoView({ behavior:'smooth', block:'start' });
  }
}

function openMusculationPerformance(section) {
  const details = document.querySelector(`#musculation-${section}-slot`)?.closest('details');
  if (!details) return;
  details.open = true;
  details.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateMusculationContext() {
  const el = document.getElementById('musculation-context');
  if (!el) return;
  const client = currentClient?.name || currentClient?.code || 'Client';
  const hierarchy = window._hierarchy;
  const level = window._musculationFolderLevel || 'macros';
  const macro = hierarchy?.currentMacro ? getMacroById(hierarchy.currentMacro) : null;
  const meso = hierarchy?.currentMacro && hierarchy?.currentMeso ? getMesoById(hierarchy.currentMacro, hierarchy.currentMeso) : null;
  const micro = hierarchy?.currentMacro && hierarchy?.currentMeso && hierarchy?.currentMicro
    ? getMicroById(hierarchy.currentMacro, hierarchy.currentMeso, hierarchy.currentMicro)
    : null;
  if (level === 'macros') el.textContent = `${client} · Planif`;
  else if (level === 'mesos') el.textContent = [client, macro?.name, 'Choisis un mésocycle'].filter(Boolean).join(' · ');
  else if (level === 'micros') el.textContent = [client, macro?.name, meso?.name, 'Choisis un microcycle'].filter(Boolean).join(' · ');
  else el.textContent = [client, macro?.name, meso?.name, micro?.focus || `Cycle ${micro?.id || ''}`, `Séance ${typeof getEdSess === 'function' ? getEdSess() : 'A'}`].filter(Boolean).join(' · ');
}

function updateMusculationPerformanceMeta() {
  const recordCount = Object.keys(_clientPRData?.records || {}).length;
  const measures = Array.isArray(_weightHistory) ? _weightHistory.length : 0;
  const logs = Object.values(clientLogs || {}).sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp));
  const recordsMeta = document.getElementById('musculation-records-meta');
  const progressionMeta = document.getElementById('musculation-progression-meta');
  const logsMeta = document.getElementById('musculation-logs-meta');
  if (recordsMeta) recordsMeta.textContent = recordCount ? `${recordCount} mouvement${recordCount === 1 ? '' : 's'}` : 'Aucun record';
  if (progressionMeta) progressionMeta.textContent = measures ? `${measures} mesure${measures === 1 ? '' : 's'}` : recordCount ? `${recordCount} mouvement${recordCount === 1 ? '' : 's'} suivi${recordCount === 1 ? '' : 's'}` : 'Pas encore de données';
  if (logsMeta) {
    const lastDate = logs[0]?.timestamp ? new Date(logs[0].timestamp).toLocaleDateString('fr-FR', { day:'2-digit', month:'short' }) : '';
    logsMeta.textContent = logs.length ? `${logs.length} séance${logs.length === 1 ? '' : 's'}${lastDate ? ` · dernière ${lastDate}` : ''}` : 'Aucune séance réalisée';
  }
}

// ── LOGS ──────────────────────────────────────────────
function renderLogs() {
  const body = document.getElementById('logs-body'); if (!body) return;
  const sorted = Object.values(clientLogs).sort((a,b) => new Date(b.timestamp)-new Date(a.timestamp));
  if (!sorted.length) {
    body.innerHTML = '<tr><td colspan="6" style="padding:3rem;text-align:center;color:var(--muted);font-style:italic">Aucun log.</td></tr>';
    if (typeof updateMusculationPerformanceMeta === 'function') updateMusculationPerformanceMeta();
    return;
  }
  body.innerHTML = sorted.map(l => {
    const d = new Date(l.timestamp).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    // Détecter si c'est une clé ancienne ou nouvelle (nouvelle: macro-meso-micro-séance)
    const idParts = l.id.split('-');
    let locationLabel = '';
    if (idParts.length === 4) {
      // Format: macro-meso-micro-séance
      locationLabel = `Ma${idParts[0]}–Mé${idParts[1]}–C${idParts[2]}–S${idParts[3]}`;
    } else if (idParts.length === 2) {
      // Format ancien: micro-séance
      locationLabel = `C${l.cycle}–S${l.type}`;
    } else {
      locationLabel = `C${l.cycle}–S${l.type}`;
    }
    const workoutScore = formatWorkoutScore(l.score, l.workoutFormat || 'standard');
    const performanceDetails = (l.performance || []).map(item => {
      const setText = (item.sets || []).map(set => `${set.kind && set.kind !== 'Série' ? `${set.kind} ` : ''}${set.weight || 0} kg × ${set.reps || 0}`).join(' · ');
      return `${item.exercise || 'Exercice'}${setText ? ` : ${setText}` : ''}`;
    });
    const reportDetails = [workoutScore ? `${workoutFormatLabel(l.workoutFormat)} : ${workoutScore}` : '', ...performanceDetails, l.comment || ''].filter(Boolean);
    return `<tr class="db-row">
      <td><input type="checkbox" name="log-sel" value="${l.id}" onchange="updateBulk()" style="accent-color:var(--gold)"></td>
      <td style="font-size:.7rem;color:var(--muted);font-family:'Barlow Condensed',sans-serif;font-weight:700;font-style:italic;text-transform:uppercase">${d}</td>
      <td style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;font-style:italic">${locationLabel}</td>
      <td style="text-align:center"><span class="badge" style="background:var(--gold);color:#1a0900">${l.rpe}/10</span></td>
      <td style="font-size:.75rem;color:var(--muted);font-style:italic;max-width:240px">
        ${reportDetails.length ? `<details><summary style="cursor:pointer;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${h(workoutScore || l.comment || `${performanceDetails.length} exercices renseignés`)}</summary><div style="white-space:normal;line-height:1.6;margin-top:.4rem">${reportDetails.map(line => `<div>${h(line)}</div>`).join('')}</div></details>` : '—'}
      </td>
      <td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="resetLog('${l.id}')">Reset</button></td>
    </tr>`;
  }).join('');
  if (typeof updateMusculationPerformanceMeta === 'function') updateMusculationPerformanceMeta();
}

let _resetPending = null;
async function resetLog(id) {
  if (!currentClient) return;
  if (_resetPending !== id) { _resetPending = id; setTimeout(()=>_resetPending=null,3000); toast('Cliquez encore pour confirmer','w',3000); return; }
  _resetPending = null;
  await window.fdb.deleteDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'logs',id));
  toast('Séance réinitialisée','i');
}
function toggleAllLogs(src) { document.getElementsByName('log-sel').forEach(c => c.checked = src.checked); updateBulk(); }
function updateBulk() {
  const n = document.querySelectorAll('input[name="log-sel"]:checked').length;
  const btn = document.getElementById('btn-bulk');
  if (n > 0) { btn.classList.remove('hidden'); btn.innerText = 'RESET ('+n+')'; } else btn.classList.add('hidden');
}
async function bulkDelete() {
  if (!currentClient) return;
  const sel = Array.from(document.querySelectorAll('input[name="log-sel"]:checked')).map(i => i.value);
  if (!sel.length) return;
  const batch = window.fdb.writeBatch(window.db);
  sel.forEach(id => batch.delete(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'logs',id)));
  await batch.commit(); toast(sel.length+' réinitialisée(s)','i');
}

// ── UNLOCK ────────────────────────────────────────────
function renderUnlockGrid() {
  const g = document.getElementById('unlock-grid'); if (!g) return;
  g.innerHTML = clientProgram.map(c => {
    const unlockKey = getClientUnlockKey(c);
    const on = clientUnlocked.has(unlockKey); const arc = clientArchived.has(c.id);
    return `<label onclick="toggleUnlock(${c.id},${c.macroId ?? 'null'},${c.mesoId ?? 'null'})" style="display:flex;flex-direction:column;align-items:center;gap:.4rem;padding:.75rem;border-radius:1rem;border:1px solid ${on?'rgba(240,165,0,.5)':'var(--border)'};background:${on?'rgba(240,165,0,.08)':'var(--surface)'};cursor:pointer">
      <span style="font-family:'Barlow Condensed',sans-serif;font-size:.65rem;font-weight:900;font-style:italic;text-transform:uppercase;color:${on?'var(--gold)':'var(--muted)'}">C${c.id}</span>
      ${arc?'<span style="font-size:.5rem;color:var(--muted)">arch.</span>':''}
      <div style="width:1.25rem;height:1.25rem;border-radius:.375rem;border:2px solid ${on?'var(--gold)':'var(--muted)'};background:${on?'var(--gold)':'transparent'};display:flex;align-items:center;justify-content:center">
        ${on?'<svg style="width:.7rem;height:.7rem;color:#1a0900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="4" d="M5 13l4 4L19 7"/></svg>':''}
      </div>
    </label>`;
  }).join('');
}
function toggleUnlock(id, macroId = null, mesoId = null) {
  const cycle = clientProgram.find(c => c.id === id && (macroId == null || c.macroId === macroId) && (mesoId == null || c.mesoId === mesoId));
  if (!cycle) return;
  const unlockKey = getClientUnlockKey(cycle);
  if (clientUnlocked.has(unlockKey)) clientUnlocked.delete(unlockKey); else clientUnlocked.add(unlockKey);
  renderUnlockGrid();
}
async function saveUnlock() {
  if (!currentClient) return;
  try { await saveClientUnlock(currentClient.id); renderClientGrid(); toast('Accès enregistré','s'); }
  catch(e) { toast('Erreur','e'); }
}

// ── COACHS MANAGEMENT (Admin uniquement) ────────────────

let _selectedClientsForTransfer = new Set();

function switchCoachSubTab(tab) {
  ['gestion', 'transfert'].forEach(t => {
    const el = document.getElementById('coachs-' + t);
    if (el) el.classList.toggle('hidden', t !== tab);
    const btn = document.getElementById('coach-sub-' + t);
    if (btn) btn.className = 'sub-tab-pill ' + (t === tab ? 'on' : 'off');
  });
  if (tab === 'transfert') populateTransferCoachSelects();
}

function renderCoachsList() {
  const container = document.getElementById('coachs-list');
  if (!container) return;
  
  // Séparer par catégorie
  const admins = coachesList.filter(c => !c.archived && c.role === 'admin');
  const activeCoaches = coachesList.filter(c => !c.archived && c.role !== 'admin');
  const archivedCoaches = coachesList.filter(c => c.archived);
  
  // Clients sans coach
  const clientsWithoutCoach = allClients.filter(c => !c.archived && (!c.coachUid || c.coachUid === ''));
  
  let html = '';
  
  // Section Admins
  if (admins.length > 0) {
    html += '<div style="margin-bottom:2rem"><h4 style="font-size:1rem;font-weight:900;text-transform:uppercase;color:var(--danger);margin-bottom:1rem">👑 Administrateurs</h4>';
    html += admins.map(coach => renderCoachCard(coach, false)).join('');
    html += '</div>';
  }
  
  // Section Coachs Actifs
  if (activeCoaches.length === 0) {
    html += '<div style="margin-bottom:2rem"><h4 style="font-size:1rem;font-weight:900;text-transform:uppercase;color:var(--gold);margin-bottom:1rem">📋 Coachs Actifs</h4>';
    html += '<p style="color:var(--muted);font-style:italic;text-align:center;padding:2rem">Aucun coach actif.</p>';
    html += '</div>';
  } else {
    html += '<div style="margin-bottom:2rem"><h4 style="font-size:1rem;font-weight:900;text-transform:uppercase;color:var(--gold);margin-bottom:1rem">📋 Coachs Actifs</h4>';
    html += activeCoaches.map(coach => renderCoachCard(coach, false)).join('');
    html += '</div>';
  }
  
  // Section Coachs Archivés
  if (archivedCoaches.length > 0) {
    html += '<div style="opacity:0.7;margin-bottom:2rem"><h4 style="font-size:1rem;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:1rem">📦 Coachs Archivés</h4>';
    html += archivedCoaches.map(coach => renderCoachCard(coach, true)).join('');
    html += '</div>';
  }
  
  // Section Clients Sans Coach
  html += renderClientsWithoutCoachSection(clientsWithoutCoach);
  
  container.innerHTML = html;
}

function renderClientsWithoutCoachSection(clients) {
  const clientCount = clients.length;
  
  return `
    <div class="card" style="padding:1.5rem;background:linear-gradient(135deg, var(--surface) 0%, rgba(239,68,68,0.05) 100%);border:1px solid rgba(239,68,68,0.2)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1rem;flex-wrap:wrap">
        <div>
          <h4 style="font-size:1rem;font-weight:900;text-transform:uppercase;color:var(--danger);margin-bottom:.25rem">👤 Clients Sans Coach</h4>
          <div style="font-size:.8rem;color:var(--muted)">${clientCount} client${clientCount > 1 ? 's' : ''} non assigné${clientCount > 1 ? 's' : ''}</div>
        </div>
        ${clientCount > 0 ? `
          <button onclick="openAssignClientsModal()" class="btn btn-primary btn-sm">
            ➕ Assigner à un coach
          </button>
        ` : ''}
      </div>
      
      ${clientCount > 0 ? `
        <div style="display:flex;flex-direction:column;gap:.5rem;max-height:200px;overflow-y:auto;padding:.5rem;background:var(--card);border-radius:.5rem">
          ${clients.slice(0, 10).map(c => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:.5rem .75rem;background:var(--surface);border-radius:.375rem">
              <div>
                <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif;font-size:.9rem">${h(c.name || c.code)}</div>
                <div style="font-size:.65rem;color:var(--muted)">${c.email || 'Pas d\'email'}</div>
              </div>
              <button onclick="openAssignSingleClientModal('${c.id}', '${h(c.name || c.code)}')" class="btn btn-ghost btn-sm" style="padding:.25rem .5rem;font-size:.7rem">
                ➕ Assigner
              </button>
            </div>
          `).join('')}
          ${clientCount > 10 ? `<div style="text-align:center;padding:.5rem;color:var(--muted);font-size:.7rem">... et ${clientCount - 10} autres</div>` : ''}
        </div>
      ` : '<p style="color:var(--muted);font-style:italic;text-align:center;padding:1rem">Tous les clients ont un coach assigné ✅</p>'}
    </div>
  `;
}

// ── ASSIGNATION CLIENTS ──────────────────────────────────

function openAssignClientsModal() {
  const clientsWithoutCoach = allClients.filter(c => !c.archived && (!c.coachUid || c.coachUid === ''));
  const admins = coachesList.filter(c => !c.archived && c.role === 'admin');
  const coaches = coachesList.filter(c => !c.archived && c.role === 'coach');
  
  if (clientsWithoutCoach.length === 0) { toast('Aucun client sans coach', 'w'); return; }
  if ((admins.length + coaches.length) === 0) { toast('Aucun coach disponible', 'w'); return; }
  
  const modalHtml = `
    <div id="modal-assign-clients" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:500px;width:90%;max-height:85vh;overflow-y:auto;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
          <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">➕ Assigner des clients</h3>
          <button onclick="document.getElementById('modal-assign-clients').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
        </div>
        
        <div style="margin-bottom:1.5rem">
          <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Coach destinataire</label>
          <select id="assign-coach-select" class="inp" style="margin-bottom:1rem">
            <option value="">-- Choisir un coach --</option>
            ${admins.length > 0 ? `
              <optgroup label="👑 Administrateurs">
                ${admins.map(c => `<option value="${c.uid}">${h(c.name || c.uid)}</option>`).join('')}
              </optgroup>
            ` : ''}
            ${coaches.length > 0 ? `
              <optgroup label="📋 Coachs">
                ${coaches.map(c => `<option value="${c.uid}">${h(c.name || c.uid)}</option>`).join('')}
              </optgroup>
            ` : ''}
          </select>
        </div>
        
        <div style="margin-bottom:1rem">
          <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">
            Clients à assigner (${clientsWithoutCoach.length})
          </label>
          <div style="display:flex;gap:.5rem;margin-bottom:.75rem">
            <button onclick="selectAllAssignClients(true)" class="btn btn-ghost btn-sm">Tout sélectionner</button>
            <button onclick="selectAllAssignClients(false)" class="btn btn-ghost btn-sm">Tout désélectionner</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:.5rem;max-height:250px;overflow-y:auto;padding:.5rem;background:var(--surface);border-radius:.5rem">
            ${clientsWithoutCoach.map(c => `
              <label style="display:flex;align-items:center;gap:.75rem;padding:.75rem;background:var(--card);border-radius:.5rem;cursor:pointer;transition:all .2s" 
                     onmouseover="this.style.background='rgba(240,165,0,0.1)'" onmouseout="this.style.background='var(--card)'">
                <input type="checkbox" class="assign-client-check" value="${c.id}" checked>
                <div style="flex:1">
                  <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif">${h(c.name || c.code)}</div>
                  <div style="font-size:.7rem;color:var(--muted)">${c.email || 'Pas d\'email'}</div>
                </div>
              </label>
            `).join('')}
          </div>
        </div>
        
        <div style="display:flex;gap:.5rem">
          <button onclick="confirmAssignClients()" class="btn btn-primary" style="flex:1">➕ Assigner</button>
          <button onclick="document.getElementById('modal-assign-clients').remove()" class="btn" style="flex:1">Annuler</button>
        </div>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-assign-clients');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function selectAllAssignClients(select) {
  const checkboxes = document.querySelectorAll('.assign-client-check');
  checkboxes.forEach(cb => cb.checked = select);
}

async function confirmAssignClients() {
  const coachUid = document.getElementById('assign-coach-select')?.value;
  if (!coachUid) { toast('Veuillez choisir un coach', 'w'); return; }
  
  const checkboxes = document.querySelectorAll('.assign-client-check:checked');
  if (checkboxes.length === 0) { toast('Veuillez sélectionner au moins un client', 'w'); return; }
  
  const clientIds = Array.from(checkboxes).map(cb => cb.value);
  
  try {
    let assigned = 0;
    for (const clientId of clientIds) {
      const client = allClients.find(c => c.id === clientId);
      if (client) {
        client.coachUid = coachUid;
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
        assigned++;
      }
    }
    
    const coachName = coachesList.find(c => c.uid === coachUid)?.name || 'Coach';
    toast(`${assigned} client(s) assigné(s) à ${coachName}`, 's');
    document.getElementById('modal-assign-clients').remove();
    renderCoachsList();
    renderClientsGrid();
  } catch(e) {
    console.error('Erreur assignation clients:', e);
    toast('Erreur lors de l\'assignation', 'e');
  }
}

function openAssignSingleClientModal(clientId, clientName) {
  const activeCoaches = coachesList.filter(c => !c.archived);
  
  if (activeCoaches.length === 0) { toast('Aucun coach disponible', 'w'); return; }
  
  const modalHtml = `
    <div id="modal-assign-single" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:400px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
          <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">➕ Assigner ${h(clientName)}</h3>
          <button onclick="document.getElementById('modal-assign-single').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
        </div>
        
        <div style="margin-bottom:1.5rem">
          <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Choisir un coach</label>
          <div style="display:flex;flex-direction:column;gap:.5rem">
            ${activeCoaches.map(c => `
              <button onclick="confirmAssignSingleClient('${clientId}', '${c.uid}', '${h(c.name || c.uid)}')" 
                      class="btn btn-ghost" style="justify-content:flex-start;text-align:left;padding:1rem">
                <div style="display:flex;align-items:center;gap:.75rem">
                  <div style="width:32px;height:32px;border-radius:50%;background:${c.role === 'admin' ? 'var(--danger)' : 'var(--gold)'};display:flex;align-items:center;justify-content:center;font-size:.9rem;font-weight:900;color:#1a0900">
                    ${(c.name || 'C').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif">${h(c.name || c.uid)}${c.role === 'admin' ? ' <span style="color:var(--danger)">(Admin)</span>' : ''}</div>
                    <div style="font-size:.65rem;color:var(--muted)">${allClients.filter(cl => cl.coachUid === c.uid && !cl.archived).length} clients</div>
                  </div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
        
        <button onclick="document.getElementById('modal-assign-single').remove()" class="btn" style="width:100%">Annuler</button>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-assign-single');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmAssignSingleClient(clientId, coachUid, coachName) {
  try {
    const client = allClients.find(c => c.id === clientId);
    if (client) {
      client.coachUid = coachUid;
      await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
    }
    
    toast(`${client.name || client.code} assigné à ${coachName}`, 's');
    document.getElementById('modal-assign-single').remove();
    renderCoachsList();
    renderClientsGrid();
  } catch(e) {
    console.error('Erreur assignation client:', e);
    toast('Erreur lors de l\'assignation', 'e');
  }
}

// ── MODIFIER COACH ───────────────────────────────────────
function renderCoachCard(coach, isArchived) {
  const assignedClients = allClients.filter(c => c.coachUid === coach.uid && !c.archived);
  const clientCount = assignedClients.length;
  const archivedClientsCount = allClients.filter(c => c.coachUid === coach.uid && c.archived).length;
  
  return `
    <div class="card" style="padding:1.5rem;${isArchived ? 'border-left:3px solid var(--muted);opacity:0.8' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;margin-bottom:1rem">
        <div style="display:flex;align-items:center;gap:.75rem;flex:1;min-width:0">
          <div style="width:40px;height:40px;border-radius:50%;background:${isArchived ? 'var(--muted)' : 'var(--gold)'};display:flex;align-items:center;justify-content:center;font-size:1.2rem;font-weight:900;color:#1a0900;flex-shrink:0">
            ${(coach.name || 'C').charAt(0).toUpperCase()}
          </div>
          <div style="min-width:0;overflow:hidden">
            <div style="font-family:'Barlow Condensed',sans-serif;font-weight:900;font-size:1.1rem;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${isArchived ? 'text-decoration:line-through;color:var(--muted)' : ''}">${h(coach.name || 'Sans nom')}${isArchived ? ' (ARCHIVÉ)' : ''}</div>
            <div style="font-size:.7rem;color:var(--muted)">${coach.role === 'admin' ? '👑 Admin' : '📋 Coach'}</div>
          </div>
        </div>
        
        <div style="display:flex;gap:.5rem;flex-wrap:wrap;flex-shrink:0">
          ${coach.uid !== currentUser.uid ? `
            ${!isArchived ? `
              <button onclick="openEditCoachModal('${coach.uid}')" class="btn btn-ghost btn-sm" style="padding:.4rem .6rem;font-size:.7rem">
                ✏️
              </button>
              <button onclick="openArchiveCoachModal('${coach.uid}', '${h(coach.name || 'ce coach')}')" class="btn btn-warning btn-sm" style="padding:.4rem .6rem;font-size:.7rem">
                📦
              </button>
            ` : `
              <button onclick="reactivateCoach('${coach.uid}')" class="btn btn-success btn-sm" style="padding:.4rem .6rem;font-size:.7rem">
                ✅
              </button>
            `}
            <button onclick="openDeleteCoachModal('${coach.uid}', '${h(coach.name || 'ce coach')}')" class="btn btn-danger btn-sm" style="padding:.4rem .6rem;font-size:.7rem">
              🗑️
            </button>
          ` : '<span style="font-size:.7rem;color:var(--muted);font-style:italic;padding:.4rem">Vous</span>'}
        </div>
      </div>
      
      <div style="font-size:.75rem;color:var(--muted);padding-left:3.25rem">
        ${clientCount} client${clientCount > 1 ? 's' : ''} actif${clientCount > 1 ? 's' : ''}
        ${archivedClientsCount > 0 ? ` · ${archivedClientsCount} archivé${archivedClientsCount > 1 ? 's' : ''}` : ''}
        ${clientCount > 0 ? `<div style="margin-top:.5rem;color:var(--gold);font-size:.7rem">${assignedClients.map(c => c.name || c.code).slice(0,3).join(', ')}${clientCount > 3 ? '...' : ''}</div>` : ''}
      </div>
    </div>
  `;
}

// ── MODIFIER COACH ───────────────────────────────────────

function openEditCoachModal(coachUid) {
  const coach = coachesList.find(c => c.uid === coachUid);
  if (!coach) return;
  
  const modalHtml = `
    <div id="modal-edit-coach" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:400px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
          <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">✏️ Modifier Coach</h3>
          <button onclick="document.getElementById('modal-edit-coach').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:1rem">
          <div>
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Nom du coach</label>
            <input type="text" id="edit-coach-name" class="inp" value="${h(coach.name || '')}" placeholder="Nom du coach">
          </div>
          <div>
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Rôle</label>
            <select id="edit-coach-role" class="inp">
              <option value="coach" ${coach.role === 'coach' ? 'selected' : ''}>📋 Coach</option>
              <option value="admin" ${coach.role === 'admin' ? 'selected' : ''}>👑 Admin</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Email</label>
            <input type="email" id="edit-coach-email" class="inp" value="${h(coach.email || '')}" placeholder="email@exemple.com">
          </div>
          <div style="display:flex;gap:.5rem;margin-top:1rem">
            <button onclick="saveCoachEdit('${coachUid}')" class="btn btn-primary" style="flex:1">💾 Enregistrer</button>
            <button onclick="document.getElementById('modal-edit-coach').remove()" class="btn" style="flex:1">Annuler</button>
          </div>
        </div>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-edit-coach');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function saveCoachEdit(coachUid) {
  if (!isAdminUser()) { toast('Action réservée à l\'admin', 'w'); return; }
  
  const name = document.getElementById('edit-coach-name')?.value?.trim();
  const role = document.getElementById('edit-coach-role')?.value;
  const email = document.getElementById('edit-coach-email')?.value?.trim();
  
  if (!name) { toast('Le nom est requis', 'w'); return; }
  
  try {
    const coachRef = window.fdb.doc(window.db, 'apps', APP_ID, 'users', coachUid);
    const updateData = { displayName: name, role: role };
    if (email) updateData.email = email;
    
    await window.fdb.updateDoc(coachRef, updateData);
    
    // Mettre à jour la liste locale
    const coach = coachesList.find(c => c.uid === coachUid);
    if (coach) {
      coach.name = name;
      coach.role = role;
      if (email) coach.email = email;
    }
    
    toast('Coach modifié avec succès', 's');
    document.getElementById('modal-edit-coach').remove();
    renderCoachsList();
  } catch(e) {
    console.error('Erreur modification coach:', e);
    toast('Erreur lors de la modification', 'e');
  }
}

// ── ARCHIVER COACH ───────────────────────────────────────

function openArchiveCoachModal(coachUid, coachName) {
  const coach = coachesList.find(c => c.uid === coachUid);
  const assignedClients = allClients.filter(c => c.coachUid === coachUid && !c.archived);
  const clientCount = assignedClients.length;
  
  const modalHtml = `
    <div id="modal-archive-coach" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:500px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
          <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">📦 Archiver ${h(coachName)}</h3>
          <button onclick="document.getElementById('modal-archive-coach').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
        </div>
        
        ${clientCount > 0 ? `
          <div style="background:var(--surface);padding:1rem;border-radius:.75rem;margin-bottom:1.5rem">
            <p style="margin-bottom:1rem"><strong>${clientCount} client${clientCount > 1 ? 's' : ''}</strong> sera${clientCount > 1 ? 'ont' : ''} affecté${clientCount > 1 ? 's' : ''} par cette action :</p>
            <div style="font-size:.8rem;color:var(--muted);margin-bottom:1rem">
              ${assignedClients.slice(0,5).map(c => `• ${h(c.name || c.code)}`).join('<br>')}
              ${clientCount > 5 ? `<br>... et ${clientCount - 5} autres` : ''}
            </div>
          </div>
          
          <div style="margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Que faire de ces clients ?</label>
            <div style="display:flex;flex-direction:column;gap:.5rem">
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(240,165,0,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="archive-option" value="archive-clients" checked>
                <span>📦 Archiver aussi les clients</span>
              </label>
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(240,165,0,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="archive-option" value="transfer">
                <span>🔄 Transférer à un autre coach</span>
              </label>
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(240,165,0,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="archive-option" value="no-coach">
                <span>👤 Laisser sans coach</span>
              </label>
            </div>
          </div>
          
          <div id="archive-transfer-select" style="display:none;margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Coach destinataire</label>
            <select id="archive-new-coach" class="inp">
              <option value="">-- Choisir un coach --</option>
              ${coachesList.filter(c => c.uid !== coachUid && !c.archived).map(c => `<option value="${c.uid}">${h(c.name || c.uid)}</option>`).join('')}
            </select>
          </div>
        ` : '<p style="color:var(--muted);font-style:italic;margin-bottom:1.5rem">Ce coach n\'a aucun client assigné.</p>'}
        
        <div style="display:flex;gap:.5rem">
          <button onclick="confirmArchiveCoach('${coachUid}', '${h(coachName)}', ${clientCount})" class="btn btn-warning" style="flex:1">📦 Archiver</button>
          <button onclick="document.getElementById('modal-archive-coach').remove()" class="btn" style="flex:1">Annuler</button>
        </div>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-archive-coach');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  
  // Gérer l'affichage du select de transfert
  if (clientCount > 0) {
    setTimeout(() => {
      const radios = document.querySelectorAll('input[name="archive-option"]');
      radios.forEach(radio => {
        radio.addEventListener('change', () => {
          const transferSelect = document.getElementById('archive-transfer-select');
          if (transferSelect) {
            transferSelect.style.display = radio.value === 'transfer' ? 'block' : 'none';
          }
        });
      });
    }, 100);
  }
}

async function confirmArchiveCoach(coachUid, coachName, clientCount) {
  if (!isAdminUser()) { toast('Action réservée à l\'admin', 'w'); return; }
  
  let option = 'no-action';
  if (clientCount > 0) {
    const selected = document.querySelector('input[name="archive-option"]:checked');
    if (selected) option = selected.value;
  }
  
  try {
    const assignedClients = allClients.filter(c => c.coachUid === coachUid && !c.archived);
    
    // Gérer les clients selon l'option choisie
    if (option === 'archive-clients') {
      // Archiver les clients
      for (const client of assignedClients) {
        client.archived = true;
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
      }
    } else if (option === 'transfer') {
      const newCoachUid = document.getElementById('archive-new-coach')?.value;
      if (!newCoachUid) { toast('Veuillez choisir un coach destinataire', 'w'); return; }
      
      for (const client of assignedClients) {
        client.coachUid = newCoachUid;
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
      }
    } else if (option === 'no-coach' || clientCount === 0) {
      // Laisser sans coach
      for (const client of assignedClients) {
        client.coachUid = '';
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
      }
    }
    
    // Archiver le coach
    const coachRef = window.fdb.doc(window.db, 'apps', APP_ID, 'users', coachUid);
    await window.fdb.updateDoc(coachRef, { archived: true });
    
    // Mettre à jour la liste locale
    const coach = coachesList.find(c => c.uid === coachUid);
    if (coach) coach.archived = true;
    
    toast(`${coachName} archivé avec succès`, 's');
    document.getElementById('modal-archive-coach').remove();
    renderCoachsList();
    renderClientsGrid();
  } catch(e) {
    console.error('Erreur archivage coach:', e);
    toast('Erreur lors de l\'archivage', 'e');
  }
}

async function reactivateCoach(coachUid) {
  if (!isAdminUser()) { toast('Action réservée à l\'admin', 'w'); return; }
  
  const coach = coachesList.find(c => c.uid === coachUid);
  if (!coach) return;
  
  try {
    const coachRef = window.fdb.doc(window.db, 'apps', APP_ID, 'users', coachUid);
    await window.fdb.updateDoc(coachRef, { archived: false });
    
    coach.archived = false;
    toast(`${coach.name || 'Coach'} réactivé avec succès`, 's');
    renderCoachsList();
  } catch(e) {
    console.error('Erreur réactivation coach:', e);
    toast('Erreur lors de la réactivation', 'e');
  }
}

// ── SUPPRIMER COACH (avec options clients) ──────────────

function openDeleteCoachModal(coachUid, coachName) {
  if (!isAdminUser()) { toast('Action réservée à l\'admin', 'w'); return; }
  if (coachUid === currentUser.uid) { toast('Vous ne pouvez pas vous supprimer vous-même', 'w'); return; }
  
  const coach = coachesList.find(c => c.uid === coachUid);
  const assignedClients = allClients.filter(c => c.coachUid === coachUid && !c.archived);
  const clientCount = assignedClients.length;
  
  const modalHtml = `
    <div id="modal-delete-coach" class="modal-overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000">
      <div class="modal" style="max-width:500px;width:90%;background:var(--card);border-radius:1rem;padding:2rem;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem">
          <h3 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase;color:var(--danger)">🗑️ Supprimer ${h(coachName)}</h3>
          <button onclick="document.getElementById('modal-delete-coach').remove()" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:1.25rem">✕</button>
        </div>
        
        <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);padding:1rem;border-radius:.75rem;margin-bottom:1.5rem">
          <p style="color:var(--danger);font-weight:700;margin-bottom:.5rem">⚠️ Cette action est IRRÉVERSIBLE</p>
          <p style="font-size:.8rem;color:var(--muted)">Le coach sera définitivement supprimé. Vous devez choisir ce qu'il advient de ses clients.</p>
        </div>
        
        ${clientCount > 0 ? `
          <div style="background:var(--surface);padding:1rem;border-radius:.75rem;margin-bottom:1.5rem">
            <p style="margin-bottom:1rem"><strong>${clientCount} client${clientCount > 1 ? 's' : ''}</strong> sera${clientCount > 1 ? 'ont' : ''} affecté${clientCount > 1 ? 's' : ''} :</p>
            <div style="font-size:.8rem;color:var(--muted);margin-bottom:1rem">
              ${assignedClients.slice(0,5).map(c => `• ${h(c.name || c.code)}`).join('<br>')}
              ${clientCount > 5 ? `<br>... et ${clientCount - 5} autres` : ''}
            </div>
          </div>
          
          <div style="margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.75rem">Que faire de ces clients ?</label>
            <div style="display:flex;flex-direction:column;gap:.5rem">
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(239,68,68,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="delete-option" value="archive-clients" checked>
                <span>📦 Archiver les clients</span>
              </label>
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(239,68,68,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="delete-option" value="transfer">
                <span>🔄 Transférer à un autre coach</span>
              </label>
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(239,68,68,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="delete-option" value="no-coach">
                <span>👤 Laisser sans coach</span>
              </label>
              <label style="display:flex;align-items:center;gap:.5rem;cursor:pointer;padding:.75rem;background:var(--surface);border-radius:.5rem;transition:all .2s" onmouseover="this.style.background='rgba(239,68,68,0.1)'" onmouseout="this.style.background='var(--surface)'">
                <input type="radio" name="delete-option" value="delete-clients">
                <span style="color:var(--danger)">🗑️ Supprimer aussi les clients (IRREVERSIBLE)</span>
              </label>
            </div>
          </div>
          
          <div id="delete-transfer-select" style="display:none;margin-bottom:1.5rem">
            <label style="display:block;font-size:.6rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted);margin-bottom:.5rem">Coach destinataire</label>
            <select id="delete-new-coach" class="inp">
              <option value="">-- Choisir un coach --</option>
              ${coachesList.filter(c => c.uid !== coachUid && !c.archived).map(c => `<option value="${c.uid}">${h(c.name || c.uid)}</option>`).join('')}
            </select>
          </div>
        ` : '<p style="color:var(--muted);font-style:italic;margin-bottom:1.5rem">Ce coach n\'a aucun client assigné.</p>'}
        
        <div style="display:flex;gap:.5rem">
          <button onclick="confirmDeleteCoach('${coachUid}', '${h(coachName)}', ${clientCount})" class="btn btn-danger" style="flex:1">🗑️ Supprimer</button>
          <button onclick="document.getElementById('modal-delete-coach').remove()" class="btn" style="flex:1">Annuler</button>
        </div>
      </div>
    </div>
  `;
  
  const oldModal = document.getElementById('modal-delete-coach');
  if (oldModal) oldModal.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  
  // Gérer l'affichage du select de transfert
  if (clientCount > 0) {
    setTimeout(() => {
      const radios = document.querySelectorAll('input[name="delete-option"]');
      radios.forEach(radio => {
        radio.addEventListener('change', () => {
          const transferSelect = document.getElementById('delete-transfer-select');
          if (transferSelect) {
            transferSelect.style.display = radio.value === 'transfer' ? 'block' : 'none';
          }
        });
      });
    }, 100);
  }
}

async function confirmDeleteCoach(coachUid, coachName, clientCount) {
  if (!isAdminUser()) { toast('Action réservée à l\'admin', 'w'); return; }
  
  let option = 'no-action';
  if (clientCount > 0) {
    const selected = document.querySelector('input[name="delete-option"]:checked');
    if (selected) option = selected.value;
  }
  
  try {
    const assignedClients = allClients.filter(c => c.coachUid === coachUid && !c.archived);
    let archivedCount = 0;
    let transferredCount = 0;
    let deletedCount = 0;
    
    // Gérer les clients selon l'option choisie
    if (option === 'archive-clients') {
      for (const client of assignedClients) {
        client.archived = true;
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
        archivedCount++;
      }
    } else if (option === 'transfer') {
      const newCoachUid = document.getElementById('delete-new-coach')?.value;
      if (!newCoachUid) { toast('Veuillez choisir un coach destinataire', 'w'); return; }
      
      for (const client of assignedClients) {
        client.coachUid = newCoachUid;
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
        transferredCount++;
      }
    } else if (option === 'delete-clients') {
      // Supprimer les clients définitivement
      for (const client of assignedClients) {
        await window.fdb.deleteDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id));
        deletedCount++;
      }
      // Mettre à jour la liste locale
      allClients = allClients.filter(c => c.coachUid !== coachUid);
    } else if (option === 'no-coach' || clientCount === 0) {
      for (const client of assignedClients) {
        client.coachUid = '';
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
      }
    }
    
    // Supprimer le coach
    await window.fdb.deleteDoc(window.fdb.doc(window.db,'apps',APP_ID,'users',coachUid));
    
    // Mettre à jour la liste locale
    coachesList = coachesList.filter(c => c.uid !== coachUid);
    
    let message = `${coachName} supprimé`;
    if (archivedCount > 0) message += `. ${archivedCount} client(s) archivé(s)`;
    if (transferredCount > 0) message += `. ${transferredCount} client(s) transféré(s)`;
    if (deletedCount > 0) message += `. ${deletedCount} client(s) supprimé(s)`;
    
    toast(message, 's');
    document.getElementById('modal-delete-coach').remove();
    renderCoachsList();
    renderClientsGrid();
  } catch(e) {
    console.error('Erreur suppression coach:', e);
    toast('Erreur lors de la suppression', 'e');
  }
}

// ── TRANSFERT CLIENTS ENTRE COACHS ───────────────────────

function populateTransferCoachSelects() {
  const srcSelect = document.getElementById('tr-coach-src');
  const dstSelect = document.getElementById('tr-coach-dst');
  if (!srcSelect || !dstSelect) return;
  
  const admins = coachesList.filter(c => !c.archived && c.role === 'admin');
  const coaches = coachesList.filter(c => !c.archived && c.role === 'coach');
  
  srcSelect.innerHTML = '<option value="">-- Choisir un coach --</option>' + 
    (admins.length > 0 ? `<optgroup label="👑 Administrateurs">${admins.map(c => `<option value="${c.uid}">${h(c.name || c.uid)} (${allClients.filter(cl => cl.coachUid === c.uid && !cl.archived).length} clients)</option>`).join('')}</optgroup>` : '') +
    (coaches.length > 0 ? `<optgroup label="📋 Coachs">${coaches.map(c => `<option value="${c.uid}">${h(c.name || c.uid)} (${allClients.filter(cl => cl.coachUid === c.uid && !cl.archived).length} clients)</option>`).join('')}</optgroup>` : '');
  
  dstSelect.innerHTML = '<option value="">-- Sans coach --</option>' + 
    (admins.length > 0 ? `<optgroup label="👑 Administrateurs">${admins.map(c => `<option value="${c.uid}">${h(c.name || c.uid)}</option>`).join('')}</optgroup>` : '') +
    (coaches.length > 0 ? `<optgroup label="📋 Coachs">${coaches.map(c => `<option value="${c.uid}">${h(c.name || c.uid)}</option>`).join('')}</optgroup>` : '');
}

function loadTransferCoachClients() {
  const coachUid = document.getElementById('tr-coach-src')?.value;
  const container = document.getElementById('tr-coach-clients-container');
  const btn = document.getElementById('tr-coach-btn');
  
  if (!coachUid) {
    if (container) container.innerHTML = '<p style="color:var(--muted);font-style:italic;font-size:.8rem">Sélectionnez un coach source pour voir ses clients.</p>';
    if (btn) btn.disabled = true;
    return;
  }
  
  const clients = allClients.filter(c => c.coachUid === coachUid && !c.archived);
  
  if (clients.length === 0) {
    container.innerHTML = '<p style="color:var(--muted);font-style:italic;font-size:.8rem">Ce coach n\'a aucun client actif.</p>';
    btn.disabled = true;
    return;
  }
  
  _selectedClientsForTransfer = new Set(clients.map(c => c.id));
  
  container.innerHTML = `
    <div style="margin-bottom:.75rem">
      <label style="font-size:.65rem;font-family:'Barlow Condensed',sans-serif;font-weight:900;text-transform:uppercase;color:var(--muted)">
        ${clients.length} client${clients.length > 1 ? 's' : ''} à transférer
      </label>
      <div style="display:flex;gap:.5rem;margin-top:.5rem">
        <button onclick="selectAllTransferClients(true)" class="btn btn-ghost btn-sm">Tout sélectionner</button>
        <button onclick="selectAllTransferClients(false)" class="btn btn-ghost btn-sm">Tout désélectionner</button>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:.5rem;max-height:300px;overflow-y:auto;padding:.5rem;background:var(--surface);border-radius:.5rem">
      ${clients.map(c => `
        <label style="display:flex;align-items:center;gap:.75rem;padding:.75rem;background:var(--card);border-radius:.5rem;cursor:pointer;transition:all .2s" 
               onmouseover="this.style.background='rgba(240,165,0,0.1)'" onmouseout="this.style.background='var(--card)'">
          <input type="checkbox" value="${c.id}" checked onchange="toggleTransferClient('${c.id}')">
          <div style="flex:1">
            <div style="font-weight:700;font-family:'Barlow Condensed',sans-serif">${h(c.name || c.code)}</div>
            <div style="font-size:.7rem;color:var(--muted)">${c.email || 'Pas d\'email'}</div>
          </div>
        </label>
      `).join('')}
    </div>
  `;
  
  btn.disabled = false;
}

function toggleTransferClient(clientId) {
  if (_selectedClientsForTransfer.has(clientId)) {
    _selectedClientsForTransfer.delete(clientId);
  } else {
    _selectedClientsForTransfer.add(clientId);
  }
  updateTransferButton();
}

function selectAllTransferClients(select) {
  const checkboxes = document.querySelectorAll('#tr-coach-clients-container input[type="checkbox"]');
  checkboxes.forEach(cb => {
    cb.checked = select;
    if (select) _selectedClientsForTransfer.add(cb.value);
    else _selectedClientsForTransfer.delete(cb.value);
  });
  updateTransferButton();
}

function updateTransferButton() {
  const btn = document.getElementById('tr-coach-btn');
  if (btn) btn.disabled = _selectedClientsForTransfer.size === 0;
}

async function transferCoachClients() {
  const srcCoachUid = document.getElementById('tr-coach-src')?.value;
  const dstCoachUid = document.getElementById('tr-coach-dst')?.value;
  
  if (!srcCoachUid) { toast('Veuillez sélectionner un coach source', 'w'); return; }
  if (_selectedClientsForTransfer.size === 0) { toast('Veuillez sélectionner au moins un client', 'w'); return; }
  
  const count = _selectedClientsForTransfer.size;
  const srcName = coachesList.find(c => c.uid === srcCoachUid)?.name || 'Source';
  const dstName = dstCoachUid ? (coachesList.find(c => c.uid === dstCoachUid)?.name || 'Destination') : 'Sans coach';
  
  const confirmed = confirm(`Transférer ${count} client${count > 1 ? 's' : ''} de ${srcName} vers ${dstName} ?`);
  if (!confirmed) return;
  
  try {
    let transferred = 0;
    for (const clientId of _selectedClientsForTransfer) {
      const client = allClients.find(c => c.id === clientId);
      if (client) {
        client.coachUid = dstCoachUid;
        await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',client.id), client);
        transferred++;
      }
    }
    
    toast(`${transferred} client${transferred > 1 ? 's' : ''} transféré${transferred > 1 ? 's' : ''} avec succès`, 's');
    
    // Réinitialiser
    _selectedClientsForTransfer.clear();
    document.getElementById('tr-coach-src').value = '';
    document.getElementById('tr-coach-dst').value = '';
    loadTransferCoachClients();
    renderClientsGrid();
    renderCoachsList();
  } catch(e) {
    console.error('Erreur transfert clients:', e);
    toast('Erreur lors du transfert', 'e');
  }
}
