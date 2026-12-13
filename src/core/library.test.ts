import { describe, expect, it } from 'vitest';
import {
  durationText,
  filterPiecesByComposer,
  parseDuration,
  parsePartRows,
  pieceFromForm,
  partsMissingLink,
  type PieceForm,
} from './library';

const row = (name: string, link = '', pages = '') => [name, link, pages].join('\t');

describe('parsePartRows', () => {
  it('turns 20 tab-separated rows into 20 parts', () => {
    const text = Array.from({ length: 20 }, (_, i) =>
      row(`Violin ${i + 1}`, `https://example.org/p/${i + 1}`, String(4 + i)),
    ).join('\n');
    const result = parsePartRows(text, []);
    expect(result.errors).toEqual([]);
    expect(result.parts).toHaveLength(20);
    expect(result.parts[0]).toEqual({
      name: 'Violin 1',
      number: 1,
      oneDriveLink: 'https://example.org/p/1',
      pageCount: 4,
    });
  });

  it('accepts a name with no link and leaves the link out', () => {
    const result = parsePartRows('Harp\n\nTuba\t\t', []);
    expect(result.errors).toEqual([]);
    expect(result.parts).toEqual([{ name: 'Harp' }, { name: 'Tuba' }]);
  });

  it('rejects a link that is not an https URL and saves nothing from that paste', () => {
    for (const bad of [
      'http://example.org/a',
      'ftp://example.org/a',
      'not a link',
      'javascript:1',
    ]) {
      const result = parsePartRows(`Horn 1\thttps://example.org/h1\nHorn 2\t${bad}`, []);
      expect(result.parts).toEqual([]);
      expect(result.errors).toEqual([{ line: 2, message: 'The link must start with https://.' }]);
    }
  });

  it('rejects bad page counts and duplicate names', () => {
    const result = parsePartRows(`Oboe 1\t\tmany\nOboe 2\nOboe 2\nFlute 1`, ['Flute 1']);
    expect(result.parts).toEqual([]);
    expect(result.errors).toEqual([
      { line: 1, message: 'The page count must be a whole number of 1 or more.' },
      { line: 3, message: '"Oboe 2" appears more than once.' },
      { line: 4, message: '"Flute 1" is already a part of this piece.' },
    ]);
  });
});

describe('pieceFromForm', () => {
  const form: PieceForm = {
    title: ' Symphony No. 5 ',
    composer: 'Beethoven',
    composerBirthYear: '1770',
    composerDeathYear: '1827',
    arranger: '',
    yearComposed: '1808',
    duration: '33:30',
    instrumentation: '',
  };

  it('builds a record without empty optional fields', () => {
    const result = pieceFromForm(form, ['Violin 1']);
    expect(result).toEqual({
      ok: true,
      data: {
        title: 'Symphony No. 5',
        composer: 'Beethoven',
        composerBirthYear: 1770,
        composerDeathYear: 1827,
        yearComposed: 1808,
        durationSeconds: 2010,
        availableParts: ['Violin 1'],
      },
    });
  });

  it('asks for a title and composer and rejects bad numbers', () => {
    const result = pieceFromForm(
      { ...form, title: ' ', composer: '', yearComposed: 'abc', duration: 'long' },
      [],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'Enter a title.',
          'Enter a composer.',
          'The year composed must be a whole year.',
          'The duration must look like 12:30 (minutes and seconds).',
        ]),
      );
    }
  });
});

describe('duration', () => {
  it('parses m:ss, h:mm:ss and plain minutes, and formats back', () => {
    expect(parseDuration('12:30')).toBe(750);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('15')).toBe(900);
    expect(parseDuration('12:75')).toBeNull();
    expect(parseDuration('')).toBeNull();
    expect(durationText(750)).toBe('12:30');
    expect(durationText(3723)).toBe('1:02:03');
    expect(durationText(undefined)).toBe('');
  });
});

describe('filterPiecesByComposer', () => {
  const pieces = [
    { id: 'a', composer: 'Antonín Dvořák' },
    { id: 'b', composer: 'Pyotr Ilyich Tchaikovsky' },
    { id: 'c', composer: 'Ludwig van Beethoven' },
  ];
  it('matches part of the name, ignoring case and accents', () => {
    expect(filterPiecesByComposer(pieces, 'tchaik').map((p) => p.id)).toEqual(['b']);
    expect(filterPiecesByComposer(pieces, 'DVORAK').map((p) => p.id)).toEqual(['a']);
    expect(filterPiecesByComposer(pieces, '  ').map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('partsMissingLink', () => {
  it('lists parts with no link', () => {
    expect(
      partsMissingLink([{ name: 'A', oneDriveLink: 'https://x.org/a' }, { name: 'B' }]).map(
        (p) => p.name,
      ),
    ).toEqual(['B']);
  });
});
