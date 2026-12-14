# Implementation Plan for Claude Code

Dec 11, 2026 · @Joseph

Claude Code builds the dashboard in six phases and 44 tasks, one task per session, with 13 human gates where only you can verify, decide or provide something.

## 1. How to use this plan

Each task fits one Claude Code session, ends with a green check and a commit, and is started with /task T-xxx in a fresh session. Work tasks in ID order unless a task says otherwise, and never start a task before every task it depends on appears in docs/PROGRESS.md.

1. Open a fresh Claude Code session in the repository root.
2. Run /task T-xxx (defined in section 3). Claude Code reads CLAUDE.md, the task entry and the specification sections the task cites.
3. Claude Code writes failing tests, implements, and runs `pnpm check` until it passes.
4. It commits as `T-xxx: title`, appends one line to docs/PROGRESS.md, pushes to origin, reports the evidence for each Done when line, and stops. It does not start the next task.
5. You review the diff and the evidence. At a human gate (section 4) you do the listed action and report back before the next task starts.
6. After the last task of a phase, run /review-phase N in a fresh session (section 11), triage the findings, and tag the repository phase-N.

Files Claude Code reads and writes:

| File | Purpose | Who edits it |
| --- | --- | --- |
| docs/SPEC.md | The specification, exported from the first tab of this doc as Markdown. Source of truth. | You, when the spec changes. Claude Code never edits it. |
| docs/PLAN.md | This tab, exported as Markdown. | You |
| docs/PROGRESS.md | One line per finished task: ID, date, commit, notes. | Claude Code |
| docs/QUESTIONS.md | Blocking ambiguities with options and a recommendation. | Claude Code writes, you answer |
| docs/DECISIONS.md | Spike results and any approved deviation from the spec. | Claude Code drafts, you approve |
| docs/DEPENDENCIES.md | Every third-party dependency with license and reason. | Claude Code |
| docs/HANDOFF.md | How a future cabinet runs, edits and redeploys the app. | Claude Code, from Phase 5 |

Spec sections are cited by name, for example "Spec M1 Editor screens" for Module 1's Editor screens list, or "Spec Architecture". Questions still open in the spec's Open questions list are answered before the task that cites them; if one is still open when its task starts, Claude Code writes it to docs/QUESTIONS.md and stops. It never resolves a specification question by guessing.

## 2. Repository and toolchain

The repository is one TypeScript project: a React single-page app on Firebase Hosting and Firestore (project `tmuorchestra`, Spark plan), plus a small Node job for the VPS. Install these before task T-001 (gate G-1):

- Git and a GitHub repository.
- Node.js LTS (pinned in `.nvmrc`) and pnpm (pinned in `package.json` `packageManager`).
- Firebase CLI, signed in to the account that owns `tmuorchestra`.
- Java 17 or newer, for the Firestore emulator used by security rules tests.
- Claude Code.
- Later, as the phases need them: a Linux VPS with Node.js LTS (Phase 5) and an orchestra Gmail account with an app password (gate G-11).

| Path | Spec component | Rules |
| --- | --- | --- |
| src/core | Pure logic: types, schemas, derivations, layout engine | No Firebase, no DOM, no clock, no randomness. Same input gives the same output. Fully unit tested. |
| src/pdf | All PDF and Word generators | Input is plain data from src/core, output is bytes. No Firebase. Fonts and logos come from src/assets. |
| src/data | Firestore access | The only folder that imports Firebase. Every write goes through `writeWithHistory`. |
| src/ui | React screens and components | Reads through src/data hooks, renders, calls generators. No direct Firestore calls. |
| src/assets | Brand assets | Supplied logo files, Roboto and Crimson Text font files. Never redrawn or edited. |
| firestore.rules, firestore.indexes.json, firebase.json | Spec Architecture | Rules enforce the allowlist, roles and history. firebase.json declares Hosting and Firestore only. |
| tests/rules | Rules tests | Run against the Firestore emulator. |
| tests/e2e | End-to-end tests | Playwright against the emulator and a local build. |
| vps/reminders | Spec Constraints (helper server) | Node job, its own package.json. Shares only src/core types with the app. |
| fixtures | Test data | Anonymized roster, a sample concert, the label .docx, a sample program sheet, a sample venue. |
| docs | Documents | The files in section 1. |

Dependency rule: every dependency must use a permissive license (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, or OFL-1.1 for fonts), enforced in `pnpm check` by a license checker. Likely dependencies, each license-checked before adoption: react, react-router, vite, firebase, zod, pdf-lib, @pdf-lib/fontkit, docxtemplater, pizzip, exceljs or papaparse, ical-generator, vitest, @firebase/rules-unit-testing, playwright, firebase-admin and nodemailer (VPS only). Claude Code records every dependency in docs/DEPENDENCIES.md.

## 3. Working rules

Task T-002 commits the three files below verbatim. They are the only instructions Claude Code needs besides the task entry itself.

**3.1 CLAUDE.md**

```markdown
# CLAUDE.md

Project: TMU Orchestra Cabinet dashboard. Firebase project `tmuorchestra`.
Spec: docs/SPEC.md. Plan: docs/PLAN.md.
Priorities, in order: costs $0 and runs unattended, correct printed output, ease of use for non-technical cabinet members, looks.

## Workflow
- Work on exactly one task ID per session. Before writing code, read the task in docs/PLAN.md and every spec section it cites.
- Write failing tests first, then implement, then run `pnpm check` until it passes.
- Commit as `T-xxx: title`, append one line to docs/PROGRESS.md, push to origin, and stop. Never start the next task.
- If the spec is ambiguous, contradictory or impossible, stop and write docs/QUESTIONS.md with options and a recommendation. Never guess.
- Never edit docs/SPEC.md. A deviation needs an entry in docs/DECISIONS.md approved by the owner.
- Do not add features, options or abstractions the task does not ask for.

## Hard rules
- Spark plan only. Never use Cloud Functions, Cloud Storage, Extensions, or anything that needs the Blaze plan. firebase.json declares Hosting and Firestore only.
- Every feature in src/ must work with the VPS switched off. Only vps/ may depend on the VPS.
- src/core and src/pdf never import Firebase or touch the DOM. Only src/data imports Firebase.
- Every Firestore write to a source-of-truth collection goes through `writeWithHistory`, which writes the change and its history entry in one batch. Rules reject a write without its history entry.
- Queries are bounded (limit or a concert filter) and listeners run only on open screens. Stay far below 50,000 reads and 20,000 writes per day.
- Dates are stored as Firestore Timestamps and shown in America/Los_Angeles.
- Brand: Navy #0C2340, Gold #DAAA00, Roboto and Crimson Text. Gold is never used for text on white (it fails contrast). Logos are used only from src/assets, never redrawn, recolored or distorted.
- Screens meet WCAG 2.1 AA: labels on every input, keyboard reachable, visible focus.
- PDF output is deterministic: fixed metadata dates, embedded fonts, same data gives the same bytes.
- A new dependency goes in docs/DEPENDENCIES.md with license and reason, and the license check must pass.
- A task without tests is not done. Unit tests beside code, rules tests in tests/rules, Playwright for flows.
- Never write secrets (service account keys, SMTP passwords, deploy tokens) to files, logs, commits or chat. The Firebase web config is public by design and may be committed.

## Commands
- `pnpm check`: prettier check, eslint (including the import boundaries above), tsc, vitest, rules tests in the emulator, license check, production build, and the Spark guard.
- `pnpm dev`: app against the local emulator with seeded fixtures.
- `pnpm golden`: regenerate golden PDFs and text extracts. Review every diff by hand before committing.
```

**3.2 .claude/commands/task.md**

```markdown
Implement task $ARGUMENTS from docs/PLAN.md.

1. Read CLAUDE.md, the task entry, and each spec section it cites in docs/SPEC.md. Confirm every dependency task appears in docs/PROGRESS.md.
2. State the files you will create or change and the tests you will write.
3. Write failing tests, implement, and run `pnpm check` until it is green.
4. For each line of the task's Done when, quote the command output that proves it.
5. Commit, append to docs/PROGRESS.md, push to origin, and stop. Report what changed, the evidence, and any open questions.

Stop and ask if: the spec is ambiguous, a dependency falls outside the license list, a feature would need the Blaze plan, a test fails and you cannot explain why, or the task reaches a human gate.
```

**3.3 .claude/commands/review-phase.md**

```markdown
Review phase $ARGUMENTS as an adversarial reviewer with no stake in the code. Fix nothing.

1. Read the spec sections cited by the phase's tasks and the diff since the previous phase tag.
2. For every Done when line and every requirement in those sections, find the test that proves it. List each one that lacks a test.
3. Try to break the rules: write to a source-of-truth collection without a history entry, as a signed-out user, as a user not on the allowlist, and as an editor doing an admin action. Every attempt must be denied by a rules test.
4. Search for Firebase imports outside src/data, unbounded queries, listeners left open, Blaze-only APIs, gold text on white, and nondeterministic PDF output (run each generator twice and compare bytes).
5. Write findings to docs/REVIEW-$ARGUMENTS.md, ranked critical, high, medium, each with file and line.
```

## 4. Human gates

Thirteen points need something only you can do: a console setting, a secret, real data, paper in a printer, or a judgment. Claude Code stops at each one and waits for your report.

| Gate | Before or after | You do | Report back |
| --- | --- | --- | --- |
| G-1 | Before T-001 | Create the GitHub repository and install the prerequisites in section 2. Export the first tab of this doc to docs/SPEC.md and this tab to docs/PLAN.md. | Repository URL and confirmation |
| G-2 | Before T-005 | In the Firebase console for `tmuorchestra`: confirm the Spark plan; create the Firestore database (the region is permanent, so choose a US region on purpose); enable Google and Email/Password sign-in; create a deploy service account and store its key as a GitHub Actions secret. | Region chosen, secret name, confirmation. Never paste the key. |
| G-3 | Before T-107 | Provide an export of `Orchestra_List.xlsx` and one real concert's parts list, seating and concert order from Dr. Kim. Say whether real names may go in the repository or must be anonymized. | Files and the naming decision |
| G-4 | After T-106 | Run the admin bootstrap script with your email, sign in on the deployed site, and add Dr. Kim as the second admin. | Confirmation and anything confusing |
| G-5 | After T-208 | Compare the folder print list for a past concert with what you actually printed. | Every difference |
| G-6 | After T-302 | Print the stand cards on cardstock, fold them, and compare them with your mail-merge cards. Answer the spec's name tag questions (fold orientation, chair or instrument, navy shade). | Photos, answers, fixes needed |
| G-7 | Before T-304 | Give the Avery product number for folder labels and measure one sheet. | Product number, label size, margins |
| G-8 | Before T-309 | Provide the existing recital program file to match (spec TODO). | File |
| G-9 | Before T-401 | Measure each venue: stage width and depth, front shape, risers, fixed obstacles, door the crew uses. | Dimensions in feet, photos |
| G-10 | After T-405 | Give a generated diagram to the setup crew for a real setup. | Whether it matched the room and what they asked about |
| G-11 | Before T-502 | Create the orchestra Gmail account with an app password, create a Firestore service account key for the VPS, and place both on the VPS as environment variables. | Confirmation only. Never paste either secret. |
| G-12 | After T-503 | Pilot: Dr. Kim and two cabinet members each do one real task (edit a seating, print cards, make a sign-up sheet) without your help. | Time taken and every point of confusion |
| G-13 | After T-505 | Transfer ownership of `tmuorchestra` and the GitHub repository to the shared orchestra account, then switch the VPS off for a week. | Confirmation that every core feature still works |

## 5. Phase 0: Bootstrap

Phase 0 produces an empty app whose single command, `pnpm check`, enforces every hard rule in CLAUDE.md, and which deploys itself to Firebase Hosting. Exit: T-001 to T-005 done, CI green, and the placeholder page live.

**T-001 Project skeleton.** Spec Architecture. Depends on G-1.

- Build: Vite, React and TypeScript in strict mode; pnpm; the folders in section 2 with placeholder index files; prettier, eslint and vitest configured; `.nvmrc`; `.gitignore`; MIT LICENSE.
- Done when: `pnpm install`, `pnpm build` and `pnpm test` succeed on a fresh clone, and the dev server shows a placeholder page.

**T-002 Guardrail files.** Depends on T-001.

- Build: CLAUDE.md, .claude/commands/task.md and .claude/commands/review-phase.md copied verbatim from section 3; empty templates for docs/PROGRESS.md, QUESTIONS.md, DECISIONS.md and DEPENDENCIES.md.
- Done when: every listed file exists and its contents match section 3 exactly.

**T-003 The check command.** Spec Constraints. Depends on T-001.

- Build: `pnpm check` runs prettier check, eslint, tsc, vitest, the license check, and the production build. Eslint import boundaries fail when `firebase` is imported outside src/data or when src/core or src/pdf use the DOM. A Spark guard fails when firebase.json declares functions, storage or extensions, or when source imports `firebase/functions` or `firebase/storage`.
- Done when: adding `import 'firebase/storage'` to src/ui makes check fail, adding a `functions` block to firebase.json makes check fail, importing `firebase/firestore` in src/core makes check fail, and removing each makes check pass.

**T-004 Firebase config and emulator.** Spec Architecture. Depends on T-003.

- Build: firebase.json (Hosting with SPA rewrites, Firestore only), `.firebaserc` pointing at `tmuorchestra`, deny-all firestore.rules, firestore.indexes.json, the emulator config, and a tests/rules harness with @firebase/rules-unit-testing. `pnpm check` starts the emulator for rules tests.
- Done when: a rules test proves an unauthenticated read and write are both denied, and it runs inside `pnpm check`.

**T-005 Continuous integration and deploy.** Depends on T-004 and G-2.

- Build: a GitHub Actions workflow that runs `pnpm check` on every push and pull request, and on `main` deploys Hosting and Firestore rules and indexes using the service account secret from G-2.
- Done when: the first run on `main` passes, the placeholder page loads at the project's `web.app` URL, and the deploy log shows no secret value.

## 6. Phase 1: Foundation

Phase 1 builds the data model, sign-in with an allowlist, the history-logged write path, and the branded shell that every module sits in. Exit: T-101 to T-107 done and gate G-4 passed.

**T-101 Domain model and schemas.** Spec Architecture (Core records), M1. Depends on T-003.

- Build: TypeScript types and zod schemas in src/core for every record in the spec's Core records table, including `history`. People status is one of student, alumni, faculty, professional. A chair holds a label (section name plus ordinal, such as Horn 3), a section, an optional person and a stand number. An assignment links a concert, piece, part and chair, with a copy count.
- Done when: valid fixture records parse; one test per schema shows a malformed record (missing name, unknown status, chair without a section) is rejected with a field-level error.

**T-102 Sign-in and allowlist.** Spec Architecture (Stack), Overview (Users and roles). Depends on T-004, T-101.

- Build: Firebase Authentication with Google and Email/Password in src/data; a sign-in screen; a `users/{email}` allowlist with role admin or editor; rules that admit only allowlisted, signed-in users to any collection except published sign-up sheets.
- Done when: rules tests show a signed-in user not on the allowlist is denied every read and write; an editor can read and write source-of-truth collections; only an admin can write `users`; Playwright signs in against the emulator and lands on the home screen.

**T-103 History-logged writes.** Spec M1 (Data entry rules). Depends on T-102.

- Build: `writeWithHistory(collection, id, change)` in src/data, a batch that writes the record with `updatedBy`, `updatedAt` and `lastHistoryId`, and a `history/{id}` entry with collection, record id, editor email, server time, the previous version and the new version. Rules use `getAfter` and `existsAfter` so a source-of-truth write without its matching history entry, or with an editor field that is not the caller, is denied. History entries can be created but never changed or deleted.
- Done when: rules tests show a direct write without history is denied, a forged `updatedBy` is denied, an update or delete of a history entry is denied, and a `writeWithHistory` call succeeds and stores both documents.

**T-104 App shell and brand theme.** Spec Overview (Constraints). Depends on T-102.

- Build: layout with header, navigation (Home, People, Library, Concerts, Generators, Sign-ups, History, Admin) and a signed-in user menu; theme tokens for navy, gold and neutrals; Roboto for UI and Crimson Text for headings; supplied logos from src/assets; responsive down to a 375 px phone width.
- Done when: an axe accessibility test reports no serious violations on every placeholder screen; a contrast test fails if gold is used as text on white; Playwright screenshots at 1280 px and 375 px are committed.

**T-105 Edit history screen and revert.** Spec M1 (Data entry rules). Depends on T-103, T-104.

- Build: a History screen listing entries newest first with editor, time, record and a field-level diff, filterable by collection and editor, paged 50 at a time; a Revert button that writes the previous version back through `writeWithHistory`.
- Done when: a test edits a person twice, reverts the second edit, and the record equals the first version; the revert itself appears as a history entry; the list never reads more than 50 entries per page.

**T-106 User management.** Spec Overview (Users and roles). Depends on T-105.

- Build: an Admin screen to add, change the role of, and remove allowlisted users; a `pnpm bootstrap-admin <email>` script that uses the Firebase CLI login to create the first admin; a guard that blocks removing the last admin.
- Done when: rules tests and Playwright show an admin adding an editor who can then sign in, an editor cannot open the Admin screen, and removing the last admin is refused. Then gate G-4.

**T-107 Fixtures and seed.** Spec M1. Depends on T-101 and G-3.

- Build: fixtures from your G-3 files (anonymized if you said so): about 60 people, 4 pieces with parts, 2 concerts with chairs and assignments, events, and the label .docx. A `pnpm seed` script loads them into the emulator.
- Done when: `pnpm seed` loads every fixture with no schema error, and `pnpm dev` shows them after sign-in.

**Phase 1 review fixes (T-150 to T-157).** From docs/REVIEW-1.md. The owner approved T-150 and T-152 to T-157 as written on 2026-12-11 (T-151 is closed). Run them in numeric order before Phase 2 starts; T-153 and T-154 change rules, so run them one at a time. T-150 comes first because it closes the critical finding.

**T-150 Require a verified email in the rules.** Review C-1. Spec Overview (Users and roles), Architecture (Stack). Depends on T-102.

- Build: `signedIn()` in firestore.rules also requires `request.auth.token.email_verified == true`, so every allowlist, admin and source-of-truth check inherits it. The sign-in screen and session state say plainly, in the existing "denied" style, when the account's email is not verified, and what to do next. The rules tests' helper sets `email_verified: true` by default and each test that needs the opposite sets it false. Before building, answer this in docs/QUESTIONS.md with options and a recommendation, and stop for the owner (do not guess): how does an Email/Password cabinet member get a verified account, given the UI has no sign-up form? Options to weigh: Google sign-in only; a "send me a verification link" step on the sign-in screen; admin-created accounts with a password-reset email, which verifies the address. Record the owner's answer in docs/DECISIONS.md.
- Owner step with this task: in the Firebase console, turn off open sign-up for Email/Password if the console offers it, and report whether it did.
- Done when: rules tests show an allowlisted address with `email_verified: false` is denied every read and write, including as an admin on `users`, while the same address verified is admitted; a Playwright test shows an unverified account sees the verification message and not the home screen; the existing Playwright sign-in tests still pass.

**T-151 Record gate G-4. Closed, no work left.** Review H-1.

- The owner ran G-4 after T-106 and reported that everything worked as expected. The outcome is recorded as D-006 in docs/DECISIONS.md. The number T-151 is kept so the numbering of T-150 to T-157 stays stable.

**T-152 Make template files fit inside history entries.** Review H-2. Spec Architecture (Stack: templates under 1 MB are stored in Firestore), M1 (Data entry rules). Depends on T-103.

- Build: a template record whose file is near the spec's 1 MB limit must save, update, revert and delete through `writeWithHistory`. Today the file sits in the record as `fileBase64`, and the history entry holds it twice, so a file over roughly 370 KB makes the commit exceed Firestore's 1 MiB document limit. Before building, write docs/QUESTIONS.md with options and a recommendation, and stop for the owner. Options to weigh: (1) the history entry omits `fileBase64` and keeps a content hash and size, and a template's file is never edited in place, a new `version` is a new record, so revert means "use the earlier version"; (2) store each file in its own document under `templates/{id}/files/{version}`, so history entries stay small; (3) cap template files at about 300 KB and record that as a deviation from the spec. Recommendation: option 2, because it keeps revert exact and the 1 MB limit. Whatever is chosen, update the rules and schemas together.
- Done when: a test writes, updates, reverts and deletes a template whose file is about 700 KB through `writeWithHistory` against the emulator, with the rules enforced; a test shows a file over the chosen limit is refused with a plain message before any write; the seeded 267 KB label still loads.

**T-153 Close the rules and write-path test gaps.** Review M-1, M-7. Depends on T-150.

- Build: tests only. In tests/rules, add a signed-in user who is not on the allowlist and a signed-out visitor each attempting a valid logged create, update and delete (a correct history entry in the same batch, built by `writeWithHistoryTo`); and an editor attempting each admin action on `users` through the real data functions. In src/data, a unit test for `writeWithHistory` and `revertEntry` that checks the signed-in email is passed through and that a signed-out call throws "Sign in before saving" and "Sign in before reverting". Then prove the new tests bite: temporarily remove `isAllowed()` from `loggedWrite` in a scratch copy of the rules and show the stranger test fails, and say so in the commit message. Change no product code.
- Done when: the new rules tests fail against the scratch rules without `isAllowed()` in `loggedWrite` and `loggedDelete`, pass against the real rules, and the unit tests pass.

**T-154 Stop forged history entries.** Review M-2. Spec M1 (Data entry rules). Depends on T-153.

- Build: tighten the `history` create rule so an entry can only be created in the same commit as the record change it describes: after the commit, the named record's `lastHistoryId` equals the entry's id (or, for a delete entry, the record no longer exists), and `next` equals the stored record (or is null for a delete). Use `path()` with the entry's `collection` and `recordId` to find the record. Delete entries keep the `<lastHistoryId>_del` id, but can no longer be created in advance. Records that have no `lastHistoryId` must not exist outside the seed: make the seed write through `writeWithHistoryTo` (it already does) and add a check that fails if any record is written without one. Keep `revertEntry` working for creates, updates and deletes.
- Done when: rules tests show an allowlisted editor cannot create a standalone history entry for any collection, cannot pre-create `<id>_del` to block a delete, and cannot create an entry whose `next` differs from the stored record; the T-105 revert tests and the T-103 tests still pass; and a test shows a forged `previous` cannot be reverted because the entry cannot exist.

**T-155 Check record shape in the rules.** Review M-3. Spec M1, Architecture (Core records). Depends on T-154.

- Build: for each source-of-truth collection, the `loggedWrite` rule also requires the allowed key set (`keys().hasOnly(...)`, with the editor fields included) and the required keys with the right basic types, for example a person has a string first and last name and a status from the four allowed values. The lists are generated from the zod schemas in src/core into a rules fragment, or checked against them by a test, so the two cannot drift apart. Rules do not replicate every zod refinement; say in docs/DECISIONS.md which checks stay client-side only.
- Done when: a rules test per collection shows a record with an unknown field, a missing required field and a wrong type is denied; every valid fixture in fixtures/dummy still writes; a test fails if a schema gains or loses a field without the rules list changing.

**T-156 Record accepted risks and spec conflicts.** Review M-4, M-5 and the security-headers note. Depends on T-150.

- Build: no code. Write docs/DECISIONS.md entries for owner approval: (a) the last-admin race, two admins removing each other at the same moment, is accepted because rules cannot count documents, with `pnpm bootstrap-admin` as the recovery and one line for the future docs/HANDOFF.md; (b) the `viewer` role in the spec's Core records table is dropped, since the Users and roles table has no viewer and the schema, rules and UI allow only admin and editor (the spec is not edited); (c) no custom security headers (CSP, frame options) are set on Hosting for v1, or, if the owner prefers, a follow-up task adds them. Claude Code drafts, the owner approves each.
- Done when: DECISIONS.md holds the three entries with the owner's approval recorded, or a new task exists for any the owner rejects.

**T-157 Show seeded data in the dev app.** Review M-6. Spec M1. Depends on T-107, T-154.

- Build: T-107's "pnpm dev shows them after sign-in" cannot be met while People, Library and Concerts are placeholders. Add a Playwright test, run against the seeded emulators, that signs in as the dev admin and finds the seeded entries on the History screen. Add the sentence "and the seeded people, pieces and concerts appear after `pnpm seed`" to the Done when of T-201, T-203 and T-204 so the rest of that line is proved when the screens exist. No new screens.
- Done when: the Playwright test passes with the seed loaded and fails with the emulator empty; T-201, T-203 and T-204 carry the added sentence; docs/PROGRESS.md notes that T-107's line is fully met once those three are done.

**T-190 Match the app shell to the UI mockup.** Phase 1 review finding H-3 (docs/REVIEW-1.md). Spec Overview (Constraints). Depends on T-104. Runs before Phase 2 starts.

- Reference: `docs/mockup/Main.dc.html` and its README (layout, colors, nav structure, copy). It cannot be opened directly; read the source, or open the claude.ai link in `docs/mockup/README.md`. Where the mockup and CLAUDE.md conflict (the mockup shows no logo image), CLAUDE.md wins: keep the supplied logo from src/assets.
- Build: replace the top header and tab bar in `src/ui/AppShell.tsx` and `src/ui/theme.css` with the mockup's shell: a left navy sidebar (about 232 px) holding the logo, "Orchestra Cabinet" in Crimson Text, a short gold rule, grouped navigation with small uppercase group labels, and the signed-in user's name and role at the bottom; the page area uses the mockup's off-white background (`#F6F5F1`), white bordered cards, uppercase small labels and its heading sizes. The sidebar stacks above the content at narrow widths and stays usable at 375 px. Navigation keeps every existing route and its label, grouped as: Home; Source of truth (People, Library, Concerts); Outputs (Generators); Sign-ups; History; Admin (admins only). The mockup's "Folder print list" entry is added by the Phase 2 task that builds that screen. Keep the user menu with sign-out. No new screens, no Home content (that comes with T-201 onward), no new dependencies.
- Owner decision (2026-12-11): labels stay as in T-104 ("Concerts", "History"), not the mockup's "Concert" and "Edit history". The nav grouping above is approved as written. T-190 is approved to run.
- Done when: unit tests show the grouped navigation lists every route once, hides Admin from editors and marks the current page with `aria-current`; the axe tests (jsdom and Playwright) still report no serious violations on every screen at 1280 px and 375 px; the contrast test still passes and no gold text appears on white or off-white; keyboard focus is visible on every sidebar item; Playwright shows no sideways scrolling at 375 px; the committed screenshots at 1280 px and 375 px are replaced and you have compared them with the mockup by eye.

## 7. Phase 2: Source of truth

Phase 2 builds every editor screen in Module 1 and ends with the librarian's folder print list generated from real concert data. Exit: T-201 to T-212 done and gate G-5 passed. T-201, T-203 and T-210 may run in parallel git worktrees after T-107; merge in task order. T-301 (PDF foundation, Phase 3) runs right after T-207 so that T-208 can use it.

**T-201 People.** Spec M1 (Editor screens 1). Depends on T-107.

- Build: a spreadsheet-style grid of people with inline editing, sorting, filtering by status and instrument, add and mark inactive. Every save goes through `writeWithHistory`.
- Done when: Playwright edits a cell, reloads, and sees the change plus a history entry; filtering by professional shows only professionals; the grid shows 200 people without paging lag (record the time); and the seeded people, pieces and concerts appear after `pnpm seed`.

**T-202 Spreadsheet import.** Spec M1 (Data entry rules). Depends on T-201.

- Build: upload .xlsx or .csv, map columns to fields (remembering the last mapping), match existing people by email or name, and preview adds, changes and skips before saving. Saves are batched through `writeWithHistory`.
- Done when: importing the G-3 `Orchestra_List.xlsx` fixture creates the expected people; importing it twice creates no duplicates; a row with an unknown status appears in the preview as an error and is not saved.

**T-203 Library.** Spec M1 (Editor screens 2, OneDrive library index). Depends on T-107.

- Build: pieces with title, composer, composer years, arranger, year, duration and instrumentation; parts with name, number, page count and OneDrive link; bulk paste of part names and links; an indicator for parts with no link.
- Done when: pasting 20 tab-separated part rows creates 20 parts; a link that is not an https URL is rejected; the piece list filters by composer; and the seeded people, pieces and concerts appear after `pnpm seed`.

**T-204 Concerts.** Spec M1 (Editor screens 3). Depends on T-203.

- Build: concerts with title, semester, date and time, venue, rehearsal and dress rehearsal dates, deadlines and program text; program order by drag and drop with an intermission marker.
- Done when: reordering pieces persists after reload; a test confirms times display in Pacific time across a daylight-saving change; and the seeded people, pieces and concerts appear after `pnpm seed`.

**T-205 Seating.** Spec M1 (Editor screens 4). Depends on T-201, T-204.

- Build: for a concert, chairs by section with ordinal labels, assignment of a person to each chair, student and professional chairs marked, copy seating from another concert, and stand numbers for strings.
- Done when: copying seating from the fixture concert reproduces every chair; one person cannot sit in two chairs of the same concert; a chair can be left empty.

**T-206 Part assignments.** Spec M1 (Editor screens 5). Depends on T-205.

- Build: a grid with chairs as rows and the concert's pieces as columns; each cell is a dropdown of that piece's parts; wind and brass copy counts per cell; fill-down and "same as chair label" shortcuts.
- Done when: Playwright fills the fixture concert's grid and every assignment persists; a part already given to another chair is flagged; a piece with no parts shows a link to the Library.

**T-207 Folder print list (core).** Spec M1 (Derived outputs). Depends on T-206.

- Build: a pure function in src/core taking a concert, its chairs, assignments and pieces, and returning per folder, in concert order, each piece and part with copy count; plus totals per part split into student and professional batches; plus warnings (unassigned chair, part without a link, part without a page count).
- Done when: unit tests on the fixture concert match a hand-checked expected list; output is identical when inputs arrive in a different order; every warning type has a test.

**T-208 Folder print list (screen and PDF).** Spec M1 (Derived outputs). Depends on T-207, T-301.

- Build: a screen showing the list by folder and by part, with OneDrive links, and a printable checklist PDF.
- Done when: the PDF text extract matches the golden file, and clicking a part opens its OneDrive link. Then gate G-5.

**T-209 Hiring needs.** Spec M1 (Derived outputs). Depends on T-207.

- Build: a view of chairs with no person assigned, by section, for a chosen concert.
- Done when: emptying two chairs in the fixture concert lists exactly those two.

**T-210 Calendar.** Spec M1 (Editor screens 6). Depends on T-107.

- Build: a month and list calendar of concerts, rehearsals, sectionals and deadlines; add and edit events; an "Add to Outlook" button that downloads an .ics file for one event or a whole concert.
- Done when: the downloaded .ics validates and imports into Outlook with the correct Pacific times (you confirm once), and the calendar reads only the visible month.

**T-211 Safe deletes.** Spec M1 (Data entry rules). Depends on T-206.

- Build: deleting a person, piece or part that any concert uses is blocked with a list of where it is used; such records can be marked inactive instead and drop out of pickers.
- Done when: tests show a used piece cannot be deleted, an unused one can, and an inactive person no longer appears in the seating picker.

**T-212 Home dashboard.** Spec Overview. Depends on T-210, T-208.

- Build: a home screen with the next 14 days of events, open deadlines, the next concert's warnings from T-207, and pinned links (OneDrive Librarian folder, templates). The Librarian URL comes from an admin-editable `settings/pinnedLinks` record (label and https URL, written through `writeWithHistory`, placeholder until set); templates link to the in-app Generators screen (Q-012).
- Done when: Playwright on seeded data shows the expected events and warnings, and the home screen performs at most 8 queries, one bounded read per collection (counted in the test, which asserts exactly 8; see D-014, awaiting owner approval). Admins edit the pinned links on the Admin screen (`settings/pinnedLinks`).

## 8. Phase 3: Document generators

Phase 3 builds the PDF engine and every printable output: stand cards, folder labels, the sign-off sheet, sign-up sheets and recital programs. Exit: T-301 to T-310 done and gates G-6, G-7 and G-8 passed.

**T-301 PDF foundation.** Spec Architecture (Stack), Overview (Constraints). Depends on T-101. Runs after T-207.

- Build: src/pdf helpers on pdf-lib with fontkit: embedded Roboto and Crimson Text, brand colors, page sizes (letter, half-letter, tabloid), text fit-to-width, tables, the supplied logo images, fixed metadata for deterministic output; a golden harness that compares text extracts and a hash of the bytes; a browser download helper.
- Done when: a sample page renders twice to identical bytes; the golden test fails when one word changes; fonts are embedded (checked by parsing the PDF).

**T-302 Stand cards.** Spec M4 (Current template, Approach, Features). Depends on T-301, T-205.

- Build: the tent card layout recreated from `Orchestra_Label.docx`: letter page, 0.5 in margins, two panels with gold rule border, the Plew School of Music image, name about 42 pt, `INSTRUMENT | ROLE` in Roboto Light 20 pt; name shrinks to fit one line; field mapping from chair and status; choice of rehearsal (students only or everyone) and of specific people for reprints.
- Done when: the fixture concert produces one page per player in seating order; the longest fixture name fits on one line; a golden file matches; then gate G-6, and any layout fixes from G-6 are made in this task before it is marked done.

**T-303 Word download for stand cards.** Spec M4 (Approach). Depends on T-302.

- Build: fill the stored `Orchestra_Label.docx` (merge fields Name, Instrument, Role) with docxtemplater for the chosen players and download it; template stored in `templates` and replaceable by an admin upload under 1 MB.
- Done when: the downloaded file opens in Word with every player filled (you confirm once), and a unit test reads the generated XML and finds each name.

**T-304 Folder labels.** Spec M1 (Derived outputs), M4 (Features). Depends on T-301, T-205 and G-7.

- Build: chair labels (Horn 1, Violin I 3) laid out on the Avery sheet from G-7, with a start position so a partly used sheet can be reused.
- Done when: label positions match the G-7 measurements within 0.5 mm in a geometry test, and a test print you make lines up (reported at the gate).

**T-305 Sign-off sheet.** Spec M1 (Derived outputs). Depends on T-301, T-205.

- Build: the end-of-semester parts return sheet: every student in the concert's seating, by section, with signature and date columns.
- Done when: the golden file matches and every student in the fixture appears exactly once.

**T-306 Sign-up sheet builder and PDF.** Spec M2 (Sheet definition, Printable PDF). Depends on T-301, T-104.

- Build: a sheet editor with title, description, location, instructions, slots generated from date, start, end, length and breaks or entered by hand, fields to collect, and capacity; a branded printable PDF with one row per slot.
- Done when: 2:00 to 5:00 PM at 10 minutes with a 3:00 to 3:15 break yields 16 slots (6 before the break, 10 starting at 3:15, none running past 5:00); the PDF golden file matches; sheets save through `writeWithHistory`.

**T-307 Digital sign-up.** Spec M2 (Digital sheet). Depends on T-306.

- Build: publishing a sheet creates a public link that needs no sign-in; a visitor claims an open slot in a Firestore transaction; rules allow a public write only to claim an empty slot on a published, open sheet, only the defined fields, and only with the sheet's passcode if one is set; editors see entries and export CSV or PDF.
- Done when: rules tests show a public user cannot read any other collection, overwrite a taken slot, write after the close date, or add an unknown field; two simultaneous claims of one slot leave exactly one winner.

**T-308 Program spreadsheet template and parser.** Spec M5 (Input spreadsheet). Depends on T-101.

- Build: a downloadable blank template (.xlsx and CSV) with the spec's columns; a parser in src/core that validates rows, groups consecutive rows by performer, nests movements under pieces, and accepts an intermission row.
- Done when: tests cover a valid sheet, a missing required column, a bad composer years value, grouping and an intermission; errors name the row and column.

**T-309 Program PDF.** Spec M5 (Output). Depends on T-308, T-301 and G-8.

- Build: the program layout matched to your G-8 file: title, date, time, venue, pieces with composer and years right-aligned, movements indented, performers below; half-letter booklet imposition or a single page; optional notes, acknowledgments and upcoming events; preview before download; saved programs.
- Done when: the G-8 example data produces a program you approve against the original (reported to you with the PDF), a 12-page booklet imposes in the right page order (tested), and golden files match.

**T-310 Program from a concert.** Spec M5. Depends on T-309, T-204.

- Build: start a program from a Module 1 concert, pre-filled with its pieces in program order, composers and program text, then edit before export.
- Done when: the fixture concert yields a program whose pieces and order match the concert, and edits to the program do not change the concert.

## 9. Phase 4: Orchestra diagram

Phase 4 builds the stage diagram generator, the largest module, on a pure and deterministic layout engine. Exit: T-401 to T-405 done and gates G-9 and G-10 passed.

**T-401 Venue profiles.** Spec M3 (Inputs). Depends on T-204 and G-9.

- Build: a `venues` record with name, stage outline (rectangle or rectangle with a front arc), width and depth in feet, fixed obstacles, risers with size and height, and conductor position; an editor that draws the outline to scale as you type; equipment defaults (chair, stand, chair plus stand, podium, piano, harp, timpani, percussion) with footprints in inches.
- Done when: each G-9 venue is entered and its drawn outline matches your measurements; footprints are editable and saved through `writeWithHistory`.

**T-402 Layout engine.** Spec M3 (Layout engine 1 and 2). Depends on T-401, T-205.

- Build: a pure function in src/core taking section counts from the concert's chairs, the venue and a seating template (American or European), and returning a position and rotation for every chair, stand and instrument. Strings two per stand except basses; sections on concentric arcs around the podium; winds, brass and percussion in rows behind; spacing rules as named constants. Coordinates in integer inches.
- Done when: unit tests show the fixture concert in both templates produces the expected section order; the same input gives identical output; a property test over random counts from 1 to 16 per section never places two footprints overlapping.

**T-403 Fit checks.** Spec M3 (Layout engine 3). Depends on T-402.

- Build: checks for footprints off stage, overlapping footprints, blocked obstacles and crowded spacing, each returning the items involved.
- Done when: one test per check passes, and the largest fixture concert on the smallest G-9 venue reports exactly the items that do not fit.

**T-404 Diagram editor.** Spec M3 (Layout engine 4). Depends on T-403.

- Build: an SVG editor that shows the layout to scale; drag and rotate any item with snapping to 6 in; fit warnings shown live; reset to generated; save the edited layout to `stagePlans`.
- Done when: Playwright drags a stand, reloads and finds it where it was dropped; a dragged item placed off stage shows a warning; reset restores the T-402 output exactly.

**T-405 Diagram PDF.** Spec M3 (PDF output). Depends on T-404, T-301.

- Build: letter or tabloid PDF of the saved layout with scale bar, stage front marked, dimensions, symbol legend, labels by chair or by name, and the crew count table (chairs, stands, stand lights by section).
- Done when: a scale test measures a known distance in the PDF within 1/16 in at print scale; counts match the layout; the golden file matches. Then gate G-10.

## 10. Phase 5: Email reminders and handoff

Phase 5 adds the VPS reminder job, checks the free-tier budget, and hands the app to a shared orchestra account so it outlives your time at TMU. Exit: T-501 to T-505 done and gates G-11, G-12 and G-13 passed.

**T-501 Reminder settings.** Spec Overview (Constraints, helper server); the reminder question in Open questions. Depends on T-210.

- Build: an Admin screen for reminder rules: which event types, how many days ahead (several allowed, such as 7 and 1), and recipients (all editors, admins, or listed emails); a per-event "no reminder" switch; a `reminderLog` collection the app can read. The app works the same with no rules set.
- Done when: rules tests show only admins write reminder rules and nobody but the VPS service account writes `reminderLog`; the settings screen states that reminders run only while the helper server is on.

**T-502 Reminder job.** Spec Overview (Constraints, helper server). Depends on T-501 and G-11.

- Build: vps/reminders, a Node script using firebase-admin and nodemailer: read the rules and events due in the window, build one plain digest email per recipient, send through the orchestra Gmail account, and record each send in `reminderLog` so a rerun never sends twice. Flags `--dry-run` (print instead of send) and `--date` (pretend today is a given date). Secrets only from environment variables.
- Done when: tests against the emulator show the right recipients and events for a fixed date; running twice for one date sends once; a missing secret exits with a clear error and sends nothing; you receive one real test email (reported at the gate).

**T-503 VPS install.** Depends on T-502.

- Build: a systemd service and daily timer (7:00 AM Pacific) or a cron line, an install script, log rotation, and a one-page vps/README.md covering install, logs, updating and removal.
- Done when: the install script runs on a clean Ubuntu LTS host (or container) and the timer is listed; after one scheduled run, its log and `reminderLog` entry exist. Then gate G-12.

**T-504 Free-tier budget check.** Spec Overview (Constraints). Depends on T-503.

- Build: a Playwright script that walks every screen on seeded data with a read counter on the Firestore client, and a table in docs/DECISIONS.md of reads and writes per screen and for a typical concert week.
- Done when: a typical week stays under 10 percent of the Spark daily limits, and no screen opens a listener that survives navigating away.

**T-505 Handoff documentation.** Depends on every other task; runs last.

- Build: docs/HANDOFF.md for future cabinets (adding users, starting a semester, each generator step by step with screenshots), a developer README (setup, emulator, deploy, where each module lives), and an ownership transfer checklist for the Firebase project, GitHub repository and orchestra Gmail.
- Done when: you have reviewed the documents, and a fresh clone followed only by the README reaches a running local app. Then gate G-13.

## 11. Phase reviews and release

After the last task of each phase, a fresh /review-phase session audits the work before the next phase starts. A review never runs in a session that wrote the code under review.

1. Run /review-phase N in a new Claude Code session. It writes docs/REVIEW-N.md and changes no code.
2. You triage each finding: accept it as a new task (use IDs T-N90 and up, with the same Build and Done when format), or record in docs/DECISIONS.md why it is not needed.
3. Run the new tasks through the normal /task loop.
4. Tag the repository phase-N when the review findings are closed.

**Failure protocol.** If a task fails its Done when twice in separate sessions, stop. Write a root-cause note to docs/QUESTIONS.md and split the task into smaller tasks with new IDs; do not loosen the Done when.

**Release checklist for v1**

- [ ] Every task is in docs/PROGRESS.md and every gate G-1 to G-13 has a recorded outcome.
- [ ] `pnpm check` is green on a fresh clone and CI is green on `main`.
- [ ] The license check is clean and docs/DEPENDENCIES.md is complete.
- [ ] The Firebase project is on the Spark plan with no billing account attached.
- [ ] Every question in the spec's Open questions list is answered or recorded in docs/DECISIONS.md.
- [ ] Every generator, run twice on the same data, produces byte-identical PDFs.
- [ ] With the VPS off for a week, every feature except reminders works (G-13).
- [ ] Ownership of the Firebase project, GitHub repository and orchestra Gmail sits with the shared orchestra account, with Dr. Kim as a second owner.
- [ ] Every critical and high finding from the phase reviews is closed.
