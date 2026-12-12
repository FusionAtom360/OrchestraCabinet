import { describe, expect, it } from 'vitest';
import { assertEmulatorsUp, createDevAdminAccount, emulatorHosts } from './seed';

describe('seed safety', () => {
  it('only ever points at the local emulators', () => {
    const h = emulatorHosts();
    expect(h.firestore).toMatch(/^127\.0\.0\.1:\d+$/);
    expect(h.auth).toMatch(/^127\.0\.0\.1:\d+$/);
  });

  it('refuses with a clear message when the emulators are not running', async () => {
    const down = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    await expect(assertEmulatorsUp(down)).rejects.toThrow(/pnpm emulators/);
  });
});

describe('dev admin account', () => {
  // The rules admit only verified emails (T-150), so the seeded account must be verified.
  function fakeAuth(signUpBody: string, status = 200) {
    const calls: { url: string; body: unknown }[] = [];
    const fetcher = (async (url: string, init?: { body?: string }) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body) : undefined });
      if (url.includes('accounts:signUp')) return new Response(signUpBody, { status });
      if (url.includes('accounts:lookup')) {
        return new Response(JSON.stringify({ users: [{ localId: 'uid-1' }] }));
      }
      return new Response('{}');
    }) as unknown as typeof fetch;
    return { fetcher, calls };
  }

  it('marks the new account verified', async () => {
    const { fetcher, calls } = fakeAuth('{}');
    await createDevAdminAccount(fetcher);
    const update = calls.find((c) => c.url.includes('accounts:update'));
    expect(update?.body).toMatchObject({ localId: 'uid-1', emailVerified: true });
  });

  it('marks an existing account verified too', async () => {
    const { fetcher, calls } = fakeAuth('{"error":{"message":"EMAIL_EXISTS"}}', 400);
    await createDevAdminAccount(fetcher);
    expect(calls.some((c) => c.url.includes('accounts:update'))).toBe(true);
  });
});
