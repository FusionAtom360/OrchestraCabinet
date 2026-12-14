import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';

// T-212: settings/pinnedLinks is readable by every allowlisted user and written only by admins,
// always with its history entry.
const ADMIN = 'admin@example.com';
const EDITOR = 'editor@example.com';
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `users/${ADMIN}`), { email: ADMIN, role: 'admin' });
    await setDoc(doc(db, `users/${EDITOR}`), { email: EDITOR, role: 'editor' });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;

const links = [{ label: 'Librarian folder', url: 'https://onedrive.example/folder' }];
const save = (email: string, id: string, data: Record<string, unknown> | null) =>
  writeWithHistoryTo(as(email), email, 'settings', id, data);

describe('settings/pinnedLinks', () => {
  it('an admin can create, change and delete it through writeWithHistory', async () => {
    await assertSucceeds(save(ADMIN, 'pinnedLinks', { links }));
    await assertSucceeds(save(ADMIN, 'pinnedLinks', { links: [] }));
    await assertSucceeds(save(ADMIN, 'pinnedLinks', null));
  });

  it('an editor can read it but not write or delete it', async () => {
    await assertSucceeds(save(ADMIN, 'pinnedLinks', { links }));
    await assertSucceeds(getDoc(doc(as(EDITOR), 'settings/pinnedLinks')));
    await assertFails(save(EDITOR, 'pinnedLinks', { links: [] }));
    await assertFails(save(EDITOR, 'pinnedLinks', null));
  });

  it('a stranger cannot read it', async () => {
    await assertFails(getDoc(doc(as('stranger@example.com'), 'settings/pinnedLinks')));
  });

  it('refuses another record id, unknown fields, a non-list and more than 10 links', async () => {
    await assertFails(save(ADMIN, 'other', { links }));
    await assertFails(save(ADMIN, 'pinnedLinks', { links, stranger: 'x' }));
    await assertFails(save(ADMIN, 'pinnedLinks', { links: 'https://x.example' }));
    await assertFails(save(ADMIN, 'pinnedLinks', { links: Array(11).fill(links[0]) }));
    await assertFails(save(ADMIN, 'pinnedLinks', {}));
  });

  it('refuses a write that has no history entry', async () => {
    await assertFails(
      setDoc(doc(as(ADMIN), 'settings/pinnedLinks'), {
        links,
        updatedBy: ADMIN,
        updatedAt: serverTimestamp(),
        lastHistoryId: 'made-up',
      }),
    );
  });
});
