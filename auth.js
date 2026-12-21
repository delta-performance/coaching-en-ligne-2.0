const _CODE_SESSION_KEY = 'delta-code-session';
const _CREDENTIALS_KEY = 'delta-credentials';
const _IS_ELECTRON_DESKTOP = /\bElectron\//.test(navigator.userAgent || '');
let _pendingGoogleCredential = null;
let _pendingGoogleEmail = '';

async function findClientByAccessCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return null;
  const ref = window.fdb.doc(window.db, 'apps', APP_ID, 'accessCodes', code);
  let snap;
  try {
    snap = await window.fdb.getDoc(ref);
  } catch (error) {
    if (error.code !== 'permission-denied') throw error;
  }
  if (snap?.exists) {
    const clientId = snap.data()?.clientId;
    if (!clientId) return null;
    const clientSnap = await window.fdb.getDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'clients', clientId));
    return clientSnap.exists ? { id: clientSnap.id, ...clientSnap.data() } : null;
  }

  // Temporary lookup path for existing clients while their access-code map is backfilled.
  const clients = window.fdb.collection(window.db, 'apps', APP_ID, 'clients');
  const legacyQuery = window.fdb.limit(window.fdb.where(clients, 'code', '==', code), 1);
  const legacySnap = await window.fdb.getDocs(legacyQuery);
  if (legacySnap.empty) return null;
  const legacyClient = legacySnap.docs[0];
  return { id: legacyClient.id, ...legacyClient.data() };
}

async function restoreClientSessionByCode(code) {
  const found = await findClientByAccessCode(code);
  if (!found) {
    localStorage.removeItem(_CODE_SESSION_KEY);
    return false;
  }
  currentAuthUser = _auth.currentUser;
  currentUserRole = 'client';
  currentUserAccess = { role: 'client', managedClientIds: [] };
  currentUser = { ...found, isCoach: false, id: found.id, isCodeLogin: true };
  enterApp();
  return true;
}

function _normalizeRole(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  if (s === 'admin' || s === 'administrateur') return 'admin';
  return 'coach';
}

async function findClientByAuthUid(uid, email = '') {
  if (!uid && !email) return null;
  const clients = window.fdb.collection(window.db, 'apps', APP_ID, 'clients');
  if (uid) {
    const byUid = window.fdb.limit(window.fdb.where(clients, 'authUid', '==', uid), 1);
    const uidSnap = await window.fdb.getDocs(byUid);
    if (!uidSnap.empty) {
      const client = uidSnap.docs[0];
      return { id: client.id, ...client.data() };
    }
  }
  if (!email) return null;

  const normalizedEmail = email.trim().toLowerCase();
  const byEmail = window.fdb.limit(window.fdb.where(clients, 'email', '==', normalizedEmail), 2);
  const emailSnap = await window.fdb.getDocs(byEmail);
  if (emailSnap.size !== 1) return null;
  const client = emailSnap.docs[0];
  return { id: client.id, ...client.data() };
}

async function restoreEmailClientSession(fbUser) {
  const found = await findClientByAuthUid(fbUser.uid, fbUser.email || '');
  if (!found) return false;
  currentAuthUser = fbUser;
  currentUserRole = 'client';
  currentUserAccess = { role: 'client', managedClientIds: [] };
  currentUser = { ...found, isCoach: false, id: found.id, isCodeLogin: false };
  enterApp();
  return true;
}

async function createClientAuthAccount(email, password) {
  const sec = window.getSecondaryAuth();
  const cred = await sec.createUserWithEmailAndPassword(email, password);
  await sec.signOut();
  return cred.user.uid;
}

async function deleteSecondaryAuthAccount(email, password) {
  const sec = window.getSecondaryAuth();
  try {
    const cred = await sec.signInWithEmailAndPassword(email, password);
    await cred.user.delete();
  } finally {
    try { await sec.signOut(); } catch (_) {}
  }
}

async function verifySecondaryAuthAccount(email, password) {
  const sec = window.getSecondaryAuth();
  try {
    await sec.signInWithEmailAndPassword(email, password);
    return true;
  } finally {
    try { await sec.signOut(); } catch (_) {}
  }
}

/** Admin uniquement : crée un compte Firebase Auth + doc users (coach). */
async function adminCreateCoachAccount() {
  if (typeof isAdminUser !== 'function' || !isAdminUser()) { toast('Reserve a l admin', 'w'); return; }
  const email = document.getElementById('ncoach-email')?.value.trim();
  const password = document.getElementById('ncoach-password')?.value || '';
  const displayName = document.getElementById('ncoach-name')?.value.trim() || '';
  if (!email || !password) { toast('Email et mot de passe requis', 'w'); return; }
  if (password.length < 6) { toast('Mot de passe : min. 6 caracteres (Firebase)', 'w'); return; }
  const sec = window.getSecondaryAuth();
  try {
    const cred = await sec.createUserWithEmailAndPassword(email, password);
    await window.fdb.setDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'users', cred.user.uid), {
      role: 'coach',
      displayName: displayName || email.split('@')[0],
      managedClientIds: []
    });
    await sec.signOut();
    closeModal('modal-add-coach');
    ['ncoach-email', 'ncoach-password', 'ncoach-name'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    toast('Coach cree : il peut se connecter avec cet email.', 's');
    if (typeof loadAllData === 'function') await loadAllData();
  } catch (e) {
    console.error(e);
    try { await sec.signOut(); } catch (_) {}
    toast(e.message || 'Erreur creation coach', 'e');
  }
}

async function doLogin() {
  const code = document.getElementById('login-code')?.value.trim().toUpperCase() || '';
  const remember = document.getElementById('login-remember')?.checked || false;
  const errEl = document.getElementById('login-error');
  const shake = () => {
    errEl.classList.remove('hidden');
    document.getElementById('login-code').classList.add('shake');
    setTimeout(() => {
      document.getElementById('login-code').classList.remove('shake');
    }, 300);
  };

  if (!code) {
    errEl.innerText = 'Code requis';
    errEl.classList.remove('hidden');
    return;
  }

  // Vérifier si c'est le code coach (interdit en mode client)
  if (code === (typeof COACH_CODE !== 'undefined' ? COACH_CODE : 'DELTA')) {
    shake();
    errEl.innerText = 'Pour le panneau coach, clique sur "Je suis coach / admin"';
    return;
  }

  try {
    await _auth.setPersistence(remember ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION);
  await _auth.signInAnonymously();
    const found = await findClientByAccessCode(code);
    if (!found) {
      await _auth.signOut();
      shake();
      errEl.innerText = 'Code inconnu. Vérifie avec ton coach.';
      return;
    }
    if (remember) localStorage.setItem(_CODE_SESSION_KEY, JSON.stringify({ code: code.trim().toUpperCase() }));
    else localStorage.removeItem(_CODE_SESSION_KEY);
    currentAuthUser = _auth.currentUser;
    currentUserRole = 'client';
    currentUserAccess = { role: 'client', managedClientIds: [] };
    currentUser = { ...found, isCoach: false, id: found.id, isCodeLogin: true };
    errEl.classList.add('hidden');
    enterApp();
  } catch (e) {
    console.error(e);
    try { await _auth.signOut(); } catch (_) {}
    shake();
    errEl.innerText = e.message || 'Erreur connexion. Réessaie.';
  }
}

document.getElementById('login-code')?.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
document.getElementById('login-client-email')?.addEventListener('keydown', e => { if (e.key === 'Enter') doClientLogin(); });
document.getElementById('login-client-password')?.addEventListener('keydown', e => { if (e.key === 'Enter') doClientLogin(); });
document.getElementById('login-email')?.addEventListener('keydown', e => { if (e.key === 'Enter') doCoachLogin(); });
document.getElementById('login-password')?.addEventListener('keydown', e => { if (e.key === 'Enter') doCoachLogin(); });

document.addEventListener('DOMContentLoaded', () => {
  
  // Restaurer les identifiants sauvegardés (mode coach)
  const saved = localStorage.getItem(_CREDENTIALS_KEY);
  if (saved) {
    try {
      const { email } = JSON.parse(saved);
      const emailEl = document.getElementById('login-email');
      if (email && emailEl) emailEl.value = email;
      const rememberEl = document.getElementById('login-remember');
      if (rememberEl) rememberEl.checked = true;
      if (email) toggleCoachLogin();
    } catch (e) {
      console.warn('Failed to restore credentials', e);
    }
  }
});

_auth.onAuthStateChanged(async (fbUser) => {
  if (!fbUser) return;
  if (document.getElementById('screen-app') && !document.getElementById('screen-app').classList.contains('hidden')) return;

  if (fbUser.isAnonymous) {
    const saved = localStorage.getItem(_CODE_SESSION_KEY);
    if (saved) {
      try {
        const { code } = JSON.parse(saved);
        if (code && await restoreClientSessionByCode(code)) return;
      } catch (e) {
        console.warn('Code session restore', e);
      }
      localStorage.removeItem(_CODE_SESSION_KEY);
      await _auth.signOut();
    }
    return;
  }

  try {
    const udoc = await window.fdb.getDoc(window.fdb.doc(window.db, 'apps', APP_ID, 'users', fbUser.uid));
    if (udoc.exists) {
      const data = udoc.data() || {};
      const accessClean = {
        role: _normalizeRole(data.role),
        displayName: data.displayName || '',
        managedClientIds: Array.isArray(data.managedClientIds) ? data.managedClientIds : []
      };
      currentAuthUser = fbUser;
      currentUserRole = accessClean.role;
      currentUserAccess = accessClean;
      currentUser = {
        uid: fbUser.uid,
        isCoach: true,
        role: accessClean.role,
        managedClientIds: accessClean.managedClientIds || [],
        name: accessClean.displayName || fbUser.displayName || fbUser.email || 'Coach',
        email: fbUser.email || ''
      };
      enterApp();
      return;
    }
    if (await restoreEmailClientSession(fbUser)) return;
    await _auth.signOut();
    toast('Compte non reconnu' + (fbUser.email ? ' (' + fbUser.email + ')' : '') + '. Demande à ton coach de vérifier ton profil.', 'e', 6000);
  } catch (e) {
    console.error('Auth profile error', e);
    await _auth.signOut();
    toast('Acces refuse (Firestore ou reseau).', 'e');
  }
});

function enterApp() {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-app').classList.remove('hidden');
  document.getElementById('btn-refresh').classList.remove('hidden');
  document.getElementById('btn-client-data')?.classList.toggle('hidden', !!currentUser?.isCoach);
  const rugbyGatewayButton = document.getElementById('btn-rugby-gateway');
  if (rugbyGatewayButton) rugbyGatewayButton.classList.toggle('hidden', !(window.deltaDesktopApps?.openRugby && currentUser?.isCoach));
  try { if (!currentUser.isCoach) localStorage.setItem('delta-is-client', '1'); } catch (e) {}
  if (currentUser.isCoach) {
    document.getElementById('nav-badge').className = 'badge badge-coach';
    document.getElementById('nav-badge').innerText = currentUser.role === 'admin' ? 'ADMIN' : 'COACH';
    document.getElementById('nav-name').innerText = currentUser.name || 'Administration';
    document.getElementById('view-coach').classList.remove('hidden');
    const adminOnlyTabs = ['ctab-groupes', 'ctab-transfer', 'ctab-database', 'ctab-coachs'];
    adminOnlyTabs.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (isAdminUser()) el.style.removeProperty('display');
      else el.style.display = 'none';
    });
    loadAllData();
    if (typeof crmLoad === 'function') crmLoad();
    if (typeof switchCoachTab === 'function') switchCoachTab('today');
  } else {
    document.getElementById('nav-badge').className = 'badge badge-client';
    document.getElementById('nav-badge').innerText = 'CLIENT';
    document.getElementById('nav-name').innerText = currentUser.name || currentUser.code;
    document.getElementById('client-greeting').innerText = 'SALUT, ' + (currentUser.name || currentUser.code).toUpperCase() + '.';
    document.getElementById('view-client').classList.remove('hidden');
    // Afficher le bouton de chat flottant
    if (typeof showClientChatButton === 'function') showClientChatButton();
    // Définir currentClient pour les clients
    currentClient = currentUser;
    loadClientData(currentUser.id);
  }
  // Initialiser le chat system après connexion
  if (typeof initChatSystem === 'function') initChatSystem();
  if (!currentUser.isCoach && typeof initClientNotifications === 'function') initClientNotifications();
  if (!currentUser.isCoach && new URLSearchParams(window.location.search).get('tab') === 'messages') {
    setTimeout(() => {
      if (typeof switchClientTab === 'function') switchClientTab('messages');
    }, 0);
  }
}

/**
 * ============================================
 * CHANGEMENT DE MOT DE PASSE
 * ============================================
 */

/**
 * ============================================
 * TOGGLE LOGIN MODES (Client / Coach)
 * ============================================
 */

function toggleCoachLogin() {
  const clientMode = document.getElementById('login-client-mode');
  const coachMode = document.getElementById('login-coach-mode');
  
  if (clientMode.classList.contains('hidden')) {
    // Retour au mode client
    clientMode.classList.remove('hidden');
    coachMode.classList.add('hidden');
  } else {
    // Passage au mode coach
    clientMode.classList.add('hidden');
    coachMode.classList.remove('hidden');
    document.getElementById('login-email')?.focus();
  }
}

async function doClientLogin() {
  const email = document.getElementById('login-client-email')?.value.trim() || '';
  const password = document.getElementById('login-client-password')?.value || '';
  const errEl = document.getElementById('login-error-client');
  if (!email || !password) {
    if (errEl) { errEl.textContent = 'Email et mot de passe requis'; errEl.classList.remove('hidden'); }
    return;
  }
  try {
    await _auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    const credential = await _auth.signInWithEmailAndPassword(email, password);
    await _linkPendingGoogleCredential(credential.user);
    if (errEl) errEl.classList.add('hidden');
  } catch (e) {
    console.error(e);
    if (errEl) { errEl.textContent = 'Connexion impossible. Vérifie tes identifiants.'; errEl.classList.remove('hidden'); }
  }
}

async function doGoogleLogin() {
  if (_IS_ELECTRON_DESKTOP) {
    try {
      if (!window.deltaDesktopAuth?.signInWithGoogle) throw new Error('Le module de connexion Google est indisponible.');
      const { idToken, accessToken } = await window.deltaDesktopAuth.signInWithGoogle();
      if (!idToken && !accessToken) throw new Error('Google n’a pas renvoyé de jeton de connexion.');
      await _auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      const credential = firebase.auth.GoogleAuthProvider.credential(idToken || null, accessToken || null);
      await _auth.signInWithCredential(credential);
    } catch (e) {
      if (/expirée|annulée/i.test(e.message || '')) toast(e.message, 'i', 6000);
      else _googleLoginError(e);
    }
    return;
  }
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    localStorage.removeItem(_CODE_SESSION_KEY);
    await _auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    await _auth.signInWithPopup(provider);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) return _auth.signInWithRedirect(provider);
    _googleLoginError(e);
  }
}

async function _linkPendingGoogleCredential(user) {
  if (!_pendingGoogleCredential) return;
  if (_pendingGoogleEmail && String(user.email || '').trim().toLowerCase() !== _pendingGoogleEmail) {
    toast('Le mot de passe saisi ne correspond pas à l’email Google.', 'e', 6000);
    return;
  }
  try {
    await user.linkWithCredential(_pendingGoogleCredential);
    _pendingGoogleCredential = null;
    _pendingGoogleEmail = '';
    toast('Google est maintenant lié à ton compte.', 's');
  } catch (e) {
    console.error('Google account linking failed', e);
    toast(e.code === 'auth/credential-already-in-use'
      ? 'Ce compte Google est déjà lié à un autre compte.'
      : 'Connexion réussie, mais la liaison Google a échoué. Réessaie depuis ton compte.', 'e', 6000);
  }
}

function _googleLoginError(e) {
  if (!e || ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
  if (e.code === 'auth/account-exists-with-different-credential') {
    _pendingGoogleCredential = firebase.auth.GoogleAuthProvider.credentialFromError(e);
    _pendingGoogleEmail = String(e.email || '').trim().toLowerCase();
    const clientMode = !document.getElementById('login-client-mode')?.classList.contains('hidden');
    const emailInput = document.getElementById(clientMode ? 'login-client-email' : 'login-email');
    const errorEl = document.getElementById(clientMode ? 'login-error-client' : 'login-error-coach');
    if (emailInput && _pendingGoogleEmail) emailInput.value = _pendingGoogleEmail;
    if (errorEl) {
      errorEl.textContent = 'Cet email a déjà un compte avec mot de passe. Saisis ce mot de passe puis clique sur « Se connecter » pour lier Google.';
      errorEl.classList.remove('hidden');
    } else {
      toast('Connecte-toi avec ton mot de passe une fois pour lier Google à ce compte.', 'i', 6000);
    }
    return;
  }
  console.error(e);
  const msgs = {
    'auth/operation-not-allowed': 'Connexion Google pas encore activée (console Firebase).',
    'auth/unauthorized-domain': 'Ce site n\'est pas autorisé dans Firebase (domaines autorisés).',
    'auth/account-exists-with-different-credential': 'Un compte existe déjà avec cet email : connecte-toi avec ton mot de passe.'
  };
  toast(msgs[e.code] || 'Connexion Google impossible. Réessaie.', 'e', 6000);
}

if (_auth && !_IS_ELECTRON_DESKTOP) _auth.getRedirectResult().catch(_googleLoginError);

async function doCoachLogin() {
  const email = document.getElementById('login-email')?.value.trim() || '';
  const password = document.getElementById('login-password')?.value || '';
  const remember = document.getElementById('login-remember')?.checked || false;
  const errEl = document.getElementById('login-error-coach');
  
  if (!email || !password) {
    errEl.textContent = 'Email et mot de passe requis';
    errEl.classList.remove('hidden');
    return;
  }
  
  try {
    localStorage.removeItem(_CODE_SESSION_KEY);
    
    // Firebase gère la persistance de session ; aucun mot de passe n'est stocké côté navigateur.
    localStorage.removeItem(_CREDENTIALS_KEY);
    
    await _auth.setPersistence(remember ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION);
    const credential = await _auth.signInWithEmailAndPassword(email, password);
    await _linkPendingGoogleCredential(credential.user);
    errEl.classList.add('hidden');
  } catch (e) {
    console.error(e);
    errEl.textContent = e.message || 'Erreur de connexion';
    errEl.classList.remove('hidden');
  }
}

/** Envoie un email de réinitialisation de mot de passe */
async function sendPasswordReset(email) {
  if (!email) {
    toast('Veuillez entrer une adresse email', 'w');
    return;
  }
  try {
    await _auth.sendPasswordResetEmail(email);
    toast('Email de réinitialisation envoyé ! Vérifie ta boîte mail.', 's', 5000);
  } catch (e) {
    console.error(e);
    toast(e.message || 'Erreur lors de l\'envoi de l\'email', 'e');
  }
}

async function sendClientSetupEmail(email) {
  if (!email) return false;
  try {
    await _auth.sendPasswordResetEmail(email);
    return true;
  } catch (e) {
    console.error('Client setup email could not be sent', e);
    return false;
  }
}

/** Change le mot de passe de l'utilisateur connecté */
async function changePassword(currentPassword, newPassword) {
  if (!currentAuthUser || !currentAuthUser.email) {
    toast('Tu dois être connecté avec un email pour changer ton mot de passe', 'w');
    return;
  }
  if (!currentPassword || !newPassword) {
    toast('Mot de passe actuel et nouveau mot de passe requis', 'w');
    return;
  }
  if (newPassword.length < 6) {
    toast('Le nouveau mot de passe doit faire au moins 6 caractères', 'w');
    return;
  }
  try {
    const credential = firebase.auth.EmailAuthProvider.credential(
      currentAuthUser.email,
      currentPassword
    );
    await currentAuthUser.reauthenticateWithCredential(credential);
    await currentAuthUser.updatePassword(newPassword);
    toast('Mot de passe modifié avec succès !', 's');
  } catch (e) {
    console.error(e);
    if (e.code === 'auth/wrong-password') {
      toast('Mot de passe actuel incorrect', 'e');
    } else {
      toast(e.message || 'Erreur lors du changement de mot de passe', 'e');
    }
  }
}

/**
 * ============================================
 * PASSWORDLESS / EMAIL AUTH - DÉSACTIVÉ
 * ============================================
 * Ces systèmes ont été retirés pour simplifier l'authentification.
 * Les clients utilisent uniquement leur code d'accès.
 * Les coachs utilisent email + mot de passe.
 */

async function checkSignInLink() {
  // Désactivé - retourne false pour ne pas interférer
  return false;
}

// Initialisation au chargement
document.addEventListener('DOMContentLoaded', () => {
  // Authentification simplifiée : code pour clients, email/password pour coachs
  document.getElementById('desktop-rugby-bridge-login')?.classList.toggle('hidden', !window.deltaDesktopApps?.openRugby);
});

async function openRugbyCompanion() {
  if (currentUser && !currentUser.isCoach) {
    toast('La passerelle Rugby est réservée à l’espace coach.', 'w');
    return;
  }
  if (!window.deltaDesktopApps?.openRugby) {
    toast('Ferme complètement DELTA puis relance npm start pour charger la passerelle dans cette instance.', 'e', 6500);
    return;
  }
  try {
    const result = await window.deltaDesktopApps.openRugby();
    if (result?.ok) toast(result.message || 'SCApp Rugby s’ouvre séparément.', 's', 3500);
    else if (!result?.cancelled) toast(result?.message || 'Impossible d’ouvrir SCApp Rugby.', 'e', 5000);
  } catch (error) {
    console.error('Ouverture de SCApp Rugby impossible', error);
    toast('Impossible d’ouvrir SCApp Rugby.', 'e', 5000);
  }
}

function doLogout() {
  if (typeof stopClientNotifications === 'function') stopClientNotifications();
  localStorage.removeItem(_CODE_SESSION_KEY);
  localStorage.removeItem(_CREDENTIALS_KEY);
  _auth.signOut().catch(() => {});
  if (typeof stopClientDataListeners === 'function') stopClientDataListeners();
  currentUser = null; currentClient = null;
  currentAuthUser = null;
  currentUserRole = 'guest';
  currentUserAccess = { role: 'guest', managedClientIds: [] };
  document.getElementById('btn-rugby-gateway')?.classList.add('hidden');
  document.getElementById('btn-client-data')?.classList.add('hidden');
  clientProgram = []; clientUnlocked = new Set(); clientArchived = new Set(); clientLogs = {};
  if (unsubLogs) { unsubLogs(); unsubLogs = null; }
  document.getElementById('screen-app').classList.add('hidden');
  document.getElementById('screen-login').classList.remove('hidden');
  
  // Réinitialiser l'interface de login en mode client
  const clientMode = document.getElementById('login-client-mode');
  const coachMode = document.getElementById('login-coach-mode');
  if (clientMode && coachMode) {
    clientMode.classList.remove('hidden');
    coachMode.classList.add('hidden');
  }
  
  const legacyCodeEl = document.getElementById('login-code');
  if (legacyCodeEl) legacyCodeEl.value = '';
  ['login-client-email', 'login-client-password'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const emailEl = document.getElementById('login-email');
  const pwdEl = document.getElementById('login-password');
  if (emailEl) emailEl.value = '';
  if (pwdEl) pwdEl.value = '';
  document.getElementById('login-remember').checked = false;
  document.getElementById('login-error').classList.add('hidden');
  const errCoach = document.getElementById('login-error-coach');
  if (errCoach) errCoach.classList.add('hidden');
  document.getElementById('view-client').classList.add('hidden');
  document.getElementById('view-coach').classList.add('hidden');
  document.getElementById('btn-refresh').classList.add('hidden');
}

async function refreshData() {
  if (!currentUser) return;
  toast('Actualisation...', 'i');
  if (currentUser.isCoach) {
    await loadAllData();
    if (currentClient) {
      await loadClientData(currentClient.id);
      rebuildEditorSelects();
      populateVisuSelect();
    }
  } else {
    await loadClientData(currentUser.id);
  }
  toast('Actualisé !', 's');
}
