import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  // Each file starts empty, so results do not depend on which file ran first.
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'people/p1'), { displayName: 'Seeded' });
  });
});

afterAll(async () => {
  await env.cleanup();
});

describe('deny-all rules', () => {
  it('denies an unauthenticated read of an existing document', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'people/p1')));
  });

  it('denies an unauthenticated write', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, 'people/p2'), { displayName: 'Intruder' }));
  });

  it('denies a signed-in user who is not on any allowlist yet', async () => {
    const db = env.authenticatedContext('anyone', { email: 'a@example.com' }).firestore();
    await assertFails(getDoc(doc(db, 'people/p1')));
    await assertFails(setDoc(doc(db, 'people/p3'), { displayName: 'Nope' }));
  });
});
