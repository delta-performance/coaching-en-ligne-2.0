window.crmState = { prospects: [], appointments: [], tunnel: Object.assign({}, window.TUNNEL_DEFAULTS || {}) };

const crmRef = (...path) => window.fdb.doc(window.db, 'apps', APP_ID, ...path);
const slotId = a => `${a.date}_${a.time}`;
const crmTodayKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function focusNewProspect() {
  switchCoachTab('crm');
  openCrmTab('prospects');
  requestAnimationFrame(() => document.getElementById('prospect-name')?.focus());
}

async function crmLoad() {
  if (!currentUser?.isCoach) return;
  try {
    const prospectsRef = window.fdb.collection(window.db, 'apps', APP_ID, 'prospects');
    const appointmentsRef = window.fdb.collection(window.db, 'apps', APP_ID, 'appointments');
    const tunnelRef = crmRef('settings', 'tunnel');
    const [pSnap, aSnap, tSnap] = await Promise.all([
      window.fdb.getDocs(isAdminUser()
        ? prospectsRef
        : window.fdb.where(prospectsRef, 'ownerUid', '==', currentUser.uid)),
      window.fdb.getDocs(isAdminUser()
        ? appointmentsRef
        : window.fdb.where(appointmentsRef, 'ownerUid', '==', currentUser.uid)),
      window.fdb.getDoc(tunnelRef).catch(() => null)
    ]);
    crmState.prospects = []; pSnap.forEach(d => crmState.prospects.push({ id: d.id, ...d.data() }));
    crmState.appointments = []; aSnap.forEach(d => crmState.appointments.push({ id: d.id, ...d.data() }));
    crmState.tunnel = Object.assign({}, window.TUNNEL_DEFAULTS || {}, tSnap && tSnap.exists ? tSnap.data() : {});
    if (isAdminUser() && !crmState.tunnel.ownerUid) {
      crmState.tunnel.ownerUid = currentUser.uid;
      crmState.tunnel.updatedAt = new Date().toISOString();
      await tunnelRef.set({ ownerUid: currentUser.uid, updatedAt: crmState.tunnel.updatedAt }, { merge: true });
    }
    if (isAdminUser() && crmState.tunnel.ownerUid) {
      const legacyTunnelRecords = [
        ...crmState.prospects.filter(item => item.source === 'tunnel' && !item.ownerUid).map(item => ['prospects', item]),
        ...crmState.appointments.filter(item => item.source === 'tunnel' && !item.ownerUid).map(item => ['appointments', item])
      ];
      await Promise.all(legacyTunnelRecords.map(async ([collection, item]) => {
        await crmRef(collection, item.id).set({ ownerUid: crmState.tunnel.ownerUid }, { merge: true });
        item.ownerUid = crmState.tunnel.ownerUid;
      }));
    }
    renderProspects(); renderAppointments(); renderTunnelSettings();
    renderCoachToday();
  } catch (e) { console.error(e); toast('Erreur chargement CRM', 'e'); }
}

async function createProspect() {
  const name = document.getElementById('prospect-name')?.value.trim();
  const email = document.getElementById('prospect-email')?.value.trim().toLowerCase();
  const phone = document.getElementById('prospect-phone')?.value.trim() || '';
  const objective = document.getElementById('prospect-objective')?.value.trim() || '';
  const source = document.getElementById('prospect-source')?.value || 'manual';
  const nextAction = document.getElementById('prospect-next-action')?.value.trim() || '';
  const followUpDate = document.getElementById('prospect-follow-up-date')?.value || '';
  if (!name || !email) { toast('Nom et email requis', 'w'); return; }
  const duplicate = crmState.prospects.find(p =>
    String(p.email || '').toLowerCase() === email ||
    (phone && String(p.phone || '').replace(/\D/g, '') === phone.replace(/\D/g, ''))
  );
  if (duplicate) {
    toast(`Prospect déjà présent : ${duplicate.name}`, 'w');
    return;
  }
  const id = 'prospect_' + Date.now();
  const createdAt = new Date().toISOString();
  const prospect = {
    name, email, phone, objective, status: 'new', source, nextAction, followUpDate,
    createdAt, updatedAt: createdAt, ownerUid: currentUser.uid, activityLog: []
  };
  try {
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'prospects', id), prospect);
  } catch (e) {
    console.error(e);
    toast('Impossible d’ajouter ce prospect. Vérifie les règles Firestore.', 'e');
    return;
  }
  crmState.prospects.unshift({ id, ...prospect });
  ['prospect-name', 'prospect-email', 'prospect-phone', 'prospect-objective', 'prospect-next-action', 'prospect-follow-up-date'].forEach(x => { const el = document.getElementById(x); if (el) el.value = ''; });
  const sourceEl = document.getElementById('prospect-source'); if (sourceEl) sourceEl.value = 'manual';
  renderProspects(); renderCoachToday(); toast('Prospect ajouté', 's');
}

async function updateProspectStatus(id, status) {
  const p = crmState.prospects.find(x => x.id === id); if (!p) return;
  const previous = p.status;
  p.status = status; p.updatedAt = new Date().toISOString();
  try {
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'prospects', id), p);
    renderProspects(); renderCoachToday();
  } catch (e) {
    p.status = previous;
    console.error(e);
    toast('Erreur de mise à jour du prospect', 'e');
    renderProspects();
  }
}

async function saveProspectFollowup(id) {
  const p = crmState.prospects.find(x => x.id === id); if (!p) return;
  const nextAction = document.getElementById(`prospect-next-${id}`)?.value.trim() || '';
  const followUpDate = document.getElementById(`prospect-due-${id}`)?.value || '';
  const note = document.getElementById(`prospect-note-${id}`)?.value.trim() || '';
  const lostReason = document.getElementById(`prospect-lost-${id}`)?.value.trim() || '';
  const updatedAt = new Date().toISOString();
  const activityLog = [...(Array.isArray(p.activityLog) ? p.activityLog : [])];
  if (note) activityLog.push({ text: note, at: updatedAt, by: currentUser.uid });
  const patch = {
    nextAction, followUpDate, lostReason, updatedAt,
    activityLog: activityLog.slice(-30)
  };
  try {
    await crmRef('prospects', id).set(patch, { merge: true });
    Object.assign(p, patch);
    renderProspects(); renderCoachToday();
    toast(note ? 'Suivi enregistré' : 'Relance mise à jour', 's');
  } catch (e) { console.error(e); toast('Impossible d’enregistrer le suivi', 'e'); }
}

function convertProspect(id) {
  const p = crmState.prospects.find(x => x.id === id); if (!p) return;
  openClientFromLead(p, { prospectId: id });
}

function convertAppointment(id) {
  const a = crmState.appointments.find(x => x.id === id); if (!a) return;
  openClientFromLead(a, { appointmentId: id, prospectId: a.prospectId || '' });
}

function isExistingClientEmail(email) {
  const e = String(email || '').toLowerCase();
  return !!e && typeof allClients !== 'undefined' && allClients.some(c => String(c.email || '').toLowerCase() === e);
}

function generateClientPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(32)), n => chars[n % chars.length]).join('');
}

function openClientFromLead(lead, refs) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  set('nc-prenom', lead.name);
  set('nc-email', lead.email);
  set('nc-phone', lead.phone);
  set('nc-code', '');
  set('nc-objectif', [lead.objectiveType, lead.objective].filter(Boolean).join(' — '));
  window._crmPendingConversion = { email: String(lead.email || '').toLowerCase(), ...refs };
  openModal('modal-add-client');
}

async function crmAfterClientCreated(email, clientId) {
  const pending = window._crmPendingConversion;
  window._crmPendingConversion = null;
  if (!pending || pending.email !== String(email || '').toLowerCase()) return;
  const now = new Date().toISOString();
  try {
    if (pending.prospectId) {
      await crmRef('prospects', pending.prospectId).set({ status: 'converted', clientId, updatedAt: now }, { merge: true });
      const p = crmState.prospects.find(x => x.id === pending.prospectId); if (p) Object.assign(p, { status: 'converted', clientId });
    }
    const appts = crmState.appointments.filter(a => a.id === pending.appointmentId || (pending.prospectId && a.prospectId === pending.prospectId));
    for (const a of appts) { await crmRef('appointments', a.id).set({ clientId, updatedAt: now }, { merge: true }); a.clientId = clientId; }
  } catch (e) { console.error(e); }
  renderProspects(); renderAppointments();
}

function answersHtml(x) {
  const qa = Array.isArray(x.answers) ? x.answers : [];
  if (!qa.length) return x.source === 'tunnel' ? '<div style="font-size:.72rem;color:var(--muted);margin-top:.35rem;font-style:italic">Questionnaire pas encore rempli</div>' : '';
  return `<details style="font-size:.75rem;color:var(--muted);margin-top:.35rem"><summary style="cursor:pointer;color:var(--gold)">Voir l'entretien (${qa.length} réponses)</summary><div style="margin-top:.35rem;display:grid;gap:.25rem">${qa.map(r => `<div><span style="opacity:.75">${h(r.q)}</span><br><b style="color:var(--text);font-weight:600">${h(r.a)}</b></div>`).join('')}</div></details>`;
}

function renderProspects() {
  const el = document.getElementById('prospects-list'); if (!el) return;
  const statuses = { new: 'Nouveau', contacted: 'Contacté', booked: 'RDV pris', proposal: 'Proposition', converted: 'Client', lost: 'Perdu' };
  el.innerHTML = crmState.prospects.slice().sort((a, b) =>
    String(a.followUpDate || '9999-12-31').localeCompare(String(b.followUpDate || '9999-12-31')) ||
    String(b.createdAt).localeCompare(String(a.createdAt))
  ).map(p => `
    <div class="card" style="padding:1rem;display:flex;gap:1rem;align-items:center;flex-wrap:wrap">
      <div style="flex:1;min-width:240px"><strong>${h(p.name)}</strong><div style="font-size:.75rem;color:var(--muted)">${h(p.email)} ${p.phone ? '· ' + h(p.phone) : ''}</div><div style="font-size:.75rem;color:var(--muted);margin-top:.35rem">${p.objectiveType ? `<b style="color:var(--gold)">${h(p.objectiveType)}</b> · ` : ''}${h(p.objective || 'Objectif non renseigné')}</div><div style="font-size:.7rem;color:var(--muted);margin-top:.25rem">Source : ${h(p.source || 'non renseignée')}${p.createdAt ? ` · Ajouté le ${h(new Date(p.createdAt).toLocaleDateString('fr-FR'))}` : ''}</div>${p.level || p.blocker ? `<div style="font-size:.75rem;color:var(--muted);margin-top:.25rem">${p.level ? h(p.level) : ''}${p.level && p.blocker ? ' · ' : ''}${p.blocker ? 'Frein : ' + h(p.blocker) : ''}</div>` : ''}${p.lostReason ? `<div style="font-size:.75rem;color:var(--muted);margin-top:.25rem">Motif de perte : ${h(p.lostReason)}</div>` : ''}${p.activityLog?.length ? `<div style="font-size:.7rem;color:var(--muted);margin-top:.3rem">Dernière note : ${h(p.activityLog[p.activityLog.length - 1].text)}</div>` : ''}${answersHtml(p)}</div>
      <select class="inp" style="width:auto" onchange="updateProspectStatus('${p.id}', this.value)">${Object.entries(statuses).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      ${p.status !== 'converted' && !isExistingClientEmail(p.email) ? `<button class="btn btn-gold btn-sm" onclick="convertProspect('${p.id}')">+ Créer le client</button>` : '<span class="badge badge-client">CLIENT</span>'}
      ${p.status !== 'converted' && p.status !== 'lost' ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.5rem;width:100%">
        <input class="inp" id="prospect-next-${p.id}" value="${h(p.nextAction || '')}" maxlength="120" placeholder="Prochaine action">
        <input class="inp" id="prospect-due-${p.id}" type="date" value="${h(p.followUpDate || '')}" aria-label="Date de relance">
        <input class="inp" id="prospect-note-${p.id}" maxlength="500" placeholder="Ajouter une note">
        <button class="btn btn-ghost btn-sm" onclick="saveProspectFollowup('${p.id}')">Enregistrer le suivi</button>
      </div>` : ''}
      ${p.status === 'lost' ? `<div style="display:flex;gap:.5rem;width:100%"><input class="inp" id="prospect-lost-${p.id}" maxlength="300" value="${h(p.lostReason || '')}" placeholder="Motif de perte"><button class="btn btn-ghost btn-sm" onclick="saveProspectFollowup('${p.id}')">Enregistrer le motif</button></div>` : ''}
    </div>`).join('') || '<p style="color:var(--muted);font-style:italic">Aucun prospect pour le moment.</p>';
}

async function createAppointment() {
  const name = document.getElementById('appointment-name')?.value.trim();
  const email = document.getElementById('appointment-email')?.value.trim().toLowerCase();
  const phone = document.getElementById('appointment-phone')?.value.trim() || '';
  const date = document.getElementById('appointment-date')?.value;
  const time = document.getElementById('appointment-time')?.value;
  if (!name || !email || !date || !time) { toast('Nom, email, date et heure requis', 'w'); return; }
  const id = 'appointment_' + Date.now();
  const createdAt = new Date().toISOString();
  const existingProspect = crmState.prospects.find(p => String(p.email || '').toLowerCase() === email);
  const appointment = {
    name, email, phone, date, time, status: 'booked', source: 'coach', createdAt,
    ownerUid: currentUser.uid, ...(existingProspect ? { prospectId: existingProspect.id } : {})
  };
  try {
    await window.db.runTransaction(async transaction => {
      const slotRef = crmRef('tunnel_slots', slotId(appointment));
      const existingSlot = await transaction.get(slotRef);
      if (existingSlot.exists) throw new Error('SLOT_TAKEN');
      transaction.set(slotRef, { date, time, createdAt });
      transaction.set(crmRef('appointments', id), appointment);
    });
  } catch (e) {
    toast(e.message === 'SLOT_TAKEN' ? 'Ce créneau est déjà réservé.' : 'Impossible d’enregistrer le rendez-vous.', 'e');
    return;
  }
  crmState.appointments.push({ id, ...appointment });
  ['appointment-name', 'appointment-email', 'appointment-phone', 'appointment-date', 'appointment-time'].forEach(x => { const el = document.getElementById(x); if (el) el.value = ''; });
  renderAppointments(); renderCoachToday(); toast('Rendez-vous enregistré', 's');
}

const APPOINTMENT_STATUSES = { booked: 'Réservé', confirmed: 'Confirmé', done: 'Effectué', noshow: 'Absent', cancelled: 'Annulé' };

function appointmentDateParts(appointment) {
  const start = `${String(appointment.date || '').replace(/-/g, '')}T${String(appointment.time || '09:00').replace(':', '')}00`;
  const [hours, minutes] = String(appointment.time || '09:00').split(':').map(Number);
  const endDate = new Date(`${appointment.date}T${String(hours || 0).padStart(2, '0')}:${String(minutes || 0).padStart(2, '0')}:00`);
  endDate.setMinutes(endDate.getMinutes() + 30);
  const end = `${endDate.getFullYear()}${String(endDate.getMonth() + 1).padStart(2, '0')}${String(endDate.getDate()).padStart(2, '0')}T${String(endDate.getHours()).padStart(2, '0')}${String(endDate.getMinutes()).padStart(2, '0')}00`;
  return { start, end };
}

function downloadAppointmentIcs(id) {
  const appointment = crmState.appointments.find(a => a.id === id); if (!appointment) return;
  const { start, end } = appointmentDateParts(appointment);
  const escape = value => String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, '\\$&');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DELTA Performance//Rendez-vous//FR',
    'BEGIN:VEVENT', `UID:${escape(id)}@delta-performance`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${escape(`Bilan coaching DELTA — ${appointment.name}`)}`,
    `DESCRIPTION:${escape(`Rendez-vous de coaching avec ${appointment.name}. Contact : ${appointment.email || ''}`)}`,
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = `rendez-vous-delta-${appointment.date}.ics`;
  link.click(); URL.revokeObjectURL(url);
}

function prepareAppointmentEmail(id, kind = 'confirm') {
  const a = crmState.appointments.find(item => item.id === id); if (!a) return;
  const date = new Date(`${a.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const subject = kind === 'reminder' ? 'Rappel de notre rendez-vous' : 'Confirmation de notre rendez-vous';
  const body = kind === 'reminder'
    ? `Bonjour ${a.name},\n\nPetit rappel : notre rendez-vous est prévu ${date} à ${a.time}.\n\nÀ bientôt !`
    : `Bonjour ${a.name},\n\nJe te confirme notre rendez-vous ${date} à ${a.time}. Tu peux ajouter le fichier calendrier téléchargé à ton agenda.\n\nÀ bientôt !`;
  window.location.href = `mailto:${encodeURIComponent(a.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function updateAppointmentStatus(id, status) {
  const a = crmState.appointments.find(x => x.id === id); if (!a) return;
  const updatedAt = new Date().toISOString();
  try {
    await window.db.runTransaction(async transaction => {
      const appointmentRef = crmRef('appointments', id);
      const slotRef = crmRef('tunnel_slots', slotId(a));
      const snapshot = await transaction.get(appointmentRef);
      if (!snapshot.exists) throw new Error('RDV_NOT_FOUND');
      const wasCancelled = snapshot.data()?.status === 'cancelled';
      if (status === 'cancelled') {
        transaction.delete(slotRef);
      } else if (wasCancelled) {
        const slotSnapshot = await transaction.get(slotRef);
        if (slotSnapshot.exists) throw new Error('SLOT_TAKEN');
        transaction.set(slotRef, { date: a.date, time: a.time, createdAt: updatedAt });
      }
      transaction.update(appointmentRef, { status, updatedAt });
    });
    a.status = status; a.updatedAt = updatedAt;
    toast(status === 'cancelled' ? 'RDV annulé — créneau libéré' : 'Statut mis à jour', 's');
  } catch (e) {
    console.error(e);
    toast(e.message === 'SLOT_TAKEN' ? 'Ce créneau est désormais occupé.' : 'Erreur de mise à jour', 'e');
  }
  renderAppointments(); renderCoachToday();
}

async function deleteAppointment(id) {
  const a = crmState.appointments.find(x => x.id === id); if (!a) return;
  if (!confirm(`Supprimer le RDV de ${a.name} (${a.date} ${a.time}) ?`)) return;
  try {
    await window.db.runTransaction(async transaction => {
      const appointmentRef = crmRef('appointments', id);
      const snapshot = await transaction.get(appointmentRef);
      if (!snapshot.exists) return;
      transaction.delete(appointmentRef);
      if (snapshot.data()?.status !== 'cancelled') transaction.delete(crmRef('tunnel_slots', slotId(a)));
    });
    crmState.appointments = crmState.appointments.filter(x => x.id !== id);
    renderAppointments(); renderCoachToday(); toast('RDV supprimé', 's');
  } catch (e) { console.error(e); toast('Erreur de suppression', 'e'); }
}

function renderAppointments() {
  const el = document.getElementById('appointments-list'); if (!el) return;
  const filter = document.getElementById('appointments-filter')?.value || 'upcoming';
  const today = crmTodayKey();
  let rows = crmState.appointments.slice().sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  if (filter === 'upcoming') rows = rows.filter(a => a.date >= today && a.status !== 'cancelled');
  if (filter === 'past') rows = rows.filter(a => a.date < today).reverse();
  if (filter === 'tunnel') rows = rows.filter(a => a.source === 'tunnel').reverse();
  const badge = document.getElementById('crm-new-badge');
  const pending = crmState.appointments.filter(a => a.source === 'tunnel' && a.status === 'booked' && a.date >= today).length;
  if (badge) { badge.textContent = pending; badge.style.display = pending ? '' : 'none'; }
  const colors = { booked: 'var(--gold)', confirmed: 'var(--green)', done: 'var(--blue)', noshow: 'var(--orange)', cancelled: 'var(--muted)' };
  el.innerHTML = rows.map(a => `<div class="card" style="padding:1rem;display:flex;justify-content:space-between;gap:1rem;align-items:center;flex-wrap:wrap;${a.status === 'cancelled' ? 'opacity:.55' : ''}">
      <div style="flex:1;min-width:220px"><strong>${h(a.name)}</strong> ${a.source === 'tunnel' ? '<span class="badge" style="background:rgba(240,165,0,.12);color:var(--gold);margin-left:.35rem">TUNNEL</span>' : ''}
        <div style="font-size:.75rem;color:var(--muted)">${h(a.email || '')}${a.phone ? ' · <a href="tel:' + h(a.phone) + '" style="color:inherit">' + h(a.phone) + '</a>' : ''}</div>
        ${a.objective || a.objectiveType ? `<div style="font-size:.75rem;color:var(--muted);margin-top:.35rem">${a.objectiveType ? `<b style="color:var(--gold)">${h(a.objectiveType)}</b> · ` : ''}${h(a.objective || '')}</div>` : ''}${answersHtml(a)}</div>
      <span class="badge" style="background:rgba(16,185,129,.12);color:${colors[a.status] || 'var(--green)'}">${h(a.date)} · ${h(a.time)}</span>
      <select class="inp" style="width:auto" onchange="updateAppointmentStatus('${a.id}', this.value)">${Object.entries(APPOINTMENT_STATUSES).map(([k, v]) => `<option value="${k}" ${(a.status || 'booked') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      ${a.clientId || isExistingClientEmail(a.email) ? '<span class="badge badge-client">CLIENT</span>' : `<button class="btn btn-gold btn-sm" onclick="convertAppointment('${a.id}')">+ Créer le client</button>`}
      ${a.status !== 'cancelled' ? `<button class="btn btn-ghost btn-sm" onclick="downloadAppointmentIcs('${a.id}')">Calendrier</button><button class="btn btn-ghost btn-sm" onclick="prepareAppointmentEmail('${a.id}','${a.status === 'booked' ? 'confirm' : 'reminder'}')">Préparer email</button>` : ''}
      <button class="btn btn-ghost btn-sm" title="Supprimer" onclick="deleteAppointment('${a.id}')">✕</button>
    </div>`).join('') || '<p style="color:var(--muted);font-style:italic">Aucun rendez-vous.</p>';
}

function renderCoachToday() {
  const root = document.getElementById('coach-today-content');
  if (!root) return;
  const now = new Date();
  const today = crmTodayKey();
  const dayAppointments = crmState.appointments
    .filter(a => a.date === today && a.status !== 'cancelled')
    .sort((a, b) => String(a.time).localeCompare(String(b.time)));
  const dueProspects = crmState.prospects
    .filter(p => !['converted', 'lost'].includes(p.status) && p.followUpDate && p.followUpDate <= today)
    .sort((a, b) => String(a.followUpDate).localeCompare(String(b.followUpDate)));
  const freshProspects = crmState.prospects
    .filter(p => p.status === 'new' && !p.nextAction)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const clients = (typeof allClients !== 'undefined' ? allClients : []).filter(c => !c.archived);
  const weekday = now.getDay();
  const scheduled = clients.filter(c => c.coachStatus !== 'paused' && Array.isArray(c.followUpDays) && c.followUpDays.includes(weekday));
  const manualFollowups = clients.filter(c => c.coachStatus === 'followup' && !(Array.isArray(c.followUpDays) && c.followUpDays.length));
  const todayQueue = [...new Map([...scheduled, ...manualFollowups].map(c => [c.id, c])).values()];
  const completedFollowups = todayQueue.filter(c => c.coachLastFollowUpDate === today);
  const pendingFollowups = todayQueue.filter(c => c.coachLastFollowUpDate !== today)
    .sort((a, b) => String(a.name || a.code).localeCompare(String(b.name || b.code), 'fr', { sensitivity: 'base' }));
  const followupWeek = COACH_FOLLOWUP_DAYS.map(day => ({
    ...day,
    count: clients.filter(c => c.coachStatus !== 'paused' && Array.isArray(c.followUpDays) && c.followUpDays.includes(day.value)).length
  }));
  const greeting = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const appointmentsHtml = dayAppointments.map(a => `
    <article class="card" style="padding:1rem;display:flex;align-items:center;gap:.75rem;flex-wrap:wrap">
      <strong style="color:var(--gold);min-width:4.5rem">${h(a.time)}</strong>
      <span style="flex:1;min-width:140px"><b>${h(a.name)}</b><small style="display:block;color:var(--muted)">${h(a.objectiveType || a.email || 'Bilan découverte')}</small></span>
      <span class="badge">${h(APPOINTMENT_STATUSES[a.status] || 'Réservé')}</span>
      ${a.status === 'booked' ? `<button class="btn btn-gold btn-sm" onclick="updateAppointmentStatus('${a.id}','confirmed')">Confirmer</button>` : ''}
      <button class="btn btn-ghost btn-sm" onclick="downloadAppointmentIcs('${a.id}')">Calendrier</button>
      <button class="btn btn-ghost btn-sm" onclick="prepareAppointmentEmail('${a.id}','reminder')">Préparer rappel</button>
    </article>`).join('') || '<p style="color:var(--muted)">Aucun rendez-vous aujourd’hui.</p>';
  const dueHtml = dueProspects.slice(0, 8).map(p => `
    <article class="card" style="padding:1rem;display:flex;align-items:center;gap:.75rem;flex-wrap:wrap">
      <span style="flex:1;min-width:170px"><b>${h(p.name)}</b><small style="display:block;color:var(--muted)">${h(p.nextAction || 'À contacter')} · ${h(p.followUpDate)}</small></span>
      <a class="btn btn-ghost btn-sm" href="mailto:${encodeURIComponent(p.email || '')}?subject=${encodeURIComponent('Suite à notre échange')}" style="text-decoration:none">Écrire</a>
      <button class="btn btn-gold btn-sm" onclick="convertProspect('${p.id}')">Créer le client</button>
    </article>`).join('') || '<p style="color:var(--muted)">Aucune relance échue.</p>';
  const freshHtml = freshProspects.slice(0, 5).map(p =>
    `<button class="btn btn-ghost btn-sm" onclick="switchCoachTab('crm');openCrmTab('prospects')">${h(p.name)} · nouveau</button>`
  ).join('') || '<p style="color:var(--muted)">Tous les nouveaux prospects ont une prochaine action.</p>';
  const clientFollowHtml = pendingFollowups.map(c => `
    <article class="card" style="padding:.85rem;display:flex;align-items:center;gap:.75rem;flex-wrap:wrap">
      <span style="flex:1;min-width:130px"><b>${h(c.name || c.code)}</b><small style="display:block;color:var(--muted)">${Array.isArray(c.followUpDays) && c.followUpDays.includes(weekday) ? 'Suivi planifié' : 'Relance ponctuelle'}</small></span>
      <button class="btn btn-ghost btn-sm" onclick="openClientFiche('${c.id}')">Ouvrir la fiche</button>
      <button class="btn btn-gold btn-sm" onclick="markClientFollowUpDone('${c.id}')">Suivi fait</button>
    </article>`).join('') || '<p style="color:var(--muted)">Aucun client prévu aujourd’hui. Programme les jours depuis la liste clients.</p>';
  const completedHtml = completedFollowups.map(c => `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:.75rem;padding:.55rem 0;border-top:1px solid var(--border)">
      <span>${h(c.name || c.code)} <small style="color:var(--green)">· fait</small></span>
      <button class="btn btn-ghost btn-sm" onclick="openClientFiche('${c.id}')">Rouvrir</button>
    </div>`).join('');
  const weekHtml = followupWeek.map(day => `
    <div style="min-width:68px;text-align:center;padding:.55rem .35rem;border-radius:.7rem;background:${day.value === weekday ? 'rgba(240,165,0,.14)' : 'var(--surface)'};border:1px solid ${day.value === weekday ? 'var(--gold)' : 'var(--border)'}">
      <b style="display:block;font-size:.7rem">${day.label}</b><span style="font-size:.9rem;font-weight:800">${day.count}</span>
    </div>`).join('');
  const savedClient = clients.find(c => c.id === window._coachLastClientId);
  const clientCount = clients.length;
  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:end;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem">
      <div><span class="mobile-eyebrow">TON POSTE DE PILOTAGE</span><h3 style="font-size:2rem;font-weight:900;font-style:italic;text-transform:uppercase;margin:.2rem 0">Aujourd’hui</h3><p style="color:var(--muted);margin:0">${h(greeting)} · ${clientCount} client${clientCount === 1 ? '' : 's'} actif${clientCount === 1 ? '' : 's'}</p></div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn btn-primary btn-sm" onclick="switchCoachTab('clients')">Ouvrir mes clients</button><button class="btn btn-gold btn-sm" onclick="focusNewProspect()">Ajouter un prospect</button></div>
    </div>
    <div class="grid-2" style="align-items:start">
      <section class="card" style="padding:1rem;grid-column:1/-1">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap">
          <div><h4 style="margin:0 0 .2rem;text-transform:uppercase">Focus clients <span class="badge">${completedFollowups.length}/${todayQueue.length}</span></h4><p style="margin:0;color:var(--muted);font-size:.8rem">${todayQueue.length ? `${pendingFollowups.length} client${pendingFollowups.length === 1 ? '' : 's'} à voir aujourd’hui` : 'Répartis tes clients sur la semaine depuis leur carte.'}</p></div>
          ${todayQueue.length ? `<div style="min-width:140px;flex:0 1 220px;height:.55rem;border-radius:99px;background:var(--surface);overflow:hidden"><div style="height:100%;width:${Math.round(completedFollowups.length / todayQueue.length * 100)}%;background:var(--gold);transition:width .25s"></div></div>` : ''}
        </div>
        <div style="display:flex;gap:.45rem;flex-wrap:wrap;margin:.85rem 0">${weekHtml}</div>
        <div style="display:grid;gap:.45rem">${clientFollowHtml}</div>
        ${completedHtml ? `<details style="margin-top:.8rem"><summary style="cursor:pointer;color:var(--muted);font-size:.78rem">Suivis terminés (${completedFollowups.length})</summary>${completedHtml}</details>` : ''}
      </section>
      <section class="card" style="padding:1rem"><h4 style="margin:0 0 .75rem;text-transform:uppercase">Rendez-vous du jour <span class="badge">${dayAppointments.length}</span></h4><div style="display:grid;gap:.6rem">${appointmentsHtml}</div></section>
      <section class="card" style="padding:1rem"><h4 style="margin:0 0 .75rem;text-transform:uppercase">Relances à faire <span class="badge">${dueProspects.length}</span></h4><div style="display:grid;gap:.6rem">${dueHtml}</div></section>
      <section class="card" style="padding:1rem"><h4 style="margin:0 0 .75rem;text-transform:uppercase">Nouveaux prospects sans prochaine étape</h4><div style="display:flex;gap:.5rem;flex-wrap:wrap">${freshHtml}</div></section>
      <section class="card" style="padding:1rem"><h4 style="margin:0 0 .75rem;text-transform:uppercase">Accès rapides</h4><div style="display:flex;gap:.5rem;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" onclick="switchCoachTab('messages')">Messages clients</button>
        <button class="btn btn-ghost btn-sm" onclick="switchCoachTab('tests')">Tests à suivre</button>
        <button class="btn btn-ghost btn-sm" onclick="switchCoachTab('crm');openCrmTab('appointments')">Tous les rendez-vous</button>
        ${savedClient ? `<button class="btn btn-ghost btn-sm" onclick="openClientFiche('${savedClient.id}')">Reprendre ${h(savedClient.name || savedClient.code)}</button>` : ''}
      </div></section>
    </div>`;
}

const WEEKDAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const TUNNEL_TEXT_FIELDS = ['web3formsKey', 'publicUrl'];

function renderTunnelSettings() {
  const t = crmState.tunnel;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
  const enabled = document.getElementById('tunnel-enabled'); if (enabled) enabled.checked = t.enabled !== false;
  TUNNEL_TEXT_FIELDS.forEach(k => set('tunnel-' + k, t[k]));
  set('tunnel-slots', (t.slots || []).join(', '));
  set('tunnel-blockedDates', (t.blockedDates || []).join('\n'));
  set('tunnel-maxDaysAhead', t.maxDaysAhead);
  set('tunnel-minHoursBefore', t.minHoursBefore);
  const days = document.getElementById('tunnel-closedWeekdays');
  if (days) days.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<label style="display:flex;gap:.35rem;align-items:center;font-size:.8rem"><input type="checkbox" value="${d}" ${(t.closedWeekdays || []).map(Number).includes(d) ? 'checked' : ''}>${WEEKDAYS[d]}</label>`).join('');
  const link = document.getElementById('tunnel-link'); if (link) { link.href = t.publicUrl || 'tunnel.html'; link.textContent = t.publicUrl || 'tunnel.html'; }
  const stats = document.getElementById('tunnel-stats');
  if (stats) {
    const month = new Date().toISOString().slice(0, 7);
    const fromTunnel = crmState.appointments.filter(a => a.source === 'tunnel');
    stats.textContent = `${fromTunnel.filter(a => String(a.createdAt).startsWith(month)).length} résa(s) ce mois · ${fromTunnel.length} au total`;
  }
  if (typeof renderQuizEditor === 'function') renderQuizEditor(t);
}

function readTunnelForm() {
  const val = id => document.getElementById(id)?.value.trim() ?? '';
  const t = { enabled: !!document.getElementById('tunnel-enabled')?.checked, ownerUid: currentUser.uid };
  TUNNEL_TEXT_FIELDS.forEach(k => { t[k] = val('tunnel-' + k); });
  t.slots = [...new Set(val('tunnel-slots').split(/[,;\s]+/).map(x => x.replace('h', ':')).filter(x => /^\d{1,2}:\d{2}$/.test(x)).map(x => x.padStart(5, '0')))].sort();
  t.blockedDates = val('tunnel-blockedDates').split(/[,;\s]+/).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
  t.closedWeekdays = [...document.querySelectorAll('#tunnel-closedWeekdays input:checked')].map(x => Number(x.value));
  t.maxDaysAhead = Math.max(1, parseInt(val('tunnel-maxDaysAhead'), 10) || 30);
  t.minHoursBefore = Math.max(0, parseInt(val('tunnel-minHoursBefore'), 10) || 0);
  return t;
}

async function saveTunnelSettings() {
  if (!isAdminUser()) { toast('Réservé à l\'admin', 'w'); return; }
  const t = readTunnelForm();
  if (!t.slots.length) { toast('Ajoute au moins un créneau (ex : 09:00, 14:30)', 'w'); return; }
  t.updatedAt = new Date().toISOString();
  try {
    await crmRef('settings', 'tunnel').set(t, { merge: true });
    crmState.tunnel = Object.assign({}, window.TUNNEL_DEFAULTS || {}, t);
    renderTunnelSettings(); toast('Tunnel mis à jour', 's');
  } catch (e) { console.error(e); toast('Erreur d\'enregistrement (règles Firestore ?)', 'e'); }
}

async function testTunnelEmail() {
  const key = document.getElementById('tunnel-web3formsKey')?.value.trim();
  if (!key) { toast('Renseigne d\'abord la clé Web3Forms', 'w'); return; }
  try {
    const res = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ access_key: key, subject: 'Test notification tunnel DELTA', from_name: 'DELTA Performance — Tunnel', message: 'Si tu reçois ce mail, les notifications de réservation fonctionnent.' }) });
    const json = await res.json().catch(() => ({}));
    if (json.success) toast('Email de test envoyé — vérifie ta boîte', 's', 5000);
    else toast('Échec : ' + h(json.message || res.status), 'e', 6000);
  } catch (e) { console.error(e); toast('Échec de l\'envoi', 'e'); }
}

function copyTunnelLink() {
  const url = crmState.tunnel.publicUrl || '';
  navigator.clipboard?.writeText(url).then(() => toast('Lien copié', 's')).catch(() => prompt('Lien du tunnel :', url));
}

function openCrmTab(tab) {
  document.querySelectorAll('[data-crm-view]').forEach(el => el.classList.toggle('hidden', el.dataset.crmView !== tab));
  document.querySelectorAll('[data-crm-tab]').forEach(el => { el.classList.toggle('on', el.dataset.crmTab === tab); el.classList.toggle('off', el.dataset.crmTab !== tab); });
  if (tab === 'prospects') renderProspects();
  if (tab === 'appointments') renderAppointments();
  if (tab === 'tunnel') renderTunnelSettings();
}
