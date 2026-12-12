import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { getDb } from './firebase';

/** The base64 text of a template's file, from templates/{id}/files/{fileHash} (D-008). */
export async function readTemplateFile(
  db: Firestore,
  templateId: string,
  fileHash: string,
): Promise<string> {
  const snap = await getDoc(doc(db, 'templates', templateId, 'files', fileHash));
  const base64 = snap.data()?.base64;
  if (typeof base64 !== 'string') throw new Error('The template file is missing');
  return base64;
}

export function loadTemplateFile(templateId: string, fileHash: string): Promise<string> {
  return readTemplateFile(getDb(), templateId, fileHash);
}
