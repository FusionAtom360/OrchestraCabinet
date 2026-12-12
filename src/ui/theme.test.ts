import { contrastRatio } from '../core/contrast';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(process.cwd(), 'src/ui/theme.css'), 'utf8');

interface Rule {
  selector: string;
  decls: string;
}

function parseRules(source: string): Rule[] {
  const rules: Rule[] = [];
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    rules.push({
      selector: (m[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').trim(),
      decls: m[2] ?? '',
    });
  }
  return rules;
}

function tokens(source: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of source.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/g)) {
    map.set(m[1] as string, (m[2] as string).toUpperCase());
  }
  return map;
}

function resolve(value: string, map: Map<string, string>): string | undefined {
  const v = value.trim();
  if (/^#[0-9a-f]{3,6}$/i.test(v)) return v.toUpperCase();
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  return ref ? map.get(ref[1] as string) : undefined;
}

/** A rule with `color` is checked against its own background, an `/* on: token *\/` marker, or white. */
export function findContrastViolations(source: string): string[] {
  const map = tokens(source);
  const violations: string[] = [];
  for (const { selector, decls } of parseRules(source)) {
    const text = /(?:^|[;\s])color\s*:\s*([^;]+);/.exec(decls)?.[1];
    if (text === undefined) continue;
    const fg = resolve(text, map);
    const bgDecl = /background(?:-color)?\s*:\s*([^;]+);/.exec(decls)?.[1];
    const marker = /\/\*\s*on:\s*([\w-]+)\s*\*\//.exec(decls)?.[1];
    const bg =
      (bgDecl !== undefined ? resolve(bgDecl, map) : undefined) ??
      (marker !== undefined ? map.get(`--${marker}`) : undefined) ??
      '#FFFFFF';
    if (fg === undefined) {
      violations.push(`${selector}: cannot resolve color ${text.trim()}`);
    } else if (contrastRatio(fg, bg) < 4.5) {
      violations.push(`${selector}: ${fg} on ${bg} is ${contrastRatio(fg, bg).toFixed(2)}:1`);
    }
  }
  return violations;
}

describe('theme.css', () => {
  it('defines the brand colours exactly', () => {
    const map = tokens(css);
    expect(map.get('--navy')).toBe('#0C2340');
    expect(map.get('--gold')).toBe('#DAAA00');
  });

  it('uses Roboto for the interface and Crimson Text for headings', () => {
    expect(css).toMatch(/--font-ui:\s*'Roboto'/);
    expect(css).toMatch(/--font-heading:\s*'Crimson Text'/);
    expect(css).toMatch(/h1[^{]*\{[^}]*font-family:\s*var\(--font-heading\)/);
  });

  it('has no text colour that fails 4.5:1 against its background, and never gold on white', () => {
    expect(findContrastViolations(css)).toEqual([]);
  });

  it('uses the mockup shell: a 232 px navy sidebar and an off-white page', () => {
    expect(tokens(css).get('--page')).toBe('#F6F5F1');
    expect(css).toMatch(/--sidebar-width:\s*232px/);
    expect(css).toMatch(/body\s*\{[^}]*background:\s*var\(--page\)/);
    expect(css).toMatch(/\.app-side\s*\{[^}]*background:\s*var\(--navy\)/);
  });

  it('gives sidebar items a visible gold focus ring on the navy', () => {
    expect(css).toMatch(/\.app-side :focus-visible[^{]*\{[^}]*outline-color:\s*var\(--gold\)/);
  });

  it('gives interactive elements a visible focus style', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:/);
  });
});

describe('findContrastViolations', () => {
  const base = ':root { --navy: #0C2340; --gold: #DAAA00; --white: #FFFFFF; }';

  it('fails gold text on the default white background', () => {
    const bad = `${base} .accent { color: var(--gold); }`;
    expect(findContrastViolations(bad)).toHaveLength(1);
  });

  it('fails gold text on an explicit white background', () => {
    const bad = `${base} .accent { color: var(--gold); background: var(--white); }`;
    expect(findContrastViolations(bad)).toHaveLength(1);
  });

  it('allows gold text on navy, and navy text on white', () => {
    const ok = `${base} .a { color: var(--gold); background: var(--navy); } .b { color: var(--navy); }`;
    expect(findContrastViolations(ok)).toEqual([]);
  });

  it('honours an on: marker for text placed on a dark parent', () => {
    expect(findContrastViolations(`${base} .a { color: var(--white); /* on: navy */ }`)).toEqual(
      [],
    );
    expect(findContrastViolations(`${base} .a { color: var(--white); }`)).toHaveLength(1);
  });
});
