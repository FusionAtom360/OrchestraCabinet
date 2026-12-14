import { buildChairs } from '../../fixtures/dummy';
import { hiringNeeds } from './hiringNeeds';
import type { ChairRow } from './seating';

const chair = (id: string, section: string, n: number, personId?: string): ChairRow => ({
  id,
  label: `${section} ${n}`,
  section,
  ...(personId ? { personId } : {}),
});

const full: ChairRow[] = [
  chair('h1', 'Horn', 1, 'p1'),
  chair('h2', 'Horn', 2, 'p2'),
  chair('h3', 'Horn', 3, 'p3'),
  chair('v1', 'Violin I', 1, 'p4'),
  chair('v2', 'Violin I', 2, 'p5'),
];

describe('hiringNeeds', () => {
  it('lists nothing when every chair has a person', () => {
    expect(hiringNeeds(full)).toEqual({ total: 0, sections: [] });
  });

  it('lists exactly the emptied chairs, by section in orchestra order', () => {
    const emptied = full.map((c) =>
      c.id === 'h2' || c.id === 'v2' ? chair(c.id, c.section, 2) : c,
    );
    const result = hiringNeeds(emptied);
    expect(result.total).toBe(2);
    expect(result.sections.map((s) => [s.section, s.chairs.map((c) => c.label)])).toEqual([
      ['Violin I', ['Violin I 2']],
      ['Horn', ['Horn 2']],
    ]);
  });

  it('counts empty chairs per section against the section size, in chair order', () => {
    const chairs = [chair('h3', 'Horn', 3), chair('h1', 'Horn', 1), chair('h2', 'Horn', 2, 'p')];
    const [horn] = hiringNeeds(chairs).sections;
    expect(horn).toMatchObject({ section: 'Horn', open: 2, size: 3 });
    expect(horn!.chairs.map((c) => c.label)).toEqual(['Horn 1', 'Horn 3']);
  });

  it('treats an empty-string person as empty and ignores input order', () => {
    const a = hiringNeeds([chair('x', 'Tuba', 1, ''), ...full]);
    const b = hiringNeeds([...full, chair('x', 'Tuba', 1)].reverse());
    expect(a).toEqual(b);
    expect(a.total).toBe(1);
  });

  it('on the fixture concert, emptying two chairs lists exactly those two', () => {
    const chairs = buildChairs()
      .filter((c) => c.concertId === 'dummy-concert-1')
      .map((c) => ({ ...c.data, id: c.id }));
    expect(hiringNeeds(chairs).total).toBe(0);
    const horn = chairs.find((c) => c.section === 'Horn')!;
    const violin = chairs.find((c) => c.section === 'Violin I')!;
    const emptied = chairs.map((c) => {
      if (c.id !== horn.id && c.id !== violin.id) return c;
      const rest: Record<string, unknown> = { ...c };
      delete rest.personId;
      return rest as typeof c;
    });
    const result = hiringNeeds(emptied);
    expect(result.total).toBe(2);
    expect(result.sections.flatMap((s) => s.chairs.map((c) => c.id)).sort()).toEqual(
      [horn.id, violin.id].sort(),
    );
  });
});
