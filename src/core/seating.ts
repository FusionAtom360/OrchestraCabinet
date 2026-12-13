import type { Chair, Person } from './schemas';

export type ChairRow = Chair & { id: string };

/** Section order on screen: strings, woodwinds, brass, then percussion; others follow, A to Z. */
export const SECTION_ORDER = [
  'Violin I',
  'Violin II',
  'Viola',
  'Cello',
  'Bass',
  'Piccolo',
  'Flute',
  'Oboe',
  'English Horn',
  'Clarinet',
  'Bass Clarinet',
  'Bassoon',
  'Contrabassoon',
  'Horn',
  'Trumpet',
  'Trombone',
  'Bass Trombone',
  'Tuba',
  'Timpani',
  'Percussion',
  'Harp',
  'Piano',
] as const;

/** Strings sit two to a stand, so they carry stand numbers. Basses do not. */
export const STAND_SECTIONS = ['Violin I', 'Violin II', 'Viola', 'Cello'] as const;

const rank = (section: string) => {
  const i = (SECTION_ORDER as readonly string[]).indexOf(section);
  return i === -1 ? SECTION_ORDER.length : i;
};

const bySection = (a: string, b: string) =>
  rank(a) - rank(b) || a.localeCompare(b, 'en', { sensitivity: 'base' });

/** The ordinal is the number at the end of the label ("Horn 3" is 3). */
export function chairOrdinal(chair: Pick<Chair, 'label'>): number {
  const match = /(\d+)\s*$/.exec(chair.label);
  return match ? Number(match[1]) : 0;
}

export function sectionsOf(chairs: readonly Chair[]): string[] {
  return [...new Set(chairs.map((c) => c.section))].sort(bySection);
}

export function sortChairs<T extends Chair>(chairs: readonly T[]): T[] {
  return [...chairs].sort(
    (a, b) =>
      bySection(a.section, b.section) ||
      chairOrdinal(a) - chairOrdinal(b) ||
      a.label.localeCompare(b.label, 'en'),
  );
}

/** The next chair in a section: ordinal one past the highest, a stand number for strings. */
export function newChair(chairs: readonly Chair[], section: string): Chair {
  const name = section.trim();
  const ordinal =
    Math.max(0, ...chairs.filter((c) => c.section === name).map((c) => chairOrdinal(c))) + 1;
  const chair: Chair = { label: `${name} ${ordinal}`, section: name };
  if ((STAND_SECTIONS as readonly string[]).includes(name)) {
    chair.standNumber = Math.ceil(ordinal / 2);
  }
  return chair;
}

export type SeatKind = 'student' | 'professional' | 'empty';

/** Student chairs are held by students; any other player counts as professional. */
export function seatKind(person: Pick<Person, 'status'> | undefined): SeatKind {
  if (!person) return 'empty';
  return person.status === 'student' ? 'student' : 'professional';
}

/** A plain message when this person cannot take this chair, else null. */
export function seatBlocker(
  chairs: readonly ChairRow[],
  chairId: string,
  personId: string,
): string | null {
  if (personId === '') return null;
  const other = chairs.find((c) => c.id !== chairId && c.personId === personId);
  return other ? `That person already sits in ${other.label}.` : null;
}

/** The chair with a person seated, or with nobody when personId is empty. */
export function assignPerson<T extends Chair>(chair: T, personId: string): T {
  const next = { ...chair };
  if (personId === '') delete next.personId;
  else next.personId = personId;
  return next;
}

export type StandResult = { ok: true; value: number | undefined } | { ok: false; message: string };

export function parseStandNumber(text: string): StandResult {
  const t = text.trim();
  if (t === '') return { ok: true, value: undefined };
  const n = Number(t);
  if (!/^\d+$/.test(t) || !Number.isInteger(n) || n < 1) {
    return { ok: false, message: 'Stand number must be 1 or more.' };
  }
  return { ok: true, value: n };
}

export function withStandNumber<T extends Chair>(chair: T, value: number | undefined): T {
  const next = { ...chair };
  if (value === undefined) delete next.standNumber;
  else next.standNumber = value;
  return next;
}

/** The record to store: only schema fields, no id, no editor fields. */
export function writableChair(chair: Chair): Chair {
  const out: Chair = { label: chair.label, section: chair.section };
  if (chair.personId) out.personId = chair.personId;
  if (chair.standNumber !== undefined) out.standNumber = chair.standNumber;
  return out;
}

export type CopyResult =
  { ok: true; chairs: { id: string; data: Chair }[] } | { ok: false; message: string };

/**
 * Every chair of another concert, with its person and stand number, under new ids. Copying
 * into a concert that already has chairs is refused so no chair or person appears twice.
 */
export function copySeating(
  source: readonly ChairRow[],
  existing: readonly Chair[],
  newId: () => string,
): CopyResult {
  if (existing.length > 0) {
    return {
      ok: false,
      message: 'This concert already has chairs. Copy seating only into an empty concert.',
    };
  }
  if (source.length === 0)
    return { ok: false, message: 'The other concert has no chairs to copy.' };
  return {
    ok: true,
    chairs: sortChairs(source).map((c) => ({ id: newId(), data: writableChair(c) })),
  };
}
