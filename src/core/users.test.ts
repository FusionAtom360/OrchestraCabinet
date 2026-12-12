import { normalizeEmail, removalBlocker, roleChangeBlocker } from './users';
import type { AppUser } from './schemas';

const admin = (email: string): AppUser => ({ email, role: 'admin' });
const editor = (email: string): AppUser => ({ email, role: 'editor' });

describe('normalizeEmail', () => {
  it('trims and lower-cases a valid address', () => {
    expect(normalizeEmail('  Dr.Kim@Example.COM ')).toBe('dr.kim@example.com');
  });
  it.each(['', 'kim', 'kim@', '@example.com', 'a b@example.com'])('rejects %j', (raw) => {
    expect(normalizeEmail(raw)).toBeNull();
  });
});

describe('removalBlocker', () => {
  const users = [admin('a@x.org'), admin('b@x.org'), editor('e@x.org')];

  it('allows removing an editor or one of two admins', () => {
    expect(removalBlocker(users, 'e@x.org', 'a@x.org')).toBeNull();
    expect(removalBlocker(users, 'b@x.org', 'a@x.org')).toBeNull();
  });
  it('refuses removing the last admin', () => {
    const solo = [admin('a@x.org'), editor('e@x.org')];
    expect(removalBlocker(solo, 'a@x.org', 'a@x.org')).toMatch(/last admin/i);
    expect(removalBlocker(solo, 'a@x.org', 'e@x.org')).toMatch(/last admin/i);
  });
  it('refuses removing yourself even when other admins exist', () => {
    expect(removalBlocker(users, 'a@x.org', 'a@x.org')).toMatch(/yourself/i);
  });
});

describe('roleChangeBlocker', () => {
  const users = [admin('a@x.org'), admin('b@x.org'), editor('e@x.org')];

  it('allows promoting and demoting someone else', () => {
    expect(roleChangeBlocker(users, 'e@x.org', 'admin', 'a@x.org')).toBeNull();
    expect(roleChangeBlocker(users, 'b@x.org', 'editor', 'a@x.org')).toBeNull();
  });
  it('allows a no-op', () => {
    expect(roleChangeBlocker(users, 'a@x.org', 'admin', 'a@x.org')).toBeNull();
  });
  it('refuses demoting the last admin', () => {
    const solo = [admin('a@x.org'), editor('e@x.org')];
    expect(roleChangeBlocker(solo, 'a@x.org', 'editor', 'a@x.org')).toMatch(/last admin/i);
  });
  it('refuses demoting yourself', () => {
    expect(roleChangeBlocker(users, 'a@x.org', 'editor', 'a@x.org')).toMatch(/yourself/i);
  });
});
