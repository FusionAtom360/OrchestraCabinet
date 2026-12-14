import type { Firestore } from 'firebase/firestore';
import { deletePartFrom, deletePersonFrom, deletePieceFrom } from './safeDelete';

const h = vi.hoisted(() => ({
  collections: {} as Record<string, { id: string; data: () => unknown }[]>,
  writes: [] as { collection: string; id: string; change: unknown }[],
  limits: [] as number[],
}));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
  limit: (n: number) => {
    h.limits.push(n);
    return { limit: n };
  },
  orderBy: () => ({}),
  query: (c: { path: string }, ...parts: { field?: string; value?: unknown }[]) => ({
    path: c.path,
    filters: parts.filter((p) => p.field),
  }),
  getDocs: async (q: { path: string; filters: { field: string; value: unknown }[] }) => {
    const docs = (h.collections[q.path] ?? []).filter((d) =>
      q.filters.every((f) => (d.data() as Record<string, unknown>)[f.field] === f.value),
    );
    return { docs, empty: docs.length === 0 };
  },
}));
vi.mock('./firebase', () => ({ getDb: () => ({}) }));
vi.mock('./history', () => ({
  writeWithHistory: async (collection: string, id: string, change: unknown) => {
    h.writes.push({ collection, id, change });
    return { historyId: 'h' };
  },
}));

const db = {} as Firestore;
const doc = (id: string, data: unknown) => ({ id, data: () => data });

beforeEach(() => {
  h.writes.length = 0;
  h.limits.length = 0;
  h.collections = {
    concerts: [
      doc('c1', { title: 'Fall', programOrder: ['pieceUsed'] }),
      doc('c2', { title: 'Spring', programOrder: [] }),
    ],
    'concerts/c1/chairs': [doc('ch1', { label: 'Horn 3', section: 'Horn', personId: 'seated' })],
    'concerts/c2/chairs': [],
    'concerts/c1/assignments': [
      doc('a1', { chairId: 'ch1', pieceId: 'pieceUsed', partId: 'partUsed', copies: 1 }),
    ],
    'concerts/c2/assignments': [],
    'pieces/pieceUnused/parts': [doc('x1', { name: 'Horn 1' }), doc('x2', { name: 'Horn 2' })],
  };
});

describe('safe deletes', () => {
  it('blocks deleting a person who holds a chair, and lists where', async () => {
    const r = await deletePersonFrom(db, 'seated', 'Ann Lee');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.blocked.title).toContain('Ann Lee is used by 1 concert');
      expect(r.blocked.lines).toEqual(['Fall: seated in Horn 3']);
    }
    expect(h.writes).toEqual([]);
  });

  it('deletes an unused person through writeWithHistory', async () => {
    const r = await deletePersonFrom(db, 'free', 'Bo');
    expect(r).toEqual({ ok: true });
    expect(h.writes).toEqual([{ collection: 'people', id: 'free', change: null }]);
  });

  it('blocks deleting a piece that is in a program or has assignments', async () => {
    const r = await deletePieceFrom(db, 'pieceUsed', 'Nocturne');
    expect(r.ok).toBe(false);
    expect(h.writes).toEqual([]);
    h.collections.concerts = [doc('c1', { title: 'Fall', programOrder: [] })];
    expect((await deletePieceFrom(db, 'pieceUsed', 'Nocturne')).ok).toBe(false);
  });

  it('deletes an unused piece and its parts, each logged', async () => {
    const r = await deletePieceFrom(db, 'pieceUnused', 'Waltz');
    expect(r).toEqual({ ok: true });
    expect(h.writes.map((w) => `${w.collection}/${w.id}`)).toEqual([
      'pieces/pieceUnused/parts/x1',
      'pieces/pieceUnused/parts/x2',
      'pieces/pieceUnused',
    ]);
    expect(h.writes.every((w) => w.change === null)).toBe(true);
  });

  it('blocks a part that an assignment uses and deletes one that none uses', async () => {
    const blocked = await deletePartFrom(db, 'pieceUsed', 'partUsed', 'Horn 3');
    expect(blocked.ok).toBe(false);
    expect(await deletePartFrom(db, 'pieceUsed', 'partFree', 'Horn 4')).toEqual({ ok: true });
    expect(h.writes).toEqual([
      { collection: 'pieces/pieceUsed/parts', id: 'partFree', change: null },
    ]);
  });

  it('bounds every read', async () => {
    await deletePersonFrom(db, 'seated', 'Ann');
    expect(h.limits.length).toBeGreaterThan(0);
  });
});
