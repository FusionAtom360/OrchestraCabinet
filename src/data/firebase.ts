import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';

// The Firebase web config is public by design (docs/QUESTIONS.md Q-003). Access is enforced by
// the Firestore rules and the allowlist, not by hiding these values.
const useEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';

const config = {
  apiKey: useEmulator ? 'demo-api-key' : 'AIzaSyDLSGoDMqTzdUrZdHdI6wgvImTjmQzG3k4',
  appId: '1:1035073367741:web:d49876f63f6034d4eb91d4',
  authDomain: 'tmuorchestra.firebaseapp.com',
  projectId: 'tmuorchestra',
};

export const isConfigured = useEmulator || config.apiKey !== '';

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

function getApp(): FirebaseApp {
  app ??= getApps()[0] ?? initializeApp(config);
  return app;
}

export function getAuthInstance(): Auth {
  if (!auth) {
    auth = getAuth(getApp());
    if (useEmulator) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return auth;
}

export function getDb(): Firestore {
  if (!db) {
    db = getFirestore(getApp());
    if (useEmulator) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return db;
}
