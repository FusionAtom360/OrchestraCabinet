import type { Firestore } from 'firebase/firestore';
import { CHAIR_LIMIT, listChairsFrom } from './seating';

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

describe('chair reads', () => {
  it('reads one concert only, with a limit, and returns sorted valid chairs', async () => {
    fs.getDocs.mockResolvedValue({
      docs: [
        { id: 'b', data: () => ({ label: 'Horn 2', section: 'Horn' }) },
        { id: 'bad', data: () => ({ nonsense: true }) },
        { id: 'a', data: () => ({ label: 'Violin I 1', section: 'Violin I', standNumber: 1 }) },
      ],
    });
    const rows = await listChairsFrom({} as Firestore, 'c1');
    expect(rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect(fs.calls.find((c) => c.op === 'collection')?.args.slice(1)).toEqual([
      'concerts',
      'c1',
      'chairs',
    ]);
    expect(fs.calls.find((c) => c.op === 'limit')?.args).toEqual([CHAIR_LIMIT]);
  });
});
