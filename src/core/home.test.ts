import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PINNED_LINKS,
  formatEventDay,
  homeWindow,
  openDeadlines,
  pinnedLinksFrom,
  upcomingEvents,
} from './home';
import { pinnedLinksSchema } from './schemas';

const NOW = new Date('2026-11-10T20:00:00Z'); // Tue Nov 10, noon Pacific
const ev = (id: string, iso: string, type: 'rehearsal' | 'deadline' | 'concert' = 'rehearsal') => ({
  id,
  type,
  date: new Date(iso),
});

describe('homeWindow', () => {
  it('runs from now to exactly 14 days later', () => {
    const w = homeWindow(NOW);
    expect(w.start).toEqual(NOW);
    expect(w.end).toEqual(new Date('2026-11-24T20:00:00Z'));
  });
});

describe('upcomingEvents', () => {
  it('keeps events from now up to (not including) 14 days, oldest first', () => {
    const shown = upcomingEvents(
      [
        ev('late', '2026-11-24T20:00:00Z'),
        ev('b', '2026-11-20T01:00:00Z'),
        ev('past', '2026-11-10T19:59:00Z'),
        ev('a', '2026-11-18T01:00:00Z'),
        ev('now', '2026-11-10T20:00:00Z'),
      ],
      NOW,
    );
    expect(shown.map((e) => e.id)).toEqual(['now', 'a', 'b']);
  });
});

describe('openDeadlines', () => {
  const concert = {
    title: 'Fall',
    deadlines: [
      { label: 'Parts out', date: new Date('2026-10-30T19:00:00Z') },
      { label: 'Seating posted', date: new Date('2026-11-13T20:00:00Z') },
    ],
  };
  it('lists deadlines not yet passed from deadline events and the next concert, oldest first', () => {
    const open = openDeadlines({
      events: [
        ev('d1', '2026-10-30T19:00:00Z', 'deadline'),
        ev('d2', '2026-11-12T20:00:00Z', 'deadline'),
        ev('r1', '2026-11-11T20:00:00Z', 'rehearsal'),
      ],
      concert,
      now: NOW,
    });
    expect(open.map((d) => d.label)).toEqual(['Deadline', 'Seating posted']);
    expect(open.map((d) => d.date.toISOString())).toEqual([
      '2026-11-12T20:00:00.000Z',
      '2026-11-13T20:00:00.000Z',
    ]);
  });

  it('uses the event description as the label and shows a deadline once', () => {
    const open = openDeadlines({
      events: [{ ...ev('d', '2026-11-13T20:00:00Z', 'deadline'), description: 'Seating posted' }],
      concert,
      now: NOW,
    });
    expect(open).toHaveLength(1);
    expect(open[0]?.label).toBe('Seating posted');
  });

  it('works without a next concert', () => {
    expect(openDeadlines({ events: [], concert: null, now: NOW })).toEqual([]);
  });
});

describe('formatEventDay', () => {
  it('shows the Pacific day, across the evening UTC boundary', () => {
    expect(formatEventDay(new Date('2026-11-18T01:00:00Z'))).toBe('Tue, Nov 17');
  });
});

describe('pinnedLinksFrom', () => {
  it('uses the stored links', () => {
    const links = [{ label: 'Folder', url: 'https://onedrive.example/f' }];
    expect(pinnedLinksFrom({ links })).toEqual(links);
  });
  it('falls back to the placeholder when nothing valid is stored', () => {
    expect(pinnedLinksFrom(undefined)).toEqual(DEFAULT_PINNED_LINKS);
    expect(pinnedLinksFrom({ links: [{ label: 'x', url: 'http://insecure.example' }] })).toEqual(
      DEFAULT_PINNED_LINKS,
    );
  });
  it('the placeholder is itself valid', () => {
    expect(pinnedLinksSchema.safeParse({ links: DEFAULT_PINNED_LINKS }).success).toBe(true);
  });
});

describe('pinnedLinksSchema', () => {
  it('accepts up to 10 https links and refuses http, blanks and more than 10', () => {
    const ok = { label: 'A', url: 'https://a.example' };
    expect(pinnedLinksSchema.safeParse({ links: [ok] }).success).toBe(true);
    expect(
      pinnedLinksSchema.safeParse({ links: [{ ...ok, url: 'http://a.example' }] }).success,
    ).toBe(false);
    expect(pinnedLinksSchema.safeParse({ links: [{ ...ok, label: ' ' }] }).success).toBe(false);
    expect(pinnedLinksSchema.safeParse({ links: Array(11).fill(ok) }).success).toBe(false);
  });
});
