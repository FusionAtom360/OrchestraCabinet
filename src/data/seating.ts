import { collection, getDocs, limit, query, type Firestore } from 'firebase/firestore';
import {
  chairSchema,
  copySeating as planCopy,
  sortChairs,
  writableChair,
  type Chair,
  type ChairRow,
} from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

/** A full orchestra is under 120 chairs; this bounds the read of one concert's seating. */
export const CHAIR_LIMIT = 300;

const chairsPath = (concertId: string) => `concerts/${concertId}/chairs`;

/** One concert's chairs in section and number order. One read; no live listener. */
export async function listChairsFrom(db: Firestore, concertId: string): Promise<ChairRow[]> {
  const snapshot = await getDocs(
    query(collection(db, 'concerts', concertId, 'chairs'), limit(CHAIR_LIMIT)),
  );
  return sortChairs(
    snapshot.docs.flatMap((d) => {
      const parsed = chairSchema.safeParse(d.data());
      return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
    }),
  );
}

export const listChairs = (concertId: string) => listChairsFrom(getDb(), concertId);

/** Adds (no id) or replaces a chair through writeWithHistory. Returns its id. */
export async function saveChair(
  concertId: string,
  id: string | null,
  chair: Chair,
): Promise<string> {
  const chairId = id ?? crypto.randomUUID();
  await writeWithHistory(chairsPath(concertId), chairId, { ...writableChair(chair) });
  return chairId;
}

/**
 * Copies every chair of one concert into another that has none. Each chair is its own logged
 * write. Returns the number copied, or a plain message when the copy is not allowed.
 */
export async function copySeatingBetween(
  fromConcertId: string,
  toConcertId: string,
): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  const [source, existing] = await Promise.all([
    listChairs(fromConcertId),
    listChairs(toConcertId),
  ]);
  const plan = planCopy(source, existing, () => crypto.randomUUID());
  if (!plan.ok) return plan;
  await Promise.all(plan.chairs.map((chair) => saveChair(toConcertId, chair.id, chair.data)));
  return { ok: true, count: plan.chairs.length };
}
