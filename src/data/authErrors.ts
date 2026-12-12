const GENERIC = 'We could not sign you in. Please try again.';

const MESSAGES: Record<string, string | null> = {
  'auth/invalid-credential': 'That email or password is not right. Please try again.',
  'auth/wrong-password': 'That email or password is not right. Please try again.',
  'auth/user-not-found': 'That email or password is not right. Please try again.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/missing-password': 'Please enter your password.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'Check your internet connection and try again.',
  'auth/popup-blocked':
    'Your browser blocked the Google pop-up. Allow pop-ups for this site and try again.',
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
};

// Plain-language message for a sign-in failure, or null when the user simply cancelled.
export function describeAuthError(error: unknown): string | null {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  return code in MESSAGES ? (MESSAGES[code] ?? null) : GENERIC;
}
