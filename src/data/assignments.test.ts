import type { Firestore } from 'firebase/firestore';
import { ASSIGNMENT_LIMIT, listAssignmentsFrom } from './assignments';

const fs = vi.hoisted(() => ({
  calls: [] as { op: string; args: unknown[] }[],
  getDocs: vi.fn(),
}));

vi.mock('firebase/firestore', () => {
  const tag =
    (op: string) =>
    (...args: unknown[]) => {
      fs.calls.push({ op, args });
      return { op, args };
    };
  return {
    collection: tag('collection'),
    limit: tag('limit'),
    query: tag('query'),
    getDocs: fs.getDocs,
  };
});

describe('assignment reads', () => {
  it('reads one concert only, with a limit, and drops invalid records', async () => {
    const good = { concertId: 'c1', pieceId: 'p', partId: 'x', chairId: 'h1', copies: 2 };
    fs.getDocs.mockResolvedValue({
      docs: [
        { id: 'a', data: () => good },
        { id: 'bad', data: () => ({ nonsense: true }) },
      ],
    });
    const rows = await listAssignmentsFrom({} as Firestore, 'c1');
    expect(rows).toEqual([{ ...good, id: 'a' }]);
    expect(fs.calls.find((c) => c.op === 'collection')?.args.slice(1)).toEqual([
      'concerts',
      'c1',
      'assignments',
    ]);
    expect(fs.calls.find((c) => c.op === 'limit')?.args).toEqual([ASSIGNMENT_LIMIT]);
  });
});
