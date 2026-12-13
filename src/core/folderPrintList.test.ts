import { describe, expect, it } from 'vitest';
import { folderPrintList, type PrintListInput, type PrintListPart } from './folderPrintList';

const person = (status: 'student' | 'professional' | 'faculty') => ({
  firstName: 'A',
  lastName: 'B',
  displayName: 'A B',
  status,
  primaryInstrument: 'Horn',
  active: true,
});

type Mutable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer U)[] ? U[] : T[K] };
type Fixture = Mutable<PrintListInput> & {
  pieces: { id: string; title: string; parts: PrintListPart[] }[];
};

const fixture = (): Fixture => ({
  concert: { programOrder: ['p2', 'p1'] },
  chairs: [
    { id: 'c1', label: 'Horn 1', section: 'Horn', personId: 'ann' },
    { id: 'c2', label: 'Horn 2', section: 'Horn', personId: 'bob' },
    { id: 'c3', label: 'Violin I 1', section: 'Violin I', personId: 'cy' },
    { id: 'c4', label: 'Violin I 2', section: 'Violin I' },
  ],
  people: [
    { id: 'ann', ...person('student') },
    { id: 'bob', ...person('professional') },
    { id: 'cy', ...person('student') },
  ],
  pieces: [
    {
      id: 'p1',
      title: 'Alpha',
      parts: [
        { id: 'h1', name: 'Horn 1', oneDriveLink: 'https://x.example/h1', pageCount: 8 },
        { id: 'h2', name: 'Horn 2', oneDriveLink: 'https://x.example/h2', pageCount: 7 },
        { id: 'v1', name: 'Violin I', oneDriveLink: 'https://x.example/v1', pageCount: 6 },
      ],
    },
    {
      id: 'p2',
      title: 'Beta',
      parts: [
        { id: 'b-h1', name: 'Horn 1', oneDriveLink: 'https://x.example/bh1', pageCount: 4 },
        { id: 'b-v1', name: 'Violin I', oneDriveLink: 'https://x.example/bv1', pageCount: 5 },
      ],
    },
  ],
  assignments: [
    { id: 'a1', concertId: 'k', pieceId: 'p1', partId: 'h1', chairId: 'c1', copies: 2 },
    { id: 'a2', concertId: 'k', pieceId: 'p1', partId: 'h2', chairId: 'c2', copies: 1 },
    { id: 'a3', concertId: 'k', pieceId: 'p1', partId: 'v1', chairId: 'c3', copies: 1 },
    { id: 'a4', concertId: 'k', pieceId: 'p1', partId: 'v1', chairId: 'c4', copies: 1 },
    { id: 'a5', concertId: 'k', pieceId: 'p2', partId: 'b-h1', chairId: 'c1', copies: 1 },
    { id: 'a6', concertId: 'k', pieceId: 'p2', partId: 'b-h1', chairId: 'c2', copies: 3 },
    { id: 'a7', concertId: 'k', pieceId: 'p2', partId: 'b-v1', chairId: 'c3', copies: 1 },
  ],
});

describe('folderPrintList', () => {
  it('matches the hand-checked list for the fixture concert', () => {
    const r = folderPrintList(fixture());
    expect(
      r.folders.map((f) => [
        f.label,
        f.kind,
        f.entries.map((e) => `${e.pieceTitle}: ${e.partName} x${e.copies}`),
      ]),
    ).toEqual([
      // Sections in orchestra order (strings before brass); pieces in program order (Beta, Alpha).
      ['Violin I 1', 'student', ['Beta: Violin I x1', 'Alpha: Violin I x1']],
      ['Violin I 2', 'empty', ['Alpha: Violin I x1']],
      ['Horn 1', 'student', ['Beta: Horn 1 x1', 'Alpha: Horn 1 x2']],
      ['Horn 2', 'professional', ['Beta: Horn 1 x3', 'Alpha: Horn 2 x1']],
    ]);
    expect(
      r.totals.map((t) => [t.pieceTitle, t.partName, t.student, t.professional, t.unassigned]),
    ).toEqual([
      ['Beta', 'Horn 1', 1, 3, 0],
      ['Beta', 'Violin I', 1, 0, 0],
      ['Alpha', 'Horn 1', 2, 0, 0],
      ['Alpha', 'Horn 2', 0, 1, 0],
      ['Alpha', 'Violin I', 1, 0, 1],
    ]);
    expect(r.totals.map((t) => t.total)).toEqual([4, 1, 2, 1, 2]);
    expect(r.warnings.map((w) => w.type)).toEqual(['unassigned-chair']);
  });

  it('is identical when the inputs arrive in a different order', () => {
    const a = fixture();
    const b = fixture();
    b.chairs.reverse();
    b.people.reverse();
    b.assignments.reverse();
    b.pieces.reverse();
    for (const p of b.pieces) p.parts.reverse();
    expect(JSON.stringify(folderPrintList(b))).toBe(JSON.stringify(folderPrintList(a)));
  });

  it('warns about a chair with no person', () => {
    const w = folderPrintList(fixture()).warnings;
    expect(w).toEqual([
      { type: 'unassigned-chair', chairId: 'c4', message: 'Violin I 2 has no person assigned.' },
    ]);
  });

  it('warns once per part without a link', () => {
    const input = fixture();
    delete input.pieces[0]!.parts[0]!.oneDriveLink;
    const w = folderPrintList(input).warnings.filter((x) => x.type === 'part-without-link');
    expect(w).toEqual([
      {
        type: 'part-without-link',
        pieceId: 'p1',
        partId: 'h1',
        message: 'Alpha: Horn 1 has no OneDrive link.',
      },
    ]);
  });

  it('warns once per part without a page count', () => {
    const input = fixture();
    delete input.pieces[1]!.parts[0]!.pageCount;
    const w = folderPrintList(input).warnings.filter((x) => x.type === 'part-without-page-count');
    expect(w).toEqual([
      {
        type: 'part-without-page-count',
        pieceId: 'p2',
        partId: 'b-h1',
        message: 'Beta: Horn 1 has no page count.',
      },
    ]);
  });

  it('ignores parts nobody is assigned and pieces outside the program', () => {
    const input = fixture();
    input.pieces.push({ id: 'p3', title: 'Gamma', parts: [{ id: 'g', name: 'Tuba' }] });
    input.pieces[0]!.parts.push({ id: 'unused', name: 'Harp' });
    const r = folderPrintList(input);
    expect(r.warnings.map((w) => w.type)).toEqual(['unassigned-chair']);
    expect(r.totals).toHaveLength(5);
  });

  it('skips assignments whose piece is not in the program or whose part is missing', () => {
    const input = fixture();
    input.assignments.push(
      { id: 'x1', concertId: 'k', pieceId: 'p3', partId: 'g', chairId: 'c1', copies: 1 },
      { id: 'x2', concertId: 'k', pieceId: 'p1', partId: 'gone', chairId: 'c1', copies: 1 },
    );
    expect(folderPrintList(input)).toEqual(folderPrintList(fixture()));
  });

  it('keeps a folder with no assignments, and counts non-student people as professional', () => {
    const input = fixture();
    input.assignments = [];
    input.people[0] = { id: 'ann', ...person('faculty') };
    const r = folderPrintList(input);
    expect(r.folders.map((f) => f.entries.length)).toEqual([0, 0, 0, 0]);
    expect(r.folders.find((f) => f.label === 'Horn 1')!.kind).toBe('professional');
    expect(r.totals).toEqual([]);
  });
});
