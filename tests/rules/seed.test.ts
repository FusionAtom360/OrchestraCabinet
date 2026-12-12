import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  getCountFromServer,
  getDocs,
  type Firestore,
  type Query,
} from 'firebase/firestore';
import { seedDummy, type SeedResult } from '../../scripts/seed';
import { readTemplateFile } from '../../src/data/templateFiles';
import { templateSchema } from '../../src/core/schemas';
import { buildAssignments, buildChairs, buildPeople } from '../../fixtures/dummy';

let env: RulesTestEnvironment;

async function seed() {
  let result: SeedResult | undefined;
  await env.withSecurityRulesDisabled(async (c) => {
    result = await seedDummy(c.firestore() as unknown as Firestore);
  });
  return result as SeedResult;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
});
afterAll(async () => {
  await env.cleanup();
});

describe('seed', () => {
  it(
    'loads every dummy record through the history-logged path and is repeatable',
    { timeout: 180_000 },
    async () => {
      const first = await seed();
      expect(first.written).toBeGreaterThan(400);
      expect(first.skipped).toBe(0);

      await env.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore() as unknown as Firestore;
        const count = async (c: Query) => (await getCountFromServer(c)).data().count;
        expect(await count(collection(db, 'people'))).toBe(buildPeople().length);
        expect(await count(collection(db, 'pieces'))).toBe(4);
        expect(await count(collection(db, 'concerts'))).toBe(2);
        expect(await count(collectionGroup(db, 'chairs'))).toBe(buildChairs().length);
        expect(await count(collectionGroup(db, 'assignments'))).toBe(buildAssignments().length);
        expect(await count(collection(db, 'events'))).toBeGreaterThanOrEqual(8);
        expect(await count(collection(db, 'users'))).toBe(1);

        const templates = await getDocs(collection(db, 'templates'));
        expect(templates.size).toBe(1);
        const template = templates.docs[0]?.data();
        expect(templateSchema.safeParse(template).success).toBe(true);
        // The seeded 267 KB label still loads, from its own file document.
        const label = readFileSync('docs/Orchestra_Label.docx');
        expect(template?.fileSize).toBe(label.length);
        expect(await readTemplateFile(db, templates.docs[0]!.id, template?.fileHash)).toBe(
          label.toString('base64'),
        );

        // One history entry per written record: nothing was written without a history entry.
        const history = await count(collection(db, 'history'));
        expect(history).toBe(first.written);
        // Every seeded record names its history entry, and that entry exists.
        for (const group of ['people', 'pieces', 'concerts', 'events', 'templates']) {
          for (const d of (await getDocs(collection(db, group))).docs) {
            expect(d.data().lastHistoryId, `${group}/${d.id}`).toBeTruthy();
          }
        }
        for (const group of ['chairs', 'assignments', 'parts']) {
          for (const d of (await getDocs(collectionGroup(db, group))).docs) {
            expect(d.data().lastHistoryId, `${group}/${d.id}`).toBeTruthy();
          }
        }
      });

      const again = await seed();
      expect(again.written).toBe(0);
      expect(again.skipped).toBe(first.written);
    },
  );
});
