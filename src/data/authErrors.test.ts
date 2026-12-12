import { describeAuthError } from './authErrors';

describe('describeAuthError', () => {
  it.each([
    ['auth/invalid-credential', 'email or password'],
    ['auth/wrong-password', 'email or password'],
    ['auth/user-not-found', 'email or password'],
    ['auth/invalid-email', 'valid email'],
    ['auth/too-many-requests', 'Too many'],
    ['auth/network-request-failed', 'internet'],
    ['auth/popup-blocked', 'pop-up'],
  ])('maps %s to a plain message containing "%s"', (code, fragment) => {
    expect(describeAuthError({ code })).toContain(fragment);
  });

  it('returns null when the user closed the Google pop-up', () => {
    expect(describeAuthError({ code: 'auth/popup-closed-by-user' })).toBeNull();
    expect(describeAuthError({ code: 'auth/cancelled-popup-request' })).toBeNull();
  });

  it('falls back to a generic message for unknown errors', () => {
    expect(describeAuthError({ code: 'auth/whatever' })).toMatch(/could not sign you in/i);
    expect(describeAuthError(new Error('boom'))).toMatch(/could not sign you in/i);
  });
});
