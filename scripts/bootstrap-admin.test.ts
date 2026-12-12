import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { findFirebaseTools, parseArgs, writeFirstAdmin } from './bootstrap-admin';

describe('parseArgs', () => {
  it('lower-cases a valid email', () => {
    expect(parseArgs(['Kim@Example.com'])).toEqual({ email: 'kim@example.com' });
  });
  it.each([[[]], [['not-an-email']], [['a@b.org', 'c@d.org']]])('rejects %j', (args) => {
    expect(() => parseArgs(args)).toThrow(/usage/i);
  });
});

describe('findFirebaseTools', () => {
  it('finds the package next to a node_modules/.bin entry on PATH', () => {
    const dir = join('/dlx/x/node_modules/.bin', '..', 'firebase-tools');
    const exists = (p: string) => p === join(dir, 'package.json');
    expect(findFirebaseTools('/usr/bin:/dlx/x/node_modules/.bin', ':', exists)).toBe(dir);
  });
  it('returns null when it is not there', () => {
    expect(findFirebaseTools('/usr/bin', ':', () => false)).toBeNull();
  });
});

describe('writeFirstAdmin', () => {
  const base = 'https://firestore.test/v1/projects/tmuorchestra/databases/(default)/documents';

  it('creates users/{email} as admin with the bearer token', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    await writeFirstAdmin('kim@example.com', { token: 't0ken', baseUrl: base, fetcher });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe(`${base}/users?documentId=kim%40example.com`);
    expect(init.method).toBe('POST');
    expect(init.headers.authorization).toBe('Bearer t0ken');
    expect(JSON.parse(init.body)).toEqual({
      fields: { email: { stringValue: 'kim@example.com' }, role: { stringValue: 'admin' } },
    });
  });

  it('makes an existing user an admin instead of failing', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"error":{"status":"ALREADY_EXISTS"}}', { status: 409 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await writeFirstAdmin('kim@example.com', { token: 't', baseUrl: base, fetcher });
    const [url, init] = fetcher.mock.calls[1]!;
    expect(url).toBe(`${base}/users/kim%40example.com`);
    expect(init.method).toBe('PATCH');
  });

  it('reports a refusal without echoing the token', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('denied', { status: 403 }));
    const result = writeFirstAdmin('kim@example.com', { token: 'SECRET', baseUrl: base, fetcher });
    await expect(result).rejects.toThrow(/403/);
    await expect(result).rejects.not.toThrow(/SECRET/);
  });
});
