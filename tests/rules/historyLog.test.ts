import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';
import { person as validPerson, validFor } from './records';
import { HISTORY_PAGE_SIZE, listHistoryFrom, revertEntryAs } from '../../src/data/historyLog';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const email of ['editor@example.com', 'other@example.com']) {
      await setDoc(doc(db, `users/${email}`), { email, role: 'editor' });
    }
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
const OTHER = 'other@example.com';

async function person(db: Firestore, id: string) {
  const data = (await getDoc(doc(db, 'people', id))).data();
  if (!data) return undefined;
  const { updatedBy, updatedAt, lastHistoryId, ...fields } = data;
  void updatedBy;
  void updatedAt;
  void lastHistoryId;
  return fields;
}

// Newest first, for one record: the people list is far smaller than a page in these tests.
async function forRecord(db: Firestore, recordId: string) {
  const { entries } = await listHistoryFrom(db, { collection: 'people' });
  return entries.filter((e) => e.recordId === recordId);
}

describe('reverting an edit', () => {
  it('edits a person twice, reverts the second edit and gets the first version back', async () => {
    const db = as(EDITOR);
    const first = validPerson({ displayName: 'Ann Lee', primaryInstrument: 'Violin' });
    const second = validPerson({ displayName: 'Anna Lee', primaryInstrument: 'Viola' });
    await writeWithHistoryTo(db, EDITOR, 'people', 'ann', first);
    await writeWithHistoryTo(db, EDITOR, 'people', 'ann', second);
    expect(await person(db, 'ann')).toEqual(second);

    const entries = await forRecord(db, 'ann');
    expect(entries).toHaveLength(2);
    expect(entries[0]?.next?.displayName).toBe('Anna Lee');

    await revertEntryAs(db, EDITOR, entries[0]!);
    expect(await person(db, 'ann')).toEqual(first);
  });

  it('records the revert itself as a history entry that names the reverter', async () => {
    await writeWithHistoryTo(as(OTHER), OTHER, 'people', 'bo', validPerson({ displayName: 'Bo' }));
    await writeWithHistoryTo(as(OTHER), OTHER, 'people', 'bo', validPerson({ displayName: 'Bob' }));
    const db = as(EDITOR);
    const before = await forRecord(db, 'bo');
    await revertEntryAs(db, EDITOR, before[0]!);
    const after = await forRecord(db, 'bo');
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]?.editorEmail).toBe(EDITOR);
    expect(after[0]?.previous?.displayName).toBe('Bob');
    expect(after[0]?.next?.displayName).toBe('Bo');
  });

  it('removes a record whose creation is reverted, and restores one whose deletion is reverted', async () => {
    const db = as(EDITOR);
    await writeWithHistoryTo(db, EDITOR, 'people', 'cy', validPerson({ displayName: 'Cy' }));
    const created = (await forRecord(db, 'cy'))[0]!;
    await revertEntryAs(db, EDITOR, created);
    expect(await person(db, 'cy')).toBeUndefined();

    await writeWithHistoryTo(db, EDITOR, 'people', 'di', validPerson({ displayName: 'Di' }));
    await writeWithHistoryTo(db, EDITOR, 'people', 'di', null);
    expect(await person(db, 'di')).toBeUndefined();
    const deleted = (await forRecord(db, 'di'))[0]!;
    expect(deleted.next).toBeNull();
    await revertEntryAs(db, EDITOR, deleted);
    expect(await person(db, 'di')).toEqual(validPerson({ displayName: 'Di' }));
  });
});

describe('the history list', () => {
  it('never returns more than 50 entries per page and pages through the rest, newest first', async () => {
    const db = as(EDITOR);
    for (let i = 0; i < 60; i += 1) {
      await writeWithHistoryTo(db, EDITOR, 'events', 'bulk', {
        ...validFor('events'),
        description: String(i),
      });
    }
    expect(HISTORY_PAGE_SIZE).toBe(50);
    const page1 = await listHistoryFrom(db, { collection: 'events' });
    expect(page1.entries).toHaveLength(50);
    expect(page1.next).not.toBeNull();
    expect(page1.entries[0]?.next?.description).toBe('59');
    const page2 = await listHistoryFrom(db, { collection: 'events' }, page1.next);
    expect(page2.entries).toHaveLength(10);
    expect(page2.next).toBeNull();
    expect(page2.entries[9]?.next?.description).toBe('0');
  });

  it('filters by collection and by editor', async () => {
    const db = as(EDITOR);
    await writeWithHistoryTo(db, EDITOR, 'pieces', 'pc1', {
      ...validFor('pieces'),
      title: 'Holst',
    });
    await writeWithHistoryTo(as(OTHER), OTHER, 'pieces', 'pc2', {
      ...validFor('pieces'),
      title: 'Elgar',
    });
    const pieces = (await listHistoryFrom(db, { collection: 'pieces' })).entries;
    expect(pieces.every((e) => e.collection === 'pieces')).toBe(true);
    expect(pieces.length).toBeGreaterThanOrEqual(2);
    const byOther = (await listHistoryFrom(db, { collection: 'pieces', editorEmail: OTHER }))
      .entries;
    expect(byOther.map((e) => e.recordId)).toEqual(['pc2']);
    const allByOther = (await listHistoryFrom(db, { editorEmail: OTHER.toUpperCase() })).entries;
    expect(allByOther.every((e) => e.editorEmail === OTHER)).toBe(true);
  });
});
