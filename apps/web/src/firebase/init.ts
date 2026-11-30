import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously, type Auth, type User } from 'firebase/auth';
import {
  initializeFirestore,
  connectFirestoreEmulator,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

const isBrowser = typeof window !== 'undefined';
const isLoopback = isBrowser && ['localhost', '127.0.0.1'].includes(window.location.hostname);
export const usesFirebaseEmulators = isLoopback && import.meta.env.DEV &&
  import.meta.env.VITE_FIREBASE_EMULATORS === 'true';
const debugToken = isLoopback && import.meta.env.DEV
  ? import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN : undefined;
const enterpriseKey = isBrowser ? readSiteKey(import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY) : '';
const v3Key = isBrowser ? readSiteKey(import.meta.env.VITE_RECAPTCHA_SITE_KEY) : '';

function readSiteKey(value?: string): string {
  return value && !value.startsWith('your_recaptcha_') ? value : '';
}

const firebaseConfig = usesFirebaseEmulators ? {
  apiKey: 'local-emulator-key',
  projectId: 'demo-claimbridge',
  appId: '1:1234567890:web:0000000000000000',
} : isBrowser ? {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
} : {};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let ai: AI | null = null;
let appCheckInstance: AppCheck | null = null;
let signInRequest: Promise<User | null> | null = null;

/**
 * Returns whether the Firebase emulator or a Firebase web app is configured.
 */
export function isFirebaseConfigured(): boolean {
  return usesFirebaseEmulators || Boolean(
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
    if (!usesFirebaseEmulators) initAppCheckIfConfigured(app);
  }
  return app;
}

function initAppCheckIfConfigured(firebaseApp: FirebaseApp): void {
  if (appCheckInstance || !isBrowser) return;

  let provider: Parameters<typeof initializeAppCheck>[1]['provider'] | undefined;
  if (debugToken) {
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken === 'true' ? true : debugToken;
    // The SDK exchanges the private debug token directly in debug mode.
    provider = new CustomProvider({
      getToken: async () => { throw new Error('Firebase App Check debug mode was not activated.'); },
    });
  } else if (enterpriseKey) {
    provider = new ReCaptchaEnterpriseProvider(enterpriseKey);
  } else if (v3Key) {
    provider = new ReCaptchaV3Provider(v3Key);
  }

  if (provider) {
    try {
      appCheckInstance = initializeAppCheck(firebaseApp, {
        provider,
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
    if (usesFirebaseEmulators) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return auth;
}

export function getFirebaseDb(): Firestore | null {
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) return null;
  if (!db) {
    try {
      db = initializeFirestore(firebaseApp, usesFirebaseEmulators ? {} : {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      db = getFirestore(firebaseApp);
    }
    if (usesFirebaseEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return db;
}

export function getFirebaseAI(): AI | null {
  if (!isCloudAiConfigured()) return null;
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp || !appCheckInstance) return null;
  if (!ai) {
    ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });
  }
  return ai;
}

export function isCloudAiConfigured(): boolean {
  return isFirebaseConfigured() && !usesFirebaseEmulators && Boolean(debugToken || enterpriseKey || v3Key);
}

/**
 * Initializes anonymous authentication for workspace access.
 */
export async function initializeAnonymousAuth(): Promise<User | null> {
  const authInstance = getFirebaseAuth();
  if (!authInstance) return null;
  await authInstance.authStateReady();
  if (authInstance.currentUser) {
    return authInstance.currentUser;
  }
  signInRequest ??= signInAnonymously(authInstance).then(({ user }) => user).catch(() => null)
    .finally(() => { signInRequest = null; });
  return signInRequest;
}
