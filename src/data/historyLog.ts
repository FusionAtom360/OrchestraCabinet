import {
  collection as collectionRef,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type Firestore,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { revertChange, type HistoryEntry } from '../core';
import { getAuthInstance, getDb } from './firebase';
import { writeWithHistoryTo } from './history';

/** The most history entries one page reads. */
export const HISTORY_PAGE_SIZE = 50;

export type HistoryRow = HistoryEntry & { id: string };

export interface HistoryFilter {
  collection?: string;
  editorEmail?: string;
}

/** Where the next page starts. Opaque to callers: pass it back unchanged. */
export interface HistoryCursor {
  readonly kind: 'HistoryCursor';
}

export interface HistoryPage {
  entries: HistoryRow[];
  /** Null when this page was the last one. */
  next: HistoryCursor | null;
}

// Firestore Timestamps become Dates at this boundary, as src/core expects.
function toPlain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate();
  if (Array.isArray(value)) return value.map(toPlain);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]));
  }
  return value;
}

function toRow(snap: QueryDocumentSnapshot): HistoryRow {
  const data = toPlain(snap.data()) as Omit<HistoryRow, 'id'>;
  return { ...data, id: snap.id };
}

/**
 * One page of history, newest first, at most HISTORY_PAGE_SIZE entries. One read per entry and no
 * live listener: the screen asks again when the user asks for more.
 */
export async function listHistoryFrom(
  db: Firestore,
  filter: HistoryFilter = {},
  after: HistoryCursor | null = null,
): Promise<HistoryPage> {
  const constraints: QueryConstraint[] = [];
  if (filter.collection) constraints.push(where('collection', '==', filter.collection));
  if (filter.editorEmail) {
    constraints.push(where('editorEmail', '==', filter.editorEmail.trim().toLowerCase()));
  }
  constraints.push(orderBy('at', 'desc'));
  if (after) constraints.push(startAfter(after as unknown as QueryDocumentSnapshot));
  constraints.push(limit(HISTORY_PAGE_SIZE));
  const snapshot = await getDocs(query(collectionRef(db, 'history'), ...constraints));
  const last = snapshot.docs[snapshot.docs.length - 1];
  return {
    entries: snapshot.docs.map(toRow),
    next:
      snapshot.docs.length === HISTORY_PAGE_SIZE && last
        ? (last as unknown as HistoryCursor)
        : null,
  };
}

/**
 * Writes the version a change replaced back through writeWithHistoryTo, so the revert is itself a
 * history entry. Reverting a creation deletes the record; reverting a deletion recreates it.
 */
export function revertEntryAs(
  db: Firestore,
  editorEmail: string,
  entry: Pick<HistoryRow, 'collection' | 'recordId' | 'previous' | 'next'>,
): Promise<{ historyId: string }> {
  return writeWithHistoryTo(db, editorEmail, entry.collection, entry.recordId, revertChange(entry));
}

export function listHistory(filter?: HistoryFilter, after?: HistoryCursor | null) {
  return listHistoryFrom(getDb(), filter, after);
}

export function revertEntry(entry: Parameters<typeof revertEntryAs>[2]) {
  const email = getAuthInstance().currentUser?.email;
  if (!email) throw new Error('Sign in before reverting');
  return revertEntryAs(getDb(), email, entry);
}
