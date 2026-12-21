const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const logger = require('firebase-functions/logger');

initializeApp();

exports.notifyClientOfCoachMessage = onDocumentCreated(
  {
    document: 'apps/{appId}/clients/{clientId}/chat/{messageId}',
    region: 'us-central1'
  },
  async event => {
    const message = event.data?.data();
    const { appId, clientId, messageId } = event.params;
    if (appId !== 'delta-perf-v2' || message?.sender !== 'coach') return;

    const subscriptions = await getFirestore()
      .collection('apps').doc(appId)
      .collection('clients').doc(clientId)
      .collection('notificationTokens').get();
    const devices = subscriptions.docs
      .map(doc => ({ ref: doc.ref, token: doc.data().token }))
      .filter(device => typeof device.token === 'string' && device.token.length > 0);
    if (!devices.length) return;

    const messaging = getMessaging();
    for (let index = 0; index < devices.length; index += 500) {
      const batch = devices.slice(index, index + 500);
      const result = await messaging.sendEachForMulticast({
        tokens: batch.map(device => device.token),
        data: {
          title: 'Ton coach t’a envoyé un message',
          body: 'Ouvre DELTA pour lire ton nouveau message.',
          messageId: String(messageId),
          url: 'index.html?tab=messages'
        },
        android: { priority: 'high' },
        webpush: { headers: { Urgency: 'high' } }
      });

      const staleSubscriptions = [];
      result.responses.forEach((response, responseIndex) => {
        const code = response.error?.code;
        if (code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/invalid-registration-token') {
          staleSubscriptions.push(batch[responseIndex].ref.delete());
        } else if (!response.success) {
          logger.warn('Push notification could not be delivered', {
            appId, clientId, messageId, code
          });
        }
      });
      await Promise.all(staleSubscriptions);
    }
  }
);
