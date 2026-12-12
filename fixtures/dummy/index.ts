// PLACEHOLDER DATA. Invented people, pieces and concerts for development only.
// Delete this whole directory at go-live (see README.md and docs/DECISIONS.md D-005).
// Pure data builders: no Firebase, no DOM. Every record matches src/core/schemas.ts.
import type {
  Assignment,
  CalendarEvent,
  Chair,
  Concert,
  Part,
  Person,
  Piece,
  PersonStatus,
} from '../../src/core/schemas';

export interface Row<T> {
  id: string;
  data: T;
}
export interface PartRow extends Row<Part> {
  pieceId: string;
}
export interface ChairRow extends Row<Chair> {
  concertId: string;
}
export interface AssignmentRow extends Row<Assignment> {
  concertId: string;
}

const FIRST = [
  'Ada',
  'Bram',
  'Cleo',
  'Dev',
  'Elsa',
  'Finn',
  'Gwen',
  'Hugo',
  'Iris',
  'Jonas',
  'Kira',
  'Leo',
  'Mina',
  'Nico',
  'Opal',
  'Pax',
  'Quinn',
  'Rhea',
  'Sam',
  'Tess',
];
// Invented surnames, so no combination names a real person.
const LAST = [
  'Quillfeather',
  'Brambleton',
  'Thistlewick',
  'Wobblesby',
  'Pemberfinch',
  'Dapplewood',
  'Snodgrassy',
  'Muddlecombe',
  'Fizzlewhit',
  'Tumblewick',
  'Crumpleton',
  'Bumblethorne',
  'Larkspurly',
  'Pocketwhistle',
  'Nettlefold',
  'Gooseberryman',
  'Hobbleton',
  'Jinglewood',
  'Kettlewhisk',
  'Lumpkinsworth',
  'Mugwortly',
  'Nimblefoot',
  'Oddfellowes',
  'Puddleby',
  'Quibblesworth',
  'Rumblethwaite',
  'Sprocketts',
  'Whistlestop',
  'Yarrowby',
  'Zigzagger',
];

// [instrument, section, head count]; the order is the seating order.
const SECTIONS: [string, string, number][] = [
  ['Violin', 'Violin I', 10],
  ['Violin', 'Violin II', 10],
  ['Viola', 'Viola', 6],
  ['Cello', 'Cello', 6],
  ['Double Bass', 'Bass', 4],
  ['Flute', 'Flute', 3],
  ['Oboe', 'Oboe', 2],
  ['Clarinet', 'Clarinet', 2],
  ['Bassoon', 'Bassoon', 2],
  ['Horn', 'Horn', 4],
  ['Trumpet', 'Trumpet', 3],
  ['Trombone', 'Trombone', 3],
  ['Tuba', 'Tuba', 1],
  ['Timpani', 'Timpani', 1],
  ['Percussion', 'Percussion', 2],
  ['Harp', 'Harp', 1],
];

const SECONDARY: Record<string, string> = {
  Flute: 'Piccolo',
  Oboe: 'English Horn',
  Clarinet: 'Bass Clarinet',
  Bassoon: 'Contrabassoon',
  Percussion: 'Timpani',
};
const PROFESSIONAL = new Map([
  [0, 'Guest Concertmaster'],
  [26, 'Guest Principal Cello'],
  [44, 'Guest Principal Horn'],
  [54, 'Guest Principal Percussion'],
]);
const FACULTY = new Set([12, 36]);
const ALUMNI = new Set([5, 17, 29, 41, 48, 57]);
const INACTIVE_INDEX = 59;

interface Seat {
  personIndex: number;
  section: string;
  ordinal: number;
}

const SEATS: Seat[] = (() => {
  const seats: Seat[] = [];
  for (const [, section, count] of SECTIONS) {
    for (let ordinal = 1; ordinal <= count; ordinal++) {
      seats.push({ personIndex: seats.length, section, ordinal });
    }
  }
  return seats;
})();

const pad = (n: number) => String(n).padStart(2, '0');
const personId = (i: number) => `dummy-person-${pad(i + 1)}`;

export function buildPeople(): Row<Person>[] {
  const instrumentOf: string[] = [];
  for (const [instrument, , count] of SECTIONS) {
    for (let k = 0; k < count; k++) instrumentOf.push(instrument);
  }
  return instrumentOf.map((instrument, i) => {
    const firstName = FIRST[i % FIRST.length] as string;
    const lastName = LAST[i % LAST.length] as string;
    const status: PersonStatus = PROFESSIONAL.has(i)
      ? 'professional'
      : FACULTY.has(i)
        ? 'faculty'
        : ALUMNI.has(i) || i === INACTIVE_INDEX
          ? 'alumni'
          : 'student';
    const secondary = SECONDARY[instrument];
    const designation = PROFESSIONAL.get(i);
    const data: Person = {
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`,
      email: `${firstName}.${lastName}@example.com`.toLowerCase(),
      status,
      primaryInstrument: instrument,
      ...(secondary && i % 2 === 0 ? { secondaryInstrument: secondary } : {}),
      ...(designation ? { professionalDesignation: designation } : {}),
      active: i !== INACTIVE_INDEX,
    };
    return { id: personId(i), data };
  });
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const numbered = (name: string, n: number) =>
  Array.from({ length: n }, (_, k) => `${name} ${k + 1}`);
const STRINGS = ['Violin I', 'Violin II', 'Viola', 'Cello', 'Bass'];

interface PieceDef {
  id: string;
  piece: Piece;
  parts: string[];
  missingLinks: string[];
}

const PIECES: PieceDef[] = [
  {
    id: 'dummy-piece-1',
    piece: {
      title: 'Overture to The Marriage of Figaro',
      composer: 'Wolfgang Amadeus Mozart',
      composerBirthYear: 1756,
      composerDeathYear: 1791,
      yearComposed: 1786,
      durationSeconds: 270,
      instrumentation: '2222-2200-timp-str',
      availableParts: [],
    },
    parts: [
      ...STRINGS,
      ...numbered('Flute', 2),
      ...numbered('Oboe', 2),
      ...numbered('Clarinet', 2),
      ...numbered('Bassoon', 2),
      ...numbered('Horn', 2),
      ...numbered('Trumpet', 2),
      'Timpani',
    ],
    missingLinks: [],
  },
  {
    id: 'dummy-piece-2',
    piece: {
      title: 'Symphony No. 5 in C minor',
      composer: 'Ludwig van Beethoven',
      composerBirthYear: 1770,
      composerDeathYear: 1827,
      yearComposed: 1808,
      durationSeconds: 1980,
      instrumentation: '2222-2200-timp-str (piccolo, contrabassoon, 3 trombones in the finale)',
      availableParts: [],
    },
    parts: [
      ...STRINGS,
      'Piccolo',
      ...numbered('Flute', 2),
      ...numbered('Oboe', 2),
      ...numbered('Clarinet', 2),
      ...numbered('Bassoon', 2),
      'Contrabassoon',
      ...numbered('Horn', 2),
      ...numbered('Trumpet', 2),
      ...numbered('Trombone', 3),
      'Timpani',
    ],
    missingLinks: ['Contrabassoon'],
  },
  {
    id: 'dummy-piece-3',
    piece: {
      title: 'Symphony No. 9 in E minor, From the New World',
      composer: 'Antonín Dvořák',
      composerBirthYear: 1841,
      composerDeathYear: 1904,
      yearComposed: 1893,
      durationSeconds: 2400,
      instrumentation: '2222-4231-timp-perc-str',
      availableParts: [],
    },
    parts: [
      ...STRINGS,
      ...numbered('Flute', 2),
      ...numbered('Oboe', 2),
      ...numbered('Clarinet', 2),
      ...numbered('Bassoon', 2),
      ...numbered('Horn', 4),
      ...numbered('Trumpet', 2),
      ...numbered('Trombone', 3),
      'Tuba',
      'Timpani',
      ...numbered('Percussion', 2),
    ],
    missingLinks: ['Percussion 2', 'Tuba'],
  },
  {
    id: 'dummy-piece-4',
    piece: {
      title: 'Capriccio Italien, Op. 45',
      composer: 'Pyotr Ilyich Tchaikovsky',
      composerBirthYear: 1840,
      composerDeathYear: 1893,
      arranger: 'Placeholder Arranger',
      yearComposed: 1880,
      durationSeconds: 900,
      instrumentation: '3222-4331-timp-perc-harp-str',
      availableParts: [],
    },
    parts: [
      ...STRINGS,
      ...numbered('Flute', 3),
      ...numbered('Oboe', 2),
      ...numbered('Clarinet', 2),
      ...numbered('Bassoon', 2),
      ...numbered('Horn', 4),
      ...numbered('Trumpet', 3),
      ...numbered('Trombone', 3),
      'Tuba',
      'Timpani',
      ...numbered('Percussion', 2),
      'Harp',
    ],
    missingLinks: ['Harp'],
  },
];

export function buildPieces(): Row<Piece>[] {
  return PIECES.map(({ id, piece, parts }) => ({
    id,
    data: { ...piece, availableParts: parts },
  }));
}

const partId = (pieceId: string, name: string) => `${pieceId}-part-${slug(name)}`;

export function buildParts(): PartRow[] {
  return PIECES.flatMap(({ id, parts, missingLinks }) =>
    parts.map((name, k) => {
      const number = /\s(\d+)$/.exec(name)?.[1];
      const data: Part = {
        name,
        ...(number ? { number: Number(number) } : {}),
        ...(missingLinks.includes(name)
          ? {}
          : { oneDriveLink: `https://example.org/parts/${slug(id)}/${slug(name)}` }),
        pageCount: 4 + ((k * 3) % 14),
      };
      return { pieceId: id, id: partId(id, name), data };
    }),
  );
}

export const CONCERT_IDS = ['dummy-concert-1', 'dummy-concert-2'] as const;

export function buildConcerts(): Row<Concert>[] {
  return [
    {
      id: 'dummy-concert-1',
      data: {
        title: 'Placeholder Fall Concert',
        semester: 'Fall 2026',
        startsAt: new Date('2026-12-06T03:30:00Z'), // Sat 5 Dec 2026, 7:30 pm Pacific
        venue: 'Placeholder Recital Hall',
        rehearsalDates: [
          new Date('2026-11-18T01:00:00Z'),
          new Date('2026-11-25T01:00:00Z'),
          new Date('2026-12-02T01:00:00Z'),
        ],
        dressRehearsalDate: new Date('2026-12-05T01:00:00Z'),
        deadlines: [
          { label: 'Parts out', date: new Date('2026-10-30T19:00:00Z') },
          { label: 'Seating posted', date: new Date('2026-11-13T20:00:00Z') },
        ],
        programOrder: ['dummy-piece-1', 'dummy-piece-2'],
        intermissionAfter: 1,
        programText: 'Placeholder program text for the fall concert.',
      },
    },
    {
      id: 'dummy-concert-2',
      data: {
        title: 'Placeholder Spring Concert',
        semester: 'Spring 2027',
        startsAt: new Date('2027-04-25T02:30:00Z'), // Sat 24 Apr 2027, 7:30 pm Pacific
        venue: 'Placeholder Concert Hall',
        rehearsalDates: [new Date('2027-04-07T01:00:00Z'), new Date('2027-04-14T01:00:00Z')],
        dressRehearsalDate: new Date('2027-04-24T01:00:00Z'),
        deadlines: [{ label: 'Parts out', date: new Date('2027-03-12T19:00:00Z') }],
        programOrder: ['dummy-piece-4', 'dummy-piece-3'],
        intermissionAfter: 1,
        programText: 'Placeholder program text for the spring concert.',
      },
    },
  ];
}

const chairId = (concertId: string, seat: Seat) =>
  `${concertId}-chair-${pad(seat.personIndex + 1)}`;

export function buildChairs(): ChairRow[] {
  const people = buildPeople();
  return CONCERT_IDS.flatMap((concertId) =>
    SEATS.map((seat) => {
      const person = people[seat.personIndex] as Row<Person>;
      const stringSection = STRINGS.includes(seat.section) && seat.section !== 'Bass';
      const data: Chair = {
        label: `${seat.section} ${seat.ordinal}`,
        section: seat.section,
        // The inactive player leaves the spring chair empty.
        ...(person.data.active || concertId === 'dummy-concert-1' ? { personId: person.id } : {}),
        ...(stringSection ? { standNumber: Math.ceil(seat.ordinal / 2) } : {}),
      };
      return { concertId, id: chairId(concertId, seat), data };
    }),
  );
}

export function buildAssignments(): AssignmentRow[] {
  const concerts = buildConcerts();
  const chairs = buildChairs();
  const rows: AssignmentRow[] = [];
  for (const concert of concerts) {
    for (const pieceId of concert.data.programOrder) {
      const def = PIECES.find((p) => p.id === pieceId) as PieceDef;
      for (const chair of chairs.filter((c) => c.concertId === concert.id)) {
        const name = [chair.data.label, chair.data.section].find((n) => def.parts.includes(n));
        if (!name) continue;
        rows.push({
          concertId: concert.id,
          id: `${chair.id}-${pieceId}`,
          data: {
            concertId: concert.id,
            pieceId,
            partId: partId(pieceId, name),
            chairId: chair.id,
            copies: 1,
          },
        });
      }
    }
  }
  return rows;
}

export function buildEvents(): Row<CalendarEvent>[] {
  const e = (
    id: string,
    type: CalendarEvent['type'],
    iso: string,
    description: string,
    concertId?: string,
  ): Row<CalendarEvent> => ({
    id: `dummy-event-${id}`,
    data: { type, date: new Date(iso), description, ...(concertId ? { concertId } : {}) },
  });
  return [
    e(
      '01',
      'deadline',
      '2026-10-30T19:00:00Z',
      'Parts out for the fall concert',
      'dummy-concert-1',
    ),
    e('02', 'rehearsal', '2026-11-18T01:00:00Z', 'Full orchestra rehearsal', 'dummy-concert-1'),
    e('03', 'sectional', '2026-11-20T01:00:00Z', 'Strings sectional', 'dummy-concert-1'),
    e('04', 'rehearsal', '2026-12-02T01:00:00Z', 'Dress rehearsal week', 'dummy-concert-1'),
    e('05', 'concert', '2026-12-06T03:30:00Z', 'Placeholder Fall Concert', 'dummy-concert-1'),
    e(
      '06',
      'deadline',
      '2027-03-12T19:00:00Z',
      'Parts out for the spring concert',
      'dummy-concert-2',
    ),
    e('07', 'rehearsal', '2027-04-07T01:00:00Z', 'Full orchestra rehearsal', 'dummy-concert-2'),
    e('08', 'sectional', '2027-04-09T01:00:00Z', 'Brass sectional', 'dummy-concert-2'),
    e('09', 'concert', '2027-04-25T02:30:00Z', 'Placeholder Spring Concert', 'dummy-concert-2'),
  ];
}

/** The dev sign-in account the seed creates in the Auth emulator and allowlists as admin. */
export const DEV_ADMIN = { email: 'dev-admin@example.com', password: 'correct-horse-9' };
