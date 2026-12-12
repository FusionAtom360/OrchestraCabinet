import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { writeWithHistoryTo } from '../../src/data/history';
import { readTemplateFile } from '../../src/data/templateFiles';
import { revertChange } from '../../src/core/history';
import { TEMPLATE_FILE_TOO_LARGE } from '../../src/core/templateFile';

let env: RulesTestEnvironment;
const EDITOR = 'editor@example.com';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'tmuorchestra',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), `users/${EDITOR}`), { email: EDITOR, role: 'editor' });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const db = () =>
  env
    .authenticatedContext('uid-editor', { email: EDITOR, email_verified: true })
    .firestore() as unknown as Firestore;

// About 700 KB of file bytes, as the done-when asks. Different seeds give different files.
const file = (seed: number, bytes = 700_000) => Buffer.alloc(bytes, seed).toString('base64');
const hashOf = (base64: string) =>
  createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex');
const base = { type: 'nameTag', name: 'Big label', version: 1 };

describe('a template file of about 700 KB', () => {
  it('saves, updates, reverts and deletes through writeWithHistory with rules enforced', async () => {
    const d = db();
    const first = file(1);
    const second = file(2);

    await writeWithHistoryTo(d, EDITOR, 'templates', 'big', { ...base, fileBase64: first });
    const created = (await getDoc(doc(d, 'templates/big'))).data();
    expect(created?.fileHash).toBe(hashOf(first));
    expect(created?.fileSize).toBe(700_000);
    expect(created).not.toHaveProperty('fileBase64');
    expect(await readTemplateFile(d, 'big', created?.fileHash as string)).toBe(first);

    await writeWithHistoryTo(d, EDITOR, 'templates', 'big', {
      ...base,
      version: 2,
      fileBase64: second,
    });
    const updated = (await getDoc(doc(d, 'templates/big'))).data();
    expect(updated?.fileHash).toBe(hashOf(second));
    // The history entries stay small: no file inside.
    const history = (await getDoc(doc(d, `history/${updated?.lastHistoryId as string}`))).data();
    expect(JSON.stringify(history).length).toBeLessThan(2_000);

    // Revert the second edit: the record equals the first version again, file included.
    const entry = history as { previous: Record<string, unknown>; next: Record<string, unknown> };
    await writeWithHistoryTo(d, EDITOR, 'templates', 'big', revertChange(entry));
    const reverted = (await getDoc(doc(d, 'templates/big'))).data();
    expect(reverted).toMatchObject({ ...base, fileHash: hashOf(first), fileSize: 700_000 });
    expect(await readTemplateFile(d, 'big', reverted?.fileHash as string)).toBe(first);

    await writeWithHistoryTo(d, EDITOR, 'templates', 'big', null);
    expect((await getDoc(doc(d, 'templates/big'))).exists()).toBe(false);
  });

  it('is refused above 700 KB with a plain message before any write', async () => {
    const d = db();
    await expect(
      writeWithHistoryTo(d, EDITOR, 'templates', 'huge', {
        ...base,
        fileBase64: file(3, 700 * 1024 + 1),
      }),
    ).rejects.toThrow(TEMPLATE_FILE_TOO_LARGE);
    expect((await getDoc(doc(d, 'templates/huge'))).exists()).toBe(false);
  });
});

describe('rules for template files', () => {
  it('reject a record that carries the file or points at a file that does not exist', async () => {
    const d = db();
    await assertFails(setDoc(doc(d, 'templates/x'), { ...base, fileBase64: 'AAAA' }));
    await expect(
      writeWithHistoryTo(d, EDITOR, 'templates', 'ghost', {
        ...base,
        fileHash: 'b'.repeat(64),
        fileSize: 3,
      }),
    ).rejects.toThrow();
    expect((await getDoc(doc(d, 'templates/ghost'))).exists()).toBe(false);
  });

  it('make file documents create-only, size-limited and readable only by allowed users', async () => {
    const d = db();
    const small = Buffer.from('hello').toString('base64');
    const path = `templates/f/files/${hashOf(small)}`;
    await assertSucceeds(setDoc(doc(d, path), { base64: small, size: 5 }));
    await assertFails(updateDoc(doc(d, path), { size: 6 }));
    await assertFails(deleteDoc(doc(d, path)));
    await assertSucceeds(getDoc(doc(d, path)));
    await assertFails(
      setDoc(doc(d, 'templates/f/files/big'), {
        base64: Buffer.alloc(700 * 1024 + 3).toString('base64'),
        size: 700 * 1024 + 3,
      }),
    );
    const stranger = env
      .authenticatedContext('s', { email: 'stranger@example.com', email_verified: true })
      .firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(stranger, path)));
    await assertFails(setDoc(doc(stranger, 'templates/f/files/z'), { base64: 'AAAA', size: 3 }));
  });
});
