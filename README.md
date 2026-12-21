# DELTA Performance 2.0

Application web statique (HTML/JS + Firebase) : espace coach/admin, espace client et tunnel de réservation public.

## Lancer l'application

- **En ligne** : GitHub Pages publie la branche `main` → https://delta-performance.github.io/coaching-en-ligne-2.0/
- **En local (navigateur)** : depuis le dossier du projet, `python3 -m http.server 8000` puis ouvrir http://localhost:8000
- **Application Mac/PC (Electron)** : `npm install` puis `npm start` (`npm run dist` pour générer l'installeur). Electron sert l'app en HTTP local pour que Firebase Auth et le stockage navigateur fonctionnent correctement.
- Dans l'application de bureau, le bouton Google ouvre le navigateur par défaut pour l'authentification, puis renvoie la connexion vers DELTA. Cette étape utilise le navigateur externe plutôt qu'une fenêtre OAuth intégrée.

## Tunnel de réservation

- Page publique : `tunnel.html` → https://delta-performance.github.io/coaching-en-ligne-2.0/tunnel.html
- Gestion : panneau coach → **CRM & RDV** → onglet **Tunnel** (ouverture/fermeture, créneaux, jours fermés, textes, email de notification) et onglet **Rendez-vous** (confirmer / annuler / supprimer ; annuler libère le créneau).
- Notification email : clé gratuite [Web3Forms](https://web3forms.com) à coller dans l'onglet Tunnel.
- Données Firestore (`apps/delta-perf-v2/…`) : `settings/tunnel`, `tunnel_slots/{date}_{heure}`, `prospects`, `appointments`.

### Règles Firestore

`firestore.rules` est le fichier source déclaré dans `firebase.json`. Avant de publier ses changements, compare-le aux règles réellement actives dans Firebase Console, puis fusionne et publie les règles cohérentes avec l'environnement de production. Ne colle pas `firestore-tunnel.rules` en plus : ce fragment historique contient des permissions CRM plus larges et ne reflète pas le cloisonnement actuel par coach.

Le CRM filtre désormais les prospects et rendez-vous par `ownerUid`. Les premières ouvertures de l'app par un admin renseignent le propriétaire du tunnel et rattachent à ce compte les anciennes réservations du tunnel sans propriétaire. Vérifier les comptes/règles avant cette migration et publier les règles mises à jour avant d'activer un parcours de réservation.

## Reconnaissance photo des repas

La photo est analysée localement dans le navigateur avec le modèle Mobile Food Segmenter V1. Aucune photo n'est envoyée à Gemini ni à une fonction serveur; aucun forfait Blaze, secret ou service d'analyse payant n'est nécessaire. La première utilisation télécharge les bibliothèques de calcul depuis jsDelivr; le modèle est inclus dans `models/`.

Le modèle distingue 26 grandes familles (par exemple céréales/féculents ou sauce/huile), pas chaque ingrédient exact. La liste proposée est modifiable : le client choisit l'aliment dans les données locales CIQUAL 2025, ajuste les grammes, supprime les erreurs et confirme le repas. Les macros sont recalculées à partir de l'aliment et de la quantité confirmés. La photo n'est pas enregistrée; seules les entrées confirmées sont ajoutées au journal Firestore.

Les grammes initiaux sont des portions indicatives, pas une mesure par la caméra. La reconnaissance peut confondre des aliments; le client doit toujours vérifier le nom et la quantité. Sources et licences : `models/README.md` et `NUTRITION-DATA-ATTRIBUTION.md`.

L'enregistrement et l'affichage côté coach continuent d'utiliser Firestore. Cette reconnaissance locale ne modifie pas les règles d'accès Firebase : vérifier que les règles déjà en place limitent les entrées au client concerné et à ses coachs autorisés.

## Génération de séances avec Gemini

Dans l'application Electron, la planification propose **Générer avec Gemini** pour une séance, un microcycle, un mésocycle ou un macrocycle. Créer une clé Gemini API dans Google AI Studio, puis la saisir dans la configuration de l'assistant. La clé est chiffrée avec le stockage sécurisé d'Electron et conservée dans les données locales de l'application; elle n'est pas ajoutée au dépôt ni à Firestore. La version web/PWA ne déclenche pas d'appel Gemini.

Le matériel est demandé en premier dans l'application client et dans la fiche coach : **aucun matériel** ou **oui**, puis une liste d'équipements que le client et le coach peuvent compléter ou retirer au fil du suivi. Le statut et l'inventaire sont stockés dans `clients/{clientId}/data/equipment`. La génération utilise aussi l'objectif, les habitudes, la fréquence/durée habituelles, les séances programmées et les RPE récents, sans transmettre le nom, les coordonnées, la date de naissance ni les notes coach privées du client.

Les séances générées sont ajoutées au prochain emplacement libre du microcycle choisi. Les microcycles sont ajoutés à un mésocycle, les mésocycles à un macrocycle et les macrocycles à la fin du programme. Aucun élément existant n'est remplacé. Les programmes partagés sont copiés en programme personnalisé avant l'ajout, avec confirmation. Un mésocycle peut couvrir jusqu'à 24 séances détaillées; un macrocycle jusqu'à 36 par génération. Les programmes trop longs se génèrent par phases pour limiter la taille de la réponse.

L'appel utilise Gemini 3.5 Flash. Les quotas gratuits et les conditions de traitement de Google peuvent évoluer; sur l'offre gratuite, les requêtes peuvent être utilisées pour améliorer les produits Google. Ne pas saisir de donnée identifiable ou médicale dans les champs envoyés à Gemini. La génération nécessite une connexion internet et reste une aide à la programmation, à vérifier par le coach. Les règles Firestore doivent autoriser le client et ses coachs à lire et mettre à jour `data/equipment`.
