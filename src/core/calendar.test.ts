import {
  buildIcs,
  eventSummary,
  icsFileName,
  monthGrid,
  pacificDayKey,
  pacificInputs,
  pacificMonthRange,
  parsePacificInput,
  type CalendarItem,
} from './calendar';

const item = (over: Partial<CalendarItem> = {}): CalendarItem => ({
  id: 'e1',
  type: 'rehearsal',
  date: new Date('2026-11-18T01:00:00Z'),
  description: 'Full orchestra rehearsal',
  ...over,
});

describe('Pacific month range', () => {
  it('runs from midnight on the 1st to midnight on the 1st of the next month, in Pacific time', () => {
    const { start, end } = pacificMonthRange(2026, 12);
    expect(start.toISOString()).toBe('2026-12-01T08:00:00.000Z'); // PST, UTC-8
    expect(end.toISOString()).toBe('2027-01-01T08:00:00.000Z');
  });

  it('follows daylight saving time', () => {
    const { start, end } = pacificMonthRange(2027, 3);
    expect(start.toISOString()).toBe('2027-03-01T08:00:00.000Z');
    expect(end.toISOString()).toBe('2027-04-01T07:00:00.000Z'); // PDT, UTC-7
  });

  it('puts an event at 11 PM on the last evening inside the month, not the next', () => {
    const lateOct31 = new Date('2026-11-01T06:30:00Z'); // 11:30 PM PDT on Oct 31
    const { start, end } = pacificMonthRange(2026, 10);
    expect(lateOct31 >= start && lateOct31 < end).toBe(true);
  });
});

describe('Pacific dates', () => {
  it('keys a moment by its Pacific calendar day', () => {
    expect(pacificDayKey(new Date('2026-12-06T03:30:00Z'))).toBe('2026-12-05');
  });

  it('turns typed date and time into the right instant, in winter and summer', () => {
    expect(parsePacificInput('2026-12-05', '19:30')?.toISOString()).toBe(
      '2026-12-06T03:30:00.000Z',
    );
    expect(parsePacificInput('2027-04-24', '19:30')?.toISOString()).toBe(
      '2027-04-25T02:30:00.000Z',
    );
  });

  it('refuses an empty or impossible date', () => {
    expect(parsePacificInput('', '19:30')).toBeNull();
    expect(parsePacificInput('2026-02-30', '19:30')).toBeNull();
    expect(parsePacificInput('2026-12-05', '')).toBeNull();
    expect(parsePacificInput('2026-12-05', '25:00')).toBeNull();
  });

  it('reads an instant back into the same inputs', () => {
    const d = new Date('2027-04-25T02:30:00Z');
    expect(pacificInputs(d)).toEqual({ date: '2027-04-24', time: '19:30' });
    expect(parsePacificInput('2027-04-24', '19:30')).toEqual(d);
  });
});

describe('month grid', () => {
  it('has whole Sunday-first weeks that cover the month', () => {
    const weeks = monthGrid(2026, 12);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]!.key).toBe('2026-11-29'); // Dec 1, 2026 is a Tuesday
    expect(weeks[0]![0]!.inMonth).toBe(false);
    expect(weeks[0]![2]).toEqual({ key: '2026-12-01', day: 1, inMonth: true });
    const days = weeks.flat().filter((d) => d.inMonth);
    expect(days).toHaveLength(31);
    expect(weeks.at(-1)!.at(-1)!.key).toBe('2027-01-02');
  });
});

describe('event summary', () => {
  it('names the type and the description', () => {
    expect(eventSummary(item())).toBe('Rehearsal: Full orchestra rehearsal');
    expect(eventSummary(item({ type: 'deadline', description: undefined }))).toBe('Deadline');
    expect(eventSummary(item({ type: 'concert', description: '  ' }))).toBe('Concert');
  });
});

describe('.ics output', () => {
  const stamp = new Date('2026-12-13T18:00:00Z');

  it('is a valid VCALENDAR with CRLF lines and UTC times that equal the Pacific wall time', () => {
    const out = buildIcs([item()], stamp);
    const lines = out.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.some((l) => l.startsWith('PRODID:'))).toBe(true);
    expect(lines).toContain('BEGIN:VEVENT');
    expect(lines).toContain('UID:e1@tmuorchestra.web.app');
    expect(lines).toContain('DTSTAMP:20261213T180000Z');
    expect(lines).toContain('DTSTART:20261118T010000Z'); // 5:00 PM PST on Nov 17
    expect(lines).toContain('DTEND:20261118T020000Z');
    expect(lines).toContain('SUMMARY:Rehearsal: Full orchestra rehearsal');
    expect(lines).toContain('END:VEVENT');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(lines.at(-1)).toBe('');
    expect(out).not.toMatch(/(?<!\r)\n/);
  });

  it('gives a summer event the same instant, not a shifted one', () => {
    const out = buildIcs([item({ id: 'e2', date: new Date('2027-04-25T02:30:00Z') })], stamp);
    expect(out).toContain('DTSTART:20270425T023000Z'); // 7:30 PM PDT on Apr 24
  });

  it('escapes commas, semicolons, backslashes and newlines', () => {
    const out = buildIcs([item({ description: 'A, B; C\\D\nE' })], stamp);
    expect(out).toContain('SUMMARY:Rehearsal: A\\, B\\; C\\\\D\\nE');
  });

  it('folds lines longer than 75 octets and never splits a character', () => {
    const out = buildIcs([item({ description: 'é'.repeat(120) })], stamp);
    const lines = out.split('\r\n');
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    // Unfolding gives back the whole summary.
    const unfolded = out.replace(/\r\n /g, '');
    expect(unfolded).toContain(`SUMMARY:Rehearsal: ${'é'.repeat(120)}`);
  });

  it('is the same bytes for the same input, whatever the order it arrives in', () => {
    const a = item({ id: 'a', date: new Date('2026-11-18T01:00:00Z') });
    const b = item({ id: 'b', date: new Date('2026-11-20T01:00:00Z') });
    expect(buildIcs([b, a], stamp)).toBe(buildIcs([a, b], stamp));
    expect(buildIcs([a, b], stamp).match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it('names the file after the event or the concert', () => {
    expect(icsFileName(item())).toBe('rehearsal-2026-11-17.ics');
    expect(icsFileName('Fall Concert: 2026!')).toBe('fall-concert-2026.ics');
  });
});
