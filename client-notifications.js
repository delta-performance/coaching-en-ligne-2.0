const CLIENT_PUSH_INSTALL_KEY = 'delta-push-install-id';
const CLIENT_PUSH_DISABLED_KEY = 'delta-push-disabled';
const CLIENT_PUSH_TOKEN_KEY = 'delta-push-token';
let clientPushMessaging = null;
let clientPushMessageUnsubscribe = null;

function clientPushIsIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent || '');
}

function clientPushIsStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

function getClientPushBlockReason() {
  if (/\bElectron\//.test(navigator.userAgent || '')) return 'Les notifications sont gérées par l’application de bureau.';
  if (!window.isSecureContext) return 'Les notifications nécessitent une connexion sécurisée (HTTPS).';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'Les notifications ne sont pas prises en charge par ce navigateur.';
  }
  if (clientPushIsIOS() && !clientPushIsStandalone()) {
    return 'Sur iPhone ou iPad, ajoute DELTA à l’écran d’accueil avant d’activer les notifications.';
  }
  if (!currentUser || currentUser.isCoach) return 'Connecte-toi à ton espace client pour gérer les notifications.';
  if (!currentAuthUser || currentAuthUser.isAnonymous) {
    return 'Connecte-toi avec ton adresse e-mail ou Google pour recevoir les notifications.';
  }
  return '';
}

function renderClientNotificationSettings() {
  const card = document.getElementById('client-push-settings');
  const status = document.getElementById('client-push-status');
  const button = document.getElementById('client-push-action');
  if (!card || !status || !button) return;

  card.classList.toggle('hidden', /\bElectron\//.test(navigator.userAgent || '') || !!currentUser?.isCoach);
  if (card.classList.contains('hidden')) return;

  const blocked = getClientPushBlockReason();
  const optedOut = localStorage.getItem(CLIENT_PUSH_DISABLED_KEY) === '1';
  const hasToken = !!localStorage.getItem(CLIENT_PUSH_TOKEN_KEY);

  if (blocked) {
    status.textContent = blocked;
    button.textContent = clientPushIsIOS() && !clientPushIsStandalone() ? 'Voir comment installer DELTA' : 'Notifications indisponibles';
    button.disabled = !(clientPushIsIOS() && !clientPushIsStandalone());
    button.dataset.mode = button.disabled ? 'unavailable' : 'install';
  } else if (Notification.permission === 'denied') {
    status.textContent = 'Les notifications sont bloquées dans les réglages du navigateur. Autorise-les pour ce site, puis réessaie.';
    button.textContent = 'Voir les réglages du navigateur';
    button.disabled = true;
    button.dataset.mode = 'unavailable';
  } else if (optedOut) {
    status.textContent = 'Les notifications sont désactivées sur cet appareil.';
    button.textContent = 'Réactiver les notifications';
    button.disabled = false;
    button.dataset.mode = 'enable';
  } else if (Notification.permission === 'granted' && hasToken) {
    status.textContent = 'Tu recevras une notification quand ton coach t’écrira, même si DELTA est fermée.';
    button.textContent = 'Désactiver sur cet appareil';
    button.disabled = false;
    button.dataset.mode = 'disable';
  } else {
    status.textContent = 'Active les notifications pour être prévenu des nouveaux messages de ton coach.';
    button.textContent = 'Activer les notifications';
    button.disabled = false;
    button.dataset.mode = 'enable';
  }
}

function getClientPushInstallId() {
  let id = localStorage.getItem(CLIENT_PUSH_INSTALL_KEY);
  if (!id) {
    id = window.crypto?.randomUUID?.() || `device_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(CLIENT_PUSH_INSTALL_KEY, id);
  }
  return id;
}

async function getClientPushMessaging() {
  if (clientPushMessaging) return clientPushMessaging;
  if (!window.firebase?.messaging || !(await firebase.messaging.isSupported())) {
    throw new Error('Ce navigateur ne prend pas en charge les notifications push.');
  }
  clientPushMessaging = firebase.messaging();
  return clientPushMessaging;
}

async function saveClientPushToken(token) {
  if (!currentUser?.id || !currentAuthUser?.uid || currentAuthUser.isAnonymous) {
    throw new Error('Connecte-toi avec ton compte client pour enregistrer cet appareil.');
  }
  const installId = getClientPushInstallId();
  const tokenRef = window.fdb.doc(
    window.db, 'apps', APP_ID, 'clients', currentUser.id, 'notificationTokens', installId
  );
  await window.fdb.setDoc(tokenRef, {
    token,
    uid: currentAuthUser.uid,
    updatedAt: new Date().toISOString()
  });
  localStorage.setItem(CLIENT_PUSH_TOKEN_KEY, token);
}

async function ensureClientPushToken(messaging) {
  const registration = await navigator.serviceWorker.ready;
  const options = { serviceWorkerRegistration: registration };
  if (window.DELTA_FCM_VAPID_KEY) options.vapidKey = window.DELTA_FCM_VAPID_KEY;
  const token = await messaging.getToken(options);
  if (!token) throw new Error('Firebase n’a pas pu créer cet abonnement aux notifications.');
  await saveClientPushToken(token);
  localStorage.removeItem(CLIENT_PUSH_DISABLED_KEY);
  return token;
}

function bindClientPushForegroundMessages(messaging) {
  if (clientPushMessageUnsubscribe) return;
  clientPushMessageUnsubscribe = messaging.onMessage(payload => {
    if (!currentUser || currentUser.isCoach || !('Notification' in window) || Notification.permission !== 'granted') return;
    const messagesTab = document.getElementById('client-tab-messages');
    if (messagesTab && !messagesTab.classList.contains('hidden')) return;
    const data = payload.data || {};
    const notification = new Notification(data.title || 'Nouveau message de ton coach', {
      body: data.body || 'Ouvre DELTA pour lire ton message.',
      icon: 'icon-192.png',
      tag: data.messageId || 'delta-coach-message'
    });
    notification.onclick = () => {
      window.focus();
      if (typeof switchClientTab === 'function') switchClientTab('messages');
    };
  });
}

async function initClientNotifications() {
  renderClientNotificationSettings();
  if (getClientPushBlockReason() || Notification.permission !== 'granted') return;
  if (localStorage.getItem(CLIENT_PUSH_DISABLED_KEY) === '1') return;

  try {
    const messaging = await getClientPushMessaging();
    await ensureClientPushToken(messaging);
    bindClientPushForegroundMessages(messaging);
    renderClientNotificationSettings();
  } catch (error) {
    console.warn('Initialisation des notifications client impossible:', error);
  }
}

async function toggleClientNotifications() {
  const button = document.getElementById('client-push-action');
  if (!button || button.disabled) return;
  if (button.dataset.mode === 'install') {
    window.showInstallTutorial?.();
    return;
  }
  button.disabled = true;

  try {
    if (button.dataset.mode === 'disable') {
      const messaging = await getClientPushMessaging();
      const installId = localStorage.getItem(CLIENT_PUSH_INSTALL_KEY);
      if (installId && currentUser?.id) {
        const tokenRef = window.fdb.doc(
          window.db, 'apps', APP_ID, 'clients', currentUser.id, 'notificationTokens', installId
        );
        await window.fdb.deleteDoc(tokenRef);
      }
      try {
        await messaging.deleteToken();
      } catch (error) {
        console.warn('Jeton Firebase conservé localement après désactivation:', error);
      }
      localStorage.setItem(CLIENT_PUSH_DISABLED_KEY, '1');
      localStorage.removeItem(CLIENT_PUSH_TOKEN_KEY);
      if (clientPushMessageUnsubscribe) clientPushMessageUnsubscribe();
      clientPushMessageUnsubscribe = null;
      toast('Notifications désactivées sur cet appareil.', 's');
    } else {
      if (getClientPushBlockReason()) throw new Error(getClientPushBlockReason());
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        renderClientNotificationSettings();
        if (permission === 'denied') throw new Error('Autorise les notifications dans les réglages du navigateur.');
        return;
      }
      const messaging = await getClientPushMessaging();
      await ensureClientPushToken(messaging);
      bindClientPushForegroundMessages(messaging);
      toast('Notifications activées. Tu seras prévenu des nouveaux messages du coach.', 's');
    }
  } catch (error) {
    console.error('Activation des notifications impossible:', error);
    toast(error.message || 'Impossible d’activer les notifications.', 'e', 6000);
  } finally {
    renderClientNotificationSettings();
  }
}

function stopClientNotifications() {
  if (clientPushMessageUnsubscribe) clientPushMessageUnsubscribe();
  clientPushMessageUnsubscribe = null;
}

document.addEventListener('DOMContentLoaded', renderClientNotificationSettings);
