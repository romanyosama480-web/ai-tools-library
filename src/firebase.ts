import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { appConfig } from './config/appConfig';

// One place that builds the Firebase clients, so swapping the provider later means
// replacing this file and the adapters in src/auth and src/data, not the UI.
let app: FirebaseApp | null = null;
let authClient: Auth | null = null;
let dbClient: Firestore | null = null;
let connected = false;

export function firebaseReady(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!app) {
    // The public web config is not a secret; access is controlled by Security Rules.
    // Values come from the environment so no project ids are hardcoded in the repo.
    app = initializeApp({
      apiKey: import.meta.env.VITE_FB_API_KEY || 'demo-key',
      authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN || `${appConfig.emulator.projectId}.firebaseapp.com`,
      projectId: import.meta.env.VITE_FB_PROJECT_ID || appConfig.emulator.projectId,
      appId: import.meta.env.VITE_FB_APP_ID || 'demo-app',
    });
    authClient = getAuth(app);
    dbClient = getFirestore(app);
  }
  if (!connected && appConfig.emulator.enabled) {
    connectAuthEmulator(authClient!, `http://127.0.0.1:${appConfig.emulator.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(dbClient!, '127.0.0.1', appConfig.emulator.firestorePort);
    connected = true;
  }
  return { app, auth: authClient!, db: dbClient! };
}
