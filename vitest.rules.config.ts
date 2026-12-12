import { defineConfig } from 'vitest/config';

// Rules tests need the Firestore emulator; `pnpm test:rules` starts it.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    fileParallelism: false,
  },
});
