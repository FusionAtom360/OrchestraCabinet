import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkFirebaseJson, runSparkGuard, scanSource } from './spark-guard.ts';

describe('checkFirebaseJson', () => {
  it('passes hosting and firestore only', () => {
    expect(checkFirebaseJson({ hosting: {}, firestore: {}, emulators: {} })).toEqual([]);
  });

  it.each(['functions', 'storage', 'extensions'])('fails a %s block', (key) => {
    const violations = checkFirebaseJson({ hosting: {}, [key]: {} });
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain(key);
  });
});

describe('scanSource', () => {
  it.each([
    "import 'firebase/storage';",
    "import { getStorage } from 'firebase/storage';",
    'import { getStorage } from "firebase/storage";',
    "export * from 'firebase/functions';",
    "const s = await import('firebase/storage');",
    "const f = require('firebase/functions');",
    "import { x } from 'firebase/storage/lite';",
    "import { x } from '@firebase/functions';",
    "import { x } from 'firebase-functions';",
    "import {\n  getFunctions,\n} from 'firebase/functions';",
  ])('flags %j', (code) => {
    expect(scanSource('src/ui/a.ts', code)).toHaveLength(1);
  });

  it.each([
    "import { getFirestore } from 'firebase/firestore';",
    "import { getAuth } from 'firebase/auth';",
    "const name = 'firebase/storage-notes';",
    "import x from './storage';",
  ])('does not flag %j', (code) => {
    expect(scanSource('src/data/a.ts', code)).toEqual([]);
  });
});

describe('runSparkGuard', () => {
  let root: string;
  const put = (rel: string, text: string) => {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'spark-'));
    put('firebase.json', JSON.stringify({ hosting: {}, firestore: {} }));
    put('src/ui/a.ts', "import { getFirestore } from 'firebase/firestore';\n");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('passes a clean project and one with no firebase.json yet', () => {
    expect(runSparkGuard(root)).toEqual([]);
    rmSync(join(root, 'firebase.json'));
    expect(runSparkGuard(root)).toEqual([]);
  });

  it('fails when src imports firebase/storage, and passes once removed', () => {
    put('src/ui/b.tsx', "import 'firebase/storage';\n");
    expect(runSparkGuard(root).join('\n')).toContain('src/ui/b.tsx');
    rmSync(join(root, 'src/ui/b.tsx'));
    expect(runSparkGuard(root)).toEqual([]);
  });

  it('fails when firebase.json declares functions, and passes once removed', () => {
    put('firebase.json', JSON.stringify({ hosting: {}, firestore: {}, functions: {} }));
    expect(runSparkGuard(root).join('\n')).toContain('functions');
    put('firebase.json', JSON.stringify({ hosting: {}, firestore: {} }));
    expect(runSparkGuard(root)).toEqual([]);
  });

  it('also scans vps and tests', () => {
    put('vps/reminders/x.ts', "import 'firebase/functions';\n");
    expect(runSparkGuard(root)).toHaveLength(1);
  });
});
