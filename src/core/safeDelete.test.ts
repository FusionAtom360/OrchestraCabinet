import { blockedMessage, isActive, pieceUsages, pickable, type Usage } from './safeDelete';

const concerts = [
  { id: 'c1', title: 'Fall', programOrder: ['p1', 'p2'] },
  { id: 'c2', title: 'Spring', programOrder: ['p2'] },
];

describe('pieceUsages', () => {
  it('lists each concert whose program holds the piece', () => {
    expect(pieceUsages(concerts, 'p2').map((u) => u.concertTitle)).toEqual(['Fall', 'Spring']);
    expect(pieceUsages(concerts, 'p1').map((u) => u.concertTitle)).toEqual(['Fall']);
  });
  it('is empty for an unused piece', () => {
    expect(pieceUsages(concerts, 'p9')).toEqual([]);
  });
});

describe('blockedMessage', () => {
  const usages: Usage[] = [
    { concertId: 'c1', concertTitle: 'Fall', detail: 'seated in Horn 3' },
    { concertId: 'c2', concertTitle: 'Spring', detail: 'seated in Horn 1' },
  ];
  it('names the record, where it is used, and the inactive alternative', () => {
    const m = blockedMessage('person', 'Ann Lee', usages);
    expect(m.title).toBe('Ann Lee is used by 2 concerts, so it cannot be deleted.');
    expect(m.lines).toEqual(['Fall: seated in Horn 3', 'Spring: seated in Horn 1']);
    expect(m.hint).toBe('Mark it inactive instead. It drops out of pickers and keeps its history.');
  });
  it('uses singular for one concert', () => {
    expect(blockedMessage('piece', 'Nocturne', usages.slice(0, 1)).title).toBe(
      'Nocturne is used by 1 concert, so it cannot be deleted.',
    );
  });
});

describe('inactive records', () => {
  it('treats a missing flag as active', () => {
    expect(isActive({})).toBe(true);
    expect(isActive({ active: false })).toBe(false);
  });
  it('drops inactive records from a picker but keeps the one already chosen', () => {
    const rows = [
      { id: 'a', active: true },
      { id: 'b', active: false },
      { id: 'c', active: false },
      { id: 'd' },
    ];
    expect(pickable(rows).map((r) => r.id)).toEqual(['a', 'd']);
    expect(pickable(rows, 'b').map((r) => r.id)).toEqual(['a', 'b', 'd']);
  });
});
