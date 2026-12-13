import { partSchema, pieceSchema, type Part, type Piece } from './schemas';

// Pure helpers for the Library screen: pasted part rows, the piece form and the composer filter.

export interface PartRowError {
  line: number;
  message: string;
}

export interface ParsedParts {
  parts: Part[];
  errors: PartRowError[];
}

/**
 * Reads pasted rows of `name<TAB>link<TAB>pages`. The link and page count may be left out.
 * One bad row rejects the whole paste, so nothing is half saved.
 */
export function parsePartRows(text: string, existingNames: readonly string[]): ParsedParts {
  const errors: PartRowError[] = [];
  const parts: Part[] = [];
  const seen = new Set(existingNames.map((n) => n.toLowerCase()));
  const pasted = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    if (raw.trim() === '') return;
    const line = index + 1;
    const [rawName = '', rawLink = '', rawPages = ''] = raw.split('\t').map((c) => c.trim());
    const fail = (message: string) => errors.push({ line, message });
    if (rawName === '') return fail('Enter a part name.');
    const key = rawName.toLowerCase();
    if (pasted.has(key)) return fail(`"${rawName}" appears more than once.`);
    pasted.add(key);
    if (seen.has(key)) return fail(`"${rawName}" is already a part of this piece.`);
    const part: Record<string, unknown> = { name: rawName };
    const number = /\s(\d+)$/.exec(rawName)?.[1];
    if (number) part.number = Number(number);
    if (rawLink !== '') {
      if (!/^https:\/\/\S+$/i.test(rawLink)) return fail('The link must start with https://.');
      part.oneDriveLink = rawLink;
    }
    if (rawPages !== '') {
      if (!/^\d+$/.test(rawPages) || Number(rawPages) < 1) {
        return fail('The page count must be a whole number of 1 or more.');
      }
      part.pageCount = Number(rawPages);
    }
    const parsed = partSchema.safeParse(part);
    if (!parsed.success) return fail('This row is not a valid part.');
    parts.push(parsed.data);
  });
  return errors.length > 0 ? { parts: [], errors } : { parts, errors };
}

/** "12:30", "1:02:03" or plain minutes ("15") to seconds; null when it does not read as a time. */
export function parseDuration(text: string): number | null {
  const value = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(value)) return null;
  const nums = value.split(':').map(Number);
  if (nums.length === 1) return nums[0]! > 0 ? nums[0]! * 60 : null;
  if (nums.slice(1).some((n) => n > 59)) return null;
  const seconds =
    nums.length === 2 ? nums[0]! * 60 + nums[1]! : nums[0]! * 3600 + nums[1]! * 60 + nums[2]!;
  return seconds > 0 ? seconds : null;
}

export function durationText(seconds: number | undefined): string {
  if (seconds === undefined) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export interface PieceForm {
  title: string;
  composer: string;
  composerBirthYear: string;
  composerDeathYear: string;
  arranger: string;
  yearComposed: string;
  duration: string;
  instrumentation: string;
}

export const EMPTY_PIECE_FORM: PieceForm = {
  title: '',
  composer: '',
  composerBirthYear: '',
  composerDeathYear: '',
  arranger: '',
  yearComposed: '',
  duration: '',
  instrumentation: '',
};

export function formFromPiece(piece: Piece): PieceForm {
  return {
    title: piece.title,
    composer: piece.composer,
    composerBirthYear: piece.composerBirthYear?.toString() ?? '',
    composerDeathYear: piece.composerDeathYear?.toString() ?? '',
    arranger: piece.arranger ?? '',
    yearComposed: piece.yearComposed?.toString() ?? '',
    duration: durationText(piece.durationSeconds),
    instrumentation: piece.instrumentation ?? '',
  };
}

export type PieceResult = { ok: true; data: Piece } | { ok: false; errors: string[] };

/** Checks the form and builds the stored record; empty optional fields are left out. */
export function pieceFromForm(form: PieceForm, availableParts: string[]): PieceResult {
  const errors: string[] = [];
  const yearField = (value: string, label: string): number | undefined => {
    const v = value.trim();
    if (v === '') return undefined;
    if (!/^\d{1,4}$/.test(v) || Number(v) > 3000) {
      errors.push(`The ${label} must be a whole year.`);
      return undefined;
    }
    return Number(v);
  };
  if (form.title.trim() === '') errors.push('Enter a title.');
  if (form.composer.trim() === '') errors.push('Enter a composer.');
  const composerBirthYear = yearField(form.composerBirthYear, 'composer birth year');
  const composerDeathYear = yearField(form.composerDeathYear, 'composer death year');
  const yearComposed = yearField(form.yearComposed, 'year composed');
  let durationSeconds: number | undefined;
  if (form.duration.trim() !== '') {
    const seconds = parseDuration(form.duration);
    if (seconds === null) errors.push('The duration must look like 12:30 (minutes and seconds).');
    else durationSeconds = seconds;
  }
  if (errors.length > 0) return { ok: false, errors };
  const arranger = form.arranger.trim();
  const instrumentation = form.instrumentation.trim();
  const parsed = pieceSchema.safeParse({
    title: form.title,
    composer: form.composer,
    ...(composerBirthYear !== undefined ? { composerBirthYear } : {}),
    ...(composerDeathYear !== undefined ? { composerDeathYear } : {}),
    ...(arranger ? { arranger } : {}),
    ...(yearComposed !== undefined ? { yearComposed } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    ...(instrumentation ? { instrumentation } : {}),
    availableParts,
  });
  if (!parsed.success) return { ok: false, errors: ['This piece is not valid.'] };
  return { ok: true, data: parsed.data };
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Pieces whose composer contains the text, ignoring case and accents. Blank keeps all. */
export function filterPiecesByComposer<T extends { composer: string }>(
  pieces: readonly T[],
  text: string,
): T[] {
  const needle = plain(text.trim());
  return needle === '' ? [...pieces] : pieces.filter((p) => plain(p.composer).includes(needle));
}

/** Parts that have no OneDrive link yet. */
export function partsMissingLink<T extends { oneDriveLink?: string | undefined }>(
  parts: readonly T[],
): T[] {
  return parts.filter((p) => !p.oneDriveLink);
}
