import { useEffect, useRef, type ReactNode } from 'react';
import type { AppUser } from '../core';
import { Logo } from './Logo';
import { ROUTES, type Route } from './routes';
import { UserMenu } from './UserMenu';

export function AppShell({
  user,
  route,
  children,
}: {
  user: AppUser;
  route: Route;
  children: ReactNode;
}) {
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  // After a screen change, move focus to the new screen so keyboard and screen reader users land on it.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus();
  }, [route]);

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to main content
      </a>
      <header className="app-header">
        <div className="app-header__inner">
          <a className="app-header__brand" href="#/">
            <Logo background="navy" />
            <span className="app-header__title">Orchestra Cabinet</span>
          </a>
          <UserMenu user={user} />
        </div>
      </header>
      <nav className="app-nav" aria-label="Main">
        <ul>
          {ROUTES.filter((r) => !r.adminOnly || user.role === 'admin').map((r) => (
            <li key={r.path}>
              <a href={`#${r.path}`} aria-current={r.path === route.path ? 'page' : undefined}>
                {r.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="app-main">
        {children}
      </main>
    </>
  );
}
