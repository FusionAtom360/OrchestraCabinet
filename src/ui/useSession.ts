import { useEffect, useState } from 'react';
import { subscribeSession, type SessionState } from '../data';

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  useEffect(() => subscribeSession(setState), []);
  return state;
}
