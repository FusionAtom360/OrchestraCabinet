import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { writeWithHistoryTo } from '../../src/data/history';
import { person, validFor } from './records';
import type { Firestore } from 'firebase/firestore';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

const COLLECTIONS = [
  'people',
  'pieces',
  'concerts',
  'events',
  'signupSheets',
  'stagePlans',
  'templates',
  'history',
];

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  // Each file starts empty, so results do not depend on which file ran first.
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/admin@example.com'), { email: 'admin@example.com', role: 'admin' });
    await setDoc(doc(db, 'users/editor@example.com'), {
      email: 'editor@example.com',
      role: 'editor',
    });
    for (const name of COLLECTIONS) {
      await setDoc(doc(db, `${name}/seed`), { name: 'Seeded' });
    }
    await setDoc(doc(db, 'pieces/seed/parts/p1'), { name: 'Horn 1' });
    await setDoc(doc(db, 'concerts/seed/chairs/c1'), { label: 'Horn 1' });
  });
});

afterAll(async () => {
  await env.cleanup();
});

const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;

describe('a signed-in user who is not on the allowlist', () => {
  it('is denied every read and write', async () => {
    const db = as('stranger@example.com');
    for (const name of [...COLLECTIONS, 'users']) {
      await assertFails(getDoc(doc(db, `${name}/seed`)));
      await assertFails(setDoc(doc(db, `${name}/new`), { name: 'Nope' }));
      await assertFails(deleteDoc(doc(db, `${name}/seed`)));
    }
    await assertFails(getDoc(doc(db, 'pieces/seed/parts/p1')));
    await assertFails(setDoc(doc(db, 'concerts/seed/chairs/c2'), { label: 'x' }));
  });

  it('cannot read or create their own users document', async () => {
    const db = as('stranger@example.com');
    await assertFails(getDoc(doc(db, 'users/stranger@example.com')));
    await assertFails(
      setDoc(doc(db, 'users/stranger@example.com'), {
        email: 'stranger@example.com',
        role: 'admin',
      }),
    );
  });

  it('is denied when the token has no email', async () => {
    const db = env.authenticatedContext('anonymous-uid').firestore();
    await assertFails(getDoc(doc(db, 'people/seed')));
  });
});

describe('an allowlisted editor', () => {
  it('can read and write source-of-truth collections and subcollections', async () => {
    const db = as('editor@example.com');
    for (const name of COLLECTIONS) {
      await assertSucceeds(getDoc(doc(db, `${name}/seed`)));
      // Writes must carry their history entry; tests/rules/history.test.ts covers that path.
      if (name !== 'history') {
        await assertSucceeds(
          writeWithHistoryTo(db, 'editor@example.com', name, 'by-editor', validFor(name)),
        );
      }
    }
    await assertSucceeds(getDoc(doc(db, 'pieces/seed/parts/p1')));
    await assertSucceeds(
      writeWithHistoryTo(
        db,
        'editor@example.com',
        'concerts/seed/chairs',
        'c2',
        validFor('concerts/seed/chairs'),
      ),
    );
  });

  it('matches the allowlist case-insensitively on the token email', async () => {
    const db = as('Editor@Example.com');
    await assertSucceeds(getDoc(doc(db, 'people/seed')));
  });

  it('can read the users collection but not write it', async () => {
    const db = as('editor@example.com');
    await assertSucceeds(getDoc(doc(db, 'users/editor@example.com')));
    await assertSucceeds(getDoc(doc(db, 'users/admin@example.com')));
    await assertFails(
      setDoc(doc(db, 'users/friend@example.com'), { email: 'friend@example.com', role: 'editor' }),
    );
    await assertFails(
      setDoc(doc(db, 'users/editor@example.com'), { email: 'editor@example.com', role: 'admin' }),
    );
    await assertFails(deleteDoc(doc(db, 'users/admin@example.com')));
  });
});

describe('an allowlisted admin', () => {
  it('can add, change and remove users', async () => {
    const db = as('admin@example.com');
    await assertSucceeds(
      setDoc(doc(db, 'users/new@example.com'), { email: 'new@example.com', role: 'editor' }),
    );
    await assertSucceeds(
      setDoc(doc(db, 'users/new@example.com'), { email: 'new@example.com', role: 'admin' }),
    );
    await assertSucceeds(deleteDoc(doc(db, 'users/new@example.com')));
  });

  it('cannot write a malformed user document', async () => {
    const db = as('admin@example.com');
    await assertFails(
      setDoc(doc(db, 'users/bad@example.com'), { email: 'bad@example.com', role: 'viewer' }),
    );
    await assertFails(
      setDoc(doc(db, 'users/mismatch@example.com'), { email: 'other@example.com', role: 'editor' }),
    );
    await assertFails(
      setDoc(doc(db, 'users/extra@example.com'), {
        email: 'extra@example.com',
        role: 'editor',
        note: 'x',
      }),
    );
  });
});

describe('a signed-out visitor', () => {
  it('is denied everything', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'people/seed')));
    await assertFails(getDoc(doc(db, 'users/admin@example.com')));
    await assertFails(setDoc(doc(db, 'people/x'), { name: 'x' }));
  });
});

const unverified = (email: string) =>
  env
    .authenticatedContext(`uid-unv-${email}`, { email, email_verified: false })
    .firestore() as unknown as Firestore;

describe('an allowlisted address whose email is not verified', () => {
  it.each(['editor@example.com', 'admin@example.com'])(
    'is denied every read and write as %s',
    async (email) => {
      const db = unverified(email);
      for (const name of COLLECTIONS) {
        await assertFails(getDoc(doc(db, `${name}/seed`)));
        await assertFails(setDoc(doc(db, `${name}/new`), { name: 'Nope' }));
        await assertFails(deleteDoc(doc(db, `${name}/seed`)));
      }
      await assertFails(getDoc(doc(db, 'pieces/seed/parts/p1')));
      await assertFails(getDoc(doc(db, `users/${email}`)));
    },
  );

  it('cannot write the users collection even as an admin', async () => {
    const db = unverified('admin@example.com');
    await assertFails(
      setDoc(doc(db, 'users/new@example.com'), { email: 'new@example.com', role: 'editor' }),
    );
    await assertFails(deleteDoc(doc(db, 'users/editor@example.com')));
  });

  it('cannot write through the history path either', async () => {
    const db = unverified('editor@example.com');
    await assertFails(writeWithHistoryTo(db, 'editor@example.com', 'people', 'unv', person()));
  });

  it('is admitted once the same address is verified', async () => {
    await assertSucceeds(getDoc(doc(as('editor@example.com'), 'people/seed')));
    await assertSucceeds(getDoc(doc(as('admin@example.com'), 'users/editor@example.com')));
  });

  it('is denied when the token has no email_verified claim', async () => {
    const db = env
      .authenticatedContext('uid-noclaim', { email: 'editor@example.com' })
      .firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(db, 'people/seed')));
  });
});
