import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n');

const SECRET = 'FIREBASE_SERVICE_ACCOUNT_TMUORCHESTRA';
const workflowPath = '.github/workflows/ci.yml';

// Returns the text of a top-level job (two-space indented key under `jobs:`).
function job(name: string): string {
  const text = read(workflowPath);
  const start = text.search(new RegExp(`^ {2}${name}:\\s*$`, 'm'));
  if (start < 0) throw new Error(`Job not found: ${name}`);
  const rest = text.slice(start + 1);
  const next = rest.search(/^ {2}[a-z][\w-]*:\s*$/m);
  return next < 0 ? text.slice(start) : text.slice(start, start + 1 + next);
}

describe('CI workflow (.github/workflows/ci.yml)', () => {
  it('exists', () => {
    expect(existsSync(resolve(root, workflowPath))).toBe(true);
  });

  it('runs on every push and pull request, never pull_request_target', () => {
    const text = read(workflowPath);
    expect(text).toMatch(/^on:\n(?:[ \t]+.*\n)*?[ \t]+push:/m);
    expect(text).toMatch(/^on:\n(?:[ \t]+.*\n)*?[ \t]+pull_request:/m);
    expect(text).not.toContain('pull_request_target');
  });

  it('has read-only repository permissions', () => {
    expect(read(workflowPath)).toMatch(/^permissions:\n[ \t]+contents: read$/m);
  });

  it('check job runs pnpm check with Node from .nvmrc, pnpm and Java for the emulator', () => {
    const check = job('check');
    expect(check).toMatch(/run: pnpm check\b/);
    expect(check).toContain('node-version-file: .nvmrc');
    expect(check).toContain('pnpm/action-setup@');
    expect(check).toContain('actions/setup-java@');
    // firebase-tools 15.39 refuses to start the emulator on Java older than 21 and asks for 25.
    expect(check).toMatch(/java-version: '25'/);
    expect(check).toMatch(/pnpm install --frozen-lockfile/);
  });

  it('deploy job runs only for a push to main, after check passes', () => {
    const deploy = job('deploy');
    expect(deploy).toMatch(/needs: check/);
    expect(deploy).toMatch(
      /if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/,
    );
  });

  it('deploy job never runs two deploys at once', () => {
    expect(job('deploy')).toMatch(/concurrency:/);
  });

  it('deploys only hosting and firestore, with the firebase-tools version pinned in test:rules', () => {
    const deploy = job('deploy');
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    const pinned = /firebase-tools@([\d.]+)/.exec(pkg.scripts['test:rules'] ?? '')?.[1];
    expect(pinned).toBeTruthy();
    expect(deploy).toContain(`pnpm dlx firebase-tools@${pinned} deploy --only hosting,firestore`);
    expect(deploy).toContain('--project tmuorchestra');
    expect(deploy).toMatch(/pnpm build/);
    expect(read(workflowPath)).not.toMatch(/--only[^\n]*(functions|storage|extensions)/);
  });

  describe('secret handling', () => {
    it('is referenced only in the deploy job', () => {
      const text = read(workflowPath);
      const inDeploy = job('deploy');
      expect(text).toContain(`secrets.${SECRET}`);
      expect(text.split(`secrets.${SECRET}`).length).toBe(
        inDeploy.split(`secrets.${SECRET}`).length,
      );
    });

    it('is passed through env, never interpolated inside a run script', () => {
      const lines = read(workflowPath).split('\n');
      for (const line of lines) {
        if (line.includes('${{ secrets.')) {
          expect(line).toMatch(new RegExp(`^\\s+${SECRET}: \\$\\{\\{ secrets\\.${SECRET} \\}\\}$`));
        }
      }
    });

    it('is never echoed, traced or printed', () => {
      const text = read(workflowPath);
      expect(text).not.toMatch(/set -[a-z]*x/);
      expect(text).not.toMatch(/--debug/);
      for (const line of text.split('\n')) {
        if (/\b(echo|cat|printenv|env)\b/.test(line) && !line.trim().startsWith('#')) {
          expect(line).not.toContain(SECRET);
          expect(line).not.toContain('GOOGLE_APPLICATION_CREDENTIALS');
        }
      }
    });

    it('is written to a private temp file, pointed to by GOOGLE_APPLICATION_CREDENTIALS, and removed afterwards', () => {
      const deploy = job('deploy');
      expect(deploy).toContain('umask 077');
      expect(deploy).toContain('RUNNER_TEMP');
      expect(deploy).toContain('GOOGLE_APPLICATION_CREDENTIALS');
      expect(deploy).toMatch(/if: always\(\)/);
      expect(deploy).toMatch(/rm -f/);
    });
  });
});

describe('fresh install in CI', () => {
  it('declares every dependency build script as allowed or denied, so pnpm install does not fail', () => {
    const config = read('pnpm-workspace.yaml');
    expect(config).toMatch(/^allowBuilds:/m);
    expect(config).toMatch(/'@firebase\/util': false/);
    expect(config).toMatch(/protobufjs: false/);
  });
});
