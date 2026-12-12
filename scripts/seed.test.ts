import { describe, expect, it } from 'vitest';
import { assertEmulatorsUp, emulatorHosts } from './seed';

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
