import {
  collection as collectionRef,
  doc,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import { templateFileError } from '../core';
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
  'settings',
] as const;
const SUBCOLLECTIONS = [/^pieces\/[^/]+\/parts$/, /^concerts\/[^/]+\/(chairs|assignments)$/];

export function isSourceOfTruth(collection: string): boolean {
  return (
    (TOP_LEVEL as readonly string[]).includes(collection) ||
    SUBCOLLECTIONS.some((pattern) => pattern.test(collection))
  );
}

type Record = { [field: string]: unknown };

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function base64Bytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// A template's file never goes inside its record or history entry (D-008). It is written once to
// templates/{id}/files/{hash}, and the record keeps only the hash and size.
interface PreparedFile {
  hash: string;
  base64: string;
  size: number;
}

async function prepareTemplateFile(
  collection: string,
  change: Record | null,
): Promise<{ change: Record | null; file: PreparedFile | null }> {
  if (collection !== 'templates' || change === null || typeof change.fileBase64 !== 'string') {
    return { change, file: null };
  }
  const { fileBase64, ...rest } = change;
  const tooLarge = templateFileError(fileBase64 as string);
  if (tooLarge) throw new Error(tooLarge);
  const bytes = base64Bytes(fileBase64 as string);
  const hash = await sha256Hex(bytes);
  return {
    change: { ...rest, fileHash: hash, fileSize: bytes.length },
    file: { hash, base64: fileBase64 as string, size: bytes.length },
  };
}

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
  const prepared = await prepareTemplateFile(collection, change);
  change = prepared.change;
  const recordDoc = doc(db, collection, id);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(recordDoc);
    const fileDoc = prepared.file ? doc(db, collection, id, 'files', prepared.file.hash) : null;
    const fileExists = fileDoc ? (await tx.get(fileDoc)).exists() : true;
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
    if (fileDoc && prepared.file && !fileExists) {
      tx.set(fileDoc, { base64: prepared.file.base64, size: prepared.file.size });
    }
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
