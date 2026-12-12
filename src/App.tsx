import {
  AppShell,
  HistoryScreen,
  NoAccessScreen,
  PlaceholderScreen,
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
    case 'denied':
      return <NoAccessScreen email={session.email} failed={false} />;
    case 'error':
      return <NoAccessScreen email={session.email} failed />;
    case 'ready':
      return (
        <AppShell user={session.user} route={route}>
          {route.path === '/history' ? (
            <HistoryScreen />
          ) : (
            <PlaceholderScreen route={route} user={session.user} />
          )}
        </AppShell>
      );
  }
}
