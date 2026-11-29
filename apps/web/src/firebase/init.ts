import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth, type User } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let ai: AI | null = null;
let appCheckInstance: AppCheck | null = null;

/**
 * Returns true only when real Firebase web credentials are present in Vite env vars.
 */
export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      !firebaseConfig.apiKey.includes('your_api_key') &&
      firebaseConfig.apiKey !== 'demo-api-key' &&
      firebaseConfig.projectId &&
      firebaseConfig.appId &&
      !firebaseConfig.appId.includes('your_app_id')
  );
}

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (!app) {
    const existing = getApps();
    app = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
    initAppCheckIfConfigured(app);
  }
  return app;
}

function initAppCheckIfConfigured(firebaseApp: FirebaseApp): void {
  if (appCheckInstance || typeof window === 'undefined') {
    return;
  }

  const debugToken = env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN;
  if (debugToken) {
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken === 'true' ? true : debugToken;
  }

  const siteKey = env.VITE_RECAPTCHA_SITE_KEY;
  if (siteKey && !siteKey.includes('your_recaptcha')) {
    try {
      appCheckInstance = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.warn('App Check initialization skipped:', err);
    }
  }
}

export function getFirebaseAuth(): Auth | null {
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) return null;
  if (!auth) {
    auth = getAuth(firebaseApp);
  }
  return auth;
}

export function getFirebaseDb(): Firestore | null {
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) return null;
  if (!db) {
    try {
      db = initializeFirestore(firebaseApp, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      db = getFirestore(firebaseApp);
    }
  }
  return db;
}

export function getFirebaseAI(): AI | null {
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) return null;
  if (!ai) {
    ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });
  }
  return ai;
}

/**
 * Initializes anonymous authentication for workspace access.
 */
export async function initializeAnonymousAuth(): Promise<User | null> {
  const authInstance = getFirebaseAuth();
  if (!authInstance) return null;
  if (authInstance.currentUser) {
    return authInstance.currentUser;
  }
  try {
    const credential = await signInAnonymously(authInstance);
    return credential.user;
  } catch (err) {
    console.warn('Anonymous auth failed:', err);
    return null;
  }
}
