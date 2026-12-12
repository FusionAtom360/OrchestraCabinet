// Entry for `pnpm seed`. Runs under vitest, like the rules tests, so that src/data loads the
// same way it does in the app. It is a loader, not a test of behaviour (that is seed.test.ts).
import { it } from 'vitest';
import type { Firestore } from 'firebase/firestore';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  assertEmulatorsUp,
  createDevAdminAccount,
  firestoreEmulator,
  PROJECT,
  seedDummy,
} from './seed';
import { DEV_ADMIN } from '../fixtures/dummy';

it('loads the placeholder fixtures into the local emulators', { timeout: 300_000 }, async () => {
  await assertEmulatorsUp();
  const env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: firestoreEmulator,
  });
  try {
    let result = { written: 0, skipped: 0 };
    await env.withSecurityRulesDisabled(async (c) => {
      result = await seedDummy(c.firestore() as unknown as Firestore);
    });
    const { written, skipped } = result;
    await createDevAdminAccount();
    console.log(
      `\nSeeded placeholder data into the LOCAL emulator: ${written} records written, ${skipped} already there.\n` +
        `At the dev site choose Sign in with Google, then Add new account, and enter ${DEV_ADMIN.email}.\n`,
    );
  } finally {
    await env.cleanup();
  }
});
