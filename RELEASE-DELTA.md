# DELTA release checks

## Local preflight

Run `npm run verify:local` before producing an Electron package. It checks JavaScript syntax, core JSON files, local asset hashes, and basic integrity of the bundled CIQUAL extract.

The command does not deploy Firestore rules, publish the web app, test Firebase Emulator behavior, or validate food recognition on real meal photos.

## Desktop and web

- `npm run dist` creates Electron distributables locally without publishing to GitHub.
- `npm run pack` creates an unpacked Electron directory; it can overwrite the current `dist` output.
- `npm run build` is the automatic synchronized release: it writes a fresh `build-info.json` marker, versions every web asset (including the service-worker cache), runs local checks, commits non-ignored worktree changes, merges the latest `origin/main`, builds Electron, then pushes the resulting revision to `main`. The new commit triggers GitHub Pages even when application source files did not otherwise change.
- The build ignores `.DS_Store`, `.cursor/`, `node_modules/`, `dist/`, and `.env*`. It never force-pushes. Network errors, build failures, or merge conflicts stop publication; resolve the reported problem and rerun the command.
- The Electron installer remains in local `dist/`; this command does not attach it to a GitHub Release.
- `firestore.rules` remains a candidate. Run the documented Auth/Firestore Emulator tests and review the deployed policy before any production deployment.

## Current validation limits

- No emulator result is implied by `verify:local`.
- Photo inference is a suggestion only; use the separate anonymized photo QA checklist before describing the model as validated.
- The automated Rugby import remains a local, manual JSON flow. No owner-only server bridge is configured in this repository.
