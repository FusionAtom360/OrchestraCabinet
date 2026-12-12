import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const eslint = new ESLint();

// The first lint loads the config and parser, which is slow on a cold or busy machine.
beforeAll(async () => {
  await eslint.lintText('export {};\n', { filePath: 'src/warmup.ts' });
}, 120_000);

async function messages(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.filter((m) => m.severity === 2).map((m) => m.message) ?? [];
}

describe('firebase import boundary', () => {
  it.each(['src/core/a.ts', 'src/pdf/a.ts', 'src/ui/a.tsx', 'src/a.ts'])(
    'rejects firebase/firestore in %s',
    async (file) => {
      expect(
        await messages(file, "import { getFirestore } from 'firebase/firestore';\n"),
      ).not.toEqual([]);
    },
  );

  it.each(["import { initializeApp } from 'firebase/app';", "import 'firebase';"])(
    'rejects %s in src/core',
    async (code) => {
      expect(await messages('src/core/a.ts', code + '\n')).not.toEqual([]);
    },
  );

  it('allows firebase in src/data', async () => {
    expect(
      await messages('src/data/a.ts', "export { getFirestore } from 'firebase/firestore';\n"),
    ).toEqual([]);
  });
});

describe('DOM boundary in src/core and src/pdf', () => {
  it.each(['src/core/a.ts', 'src/pdf/a.ts'])('rejects DOM globals in %s', async (file) => {
    expect(await messages(file, 'export const w = window.innerWidth;\n')).not.toEqual([]);
    expect(await messages(file, 'export const d = document.title;\n')).not.toEqual([]);
    expect(
      await messages(file, 'export const e = (x: unknown) => x instanceof HTMLElement;\n'),
    ).not.toEqual([]);
  });

  it('rejects importing react or react-dom in src/core', async () => {
    expect(await messages('src/core/a.ts', "import { useState } from 'react';\n")).not.toEqual([]);
    expect(
      await messages('src/pdf/a.ts', "import { createRoot } from 'react-dom/client';\n"),
    ).not.toEqual([]);
  });

  it('allows plain logic and byte APIs in src/core and src/pdf', async () => {
    const code =
      'export const b = new Uint8Array(2);\nexport const t = new TextEncoder().encode("x");\n';
    expect(await messages('src/core/a.ts', code)).toEqual([]);
    expect(await messages('src/pdf/a.ts', code)).toEqual([]);
  });

  it('allows the DOM in src/ui', async () => {
    expect(await messages('src/ui/a.ts', 'export const d = document.title;\n')).toEqual([]);
  });
});
