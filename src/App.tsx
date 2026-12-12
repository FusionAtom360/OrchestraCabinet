import { HomeScreen, NoAccessScreen, SignInScreen, useSession } from './ui';

export function App() {
  const session = useSession();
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
      return <HomeScreen user={session.user} />;
  }
}
