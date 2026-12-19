# Firestore security migration

Status: candidate only. `firestore.rules` is not deployed.

## Current data paths

- Client profile: `apps/delta-perf-v2/clients/{clientId}`
- Client documents: `clients/{clientId}/data/{documentId}`
- Training logs and chat: `clients/{clientId}/logs/{id}` and `clients/{clientId}/chat/{id}`
- Coach-authored questionnaires: `clients/{clientId}/questionnaires/{questionnaireId}`, with version snapshots and responses in nested collections.
- Client read receipts: `clients/{clientId}/data/documentReads`; clients may change only the `reads` map.
- Nutrition: `clients/{clientId}/nutritionEntries/{id}` and `data/nutritionTargets`, `data/nutritionPlan`, `data/nutritionDailyGoals_*`
- Exercise records and equipment: `data/personalRecords`, `data/equipment`
- Coach-managed documents: `data/documents`; legacy root subcollections are also included in client export/deletion.
- Access-code map: `apps/delta-perf-v2/accessCodes/{code}`; new client records write this map.

## Deployment blockers

- The application still supports anonymous access-code sign-in. Firestore rules cannot bind an anonymous token to the code used in a previous read, so the candidate rules deny access to client records for those sessions. Do not deploy the candidate until clients have a working Firebase account and the anonymous fallback is removed.
- New email/password client accounts store `authUid`. Existing authenticated clients without `authUid` can be located by a verified email query; legacy clients without a usable email need a separate enrollment process.
- The repository did not contain the currently deployed application rules or a Firebase project configuration. Compare the candidate to the deployed rules and export a production backup before any rollout.
- Client self-service deletion covers the profile and known client-scoped collections. CRM prospects/appointments and Firebase backup retention need a separate verified deletion process.
- Public tunnel writes are limited to expected fields and sizes, but clients can still create a syntactically valid slot for an arbitrary date/time. A trusted reservation endpoint or a rules-verifiable schedule constraint is needed before treating the public booking flow as abuse-resistant.

## Emulator tests

The REST-based test script covers client ownership, coach assignment, admin access, email-claim verification, code-session denial, client-vs-coach writes, per-client document read receipts, questionnaire isolation, and explicit consent on sensitive questionnaire responses.

With Firebase CLI and a Java runtime available, run:

```sh
firebase emulators:exec --only auth,firestore --project demo-delta "node scripts/test-firestore-rules.cjs"
```

`demo-delta` is only an emulator project ID. No production deploy command has been run.

The test script's JavaScript syntax and local static checks pass. The Emulator Suite has not run in this environment because Firebase CLI and a usable Java runtime are unavailable; do not treat the rules as compiled or production-ready.
