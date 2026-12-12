import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkFirebaseJson } from './spark-guard.ts';

const read = (path: string) => readFileSync(path, 'utf8');

describe('firebase config', () => {
  const config = JSON.parse(read('firebase.json')) as Record<string, unknown>;

  it('declares Hosting and Firestore only, and passes the Spark guard', () => {
    expect(Object.keys(config).sort()).toEqual(['emulators', 'firestore', 'hosting']);
    expect(checkFirebaseJson(config)).toEqual([]);
  });

  it('rewrites every path to index.html for the single-page app', () => {
    const hosting = config.hosting as { rewrites: unknown[] };
    expect(hosting.rewrites).toContainEqual({ source: '**', destination: '/index.html' });
  });

  it('points at the tmuorchestra project', () => {
    expect(JSON.parse(read('.firebaserc')).projects.default).toBe('tmuorchestra');
  });

  it('never opens a rule to everyone: every allow needs the allowlist or admin check', () => {
    const rules = read('firestore.rules');
    expect(rules).not.toMatch(/if true/);
    const allows = rules.split('\n').filter((line) => line.trim().startsWith('allow '));
    expect(allows.length).toBeGreaterThan(0);
    for (const line of allows)
      expect(line).toMatch(/isAllowed\(\)|isAdmin\(\)|loggedWrite\(|loggedDelete\(/);
  });

  it('runs the Auth and Firestore emulators for the rules and end-to-end tests', () => {
    const emulators = config.emulators as Record<string, { port?: number }>;
    expect(emulators.auth?.port).toBe(9099);
    expect(emulators.firestore?.port).toBe(8080);
  });
});
