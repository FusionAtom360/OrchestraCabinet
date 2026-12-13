// Reads a plain table from .xlsx or .csv into rows of text. No Firebase, no DOM.
// An .xlsx is a zip of XML; only the first sheet is read, as strings, numbers and booleans.
import { strFromU8, unzipSync } from 'fflate';

export type SheetRows = string[][];

const NOT_EXCEL =
  'This does not look like an Excel (.xlsx) file. Save it as .xlsx or .csv and try again.';

function unescapeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Joins every <t> run of one string item, leaving out phonetic hints. */
function textOf(xml: string): string {
  const clean = xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '');
  let out = '';
  for (const m of clean.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) {
    out += unescapeXml(m[1] ?? '');
  }
  return out;
}

function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/[^A-Za-z]/g, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function attr(attrs: string, name: string): string | undefined {
  return new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];
}

function firstSheetPath(files: Record<string, Uint8Array>): string | undefined {
  const wb = files['xl/workbook.xml'];
  const rels = files['xl/_rels/workbook.xml.rels'];
  if (wb && rels) {
    const rid = /<sheet\s[^>]*r:id="([^"]*)"/.exec(strFromU8(wb))?.[1];
    if (rid) {
      for (const m of strFromU8(rels).matchAll(/<Relationship\s([^>]*?)\/?>/g)) {
        const a = m[1] ?? '';
        if (attr(a, 'Id') === rid) {
          const target = attr(a, 'Target') ?? '';
          const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
          if (files[path]) return path;
        }
      }
    }
  }
  return Object.keys(files)
    .filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
}

export function readXlsx(bytes: Uint8Array): SheetRows {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name.startsWith('xl/') });
  } catch {
    throw new Error(NOT_EXCEL);
  }
  const sheetPath = firstSheetPath(files);
  const sheet = sheetPath ? files[sheetPath] : undefined;
  if (!sheet) throw new Error(NOT_EXCEL);

  const shared: string[] = [];
  const sst = files['xl/sharedStrings.xml'];
  if (sst)
    for (const m of strFromU8(sst).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g))
      shared.push(textOf(m[1] ?? ''));

  const rows: SheetRows = [];
  let nextRow = 0;
  for (const rm of strFromU8(sheet).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNo = Number(attr(rm[1] ?? '', 'r')) || nextRow + 1;
    nextRow = rowNo;
    const cells: string[] = [];
    let nextCol = 0;
    for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = cm[1] ?? '';
      const ref = attr(a, 'r');
      const col = ref ? columnIndex(ref) : nextCol;
      nextCol = col + 1;
      const body = cm[2] ?? '';
      const type = attr(a, 't');
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = '';
      if (type === 's') value = shared[Number(v)] ?? '';
      else if (type === 'inlineStr') value = textOf(body);
      else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
      else if (v !== undefined) value = unescapeXml(v);
      while (cells.length < col) cells.push('');
      cells[col] = value;
    }
    while (rows.length < rowNo - 1) rows.push([]);
    rows[rowNo - 1] = cells;
  }
  return rows;
}

export function parseCsv(input: string): SheetRows {
  const text = input.replace(/^\u{FEFF}/u, '');
  const rows: SheetRows = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (quoted) {
      if (ch === '"') {
        if (text.charAt(i + 1) === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Reads a chosen file by its extension and drops rows that are entirely empty. */
export function readSpreadsheet(fileName: string, bytes: Uint8Array): SheetRows {
  const name = fileName.toLowerCase();
  let rows: SheetRows;
  if (name.endsWith('.xlsx')) rows = readXlsx(bytes);
  else if (name.endsWith('.csv')) rows = parseCsv(strFromU8(bytes));
  else throw new Error('Choose an .xlsx or .csv file.');
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
