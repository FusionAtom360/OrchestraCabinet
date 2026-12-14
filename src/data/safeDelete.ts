import { collection, getDocs, limit, query, where, type Firestore } from 'firebase/firestore';
import { blockedMessage, pieceUsages, type BlockedMessage, type Usage } from '../core';
import { CONCERT_LIMIT } from './concerts';
import { getDb } from './firebase';
import { writeWithHistory } from './history';
import { PART_LIMIT } from './library';

/** Per concert, a usage lookup needs only a few matches to prove a record is in use. */
const USAGE_LIMIT = 20;

export type DeleteResult = { ok: true } | { ok: false; blocked: BlockedMessage };

interface ConcertStub {
  id: string;
  title: string;
  programOrder: string[];
}

/** One bounded read of the concerts, enough to name where a record is used. */
async function readConcerts(db: Firestore): Promise<ConcertStub[]> {
  const snapshot = await getDocs(query(collection(db, 'concerts'), limit(CONCERT_LIMIT)));
  return snapshot.docs.map((d) => {
    const data = d.data() as { title?: unknown; programOrder?: unknown };
    return {
      id: d.id,
      title: typeof data.title === 'string' ? data.title : 'Untitled concert',
      programOrder: Array.isArray(data.programOrder) ? (data.programOrder as string[]) : [],
    };
  });
}

/** Matching records in each concert's chairs or assignments, one bounded query per concert. */
async function perConcert(
  db: Firestore,
  concerts: readonly ConcertStub[],
  sub: 'chairs' | 'assignments',
  field: string,
  value: string,
  describe: (data: Record<string, unknown>) => string,
): Promise<Usage[]> {
  const found = await Promise.all(
    concerts.map(async (c) => {
      const snap = await getDocs(
        query(collection(db, 'concerts', c.id, sub), where(field, '==', value), limit(USAGE_LIMIT)),
      );
      return snap.docs.map((d) => ({
        concertId: c.id,
        concertTitle: c.title,
        detail: describe(d.data() as Record<string, unknown>),
      }));
    }),
  );
  return found.flat();
}

const seatedIn = (d: Record<string, unknown>) =>
  typeof d.label === 'string' ? `seated in ${d.label}` : 'seated in a chair';
const assigned = () => 'assigned to a chair';

export const personUsagesFrom = async (db: Firestore, personId: string) =>
  perConcert(db, await readConcerts(db), 'chairs', 'personId', personId, seatedIn);

export async function pieceUsagesFrom(db: Firestore, pieceId: string): Promise<Usage[]> {
  const concerts = await readConcerts(db);
  const assignments = await perConcert(db, concerts, 'assignments', 'pieceId', pieceId, assigned);
  // A concert that both lists the piece and assigns parts of it is reported once, as in the program.
  const listed = pieceUsages(concerts, pieceId);
  const listedIds = new Set(listed.map((u) => u.concertId));
  return [...listed, ...assignments.filter((u) => !listedIds.has(u.concertId))];
}

export const partUsagesFrom = async (db: Firestore, partId: string) =>
  perConcert(db, await readConcerts(db), 'assignments', 'partId', partId, assigned);

const blocked = (
  kind: 'person' | 'piece' | 'part',
  name: string,
  usages: Usage[],
): DeleteResult => ({
  ok: false,
  blocked: blockedMessage(kind, name, usages),
});

export async function deletePersonFrom(
  db: Firestore,
  id: string,
  name: string,
): Promise<DeleteResult> {
  const usages = await personUsagesFrom(db, id);
  if (usages.length > 0) return blocked('person', name, usages);
  await writeWithHistory('people', id, null);
  return { ok: true };
}

/** An unused piece goes with its parts; each deletion is its own logged write. */
export async function deletePieceFrom(
  db: Firestore,
  id: string,
  name: string,
): Promise<DeleteResult> {
  const usages = await pieceUsagesFrom(db, id);
  if (usages.length > 0) return blocked('piece', name, usages);
  const parts = await getDocs(query(collection(db, 'pieces', id, 'parts'), limit(PART_LIMIT)));
  for (const part of parts.docs) await writeWithHistory(`pieces/${id}/parts`, part.id, null);
  await writeWithHistory('pieces', id, null);
  return { ok: true };
}

export async function deletePartFrom(
  db: Firestore,
  pieceId: string,
  partId: string,
  name: string,
): Promise<DeleteResult> {
  const usages = await partUsagesFrom(db, partId);
  if (usages.length > 0) return blocked('part', name, usages);
  await writeWithHistory(`pieces/${pieceId}/parts`, partId, null);
  return { ok: true };
}

export const deletePerson = (id: string, name: string) => deletePersonFrom(getDb(), id, name);
export const deletePiece = (id: string, name: string) => deletePieceFrom(getDb(), id, name);
export const deletePart = (pieceId: string, partId: string, name: string) =>
  deletePartFrom(getDb(), pieceId, partId, name);
