import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, type Firestore } from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';
import { seedDummy } from '../../scripts/seed';
import { DEV_ADMIN } from '../../fixtures/dummy';
import * as v from '../../src/core/schemas.fixtures';

const EDITOR = 'editor@example.com';
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `users/${EDITOR}`), { email: EDITOR, role: 'editor' });
    await setDoc(doc(db, `users/${DEV_ADMIN.email}`), { email: DEV_ADMIN.email, role: 'admin' });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (email: string) =>
  env
    .authenticatedContext(`uid-${email}`, { email, email_verified: true })
    .firestore() as unknown as Firestore;

type Rec = Record<string, unknown>;
interface Case {
  collection: string;
  valid: Rec;
  // Fields that must be present, and one wrong value for each field worth checking.
  required: string[];
  wrong: Record<string, unknown>;
}

// A template made of a layout only, so no file document is needed.
const layoutTemplate = { type: 'program', name: 'Program', version: 1, layout: { columns: 2 } };

const CASES: Case[] = [
  {
    collection: 'people',
    valid: v.validPerson,
    required: ['firstName', 'lastName', 'displayName', 'status', 'primaryInstrument', 'active'],
    wrong: {
      firstName: 5,
      lastName: '',
      displayName: ['x'],
      email: 7,
      status: 'dean',
      primaryInstrument: null,
      secondaryInstrument: 3,
      professionalDesignation: true,
      active: 'yes',
    },
  },
  {
    collection: 'pieces',
    valid: v.validPiece,
    required: ['title', 'composer', 'availableParts'],
    wrong: {
      title: 5,
      composer: '',
      composerBirthYear: '1770',
      composerDeathYear: 1827.5,
      arranger: 4,
      yearComposed: 'old',
      durationSeconds: 0,
      instrumentation: 9,
      availableParts: 'Horn 1',
    },
  },
  {
    collection: 'pieces/pc1/parts',
    valid: v.validPart,
    required: ['name'],
    wrong: {
      name: 5,
      number: 0,
      oneDriveLink: 'http://onedrive.example.com/s/abc',
      pageCount: '12',
    },
  },
  {
    collection: 'concerts',
    valid: v.validConcert,
    required: [
      'title',
      'semester',
      'startsAt',
      'venue',
      'rehearsalDates',
      'deadlines',
      'programOrder',
    ],
    wrong: {
      title: 5,
      semester: 2026,
      startsAt: '2026-12-05',
      venue: false,
      rehearsalDates: 'tomorrow',
      dressRehearsalDate: 'friday',
      deadlines: { label: 'x' },
      programOrder: 'a,b',
      intermissionAfter: 'one',
      programText: 12,
    },
  },
  {
    collection: 'concerts/c1/chairs',
    valid: v.validChair,
    required: ['label', 'section'],
    wrong: { label: 5, section: '', personId: 3, standNumber: 0 },
  },
  {
    collection: 'concerts/c1/assignments',
    valid: v.validAssignment,
    required: ['concertId', 'pieceId', 'partId', 'chairId', 'copies'],
    wrong: {
      concertId: 1,
      pieceId: '',
      partId: null,
      chairId: 4,
      copies: 0,
    },
  },
  {
    collection: 'events',
    valid: v.validEvent,
    required: ['type', 'date'],
    wrong: { type: 'party', date: 'soon', concertId: 5, description: 5 },
  },
  {
    collection: 'signupSheets',
    valid: v.validSignupSheet,
    required: ['title', 'slots', 'fields', 'opensAt', 'closesAt'],
    wrong: {
      title: 5,
      slots: 'one',
      fields: 'Name',
      opensAt: 'monday',
      closesAt: 3,
      publicLink: 8,
    },
  },
  {
    collection: 'stagePlans',
    valid: v.validStagePlan,
    required: ['concertId', 'venue', 'positions'],
    wrong: { concertId: 5, venue: '', positions: 'front' },
  },
  {
    collection: 'templates',
    valid: layoutTemplate,
    required: ['type', 'name', 'version'],
    wrong: {
      type: 'poster',
      name: 5,
      version: 0,
      layout: 'two columns',
      fileHash: 'not-a-hash',
      fileSize: '8',
    },
  },
];

let n = 0;
const nextId = () => `shape-${++n}`;
const write = (c: Case, data: Rec | null, id = nextId()) =>
  writeWithHistoryTo(as(EDITOR), EDITOR, c.collection, id, data);

describe.each(CASES)('record shape in $collection', (c) => {
  it('admits a valid record', async () => {
    await assertSucceeds(write(c, c.valid));
  });

  it('denies a record with an unknown field', async () => {
    await assertFails(write(c, { ...c.valid, stranger: 'x' }));
    await assertFails(write(c, { ...c.valid, role: 'admin' }));
  });

  it('denies an update that adds an unknown field', async () => {
    const id = nextId();
    await assertSucceeds(write(c, c.valid, id));
    await assertFails(write(c, { ...c.valid, stranger: 'x' }, id));
  });

  it.each(c.required)('denies a record missing %s', async (field) => {
    const { [field]: _gone, ...rest } = c.valid;
    void _gone;
    await assertFails(write(c, rest));
  });

  it.each(Object.entries(c.wrong))('denies a wrong value for %s', async (field, bad) => {
    await assertFails(write(c, { ...c.valid, [field]: bad }));
  });

  it('still lets an editor delete a record', async () => {
    const id = nextId();
    await assertSucceeds(write(c, c.valid, id));
    await assertSucceeds(write(c, null, id));
  });
});

describe('record shape: cases the table cannot express', () => {
  it('admits an optional field that is present, and one that is absent', async () => {
    const { email: _e, secondaryInstrument: _s, ...bare } = v.validPerson;
    void _e;
    void _s;
    await assertSucceeds(writeWithHistoryTo(as(EDITOR), EDITOR, 'people', nextId(), bare));
  });

  it('admits a null intermissionAfter and denies a null title', async () => {
    const c = CASES[3] as Case;
    await assertSucceeds(write(c, { ...v.validConcert, intermissionAfter: null }));
    await assertFails(write(c, { ...v.validConcert, title: null }));
  });

  it('denies a sign-up sheet that closes before it opens', async () => {
    const c = CASES[7] as Case;
    await assertFails(write(c, { ...v.validSignupSheet, closesAt: v.validSignupSheet.opensAt }));
  });

  it('denies a template with neither a file nor a layout, and one with a size but no file', async () => {
    const c = CASES[9] as Case;
    await assertFails(write(c, { type: 'program', name: 'Empty', version: 1 }));
    await assertFails(write(c, { ...layoutTemplate, fileSize: 8 }));
  });

  it('admits a template that carries a file', async () => {
    const c = CASES[9] as Case;
    await assertSucceeds(
      write(c, {
        type: 'nameTag',
        name: 'Label',
        version: 1,
        fileBase64: Buffer.from('docx bytes').toString('base64'),
      }),
    );
  });

  it('denies a user record with an unknown field (existing rule, kept)', async () => {
    const db = as(DEV_ADMIN.email);
    await assertFails(
      setDoc(doc(db, 'users/new@example.com'), {
        email: 'new@example.com',
        role: 'editor',
        stranger: 1,
      }),
    );
  });
});

describe('every valid dummy fixture', () => {
  it('still writes with the rules enforced', { timeout: 240_000 }, async () => {
    const result = await seedDummy(as(DEV_ADMIN.email));
    expect(result.written).toBeGreaterThan(400);
  });
});
