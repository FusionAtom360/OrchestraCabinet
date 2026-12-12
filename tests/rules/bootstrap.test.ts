import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { writeFirstAdmin } from '../../scripts/bootstrap-admin';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
});
afterAll(async () => {
  await env.cleanup();
});

// "Bearer owner" bypasses the rules in the emulator, as the CLI's owner token does in production.
const options = {
  token: 'owner',
  baseUrl: `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/tmuorchestra/databases/(default)/documents`,
};

describe('bootstrap-admin write', () => {
  it('creates the first admin, who can then sign in and read the allowlist', async () => {
    await writeFirstAdmin('first@example.com', options);
    const db = env
      .authenticatedContext('uid-first', { email: 'first@example.com', email_verified: true })
      .firestore() as unknown as Firestore;
    const snap = await getDoc(doc(db, 'users/first@example.com'));
    expect(snap.data()).toEqual({ email: 'first@example.com', role: 'admin' });
  });

  it('is safe to run twice and promotes an existing editor', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const { setDoc } = await import('firebase/firestore');
      await setDoc(doc(context.firestore(), 'users/ed@example.com'), {
        email: 'ed@example.com',
        role: 'editor',
      });
    });
    await writeFirstAdmin('ed@example.com', options);
    await writeFirstAdmin('ed@example.com', options);
    let data: unknown;
    await env.withSecurityRulesDisabled(async (c) => {
      data = (await getDoc(doc(c.firestore(), 'users/ed@example.com'))).data();
    });
    expect(data).toEqual({ email: 'ed@example.com', role: 'admin' });
  });
});
