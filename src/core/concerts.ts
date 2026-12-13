import { pacificInputs, parsePacificInput } from './calendar';
import { concertSchema, type Concert } from './schemas';

// Concert helpers (T-204). Dates typed and shown are America/Los_Angeles; stored dates are
// instants. Nothing here touches Firebase or the DOM.

export type ConcertItem = Concert & { id: string };

const whenFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

/** "Sat, Dec 5, 2026, 7:30 PM PST": Pacific wall-clock time with the zone name. */
export function formatConcertWhen(date: Date): string {
  const p: Record<string, string> = {};
  for (const part of whenFormat.formatToParts(date)) p[part.type] = part.value;
  return `${p.weekday}, ${p.month} ${p.day}, ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod} ${p.timeZoneName}`;
}

// ---- program order -------------------------------------------------------------------------

export type ProgramItem = { kind: 'piece'; pieceId: string } | { kind: 'intermission' };

/** The program as one list: the pieces in order with the intermission marker among them. */
export function programItems(
  programOrder: readonly string[],
  intermissionAfter: number | null | undefined,
): ProgramItem[] {
  const items: ProgramItem[] = programOrder.map((pieceId) => ({ kind: 'piece', pieceId }));
  if (intermissionAfter === null || intermissionAfter === undefined) return items;
  items.splice(Math.min(intermissionAfter, items.length), 0, { kind: 'intermission' });
  return items;
}

/** Back to what the concert record stores. */
export function programFromItems(items: readonly ProgramItem[]): {
  programOrder: string[];
  intermissionAfter: number | null;
} {
  const programOrder: string[] = [];
  let intermissionAfter: number | null = null;
  for (const item of items) {
    if (item.kind === 'piece') programOrder.push(item.pieceId);
    else intermissionAfter = programOrder.length;
  }
  return { programOrder, intermissionAfter };
}

/** Moves the item at `from` to index `to`. Returns the same array for a move that does nothing. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < items.length;
  if (!inRange(from) || !inRange(to) || from === to) return items as T[];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as T);
  return next;
}

// ---- the concert form ----------------------------------------------------------------------

export interface DateTimeText {
  date: string;
  time: string;
}
export interface DeadlineText extends DateTimeText {
  label: string;
}
export interface ConcertForm {
  title: string;
  semester: string;
  date: string;
  time: string;
  venue: string;
  dressDate: string;
  dressTime: string;
  rehearsals: DateTimeText[];
  deadlines: DeadlineText[];
  programText: string;
}

export const EMPTY_CONCERT_FORM: ConcertForm = {
  title: '',
  semester: '',
  date: '',
  time: '',
  venue: '',
  dressDate: '',
  dressTime: '',
  rehearsals: [],
  deadlines: [],
  programText: '',
};

export function formFromConcert(concert: Concert): ConcertForm {
  const when = pacificInputs(concert.startsAt);
  const dress = concert.dressRehearsalDate ? pacificInputs(concert.dressRehearsalDate) : null;
  return {
    title: concert.title,
    semester: concert.semester,
    date: when.date,
    time: when.time,
    venue: concert.venue,
    dressDate: dress?.date ?? '',
    dressTime: dress?.time ?? '',
    rehearsals: concert.rehearsalDates.map(pacificInputs),
    deadlines: concert.deadlines.map((d) => ({ label: d.label, ...pacificInputs(d.date) })),
    programText: concert.programText ?? '',
  };
}

export type ConcertResult = { ok: true; data: Concert } | { ok: false; errors: string[] };

const DATE_HELP = 'for example 2026-12-05 and 19:30';

/** Validates the form. The program (order and intermission) is kept as it is. */
export function concertFromForm(
  form: ConcertForm,
  program: { programOrder: readonly string[]; intermissionAfter: number | null },
): ConcertResult {
  const errors: string[] = [];
  const title = form.title.trim();
  const semester = form.semester.trim();
  const venue = form.venue.trim();
  if (!title) errors.push('Title is required.');
  if (!semester) errors.push('Semester is required.');
  if (!venue) errors.push('Venue is required.');
  const startsAt = parsePacificInput(form.date, form.time);
  if (!startsAt) {
    errors.push(`Concert date and time must be filled in (${DATE_HELP}).`);
  }

  const rehearsalDates: Date[] = [];
  form.rehearsals.forEach((r, i) => {
    const d = parsePacificInput(r.date, r.time);
    if (d) rehearsalDates.push(d);
    else errors.push(`Rehearsal ${i + 1} needs both a date and a time.`);
  });

  const deadlines: { label: string; date: Date }[] = [];
  form.deadlines.forEach((x, i) => {
    const d = parsePacificInput(x.date, x.time);
    if (d && x.label.trim()) deadlines.push({ label: x.label.trim(), date: d });
    else errors.push(`Deadline ${i + 1} needs a label, a date and a time.`);
  });

  let dress: Date | null = null;
  if (form.dressDate || form.dressTime) {
    dress = parsePacificInput(form.dressDate, form.dressTime);
    if (!dress) errors.push('The dress rehearsal needs both a date and a time, or neither.');
  }
  if (errors.length > 0 || !startsAt) return { ok: false, errors };

  const candidate: { [field: string]: unknown } = {
    title,
    semester,
    startsAt,
    venue,
    rehearsalDates,
    deadlines,
    programOrder: [...program.programOrder],
    intermissionAfter: program.intermissionAfter,
  };
  if (dress) candidate.dressRehearsalDate = dress;
  if (form.programText.trim()) candidate.programText = form.programText.trim();
  const parsed = concertSchema.safeParse(candidate);
  if (!parsed.success) return { ok: false, errors: ['Check the concert details and try again.'] };
  return { ok: true, data: parsed.data };
}
