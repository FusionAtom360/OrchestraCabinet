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

  it('keeps the rules deny-all', () => {
    const rules = read('firestore.rules');
    expect(rules).toContain('allow read, write: if false;');
    expect(rules).not.toMatch(/if true/);
  });
});
