# Firestore data migration plan

Status: plan only. No production data was exported, modified, or deleted.

## Weight-history photos

The current shape is one document at `clients/{clientId}/data/weightHistory`, with an `entries` array; each entry may contain a `photos` array of base64 data URLs. New uploads are resized/compressed before being appended, but older entries are not normalized and the document can still approach Firestore's 1 MiB limit.

Recommended reversible path:

1. On a test copy, export each original `weightHistory` document and record entry/photo counts, document size, and a SHA-256 hash of each decoded image.
2. Create one photo document per image under `clients/{clientId}/photos/{photoId}`. Use deterministic IDs derived from client, entry, and photo index; store the original data URL and a migration batch ID. Do not remove `entry.photos`.
3. Update client and coach readers to prefer photo references while retaining the existing inline-array fallback.
4. Read every migrated photo back and compare count, MIME type, and hash. Exercise client history, coach profile, modal preview, and deletion on the test copy.
5. Keep the original export and inline photos through a defined observation period. Only a separately reviewed cleanup may remove inline copies.

Rollback: restore each original history document from the export and delete only photo documents tagged with that migration batch ID. A migration must stop on any mismatch and must never overwrite a photo document from another batch.

## Documents and other client subcollections

The application has both `data/documents` usage and legacy `clients/{clientId}/documents` cleanup paths. Their exact schemas and historical contents must be inventoried on a test copy before consolidating them. The privacy export/deletion code includes both known locations, but it is not a replacement for this migration or for CRM/backup deletion.

## Preconditions

- Confirm the production Firebase project, rules, and Firestore region.
- Use a protected test copy and an offline backup with verified restore.
- Test with representative large histories and interrupted/retried batches.
- Obtain coach/client acceptance for the reference-based reader before changing production writes.
