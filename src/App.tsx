import {
  AdminScreen,
  AppShell,
  CalendarScreen,
  ConcertsScreen,
  HiringScreen,
  HomeScreen,
  HistoryScreen,
  LibraryScreen,
  NoAccessScreen,
  PeopleScreen,
  PlaceholderScreen,
  SeatingScreen,
  AssignmentsScreen,
  PrintListScreen,
  SignInScreen,
  useRoute,
  useSession,
} from './ui';

export function App() {
  const session = useSession();
  const route = useRoute();
  switch (session.status) {
    case 'loading':
      return <p role="status">Loading…</p>;
    case 'signedOut':
      return <SignInScreen />;
    case 'unverified':
      return <NoAccessScreen email={session.email} failed={false} unverified />;
    case 'denied':
      return <NoAccessScreen email={session.email} failed={false} />;
    case 'error':
      return <NoAccessScreen email={session.email} failed />;
    case 'ready':
      return (
        <AppShell user={session.user} route={route}>
          {route.path === '/' ? (
            <HomeScreen />
          ) : route.path === '/calendar' ? (
            <CalendarScreen />
          ) : route.path === '/history' ? (
            <HistoryScreen />
          ) : route.path === '/people' ? (
            <PeopleScreen />
          ) : route.path === '/concerts' ? (
            <ConcertsScreen />
          ) : route.path === '/seating' ? (
            <SeatingScreen />
          ) : route.path === '/hiring' ? (
            <HiringScreen />
          ) : route.path === '/assignments' ? (
            <AssignmentsScreen />
          ) : route.path === '/print-list' ? (
            <PrintListScreen />
          ) : route.path === '/library' ? (
            <LibraryScreen />
          ) : route.path === '/admin' && session.user.role === 'admin' ? (
            <AdminScreen user={session.user} />
          ) : (
            <PlaceholderScreen route={route} user={session.user} />
          )}
        </AppShell>
      );
  }
}
