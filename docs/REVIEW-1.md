# Review of Phase 1 (T-101 to T-107)

Reviewer: adversarial, read-only. No code was changed. Base of the diff: `1cd277d` (T-005), because the repository has no `phase-0` tag. Phase 1 head: `cd8c7a5`. One uncommitted change exists in `vitest.rules.config.ts` (line endings only; `git diff -w` is empty).

## Verdict

Not ready to tag `phase-1`. One critical finding (an access hole in the rules), two open high findings (large templates cannot be saved, and the shell does not follow the UI mockup). The third, G-4, was done but unrecorded, and is now recorded as D-006. The rest of the foundation is solid: the history rules are tight, the import boundaries hold, and the Spark guard holds.

## Critical

### C-1. Rules never require a verified email, so an unverified Email/Password account can take an allowlisted identity

- `firestore.rules:16-22` (`signedIn`, `isAllowed`) and `firestore.rules:25` (`isAdmin`).
- `isAllowed()` trusts `request.auth.token.email` and never checks `request.auth.token.email_verified`. `grep` finds no `email_verified` or `emailVerified` anywhere in rules, src, tests or scripts.
- Failure scenario: Email/Password sign-up is enabled on the project (T-102 turns on both providers), and the sign-up call is open to anyone holding the public API key even though the UI has no sign-up form. Someone creates an account for an allowlisted address that has no Email/Password account yet, such as an editor an admin just added, or an admin who signs in only with Google. Firebase puts that address in the token as unverified. The rules accept it, so they get that user's role: read and write all data, and admin if the address is an admin's.
- Proof the rules do not check: every rules test builds its token with `authenticatedContext(uid, { email })` and no `email_verified`, and passes (`tests/rules/allowlist.test.ts:79-81`).
- Not confirmable from the repo: whether the Firebase console blocks this (disabled sign-up, or "one account per email" with the Google account already present). It cannot be treated as safe on that basis.
- Missing test: a token with `email_verified: false` for an allowlisted address must be denied.

## High

### H-1. G-4 had no recorded outcome (closed)

- `docs/PLAN.md:177` ("Exit: T-101 to T-107 done and gate G-4 passed"), `docs/PLAN.md:135`. `docs/PROGRESS.md` T-106 ends "Gate G-4 is next" and nothing recorded the result, which the release checklist requires.
- Closed: the owner reported that G-4 was done after T-106 and everything worked as expected. Recorded as D-006 in `docs/DECISIONS.md`. The only evidence is the owner's word. `pnpm bootstrap-admin` has therefore run against the live project (the rules tests only use a fake `fetch`), but it has not been re-run since T-107 or after T-150.

### H-2. Templates up to the spec's 1 MB limit cannot be saved through `writeWithHistory`

- `src/data/history.ts:60-70` (history entry stores `previous` and `next` in full), `src/core/schemas.ts:119` (template file held as `fileBase64` inside the record), spec "Templates under 1 MB ... are stored in Firestore".
- A 500 KB .docx becomes about 667 KB of base64. The history entry then holds it twice, about 1.33 MB, over Firestore's 1 MiB document limit, so the whole transaction fails. Any template above roughly 370 KB cannot be saved or updated. The seeded 267 KB label only fits because it is small.
- The same entries also grow storage by two extra copies per edit against the 1 GiB Spark cap. No test uses a template near the limit.

### H-3. The shell does not follow the UI mockup in `docs/mockup/`

- Added after the first draft: the original review did not open `docs/mockup/Main.dc.html` (v1 mockup, listed in `docs/README.md:14`). Compared against it and `tests/e2e/screenshots/home-1280.png`:
  - **Layout:** the mockup has a left navy sidebar (232 px) with the title block, a gold rule, grouped navigation and the user's name and role at the bottom. The app has a top navy header with the logo plus a white horizontal tab bar (`src/ui/AppShell.tsx`, `src/ui/theme.css`). The mockup has no horizontal tabs.
  - **Navigation:** the mockup groups it as Home; Source of truth (People, Library, Concert); Outputs (Folder print list, Generators); Edit history. The app uses the flat list from PLAN T-104 (Home, People, Library, Concerts, Generators, Sign-ups, History, Admin). The mockup has no Sign-ups or Admin entries; the plan has no Folder print list entry.
  - **Look:** the mockup uses an off-white page (`#F6F5F1`), white bordered cards, uppercase small labels and Crimson Text at larger sizes (44 px page title). The app uses a cool grey page (`theme.css` has no `#F6F5F1`) and plain headings, with no cards.
  - **Home:** the mockup's Home is a next-concert header, Key dates, Needs attention and recent history. The app's Home is "This screen is not built yet" (expected at this phase).
  - **Logo:** the mockup shows text only, no logo image; the app uses the supplied logo (required by CLAUDE.md), so that difference is correct.
- Root cause: PLAN T-104 never cites the mockup, and no test, DECISIONS entry or QUESTIONS entry mentions it (`grep` finds the word only in `docs/README.md` and an unrelated example plan). So the builder was never told to match it, and the plan's nav list and the mockup's contradict each other.
- Triage: task T-190 is drafted in `docs/PLAN.md` (adopt the mockup shell), awaiting owner approval. Alternative: record in DECISIONS why the top-bar design stands. Either is needed before Phase 2 builds screens on this shell. No test can catch drift from the mockup today.

## Medium

### M-1. A user not on the allowlist is never tested against a valid logged write

- `tests/rules/allowlist.test.ts:56-65` only tries plain `setDoc` and `deleteDoc` with no history entry. Those are denied for lacking history, so the test does not prove the allowlist denial. If `isAllowed()` were dropped from `loggedWrite` (`firestore.rules:54`) the history rule at line 84 would still stop a stranger, and no test would notice which of the two checks held. Add a stranger calling `writeWithHistoryTo` for create, update and delete.
- Same gap for a signed-out user: `allowlist.test.ts:153-160` has no logged write attempt.

### M-2. Any allowlisted user can forge history entries, and revert trusts them

- `firestore.rules:82-90`. A `history` create checks the editor, the time and the key set, but not that a record write comes with it, and does not check `collection` or `recordId`. `previous` and `next` are free-form.
- Failure scenario: an editor creates a history entry for `people/x` with a made-up `previous` and clicks Revert on it. `revertEntry` (`src/data/historyLog.ts:99`) writes that made-up data to the record. The audit log can also be padded with false entries under the editor's own name.
- Related denial of service: an editor can pre-create `history/<lastHistoryId>_del` for any record. `loggedDelete` (`firestore.rules:70`) then cannot create that id, so the record can never be deleted. Also, every record that has no `lastHistoryId` maps to the same id `legacy_del`, so only one such record can ever be deleted.
- No rules test attempts any of these.

### M-3. Rules do not validate record shape

- `firestore.rules:50-67` checks only the editor fields and the history link. The zod schemas in `src/core` are not enforced server-side, so a client that bypasses the app can store any fields (a person with no name, a stranger's `role` field, a huge blob) in a source-of-truth collection. The spec says security is light, so this is a conscious trade-off, but nothing records it as a decision, and it weakens the "correct printed output" priority.

### M-4. The "last admin" guarantee has a race

- `firestore.rules:41-43`, `src/data/users.ts:48-66`. The rules stop self-removal and self-demotion, but two admins can remove each other at the same moment, leaving no admin. The client guard reads the list first and then writes, with no transaction. Recovery exists (`pnpm bootstrap-admin`), so this is medium. The test at `tests/rules/users.test.ts:75-87` covers the sequential case only.

### M-5. Spec and rules disagree on roles

- Spec "Core records" table lists `users` role as "admin, editor, viewer"; the Users and roles table has only Admin, Editor and "No sign-in". `src/core/schemas.ts:18` and `firestore.rules:34` allow only admin and editor. No decision in `docs/DECISIONS.md` settles this. Per CLAUDE.md the spec must not be edited, so it needs a D-entry or a question.

### M-6. T-107 "pnpm dev shows them after sign-in" is not met or tested

- `docs/PLAN.md` T-107 Done when. People, Library and Concerts are still placeholders, so only History shows seeded data (`docs/PROGRESS.md` T-107 says so). `tests/rules/seed.test.ts` proves the load, but no test, e2e or unit, shows seeded records in the dev app. D-005 changes the fixture source only; it does not waive this line.

### M-7. Write path and sign-in wrapper untested

- `writeWithHistory` (`src/data/history.ts:87-96`), the wrapper that reads the signed-in email, has no test; only `writeWithHistoryTo` does. The T-103 Done when ("a `writeWithHistory` call succeeds") is covered only through the inner function. The "Sign in before saving" branch is never exercised.

## Done-when coverage

| Task | Done-when line | Proving test | Status |
| --- | --- | --- | --- |
| T-101 | valid fixtures parse | `src/core/schemas.test.ts` | covered |
| T-101 | malformed person, status, chair rejected with field-level error | `schemas.test.ts:65-80` | covered |
| T-102 | stranger denied every read and write | `allowlist.test.ts:56` | weak, see M-1 |
| T-102 | editor reads and writes source-of-truth | `allowlist.test.ts:85` | covered |
| T-102 | only admin writes `users` | `allowlist.test.ts:109,124`, `users.test.ts:52` | covered |
| T-102 | Playwright sign-in lands on home | `tests/e2e/signin.spec.ts:4` | covered |
| T-103 | direct write without history denied | `history.test.ts:53` | covered |
| T-103 | forged `updatedBy` denied | `history.test.ts:111` | covered |
| T-103 | history update and delete denied | `history.test.ts:166` | covered |
| T-103 | `writeWithHistory` stores both docs | `history.test.ts:198` | covered via inner function, see M-7 |
| T-104 | axe no serious violations on every placeholder screen | `accessibility.test.tsx:50`, `shell.spec.ts:48` | covered |
| T-104 | contrast test fails on gold text on white | `theme.test.ts:74,86-91` | covered |
| T-104 | screenshots at 1280 and 375 committed | `shell.spec.ts:72`, `tests/e2e/screenshots/` | covered |
| T-105 | edit twice, revert, record equals first version | `historyLog.test.ts:51` | covered |
| T-105 | revert appears as a history entry | `historyLog.test.ts:67` | covered |
| T-105 | never more than 50 per page | `historyLog.test.ts:101` | covered |
| T-106 | admin adds editor who can sign in | `users.test.ts:36`, `admin.spec.ts:28` | covered |
| T-106 | editor cannot open Admin | `admin.spec.ts:44`, `AdminScreen.test.tsx` | covered |
| T-106 | last admin removal refused | `users.test.ts:75`, `admin.spec.ts:52` | covered, race in M-4 |
| T-106 | gate G-4 | owner report, D-006 | covered by owner report, no repository evidence |
| T-107 | seed loads every fixture with no schema error | `dummy.test.ts`, `seed.test.ts`, `rules/seed.test.ts` | covered |
| T-107 | `pnpm dev` shows them after sign-in | none | missing, see M-6 |

Requirements in the cited spec sections with no test: "Deleting a person or piece that a concert uses is blocked" belongs to Phase 2, not tested yet. "Dates are stored as Firestore Timestamps" has no test at the data layer (the `toPlain` conversion at `src/data/historyLog.ts:35` is exercised only through the History screen).

## Rule-breaking attempts

| Attempt | Denied by a rules test? |
| --- | --- |
| Source-of-truth write with no history entry (create, update, delete) | Yes, `history.test.ts:53` |
| History entry for another record, or with different data than stored | Yes, `history.test.ts:69,89` |
| Forged `updatedBy`, `editorEmail`, client time | Yes, `history.test.ts:111,136,150` |
| History update, delete, overwrite | Yes, `history.test.ts:166,176` |
| Signed-out user, any read or write | Yes, `allowlist.test.ts:153`, `deny-all.test.ts:29,34` |
| Signed-out user, valid logged write | No test (M-1) |
| Signed-in user not on the allowlist, plain write | Yes, `allowlist.test.ts:56` |
| Signed-in user not on the allowlist, valid logged write | No test (M-1) |
| Allowlisted address with an unverified email | No test, and the rules allow it (C-1) |
| Editor adds, changes, removes users, or promotes self | Yes, `users.test.ts:52` |
| Admin deletes or demotes self | Yes, `users.test.ts:59` |
| Editor forges a standalone history entry | No test, and the rules allow it (M-2) |

## Search results

- Firebase imports outside `src/data`: none in `src/` or `scripts/` apart from `scripts/seed*.ts`, which are allowed to import it (not under `src/`). `src/ci-workflow.test.ts` only mentions the word.
- Unbounded queries: none. `src/data/historyLog.ts:70` uses `limit(50)`; `src/data/users.ts:27` uses `limit(200)`; `src/data/auth.ts:13` is a single `getDoc`.
- Open listeners: no `onSnapshot` anywhere. The only listener is `onAuthStateChanged` (`src/data/auth.ts:19`), unsubscribed on unmount at `src/ui/useSession.ts:6`.
- Blaze-only APIs: none. `firebase.json` declares Hosting and Firestore only; no Functions or Storage imports; the Spark guard test covers it.
- Gold text on white: none. `src/ui/theme.css` uses gold only for outlines, borders and fills (lines 80, 127, 191, 246, 283).
- Nondeterministic PDF output: not testable. `src/pdf/index.ts` is `export {}` and no generator exists in Phase 1. The twice-and-compare check cannot run until T-301, and no determinism test harness exists yet.
- `pnpm check`: exit 0 on `cd8c7a5` plus the line-ending-only edit to `vitest.rules.config.ts`. 217 unit tests (21 files), 38 rules tests (7 files), 16 Playwright tests, license check and Spark guard passed, and the production build succeeded. The build warns that the main JS chunk is 920 kB (276 kB gzipped), above Vite's 500 kB limit; low priority, not ranked. A green check does not close C-1, because no test covers an unverified email.

## Triage (tasks in docs/PLAN.md, approved by the owner 2026-12-11)

| Finding | Task |
| --- | --- |
| C-1 unverified email | T-150 |
| H-1 G-4 unrecorded | T-151 (closed, D-006) |
| H-2 template size vs history | T-152 |
| H-3 shell vs mockup | T-190 (approved) |
| M-1 stranger tests, M-7 wrapper untested | T-153 |
| M-2 forged history | T-154 |
| M-3 record shape | T-155 |
| M-4 last-admin race, M-5 viewer role, headers note | T-156 |
| M-6 seeded data in dev | T-157 |

## Other notes (below medium, not ranked)

- `scripts/seed.run.ts` prints the dev admin password. It is a throwaway emulator account (D-005), so fine.
- No security headers (CSP, frame options) in `firebase.json` hosting config. Acceptable given "security deliberately light", but worth one line in DECISIONS.
- `docs/PLAN.md:388` has a stray "Done when: you have reviewed the documents ..." line under section 10 that belongs to a Phase 5 task; harmless.
