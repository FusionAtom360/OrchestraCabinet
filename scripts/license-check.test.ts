import { describe, expect, it } from 'vitest';
import { checkLicenses, isAllowed, PROD_LICENSES, type LicenseReport } from './license-check.ts';

const pkg = (name: string) => ({ name, versions: ['1.0.0'] });

describe('isAllowed', () => {
  it.each(PROD_LICENSES)('allows %s', (id) => {
    expect(isAllowed(id, PROD_LICENSES)).toBe(true);
  });

  it.each(['GPL-3.0', 'MPL-2.0', 'BlueOak-1.0.0', 'CC-BY-4.0', 'UNLICENSED', 'Unknown'])(
    'rejects %s',
    (id) => {
      expect(isAllowed(id, PROD_LICENSES)).toBe(false);
    },
  );

  it('accepts an OR expression when any side is allowed', () => {
    expect(isAllowed('(MIT OR GPL-3.0)', PROD_LICENSES)).toBe(true);
    expect(isAllowed('GPL-3.0 OR GPL-2.0', PROD_LICENSES)).toBe(false);
  });

  it('requires every side of an AND expression', () => {
    expect(isAllowed('(MIT AND ISC)', PROD_LICENSES)).toBe(true);
    expect(isAllowed('(MIT AND GPL-3.0)', PROD_LICENSES)).toBe(false);
  });
});

describe('checkLicenses', () => {
  const clean: LicenseReport = { MIT: [pkg('react')], ISC: [pkg('picocolors')] };

  it('passes a clean tree', () => {
    expect(checkLicenses(clean, clean)).toEqual([]);
  });

  it('fails a production package outside the strict list, with no exceptions', () => {
    const prod: LicenseReport = { ...clean, 'BlueOak-1.0.0': [pkg('minimatch')] };
    const violations = checkLicenses(prod, prod);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('minimatch');
    expect(violations[0]).toContain('BlueOak-1.0.0');
  });

  it('fails a production package named lightningcss', () => {
    const prod: LicenseReport = { 'MPL-2.0': [pkg('lightningcss')] };
    expect(checkLicenses(prod, prod)).toHaveLength(1);
  });

  it('allows the approved dev-only licenses', () => {
    const all: LicenseReport = {
      ...clean,
      'BlueOak-1.0.0': [pkg('minimatch')],
      'CC-BY-4.0': [pkg('caniuse-lite')],
    };
    expect(checkLicenses(clean, all)).toEqual([]);
  });

  it('allows MPL-2.0 only for lightningcss and its platform packages in dev', () => {
    const ok: LicenseReport = {
      ...clean,
      'MPL-2.0': [pkg('lightningcss'), pkg('lightningcss-win32-x64-msvc')],
    };
    expect(checkLicenses(clean, ok)).toEqual([]);

    const bad: LicenseReport = { ...clean, 'MPL-2.0': [pkg('lightningcss'), pkg('some-mpl-lib')] };
    const violations = checkLicenses(clean, bad);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('some-mpl-lib');
  });

  it('allows MPL-2.0 for axe-core in dev only (D-004)', () => {
    const ok: LicenseReport = { ...clean, 'MPL-2.0': [pkg('axe-core')] };
    expect(checkLicenses(clean, ok)).toEqual([]);

    const prod: LicenseReport = { 'MPL-2.0': [pkg('axe-core')] };
    expect(checkLicenses(prod, prod)).toHaveLength(1);

    const wrapper: LicenseReport = { ...clean, 'MPL-2.0': [pkg('@axe-core/playwright')] };
    expect(checkLicenses(clean, wrapper)).toHaveLength(1);
  });

  it('still fails a dev package with a disallowed license', () => {
    const all: LicenseReport = { ...clean, 'GPL-3.0': [pkg('copyleft')] };
    expect(checkLicenses(clean, all)).toHaveLength(1);
  });

  it('allows (MIT AND Zlib) for pako only, in production (D-013)', () => {
    const ok: LicenseReport = { '(MIT AND Zlib)': [pkg('pako')] };
    expect(checkLicenses(ok, ok)).toEqual([]);

    const other: LicenseReport = { '(MIT AND Zlib)': [pkg('pako'), pkg('some-zlib-lib')] };
    const violations = checkLicenses(other, other);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('some-zlib-lib');
  });
});
