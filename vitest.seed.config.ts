import { defineConfig } from 'vitest/config';

// `pnpm seed` runs scripts/seed.run.ts against the already-running local emulators.
export default defineConfig({
  test: {
    environment: 'node',
    disableConsoleIntercept: true,
    include: ['scripts/seed.run.ts'],
    testTimeout: 300_000,
  },
});
