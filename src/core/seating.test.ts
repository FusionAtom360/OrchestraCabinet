import { buildChairs, buildPeople } from '../../fixtures/dummy';
import {
  assignPerson,
  chairOrdinal,
  copySeating,
  newChair,
  parseStandNumber,
  seatBlocker,
  seatKind,
  sectionsOf,
  sortChairs,
  writableChair,
  type ChairRow,
} from './seating';

const fixtureChairs = (concertId: string): ChairRow[] =>
  buildChairs()
    .filter((c) => c.concertId === concertId)
    .map((c) => ({ ...c.data, id: c.id }));

const chair = (id: string, label: string, section: string, personId?: string): ChairRow => ({
  id,
  label,
  section,
  ...(personId ? { personId } : {}),
});

describe('chair labels and ordering', () => {
  it('reads the ordinal from the label', () => {
    expect(chairOrdinal(chair('a', 'Horn 3', 'Horn'))).toBe(3);
    expect(chairOrdinal(chair('a', 'Violin I 12', 'Violin I'))).toBe(12);
  });

  it('adds the next ordinal in a section and a stand number for strings', () => {
    const chairs = [chair('a', 'Violin I 1', 'Violin I'), chair('b', 'Violin I 2', 'Violin I')];
    expect(newChair(chairs, 'Violin I')).toEqual({
      label: 'Violin I 3',
      section: 'Violin I',
      standNumber: 2,
    });
    expect(newChair(chairs, 'Horn')).toEqual({ label: 'Horn 1', section: 'Horn' });
    expect(newChair([], 'Bass')).toEqual({ label: 'Bass 1', section: 'Bass' });
  });

  it('orders sections strings first, then winds and brass, then anything else', () => {
    const chairs = [
      chair('1', 'Timpani 1', 'Timpani'),
      chair('2', 'Horn 1', 'Horn'),
      chair('3', 'Viola 1', 'Viola'),
      chair('4', 'Zither 1', 'Zither'),
      chair('5', 'Violin I 1', 'Violin I'),
    ];
    expect(sectionsOf(chairs)).toEqual(['Violin I', 'Viola', 'Horn', 'Timpani', 'Zither']);
  });

  it('sorts chairs by section then by number, not as text', () => {
    const sorted = sortChairs([
      chair('a', 'Horn 10', 'Horn'),
      chair('b', 'Horn 2', 'Horn'),
      chair('c', 'Violin I 1', 'Violin I'),
    ]);
    expect(sorted.map((c) => c.label)).toEqual(['Violin I 1', 'Horn 2', 'Horn 10']);
  });
});

describe('seat marking', () => {
  const people = buildPeople();
  const student = people.find((p) => p.data.status === 'student')!.data;
  const professional = people.find((p) => p.data.status === 'professional')!.data;

  it('marks student, professional and empty chairs', () => {
    expect(seatKind(student)).toBe('student');
    expect(seatKind(professional)).toBe('professional');
    expect(seatKind(undefined)).toBe('empty');
  });
});

describe('one person, one chair', () => {
  const chairs = [
    chair('a', 'Horn 1', 'Horn', 'p1'),
    chair('b', 'Horn 2', 'Horn'),
    chair('c', 'Horn 3', 'Horn', 'p3'),
  ];

  it('refuses a person who already sits in another chair, naming it', () => {
    expect(seatBlocker(chairs, 'b', 'p1')).toBe('That person already sits in Horn 1.');
  });

  it('allows an empty seat, a free person and the chair they already hold', () => {
    expect(seatBlocker(chairs, 'b', '')).toBeNull();
    expect(seatBlocker(chairs, 'b', 'p9')).toBeNull();
    expect(seatBlocker(chairs, 'a', 'p1')).toBeNull();
  });

  it('assigns, replaces and clears a person; a chair can be left empty', () => {
    const base = chair('b', 'Horn 2', 'Horn');
    expect(assignPerson(base, 'p2').personId).toBe('p2');
    expect(assignPerson(chair('b', 'Horn 2', 'Horn', 'p2'), '')).not.toHaveProperty('personId');
  });
});

describe('stand numbers', () => {
  it('accepts a whole number, or blank for none', () => {
    expect(parseStandNumber('3')).toEqual({ ok: true, value: 3 });
    expect(parseStandNumber('  ')).toEqual({ ok: true, value: undefined });
    expect(parseStandNumber('0')).toEqual({
      ok: false,
      message: 'Stand number must be 1 or more.',
    });
    expect(parseStandNumber('1.5')).toEqual({
      ok: false,
      message: 'Stand number must be 1 or more.',
    });
    expect(parseStandNumber('x')).toEqual({
      ok: false,
      message: 'Stand number must be 1 or more.',
    });
  });
});

describe('copy seating', () => {
  it('reproduces every chair of the fixture concert with its person and stand number', () => {
    const source = fixtureChairs('dummy-concert-1');
    expect(source.length).toBeGreaterThan(0);
    let n = 0;
    const result = copySeating(source, [], () => `new-${++n}`);
    if (!result.ok) throw new Error(result.message);
    expect(result.chairs).toHaveLength(source.length);
    const key = (c: { label: string; section: string; personId?: string; standNumber?: number }) =>
      JSON.stringify([c.label, c.section, c.personId ?? null, c.standNumber ?? null]);
    expect(result.chairs.map((c) => key(c.data)).sort()).toEqual(source.map((c) => key(c)).sort());
    expect(new Set(result.chairs.map((c) => c.id)).size).toBe(source.length);
    expect(result.chairs.every((c) => c.id.startsWith('new-'))).toBe(true);
  });

  it('keeps empty chairs empty', () => {
    const source = fixtureChairs('dummy-concert-2');
    expect(source.some((c) => !c.personId)).toBe(true);
    const result = copySeating(source, [], () => crypto.randomUUID());
    if (!result.ok) throw new Error(result.message);
    expect(result.chairs.filter((c) => !c.data.personId)).toHaveLength(
      source.filter((c) => !c.personId).length,
    );
  });

  it('refuses to copy into a concert that already has chairs, and from an empty one', () => {
    const source = fixtureChairs('dummy-concert-1');
    expect(copySeating(source, [chair('x', 'Horn 1', 'Horn')], () => 'n')).toEqual({
      ok: false,
      message: 'This concert already has chairs. Copy seating only into an empty concert.',
    });
    expect(copySeating([], [], () => 'n')).toEqual({
      ok: false,
      message: 'The other concert has no chairs to copy.',
    });
  });

  it('never puts one person in two chairs of the copy', () => {
    const source = fixtureChairs('dummy-concert-1');
    const result = copySeating(source, [], () => crypto.randomUUID());
    if (!result.ok) throw new Error(result.message);
    const ids = result.chairs.flatMap((c) => (c.data.personId ? [c.data.personId] : []));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('writableChair', () => {
  it('keeps only schema fields', () => {
    expect(
      writableChair({ id: 'a', label: 'Horn 1', section: 'Horn', updatedBy: 'x' } as ChairRow),
    ).toEqual({ label: 'Horn 1', section: 'Horn' });
  });
});
