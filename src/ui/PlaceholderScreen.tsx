import type { AppUser } from '../core';
import type { Route } from './routes';

export function PlaceholderScreen({ route, user }: { route: Route; user: AppUser }) {
  if (route.adminOnly && user.role !== 'admin') {
    return (
      <>
        <h1>{route.label}</h1>
        <p>Only admins can open this screen.</p>
      </>
    );
  }
  return (
    <>
      <h1>{route.label}</h1>
      <p>{route.description}</p>
      <p className="muted">This screen is not built yet.</p>
    </>
  );
}
