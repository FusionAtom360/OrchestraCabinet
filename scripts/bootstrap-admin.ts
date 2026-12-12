// Creates the first admin in the live `users` collection using the Firebase CLI login (T-106).
// Rules only let an admin write `users`, so the first one is written with the CLI owner's token.
// Run as `pnpm bootstrap-admin <email>`: that runs this file under the pinned firebase-tools
// (D-002) so its login code and OAuth client are used at run time and none of it is copied here.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROJECT = 'tmuorchestra';
const LIVE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const USAGE = 'Usage: pnpm bootstrap-admin <email>';

export function parseArgs(args: string[]): { email: string } {
  const [raw, ...rest] = args;
  const email = raw?.trim().toLowerCase() ?? '';
  if (rest.length > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(USAGE);
  return { email };
}

/** The firebase-tools package that `pnpm dlx` put next to a node_modules/.bin entry on PATH. */
export function findFirebaseTools(
  path: string,
  separator: string,
  exists: (p: string) => boolean,
): string | null {
  for (const entry of path.split(separator)) {
    if (!/node_modules[\\/]\.bin[\\/]?$/.test(entry)) continue;
    const dir = join(entry, '..', 'firebase-tools');
    if (exists(join(dir, 'package.json'))) return dir;
  }
  return null;
}

export interface WriteOptions {
  token: string;
  baseUrl?: string;
  fetcher?: typeof fetch;
}

/** Writes users/{email} as an admin; an address already on the list is made an admin. */
export async function writeFirstAdmin(email: string, options: WriteOptions): Promise<void> {
  const base = options.baseUrl ?? LIVE_BASE;
  const fetcher = options.fetcher ?? fetch;
  const body = JSON.stringify({
    fields: { email: { stringValue: email }, role: { stringValue: 'admin' } },
  });
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${options.token}` };
  const created = await fetcher(`${base}/users?documentId=${encodeURIComponent(email)}`, {
    method: 'POST',
    headers,
    body,
  });
  if (created.ok) return;
  if (created.status !== 409)
    throw new Error(`Firestore refused the write (HTTP ${created.status}).`);
  const updated = await fetcher(`${base}/users/${encodeURIComponent(email)}`, {
    method: 'PATCH',
    headers,
    body,
  });
  if (!updated.ok) throw new Error(`Firestore refused the update (HTTP ${updated.status}).`);
}

interface FirebaseAuth {
  getGlobalDefaultAccount(): { tokens: { refresh_token?: string } } | undefined;
  getAccessToken(refreshToken: string, scopes: string[]): Promise<{ access_token: string }>;
}

async function main(args: string[]): Promise<void> {
  const { email } = parseArgs(args);
  const dir = findFirebaseTools(process.env.PATH ?? '', delimiter, existsSync);
  if (!dir)
    throw new Error('Run this through `pnpm bootstrap-admin`, which provides firebase-tools.');
  const auth = createRequire(join(dir, 'package.json'))('./lib/auth.js') as FirebaseAuth;
  const refresh = auth.getGlobalDefaultAccount()?.tokens.refresh_token;
  if (!refresh) {
    throw new Error(
      'Not signed in to the Firebase CLI. Run `pnpm dlx firebase-tools@15.39.0 login` first.',
    );
  }
  const { access_token } = await auth.getAccessToken(refresh, [SCOPE]);
  await writeFirstAdmin(email, { token: access_token });
  console.log(`${email} is now an admin of ${PROJECT}. Sign in on the site with that address.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
