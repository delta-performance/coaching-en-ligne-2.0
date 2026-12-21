# Audit produit — espace coach DELTA

**Date :** 21 décembre 2026  
**Périmètre :** revue statique du dépôt (parcours coach, CRM/tunnel, client, fonctions serveur, règles Firestore) et vérification documentaire de la réforme française. L'application n'a pas été testée avec un compte réel et les règles actuellement déployées sur Firebase ne sont pas vérifiables depuis le dépôt.

## Synthèse

DELTA possède déjà un socle métier riche : programmation et suivi sportifs, données de progression, tests, documents, questionnaires, nutrition, chat, CRM, rendez-vous et page publique de réservation. La marge de progression la plus forte n'est pas d'ajouter encore des modules isolés : c'est de relier ces briques autour d'une vue quotidienne, d'actions de suivi explicites et d'un parcours commercial qui ne perde pas le prospect.

**Priorité proposée :** sécuriser le périmètre des prospects, créer le cockpit « Aujourd'hui », puis fluidifier l'entrée en coaching. Ajouter ensuite le paiement Stripe et la facturation via une plateforme agréée choisie pour le profil réel de l'activité.

## Ce qui fonctionne déjà bien

- Le tunnel public présente l'offre, pose des questions et permet de réserver un créneau sans échange manuel. La réservation vérifie le créneau dans une transaction Firestore, ce qui protège contre deux réservations simultanées.
- La conversion d'un prospect ou d'un rendez-vous en compte client préremplit déjà le formulaire de création du client.
- La fiche client regroupe programmation, progression, documents et chat; elle mémorise aussi le dernier client et l'endroit où le coach travaillait.
- La feuille de route reconnaît explicitement l'absence d'un tableau « Aujourd'hui », de rappels produit, d'un onboarding et d'abonnements. Le code CRM confirme qu'il s'agit de fonctions à construire, pas seulement de fonctions difficiles à trouver.

## Constats et recommandations prioritaires

### P0 — À vérifier/corriger avant d'ouvrir le CRM à plusieurs coachs

**Les règles Firestore locales autorisent tout compte coach à lire, modifier ou supprimer tous les prospects et rendez-vous.** Les enregistrements ont pourtant un `ownerUid`, mais le chargement CRM lit les collections entières et les règles ne vérifient pas ce propriétaire. Si ces règles sont celles qui tournent en production, un coach peut consulter les coordonnées et réponses de prospects d'un autre coach. Les réponses au tunnel peuvent aussi contenir des informations personnelles sensibles.

- Vérifier immédiatement les règles réellement déployées et les rôles présents.
- Pour une offre multi-coach, isoler les données par coach (ou appliquer des règles et requêtes cohérentes avec `ownerUid`); réserver l'accès transversal à l'admin.
- Limiter les données collectées au nécessaire, définir une durée de conservation des prospects non convertis et documenter la base légale/les consentements, notamment si le questionnaire demande des informations de santé.

Références locales : <ref_snippet file="/Users/davidpellier/Desktop/repo copie/firestore.rules" lines="444-457" /> et <ref_snippet file="/Users/davidpellier/Desktop/repo copie/crm.js" lines="6-18" />.

### P1 — Le coach n'a pas de poste de pilotage quotidien

Le coach passe par des onglets séparés (clients, tests, CRM, messages), sans liste centrale du travail à faire. Aujourd'hui, rien ne met en avant les rendez-vous du jour, les prospects à relancer, les clients silencieux, les questionnaires en attente, les documents à renouveler ou les bilans à préparer.

**À créer : un écran « Aujourd'hui » avec des cartes actionnables**, par exemple :

- Rendez-vous à venir et réservations à confirmer.
- Prospects à traiter aujourd'hui (avec prochaine action et date d'échéance).
- Clients à suivre : dernier échange, dernière séance/log, adhérence ou point de vigilance.
- Retours non lus, questionnaires/tests à analyser, documents proches de l'expiration.
- Raccourcis « ouvrir la fiche », « envoyer un message », « noter le bilan », « planifier la relance ».

Chaque élément doit mener directement à l'action correspondante et disparaître/se mettre à jour dès que le coach l'a traitée. Commencer par une vue simple alimentée par les données existantes; éviter un tableau de bord rempli de métriques sans action.

### P1 — Le suivi commercial s'arrête au statut

Le pipeline connaît des statuts (nouveau, contacté, rendez-vous, proposition, client/perdu), mais ne prévoit ni prochaine action, ni échéance, ni motif de perte, ni offre proposée, ni source/campagne détaillée. Les formulaires d'ajout manuel et de rendez-vous sont également séparés du pipeline.

**Amélioration recommandée :** pour chaque prospect, ajouter une prochaine action datée, une note d'activité, une source (réseaux, recommandation, tunnel, campagne), l'offre discutée et un motif de perte. Afficher les relances en retard dans « Aujourd'hui »; proposer des modèles de message modifiables plutôt que des envois automatiques non maîtrisés. Dédupliquer à la création sur l'email/téléphone et permettre de rattacher un rendez-vous à une fiche prospect existante.

Référence : <ref_snippet file="/Users/davidpellier/Desktop/repo copie/crm.js" lines="21-45" />.

### P1 — Réservation : bon mécanisme, confirmation client à compléter

La réservation du créneau est transactionnelle, mais la notification Web3Forms est envoyée à l'adresse configurée pour le coach. Le `replyto` est l'adresse du prospect; ce n'est pas un email de confirmation destiné au prospect. Le parcours lui affiche une confirmation dans le navigateur, sans confirmation email/calendrier ni rappel automatique vérifiés dans le code.

- Envoyer un email de confirmation au prospect et fournir un lien d'ajout au calendrier (ICS/Google Calendar).
- Ajouter des rappels configurables avant le rendez-vous, ainsi qu'un parcours d'annulation/replanification qui libère le créneau de façon cohérente.
- Suivre les états « réservé / confirmé / effectué / absent » et proposer une relance après le bilan; mesurer les réservations commencées, terminées, honorées et converties.
- Garder les envois transactionnels côté serveur pour fiabiliser les reprises et éviter de dépendre d'un onglet navigateur ouvert.

Références : <ref_snippet file="/Users/davidpellier/Desktop/repo copie/tunnel.html" lines="442-450" /> et <ref_snippet file="/Users/davidpellier/Desktop/repo copie/tunnel.html" lines="498-520" />.

### P1 — Retrouver et ouvrir un client prend trop d'étapes

La liste coach filtre par groupe et archivage, mais n'offre pas de recherche ni de tri rapide. L'ouverture de fiche attend plusieurs chargements Firestore l'un après l'autre (données, records, documents, historique de poids). Avec davantage de clients, la recherche et l'attente deviennent un coût quotidien.

- Ajouter une recherche instantanée nom/email et des tris « récemment actif », « à relancer », « alphabétique ».
- Ajouter un statut opérationnel léger, distinct de l'archivage : actif, en pause, onboarding, à relancer.
- Charger les sections indépendantes en parallèle et afficher immédiatement la fiche avec des états de chargement progressifs.
- Conserver une action rapide de reprise; la mémorisation du dernier client est déjà un bon point de départ.

Référence : <ref_snippet file="/Users/davidpellier/Desktop/repo copie/coach-main.js" lines="143-170" /> et <ref_snippet file="/Users/davidpellier/Desktop/repo copie/coach-main.js" lines="173-198" />.

### P2 — Simplifier l'onboarding du nouveau client

La conversion ouvre un formulaire de création de compte avec un mot de passe provisoire généré côté navigateur; les identifiants sont ensuite affichés dans un toast à l'écran. Cela demande au coach de transmettre un secret manuellement et rend l'accueil moins fluide.

**Parcours cible :** le coach choisit une offre et une date de démarrage, DELTA crée une invitation à usage unique, puis le client définit lui-même son mot de passe. Un mini-parcours lui demande ensuite les informations utiles (matériel, disponibilités, questionnaire, consentements) et présente sa première action. Le coach voit l'étape d'onboarding restante dans « Aujourd'hui ».

Référence : <ref_snippet file="/Users/davidpellier/Desktop/repo copie/crm.js" lines="57-74" /> et <ref_snippet file="/Users/davidpellier/Desktop/repo copie/coach-main.js" lines="263-357" />.

### P2 — Réduire le temps administratif de suivi

La matière première existe déjà (logs, tests, questionnaires, chat, documents), mais les résumés et rappels transverses manquent. Un bilan hebdomadaire/mensuel généré à partir des éléments déjà enregistrés peut résumer adhérence, progression, retours et points à revoir, puis rester modifiable avant partage. Prévoir aussi des modèles de notes/messages et un historique des échanges/decisions sur la fiche client.

Le résumé doit distinguer clairement les données observées des suggestions, ne pas poser de diagnostic médical, et ne pas envoyer d'information à un service IA sans choix éclairé du coach et cadre de confidentialité adapté.

## Paiement et facturation : architecture recommandée

### Ne pas confondre paiement, facture et conformité électronique

Stripe peut gérer l'encaissement par carte, des liens de paiement, les paiements récurrents et l'état du paiement. En revanche, **Stripe Billing et Stripe Invoicing ne produisent ni ne transmettent à eux seuls les factures électroniques françaises conformes**. Stripe renvoie vers des prestataires tiers de son App Marketplace pour ce besoin. La liste officielle DGFiP des plateformes agréées est la référence à vérifier au moment du choix; un label « compatible » ne signifie pas que l'outil est lui-même une plateforme agréée.

**Recommandation :** utiliser Stripe pour le paiement si ses frais et son modèle conviennent, et connecter un outil/une plateforme de facturation dont le statut, le périmètre (B2C/B2B), l'e-reporting, le traitement des paiements partiels et l'intégration API sont confirmés. Éviter de développer soi-même les formats et transmissions fiscales.

### Ce que la réforme implique pour une activité de coaching en France

- Depuis le **1er septembre 2026**, les entreprises doivent pouvoir recevoir des factures électroniques. L'émission et l'e-reporting s'appliquent aux grandes entreprises et ETI depuis cette date; pour les PME et micro-entreprises, le calendrier général d'émission et d'e-reporting est le **1er septembre 2027**.
- Pour des clients particuliers (B2C), il s'agit généralement d'e-reporting des transactions et, selon le régime de TVA et la nature de la prestation, des paiements; ce n'est pas l'envoi d'une facture B2B électronique au particulier.
- Pour des clients professionnels français assujettis à la TVA (B2B domestique), la facture électronique doit transiter par une plateforme agréée selon le calendrier applicable, y compris si l'entreprise est en franchise en base.
- Quatre nouvelles mentions sont prévues à partir du 1er septembre 2026 : SIREN du client, catégorie de l'opération, option TVA sur les débits le cas échéant et adresse de livraison si différente. Leur application dépend de la transaction.
- Le régime de TVA (franchise en base, assujettissement, éventuelle exonération) et les mentions à porter doivent être validés avec l'expert-comptable du coach; le logiciel ne doit pas choisir un taux ou une exonération par défaut.

### MVP facturation dans DELTA

1. **Paramétrage entreprise** : identité légale, SIREN, adresse, coordonnées, régime TVA et mentions validés par le comptable; une fiche de paramétrage par entité facturante.
2. **Offres** : coaching ponctuel, pack ou abonnement, prix, fréquence, période, politique d'annulation et conditions de vente. Les montants et textes restent un choix métier du propriétaire.
3. **Facture/encaissement** : créer une commande depuis la fiche client, produire la facture avec l'outil conforme, envoyer un lien de paiement Stripe hébergé, suivre payé/partiellement payé/en retard/annulé/remboursé. Ne jamais laisser le navigateur déclarer seul un paiement comme « payé ».
4. **Synchronisation serveur** : ajouter les secrets Stripe dans Secret Manager; créer Checkout/abonnement et traiter les webhooks dans Cloud Functions (signature vérifiée, événements idempotents, journal d'audit). Enregistrer uniquement les identifiants Stripe et statuts utiles, jamais les numéros de carte.
5. **Transmission réglementaire** : relier la facture et les encaissements à la plateforme agréée choisie. Garder une référence, les statuts de transmission/rejet et une procédure de reprise; prendre en charge avoirs et remboursements.
6. **Réception des factures fournisseurs** : l'app n'a pas besoin de devenir une plateforme elle-même, mais le coach devra déclarer une plateforme agréée pour recevoir ses propres factures à partir de l'échéance applicable.

La meilleure première version pourrait être **Stripe Payment Links + facturation via un service agréé existant**, sans intégration personnalisée. Après validation de quelques factures B2C et B2B réelles avec le comptable, automatiser par API/webhooks si le volume le justifie.

Références locales : <ref_snippet file="/Users/davidpellier/Desktop/repo copie/functions/index.js" lines="1-58" /> montre que les Cloud Functions actuelles ne gèrent que les notifications de chat; aucune logique de paiement/facturation n'est présente.

## Feuille de route proposée

### Lot 1 — Gain quotidien et réduction des risques

- Vérifier les règles Firestore déployées; limiter l'accès CRM par coach.
- Ajouter la recherche client et le chargement progressif de la fiche.
- Définir le modèle d'activité CRM : prochaine action, échéance, notes, source et motif de perte.
- Construire la première version d'« Aujourd'hui » avec rendez-vous, relances et messages non lus.

### Lot 2 — Acquisition et onboarding

- Envoyer confirmation et rappel de rendez-vous; ajouter calendrier et annulation/replanification.
- Mettre en place invitations client sans mot de passe temporaire affiché.
- Ajouter des offres configurables, étapes d'onboarding et conversion mesurable du tunnel.
- Mesurer les taux de réservation, présence, conversion, durée jusqu'à conversion et motifs de perte.

### Lot 3 — Facturation sans dette réglementaire

- Confirmer avec le comptable le statut TVA et les scénarios réels (particulier, entreprise, club, acompte, abonnement).
- Comparer les plateformes sur la liste DGFiP à jour, leur statut exact, B2C/e-reporting, paiement, API, coûts, export et support.
- Démarrer avec un flux manuel éprouvé; puis ajouter Stripe Checkout/Billing et les webhooks serveur.
- Tester numérotation, avoirs, paiements partiels, remboursements, rejets PA, doublons de webhooks et export comptable avant mise en production.

## Sources officielles et fournisseurs consultées

- DGFiP — [Plateformes agréées et liste officielle](https://www.impots.gouv.fr/je-consulte-la-liste-des-plateformes-agreees) (page modifiée le 18 décembre 2026).
- DGFiP — [Calendrier de la réforme](https://www.impots.gouv.fr/professionnel/questions/partir-de-quand-suis-je-concerne-par-la-reforme-de-la-facturation).
- DGFiP — [Périmètre e-invoicing/e-reporting](https://www.impots.gouv.fr/professionnel/je-decouvre-la-facturation-electronique).
- DGFiP — [Quatre nouvelles mentions de facture](https://www.impots.gouv.fr/japprofondis-mes-connaissances-sur-la-reforme).
- DGFiP — [Franchise en base de TVA et factures](https://www.impots.gouv.fr/professionnel/questions/je-suis-micro-entrepreneur-ou-la-tete-dune-micro-entreprise-ai-je-des).
- Stripe — [Facturation électronique B2B en France et prestataires tiers](https://stripe.com/fr/resources/more/e-invoicing-france).

Ce document est un audit produit/technique, pas un avis juridique ou fiscal. Les règles applicables dépendent de la structure, du régime de TVA, des clients et des prestations réellement vendues.
