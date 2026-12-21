# Notifications push client

Les clients peuvent activer ou désactiver les alertes de nouveaux messages dans
`Paramètres > Notifications`. L’autorisation du navigateur est demandée uniquement
après leur clic. Les comptes connectés par e-mail ou Google peuvent enregistrer un
abonnement ; les anciennes connexions anonymes par code ne le peuvent pas.

## Mise en service

1. Dans Firebase Console, ouvrir **Project settings > Cloud Messaging > Web Push
   certificates**, générer une paire VAPID et copier la clé publique dans
   `window.DELTA_FCM_VAPID_KEY` de `firebase-init.js`. La clé privée reste dans
   Firebase et ne doit jamais être ajoutée au dépôt.
2. Déployer les règles et la fonction avec Firebase CLI :

   ```sh
   firebase deploy --only firestore:rules,functions --project delta-perf
   ```

3. Publier les fichiers web modifiés avec l’hébergement habituel. Exécuter
   `npm run version-assets` pour actualiser les URLs versionnées et le cache du
   service worker.

Le service Cloud Functions doit être activé pour le projet Firebase (plan Blaze
requis par Google pour le déploiement des fonctions). Les notifications push
nécessitent HTTPS ; sur iPhone/iPad, le client doit installer DELTA sur l’écran
d’accueil. Les messages push n’incluent pas le texte privé du chat.
