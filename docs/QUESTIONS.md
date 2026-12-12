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
