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
