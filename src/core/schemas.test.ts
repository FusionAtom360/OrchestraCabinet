import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import {
  assignmentSchema,
  chairSchema,
  concertSchema,
  eventSchema,
  historySchema,
  partSchema,
  personSchema,
  pieceSchema,
  signupSheetSchema,
  stagePlanSchema,
  templateSchema,
  userSchema,
  PERSON_STATUSES,
} from './schemas';
import * as fx from './schemas.fixtures';

// Copy of a record without the named fields.
function omit<T extends object>(value: T, ...keys: (keyof T)[]): Partial<T> {
  const copy = { ...value };
  for (const key of keys) delete copy[key];
  return copy;
}

// Returns the field paths ("section", "slots.0.capacity") that failed, or null if it parsed.
function failedPaths(schema: ZodType, value: unknown): string[] | null {
  const result = schema.safeParse(value);
  return result.success ? null : result.error.issues.map((i) => i.path.join('.'));
}

describe('valid fixture records parse', () => {
  it.each([
    ['person', personSchema, fx.validPerson],
    ['piece', pieceSchema, fx.validPiece],
    ['part', partSchema, fx.validPart],
    ['concert', concertSchema, fx.validConcert],
    ['chair', chairSchema, fx.validChair],
    ['assignment', assignmentSchema, fx.validAssignment],
    ['event', eventSchema, fx.validEvent],
    ['signup sheet', signupSheetSchema, fx.validSignupSheet],
    ['stage plan', stagePlanSchema, fx.validStagePlan],
    ['template', templateSchema, fx.validTemplate],
    ['user', userSchema, fx.validUser],
    ['history', historySchema, fx.validHistory],
  ] as const)('%s', (_name, schema, value) => {
    expect(schema.safeParse(value).success).toBe(true);
  });

  it('accepts every person status', () => {
    expect([...PERSON_STATUSES]).toEqual(['student', 'alumni', 'faculty', 'professional']);
    for (const status of PERSON_STATUSES) {
      expect(personSchema.safeParse({ ...fx.validPerson, status }).success).toBe(true);
    }
  });

  it('accepts a chair with no person and no stand number', () => {
    const bare = omit(fx.validChair, 'personId', 'standNumber');
    expect(chairSchema.safeParse(bare).success).toBe(true);
  });
});

describe('malformed records are rejected with a field-level error', () => {
  it('person missing a name', () => {
    const rest = omit(fx.validPerson, 'firstName');
    expect(failedPaths(personSchema, rest)).toEqual(['firstName']);
    expect(failedPaths(personSchema, { ...fx.validPerson, lastName: '' })).toEqual(['lastName']);
  });

  it('person with an unknown status', () => {
    expect(failedPaths(personSchema, { ...fx.validPerson, status: 'visitor' })).toEqual(['status']);
  });

  it('chair without a section', () => {
    const rest = omit(fx.validChair, 'section');
    expect(failedPaths(chairSchema, rest)).toEqual(['section']);
    expect(failedPaths(chairSchema, { ...fx.validChair, section: '' })).toEqual(['section']);
  });

  it('piece without a title', () => {
    expect(failedPaths(pieceSchema, { ...fx.validPiece, title: '' })).toEqual(['title']);
  });

  it('part with a link that is not https, or a page count of zero', () => {
    expect(
      failedPaths(partSchema, { ...fx.validPart, oneDriveLink: 'http://x.example/a' }),
    ).toEqual(['oneDriveLink']);
    expect(failedPaths(partSchema, { ...fx.validPart, oneDriveLink: 'not a url' })).toEqual([
      'oneDriveLink',
    ]);
    expect(failedPaths(partSchema, { ...fx.validPart, pageCount: 0 })).toEqual(['pageCount']);
  });

  it('concert with an invalid date', () => {
    expect(failedPaths(concertSchema, { ...fx.validConcert, startsAt: 'December 5' })).toEqual([
      'startsAt',
    ]);
  });

  it('assignment with no chair or a zero copy count', () => {
    expect(failedPaths(assignmentSchema, { ...fx.validAssignment, chairId: '' })).toEqual([
      'chairId',
    ]);
    expect(failedPaths(assignmentSchema, { ...fx.validAssignment, copies: 0 })).toEqual(['copies']);
  });

  it('event with an unknown type', () => {
    expect(failedPaths(eventSchema, { ...fx.validEvent, type: 'party' })).toEqual(['type']);
  });

  it('sign-up sheet that closes before it opens', () => {
    expect(
      failedPaths(signupSheetSchema, {
        ...fx.validSignupSheet,
        closesAt: new Date('2026-11-01T00:00:00Z'),
      }),
    ).toEqual(['closesAt']);
  });

  it('stage plan with a position missing its coordinate', () => {
    expect(
      failedPaths(stagePlanSchema, {
        ...fx.validStagePlan,
        positions: [{ label: 'Horn 3', x: 1 }],
      }),
    ).toEqual(['positions.0.y']);
  });

  it('template with neither a file nor a layout', () => {
    const rest = omit(fx.validTemplate, 'fileHash', 'fileSize');
    expect(failedPaths(templateSchema, rest)).toEqual(['fileHash']);
  });

  it('template with a file hash that is not SHA-256 hex, or a file size over the limit', () => {
    expect(failedPaths(templateSchema, { ...fx.validTemplate, fileHash: 'xyz' })).toEqual([
      'fileHash',
    ]);
    expect(failedPaths(templateSchema, { ...fx.validTemplate, fileSize: 800_000 })).toEqual([
      'fileSize',
    ]);
  });

  it('template that still carries the file inside the record', () => {
    expect(templateSchema.safeParse({ ...fx.validTemplate, fileBase64: 'UEsDBBQ=' }).success).toBe(
      false,
    );
  });

  it('user with a bad email or an unknown role', () => {
    expect(failedPaths(userSchema, { ...fx.validUser, email: 'nope' })).toEqual(['email']);
    expect(failedPaths(userSchema, { ...fx.validUser, role: 'viewer' })).toEqual(['role']);
  });

  it('history entry missing its editor', () => {
    expect(failedPaths(historySchema, { ...fx.validHistory, editorEmail: '' })).toEqual([
      'editorEmail',
    ]);
  });
});
