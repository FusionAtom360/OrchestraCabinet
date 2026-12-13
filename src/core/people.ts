import { PERSON_STATUSES, personSchema, type Person, type PersonStatus } from './schemas';

export type PersonRow = Person & { id: string };

export interface PeopleFilter {
  status: PersonStatus | '';
  instrument: string;
  includeInactive: boolean;
}

export type PersonColumn =
  | 'displayName'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'status'
  | 'primaryInstrument'
  | 'secondaryInstrument'
  | 'professionalDesignation'
  | 'active';

export type EditResult = { ok: true; person: Person } | { ok: false; message: string };

export function filterPeople(rows: readonly PersonRow[], f: PeopleFilter): PersonRow[] {
  return rows.filter(
    (r) =>
      (f.includeInactive || r.active) &&
      (f.status === '' || r.status === f.status) &&
      (f.instrument === '' ||
        r.primaryInstrument === f.instrument ||
        r.secondaryInstrument === f.instrument),
  );
}

const textOf = (r: PersonRow, key: PersonColumn) => String(r[key] ?? '');

export function sortPeople(
  rows: readonly PersonRow[],
  key: PersonColumn,
  direction: 'asc' | 'desc',
): PersonRow[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort(
    (a, b) =>
      sign * textOf(a, key).localeCompare(textOf(b, key), 'en', { sensitivity: 'base' }) ||
      a.displayName.localeCompare(b.displayName, 'en', { sensitivity: 'base' }),
  );
}

export function instrumentsOf(rows: readonly PersonRow[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    set.add(r.primaryInstrument);
    if (r.secondaryInstrument) set.add(r.secondaryInstrument);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

const REQUIRED: Partial<Record<PersonColumn, string>> = {
  firstName: 'First name',
  lastName: 'Last name',
  displayName: 'Display name',
  primaryInstrument: 'Instrument',
};

/** Returns the person with one cell changed, or a plain message saying why it cannot be. */
export function applyPersonEdit(
  person: Person,
  field: PersonColumn,
  value: string | boolean,
): EditResult {
  if (field === 'active') return { ok: true, person: { ...person, active: value === true } };
  const text = String(value).trim();
  const label = REQUIRED[field];
  if (label && !text) return { ok: false, message: `${label} cannot be empty.` };
  if (field === 'status') {
    if (!(PERSON_STATUSES as readonly string[]).includes(text)) {
      return { ok: false, message: 'Choose a status from the list.' };
    }
    return { ok: true, person: { ...person, status: text as PersonStatus } };
  }
  const next: Person = { ...person, [field]: text === '' ? undefined : text };
  const parsed = personSchema.safeParse(writablePerson(next));
  if (!parsed.success) {
    return {
      ok: false,
      message: field === 'email' ? 'Enter a valid email address.' : 'That value is not allowed.',
    };
  }
  return { ok: true, person: next };
}

export interface NewPersonInput {
  firstName: string;
  lastName: string;
  status: PersonStatus;
  primaryInstrument: string;
}

export function newPersonFrom(input: NewPersonInput): EditResult {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const primaryInstrument = input.primaryInstrument.trim();
  if (!firstName || !lastName) return { ok: false, message: 'Enter a first and last name.' };
  if (!primaryInstrument) return { ok: false, message: 'Enter an instrument.' };
  return {
    ok: true,
    person: {
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`,
      status: input.status,
      primaryInstrument,
      active: true,
    },
  };
}

/** The record to store: only schema fields, no id, no editor fields, no empty optionals. */
export function writablePerson(person: Person): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(personSchema.shape) as (keyof Person)[]) {
    const v = person[key];
    if (v !== undefined && v !== '') out[key] = v;
  }
  return out;
}
