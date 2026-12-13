// Test-only helpers (Node): golden files and font loading. Not imported by the app.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { BrandFontFiles } from './fonts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const goldenDir = resolve(here, 'golden');

const read = (path: string) => new Uint8Array(readFileSync(resolve(root, path)));

export function loadBrandFontFiles(): BrandFontFiles {
  const r = 'node_modules/@fontsource/roboto/files/roboto-latin-';
  const c = 'node_modules/@fontsource/crimson-text/files/crimson-text-latin-';
  return {
    robotoLight: read(`${r}300-normal.woff`),
    roboto: read(`${r}400-normal.woff`),
    robotoBold: read(`${r}700-normal.woff`),
    crimson: read(`${c}400-normal.woff`),
    crimsonBold: read(`${c}700-normal.woff`),
  };
}

export function loadLogoSvg(): string {
  return readFileSync(resolve(root, 'src/assets/tmu-logo-full-color.svg'), 'utf8');
}

/** The text of every page, one text run per line, pages separated by a form feed. */
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const task = getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    verbosity: 0,
  });
  const pdf = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    const runs = content.items.flatMap((it) =>
      'str' in it && it.str.trim() ? [it.str.trim()] : [],
    );
    pages.push(runs.join('\n'));
  }
  await task.destroy();
  return pages.join('\n\f\n') + '\n';
}

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/**
 * Compares a PDF with golden/<name>.txt (text extract) and golden/<name>.sha256 (byte hash).
 * `pnpm golden` (UPDATE_GOLDEN=1) rewrites them, plus golden/<name>.pdf for a look by eye.
 */
export async function expectGolden(
  name: string,
  bytes: Uint8Array,
  update = process.env.UPDATE_GOLDEN === '1',
): Promise<void> {
  const text = await extractPdfText(bytes);
  const hash = sha256(bytes);
  const txt = resolve(goldenDir, `${name}.txt`);
  const hashFile = resolve(goldenDir, `${name}.sha256`);
  if (update) {
    mkdirSync(goldenDir, { recursive: true });
    writeFileSync(txt, text);
    writeFileSync(hashFile, hash + '\n');
    writeFileSync(resolve(goldenDir, `${name}.pdf`), bytes);
    return;
  }
  if (!existsSync(txt) || !existsSync(hashFile)) {
    throw new Error(`Golden files for "${name}" are missing; run pnpm golden and review them.`);
  }
  const want = readFileSync(txt, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const got = text.split('\n');
  const at = got.findIndex((line, i) => line !== want[i]);
  if (at >= 0 || got.length !== want.length) {
    const i = at >= 0 ? at : Math.min(got.length, want.length);
    throw new Error(
      `Golden text mismatch for "${name}" at line ${i + 1}: expected "${want[i] ?? ''}", got "${got[i] ?? ''}".`,
    );
  }
  const wantHash = readFileSync(hashFile, 'utf8').trim();
  if (hash !== wantHash) {
    throw new Error(`Golden hash mismatch for "${name}": expected ${wantHash}, got ${hash}.`);
  }
}
