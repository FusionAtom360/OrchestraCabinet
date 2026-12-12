# Decisions

Spike results and approved deviations from the spec. Claude Code drafts, the owner approves.

## D-001 License list: strict for production, three named exceptions for dev tooling (T-003)

Approved by the owner on 2026-12-11 (answer to Q-001, option 2). Deviates from PLAN section 2.

- Production dependencies must use MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD or OFL-1.1. No exceptions.
- Dev-only dependencies may also use BlueOak-1.0.0 and CC-BY-4.0, and MPL-2.0 for `lightningcss` and its platform packages (`lightningcss-*`) only. A new MPL-2.0 package still fails the check.
- Currently affected, all build-time only: minimatch, lru-cache, @isaacs/nonrecursive-glob-match (BlueOak); caniuse-lite (CC-BY-4.0); lightningcss, lightningcss-win32-x64-msvc (MPL-2.0).
