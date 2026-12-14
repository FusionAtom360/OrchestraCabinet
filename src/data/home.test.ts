import type { Firestore } from 'firebase/firestore';
import { loadHomeFrom } from './home';

const m = vi.hoisted(() => ({
  events: vi.fn(),
  concert: vi.fn(),
  links: vi.fn(),
  chairs: vi.fn(),
  assignments: vi.fn(),
  people: vi.fn(),
  pieces: vi.fn(),
  parts: vi.fn(),
}));
vi.mock('./events', () => ({ listEventsInRangeFrom: m.events }));
vi.mock('./concerts', () => ({ getNextConcertFrom: m.concert }));
vi.mock('./settings', () => ({ getPinnedLinksFrom: m.links }));
vi.mock('./seating', () => ({ listChairsFrom: m.chairs }));
vi.mock('./assignments', () => ({ listAssignmentsFrom: m.assignments }));
vi.mock('./people', () => ({ listPeopleFrom: m.people }));
vi.mock('./library', () => ({ listPiecesFrom: m.pieces, listPartsFrom: m.parts }));
vi.mock('./firebase', () => ({ getDb: () => ({}) }));

const NOW = new Date('2026-11-10T20:00:00Z');
const db = {} as Firestore;
const concert = {
  id: 'c1',
  title: 'Fall',
  semester: 'Fall 2026',
  startsAt: new Date('2026-12-06T03:30:00Z'),
  venue: 'Hall',
  rehearsalDates: [],
  deadlines: [{ label: 'Seating posted', date: new Date('2026-11-13T20:00:00Z') }],
  programOrder: ['p1', 'p2'],
};

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.events.mockResolvedValue([
    { id: 'e1', type: 'rehearsal', date: new Date('2026-11-18T01:00:00Z') },
  ]);
  m.links.mockResolvedValue([{ label: 'Folder', url: 'https://x.example' }]);
  m.concert.mockResolvedValue(concert);
  m.chairs.mockResolvedValue([
    { id: 'h1', label: 'Horn 1', section: 'Horn', personId: 'a' },
    { id: 'h2', label: 'Horn 2', section: 'Horn' },
  ]);
  m.assignments.mockResolvedValue([]);
  m.people.mockResolvedValue([
    {
      id: 'a',
      firstName: 'A',
      lastName: 'B',
      displayName: 'A B',
      status: 'student',
      primaryInstrument: 'Horn',
      active: true,
    },
  ]);
  m.pieces.mockResolvedValue([
    { id: 'p1', title: 'One', composer: 'X', availableParts: [] },
    { id: 'p2', title: 'Two', composer: 'Y', availableParts: [] },
    { id: 'p3', title: 'Other', composer: 'Z', availableParts: [] },
  ]);
  m.parts.mockResolvedValue([]);
});

describe('loadHomeFrom', () => {
  it('reads eight collections when a concert is coming up, one query each', async () => {
    const home = await loadHomeFrom(db, NOW);
    expect(home.reads.slice().sort()).toEqual(
      [
        'assignments',
        'chairs',
        'concerts',
        'events',
        'pieces',
        'parts',
        'people',
        'settings',
      ].sort(),
    );
    expect(home.reads).toHaveLength(8);
    for (const f of [m.events, m.concert, m.links, m.chairs, m.assignments, m.people, m.pieces]) {
      expect(f).toHaveBeenCalledTimes(1);
    }
    expect(m.parts).toHaveBeenCalledTimes(2); // one per program piece: p1 and p2, not p3
    expect(m.chairs).toHaveBeenCalledWith(db, 'c1');
  });

  it('returns the events, the open deadlines, the pinned links and the next concert warnings', async () => {
    const home = await loadHomeFrom(db, NOW);
    expect(home.events.map((e) => e.id)).toEqual(['e1']);
    expect(home.deadlines.map((d) => d.label)).toEqual(['Seating posted']);
    expect(home.links).toEqual([{ label: 'Folder', url: 'https://x.example' }]);
    expect(home.concert?.id).toBe('c1');
    expect(home.warnings.map((w) => w.message)).toEqual(['Horn 2 has no person assigned.']);
  });

  it('reads only events and settings and the concert lookup when no concert is coming up', async () => {
    m.concert.mockResolvedValue(null);
    const home = await loadHomeFrom(db, NOW);
    expect(home.reads.slice().sort()).toEqual(['concerts', 'events', 'settings']);
    expect(home.warnings).toEqual([]);
    expect(m.chairs).not.toHaveBeenCalled();
  });

  it('asks events only for the next 14 days', async () => {
    await loadHomeFrom(db, NOW);
    expect(m.events).toHaveBeenCalledWith(db, NOW, new Date('2026-11-24T20:00:00Z'));
  });
});
