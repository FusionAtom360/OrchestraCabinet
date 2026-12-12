import {
  collection as collectionRef,
  doc,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import { getAuthInstance, getDb } from './firebase';

// Collections whose records are the source of truth. Every write to them carries a history entry.
const TOP_LEVEL = [
  'people',
  'pieces',
  'concerts',
  'events',
  'signupSheets',
  'stagePlans',
  'templates',
] as const;
const SUBCOLLECTIONS = [/^pieces\/[^/]+\/parts$/, /^concerts\/[^/]+\/(chairs|assignments)$/];

export function isSourceOfTruth(collection: string): boolean {
  return (
    (TOP_LEVEL as readonly string[]).includes(collection) ||
    SUBCOLLECTIONS.some((pattern) => pattern.test(collection))
  );
}

type Record = { [field: string]: unknown };

/**
 * Writes a record and its history entry in one atomic commit. `change` is the full new record
 * (without the editor fields), or null to delete. The history entry keeps the previous and new
 * version. Rules reject either write alone. A delete's history id is the record's last history
 * id plus "_del", which lets the rules find it.
 */
export async function writeWithHistoryTo(
  db: Firestore,
  editorEmail: string,
  collection: string,
  id: string,
  change: Record | null,
): Promise<{ historyId: string }> {
  if (!isSourceOfTruth(collection)) {
    throw new Error(`"${collection}" is not a source-of-truth collection`);
  }
  const email = editorEmail.toLowerCase();
  const recordDoc = doc(db, collection, id);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(recordDoc);
    const previous: Record | null = snap.exists() ? (snap.data() as Record) : null;
    if (change === null) {
      if (previous === null) throw new Error('Nothing to delete');
      const oldId = typeof previous.lastHistoryId === 'string' ? previous.lastHistoryId : 'legacy';
      const historyId = `${oldId}_del`;
      tx.set(doc(db, 'history', historyId), {
        collection,
        recordId: id,
        editorEmail: email,
        at: serverTimestamp(),
        previous,
        next: null,
      });
      tx.delete(recordDoc);
      return { historyId };
    }
    const historyId = doc(collectionRef(db, 'history')).id;
    const next = {
      ...change,
      updatedBy: email,
      updatedAt: serverTimestamp(),
      lastHistoryId: historyId,
    };
    tx.set(doc(db, 'history', historyId), {
      collection,
      recordId: id,
      editorEmail: email,
      at: serverTimestamp(),
      previous,
      next,
    });
    tx.set(recordDoc, next);
    return { historyId };
  });
}

export function writeWithHistory(
  collection: string,
  id: string,
  change: Record | null,
): Promise<{ historyId: string }> {
  const email = getAuthInstance().currentUser?.email;
  if (!email) throw new Error('Sign in before saving');
  return writeWithHistoryTo(getDb(), email, collection, id, change);
}
