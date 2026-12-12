import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';
import { person, validFor } from './records';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  // Each file starts empty, so results do not depend on which file ran first.
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/editor@example.com'), {
      email: 'editor@example.com',
      role: 'editor',
    });
    await setDoc(doc(db, 'users/other@example.com'), {
      email: 'other@example.com',
      role: 'editor',
    });
    await setDoc(doc(db, 'history/old'), { collection: 'people', recordId: 'p0' });
  });
});

afterAll(async () => {
  await env.cleanup();
});

const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;
const EDITOR = 'editor@example.com';

describe('a source-of-truth write without its history entry', () => {
  it('is denied for create, update and delete', async () => {
    const db = as(EDITOR);
    await assertFails(setDoc(doc(db, 'people/direct'), person({ displayName: 'No history' })));
    await assertFails(
      setDoc(doc(db, 'people/direct'), {
        ...person({ displayName: 'No history' }),
        updatedBy: EDITOR,
        updatedAt: serverTimestamp(),
        lastHistoryId: 'missing',
      }),
    );
    await writeWithHistoryTo(db, EDITOR, 'people', 'exists', person({ displayName: 'Real' }));
    await assertFails(updateDoc(doc(db, 'people/exists'), { displayName: 'Sneaky' }));
    await assertFails(deleteDoc(doc(db, 'people/exists')));
  });

  it('is denied when the history entry points at another record', async () => {
    const db = as(EDITOR);
    const batch = writeBatch(db);
    batch.set(doc(db, 'history/h-wrong'), {
      collection: 'people',
      recordId: 'someone-else',
      editorEmail: EDITOR,
      at: serverTimestamp(),
      previous: null,
      next: null,
    });
    batch.set(doc(db, 'people/mismatch'), {
      ...person({ displayName: 'Mismatch' }),
      updatedBy: EDITOR,
      updatedAt: serverTimestamp(),
      lastHistoryId: 'h-wrong',
    });
    await assertFails(batch.commit());
  });

  it('is denied when the logged new version differs from the stored record', async () => {
    const db = as(EDITOR);
    const batch = writeBatch(db);
    batch.set(doc(db, 'history/h-lie'), {
      collection: 'people',
      recordId: 'lie',
      editorEmail: EDITOR,
      at: serverTimestamp(),
      previous: null,
      next: person({ displayName: 'Something else' }),
    });
    batch.set(doc(db, 'people/lie'), {
      ...person({ displayName: 'Actual' }),
      updatedBy: EDITOR,
      updatedAt: serverTimestamp(),
      lastHistoryId: 'h-lie',
    });
    await assertFails(batch.commit());
  });
});

describe('a forged editor field', () => {
  it('on the record is denied', async () => {
    const db = as(EDITOR);
    const batch = writeBatch(db);
    batch.set(doc(db, 'history/h-forge1'), {
      collection: 'people',
      recordId: 'forge1',
      editorEmail: EDITOR,
      at: serverTimestamp(),
      previous: null,
      next: {
        ...person({ displayName: 'F' }),
        updatedBy: 'other@example.com',
        updatedAt: serverTimestamp(),
        lastHistoryId: 'h-forge1',
      },
    });
    batch.set(doc(db, 'people/forge1'), {
      ...person({ displayName: 'F' }),
      updatedBy: 'other@example.com',
      updatedAt: serverTimestamp(),
      lastHistoryId: 'h-forge1',
    });
    await assertFails(batch.commit());
  });

  it('on the history entry is denied', async () => {
    const db = as(EDITOR);
    await assertFails(
      setDoc(doc(db, 'history/h-forge2'), {
        collection: 'people',
        recordId: 'forge2',
        editorEmail: 'other@example.com',
        at: serverTimestamp(),
        previous: null,
        next: null,
      }),
    );
  });

  it('on a client-chosen time is denied', async () => {
    const db = as(EDITOR);
    await assertFails(
      setDoc(doc(db, 'history/h-time'), {
        collection: 'people',
        recordId: 'time',
        editorEmail: EDITOR,
        at: new Date('2001-01-01'),
        previous: null,
        next: null,
      }),
    );
  });
});

describe('history entries', () => {
  it('can be read by an allowlisted user but never updated or deleted', async () => {
    const db = as(EDITOR);
    await assertSucceeds(getDoc(doc(db, 'history/old')));
    await assertFails(updateDoc(doc(db, 'history/old'), { editorEmail: EDITOR }));
    await assertFails(deleteDoc(doc(db, 'history/old')));
    const { historyId } = await writeWithHistoryTo(db, EDITOR, 'people', 'logged', person());
    await assertFails(updateDoc(doc(db, `history/${historyId}`), { editorEmail: EDITOR }));
    await assertFails(deleteDoc(doc(db, `history/${historyId}`)));
  });

  it('cannot be overwritten once created', async () => {
    const db = as(EDITOR);
    const { historyId } = await writeWithHistoryTo(db, EDITOR, 'people', 'overwrite', person());
    await assertFails(
      setDoc(doc(db, `history/${historyId}`), {
        collection: 'people',
        recordId: 'overwrite',
        editorEmail: EDITOR,
        at: serverTimestamp(),
        previous: null,
        next: null,
      }),
    );
  });

  it('are denied to a user who is not on the allowlist', async () => {
    const db = as('stranger@example.com');
    await assertFails(getDoc(doc(db, 'history/old')));
  });
});

describe('writeWithHistory', () => {
  it('stores the record and its history entry, then logs the previous version on update', async () => {
    const db = as(EDITOR);
    const first = await writeWithHistoryTo(
      db,
      EDITOR,
      'people',
      'p1',
      person({ displayName: 'Ann' }),
    );
    const record = (await getDoc(doc(db, 'people/p1'))).data();
    expect(record).toMatchObject({
      ...person({ displayName: 'Ann' }),
      updatedBy: EDITOR,
      lastHistoryId: first.historyId,
    });
    expect(record?.updatedAt).toBeDefined();
    const entry = (await getDoc(doc(db, `history/${first.historyId}`))).data();
    expect(entry).toMatchObject({
      collection: 'people',
      recordId: 'p1',
      editorEmail: EDITOR,
      previous: null,
    });
    expect(entry?.next).toMatchObject({ displayName: 'Ann', updatedBy: EDITOR });

    const second = await writeWithHistoryTo(
      db,
      EDITOR,
      'people',
      'p1',
      person({ displayName: 'Anne' }),
    );
    const entry2 = (await getDoc(doc(db, `history/${second.historyId}`))).data();
    expect(entry2?.previous).toMatchObject({ displayName: 'Ann', lastHistoryId: first.historyId });
    expect(entry2?.next).toMatchObject({ displayName: 'Anne' });
    expect(second.historyId).not.toBe(first.historyId);
  });

  it('works for subcollections and logs a delete', async () => {
    const db = as(EDITOR);
    await writeWithHistoryTo(db, EDITOR, 'pieces/pc1/parts', 'horn2', validFor('pieces/pc1/parts'));
    await writeWithHistoryTo(
      db,
      EDITOR,
      'concerts/c1/chairs',
      'ch1',
      validFor('concerts/c1/chairs'),
    );
    const del = await writeWithHistoryTo(db, EDITOR, 'pieces/pc1/parts', 'horn2', null);
    expect((await getDoc(doc(db, 'pieces/pc1/parts/horn2'))).exists()).toBe(false);
    const entry = (await getDoc(doc(db, `history/${del.historyId}`))).data();
    expect(entry).toMatchObject({
      collection: 'pieces/pc1/parts',
      recordId: 'horn2',
      next: null,
    });
    expect(entry?.previous).toMatchObject({ name: 'Horn 2' });
  });

  it('rejects a collection that is not a source-of-truth collection', async () => {
    const db = as(EDITOR);
    await expect(
      writeWithHistoryTo(db, EDITOR, 'users', 'x@example.com', { n: 1 }),
    ).rejects.toThrow(/source-of-truth/);
  });
});
