# Placeholder data. Delete this directory at go-live.

Everything here is invented so the app has something to show before the orchestra has real lists
(gate G-3 is waived for fixtures only; see D-005 in docs/DECISIONS.md). Names are not real people,
emails use `example.com` or `example.org`, and the concerts are made up.

- 60 people, 4 pieces with parts, 2 concerts with chairs and assignments, 9 events, and the name
  tag template record (read from `docs/Orchestra_Label.docx`, the real template, not placeholder).
- Every record id starts with `dummy-`. `pnpm seed:dummy` (also `pnpm seed`) loads only this set.

## Use

1. `pnpm emulators` in one terminal (Auth and Firestore emulators).
2. `pnpm seed` in another. It refuses to run unless the local emulators answer, and it can only
   reach `127.0.0.1`, never the production project.
3. `$env:VITE_USE_EMULATOR='true'; pnpm dev`, then sign in as `dev-admin@example.com` with the
   password the seed prints.

## Remove at go-live

1. Delete `fixtures/dummy/`, `scripts/seed.ts`, `scripts/seed.run.ts`, `scripts/seed.test.ts`,
   `tests/rules/seed.test.ts`, `vitest.seed.config.ts`, and the `seed*` scripts in package.json.
2. Production was never seeded, so no live data needs deleting. Confirm with a search for ids that
   start with `dummy-`.
3. Real data needs gate G-3 first.
