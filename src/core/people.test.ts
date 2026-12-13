import {
  applyPersonEdit,
  filterPeople,
  instrumentsOf,
  newPersonFrom,
  sortPeople,
  writablePerson,
  type PersonRow,
} from './people';

const row = (id: string, over: Partial<PersonRow> = {}): PersonRow => ({
  id,
  firstName: 'Ann',
  lastName: 'Lee',
  displayName: 'Ann Lee',
  status: 'student',
  primaryInstrument: 'Violin',
  active: true,
  ...over,
});

const rows = [
  row('a', { displayName: 'Zed Cole', lastName: 'Cole', status: 'professional' }),
  row('b', { displayName: 'Amy Bell', lastName: 'Bell', primaryInstrument: 'Horn' }),
  row('c', {
    displayName: 'Cy Dunn',
    lastName: 'Dunn',
    secondaryInstrument: 'Horn',
    active: false,
  }),
];

describe('filterPeople', () => {
  it('shows only the chosen status', () => {
    const out = filterPeople(rows, {
      status: 'professional',
      instrument: '',
      includeInactive: true,
    });
    expect(out.map((r) => r.id)).toEqual(['a']);
  });
  it('matches the instrument as primary or secondary', () => {
    const out = filterPeople(rows, { status: '', instrument: 'Horn', includeInactive: true });
    expect(out.map((r) => r.id)).toEqual(['b', 'c']);
  });
  it('hides inactive people unless asked', () => {
    const out = filterPeople(rows, { status: '', instrument: '', includeInactive: false });
    expect(out.map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('sortPeople', () => {
  it('sorts by a column in either direction without changing the input', () => {
    const copy = [...rows];
    expect(sortPeople(rows, 'displayName', 'asc').map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(sortPeople(rows, 'displayName', 'desc').map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(rows).toEqual(copy);
  });
  it('ignores letter case', () => {
    const mixed = [row('x', { displayName: 'bob' }), row('y', { displayName: 'Alice' })];
    expect(sortPeople(mixed, 'displayName', 'asc').map((r) => r.id)).toEqual(['y', 'x']);
  });
});

describe('instrumentsOf', () => {
  it('lists each instrument once, sorted', () => {
    expect(instrumentsOf(rows)).toEqual(['Horn', 'Violin']);
  });
});

describe('applyPersonEdit', () => {
  it('changes a text field and trims it', () => {
    const r = applyPersonEdit(rows[0]!, 'primaryInstrument', '  Oboe ');
    expect(r).toMatchObject({ ok: true, person: { primaryInstrument: 'Oboe' } });
  });
  it('refuses an empty required field', () => {
    const r = applyPersonEdit(rows[0]!, 'lastName', '  ');
    expect(r.ok).toBe(false);
  });
  it('refuses a bad email and clears an empty one', () => {
    expect(applyPersonEdit(rows[0]!, 'email', 'nope').ok).toBe(false);
    const withEmail = { ...rows[0]!, email: 'a@example.com' };
    const r = applyPersonEdit(withEmail, 'email', '');
    expect(r.ok && r.person.email).toBeUndefined();
  });
  it('sets status and active', () => {
    expect(applyPersonEdit(rows[0]!, 'status', 'alumni')).toMatchObject({
      ok: true,
      person: { status: 'alumni' },
    });
    expect(applyPersonEdit(rows[0]!, 'status', 'janitor').ok).toBe(false);
    expect(applyPersonEdit(rows[0]!, 'active', false)).toMatchObject({
      ok: true,
      person: { active: false },
    });
  });
});

describe('newPersonFrom', () => {
  it('builds a display name from first and last', () => {
    const r = newPersonFrom({
      firstName: ' Ida ',
      lastName: 'Park',
      status: 'faculty',
      primaryInstrument: 'Cello',
    });
    expect(r).toMatchObject({
      ok: true,
      person: { displayName: 'Ida Park', active: true, status: 'faculty' },
    });
  });
  it('asks for what is missing', () => {
    const r = newPersonFrom({
      firstName: '',
      lastName: 'Park',
      status: 'faculty',
      primaryInstrument: 'Cello',
    });
    expect(r.ok).toBe(false);
  });
});

describe('writablePerson', () => {
  it('drops the id, the editor fields and empty optional fields', () => {
    const out = writablePerson({
      ...row('a'),
      email: undefined,
      secondaryInstrument: '',
      updatedBy: 'x@example.com',
      updatedAt: new Date(),
      lastHistoryId: 'h',
    } as PersonRow);
    expect(Object.keys(out).sort()).toEqual(
      ['active', 'displayName', 'firstName', 'lastName', 'primaryInstrument', 'status'].sort(),
    );
  });
});
