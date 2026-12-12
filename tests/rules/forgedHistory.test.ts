import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';
import { person, validFor } from './records';
import { listHistoryFrom, revertEntryAs } from '../../src/data/historyLog';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users/editor@example.com'), {
      email: 'editor@example.com',
      role: 'editor',
    });
  });
});

afterAll(async () => {
  await env.cleanup();
});

const EDITOR = 'editor@example.com';
const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;

// One record path for every source-of-truth collection the rules cover.
const COLLECTIONS: [string, string][] = [
  ['people', 'x'],
  ['pieces', 'x'],
  ['pieces/pc1/parts', 'x'],
  ['concerts', 'x'],
  ['concerts/c1/chairs', 'x'],
  ['concerts/c1/assignments', 'x'],
  ['events', 'x'],
  ['signupSheets', 'x'],
  ['stagePlans', 'x'],
  ['templates', 'x'],
];

function entry(collection: string, recordId: string, extra: Record<string, unknown> = {}) {
  return {
    collection,
    recordId,
    editorEmail: EDITOR,
    at: serverTimestamp(),
    previous: null,
    next: null,
    ...extra,
  };
}

describe.each(COLLECTIONS)('forged history for %s', (collection, recordId) => {
  it('cannot be created as a standalone entry, with any previous or next', async () => {
    const db = as(EDITOR);
    await assertFails(setDoc(doc(db, 'history/forged-null'), entry(collection, recordId)));
    await assertFails(
      setDoc(
        doc(db, 'history/forged-fake'),
        entry(collection, recordId, {
          previous: { displayName: 'Made up' },
          next: { displayName: 'Also made up' },
        }),
      ),
    );
    expect((await getDoc(doc(db, 'history/forged-fake'))).exists()).toBe(false);
  });

  it('cannot pre-create <id>_del to block a delete, and the delete still works', async () => {
    const db = as(EDITOR);
    const written = await writeWithHistoryTo(
      db,
      EDITOR,
      collection,
      recordId,
      validFor(collection),
    );
    const record = (await getDoc(doc(db, collection, recordId))).data();
    await assertFails(
      setDoc(
        doc(db, `history/${written.historyId}_del`),
        entry(collection, recordId, { previous: record }),
      ),
    );
    await assertSucceeds(writeWithHistoryTo(db, EDITOR, collection, recordId, null));
    expect((await getDoc(doc(db, collection, recordId))).exists()).toBe(false);
  });
});

describe('a history entry committed with its record change', () => {
  it('is denied when its next differs from the stored record', async () => {
    const db = as(EDITOR);
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'history/h-differs'),
      entry('people', 'differs', { next: person({ displayName: 'Other' }) }),
    );
    batch.set(doc(db, 'people/differs'), {
      ...person(),
      updatedBy: EDITOR,
      updatedAt: serverTimestamp(),
      lastHistoryId: 'h-differs',
    });
    await assertFails(batch.commit());
  });

  it('is denied when it also adds a second entry for the same record', async () => {
    const db = as(EDITOR);
    const next = {
      ...person(),
      updatedBy: EDITOR,
      updatedAt: serverTimestamp(),
      lastHistoryId: 'h-real',
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'history/h-real'), entry('people', 'padded', { next }));
    batch.set(doc(db, 'history/h-padding'), entry('people', 'padded', { next }));
    batch.set(doc(db, 'people/padded'), next);
    await assertFails(batch.commit());
    expect((await getDoc(doc(db, 'history/h-real'))).exists()).toBe(false);
  });

  it('is denied when it names a collection or record other than the one written', async () => {
    const db = as(EDITOR);
    const next = {
      ...person(),
      updatedBy: EDITOR,
      updatedAt: serverTimestamp(),
      lastHistoryId: 'h-elsewhere',
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'history/h-elsewhere'), entry('events', 'other', { next }));
    batch.set(doc(db, 'people/elsewhere'), next);
    await assertFails(batch.commit());
  });

  it('is denied for a delete with a made-up previous or an extra entry id', async () => {
    const db = as(EDITOR);
    const written = await writeWithHistoryTo(db, EDITOR, 'people', 'gone', person());
    const stored = (await getDoc(doc(db, 'people/gone'))).data();

    const lie = writeBatch(db);
    lie.set(
      doc(db, `history/${written.historyId}_del`),
      entry('people', 'gone', { previous: { n: 99 } }),
    );
    lie.delete(doc(db, 'people/gone'));
    await assertFails(lie.commit());

    const wrongId = writeBatch(db);
    wrongId.set(doc(db, 'history/h-not-del'), entry('people', 'gone', { previous: stored }));
    wrongId.delete(doc(db, 'people/gone'));
    await assertFails(wrongId.commit());

    expect((await getDoc(doc(db, 'people/gone'))).exists()).toBe(true);
    await assertSucceeds(writeWithHistoryTo(db, EDITOR, 'people', 'gone', null));
  });
});

describe('a record without a lastHistoryId', () => {
  it('cannot be written, so none exists outside the seed', async () => {
    const db = as(EDITOR);
    await assertFails(
      setDoc(doc(db, 'people/bare'), {
        ...person(),
        updatedBy: EDITOR,
        updatedAt: serverTimestamp(),
      }),
    );
    expect((await getDoc(doc(db, 'people/bare'))).exists()).toBe(false);
  });
});

describe('reverting a forged entry', () => {
  it('cannot happen because the forged entry cannot exist', async () => {
    const db = as(EDITOR);
    await writeWithHistoryTo(db, EDITOR, 'people', 'victim', person({ displayName: 'Real' }));
    const forged = entry('people', 'victim', {
      previous: { displayName: 'Planted' },
      next: { displayName: 'Real' },
    });
    await assertFails(setDoc(doc(db, 'history/h-planted'), forged));
    const { entries } = await listHistoryFrom(db, { collection: 'people' });
    expect(entries.find((e) => e.id === 'h-planted')).toBeUndefined();
    expect((await getDoc(doc(db, 'history/h-planted'))).exists()).toBe(false);
    // Nothing a revert could be pointed at: the only entries for the record are genuine.
    for (const e of entries.filter((row) => row.recordId === 'victim')) {
      expect(e.previous).toBeNull();
    }
    expect((await getDoc(doc(db, 'people/victim'))).data()?.displayName).toBe('Real');
  });

  it('keeps reverting genuine creates, updates and deletes', async () => {
    const db = as(EDITOR);
    await writeWithHistoryTo(db, EDITOR, 'people', 'rev', person({ displayName: 'A' }));
    await writeWithHistoryTo(db, EDITOR, 'people', 'rev', person({ displayName: 'B' }));
    await writeWithHistoryTo(db, EDITOR, 'people', 'rev', null);
    const rows = (await listHistoryFrom(db, { collection: 'people' })).entries.filter(
      (e) => e.recordId === 'rev',
    );
    expect(rows).toHaveLength(3);
    await assertSucceeds(revertEntryAs(db, EDITOR, rows[0]!)); // undo delete
    expect((await getDoc(doc(db, 'people/rev'))).data()?.displayName).toBe('B');
  });
});
