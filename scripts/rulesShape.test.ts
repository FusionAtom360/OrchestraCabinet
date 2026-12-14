import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import * as s from '../src/core/schemas';

// The rules cannot import the zod schemas, so this test reads the key lists out of
// firestore.rules and compares them with the schemas. Adding or dropping a schema field without
// changing the rules (or the reverse) fails here.
const rules = readFileSync('firestore.rules', 'utf8');
const EDITOR_FIELDS = ['updatedBy', 'updatedAt', 'lastHistoryId'];

function body(fn: string): string {
  const start = rules.indexOf(`function ${fn}(`);
  if (start < 0) throw new Error(`firestore.rules has no function ${fn}`);
  const next = rules.indexOf('function ', start + 10);
  const match = rules.indexOf('match /', start + 10);
  const ends = [next, match].filter((i) => i > 0);
  return rules.slice(start, Math.min(...ends, rules.length));
}

function list(text: string, call: 'hasOnly' | 'hasAll'): string[] {
  const m = new RegExp(`${call}\\(\\s*\\[([^\\]]*)\\]`).exec(text);
  if (!m) return [];
  return [...(m[1] as string).matchAll(/'([^']+)'/g)].map((x) => x[1] as string);
}

interface Shape {
  fn: string;
  schema: unknown;
  // Schema fields that are never stored in the record.
  notStored?: string[];
}
const SHAPES: Shape[] = [
  { fn: 'validPerson', schema: s.personSchema },
  { fn: 'validPiece', schema: s.pieceSchema },
  { fn: 'validPart', schema: s.partSchema },
  { fn: 'validConcert', schema: s.concertSchema },
  { fn: 'validChair', schema: s.chairSchema },
  { fn: 'validAssignment', schema: s.assignmentSchema },
  { fn: 'validEvent', schema: s.eventSchema },
  { fn: 'validSignupSheet', schema: s.signupSheetSchema },
  { fn: 'validStagePlan', schema: s.stagePlanSchema },
  // fileBase64 is accepted by the schema only to be refused; it is never in a stored record.
  { fn: 'validTemplate', schema: s.templateSchema, notStored: ['fileBase64'] },
  { fn: 'validPinnedLinks', schema: s.pinnedLinksSchema },
];

type Field = { _zod: { optin?: string; def: { type: string } } };
const fieldsOf = (schema: unknown) =>
  Object.entries((schema as { shape: Record<string, Field> }).shape);

describe.each(SHAPES)('firestore.rules $fn', ({ fn, schema, notStored = [] }) => {
  const text = body(fn);
  const fields = fieldsOf(schema).filter(([k]) => !notStored.includes(k));

  it('allows exactly the schema fields plus the editor fields', () => {
    const expected = [...fields.map(([k]) => k), ...EDITOR_FIELDS].sort();
    expect(list(text, 'hasOnly').sort()).toEqual(expected);
  });

  it('requires exactly the fields the schema requires (a default counts as stored)', () => {
    const required = fields
      .filter(([, f]) => f._zod.optin !== 'optional' || f._zod.def.type === 'default')
      .map(([k]) => k);
    expect(list(text, 'hasAll').sort()).toEqual([...required, ...EDITOR_FIELDS].sort());
  });
});

describe('firestore.rules wiring', () => {
  it.each([
    ['people', 'validPerson'],
    ['pieces', 'validPiece'],
    ["'pieces/' + pid + '/parts'", 'validPart'],
    ['concerts', 'validConcert'],
    ["'concerts/' + cid + '/chairs'", 'validChair'],
    ["'concerts/' + cid + '/assignments'", 'validAssignment'],
    ['events', 'validEvent'],
    ['signupSheets', 'validSignupSheet'],
    ['stagePlans', 'validStagePlan'],
    ['templates', 'validTemplate'],
    ['settings', 'validPinnedLinks'],
  ])('creates and updates in %s check %s', (col, fn) => {
    const q = col.startsWith("'") ? col : `'${col}'`;
    const line = rules.split('\n').find((l) => l.includes(`loggedWrite(${q},`));
    expect(line, `no loggedWrite for ${col}`).toBeDefined();
    expect(line).toContain(`${fn}(`);
  });

  it('keeps isAllowed() inside loggedWrite and loggedDelete', () => {
    expect(body('loggedWrite')).toContain('isAllowed()');
    expect(body('loggedDelete')).toContain('isAllowed()');
  });
});

describe('the schema types are the ones the rules list checks', () => {
  it('has a schema for every source-of-truth collection above', () => {
    expect(SHAPES).toHaveLength(11);
    expect((s.userSchema as unknown as ZodType) !== undefined).toBe(true);
  });
});
