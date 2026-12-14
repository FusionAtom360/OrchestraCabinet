export interface Route {
  path: string;
  label: string;
  description: string;
  adminOnly?: boolean;
}

export const ROUTES: readonly Route[] = [
  { path: '/', label: 'Home', description: 'Your starting point: what needs attention next.' },
  { path: '/people', label: 'People', description: 'The musicians in the orchestra.' },
  { path: '/library', label: 'Library', description: 'Pieces and their parts.' },
  { path: '/concerts', label: 'Concerts', description: 'Concerts, seating and assignments.' },
  { path: '/seating', label: 'Seating', description: 'Chairs by section and who sits in each.' },
  {
    path: '/assignments',
    label: 'Assignments',
    description: 'The part each chair plays in each piece.',
  },
  {
    path: '/calendar',
    label: 'Calendar',
    description: 'Concerts, rehearsals, sectionals and deadlines.',
  },
  {
    path: '/print-list',
    label: 'Folder print list',
    description: 'Which part goes in each folder, and the copies to print.',
  },
  {
    path: '/generators',
    label: 'Generators',
    description: 'Stand cards, labels, diagrams and programs.',
  },
  {
    path: '/hiring',
    label: 'Hiring needs',
    description: 'Chairs with no person assigned, by section.',
  },
  { path: '/sign-ups', label: 'Sign-ups', description: 'Sign-up sheets for slots and events.' },
  { path: '/history', label: 'History', description: 'Who changed what, and when.' },
  { path: '/admin', label: 'Admin', description: 'Manage who can sign in.', adminOnly: true },
];

export interface NavGroup {
  /** Small uppercase label; groups holding one link carry none, the link is its own heading. */
  label?: string;
  paths: readonly string[];
}

/** The sidebar order. Every route appears in exactly one group (AppShell.test.tsx checks it). */
export const NAV_GROUPS: readonly NavGroup[] = [
  { paths: ['/'] },
  {
    label: 'Source of truth',
    paths: ['/people', '/library', '/concerts', '/seating', '/assignments', '/calendar'],
  },
  { label: 'Outputs', paths: ['/print-list', '/generators', '/hiring'] },
  { paths: ['/sign-ups'] },
  { paths: ['/history'] },
  { paths: ['/admin'] },
];

/** Maps `location.hash` (for example "#/people") to a route; unknown addresses go Home. */
export function routeFromHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  return ROUTES.find((r) => r.path === path) ?? (ROUTES[0] as Route);
}
