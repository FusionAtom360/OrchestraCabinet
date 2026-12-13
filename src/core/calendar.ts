import type { CalendarEvent } from './schemas';

// Calendar helpers (T-210). All dates shown and typed are America/Los_Angeles; stored dates are
// instants. Nothing here touches Firebase or the DOM.

const ZONE = 'America/Los_Angeles';

export type CalendarItem = CalendarEvent & { id: string };

const TYPE_LABELS: Record<CalendarEvent['type'], string> = {
  rehearsal: 'Rehearsal',
  sectional: 'Sectional',
  deadline: 'Deadline',
  concert: 'Concert',
};

export function eventTypeLabel(type: CalendarEvent['type']): string {
  return TYPE_LABELS[type];
}

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function pacificParts(date: Date) {
  const out: Record<string, number> = {};
  for (const p of partsFormat.formatToParts(date)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out as { year: number; month: number; day: number; hour: number; minute: number };
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** The instant at which the Pacific wall clock reads the given time. Null if it never does. */
function pacificInstant(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date | null {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // Two passes settle the offset, including across a daylight saving change.
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const p = pacificParts(new Date(guess));
    guess += wall - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  const check = pacificParts(new Date(guess));
  const ok =
    check.year === year &&
    check.month === month &&
    check.day === day &&
    check.hour === hour &&
    check.minute === minute;
  return ok ? new Date(guess) : null;
}

/** Midnight Pacific on the 1st of the month (inclusive) to the 1st of the next (exclusive). */
export function pacificMonthRange(year: number, month: number): { start: Date; end: Date } {
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    start: pacificInstant(year, month, 1) as Date,
    end: pacificInstant(nextYear, nextMonth, 1) as Date,
  };
}

/** The Pacific calendar day of an instant, as "YYYY-MM-DD". */
export function pacificDayKey(date: Date): string {
  const p = pacificParts(date);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

/** The Pacific date and time of an instant as the values of date and time inputs. */
export function pacificInputs(date: Date): { date: string; time: string } {
  const p = pacificParts(date);
  return {
    date: `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`,
    time: `${pad(p.hour)}:${pad(p.minute)}`,
  };
}

/** Typed "YYYY-MM-DD" and "HH:MM" (Pacific) to an instant. Null if either is missing or wrong. */
export function parsePacificInput(dateText: string, timeText: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  const t = /^(\d{2}):(\d{2})$/.exec(timeText);
  if (!d || !t) return null;
  const [year, month, day, hour, minute] = [d[1], d[2], d[3], t[1], t[2]].map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return null;
  return pacificInstant(year, month, day, hour, minute);
}

export interface GridDay {
  key: string;
  day: number;
  inMonth: boolean;
}

/** Whole Sunday-first weeks covering the month. Days outside it are marked, never read. */
export function monthGrid(year: number, month: number): GridDay[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells = Math.ceil((lead + total) / 7) * 7;
  const weeks: GridDay[][] = [];
  for (let i = 0; i < cells; i++) {
    const d = new Date(Date.UTC(year, month - 1, 1 - lead + i));
    const cell = {
      key: `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month - 1 && d.getUTCFullYear() === year,
    };
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push(cell);
  }
  return weeks;
}

/** "Rehearsal: Full orchestra rehearsal", or just the type when there is no description. */
export function eventSummary(event: Pick<CalendarEvent, 'type' | 'description'>): string {
  const label = TYPE_LABELS[event.type];
  const description = event.description?.trim();
  return description ? `${label}: ${description}` : label;
}

const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  hour: 'numeric',
  minute: '2-digit',
});

/** "7:30 PM", Pacific. */
export function formatEventTime(date: Date): string {
  return timeFormat.format(date);
}

// ---- .ics ----------------------------------------------------------------------------------
// Times are written in UTC ("Z"), which every calendar app converts to the viewer's zone, so an
// instant that is 7:30 PM Pacific shows as 7:30 PM Pacific in Outlook. Events have one date, so
// each lasts one hour.

const EVENT_MINUTES = 60;

function icsTime(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function icsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Folds a content line at 75 octets, continuing with a space, without splitting a character. */
function fold(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + bytes > limit) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += bytes;
  }
  out.push(current);
  return out.map((l, i) => (i === 0 ? l : ` ${l}`));
}

/** An iCalendar file for the events, in date order. `stamp` is when it was made. */
export function buildIcs(events: readonly CalendarItem[], stamp: Date): string {
  const sorted = [...events].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id),
  );
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TMU Orchestra Cabinet//EN',
    'CALSCALE:GREGORIAN',
  ];
  for (const e of sorted) {
    const end = new Date(e.date.getTime() + EVENT_MINUTES * 60_000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@tmuorchestra.web.app`,
      `DTSTAMP:${icsTime(stamp)}`,
      `DTSTART:${icsTime(e.date)}`,
      `DTEND:${icsTime(end)}`,
      `SUMMARY:${icsText(eventSummary(e))}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** The download name: "rehearsal-2026-11-17.ics" for an event, or the concert's title. */
export function icsFileName(target: CalendarItem | string): string {
  if (typeof target === 'string') return `${slug(target) || 'concert'}.ics`;
  return `${target.type}-${pacificDayKey(target.date)}.ics`;
}
