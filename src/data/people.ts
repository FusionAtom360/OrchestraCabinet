import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  type Firestore,
} from 'firebase/firestore';
import { personSchema, writablePerson, type Person, type PersonRow } from '../core';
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
