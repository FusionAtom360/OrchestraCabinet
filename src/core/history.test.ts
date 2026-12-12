import { describe, expect, it } from 'vitest';
import { diffRecords, formatHistoryTime, formatValue, recordLabel, revertChange } from './history';

describe('diffRecords', () => {
  it('lists changed, added and removed fields in name order', () => {
    expect(
      diffRecords(
        { displayName: 'Ann', active: true, status: 'student' },
        { displayName: 'Anna', active: true, email: 'a@example.com' },
      ),
    ).toEqual([
      { field: 'displayName', before: 'Ann', after: 'Anna' },
      { field: 'email', before: undefined, after: 'a@example.com' },
      { field: 'status', before: 'student', after: undefined },
    ]);
  });

  it('ignores the editor fields', () => {
    expect(
      diffRecords(
        { n: 1, updatedBy: 'a@x.org', updatedAt: new Date(1), lastHistoryId: 'h1' },
        { n: 1, updatedBy: 'b@x.org', updatedAt: new Date(2), lastHistoryId: 'h2' },
      ),
    ).toEqual([]);
  });

  it('compares dates, arrays and objects by value', () => {
    expect(
      diffRecords(
        { d: new Date(5), list: ['a', 'b'], nested: { x: 1 } },
        { d: new Date(5), list: ['a', 'b'], nested: { x: 1 } },
      ),
    ).toEqual([]);
    expect(diffRecords({ list: ['a'] }, { list: ['a', 'b'] })).toHaveLength(1);
    expect(diffRecords({ nested: { x: 1 } }, { nested: { x: 2 } })).toHaveLength(1);
  });

  it('treats a create as every field added and a delete as every field removed', () => {
    expect(diffRecords(null, { a: 1, updatedBy: 'x' })).toEqual([
      { field: 'a', before: undefined, after: 1 },
    ]);
    expect(diffRecords({ a: 1 }, null)).toEqual([{ field: 'a', before: 1, after: undefined }]);
  });
});

describe('formatValue', () => {
  it('shows each kind of value in plain words', () => {
    expect(formatValue(undefined)).toBe('(none)');
    expect(formatValue(null)).toBe('(none)');
    expect(formatValue('Ann')).toBe('Ann');
    expect(formatValue(true)).toBe('yes');
    expect(formatValue(false)).toBe('no');
    expect(formatValue(3)).toBe('3');
    expect(formatValue(['a', 'b'])).toBe('a, b');
    expect(formatValue({ x: 1 })).toBe('{"x":1}');
  });

  it('shows dates in Pacific time', () => {
    expect(formatValue(new Date('2026-12-11T20:30:00Z'))).toBe('Dec 11, 2026, 12:30 PM');
  });
});

describe('formatHistoryTime', () => {
  it('uses America/Los_Angeles across the daylight saving change', () => {
    expect(formatHistoryTime(new Date('2026-07-01T19:00:00Z'))).toBe('Jul 1, 2026, 12:00 PM');
    expect(formatHistoryTime(new Date('2026-12-01T20:00:00Z'))).toBe('Dec 1, 2026, 12:00 PM');
  });
});

describe('recordLabel', () => {
  it('uses the first readable name the record has, else its id', () => {
    expect(recordLabel({ displayName: 'Ann Lee' }, null, 'p1')).toBe('Ann Lee');
    expect(recordLabel(null, { title: 'Holst: The Planets' }, 'x1')).toBe('Holst: The Planets');
    expect(recordLabel({ name: 'Violin I' }, { name: 'Violin 1' }, 'x2')).toBe('Violin 1');
    expect(recordLabel(null, null, 'x3')).toBe('x3');
  });
});

describe('revertChange', () => {
  it('writes the previous version back without its editor fields', () => {
    expect(
      revertChange({
        previous: {
          displayName: 'Ann',
          updatedBy: 'a@x.org',
          updatedAt: new Date(1),
          lastHistoryId: 'h1',
        },
        next: { displayName: 'Anna' },
      }),
    ).toEqual({ displayName: 'Ann' });
  });

  it('removes a record the change created', () => {
    expect(revertChange({ previous: null, next: { displayName: 'Ann' } })).toBeNull();
  });

  it('restores a record the change deleted', () => {
    expect(revertChange({ previous: { displayName: 'Ann', updatedBy: 'a' }, next: null })).toEqual({
      displayName: 'Ann',
    });
  });
});
