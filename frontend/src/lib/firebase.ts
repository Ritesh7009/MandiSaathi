import { initializeApp, getApps, getApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from 'firebase/auth';

const discoveredConfigs = import.meta.glob<Record<string, string>>('../../../firebase-applet-config.json', {
  eager: true,
  import: 'default',
});

const fileConfig = Object.values(discoveredConfigs)[0] as FirebaseOptions | undefined;

const envConfig: FirebaseOptions | undefined = import.meta.env.VITE_FIREBASE_API_KEY
  ? {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    }
  : undefined;

const firebaseConfig: FirebaseOptions | undefined =
  fileConfig?.apiKey && fileConfig?.projectId && fileConfig.projectId !== 'remixed-project-id'
    ? fileConfig
    : envConfig;

export const isFirebaseAuthConfigured = Boolean(firebaseConfig?.apiKey && firebaseConfig?.projectId);

const app = isFirebaseAuthConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig!)
  : null;

export const auth: Auth | null = app ? getAuth(app) : null;
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => {
  if (!auth) {
    return Promise.reject(new Error('Firebase sign-in is not configured in this environment.'));
  }
  return signInWithPopup(auth, googleAuthProvider);
};

export const logOut = () => {
  if (!auth) return Promise.resolve();
  return signOut(auth);
};

export async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  if (!auth) return {};
  try {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (!auth) {
    throw new Error('Firebase authentication is not configured.');
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
