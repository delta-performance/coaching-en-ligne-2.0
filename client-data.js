const CLIENT_DATA_COLLECTIONS = ['data', 'logs', 'chat', 'nutritionEntries', 'photos', 'documents', 'questionnaires'];

function openClientDataModal() {
  if (!currentUser || currentUser.isCoach) return;
  const previous = document.getElementById('modal-client-data');
  if (previous) previous.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div id="modal-client-data" class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="client-data-title">
      <div class="card" style="max-width:520px;width:92%;padding:1.5rem">
        <h3 id="client-data-title" style="font-size:1.35rem;font-weight:900;font-style:italic;text-transform:uppercase;margin:0 0 .75rem">Mes données</h3>
        <p style="font-size:.82rem;color:var(--muted);line-height:1.5">
          Télécharge une copie de ton profil et de tes données de coaching. La suppression efface cet espace et le compte connecté; les données CRM ou sauvegardes peuvent nécessiter une demande distincte.
        </p>
        <div style="display:flex;gap:.65rem;flex-wrap:wrap;margin-top:1.25rem">
          <button class="btn btn-ghost" type="button" onclick="exportMyClientData()">Télécharger mes données</button>
          <button class="btn btn-danger" type="button" onclick="deleteMyClientData()">Supprimer mon espace</button>
        </div>
        <p style="font-size:.7rem;color:var(--muted);margin:.9rem 0 0">
          <a href="privacy.html" target="_blank" rel="noopener">Informations de confidentialité</a>
        </p>
        <button class="btn btn-ghost btn-sm" type="button" onclick="document.getElementById('modal-client-data')?.remove()" style="margin-top:1rem">Fermer</button>
      </div>
    </div>
  `);
}

async function getOwnClientDataProfile() {
  const authUser = window.currentAuthUser || _auth.currentUser;
  if (!currentUser || currentUser.isCoach || !authUser || authUser.isAnonymous) {
    throw new Error('Connecte-toi avec ton compte e-mail pour gérer tes données.');
  }
  const clientId = currentUser.id;
  const profileSnap = await window.fdb.getDoc(
    window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId)
  );
  if (!profileSnap.exists) throw new Error('Profil client introuvable.');
  const profile = profileSnap.data() || {};
  const ownsProfile = profile.authUid === authUser.uid
    || (!!authUser.email && profile.email === authUser.email);
  if (!ownsProfile) throw new Error('Ce compte ne correspond pas au profil client connecté.');
  return { authUser, clientId, profile };
}

async function readOwnClientData(clientId) {
  const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId);
  const profileSnap = await window.fdb.getDoc(ref);
  const collections = {};
  for (const name of CLIENT_DATA_COLLECTIONS) {
    const snapshot = await window.fdb.getDocs(ref.collection(name));
    if (name === 'questionnaires') {
      collections[name] = await Promise.all(snapshot.docs.map(async doc => {
        const [responses, versions] = await Promise.all([
          window.fdb.getDocs(doc.ref.collection('responses')),
          window.fdb.getDocs(doc.ref.collection('versions'))
        ]);
        return {
          id: doc.id,
          ...doc.data(),
          responses: responses.docs.map(response => ({ id: response.id, ...response.data() })),
          versions: versions.docs.map(version => ({ id: version.id, ...version.data() }))
        };
      }));
    } else {
      collections[name] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
  }
  return {
    exportedAt: new Date().toISOString(),
    profile: profileSnap.data() || {},
    collections
  };
}

async function exportMyClientData() {
  try {
    const { clientId } = await getOwnClientDataProfile();
    const payload = await readOwnClientData(clientId);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `delta-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Export préparé sur cet appareil.', 's');
  } catch (error) {
    toast(error.message || 'Export impossible. Vérifie ta connexion.', 'e');
  }
}

async function reauthenticateClientForDeletion(authUser, profile) {
  const providers = (authUser.providerData || []).map(provider => provider.providerId);
  if (providers.includes('password')) {
    const password = window.prompt('Saisis ton mot de passe pour confirmer la suppression.');
    if (!password) throw new Error('Suppression annulée.');
    const credential = firebase.auth.EmailAuthProvider.credential(authUser.email, password);
    await authUser.reauthenticateWithCredential(credential);
    return;
  }
  if (providers.includes('google.com')) {
    await authUser.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
    return;
  }
  throw new Error('Réauthentification indisponible. Contacte ton coach pour terminer la suppression.');
}

async function deleteClientCollection(clientId, name) {
  const ref = window.fdb.collection(window.db, 'apps', APP_ID, 'clients', clientId, name);
  const snapshot = await window.fdb.getDocs(ref);
  if (name === 'questionnaires') {
    for (const questionnaire of snapshot.docs) {
      for (const nestedName of ['responses', 'versions']) {
        const nested = await window.fdb.getDocs(questionnaire.ref.collection(nestedName));
        for (let offset = 0; offset < nested.docs.length; offset += 400) {
          const batch = window.fdb.writeBatch(window.db);
          nested.docs.slice(offset, offset + 400).forEach(doc => batch.delete(doc.ref));
          await batch.commit();
        }
      }
    }
  }
  for (let offset = 0; offset < snapshot.docs.length; offset += 400) {
    const batch = window.fdb.writeBatch(window.db);
    snapshot.docs.slice(offset, offset + 400).forEach(doc => batch.delete(doc.ref));
    await batch.commit();
  }
}

async function deleteMyClientData() {
  try {
    const identity = await getOwnClientDataProfile();
    const { authUser, clientId, profile } = identity;
    if (!window.confirm('Cette action est définitive. Télécharge d’abord une copie si tu en as besoin. Continuer ?')) return;
    if (window.prompt('Pour confirmer, saisis SUPPRIMER.') !== 'SUPPRIMER') return;

    await reauthenticateClientForDeletion(authUser, profile);

    const secondaryAccounts = [];
    if (profile.authUid && profile.authUid !== authUser.uid && profile.email) {
      const password = window.prompt('Saisis aussi le mot de passe de ton compte e-mail pour le supprimer entièrement.');
      if (!password) throw new Error('Suppression annulée : le compte e-mail doit également être confirmé.');
      await verifySecondaryAuthAccount(profile.email, password);
      secondaryAccounts.push({ email: profile.email, password });
    }

    for (const collection of CLIENT_DATA_COLLECTIONS) {
      await deleteClientCollection(clientId, collection);
    }
    if (profile.code) {
      const codeRef = window.fdb.doc(window.db, 'apps', APP_ID, 'accessCodes', profile.code);
      const codeSnap = await window.fdb.getDoc(codeRef);
      if (codeSnap.exists) await window.fdb.deleteDoc(codeRef);
    }
    await window.fdb.deleteDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId));

    for (const account of secondaryAccounts) {
      await deleteSecondaryAuthAccount(account.email, account.password);
    }
    await authUser.delete();
    doLogout();
    toast('Ton espace et ses données ont été supprimés.', 's');
  } catch (error) {
    toast(error.message || 'Suppression incomplète. Contacte ton coach.', 'e', 6000);
  }
}
