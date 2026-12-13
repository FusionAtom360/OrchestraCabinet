import type { Firestore } from 'firebase/firestore';
import { CONCERT_LIMIT, listConcertsFrom } from './concerts';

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
  class Timestamp {
    constructor(readonly date: Date) {}
    static fromDate(date: Date) {
      return new Timestamp(date);
    }
    toDate() {
      return this.date;
    }
  }
  return {
    collection: tag('collection'),
    orderBy: tag('orderBy'),
    limit: tag('limit'),
    query: tag('query'),
    getDocs: fs.getDocs,
    Timestamp,
  };
});

beforeEach(() => {
  fs.calls.length = 0;
  fs.getDocs.mockReset();
});

describe('concert reads', () => {
  it('reads a bounded list, newest first, with dates as Dates', async () => {
    const { Timestamp } = await import('firebase/firestore');
    const at = new Date('2026-12-06T03:30:00Z');
    fs.getDocs.mockResolvedValue({
      docs: [
        {
          id: 'c1',
          data: () => ({
            title: 'Fall',
            semester: 'Fall 2026',
            startsAt: Timestamp.fromDate(at),
            venue: 'Hall',
            rehearsalDates: [Timestamp.fromDate(at)],
            deadlines: [{ label: 'Parts out', date: Timestamp.fromDate(at) }],
            programOrder: ['a', 'b'],
            intermissionAfter: 1,
          }),
        },
        { id: 'bad', data: () => ({ title: 'No other fields' }) },
      ],
    });
    const rows = await listConcertsFrom({} as Firestore);
    expect(fs.calls.find((c) => c.op === 'limit')?.args).toEqual([CONCERT_LIMIT]);
    expect(fs.calls.find((c) => c.op === 'orderBy')?.args).toEqual(['startsAt', 'desc']);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.startsAt).toEqual(at);
    expect(rows[0]!.rehearsalDates).toEqual([at]);
    expect(rows[0]!.deadlines[0]!.date).toEqual(at);
    expect(rows[0]!.programOrder).toEqual(['a', 'b']);
  });
});
