// Pure helpers for the Edit history screen: field-level diffs, plain-words values, Pacific time
// and the record that a revert writes back. No Firebase and no DOM.

type Fields = { [field: string]: unknown };

// Stamped on every logged write by writeWithHistory; they describe the write, not the record.
export const EDITOR_FIELDS = ['updatedBy', 'updatedAt', 'lastHistoryId'] as const;

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

function withoutEditorFields(record: Fields | null): Fields {
  const fields: Fields = {};
  for (const [name, value] of Object.entries(record ?? {})) {
    if (!(EDITOR_FIELDS as readonly string[]).includes(name)) fields[name] = value;
  }
  return fields;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const left = Object.entries(a);
    const right = b as Fields;
    return (
      left.length === Object.keys(right).length &&
      left.every(([name, value]) => name in right && sameValue(value, right[name]))
    );
  }
  return a === b;
}

/** The fields that differ between two versions of a record, in name order. */
export function diffRecords(previous: Fields | null, next: Fields | null): FieldChange[] {
  const before = withoutEditorFields(previous);
  const after = withoutEditorFields(next);
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return names
    .filter((field) => !sameValue(before[field], after[field]))
    .map((field) => ({ field, before: before[field], after: after[field] }));
}

const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** A moment in America/Los_Angeles, for example "Dec 11, 2026, 12:30 PM". */
export function formatHistoryTime(date: Date): string {
  return pacific.format(date);
}

/** A field value in plain words. */
export function formatValue(value: unknown): string {
  if (value === undefined || value === null) return '(none)';
  if (value instanceof Date) return formatHistoryTime(value);
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (Array.isArray(value)) return value.map(formatValue).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const NAME_FIELDS = ['displayName', 'title', 'name', 'label'] as const;

/** A readable name for the record a change touched: its name if it has one, else its id. */
export function recordLabel(
  previous: Fields | null,
  next: Fields | null,
  recordId: string,
): string {
  for (const record of [next, previous]) {
    for (const field of NAME_FIELDS) {
      const value = record?.[field];
      if (typeof value === 'string' && value !== '') return value;
    }
  }
  return recordId;
}

/**
 * What a revert writes: the version the change replaced, without its editor fields (the write
 * stamps new ones), or null when the change created the record and reverting removes it.
 */
export function revertChange(entry: {
  previous: Fields | null;
  next: Fields | null;
}): Fields | null {
  return entry.previous === null ? null : withoutEditorFields(entry.previous);
}
