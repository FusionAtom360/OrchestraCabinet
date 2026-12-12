# Decisions

Spike results and approved deviations from the spec. Claude Code drafts, the owner approves.

## D-001 License list: strict for production, three named exceptions for dev tooling (T-003)

Approved by the owner on 2026-12-11 (answer to Q-001, option 2). Deviates from PLAN section 2.

- Production dependencies must use MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD or OFL-1.1. No exceptions.
- Dev-only dependencies may also use BlueOak-1.0.0 and CC-BY-4.0, and MPL-2.0 for `lightningcss` and its platform packages (`lightningcss-*`) only. A new MPL-2.0 package still fails the check.
- Currently affected, all build-time only: minimatch, lru-cache, @isaacs/nonrecursive-glob-match (BlueOak); caniuse-lite (CC-BY-4.0); lightningcss, lightningcss-win32-x64-msvc (MPL-2.0).

## D-002 firebase-tools runs through pinned `pnpm dlx`, outside the dependency tree (T-004)

Approved by the owner on 2026-12-11 (answer to Q-002, option 2). Narrows the scope of the license check in PLAN section 2 and D-001.

- `firebase-tools` is not in package.json. `pnpm test:rules` runs it as `pnpm dlx firebase-tools@15.39.0`. It is a build-time tool that is never bundled or deployed, so the license check does not cover its own dependency tree (17 packages were outside the list).
- `firebase` and `@firebase/rules-unit-testing` are normal dev dependencies and pass the license check.
- Raising the pinned firebase-tools version is a deliberate edit to the `test:rules` script. T-005's CI uses the same command.

## D-003 Firestore location is nam5 (G-2)

Reported by the owner on 2026-12-11 at gate G-2. The Firestore database for `tmuorchestra` was created in `nam5` (US multi-region). The location is permanent and cannot be changed later. No deviation from the spec.

- Deploy service account roles confirmed working in CI run 48929728512: Service Usage Consumer and Firebase Rules Admin, plus Hosting and index access. The secret is the repository secret `FIREBASE_SERVICE_ACCOUNT_TMUORCHESTRA`.

## D-004 axe-core (MPL-2.0) allowed as a dev-only test dependency (T-104)

Approved by the owner on 2026-12-11 (answer to Q-005, option 1). Extends D-001; deviates from PLAN section 2.

- `axe-core` is MPL-2.0, which is file-level copyleft: it binds only changes to axe-core's own files, and we make none. It runs in unit and Playwright accessibility tests and is never bundled or deployed.
- The license check allows MPL-2.0 for `axe-core` itself in dev dependencies only. It is used directly, with no wrapper package (`@axe-core/playwright`, `jest-axe`, `vitest-axe` are not used), so the exception is one package. Any other MPL package, or axe-core in the production tree, still fails.
- Also in T-104, with no deviation: `@fontsource/roboto` and `@fontsource/crimson-text` (OFL-1.1) supply the brand fonts (Q-004, option 1).

## D-005 Invented fixtures replace the G-3 files (T-107)

Proposed on 2026-12-11; awaiting owner approval. Deviates from PLAN T-107 ("fixtures from your G-3 files").

- The owner has no real lists yet, so T-107 uses invented data in `fixtures/dummy/`: 60 people with fictional surnames and `example.com` emails, 4 pieces with parts, 2 concerts with chairs and assignments, 9 events, and the name tag template seeded from `docs/Orchestra_Label.docx`. All of it parses with the schemas in src/core/schemas.ts.
- `pnpm seed` (alias of `pnpm seed:dummy`) loads only that set, into the local emulators, through `writeWithHistoryTo`. It cannot reach the production project.
- Removal at go-live: delete `fixtures/dummy/` and the seed files listed in its README. Production is never seeded, so nothing live needs deleting.
- G-3 is waived for fixtures only. It is still required before any real data is used: T-202's import check ("importing the G-3 `Orchestra_List.xlsx` fixture") and G-5 need the real files.

