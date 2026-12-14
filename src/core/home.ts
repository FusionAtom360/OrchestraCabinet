import type { CalendarItem } from './calendar';
import { eventTypeLabel } from './calendar';
import { pinnedLinksSchema, type Concert } from './schemas';

// Home dashboard helpers (T-212). Nothing here touches Firebase or the DOM.

/** The Home screen lists events from now to this many days ahead. */
export const HOME_DAYS = 14;

export interface PinnedLink {
  label: string;
  url: string;
}

/** Shown until an admin saves real links on the Admin screen. */
export const DEFAULT_PINNED_LINKS: readonly PinnedLink[] = [
  { label: 'OneDrive Librarian folder', url: 'https://example.org/librarian-folder' },
];

/** Stored links when they are valid, otherwise the placeholder. */
export function pinnedLinksFrom(stored: unknown): PinnedLink[] {
  const parsed = pinnedLinksSchema.safeParse(stored);
  return parsed.success ? parsed.data.links : [...DEFAULT_PINNED_LINKS];
}

export function homeWindow(now: Date): { start: Date; end: Date } {
  return { start: now, end: new Date(now.getTime() + HOME_DAYS * 24 * 60 * 60 * 1000) };
}

/** Events with now <= date < now + 14 days, oldest first. */
export function upcomingEvents(events: readonly CalendarItem[], now: Date): CalendarItem[] {
  const { start, end } = homeWindow(now);
  return events
    .filter((e) => e.date >= start && e.date < end)
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
}

export interface DeadlineItem {
  label: string;
  date: Date;
}

/**
 * Deadlines not yet passed: deadline events plus the next concert's own deadlines. A deadline
 * that appears in both (same label and instant) is listed once. Oldest first.
 */
export function openDeadlines(input: {
  events: readonly CalendarItem[];
  concert: Pick<Concert, 'deadlines'> | null;
  now: Date;
}): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  for (const e of input.events) {
    if (e.type === 'deadline' && e.date >= input.now) {
      items.push({ label: e.description?.trim() || eventTypeLabel('deadline'), date: e.date });
    }
  }
  for (const d of input.concert?.deadlines ?? []) {
    if (d.date >= input.now) items.push({ label: d.label, date: d.date });
  }
  const seen = new Set<string>();
  return items
    .filter((d) => {
      const key = `${d.label}|${d.date.getTime()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.label.localeCompare(b.label));
}

const dayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});

/** "Tue, Nov 17", Pacific. */
export function formatEventDay(date: Date): string {
  return dayFormat.format(date);
}
