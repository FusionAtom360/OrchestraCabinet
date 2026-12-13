import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { parseCsv, readSpreadsheet, readXlsx } from './spreadsheet';
import { buildXlsx } from './xlsx.testkit';

describe('readXlsx', () => {
  it('reads text, numbers and gaps from the first sheet', () => {
    const bytes = buildXlsx([
      ['Name', 'Year', 'Note'],
      ['Ada & "Bo"', 2026, ''],
      ['', '', 'only note'],
    ]);
    expect(readXlsx(bytes)).toEqual([
      ['Name', 'Year', 'Note'],
      ['Ada & "Bo"', '2026'],
      ['', '', 'only note'],
    ]);
  });

  it('reads inline strings and handles cells past column Z', () => {
    const xml =
      '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="AB1" t="inlineStr"><is><t>z</t></is></c></row></sheetData></worksheet>';
    const bytes = zipSync({ 'xl/worksheets/sheet1.xml': strToU8(xml) });
    const [row] = readXlsx(bytes);
    expect(row?.[0]).toBe('a');
    expect(row?.[27]).toBe('z');
  });

  it('says plainly when the file is not a spreadsheet', () => {
    expect(() => readXlsx(strToU8('not a zip'))).toThrow(/Excel/);
    expect(() => readXlsx(zipSync({ 'a.txt': strToU8('x') }))).toThrow(/Excel/);
  });
});

describe('parseCsv', () => {
  it('handles quotes, commas, newlines in cells, CRLF and a byte order mark', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"line\nbreak",z\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['line\nbreak', 'z'],
    ]);
  });
});

describe('readSpreadsheet', () => {
  it('chooses the reader from the file name and drops empty rows', () => {
    expect(readSpreadsheet('list.csv', strToU8('a,b\n,\n1,2'))).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(readSpreadsheet('List.XLSX', buildXlsx([['a'], [''], ['b']]))).toEqual([['a'], ['b']]);
    expect(() => readSpreadsheet('list.pdf', strToU8(''))).toThrow(/.xlsx or .csv/);
  });
});
