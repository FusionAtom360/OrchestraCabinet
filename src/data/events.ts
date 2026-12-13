import {
  collection as collectionRef,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { CalendarEvent, CalendarItem } from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

/** The most events one month, or one concert, reads. */
export const EVENT_READ_LIMIT = 200;
/** The most concerts the event form offers. */
export const CONCERT_OPTION_LIMIT = 50;

export interface ConcertOption {
  id: string;
  title: string;
}

function toItem(id: string, data: Record<string, unknown>): CalendarItem {
  const out: CalendarItem = {
    id,
    type: data.type as CalendarEvent['type'],
    date: (data.date as Timestamp).toDate(),
  };
  if (typeof data.concertId === 'string') out.concertId = data.concertId;
  if (typeof data.description === 'string') out.description = data.description;
  return out;
}

/** Events with start <= date < end, oldest first. One read per event; no live listener. */
export async function listEventsInRangeFrom(
  db: Firestore,
  start: Date,
  end: Date,
): Promise<CalendarItem[]> {
  const snapshot = await getDocs(
    query(
      collectionRef(db, 'events'),
      where('date', '>=', Timestamp.fromDate(start)),
      where('date', '<', Timestamp.fromDate(end)),
      orderBy('date'),
      limit(EVENT_READ_LIMIT),
    ),
  );
  return snapshot.docs.map((d) => toItem(d.id, d.data()));
}

export const listEventsInRange = (start: Date, end: Date) =>
  listEventsInRangeFrom(getDb(), start, end);

/** Every event of one concert, oldest first, for its "Add to Outlook" file. */
export async function listConcertEventsFrom(db: Firestore, concertId: string) {
  const snapshot = await getDocs(
    query(
      collectionRef(db, 'events'),
      where('concertId', '==', concertId),
      limit(EVENT_READ_LIMIT),
    ),
  );
  return snapshot.docs.map((d) => toItem(d.id, d.data()));
}

export const listConcertEvents = (concertId: string) => listConcertEventsFrom(getDb(), concertId);

/** The newest concerts, for the form's concert picker and the whole-concert download. */
export async function listConcertOptionsFrom(db: Firestore): Promise<ConcertOption[]> {
  const snapshot = await getDocs(
    query(collectionRef(db, 'concerts'), orderBy('startsAt', 'desc'), limit(CONCERT_OPTION_LIMIT)),
  );
  return snapshot.docs.map((d) => ({ id: d.id, title: String(d.data().title ?? d.id) }));
}

export const listConcertOptions = () => listConcertOptionsFrom(getDb());

/** Adds (no id) or changes an event. Goes through writeWithHistory. Returns the event's id. */
export async function saveEvent(
  event: Omit<CalendarEvent, 'description' | 'concertId'> & {
    description?: string | undefined;
    concertId?: string | undefined;
  },
  id?: string,
): Promise<string> {
  const recordId = id ?? doc(collectionRef(getDb(), 'events')).id;
  const record: { [field: string]: unknown } = { type: event.type, date: event.date };
  if (event.concertId) record.concertId = event.concertId;
  if (event.description?.trim()) record.description = event.description.trim();
  await writeWithHistory('events', recordId, record);
  return recordId;
}

export async function deleteEvent(id: string): Promise<void> {
  await writeWithHistory('events', id, null);
}
