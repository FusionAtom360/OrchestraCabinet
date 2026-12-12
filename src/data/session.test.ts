import { resolveSession } from './session';

describe('resolveSession', () => {
  it('is signed out when there is no user', async () => {
    const state = await resolveSession(null, async () => {
      throw new Error('must not read');
    });
    expect(state).toEqual({ status: 'signedOut' });
  });

  it('is ready with the role from the allowlist document', async () => {
    const state = await resolveSession('Editor@Example.com', async (email) => {
      expect(email).toBe('editor@example.com');
      return { email: 'editor@example.com', role: 'editor' };
    });
    expect(state).toEqual({
      status: 'ready',
      user: { email: 'editor@example.com', role: 'editor' },
    });
  });

  it('is denied when the allowlist document does not exist', async () => {
    const state = await resolveSession('x@example.com', async () => null);
    expect(state).toEqual({ status: 'denied', email: 'x@example.com' });
  });

  it('is denied when the rules refuse the read', async () => {
    const state = await resolveSession('x@example.com', async () => {
      throw Object.assign(new Error('no'), { code: 'permission-denied' });
    });
    expect(state).toEqual({ status: 'denied', email: 'x@example.com' });
  });

  it('is denied when the allowlist document is malformed', async () => {
    const state = await resolveSession('x@example.com', async () => ({
      email: 'x@example.com',
      role: 'viewer',
    }));
    expect(state).toEqual({ status: 'denied', email: 'x@example.com' });
  });

  it('reports an error for other failures, such as being offline', async () => {
    const state = await resolveSession('x@example.com', async () => {
      throw Object.assign(new Error('offline'), { code: 'unavailable' });
    });
    expect(state.status).toBe('error');
  });
});
