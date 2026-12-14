import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type Firestore,
} from 'firebase/firestore';
import { concertSchema, type Concert, type ConcertItem } from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

/** A school ensemble has a few concerts a year; this bounds the read. */
export const CONCERT_LIMIT = 50;

function toDate(value: unknown): unknown {
  return value instanceof Timestamp ? value.toDate() : value;
}

/** Firestore Timestamps to Dates, so the record can be checked against the schema. */
function withDates(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  out.startsAt = toDate(data.startsAt);
  if ('dressRehearsalDate' in data) out.dressRehearsalDate = toDate(data.dressRehearsalDate);
  if (Array.isArray(data.rehearsalDates)) out.rehearsalDates = data.rehearsalDates.map(toDate);
  if (Array.isArray(data.deadlines)) {
    out.deadlines = data.deadlines.map((d: { label?: unknown; date?: unknown }) => ({
      label: d.label,
      date: toDate(d.date),
    }));
  }
  return out;
}

/** The newest concerts first. One read per concert; no live listener. */
export async function listConcertsFrom(db: Firestore): Promise<ConcertItem[]> {
  const snapshot = await getDocs(
    query(collection(db, 'concerts'), orderBy('startsAt', 'desc'), limit(CONCERT_LIMIT)),
  );
  return snapshot.docs.flatMap((d) => {
    const parsed = concertSchema.safeParse(withDates(d.data()));
    return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
  });
}

export const listConcerts = () => listConcertsFrom(getDb());

/** The first concert starting at or after `now`, or null. One read of at most one document. */
export async function getNextConcertFrom(db: Firestore, now: Date): Promise<ConcertItem | null> {
  const snapshot = await getDocs(
    query(
      collection(db, 'concerts'),
      where('startsAt', '>=', Timestamp.fromDate(now)),
      orderBy('startsAt'),
      limit(1),
    ),
  );
  for (const d of snapshot.docs) {
    const parsed = concertSchema.safeParse(withDates(d.data()));
    if (parsed.success) return { ...parsed.data, id: d.id };
  }
  return null;
}

/** Adds (no id) or replaces a concert. Goes through writeWithHistory. Returns its id. */
export async function saveConcert(id: string | null, concert: Concert): Promise<string> {
  const concertId = id ?? crypto.randomUUID();
  await writeWithHistory('concerts', concertId, { ...concert });
  return concertId;
}
