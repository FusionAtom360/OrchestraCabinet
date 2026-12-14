# Questions

Blocking ambiguities, each with options and a recommendation. Claude Code writes, the owner answers.

## Q-001 (T-003): Three licenses in the installed tree are outside the permitted list

PLAN section 2 permits only MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD and OFL-1.1, and T-003's license check must enforce that list. `pnpm licenses list` on the current lockfile (T-001) reports 217 packages. 7 of them are outside the list:

| License | Packages | Where they come from | Use |
| --- | --- | --- | --- |
| BlueOak-1.0.0 | `@isaacs/nonrecursive-glob-match`, `lru-cache` (one version), `minimatch` | eslint, vite and other dev tooling | Build and test time only |
| MPL-2.0 | `lightningcss`, `lightningcss-win32-x64-msvc` | vite 8 (CSS handling) | Build time only; the compiled binary is not shipped, but its output is |
| CC-BY-4.0 | `caniuse-lite` | browserslist, pulled in by vite and eslint tooling | Browser-support data, build time only |

Run as written, `pnpm check` would fail on day one with these, and the task's "removing each makes check pass" could not be shown. I did not widen the list myself, and I did not write the check, because the rule is the owner's.

Options:

1. **Add BlueOak-1.0.0 and CC-BY-4.0 to the allowed list, and allow MPL-2.0 for named dev-only packages.** BlueOak is a permissive license in the same family as ISC. CC-BY-4.0 covers data only. MPL-2.0 is file-level copyleft: it only binds changes to lightningcss's own files, which we do not make. Record each in docs/DEPENDENCIES.md and docs/DECISIONS.md.
2. **Check production dependencies strictly against the current list, and check dev dependencies against the list plus the three above.** The shipped bundle (react, react-dom, later firebase, pdf-lib and so on) stays on the strict list. This is the same as option 1 in effect today, but makes the intent explicit and stops a copyleft package from slipping into the shipped app later.
3. **Keep the list as is and replace or pin around the offenders.** Not workable: lightningcss and caniuse-lite come with vite and eslint, and minimatch and lru-cache with half the toolchain.

Recommendation: option 2. Dev-only tooling never ships, so the owner's permissive rule matters for what is in the deployed bundle. Production dependencies are checked against the strict list with no exceptions. Dev dependencies may also use BlueOak-1.0.0, CC-BY-4.0, and MPL-2.0 for `lightningcss` and its platform packages only. Each exception is listed by name in the check, so a new MPL package still fails. This needs your approval as an entry in docs/DECISIONS.md, since it deviates from PLAN section 2.

Once you answer, T-003 can proceed. Nothing for T-003 has been written or committed.

**Answered 2026-12-11:** option 2, recorded as D-001 in docs/DECISIONS.md.

## Q-002 (T-004): firebase-tools brings 17 dev packages outside the license list

T-004 needs the Firestore emulator for `pnpm check`. The emulator ships in `firebase-tools`. I ran `pnpm add -D firebase-tools firebase @firebase/rules-unit-testing` and then `pnpm licenses:check` (D-001 rules). It fails on 17 transitive dev packages:

| License reported | Packages |
| --- | --- |
| Unknown (no license field in package metadata) | abbrev, env-paths, exponential-backoff, install-artifact-from-github, isexe, nan, node-gyp, nopt, proc-log, re2, tar, which, valid-url |
| Python-2.0 | argparse |
| public domain | deep-freeze |
| CC0-1.0 | railroad-diagrams |
| BSD (unspecified variant) | url-template |

Several "Unknown" ones are probably ISC or MIT with missing metadata, but I have not verified each one's license file. I did not know whether `firebase` and `@firebase/rules-unit-testing` are clean on their own, because I installed all three together. I reverted the install; the working tree is clean and nothing for T-004 is written or committed.

Options:

1. **Add firebase-tools as a dev dependency and widen the dev exceptions by name.** Each of the 17 packages is verified by reading its license file and listed as a named exception, as D-001 did for lightningcss. Most faithful to the "everything is checked" rule, but it adds a long exception list and re-triggers on every firebase-tools upgrade.
2. **Do not put firebase-tools in the dependency tree.** `pnpm check` runs the emulator through a pinned `pnpm dlx firebase-tools@15.39.0 emulators:exec ...` (a Firebase CLI 13.0.0 is also installed on this machine, but it is older). It is a build-time tool that never ships. I record it in docs/DEPENDENCIES.md as an external tool with its version, and T-005's CI uses the same command. `firebase` and `@firebase/rules-unit-testing` (Apache-2.0) stay as normal dev dependencies under the existing license check. The cost: the license check does not cover firebase-tools' own tree, and `pnpm check` needs network on first run and a Java runtime (already installed).
3. **Use the globally installed Firebase CLI.** Unpinned and differs per machine; CI would need a global install. Not recommended.

Recommendation: option 2. firebase-tools is never bundled or deployed, so the owner's license rule matters least there, and it avoids a 17-package exception list. This needs your approval in docs/DECISIONS.md because it deviates from the license-check scope in PLAN section 2 and D-001.

T-004 can proceed once you answer.

## Q-003 (T-102): The Firebase web config for `tmuorchestra` is not in the repository

Sign-in needs the web app's `apiKey` and `appId`. They are public by design, but I do not have them and will not invent them. `src/data/firebase.ts` reads them from `VITE_FIREBASE_API_KEY` and `VITE_FIREBASE_APP_ID`; `projectId` and `authDomain` are fixed. Without them the deployed sign-in screen says sign-in is not set up. Emulator runs (tests, e2e) work without them.

Options:

1. **Commit the two values in `src/data/firebase.ts`.** Simplest, nothing to configure in CI, and allowed by CLAUDE.md. Recommended.
2. **Store them as GitHub Actions variables and pass them to `pnpm build` in the deploy job.** Keeps them out of git, but a fresh clone cannot build a working app, which hurts handoff.

Needed from you: Firebase console, Project settings, Your apps, then register a Web app if none exists, and send me the config snippet (`apiKey` and `appId` only). Also confirm Google and Email/Password are enabled under Authentication, and that `tmuorchestra.web.app` is in the authorized domains.

Related note: the spec's Core records table lists `users.role` as admin, editor or viewer, but the Overview roles table and PLAN T-102 say admin or editor only. I followed the plan (and T-101's schema). Tell me if a viewer role is wanted.

**Answered 2026-12-11:** option 1. The owner supplied the web config; `apiKey` and `appId` are committed in `src/data/firebase.ts`. The viewer-role note stays open.

## Q-004 (T-104): The supplied logos and font files are not in src/assets

T-104 says to build the header with "supplied logos from src/assets" and to use Roboto for UI and Crimson Text for headings. `src/assets` holds only `.gitkeep` (no commit has ever added anything else), and `docs/` has no standalone logo file: only the brand manual PDF and a mockup that cannot render without its canvas runtime. CLAUDE.md and BRAND.md forbid redrawing, recoloring or recreating a logo, so I cannot stand in a drawn or typeset mark for the real one. No Roboto or Crimson Text files are in the repo either.

Everything else in T-104 (layout, navigation, user menu, tokens, responsive layout, axe test, contrast test, screenshots) is unaffected, but the header and sign-in screens would ship without the brand mark.

Options:

1. **You supply the logo files; fonts come from npm.** Add the approved variants (at least the full-color or navy logotype and the brandmark, as SVG or PNG) to `src/assets`. For fonts, add `@fontsource/roboto` and `@fontsource/crimson-text` (both OFL-1.1, on the permitted list; self-hosted, so no Google Fonts request and it works offline). Record both in docs/DEPENDENCIES.md. Recommended.
2. **You supply the logos and the font files.** Same as option 1, but the font files go in `src/assets` as PLAN section 2 describes, with no new dependencies. T-301 can reuse the same files for PDFs, which needs the raw TTFs anyway.
3. **Build T-104 now with a plain text app name and a clearly marked empty logo slot** (an `<img>` that is added later), and finish the logo in a follow-up. The header would not meet the "supplied logos" line of Build, so T-104 would not be fully done.

Recommendation: option 2 if you can send the TTFs (T-301 needs them anyway, so they are supplied once), otherwise option 1. Either way I need the logo files.

Needed from you: the logo files (say which variants), and which font option you want. Nothing for T-104 has been written or committed.

**Answered 2026-12-11 (logos):** the owner said the logos are in the brand manual. They are: page 3 holds the full-color logotype as vector artwork. I copied its paths unchanged (no redrawing, recoloring or scaling of parts) into `src/assets/tmu-logo-full-color.svg` (navy shield and wordmark, for white backgrounds) and `src/assets/tmu-logo-on-navy.svg` (the approved full-color variant for navy backgrounds). Both were rendered and checked by eye against the manual. They are extracted from the PDF, not the TMU master files, so replace them if you have the originals. Fonts: not answered, so I am taking the fallback in my recommendation, option 1 (`@fontsource/roboto` and `@fontsource/crimson-text`, OFL-1.1). T-301 can add raw TTFs later if it needs them.

## Q-005 (T-104): The axe accessibility test needs axe-core, which is MPL-2.0

T-104's Done when requires "an axe accessibility test [that] reports no serious violations on every placeholder screen". Every axe package (`axe-core`, `@axe-core/playwright`, and the wrappers `jest-axe` and `vitest-axe`) depends on `axe-core`, which is licensed MPL-2.0 (verified with `npm view`). D-001 allows MPL-2.0 for `lightningcss` and its platform packages only, so the license check would fail, and PLAN section 2 says to stop when a dependency falls outside the list. I have not added anything.

Options:

1. **Add `axe-core` (MPL-2.0) as a named dev-only exception, used through `vitest-axe` or directly.** MPL-2.0 is file-level copyleft: it binds only changes to axe-core's own files, which we do not make. It is a test-time tool and never enters the shipped bundle, the same reasoning as lightningcss. Production stays strict. Record it in D-001 (or a new D-004) and in docs/DEPENDENCIES.md, and name only `axe-core` and the one wrapper in the check, so another MPL package still fails.
2. **Skip axe and write the checks by hand** (labels on every input, one h1, landmarks, names on buttons and links, focus styles, contrast math). Needs no new license, but it is not an axe test, so T-104's Done when would not be met as written, and it would miss many real violations.
3. **Run axe from outside the dependency tree** with a pinned `pnpm dlx`, as D-002 does for firebase-tools. The tooling stays out of package.json and the check, but the test needs network on first run and the license check no longer covers it.

Recommendation: option 1. It is the smallest exception, it is build-time only, and it is the only way to meet the Done when as written. This needs your approval as an entry in docs/DECISIONS.md, since it deviates from D-001 and PLAN section 2.

Needed from you: which option. Once answered I will build the rest of T-104 (layout, navigation, user menu, theme tokens, fonts, logos, 375 px layout, contrast test, screenshots). Nothing for T-104 has been committed; the two logo files are in `src/assets`, uncommitted.

**Answered 2026-12-11:** option 1, recorded as D-004 in docs/DECISIONS.md. `axe-core` is allowed for dev only, used directly with no wrapper.

## Q-006 (T-106): `pnpm bootstrap-admin` cannot write to Firestore through the Firebase CLI alone

T-106 asks for a script that "uses the Firebase CLI login to create the first admin". Rules deny every write to `users/{email}` unless the caller is already an admin, so the first admin must be written with owner credentials, not through the client SDK. `firebase-tools` 15.39.0 (pinned per D-002) has no command that writes a Firestore document: `firestore` offers only delete, bulkdelete, indexes, locations, operations, databases and backups. So the script cannot just shell out to the CLI.

The only route that uses "the CLI login" is to read the refresh token the CLI stores on this machine (`~/.config/configstore/firebase-tools.json`), exchange it for an access token at Google's OAuth endpoint, and call the Firestore REST API. That exchange needs the CLI's own OAuth client id and secret. They are public in the open-source CLI, but they are secret-shaped strings, and CLAUDE.md says never to write secrets to files. I have not written the script and have not read the token file.

Options:

1. **Read the CLI's stored login and pull the client id and secret from the pinned CLI at run time** (from the `pnpm dlx` install of firebase-tools 15.39.0, not copied into the repository). Nothing secret-shaped is committed, and the script does what T-106 says. It depends on firebase-tools internals, so raising the pin means re-checking the script.
2. **Use Application Default Credentials** (`gcloud auth application-default login`, then the script calls the REST API with that token). No client secret handling at all, and a standard supported route. It needs the Google Cloud CLI installed and a second login, so it is not "the Firebase CLI login" as PLAN says.
3. **Use a one-time Firestore rules switch.** `pnpm bootstrap-admin` deploys temporary rules that allow creating the first admin when `users` is empty, and the script restores the real rules. It uses the CLI login only, but the project is briefly open to any signed-in user and the real rules must be restored, so it conflicts with "deny by default".

Recommendation: option 1, unless you would rather install gcloud, in which case option 2 is cleaner.

Also decided without needing your input, for your information: the last-admin guard will be a rule that nobody can delete or demote their own `users` record, plus an Admin screen check. Firestore rules cannot count documents, so this is the only form of the guard that rules can enforce. It means an admin cannot remove themselves; another admin must.

Needed from you: which option (and the guard approach, if you object). Nothing for T-106 has been written or committed.

**Answered 2026-12-11:** option 1. `pnpm bootstrap-admin` runs under the pinned firebase-tools and uses its own login code, so no OAuth client value is stored in the repository. The last-admin guard is as proposed.

## Q-007 (T-150): How does an Email/Password cabinet member get a verified account?

T-150 makes the rules require `email_verified == true`. Google sign-in always returns a verified email, so Google users are unaffected. An Email/Password account is verified only after the person proves they own the address. The UI has no sign-up form (T-102), so today there is no way to create such an account from the app, and no way to verify one. Without an answer, any cabinet member who is meant to use a password would be locked out after T-150. I have changed no code.

Options:

1. **Google sign-in only.** Remove the email and password form from the sign-in screen. Every cabinet member uses a Google account (any address works, including non-Gmail addresses linked to Google). Nothing to verify, no password to lose, and the open Email/Password sign-up hole closes completely if you also disable the provider in the console. Smallest change. Cost: a member with no Google account for their address cannot sign in.
2. **Keep the password form and add a "Send me a verification link" step on the sign-in screen.** A person enters their allowlisted address and a new password, the app creates the account and sends Firebase's verification email, and the screen says "Check your email, then sign in again". Works without Google. Cost: it re-opens public account creation in the UI. The rules still stop anyone who cannot verify the address, but the sign-up endpoint stays open and the screen needs more states and tests.
3. **Admin-created accounts with a password-reset email.** The Admin screen's "add user" step (or `bootstrap-admin`) also asks Firebase to send the new member a password-reset email. Setting a password through that link verifies the address. Nobody can self-register. Cost: the client SDK cannot create another user's account without signing in as them, so this needs the Admin SDK or REST calls with owner credentials, which is not available to a browser app on Spark with no Cloud Functions. Not workable without a server, so I do not recommend it.

Recommendation: option 1. It is the only option that needs no server, keeps the sign-in screen simple for non-technical members, and lets you switch off Email/Password sign-up in the console. Under option 1, T-150 would also remove the password form and its e2e coverage, which the existing sign-in Playwright tests use; I would move those tests to the Auth emulator's Google flow or keep the form behind a test-only path, and say which before writing code. If some members truly have no Google account, choose option 2.

Whatever you choose, T-150 still adds the rule, the rules tests, and the "your email is not verified" message in the existing denied style.

Needed from you: which option, and, as T-150's owner step, whether the Firebase console let you turn off open Email/Password sign-up. Record your answer in docs/DECISIONS.md. Nothing for T-150 has been written or committed.

**Answered 2026-12-11:** option 1 (Google sign-in only), recorded as D-007 in docs/DECISIONS.md.

## Q-008 (T-152): How do template files up to 1 MB fit inside history entries?

The spec stores template files under 1 MB in Firestore. Today the file sits in the template record as `fileBase64` (`src/core/schemas.ts:119`), and `writeWithHistory` copies the whole record into the history entry as both `previous` and `next` (`src/data/history.ts:60-70`). Base64 adds a third, so a 500 KB .docx is about 667 KB in the record and about 1.33 MB in the history entry, over Firestore's 1 MiB document limit. Any file above roughly 370 KB cannot be saved or updated. Each edit also stores two extra copies against the 1 GiB Spark cap. The seeded 267 KB label fits only because it is small. I have changed no code.

Options:

1. **History omits the file; a new `version` is a new record.** The history entry keeps a content hash and size in place of `fileBase64`. A template file is never edited in place, so replacing the file creates a new record, and "revert" means "use the earlier version". Cost: the History screen's Revert cannot restore file bytes from history, so reverting a file change works differently from every other collection. The 1 MB limit still applies to the record, which stays under 1 MiB.
2. **Store each file in its own document, `templates/{id}/files/{version}`.** The template record keeps the name, version, size and hash; the file document holds the base64. The file document is written through `writeWithHistory` too, but its history entry would still hold the file twice, so history for file documents must store hash and size only (the file document is immutable once written, so nothing is lost, and revert re-points the template record at the earlier file version). Record and history entries stay small, revert is exact (an earlier version's bytes are still there), and the 1 MB limit holds. Cost: more moving parts (a subcollection, rules and schema for it, a two-document read to load a template) and old file versions accumulate unless an admin deletes them.
3. **Cap template files at about 300 KB and record a deviation from the spec.** Smallest change: a size check before any write with a plain message. Cost: a deviation from the spec (needs a DECISIONS entry), and a name tag or program .docx with images may exceed 300 KB.

Recommendation: option 2, because it keeps revert exact and keeps the spec's 1 MB limit. Under option 2 the limit I would enforce is 700 KB of file bytes (about 933 KB of base64, under the 1 MiB document limit with room for fields), refused with a plain message such as "This file is too large. Template files must be under 700 KB." before any write. Say if you want a different limit, since the spec says "under 1 MB" and base64 of 1 MB would not fit one document.

Needed from you: which option, and the file size limit if not 700 KB. Nothing for T-152 has been written or committed.

**Answered 2026-12-12:** option 2 (a file document per version), limit 700 KB of file bytes, recorded as D-008 in docs/DECISIONS.md.

## Q-009 (T-153): The "tests bite" check cannot pass as written, because `isAllowed()` in `loggedWrite` and `loggedDelete` is redundant

The task asks for rules tests, built with `writeWithHistoryTo`, that fail once `isAllowed()` is removed from `loggedWrite` and `loggedDelete` in a scratch copy of the rules. I wrote them (`tests/rules/strangers.test.ts`, run against any rules file with `RULES_FILE`). They pass on the real rules. They also pass, 11 of 11, on a scratch copy without `isAllowed()` in `loggedWrite` and on one without it in `loggedDelete`. A stranger's or signed-out visitor's logged write is stopped by two other checks that the scratch copies leave in place:

1. `writeWithHistoryTo` reads the record inside a transaction, and `read` requires `isAllowed()`, so the call fails before any write is sent.
2. Even a hand-built batch carries a history entry, and `history` `create` requires `isAllowed()`. `loggedWrite` and `loggedDelete` need that entry to exist after the commit and to carry `at == request.time`, so a stranger cannot supply it any other way.

So the `isAllowed()` in `loggedWrite` and `loggedDelete` is defense in depth. No test through `writeWithHistoryTo` can fail without it. Nothing is wrong in the rules today; the done-when line is what cannot be met.

Options:

1. **Accept the tests as the proof and drop the scratch check.** Cost: the tests prove strangers are denied a logged create, update and delete, but not which of the three checks held. Nothing is wrong in the rules.
2. **Prove the bite on the history rule too.** In the scratch copy, remove `isAllowed()` from `loggedWrite`, `loggedDelete` and the `history` create rule together, and add a second stranger test that sends a hand-built `writeBatch` (record plus entry, no read), which then must fail only with all three checks present. Cost: the stranger test no longer uses `writeWithHistoryTo` for that case, and the proof shows the three checks together, not each alone.
3. **Remove the redundant `isAllowed()` calls from the rules.** Cost: loses defense in depth, and the task says to change no product code.

Recommendation: option 2, because it keeps the redundancy and still shows the tests catch a regression in the layered check. Option 1 is acceptable if you would rather not add the batch test.

Needed from you: which option. Nothing for T-153 has been committed; the new tests are in the working tree (`tests/rules/strangers.test.ts`, `src/data/history.test.ts`).

**Answered 2026-12-12:** option 2 (prove the bite with a hand-built batch and all three `isAllowed()` checks removed together).

## Q-010 (T-202): The obvious .xlsx parser fails the license check, and the G-3 file does not exist

**Parser.** T-202 must read .xlsx in the browser. I tried `read-excel-file` 9.3.26 (MIT). It pulls in `unzipper-esm`, which pulls in `graceful-fs` 4.2.12 (BlueOak-1.0.0). `pnpm licenses:check` then fails: "graceful-fs: BlueOak-1.0.0 is not allowed for production dependencies" (D-001 allows BlueOak for dev tooling only). I reverted the install; nothing is committed. Other well-known parsers are worse: SheetJS `xlsx` on npm is stale and has known vulnerabilities, and `exceljs` is large.

**Fixture.** The Done-when says "importing the G-3 `Orchestra_List.xlsx` fixture". D-005 says no G-3 file exists yet and T-202's check needs the real file. Until then I can only test with an .xlsx built from `fixtures/dummy` people.

Options:

1. **`fflate` (MIT, no dependencies) plus a small hand-written .xlsx reader.** An .xlsx is a zip of XML. `fflate` unzips it and about 80 lines in src/core read `sharedStrings.xml` and the first sheet's cells. CSV uses the same row model. No licence exception. Cost: I own the reader; it handles plain tables (strings, numbers, shared strings), not formulas, dates stored as numbers beyond a basic conversion, or merged cells. That fits a roster list.
2. **Keep `read-excel-file` and add a D-xxx exception for `graceful-fs` (BlueOak-1.0.0, a permissive license) in the license check.** Least code. Cost: needs your approval and a change to scripts/license-check.ts, and the dependency tree is larger.
3. **CSV only for now.** Cost: deviates from the task ("upload .xlsx or .csv") and the spec ("Excel import").

For the fixture, I would test with a generated .xlsx from the dummy people (and a CSV), and leave the real `Orchestra_List.xlsx` check as an owner step once G-3 is provided.

Recommendation: option 1 with the generated fixture; it needs no exception and keeps the tree small. Option 2 if you prefer a maintained parser and approve BlueOak for this one package.

Needed from you: which parser option, and whether a generated fixture is acceptable for T-202's Done-when until the real file arrives. Nothing for T-202 has been written or committed beyond this note.

**Answered 2026-12-13:** option 1 (`fflate` plus a small hand-written .xlsx reader, no license exception), tested with a generated .xlsx and CSV. The check against the real G-3 `Orchestra_List.xlsx` stays an owner step (see PROGRESS, T-202).

## Q-011 (T-301): pdf-lib pulls in `pako`, whose license `(MIT AND Zlib)` fails the license check

I added `pdf-lib` 1.17.1, `@pdf-lib/fontkit` 1.1.1 (both MIT) and, dev only, `pdfjs-dist` 6.5 (Apache-2.0, for the text extract in the golden harness). `pnpm licenses:check` then fails: "pako: (MIT AND Zlib) is not allowed for production dependencies". `pako` 1.0.11 is a dependency of pdf-lib, `@pdf-lib/standard-fonts` and `@pdf-lib/fontkit`, so any pdf-lib route needs it. The Zlib license is a short permissive license (the same terms as the zlib library). Nothing else failed. I reverted the installs; nothing for T-301 is written or committed.

Options:

1. **Allow `Zlib` in `PROD_LICENSES` in scripts/license-check.ts, recorded as a new decision (D-013).** `(MIT AND Zlib)` needs both ids allowed, and Zlib is permissive with no copyleft or notice-in-UI requirement. Cost: one owner-approved change to the license rules.
2. **Allow `pako` by name only (like the lightningcss and axe-core exceptions).** Narrower than option 1 but the same practical effect. Cost: a per-package exception to maintain.
3. **A different PDF library.** The spec names pdf-lib; alternatives (jsPDF, pdfkit) bring their own dependency trees and I have not checked their licenses. Cost: deviates from the spec's stack and the Done-when's "parsing the PDF" tests, probably more work and more risk.

Recommendation: option 2 (allow `pako` by name with a D-013 entry), since it keeps the rule strict for everything else. Option 1 is equally safe if you would rather approve the license.

Needed from you: which option. When answered I will continue T-301 with pdf-lib, fontkit and pdfjs-dist (dev) and add them to docs/DEPENDENCIES.md.

**Answered 2026-12-13:** option 2 (allow `pako` by name, D-013).

## Q-012 (T-212): Where do the home screen's pinned link URLs come from?

T-212 asks for "pinned links (OneDrive Librarian folder, templates)". The spec names no collection or setting that holds a folder URL, and its open question (Access and ownership, last item) says it is not yet confirmed that the OneDrive library is a shared drive or what share links are allowed. Nothing in the repo contains the Librarian folder's URL. Rules allow writes only to the listed collections, so a new place for the URL needs a schema and rules change.

Options:

1. **A `settings` collection with one `pinnedLinks` record (label and https URL per link), editable by admins on the Admin screen, written through `writeWithHistory`.** Home reads it with one bounded `get`. The URL stays out of the code and a change is logged and revertible. Cost: a new collection (schema, rules, rules test, small Admin form) beyond T-212's "Build" list.
2. **Constants in `src/core` (a `PINNED_LINKS` array).** Smallest change, no rules work. Cost: the owner must send the real URL now, and changing it needs a code change and a deploy, which non-technical cabinet members cannot do.
3. **Pinned links hold only in-app links (Library, Generators/templates) plus a Librarian-folder link taken from a field on the user's own browser.** Not recommended: each person would have to paste it separately.

For "templates" under any option, I would link to the in-app Generators screen, since templates live in Firestore, not OneDrive.

Recommendation: option 1, because the URL is unknown today and must be changeable without a deploy. The query budget still holds: events in the next 14 days (1), the next concert (2), its chairs (3), assignments (4), people (5), plus parts per program piece and the pinned-link read would exceed 5 unless the warning inputs are cut down, so I would also need your OK to cache the pinned links in the first query batch or to count the warning inputs as one bounded query each. Please confirm option and, for option 2, send the URL.

Needed from you: which option, and the OneDrive Librarian folder URL (or "placeholder for now"). Nothing for T-212 has been written. No code changed.

**Answered 2026-12-13:** (1) option 1: an admin-editable `settings` collection with one `pinnedLinks` record (label and https URL), edited on the Admin screen and written through `writeWithHistory`; the Librarian URL starts as a placeholder; templates link to the in-app Generators screen. (2) The query cap counts one bounded query per collection; the cap in PLAN.md is amended to 8 (events, concerts, settings, chairs, assignments, people, pieces, parts) with D-014, awaiting owner approval; the Playwright test asserts exactly 8.
