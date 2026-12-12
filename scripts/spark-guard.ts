// Spark guard: the project must never need the Blaze plan.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const FORBIDDEN_KEYS = ['functions', 'storage', 'extensions'];
// firebase/functions, firebase/storage (and subpaths), @firebase/*, and firebase-functions.
const FORBIDDEN_MODULE =
  /^(?:firebase\/(?:functions|storage)(?:\/.*)?|@firebase\/(?:functions|storage)(?:-compat|-types)?(?:\/.*)?|firebase-functions(?:\/.*)?)$/;
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
const SCAN_DIRS = ['src', 'tests', 'vps'];
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;

export function checkFirebaseJson(config: Record<string, unknown>): string[] {
  return FORBIDDEN_KEYS.filter((key) => key in config).map(
    (key) => `firebase.json declares "${key}", which needs the Blaze plan`,
  );
}

export function scanSource(path: string, code: string): string[] {
  const violations: string[] = [];
  for (const match of code.matchAll(SPECIFIER)) {
    const specifier = match[2] ?? '';
    if (FORBIDDEN_MODULE.test(specifier)) {
      violations.push(`${path} imports "${specifier}", which needs the Blaze plan`);
    }
  }
  return violations;
}

function* sourceFiles(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) yield* sourceFiles(full);
    else if (SOURCE_FILE.test(entry)) yield full;
  }
}

export function runSparkGuard(root: string): string[] {
  const violations: string[] = [];
  const configPath = join(root, 'firebase.json');
  if (existsSync(configPath)) {
    violations.push(...checkFirebaseJson(JSON.parse(readFileSync(configPath, 'utf8'))));
  }
  for (const dir of SCAN_DIRS) {
    for (const file of sourceFiles(join(root, dir))) {
      const rel = relative(root, file).replaceAll('\\', '/');
      violations.push(...scanSource(rel, readFileSync(file, 'utf8')));
    }
  }
  return violations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const violations = runSparkGuard(process.cwd());
  if (violations.length > 0) {
    console.error('Spark guard failed:\n' + violations.map((v) => `  ${v}`).join('\n'));
    process.exit(1);
  }
  console.log('Spark guard passed.');
}
