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

Approved by the owner on 2026-12-11. Deviates from PLAN T-107 ("fixtures from your G-3 files").

- The owner has no real lists yet, so T-107 uses invented data in `fixtures/dummy/`: 60 people with fictional surnames and `example.com` emails, 4 pieces with parts, 2 concerts with chairs and assignments, 9 events, and the name tag template seeded from `docs/Orchestra_Label.docx`. All of it parses with the schemas in src/core/schemas.ts.
- `pnpm seed` (alias of `pnpm seed:dummy`) loads only that set, into the local emulators, through `writeWithHistoryTo`. It cannot reach the production project.
- Removal at go-live: delete `fixtures/dummy/` and the seed files listed in its README. Production is never seeded, so nothing live needs deleting.
- G-3 is waived for fixtures only. It is still required before any real data is used: T-202's import check ("importing the G-3 `Orchestra_List.xlsx` fixture") and G-5 need the real files.


## D-006 Gate G-4 passed (after T-106)

Reported by the owner on 2026-12-11 and recorded here during the Phase 1 review (finding H-1). The owner ran the G-4 steps after T-106 and everything worked as expected. No problems were reported. The owner's own words are the only evidence; no log or screenshot is in the repository.

- Not re-run after the later Phase 1 changes. T-150 (verified-email rules) changes who can sign in, so the first sign-in after T-150 goes live is checked by T-150's own Playwright test and by the owner signing in once; any surprise is reported then.

## D-007 Cabinet members sign in with Google only (T-150)

Answer to Q-007, given by the owner on 2026-12-11: option 1, "Google sign-in only". Deviates from T-102, which offered Email/Password as well.

- The rules require `request.auth.token.email_verified == true` for every allowlist, admin and source-of-truth check. Google sign-in is always verified.
- The email and password form is removed from the sign-in screen. There is no sign-up or verification step in the app.
- A signed-in account whose email is not verified (only possible through an Email/Password account made outside the app) sees a message that says so and offers "Sign out". It never reaches the home screen.
- Owner step: in the Firebase console, turn off the Email/Password provider (or open sign-up) and report whether the console allowed it. Until then the rules are what protect the allowlist.

## D-008 Template files live in their own documents (T-152)

Answer to Q-008, given by the owner on 2026-12-12: option 2, with the 700 KB file limit I proposed. Fixes review finding H-2.

- A template record keeps `fileHash` (SHA-256 of the file, hex) and `fileSize` (bytes) instead of the file. The file itself is one immutable document at `templates/{id}/files/{fileHash}` holding the base64 text, so the record and every history entry stay small and a revert is exact.
- Changing the file writes a new file document (named by its hash, so the same bytes are stored once) in the same transaction as the record and its history entry. Reverting or re-creating a record just points it at a file document that is still there.
- File documents are content, not records: they can be created but never changed or deleted, and carry no history entry of their own. The template record's history entry names the file that each version used. They are kept after a template is deleted so that reverting the delete works; the cost is under 1 MB of storage per distinct file against the 1 GiB Spark cap.
- Limit: a template file may be at most 700 KB (716,800 bytes). That is 955,736 base64 characters, which fits a Firestore document under 1 MiB. The app refuses a larger file with "This file is too large. Template files must be under 700 KB." before any write; the rules also reject it. This narrows the spec's "under 1 MB" because base64 of 1 MB cannot fit one document.

## D-009 Record shape is checked in the rules, refinements stay in the app (T-155)

Fixes review finding M-3. The task text asked for this note; it is not a spec deviation.

- Every source-of-truth write must now carry exactly the fields of its zod schema in `src/core/schemas.ts` plus the three editor fields, with the required ones present and basic types right (strings, integers, booleans, timestamps, lists, maps, and the allowed values for person `status`, event `type` and template `type`). Delete is unchanged.
- The lists are written by hand in `firestore.rules` (`validPerson`, `validPiece`, and so on). `scripts/rulesShape.test.ts` reads them back and compares them with the schemas, so adding or removing a schema field without changing the rules (or the reverse) fails `pnpm test`. A schema field with a default (for example `availableParts`) counts as required in the rules, because the app stores parsed output.
- Also checked in the rules because they are cheap: required text is not empty; counts such as `copies`, `version` and `number` are at least 1; years are 0 to 3000; a part link starts with `https://`; a sign-up sheet closes after it opens; a template has a file or a layout, and a file comes with its size and a 64-character hex hash.
- Client-side only, because the rules language cannot loop over a list or run the zod checks: the contents of lists (rehearsal dates, deadlines, program order, slots, positions, available parts), whitespace trimming of text, the email format of a person, full URL validity of a part link, that ids named in a record exist, and that `intermissionAfter` is within the program. Text length is also unchecked here; Firestore's 1 MiB document limit is the only cap.
- Consequence for later tasks: a screen must write a record that passes its schema (with defaults applied), or the save is refused by the rules.


## D-010 The last-admin race is accepted (T-156)

Fixes review finding M-4. Approved by the owner on 2026-12-12.

- The rules stop an admin from removing or demoting themselves, but two admins removing each other at the same moment can leave no admin. Firestore rules cannot count documents, and the client cannot make the check atomic without a transaction the rules could verify, so the race is accepted.
- Recovery: run `pnpm bootstrap-admin` to make an admin again.
- For the future docs/HANDOFF.md: "If no one can reach Users and roles, run `pnpm bootstrap-admin` to restore an admin."

## D-011 The `viewer` role is dropped (T-156)

Fixes review finding M-5. Approved by the owner on 2026-12-12. Deviates from the spec's Core records table, which is not edited.

- The spec's Core records table lists `users` role as "admin, editor, viewer". Its Users and roles table has only Admin, Editor and "No sign-in". The schema (`src/core/schemas.ts`), the rules and the UI allow only `admin` and `editor`, and that stays.
- Where the two spec tables disagree, the Users and roles table wins. No viewer role is built for v1.

## D-012 No custom security headers on Hosting for v1 (T-156)

Review note on `firebase.json`. Approved by the owner on 2026-12-12.

- No CSP, frame options or other custom headers are set. Security is deliberately light for v1, the app holds no payment or public-user data, and every write is gated by sign-in and the rules.
- Hosting's default headers apply. If this changes, add a task to set headers in `firebase.json` and test the app under them.

## D-013 `pako` is allowed under `(MIT AND Zlib)` for pdf-lib (T-301)

Answers Q-011. Approved by the owner on 2026-12-13.

- pdf-lib and `@pdf-lib/fontkit` depend on `pako` 1.0.11, licensed `(MIT AND Zlib)`. The Zlib license is permissive.
- `scripts/license-check.ts` allows that license for the package named `pako` only; every other package still has to match the permitted list. A test in `scripts/license-check.test.ts` covers both sides.

## D-014 Home dashboard reads eight collections, not five (T-212)

AWAITING OWNER APPROVAL. Answers Q-012 part 2; docs/PLAN.md T-212 now says 8 and the Playwright test asserts exactly 8. docs/SPEC.md is unchanged.

- T-212 said "at most 5 queries". The home screen needs the next 14 days of events (1), the next concert (2), the pinned links (3), and, for the next concert's warnings from `folderPrintList`: chairs (4), assignments (5), people (6), pieces (7) and the parts of the program's pieces (8). Each is one bounded read of a collection, once, when Home opens. Parts live under each piece, so they are one read per piece in the program; they are counted once as "parts". With no upcoming concert Home reads 3.
- No listeners: every read is a one-time `getDocs` / `getDoc`.
- Reads per Home visit are about 1 + 1 + 1 + chairs (about 60) + assignments (hundreds) + people (60) + pieces + parts, a few hundred documents, far below the 50,000 per day Spark limit.
- `settings` is a new collection holding only `settings/pinnedLinks`: readable by every signed-in allowlisted user, written only by admins, through `writeWithHistory`.
