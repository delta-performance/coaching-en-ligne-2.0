window._clientEquipmentCache ||= {};

function equipmentDefaultState() {
  return { status: 'unknown', items: [], updatedAt: null, updatedBy: null };
}

function normalizeClientEquipment(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    status: ['unknown', 'none', 'has'].includes(raw?.status) ? raw.status : 'unknown',
    items: items
      .filter(item => item && typeof item === 'object' && String(item.name || '').trim())
      .slice(0, 100)
      .map(item => ({
        id: String(item.id || `equipment_${Math.random().toString(36).slice(2, 9)}`),
        name: String(item.name).trim().slice(0, 100),
        addedAt: item.addedAt || null
      })),
    updatedAt: raw?.updatedAt || null,
    updatedBy: raw?.updatedBy || null
  };
}

function clientEquipmentRef(clientId) {
  return window.fdb.doc(window.db, 'apps', APP_ID, 'clients', String(clientId), 'data', 'equipment');
}

async function loadClientEquipment(clientId, force = false) {
  if (!clientId) return equipmentDefaultState();
  const key = String(clientId);
  if (!force && window._clientEquipmentCache[key]) return window._clientEquipmentCache[key];
  try {
    const snapshot = await window.fdb.getDoc(clientEquipmentRef(key));
    const data = normalizeClientEquipment(snapshot.exists ? snapshot.data() : null);
    window._clientEquipmentCache[key] = data;
    return data;
  } catch (error) {
    console.warn('Chargement du matériel client impossible', error);
    window._clientEquipmentCache[key] = equipmentDefaultState();
    return window._clientEquipmentCache[key];
  }
}

async function updateClientEquipment(clientId, mutate) {
  if (!clientId || !window.db?.runTransaction) throw new Error('La sauvegarde du matériel est indisponible.');
  const ref = clientEquipmentRef(clientId);
  let updated;
  await window.db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const current = normalizeClientEquipment(snapshot.exists ? snapshot.data() : null);
    updated = mutate(current);
    updated.updatedAt = new Date().toISOString();
    updated.updatedBy = currentUser?.id || 'unknown';
    transaction.set(ref, updated);
  });
  window._clientEquipmentCache[String(clientId)] = normalizeClientEquipment(updated);
  document.querySelectorAll('[data-equipment-client]').forEach(container => {
    if (container.dataset.equipmentClient === String(clientId)) {
      renderClientEquipmentPanel(container.id, clientId, container.dataset.equipmentEditable === 'true');
    }
  });
  return window._clientEquipmentCache[String(clientId)];
}

async function setClientEquipmentStatus(clientId, status) {
  if (!['none', 'has'].includes(status)) return;
  try {
    await updateClientEquipment(clientId, current => ({ ...current, status }));
  } catch (error) {
    console.error('Enregistrement du statut matériel impossible', error);
    toast('Impossible d’enregistrer le matériel. Vérifie les règles Firestore.', 'e');
  }
}

async function addClientEquipmentItem(clientId, name) {
  const cleanedName = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!cleanedName) return;
  try {
    await updateClientEquipment(clientId, current => {
      const duplicate = current.items.some(item => item.name.toLocaleLowerCase() === cleanedName.toLocaleLowerCase());
      if (duplicate) {
        toast('Ce matériel est déjà dans la liste.', 'i');
        return { ...current, status: 'has' };
      }
      if (current.items.length >= 100) throw new Error('La liste de matériel est complète.');
      return {
        ...current,
        status: 'has',
        items: [...current.items, {
          id: `eq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: cleanedName,
          addedAt: new Date().toISOString()
        }]
      };
    });
  } catch (error) {
    console.error('Ajout du matériel impossible', error);
    toast(error.message || 'Impossible d’ajouter ce matériel.', 'e');
  }
}

async function removeClientEquipmentItem(clientId, itemId) {
  try {
    await updateClientEquipment(clientId, current => ({
      ...current,
      items: current.items.filter(item => item.id !== itemId)
    }));
  } catch (error) {
    console.error('Suppression du matériel impossible', error);
    toast('Impossible de retirer ce matériel.', 'e');
  }
}

function renderClientEquipmentPanel(containerId, clientId, editable = false) {
  const container = document.getElementById(containerId);
  if (!container || !clientId) return;
  const state = window._clientEquipmentCache[String(clientId)];
  if (!state) {
    container.innerHTML = '<div class="card" style="padding:1rem;color:var(--muted)">Chargement du matériel…</div>';
    container.dataset.equipmentClient = String(clientId);
    container.dataset.equipmentEditable = String(!!editable);
    loadClientEquipment(clientId, true).then(() => renderClientEquipmentPanel(containerId, clientId, editable));
    return;
  }
  container.dataset.equipmentClient = String(clientId);
  container.dataset.equipmentEditable = String(!!editable);
  const isClient = !currentUser?.isCoach;
  const question = isClient ? 'As-tu du matériel à ta disposition ?' : 'Le client a-t-il du matériel à sa disposition ?';
  const statusMarkup = state.status === 'unknown'
    ? `<p style="font-size:.75rem;margin:.3rem 0 .7rem">${question}</p>`
    : state.status === 'none'
      ? `<p style="font-size:.72rem;color:var(--muted);margin:.3rem 0 .7rem">Aucun matériel pour le moment.${state.items.length ? ' La liste précédente est conservée et ne sera pas utilisée tant que ce choix reste actif.' : ''}</p>`
      : `<p style="font-size:.72rem;color:var(--muted);margin:.3rem 0 .7rem">Matériel déclaré · tu peux compléter ou mettre à jour la liste à tout moment.</p>`;
  const choices = editable && state.status === 'unknown'
    ? `<div style="display:flex;gap:.45rem;flex-wrap:wrap">
        <button type="button" class="btn btn-ghost btn-sm" data-equipment-action="status" data-status="none">Non, aucun matériel</button>
        <button type="button" class="btn btn-gold btn-sm" data-equipment-action="status" data-status="has">Oui, j’ai du matériel</button>
      </div>`
    : '';
  const storedItems = state.items.length
    ? `<div style="display:flex;flex-wrap:wrap;gap:.4rem;margin:.6rem 0">${state.items.map(item => `<span style="display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .5rem;border:1px solid var(--border);border-radius:999px;background:var(--surface);font-size:.67rem">
        ${h(item.name)}${editable && state.status === 'has' ? `<button type="button" data-equipment-action="remove" data-item-id="${h(item.id)}" aria-label="Retirer ${h(item.name)}" style="border:0;background:none;color:var(--muted);cursor:pointer;font-size:.85rem">×</button>` : ''}
      </span>`).join('')}</div>`
    : state.status === 'has' ? '<p style="font-size:.68rem;color:var(--muted);font-style:italic;margin:.5rem 0">Aucun équipement ajouté pour l’instant.</p>' : '';
  const addForm = editable && state.status === 'has'
    ? `<div style="display:flex;gap:.45rem;flex-wrap:wrap;margin-top:.5rem">
        <input class="inp" data-equipment-input type="text" maxlength="100" placeholder="Ajouter un équipement (ex. haltères, banc…)" style="flex:1;min-width:190px">
        <button type="button" class="btn btn-ghost btn-sm" data-equipment-action="add">+ Ajouter</button>
        <button type="button" class="btn btn-ghost btn-sm" data-equipment-action="status" data-status="none">Aucun matériel actuellement</button>
      </div>`
    : editable && state.status === 'none'
      ? `<button type="button" class="btn btn-ghost btn-sm" data-equipment-action="status" data-status="has">J’ai maintenant du matériel</button>`
      : '';

  container.innerHTML = `<section class="card" style="padding:1rem">
    <div style="display:flex;align-items:center;gap:.5rem;margin-bottom:.25rem">
      <strong style="font-size:.78rem;text-transform:uppercase">Matériel d’entraînement</strong>
      <span class="badge" style="margin-left:auto">${state.status === 'unknown' ? 'À renseigner' : state.status === 'none' ? 'Sans matériel' : `${state.items.length} équipement${state.items.length === 1 ? '' : 's'}`}</span>
    </div>
    ${statusMarkup}${choices}${state.status === 'has' || state.status === 'none' ? storedItems : ''}${addForm}
  </section>`;

  container.onclick = event => {
    const button = event.target.closest('[data-equipment-action]');
    if (!button || !editable) return;
    const action = button.dataset.equipmentAction;
    if (action === 'status') setClientEquipmentStatus(clientId, button.dataset.status);
    if (action === 'remove') removeClientEquipmentItem(clientId, button.dataset.itemId);
    if (action === 'add') {
      const input = container.querySelector('[data-equipment-input]');
      addClientEquipmentItem(clientId, input?.value);
      if (input) input.value = '';
    }
  };
  container.onkeydown = event => {
    if (event.key !== 'Enter' || !event.target.matches('[data-equipment-input]')) return;
    event.preventDefault();
    const input = event.target;
    addClientEquipmentItem(clientId, input.value);
    input.value = '';
  };
}

function refreshClientEquipmentPanel() {
  const clientId = currentUser?.isCoach ? currentClient?.id : currentUser?.id;
  if (!clientId) return;
  const panelId = currentUser?.isCoach ? 'coach-equipment-panel' : 'client-equipment-panel';
  const panel = document.getElementById(panelId);
  if (panel) renderClientEquipmentPanel(panelId, clientId, !currentUser?.isCoach);
}
