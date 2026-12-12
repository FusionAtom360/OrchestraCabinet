import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { addUserTo, changeRoleTo, listUsersFrom, removeUserFrom } from '../../src/data/users';

let env: RulesTestEnvironment;

const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/kim@example.com'), { email: 'kim@example.com', role: 'admin' });
    await setDoc(doc(db, 'users/lib@example.com'), { email: 'lib@example.com', role: 'admin' });
    await setDoc(doc(db, 'users/ed@example.com'), { email: 'ed@example.com', role: 'editor' });
  });
});

afterAll(async () => {
  await env.cleanup();
});

describe('users rules', () => {
  it('lets an admin add an editor who can then read the allowlisted data', async () => {
    await assertSucceeds(addUserTo(as('kim@example.com'), 'New.Editor@Example.com', 'editor'));
    const db = as('new.editor@example.com');
    await assertSucceeds(getDoc(doc(db, 'people/anything')));
    await assertFails(
      setDoc(doc(db, 'users/x@example.com'), { email: 'x@example.com', role: 'editor' }),
    );
  });

  it('refuses a user document whose id is not lower case', async () => {
    const db = as('kim@example.com');
    await assertFails(
      setDoc(doc(db, 'users/Mixed@example.com'), { email: 'Mixed@example.com', role: 'editor' }),
    );
  });

  it('stops an editor adding, changing or removing users', async () => {
    const db = as('ed@example.com');
    await assertFails(addUserTo(db, 'friend@example.com', 'editor'));
    await assertFails(changeRoleTo(db, 'ed@example.com', 'admin'));
    await assertFails(removeUserFrom(db, 'lib@example.com'));
  });

  it('stops an admin deleting or demoting their own record', async () => {
    const db = as('lib@example.com');
    await assertFails(deleteDoc(doc(db, 'users/lib@example.com')));
    await assertFails(
      setDoc(doc(db, 'users/lib@example.com'), { email: 'lib@example.com', role: 'editor' }),
    );
  });

  it('lets an admin change another user role and remove them', async () => {
    const db = as('kim@example.com');
    await assertSucceeds(changeRoleTo(db, 'ed@example.com', 'admin'));
    await assertSucceeds(changeRoleTo(db, 'ed@example.com', 'editor'));
    await assertSucceeds(removeUserFrom(db, 'new.editor@example.com'));
    expect((await listUsersFrom(db)).map((u) => u.email)).not.toContain('new.editor@example.com');
  });

  it('refuses removing the last admin, by rule and by the data guard', async () => {
    const kim = as('kim@example.com');
    // Two admins: removing the other one is allowed. Then kim is the last admin.
    await assertSucceeds(removeUserFrom(kim, 'lib@example.com'));
    await expect(removeUserFrom(kim, 'kim@example.com')).rejects.toThrow(/last admin/i);
    await expect(changeRoleTo(kim, 'kim@example.com', 'editor')).rejects.toThrow(/last admin/i);
    // Bypassing the data guard, the rules still refuse.
    await assertFails(deleteDoc(doc(kim, 'users/kim@example.com')));
    await assertFails(
      setDoc(doc(kim, 'users/kim@example.com'), { email: 'kim@example.com', role: 'editor' }),
    );
    // No one else can remove them: an editor has no write access.
    await assertFails(deleteDoc(doc(as('ed@example.com'), 'users/kim@example.com')));
    await assertSucceeds(getDoc(doc(kim, 'users/kim@example.com')));
  });
});
