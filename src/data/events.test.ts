import type { Firestore } from 'firebase/firestore';
import { listConcertEventsFrom, listEventsInRangeFrom, EVENT_READ_LIMIT } from './events';

// The query is recorded, not run: the test is about what is asked of Firestore.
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
    where: tag('where'),
    orderBy: tag('orderBy'),
    limit: tag('limit'),
    query: tag('query'),
    doc: tag('doc'),
    getDocs: fs.getDocs,
    Timestamp,
  };
});

const db = {} as Firestore;

beforeEach(() => {
  fs.calls.length = 0;
  fs.getDocs.mockReset().mockResolvedValue({ docs: [] });
});

describe('event reads', () => {
  it('asks only for the visible month, bounded', async () => {
    const start = new Date('2026-12-01T08:00:00Z');
    const end = new Date('2027-01-01T08:00:00Z');
    await listEventsInRangeFrom(db, start, end);
    expect(fs.getDocs).toHaveBeenCalledTimes(1);
    const wheres = fs.calls.filter((c) => c.op === 'where');
    expect(wheres.map((w) => [w.args[0], w.args[1]])).toEqual([
      ['date', '>='],
      ['date', '<'],
    ]);
    expect((wheres[0]!.args[2] as { date: Date }).date).toEqual(start);
    expect((wheres[1]!.args[2] as { date: Date }).date).toEqual(end);
    expect(fs.calls.find((c) => c.op === 'limit')!.args[0]).toBe(EVENT_READ_LIMIT);
  });

  it('asks for one concert, bounded', async () => {
    await listConcertEventsFrom(db, 'c1');
    expect(fs.calls.find((c) => c.op === 'where')!.args).toEqual(['concertId', '==', 'c1']);
    expect(fs.calls.find((c) => c.op === 'limit')!.args[0]).toBe(EVENT_READ_LIMIT);
  });

  it('returns events with Dates, leaving out missing optional fields', async () => {
    fs.getDocs.mockResolvedValue({
      docs: [
        {
          id: 'e1',
          data: () => ({
            type: 'deadline',
            date: { toDate: () => new Date('2026-12-02T20:00:00Z') },
          }),
        },
      ],
    });
    const [item] = await listEventsInRangeFrom(db, new Date(0), new Date(1));
    expect(item).toEqual({ id: 'e1', type: 'deadline', date: new Date('2026-12-02T20:00:00Z') });
  });
});
