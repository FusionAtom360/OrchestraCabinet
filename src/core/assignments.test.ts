import {
  assignmentId,
  findAssignment,
  isWindBrass,
  matchPart,
  parseCopies,
  planFillDown,
  planSameAsChair,
  sharedWith,
  type AssignmentRow,
} from './assignments';
import type { ChairRow } from './seating';

const chair = (id: string, label: string, section: string): ChairRow => ({ id, label, section });
const chairs = [
  chair('h1', 'Horn 1', 'Horn'),
  chair('h2', 'Horn 2', 'Horn'),
  chair('h3', 'Horn 3', 'Horn'),
  chair('v1', 'Violin I 1', 'Violin I'),
];
const row = (chairId: string, pieceId: string, partId: string, copies = 1): AssignmentRow => ({
  id: assignmentId(chairId, pieceId),
  concertId: 'c',
  chairId,
  pieceId,
  partId,
  copies,
});
const parts = [
  { id: 'p-h1', name: 'Horn 1' },
  { id: 'p-h2', name: 'Horn 2' },
  { id: 'p-vn', name: 'Violin I' },
];

describe('assignments', () => {
  it('names an assignment from its chair and piece so a cell never holds two', () => {
    expect(assignmentId('h1', 'pc')).toBe('h1-pc');
  });

  it('finds the assignment for a chair and piece whatever its id', () => {
    const rows = [{ ...row('h1', 'pc', 'p-h1'), id: 'odd-id' }];
    expect(findAssignment(rows, 'h1', 'pc')?.id).toBe('odd-id');
    expect(findAssignment(rows, 'h1', 'other')).toBeUndefined();
  });

  it('counts wind and brass sections only for copy counts', () => {
    for (const s of ['Flute', 'Clarinet', 'Horn', 'Trumpet', 'Tuba', 'Bass Trombone']) {
      expect(isWindBrass(s), s).toBe(true);
    }
    for (const s of ['Violin I', 'Cello', 'Bass', 'Percussion', 'Harp']) {
      expect(isWindBrass(s), s).toBe(false);
    }
  });

  it('flags a part already given to another chair', () => {
    const rows = [row('h1', 'pc', 'p-h2'), row('h2', 'pc', 'p-h2'), row('h3', 'other', 'p-h2')];
    expect(sharedWith(rows, chairs, 'h1', 'pc', 'p-h2')).toEqual(['Horn 2']);
    expect(sharedWith(rows, chairs, 'h3', 'pc', 'p-h2')).toEqual(['Horn 1', 'Horn 2']);
    expect(sharedWith(rows, chairs, 'h1', 'pc', 'p-h1')).toEqual([]);
    expect(sharedWith(rows, chairs, 'h1', 'pc', '')).toEqual([]);
  });

  it('matches a part to the chair label first, then its section', () => {
    expect(matchPart(parts, chairs[1] as ChairRow)?.id).toBe('p-h2');
    expect(matchPart(parts, chairs[2] as ChairRow)).toBeUndefined();
    expect(matchPart(parts, chairs[3] as ChairRow)?.id).toBe('p-vn');
    expect(matchPart([{ id: 'x', name: 'HORN 3' }], chairs[2] as ChairRow)?.id).toBe('x');
  });

  it('fills down only the empty cells below, in the same section', () => {
    const rows = [row('h1', 'pc', 'p-h1', 2), row('h3', 'pc', 'p-h2')];
    expect(planFillDown(chairs, rows, 'h1', 'pc')).toEqual([
      { chairId: 'h2', partId: 'p-h1', copies: 2 },
    ]);
    expect(planFillDown(chairs, rows, 'h2', 'pc')).toEqual([]);
    expect(planFillDown(chairs, [], 'h1', 'pc')).toEqual([]);
  });

  it('gives a chair the part named after it in every piece that has one', () => {
    const pieces = [
      { id: 'a', parts },
      { id: 'b', parts: [{ id: 'b-h2', name: 'Horn 2' }] },
      { id: 'c', parts: [{ id: 'c-h1', name: 'Horn 1' }] },
    ];
    const rows = [row('h2', 'a', 'p-h1')];
    expect(planSameAsChair(chairs[1] as ChairRow, pieces, rows)).toEqual([
      { pieceId: 'b', partId: 'b-h2', copies: 1 },
    ]);
  });

  it('reads copy counts as whole numbers of 1 or more', () => {
    expect(parseCopies('3')).toEqual({ ok: true, value: 3 });
    for (const bad of ['0', '', '1.5', 'x', '-2']) {
      expect(parseCopies(bad).ok, bad).toBe(false);
    }
  });
});
