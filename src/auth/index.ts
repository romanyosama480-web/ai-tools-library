import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
} from 'firebase/auth';
import { firebaseReady } from '../firebase';
import { appConfig } from '../config/appConfig';

export type Session = { uid: string; email: string | null; name: string | null };

export interface AuthAdapter {
  readonly name: string;
  current(): Session | null;
  onChange(cb: (s: Session | null) => void): () => void;
  signUpEmail(email: string, password: string, name?: string): Promise<void>;
  signInEmail(email: string, password: string): Promise<void>;
  signInGoogle(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
}

const toSession = (u: { uid: string; email: string | null; displayName: string | null } | null): Session | null =>
  u ? { uid: u.uid, email: u.email, name: u.displayName } : null;

// ---------- Firebase implementation (the one that was proven on the emulator)
function firebaseAuth(): AuthAdapter {
  const { auth } = firebaseReady();
  return {
    name: 'firebase',
    current: () => toSession(auth.currentUser),
    onChange: (cb) => onAuthStateChanged(auth, (u) => cb(toSession(u))),
    signUpEmail: async (email, password, name) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
    },
    signInEmail: async (email, password) => {
      await signInWithEmailAndPassword(auth, email, password);
    },
    signInGoogle: async () => {
      if (!appConfig.features.googleSignIn) throw new Error('Google sign-in is switched off in config.');
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    resetPassword: async (email) => {
      await sendPasswordResetEmail(auth, email);
    },
    signOut: async () => {
      await fbSignOut(auth);
    },
  };
}

// ---------- Local implementation: no accounts, used for offline UI work
function localAuth(): AuthAdapter {
  const KEY = 'eai.demo.session';
  let session: Session | null = JSON.parse(localStorage.getItem(KEY) || 'null');
  const subs = new Set<(s: Session | null) => void>();
  const emit = () => subs.forEach((cb) => cb(session));
  const set = (s: Session | null) => {
    session = s;
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
    emit();
  };
  return {
    name: 'local',
    current: () => session,
    onChange: (cb) => {
      subs.add(cb);
      cb(session);
      return () => subs.delete(cb);
    },
    signUpEmail: async (email) => set({ uid: 'demo-' + email, email, name: null }),
    signInEmail: async (email) => set({ uid: 'demo-' + email, email, name: null }),
    signInGoogle: async () => set({ uid: 'demo-google', email: 'demo@google.local', name: 'Demo' }),
    resetPassword: async () => undefined,
    signOut: async () => set(null),
  };
}

// ---------- Supabase implementation: not written yet, on purpose.
// Swapping to it means implementing this interface and the role queries in src/data/roles.ts.
// The role model itself (owners register, last full owner) would need equivalent Row Level Security.
function supabaseAuth(): AuthAdapter {
  const fail = async () => {
    throw new Error('Supabase adapter is not implemented yet. Keep providers.auth = firebase.');
  };
  return {
    name: 'supabase',
    current: () => null,
    onChange: (cb) => {
      cb(null);
      return () => undefined;
    },
    signUpEmail: fail,
    signInEmail: fail,
    signInGoogle: fail,
    resetPassword: fail,
    signOut: fail,
  };
}

export function createAuth(): AuthAdapter {
  switch (appConfig.providers.auth) {
    case 'local':
      return localAuth();
    case 'supabase':
      return supabaseAuth();
    default:
      return firebaseAuth();
  }
}

export const auth = createAuth();
