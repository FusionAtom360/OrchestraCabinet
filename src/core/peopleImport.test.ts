import { describe, expect, it } from 'vitest';
import { buildPeople } from '../../fixtures/dummy';
import { readSpreadsheet } from './spreadsheet';
import { buildXlsx } from './xlsx.testkit';
import {
  guessMapping,
  importSummary,
  restoreMapping,
  saveableMapping,
  planPeopleImport,
  type ImportMapping,
} from './peopleImport';
import type { PersonRow } from './people';

const HEADERS = ['First', 'Last', 'E-mail', 'Status', 'Instrument', '2nd instrument', 'Active'];
const mapping: ImportMapping = guessMapping(HEADERS);

function sheetFromDummy() {
  const people = buildPeople();
  return [
    HEADERS,
    ...people.map((p) => [
      p.data.firstName,
      p.data.lastName,
      p.data.email ?? '',
      p.data.status[0]!.toUpperCase() + p.data.status.slice(1),
      p.data.primaryInstrument,
      p.data.secondaryInstrument ?? '',
      p.data.active ? 'Yes' : 'No',
    ]),
  ];
}

describe('guessMapping', () => {
  it('matches common header spellings, ignoring case and punctuation', () => {
    expect(mapping).toMatchObject({
      firstName: 0,
      lastName: 1,
      email: 2,
      status: 3,
      primaryInstrument: 4,
      secondaryInstrument: 5,
      active: 6,
    });
    expect(guessMapping(['Foo']).firstName).toBeNull();
  });
});

describe('planPeopleImport', () => {
  it('adds every person from a generated .xlsx of the dummy fixture', () => {
    const rows = readSpreadsheet('Orchestra_List.xlsx', buildXlsx(sheetFromDummy()));
    const plan = planPeopleImport(rows, mapping, []);
    const s = importSummary(plan);
    expect(s).toEqual({ add: 60, change: 0, skip: 0, error: 0 });
    const ada = plan.find((p) => p.person?.email === buildPeople()[0]!.data.email);
    expect(ada?.person?.displayName).toBe(
      `${buildPeople()[0]!.data.firstName} ${buildPeople()[0]!.data.lastName}`,
    );
  });

  it('importing the same file twice creates no duplicates', () => {
    const rows = readSpreadsheet('x.xlsx', buildXlsx(sheetFromDummy()));
    const first = planPeopleImport(rows, mapping, []);
    const stored: PersonRow[] = first.flatMap((p, i) =>
      p.action === 'add' && p.person ? [{ ...p.person, id: `id${i}` }] : [],
    );
    const second = importSummary(planPeopleImport(rows, mapping, stored));
    expect(second).toEqual({ add: 0, change: 0, skip: 60, error: 0 });
  });

  it('matches by email first, then by name, and reports a change', () => {
    const existing: PersonRow[] = [
      {
        id: 'a',
        firstName: 'Ada',
        lastName: 'Lovelace',
        displayName: 'Ada Lovelace',
        email: 'ada@example.com',
        status: 'student',
        primaryInstrument: 'Violin',
        active: true,
      },
      {
        id: 'b',
        firstName: 'Bo',
        lastName: 'Ng',
        displayName: 'Bo Ng',
        status: 'student',
        primaryInstrument: 'Oboe',
        active: true,
      },
    ];
    const rows = [
      HEADERS,
      ['Adeline', 'Lovelace', 'ADA@example.com', 'alumni', 'Violin', '', ''],
      ['bo', 'ng', 'bo@example.com', 'student', 'Oboe', '', ''],
    ];
    const plan = planPeopleImport(rows, mapping, existing);
    expect(plan.map((p) => [p.action, p.id])).toEqual([
      ['change', 'a'],
      ['change', 'b'],
    ]);
    expect(plan[0]?.person).toMatchObject({ firstName: 'Adeline', status: 'alumni' });
    expect(plan[0]?.changes).toEqual(expect.arrayContaining(['First name', 'Status']));
    expect(plan[1]?.person?.email).toBe('bo@example.com');
  });

  it('shows a row with an unknown status as an error and never saves it', () => {
    const rows = [HEADERS, ['Cy', 'Dee', '', 'Wizard', 'Flute', '', '']];
    const [item] = planPeopleImport(rows, mapping, []);
    expect(item).toMatchObject({ action: 'error', row: 2 });
    expect(item?.message).toMatch(/Wizard/);
    expect(item?.person).toBeUndefined();
  });

  it('reports other bad rows and skips repeats inside the file', () => {
    const rows = [
      HEADERS,
      ['', 'Only', '', 'student', 'Flute', '', ''],
      ['Eve', 'Fox', 'not-an-email', 'student', 'Flute', '', ''],
      ['Gus', 'Hall', 'gus@example.com', 'faculty', 'Cello', '', ''],
      ['Gus', 'Hall', 'gus@example.com', 'faculty', 'Cello', '', ''],
    ];
    const plan = planPeopleImport(rows, mapping, []);
    expect(plan.map((p) => p.action)).toEqual(['error', 'error', 'add', 'skip']);
    expect(plan[0]?.message).toMatch(/first name/i);
    expect(plan[1]?.message).toMatch(/email/i);
  });

  it('keeps stored values when a mapped cell is blank and treats No as inactive', () => {
    const existing: PersonRow[] = [
      {
        id: 'a',
        firstName: 'Ada',
        lastName: 'L',
        displayName: 'Ada L',
        email: 'ada@example.com',
        status: 'student',
        primaryInstrument: 'Violin',
        secondaryInstrument: 'Viola',
        active: true,
      },
    ];
    const rows = [HEADERS, ['Ada', 'L', 'ada@example.com', 'student', 'Violin', '', 'No']];
    const [item] = planPeopleImport(rows, mapping, existing);
    expect(item?.action).toBe('change');
    expect(item?.person).toMatchObject({ secondaryInstrument: 'Viola', active: false });
  });

  it('refuses a mapping without the required fields', () => {
    const plan = planPeopleImport([['a'], ['b']], guessMapping(['a']), []);
    expect(plan[0]?.action).toBe('error');
  });
});

describe('remembered mapping', () => {
  it('follows header names when the columns move', () => {
    const headers = ['Surname', 'Given', 'Section', 'Kind'];
    const m: ImportMapping = {
      ...guessMapping([]),
      lastName: 0,
      firstName: 1,
      primaryInstrument: 2,
      status: 3,
    };
    const saved = saveableMapping(m, headers);
    expect(saved).toEqual({
      lastName: 'Surname',
      firstName: 'Given',
      primaryInstrument: 'Section',
      status: 'Kind',
    });
    const moved = restoreMapping(saved, ['Kind', 'Section', 'Given', 'Surname']);
    expect(moved).toMatchObject({ lastName: 3, firstName: 2, primaryInstrument: 1, status: 0 });
    expect(restoreMapping(null, ['First', 'Last']).firstName).toBe(0);
  });
});
