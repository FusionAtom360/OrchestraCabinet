import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  type Firestore,
} from 'firebase/firestore';
import {
  personSchema,
  writablePerson,
  type ImportItem,
  type Person,
  type PersonRow,
} from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

/** One bounded read: the orchestra is a few hundred people at most. */
export const PEOPLE_LIMIT = 500;

export async function listPeopleFrom(db: Firestore): Promise<PersonRow[]> {
  const snapshot = await getDocs(
    query(collection(db, 'people'), orderBy('displayName'), limit(PEOPLE_LIMIT)),
  );
  return snapshot.docs.flatMap((d) => {
    const parsed = personSchema.safeParse(d.data());
    return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
  });
}

export const listPeople = () => listPeopleFrom(getDb());

/** Saves the whole person through writeWithHistory. Returns the record id. */
export async function savePerson(id: string | null, person: Person): Promise<string> {
  const recordId = id ?? doc(collection(getDb(), 'people')).id;
  await writeWithHistory('people', recordId, writablePerson(person));
  return recordId;
}

export interface ImportOutcome {
  saved: number;
  failed: { label: string; row: number }[];
}

/** Saves the add and change items one by one, each through writeWithHistory. Errors and skips are never saved. */
export async function savePeopleImport(
  items: readonly ImportItem[],
  onProgress?: (done: number, total: number) => void,
): Promise<ImportOutcome> {
  const work = items.filter((i) => (i.action === 'add' || i.action === 'change') && i.person);
  const outcome: ImportOutcome = { saved: 0, failed: [] };
  for (const [n, item] of work.entries()) {
    try {
      await savePerson(item.id ?? null, item.person as Person);
      outcome.saved++;
    } catch {
      outcome.failed.push({ label: item.label, row: item.row });
    }
    onProgress?.(n + 1, work.length);
  }
  return outcome;
}
