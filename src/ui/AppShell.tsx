import { useEffect, useRef, type ReactNode } from 'react';
import type { AppUser } from '../core';
import { Logo } from './Logo';
import { NAV_GROUPS, ROUTES, type Route } from './routes';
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
  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    routes: g.paths
      .map((p) => ROUTES.find((r) => r.path === p))
      .filter((r): r is Route => r !== undefined && (!r.adminOnly || user.role === 'admin')),
  })).filter((g) => g.routes.length > 0);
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
      <div className="app-frame">
        <header className="app-side">
          <a className="app-side__brand" href="#/">
            <Logo background="navy" />
            <span className="app-side__title">Orchestra Cabinet</span>
          </a>
          <span className="app-side__rule" aria-hidden="true" />
          <nav className="app-nav" aria-label="Main">
            {groups.map((g) => (
              <div key={g.paths.join()} className="app-nav__group">
                {g.label && (
                  <p className="app-nav__label" id={`nav-${g.paths[0]}`}>
                    {g.label}
                  </p>
                )}
                <ul aria-labelledby={g.label ? `nav-${g.paths[0]}` : undefined}>
                  {g.routes.map((r) => (
                    <li key={r.path}>
                      <a
                        href={`#${r.path}`}
                        aria-current={r.path === route.path ? 'page' : undefined}
                      >
                        {r.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <UserMenu user={user} />
        </header>
        <main id="main" ref={main} tabIndex={-1} className="app-main">
          {children}
        </main>
      </div>
    </>
  );
}
