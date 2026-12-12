import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  email: null as string | null,
  sets: [] as { path: string; data: Record<string, unknown> }[],
}));

vi.mock('./firebase', () => ({
  getDb: () => ({ name: 'db' }),
  getAuthInstance: () => ({ currentUser: state.email ? { email: state.email } : null }),
}));

vi.mock('firebase/firestore', () => {
  let counter = 0;
  const ref = (...parts: unknown[]) => ({ path: parts.slice(1).join('/'), id: `id${++counter}` });
  return {
    collection: ref,
    doc: ref,
    serverTimestamp: () => 'SERVER_TIME',
    runTransaction: async (_db: unknown, run: (tx: unknown) => Promise<unknown>) =>
      run({
        get: async () => ({
          exists: () => true,
          data: () => ({ name: 'Old', lastHistoryId: 'h0' }),
        }),
        set: (r: { path: string }, data: Record<string, unknown>) =>
          state.sets.push({ path: r.path, data }),
        delete: () => undefined,
      }),
  };
});

import { writeWithHistory } from './history';
import { revertEntry } from './historyLog';

beforeEach(() => {
  state.email = null;
  state.sets = [];
});

describe('writeWithHistory', () => {
  it('passes the signed-in email, lower-cased, to the record and its history entry', async () => {
    state.email = 'Editor@Example.com';
    await writeWithHistory('people', 'p1', { name: 'New' });
    const history = state.sets.find((s) => s.path.startsWith('history/'));
    const record = state.sets.find((s) => s.path === 'people/p1');
    expect(history?.data.editorEmail).toBe('editor@example.com');
    expect(record?.data.updatedBy).toBe('editor@example.com');
  });

  it('throws "Sign in before saving" when signed out, before any write', () => {
    expect(() => writeWithHistory('people', 'p1', { name: 'New' })).toThrow(
      'Sign in before saving',
    );
    expect(state.sets).toEqual([]);
  });
});

describe('revertEntry', () => {
  const entry = {
    collection: 'people',
    recordId: 'p1',
    previous: { name: 'Before' },
    next: { name: 'After' },
  } as Parameters<typeof revertEntry>[0];

  it('writes the revert as the signed-in editor', async () => {
    state.email = 'Editor@Example.com';
    await revertEntry(entry);
    const history = state.sets.find((s) => s.path.startsWith('history/'));
    expect(history?.data.editorEmail).toBe('editor@example.com');
  });

  it('throws "Sign in before reverting" when signed out', () => {
    expect(() => revertEntry(entry)).toThrow('Sign in before reverting');
    expect(state.sets).toEqual([]);
  });
});
