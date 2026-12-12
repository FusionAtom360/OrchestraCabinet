import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';
import { person } from './records';
import { addUserTo, changeRoleTo, removeUserFrom } from '../../src/data/users';

// RULES_FILE lets a scratch copy of the rules be tried; the default is the real rules.
const RULES = process.env.RULES_FILE ?? 'firestore.rules';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync(RULES, 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/admin@example.com'), { email: 'admin@example.com', role: 'admin' });
    await setDoc(doc(db, 'users/editor@example.com'), {
      email: 'editor@example.com',
      role: 'editor',
    });
    await setDoc(doc(db, 'users/admin2@example.com'), {
      email: 'admin2@example.com',
      role: 'admin',
    });
    await setDoc(doc(db, 'users/spare@example.com'), {
      email: 'spare@example.com',
      role: 'editor',
    });
    await setDoc(doc(db, 'people/ctrl-up'), { name: 'Control', lastHistoryId: 'c0' });
    await setDoc(doc(db, 'people/ctrl-del'), { name: 'Control', lastHistoryId: 'd0' });
    await setDoc(doc(db, 'people/existing'), { name: 'Existing', lastHistoryId: 'h0' });
  });
});

afterAll(async () => {
  await env.cleanup();
});

const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;
const signedOut = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

// Each case is a correct logged create, update or delete: the record and its history entry go in
// one batch through writeWithHistoryTo, exactly as an editor's write would.
function attempts(db: Firestore, email: string) {
  return {
    create: () =>
      writeWithHistoryTo(db, email, 'people', 'brand-new', person({ displayName: 'New' })),
    update: () =>
      writeWithHistoryTo(db, email, 'people', 'existing', person({ displayName: 'Changed' })),
    delete: () => writeWithHistoryTo(db, email, 'people', 'existing', null),
  };
}

describe('a signed-in user who is not on the allowlist', () => {
  it.each(['create', 'update', 'delete'] as const)('is denied a logged %s', async (kind) => {
    const email = 'stranger@example.com';
    await assertFails(attempts(as(email), email)[kind]());
  });
});

describe('a signed-out visitor', () => {
  it.each(['create', 'update', 'delete'] as const)('is denied a logged %s', async (kind) => {
    await assertFails(attempts(signedOut(), 'visitor@example.com')[kind]());
  });
});

// writeWithHistoryTo reads first, so a stranger never gets as far as the write rules. These
// batches skip the read and carry a correct record and history entry, so only the rules decide.
// The editor control shows each batch is valid; the same batch from a stranger must be denied.
type Kind = 'create' | 'update' | 'delete';
const SEEDED = {
  create: { id: 'batch-new', previous: null, lastId: null },
  update: { id: 'ctrl-up', previous: { name: 'Control', lastHistoryId: 'c0' }, lastId: 'c0' },
  delete: { id: 'ctrl-del', previous: { name: 'Control', lastHistoryId: 'd0' }, lastId: 'd0' },
} as const;

function handBuiltBatch(db: Firestore, email: string, kind: Kind, id: string) {
  const seeded = SEEDED[kind];
  const batch = writeBatch(db);
  const historyId = kind === 'delete' ? `${seeded.lastId}_del` : `hist-${kind}-${email}`;
  const next =
    kind === 'delete'
      ? null
      : {
          ...person({ displayName: 'Batch' }),
          updatedBy: email,
          updatedAt: serverTimestamp(),
          lastHistoryId: historyId,
        };
  batch.set(doc(db, 'history', historyId), {
    collection: 'people',
    recordId: id,
    editorEmail: email,
    at: serverTimestamp(),
    previous: seeded.previous,
    next,
  });
  if (next === null) batch.delete(doc(db, 'people', id));
  else batch.set(doc(db, 'people', id), next);
  return batch.commit();
}

describe('a correct hand-built logged batch', () => {
  it.each(['create', 'update', 'delete'] as const)(
    'is accepted from an editor and denied to a stranger and a visitor: %s',
    async (kind) => {
      const { id } = SEEDED[kind];
      await assertFails(
        handBuiltBatch(as('stranger@example.com'), 'stranger@example.com', kind, id),
      );
      await assertFails(handBuiltBatch(signedOut(), 'visitor@example.com', kind, id));
      await assertSucceeds(
        handBuiltBatch(as('editor@example.com'), 'editor@example.com', kind, id),
      );
    },
  );
});

describe('an editor using the real user-management functions', () => {
  const db = () => as('editor@example.com');

  it('cannot add a user', async () => {
    await assertFails(addUserTo(db(), 'friend@example.com', 'editor'));
  });

  // The data functions also refuse some of these in the browser; the caller is left out here so
  // the request reaches the rules, as a tampered client's would.
  it('cannot promote themselves', async () => {
    await assertFails(changeRoleTo(db(), 'editor@example.com', 'admin'));
  });

  it('cannot promote someone else', async () => {
    await assertFails(changeRoleTo(db(), 'spare@example.com', 'admin'));
  });

  it('cannot remove another user', async () => {
    await assertFails(removeUserFrom(db(), 'spare@example.com'));
  });

  it('cannot remove an admin', async () => {
    await assertFails(removeUserFrom(db(), 'admin2@example.com'));
  });
});
