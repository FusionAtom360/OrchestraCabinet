// License check (Decision D-001). Production dependencies must use a permissive license with no
// exceptions. Dev-only tooling may also use BlueOak-1.0.0, CC-BY-4.0 and, for lightningcss (D-001)
// and axe-core (D-004) only, MPL-2.0.
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export interface LicensedPackage {
  name: string;
  versions: string[];
}
/** The shape of `pnpm licenses list --json`: license id -> packages. */
export type LicenseReport = Record<string, LicensedPackage[]>;

export const PROD_LICENSES = [
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'OFL-1.1',
];
const DEV_EXTRA_LICENSES = ['BlueOak-1.0.0', 'CC-BY-4.0'];
const isLightningcss = (name: string) =>
  name === 'lightningcss' || name.startsWith('lightningcss-');
// D-013: pako (zlib port used by pdf-lib) is (MIT AND Zlib). Zlib is permissive; allowed for pako only.
const isPakoException = (name: string, license: string) =>
  name === 'pako' && license === '(MIT AND Zlib)';
const isMplDevException = (name: string) => isLightningcss(name) || name === 'axe-core';

/** True when an SPDX id or expression (with OR, AND and parentheses) is covered by `allowed`. */
export function isAllowed(expression: string, allowed: readonly string[]): boolean {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let pos = 0;
  const parseOr = (): boolean => {
    let result = parseAnd();
    while (tokens[pos] === 'OR') {
      pos++;
      const right = parseAnd();
      result = result || right;
    }
    return result;
  };
  const parseAnd = (): boolean => {
    let result = parseAtom();
    while (tokens[pos] === 'AND') {
      pos++;
      const right = parseAtom();
      result = result && right;
    }
    return result;
  };
  const parseAtom = (): boolean => {
    const token = tokens[pos++];
    if (token === '(') {
      const inner = parseOr();
      if (tokens[pos] === ')') pos++;
      return inner;
    }
    return token !== undefined && allowed.includes(token);
  };
  return tokens.length > 0 && parseOr();
}

/** Returns one message per violation. `prod` is the production tree, `all` includes dev tooling. */
export function checkLicenses(prod: LicenseReport, all: LicenseReport): string[] {
  const prodNames = new Set(Object.values(prod).flatMap((pkgs) => pkgs.map((p) => p.name)));
  const violations: string[] = [];
  for (const [license, packages] of Object.entries(all)) {
    for (const { name } of packages) {
      const isProd = prodNames.has(name);
      const ok = isPakoException(name, license)
        ? true
        : isProd
          ? isAllowed(license, PROD_LICENSES)
          : isAllowed(license, [...PROD_LICENSES, ...DEV_EXTRA_LICENSES]) ||
            (license === 'MPL-2.0' && isMplDevException(name));
      if (!ok)
        violations.push(
          `${name}: ${license} is not allowed for ${isProd ? 'production' : 'dev'} dependencies`,
        );
    }
  }
  return violations;
}

const load = (flags: string): LicenseReport =>
  JSON.parse(
    execSync(`pnpm licenses list --json ${flags}`, { encoding: 'utf8', maxBuffer: 64 << 20 }),
  );

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const violations = checkLicenses(load('--prod'), load(''));
  if (violations.length > 0) {
    console.error('License check failed:\n' + violations.map((v) => `  ${v}`).join('\n'));
    process.exit(1);
  }
  console.log('License check passed.');
}
