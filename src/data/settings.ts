import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { pinnedLinksFrom, pinnedLinksSchema, type PinnedLink } from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

const PINNED_ID = 'pinnedLinks';

/** The pinned links; the placeholder when none are saved or the record is not valid. One read. */
export async function getPinnedLinksFrom(db: Firestore): Promise<PinnedLink[]> {
  const snapshot = await getDoc(doc(db, 'settings', PINNED_ID));
  return pinnedLinksFrom(snapshot.exists() ? snapshot.data() : undefined);
}

export const getPinnedLinks = () => getPinnedLinksFrom(getDb());

/** Saves the links (admins only, enforced by the rules) through writeWithHistory. */
export async function savePinnedLinks(links: PinnedLink[]): Promise<void> {
  const parsed = pinnedLinksSchema.parse({ links });
  await writeWithHistory('settings', PINNED_ID, { links: parsed.links });
}
