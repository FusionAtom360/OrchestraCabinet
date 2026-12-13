import {
  EMPTY_CONCERT_FORM,
  concertFromForm,
  formFromConcert,
  formatConcertWhen,
  moveItem,
  programFromItems,
  programItems,
} from './concerts';
import { parsePacificInput } from './calendar';
import { buildConcerts } from '../../fixtures/dummy';

describe('concert times across a daylight saving change', () => {
  // US clocks went forward on Sunday 8 March 2026 at 2:00 am.
  it('shows 7:30 PM before and after the change, with the right zone name', () => {
    const before = parsePacificInput('2026-03-07', '19:30') as Date;
    const after = parsePacificInput('2026-03-08', '19:30') as Date;
    expect(before.toISOString()).toBe('2026-03-08T03:30:00.000Z'); // PST, UTC-8
    expect(after.toISOString()).toBe('2026-03-09T02:30:00.000Z'); // PDT, UTC-7
    expect(formatConcertWhen(before)).toBe('Sat, Mar 7, 2026, 7:30 PM PST');
    expect(formatConcertWhen(after)).toBe('Sun, Mar 8, 2026, 7:30 PM PDT');
  });

  it('shows 7:30 PM on both sides of the November change too', () => {
    const before = parsePacificInput('2026-10-31', '19:30') as Date;
    const after = parsePacificInput('2026-11-01', '19:30') as Date;
    expect(formatConcertWhen(before)).toContain('7:30 PM PDT');
    expect(formatConcertWhen(after)).toContain('7:30 PM PST');
  });

  it('shows the seeded fall concert at 7:30 PM Pacific', () => {
    const fall = buildConcerts()[0]!.data;
    expect(formatConcertWhen(fall.startsAt)).toBe('Sat, Dec 5, 2026, 7:30 PM PST');
  });
});

describe('program order', () => {
  it('puts the intermission marker after the given number of pieces', () => {
    expect(programItems(['a', 'b', 'c'], 1)).toEqual([
      { kind: 'piece', pieceId: 'a' },
      { kind: 'intermission' },
      { kind: 'piece', pieceId: 'b' },
      { kind: 'piece', pieceId: 'c' },
    ]);
    expect(programItems(['a', 'b'], null)).toHaveLength(2);
    expect(programItems(['a', 'b'], undefined)).toHaveLength(2);
    expect(programItems(['a'], 5)).toHaveLength(2); // clamped to the end
  });

  it('turns items back into an order and an intermission position', () => {
    const items = programItems(['a', 'b', 'c'], 2);
    expect(programFromItems(items)).toEqual({
      programOrder: ['a', 'b', 'c'],
      intermissionAfter: 2,
    });
    expect(programFromItems(programItems(['a', 'b'], null))).toEqual({
      programOrder: ['a', 'b'],
      intermissionAfter: null,
    });
  });

  it('moves an item, and dragging the marker moves the intermission', () => {
    const items = programItems(['a', 'b', 'c'], 1);
    expect(programFromItems(moveItem(items, 0, 3))).toEqual({
      programOrder: ['b', 'c', 'a'],
      intermissionAfter: 0,
    });
    expect(programFromItems(moveItem(items, 1, 3))).toEqual({
      programOrder: ['a', 'b', 'c'],
      intermissionAfter: 3,
    });
  });

  it('ignores a move out of range or to the same place', () => {
    const items = programItems(['a', 'b'], null);
    expect(moveItem(items, 0, 0)).toBe(items);
    expect(moveItem(items, 0, -1)).toBe(items);
    expect(moveItem(items, 5, 0)).toBe(items);
    expect(moveItem(items, 0, 2)).toBe(items); // last slot is index 1
  });
});

describe('concert form', () => {
  const fall = buildConcerts()[0]!.data;

  it('round-trips a stored concert through the form', () => {
    const form = formFromConcert(fall);
    expect(form.date).toBe('2026-12-05');
    expect(form.time).toBe('19:30');
    expect(form.rehearsals).toHaveLength(3);
    const result = concertFromForm(form, {
      programOrder: fall.programOrder,
      intermissionAfter: fall.intermissionAfter ?? null,
    });
    expect(result).toEqual({ ok: true, data: fall });
  });

  it('asks for the required fields in plain words', () => {
    const result = concertFromForm(EMPTY_CONCERT_FORM, {
      programOrder: [],
      intermissionAfter: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'Title is required.',
          'Semester is required.',
          'Venue is required.',
          'Concert date and time must be filled in (for example 2026-12-05 and 19:30).',
        ]),
      );
    }
  });

  it('rejects a half-filled rehearsal or deadline and omits empty optional fields', () => {
    const form = {
      ...formFromConcert(fall),
      dressDate: '',
      dressTime: '',
      programText: '  ',
      rehearsals: [{ date: '2026-11-18', time: '' }],
      deadlines: [{ label: '', date: '2026-10-30', time: '12:00' }],
    };
    const result = concertFromForm(form, { programOrder: [], intermissionAfter: null });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('Rehearsal 1 needs both a date and a time.');
      expect(result.errors).toContain('Deadline 1 needs a label, a date and a time.');
    }
    const good = concertFromForm(
      { ...form, rehearsals: [], deadlines: [] },
      { programOrder: ['p'], intermissionAfter: null },
    );
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect('dressRehearsalDate' in good.data).toBe(false);
      expect('programText' in good.data).toBe(false);
      expect(good.data.intermissionAfter).toBeNull();
    }
  });
});
