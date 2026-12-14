import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { normalizeEmail, type AppUser, type UserRole } from '../core';
import { PinnedLinksEditor } from './PinnedLinksEditor';
import { addUser, changeRole, listUsers, removeUser } from '../data';

const ROLES: readonly [UserRole, string][] = [
  ['editor', 'Editor'],
  ['admin', 'Admin'],
];

export function AdminScreen({ user }: { user: AppUser }) {
  const [users, setUsers] = useState<AppUser[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('editor');
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');

  const reload = useCallback(async () => {
    try {
      setUsers(await listUsers());
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list once on open
    void reload();
  }, [reload]);

  // Runs one change, shows what happened, and reloads the list either way.
  async function run(action: () => Promise<void>, done: string) {
    setNotice('');
    setProblem('');
    try {
      await action();
      setNotice(done);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not work. Try again.');
    }
    await reload();
  }

  function add(event: FormEvent) {
    event.preventDefault();
    const clean = normalizeEmail(email);
    if (!clean) {
      setNotice('');
      setProblem('Enter a valid email address.');
      return;
    }
    void run(async () => {
      await addUser(clean, role);
      setEmail('');
    }, `Added ${clean} as ${role}. They can now sign in with that address.`);
  }

  return (
    <>
      <h1>Admin</h1>
      <p>Only people on this list can sign in. Admins can also change this list.</p>
      <form className="history-filters" onSubmit={add} noValidate>
        <div>
          <label htmlFor="admin-email">Email address</label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="admin-role">Role</label>
          <select
            id="admin-role"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            {ROLES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit">Add user</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {loadError && (
        <p role="alert">Could not load the list. Check your connection and try again.</p>
      )}
      {users === null && !loadError && <p className="muted">Loading…</p>}
      {users && (
        <table className="history-diff">
          <caption className="visually-hidden">People who can sign in</caption>
          <thead>
            <tr>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Remove</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.email}>
                <th scope="row">
                  {u.email}
                  {u.email === user.email && <span className="muted"> (you)</span>}
                </th>
                <td>
                  <select
                    aria-label={`Role for ${u.email}`}
                    value={u.role}
                    onChange={(e) =>
                      void run(
                        () => changeRole(u.email, e.target.value as UserRole),
                        `${u.email} is now ${e.target.value}.`,
                      )
                    }
                  >
                    {ROLES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <button
                    type="button"
                    aria-label={`Remove ${u.email}`}
                    onClick={() => void run(() => removeUser(u.email), `Removed ${u.email}.`)}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <PinnedLinksEditor />
    </>
  );
}
