// Loads the placeholder fixtures in fixtures/dummy into the LOCAL emulators (T-107, D-005).
// Records go through writeWithHistoryTo, the same history-logged path the app uses, on a
// Firestore handle that bypasses the rules like the emulator's owner token does. It can only
// reach 127.0.0.1, so it can never touch the production project.
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import {
  buildAssignments,
  buildChairs,
  buildConcerts,
  buildEvents,
  buildParts,
  buildPeople,
  buildPieces,
  DEV_ADMIN,
} from '../fixtures/dummy';
import { writeWithHistoryTo } from '../src/data/history';

export const PROJECT = 'tmuorchestra';
const FIRESTORE_HOST = '127.0.0.1';
const FIRESTORE_PORT = 8080;
const AUTH_BASE = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const TEMPLATE_FILE = 'docs/Orchestra_Label.docx';

export function emulatorHosts() {
  return { firestore: `${FIRESTORE_HOST}:${FIRESTORE_PORT}`, auth: '127.0.0.1:9099' };
}
export const firestoreEmulator = { host: FIRESTORE_HOST, port: FIRESTORE_PORT };

/** Fails with a plain message unless both emulators answer; the seed never targets anything else. */
export async function assertEmulatorsUp(fetcher: typeof fetch = fetch): Promise<void> {
  const h = emulatorHosts();
  for (const url of [`http://${h.firestore}/`, `http://${h.auth}/`]) {
    try {
      await fetcher(url);
    } catch {
      throw new Error(
        `The local emulators are not running (nothing answered at ${url}). ` +
          'Start them in another terminal with: pnpm emulators',
      );
    }
  }
}

export interface SeedResult {
  written: number;
  skipped: number;
}

export async function seedDummy(db: Firestore): Promise<SeedResult> {
  const result: SeedResult = { written: 0, skipped: 0 };
  const put = async (collection: string, id: string, data: Record<string, unknown>) => {
    if ((await getDoc(doc(db, collection, id))).exists()) {
      result.skipped++;
      return;
    }
    await writeWithHistoryTo(db, DEV_ADMIN.email, collection, id, data);
    result.written++;
  };

  // First, so its large file sits at the end of the newest-first History screen.
  await put('templates', 'dummy-template-nametag', {
    type: 'nameTag',
    name: 'Orchestra Label (name tag)',
    version: 1,
    fileBase64: readFileSync(TEMPLATE_FILE).toString('base64'),
  });

  for (const r of buildPeople()) await put('people', r.id, r.data);
  for (const r of buildPieces()) await put('pieces', r.id, r.data);
  for (const r of buildParts()) await put(`pieces/${r.pieceId}/parts`, r.id, r.data);
  for (const r of buildConcerts()) await put('concerts', r.id, r.data);
  for (const r of buildChairs()) await put(`concerts/${r.concertId}/chairs`, r.id, r.data);
  for (const r of buildAssignments()) {
    await put(`concerts/${r.concertId}/assignments`, r.id, r.data);
  }
  for (const r of buildEvents()) await put('events', r.id, r.data);
  // The allowlist is not a source-of-truth collection, so it is written directly.
  await setDoc(doc(db, 'users', DEV_ADMIN.email), { email: DEV_ADMIN.email, role: 'admin' });
  return result;
}

/**
 * Creates the dev sign-in account in the Auth emulator and marks its email verified, because the
 * rules admit only verified emails (T-150). Safe to run again. "Bearer owner" is the emulator's
 * admin token.
 */
export async function createDevAdminAccount(fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher(`${AUTH_BASE}/accounts:signUp?key=demo-api-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...DEV_ADMIN, returnSecureToken: true }),
  });
  if (!response.ok && !(await response.text()).includes('EMAIL_EXISTS')) {
    throw new Error('Could not create the dev sign-in account in the Auth emulator');
  }
  const admin = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}`;
  const headers = { 'content-type': 'application/json', authorization: 'Bearer owner' };
  const found = await fetcher(`${admin}/accounts:lookup`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email: [DEV_ADMIN.email] }),
  });
  const localId = ((await found.json()) as { users?: { localId: string }[] }).users?.[0]?.localId;
  const verified = localId
    ? await fetcher(`${admin}/accounts:update`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ localId, emailVerified: true }),
      })
    : undefined;
  if (!verified?.ok) throw new Error('Could not mark the dev sign-in account verified');
}
