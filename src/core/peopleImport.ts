// Plans a spreadsheet import of people: which rows add, change, skip or fail. Pure; saving is in src/data.
import { PERSON_STATUSES, personSchema, type Person, type PersonStatus } from './schemas';
import type { PersonRow } from './people';
import type { SheetRows } from './spreadsheet';

export const IMPORT_FIELDS = [
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['displayName', 'Display name'],
  ['email', 'Email'],
  ['status', 'Status'],
  ['primaryInstrument', 'Primary instrument'],
  ['secondaryInstrument', 'Secondary instrument'],
  ['professionalDesignation', 'Professional designation'],
  ['active', 'Active'],
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number][0];
/** For each person field, the column index it reads from, or null for "not in the file". */
export type ImportMapping = Record<ImportField, number | null>;

export const EMPTY_MAPPING: ImportMapping = {
  firstName: null,
  lastName: null,
  displayName: null,
  email: null,
  status: null,
  primaryInstrument: null,
  secondaryInstrument: null,
  professionalDesignation: null,
  active: null,
};

const REQUIRED_FIELDS: readonly ImportField[] = [
  'firstName',
  'lastName',
  'status',
  'primaryInstrument',
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIASES: Record<ImportField, string[]> = {
  firstName: ['firstname', 'first', 'givenname'],
  lastName: ['lastname', 'last', 'surname', 'familyname'],
  displayName: ['displayname', 'fullname', 'name'],
  email: ['email', 'emailaddress'],
  status: ['status', 'type', 'category'],
  primaryInstrument: ['primaryinstrument', 'instrument', 'primary', 'section'],
  secondaryInstrument: [
    'secondaryinstrument',
    '2ndinstrument',
    'secondinstrument',
    'secondary',
    'doubling',
  ],
  professionalDesignation: ['professionaldesignation', 'designation', 'title'],
  active: ['active', 'isactive'],
};

/** Guesses a mapping from the header row. Exact header names win over loose ones. */
export function guessMapping(headers: readonly string[]): ImportMapping {
  const mapping = { ...EMPTY_MAPPING };
  const taken = new Set<number>();
  for (const [field] of IMPORT_FIELDS) {
    const index = headers.findIndex((h, i) => !taken.has(i) && ALIASES[field].includes(norm(h)));
    if (index >= 0) {
      mapping[field] = index;
      taken.add(index);
    }
  }
  return mapping;
}

/** Keeps a remembered mapping only if every column it names still exists in this file. */
export function mappingFits(mapping: ImportMapping, columnCount: number): boolean {
  return Object.values(mapping).every((v) => v === null || (v >= 0 && v < columnCount));
}

export type ImportAction = 'add' | 'change' | 'skip' | 'error';

export interface ImportItem {
  /** Spreadsheet row number, counting the header as row 1. */
  row: number;
  action: ImportAction;
  /** Name shown in the preview. */
  label: string;
  /** Existing record id for change and skip. */
  id?: string;
  /** The full record to save for add and change (also set for skip). Never set for errors. */
  person?: Person;
  /** Plain-language labels of the fields that change. */
  changes?: string[];
  message?: string;
}

export interface ImportSummary {
  add: number;
  change: number;
  skip: number;
  error: number;
}

export function importSummary(items: readonly ImportItem[]): ImportSummary {
  const s = { add: 0, change: 0, skip: 0, error: 0 };
  for (const i of items) s[i.action]++;
  return s;
}

const TRUE_WORDS = ['yes', 'y', 'true', '1', 'active'];
const FALSE_WORDS = ['no', 'n', 'false', '0', 'inactive'];

const nameKey = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`.trim().toLowerCase().replace(/\s+/g, ' ');

const LABELS = Object.fromEntries(IMPORT_FIELDS) as Record<ImportField, string>;

/** Cells may carry stray spaces; people often type "Violin " in Excel. */
const cellOf = (row: readonly string[], index: number | null) =>
  index === null ? '' : (row[index] ?? '').trim();

export function planPeopleImport(
  rows: SheetRows,
  mapping: ImportMapping,
  existing: readonly PersonRow[],
): ImportItem[] {
  const missing = REQUIRED_FIELDS.filter((f) => mapping[f] === null);
  if (missing.length > 0) {
    return [
      {
        row: 1,
        action: 'error',
        label: 'Column choices',
        message: `Choose a column for ${missing.map((f) => LABELS[f]).join(', ')}.`,
      },
    ];
  }

  const byEmail = new Map<string, PersonRow>();
  const byName = new Map<string, PersonRow>();
  for (const p of existing) {
    if (p.email) byEmail.set(p.email.toLowerCase(), p);
    if (!byName.has(nameKey(p))) byName.set(nameKey(p), p);
  }
  const seen = new Set<string>();

  return rows.slice(1).map((cells, i): ImportItem => {
    const row = i + 2;
    const get = (f: ImportField) => cellOf(cells, mapping[f]);
    const first = get('firstName');
    const last = get('lastName');
    const label = `${first} ${last}`.trim() || `Row ${row}`;
    const fail = (message: string): ImportItem => ({ row, action: 'error', label, message });

    if (!first) return fail('First name is empty.');
    if (!last) return fail('Last name is empty.');
    const statusText = get('status');
    const status = PERSON_STATUSES.find((s) => s === statusText.toLowerCase());
    if (!status) {
      return fail(
        statusText === ''
          ? 'Status is empty.'
          : `Unknown status "${statusText}". Use ${PERSON_STATUSES.join(', ')}.`,
      );
    }
    const instrument = get('primaryInstrument');
    if (!instrument) return fail('Primary instrument is empty.');
    const email = get('email').toLowerCase();
    let active: boolean | undefined;
    const activeText = get('active').toLowerCase();
    if (activeText !== '') {
      if (TRUE_WORDS.includes(activeText)) active = true;
      else if (FALSE_WORDS.includes(activeText)) active = false;
      else return fail(`Active must be Yes or No, not "${get('active')}".`);
    }

    const match =
      (email ? byEmail.get(email) : undefined) ??
      byName.get(nameKey({ firstName: first, lastName: last }));

    const incoming: Partial<Record<ImportField, string>> = {
      firstName: first,
      lastName: last,
      displayName:
        get('displayName') ||
        (match?.displayName && mapping.displayName === null
          ? match.displayName
          : `${first} ${last}`),
      email,
      primaryInstrument: instrument,
      secondaryInstrument: get('secondaryInstrument'),
      professionalDesignation: get('professionalDesignation'),
    };
    const base: Person = match ?? ({ ...incoming, status, active: true } as Person);
    const person: Person = {
      ...base,
      status: status as PersonStatus,
      active: active ?? base.active,
    };
    for (const [field, value] of Object.entries(incoming) as [ImportField, string][]) {
      // A blank cell never erases what is stored.
      if (value !== '') (person as Record<string, unknown>)[field] = value;
    }
    if (!match && email === '') delete person.email;

    const parsed = personSchema.safeParse(
      Object.fromEntries(Object.entries(person).filter(([, v]) => v !== undefined && v !== '')),
    );
    if (!parsed.success) {
      return fail(
        parsed.error.issues.some((x) => x.path[0] === 'email')
          ? `"${email}" is not a valid email address.`
          : 'This row has a value that is not allowed.',
      );
    }

    const key = email || nameKey(person);
    const dupKey = `${match?.id ?? key}`;
    if (seen.has(dupKey) || (email && seen.has(`n:${nameKey(person)}`))) {
      return { row, action: 'skip', label, message: 'Repeated earlier in this file.' };
    }
    seen.add(dupKey);
    seen.add(`n:${nameKey(person)}`);

    if (!match) return { row, action: 'add', label, person };
    const changes = (Object.keys(LABELS) as ImportField[]).filter(
      (f) => (match[f as keyof Person] ?? '') !== (person[f as keyof Person] ?? ''),
    );
    if (changes.length === 0) return { row, action: 'skip', label, id: match.id, person };
    return {
      row,
      action: 'change',
      label,
      id: match.id,
      person,
      changes: changes.map((f) => LABELS[f]),
    };
  });
}

/** The remembered form of a mapping: header names, so it still fits a file whose columns moved. */
export type SavedMapping = Partial<Record<ImportField, string>>;

export function saveableMapping(mapping: ImportMapping, headers: readonly string[]): SavedMapping {
  const out: SavedMapping = {};
  for (const [field] of IMPORT_FIELDS) {
    const index = mapping[field];
    if (index !== null && headers[index] !== undefined) out[field] = headers[index];
  }
  return out;
}

/** Applies a remembered mapping to a new file's headers; fields it cannot find fall back to the guess. */
export function restoreMapping(
  saved: SavedMapping | null,
  headers: readonly string[],
): ImportMapping {
  const guess = guessMapping(headers);
  if (!saved) return guess;
  const mapping = { ...guess };
  for (const [field] of IMPORT_FIELDS) {
    const name = saved[field];
    if (name === undefined) continue;
    const index = headers.findIndex((h) => h.trim().toLowerCase() === name.trim().toLowerCase());
    if (index >= 0) mapping[field] = index;
  }
  return mapping;
}
