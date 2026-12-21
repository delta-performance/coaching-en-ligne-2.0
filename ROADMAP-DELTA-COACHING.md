# DELTA Coaching — direction produit

## Le socle déjà en place

- L'application Electron et la version web chargent le même `index.html`, les mêmes scripts et le même projet Firestore (`delta-perf-v2`). Une séance enregistrée depuis l'une est donc visible depuis l'autre après synchronisation.
- Une modification du code sur le PC ne publie pas automatiquement le site web : la version web doit toujours être déployée sur GitHub Pages. Le partage des données est immédiat; le partage des nouvelles versions de code passe par une publication.
- Les comptes clients, les programmes individuels, les logs, les documents et le suivi des performances existent déjà. La nouvelle conception doit les faire évoluer sans casser les séances historiques.

## Organisation proposée

1. **DELTA — accueil privé** : un lanceur réservé au propriétaire, avec deux espaces clairement séparés : Coaching individuel et Rugby collectif. Il ne mélange ni les clients, ni les joueurs, ni les permissions.
2. **Coaching — poste coach** : bureau Electron optimisé pour programmer, consulter plusieurs clients, voir les retours et gérer les documents et questionnaires.
3. **Coaching — espace client** : application web/PWA mobile, avec une action principale par écran, des boutons larges, une saisie numérique et une sauvegarde explicite.
4. **Rugby — espace staff/joueurs** : reste collectif; seules des séances choisies peuvent passer par le pont privé DELTA.

## Parcours séance

Le coach choisit d'abord un format compréhensible, puis ajoute les mouvements et les consignes :

- **Renforcement** : séries, répétitions, tempo, repos, RPE, supersets.
- **Séries spéciales** : max reps, drop set et back-off avec séries, répétitions libres ou cibles et pourcentage de charge.
- **CrossFit individuel** : For time, AMRAP, EMOM, Tabata, Rounds for time ou For load, avec time cap/durée, intervalles et tours configurables.
- **Retour client** : résultats du WOD (temps, tours, répétitions, charge, tentatives) et journal par exercice, série par série, avec charge et reps. Le coach retrouve ces valeurs dans le log de la fiche client.

La séance reste un objet individuel et duplicable. Les modes de groupe, d'équipes et d'attribution de joueurs de l'application rugby ne sont pas importés tels quels.

## Documents, questionnaires et nutrition

- **Documents** : prolonger l'espace de documents existant avec catégories, dates de validité et statut lu/non lu; accès limité au client concerné et à ses coachs autorisés.
- **Questionnaires** : éditeur coach (questions, choix, échelles, champs libres, date limite), lien/notification dans l'espace du client et réponses consultables dans sa fiche. Prévoir historique des versions et consentement pour les données sensibles.
- **Nutrition** : journal par repas, aliments et grammes éditables, scan code-barres Open Food Facts, objectifs quotidiens coach et consultation côté coach sont intégrés. La branche `lot-client-tests-wellness` ajoute au calcul des cibles un niveau NEAT, un repère de pas/jour et les heures/intensité de sport; l'estimation reste à revoir par le coach et à valider en suivi. La photo est segmentée localement sur l'appareil; le scan reste temporaire jusqu'à une action explicite d'ajout. Les familles détectées deviennent des lignes modifiables, les valeurs viennent de la table CIQUAL 2025 et le client confirme avant enregistrement. Le modèle ne mesure pas les grammes et ne distingue pas toujours les ingrédients exacts; les suggestions et portions doivent être vérifiées. Aucun endpoint Gemini ou Cloud Function n'est requis.

## Pont privé entre les deux applications

Le code du rugby est actuellement organisé autour de Supabase, celui du coaching autour de Firebase. Un transfert fiable ne doit donc pas lire les bases depuis le navigateur ni donner aux autres coachs/staff un bouton caché mais accessible.

- Utiliser un petit service serveur DELTA qui vérifie l'identité du propriétaire avec une autorisation non modifiable par le client.
- Transférer une séance choisie, dans un format neutre versionné, après aperçu et confirmation; ne jamais transférer automatiquement les données client/joueur.
- Enregistrer source, destination, date et auteur du transfert. Ne pas rendre ce pont accessible aux comptes coach/staff ordinaires.

## Étape livrée dans ce changement

- Le coach peut définir le format WOD individuel et ses paramètres de durée, intervalles, tours, effort/repos et tentatives.
- Le client reçoit un formulaire de score adapté au format et peut enregistrer chaque série, y compris drop set et back-off, avec ses vraies charges et répétitions.
- Le log conserve le score et le détail des performances pour que le coach les relise depuis la fiche client. Les anciennes séances restent en format classique par défaut.
- L'éditeur de coaching organise les mouvements en blocs individuels (préparation, force, assistance, conditioning, retour au calme), avec duplication/réordonnancement des blocs; le client voit ces mêmes repères. Ce modèle ne reprend pas les groupes de joueurs de l'app Rugby.
- Dans Electron, la passerelle ouvre SCApp Rugby dans sa propre application. Les deux apps et leurs bases restent séparées.
- Un import manuel à sens unique SCApp → Coaching lit le JSON produit par l'export déjà présent dans SCApp. Le coach choisit une séance, puis une variante de groupe par bloc; DELTA crée une nouvelle lettre libre dans le cycle actuellement sélectionné sans écraser de séance existante. Les exercices, prescriptions, blocs et paramètres WOD compatibles sont convertis; les affectations/joueurs, résultats, blocs blessés et commentaires libres ne sont pas repris. Aucun fichier ni code de SCApp n'est modifié.
- L'export SCApp est un export global susceptible de contenir des données personnelles même si DELTA ne lit que `collections.seances`. Conserver le fichier localement et ne pas le partager; l'import ne transmet pas ce JSON à un serveur tiers.
- Si le bouton d'ouverture a été affiché par une ancienne fenêtre Electron, quitter DELTA complètement puis relancer `npm start` charge le nouveau preload et le handler IPC. Le lancement macOS direct testé utilise `/usr/bin/open -a` sur `SCApp.app`.

## Statut réel de la feuille de route A–F

Ce statut suit les lots de la copie du brief (A → B → C → C bis → C ter → D → E → F). Les fonctions ajoutées précédemment sur les programmes de base et les questionnaires ne sont pas les lots B/C de cette copie.

- **Lot A — partiel, non validé** : versions d'assets, correctifs photo/logs, export/suppression client et règles candidates existent dans le worktree. Restent notamment la migration de l'authentification anonyme, l'émulateur Firestore, la migration réversible des photos, le stockage par entrée, l'hors-ligne et la carte de consommation. Les règles candidates ne sont pas déployées.
- **Lot B — non commencé selon le brief** : les changements de programmes de base/aperçu sont un chantier distinct; le design system, les contrastes mesurés, la réduction des styles inline et l'unification des thèmes ne sont pas faits.
- **Lot C — partiel** : le cockpit coach « Aujourd'hui », la recherche/tri des clients et les statuts de suivi client sont en place. La navigation mobile dédiée et le parcours complet en moins de cinq interactions restent à faire.
- **Lot C bis — non commencé** : pas de mode Focus/plein écran persistant, de sauvegarde IndexedDB/reprise hors ligne ni de séance énergétique guidée.
- **Lot C ter — partiel** : analyse locale des familles d'aliments et confirmation avant journal disponibles; pas de snaps éphémères, suppression à 48 h, compteur de badges généralisé, faim/satiété ou anneaux/jalons.
- **Lot D — partiel** : logs RPE, graphiques, CRM/RDV, non-lus de chat, relances prospect datées et liste de tâches quotidiennes disponibles. Pas encore de Hooper, charge sRPE avec durée, résumé client automatisé ou notes par exercice complètes.
- **Lot E — partiel** : l'historique 1RM, les photos/mesures de poids et les vidéos de la base d'exercices existaient déjà. Un premier module de tests physiques assignables (consignes, résultats client et consultation coach) est présent sur `lot-client-tests-wellness`; il reste à valider avec les règles Firestore. Les suggestions de progression validables, le suivi structuré des douleurs, la vidéo client et les substitutions restent à faire. Le consentement et le stockage photo restent à compléter.
- **Lot F — partiel** : CRM, tunnel, rendez-vous, liens calendrier ICS et préparation manuelle d'emails existent. L'onboarding client par email de définition du mot de passe est en place. Les rappels emails automatiques, bilans mensuels/hebdomadaires, abonnements et calendrier de séances restent à faire. Facturation/paiement exclus de ce chantier; tarifs, obligations fiscales et textes de vente restent à valider par le propriétaire.

## Modifications locales supplémentaires déjà présentes

- Programmes de base : formats WOD/configuration et aperçu mobile en lecture seule.
- Documents/questionnaires : catégories, échéances, statut lu/non lu, versionnage, réponses et consentement explicite pour les questionnaires marqués sensibles. Règles candidates uniquement.
- Nutrition : confirmation explicite des suggestions photo et vérification locale des assets CIQUAL.
- Aucun des éléments ci-dessus ne remplace les critères d'acceptation des lots originaux. Les vérifications Emulator, photos réelles, captures avant/après et mesures de performance restent à effectuer.

## Blocages et publication

- Le dépôt est sur la branche `editeur-google-client` avec un worktree déjà modifié; aucun lot n'a été isolé sur une branche ou une PR.
- Les tests Firestore Emulator n'ont pas été exécutés faute de Firebase CLI et de runtime Java utilisable.
- Aucun test sur iPhone/Android réel, photo de repas autorisée ou mesure avant/après de poids/temps de chargement n'est attesté.
- Les choix juridiques, tarifs, coordonnées et durées de conservation ne sont pas inventés.
- `RELEASE-DELTA.md` décrit les commandes locales. Le build desktop ne publie pas le web et ne déploie pas les règles.
