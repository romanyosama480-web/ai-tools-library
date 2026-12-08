import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  OAuthProvider,
  onAuthStateChanged,
  reload as reloadUser,
  sendEmailVerification,
  updatePassword,
  sendPasswordResetEmail,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  updateProfile,
  type ActionCodeSettings,
  type User,
} from 'firebase/auth';
import { firebaseReady } from '../firebase';
import { appConfig } from '../config/appConfig';

export type Session = {
  uid: string;
  email: string | null;
  name: string | null;
  // Firebase only sets this after the person clicks the link in the verification email.
  // The owner claim in firestore.rules needs it, so the UI has to know it too.
  emailVerified: boolean;
  provider: 'google' | 'microsoft' | 'password' | 'phone' | 'telegram' | 'local';
  photo: string | null;
  // Claims our own server signed into the custom token after Telegram confirmed the person.
  // firestore.rules already trusts them (phone_verified / telegram_verified), so the UI has to
  // read them too: a confirmed number or Telegram account is a confirmed identity, not an
  // address waiting for a link it will never receive.
  phoneVerified?: boolean;
  telegramVerified?: boolean;
  // Set by our server when the account was opened with a mailed code and has no password.
  codeOnly?: boolean;
  phone?: string | null;
  telegramId?: string | null;
};

// True on a phone or tablet, where a provider popup cannot be seen or used.
const touchOnly = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: none) and (pointer: coarse)').matches;

export interface AuthAdapter {
  readonly name: string;
  current(): Session | null;
  onChange(cb: (s: Session | null) => void): () => void;
  // Creates the account and asks Firebase to mail the confirmation link. The account exists
  // either way, so the result says whether that mail actually went out: the wall tells the truth
  // about it instead of promising a link that never left.
  signUpEmail(email: string, password: string, name?: string): Promise<{ verifySent: boolean }>;
  signInEmail(email: string, password: string): Promise<void>;
  signInGoogle(): Promise<void>;
  signInMicrosoft(): Promise<void>;
  // A session the server minted after Telegram confirmed a number or an identity.
  signInCustom(customToken: string): Promise<void>;
  ready(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  sendVerificationEmail(): Promise<void>;
  // Set the site password on the account that is already signed in (the code proved the address).
  setPassword(password: string): Promise<void>;
  // The signed-in person's Firebase ID token, for endpoints that must know who is asking.
  idToken(): Promise<string>;
  reload(): Promise<void>;
  signOut(): Promise<void>;
}

type FbUserLike = {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified?: boolean;
  photoURL?: string | null;
  providerData?: { providerId: string }[];
};
const providerOf = (u: FbUserLike): Session['provider'] => {
  // Server-minted sessions have no providerData; their uid says which door they came through.
  if (u.uid.startsWith('phone_')) return 'phone';
  if (u.uid.startsWith('tg_')) return 'telegram';
  const id = u.providerData?.[0]?.providerId;
  return id === 'google.com' ? 'google' : id === 'microsoft.com' ? 'microsoft' : 'password';
};
// The confirmation link comes back to the site once it is used, so the person lands where they
// started. If the deploy domain is not in the project's authorised domains Firebase refuses the
// continue URL, so the send falls back to the plain link instead of failing outright.
const verifySettings = (): ActionCodeSettings | undefined => {
  try {
    const url = `${window.location.origin}/`;
    if (!/^https?:\/\//.test(url)) return undefined;
    return { url, handleCodeInApp: false };
  } catch {
    return undefined;
  }
};
// The mail and the page it opens follow the language the site is in, so an Arabic visitor is not
// dropped onto an English "COMPLETE VERIFICATION" page.
const applyMailLang = (a: { languageCode: string | null }): void => {
  try {
    const lang = typeof document !== 'undefined' ? document.documentElement.lang : '';
    if (lang === 'ar' || lang === 'en') a.languageCode = lang;
  } catch {
    /* leave the project default */
  }
};
const sendVerify = async (user: User): Promise<void> => {
  applyMailLang(firebaseReady().auth);
  const settings = verifySettings();
  try {
    await sendEmailVerification(user, settings);
  } catch (e) {
    if (!settings) throw e;
    await sendEmailVerification(user);
  }
};

const toSession = (u: FbUserLike | null): Session | null =>
  u
    ? { uid: u.uid, email: u.email, name: u.displayName, emailVerified: Boolean(u.emailVerified), provider: providerOf(u), photo: u.photoURL || null }
    : null;

// ---------- Firebase implementation (the one that was proven on the emulator)
function firebaseAuth(): AuthAdapter {
  const { auth } = firebaseReady();
  const subs = new Set<(s: Session | null) => void>();
  const emit = (s: Session | null) => subs.forEach((cb) => cb(s));
  // Claims arrive with the token, not with the User object, so they are read once per auth change.
  const withClaims = async (u: User | null): Promise<Session | null> => {
    const base = toSession(u);
    if (!base || !u) return base;
    try {
      const { claims } = await u.getIdTokenResult();
      return {
        ...base,
        phoneVerified: claims.phone_verified === true,
        telegramVerified: claims.telegram_verified === true,
        codeOnly: claims.code_only === true,
        phone: typeof claims.phone === 'string' ? claims.phone : null,
        telegramId: claims.telegram_id != null ? String(claims.telegram_id) : null,
      };
    } catch {
      return base;
    }
  };
  onAuthStateChanged(auth, (u) => {
    emit(toSession(u));
    const uid = u?.uid;
    void withClaims(u).then((s) => {
      if (s && s.uid === uid) emit(s);
    });
  });

  return {
    name: 'firebase',
    current: () => toSession(auth.currentUser),
    onChange: (cb) => {
      subs.add(cb);
      cb(toSession(auth.currentUser));
      return () => {
        subs.delete(cb);
      };
    },
    signUpEmail: async (email, password, name) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
      // Firebase mails the link itself: no third-party sender, no key, no monthly quota of 200.
      // A failed send is reported, not swallowed: the wall then says it could not send and that
      // pressing again is safe.
      let verifySent = true;
      try {
        await sendVerify(cred.user);
      } catch {
        verifySent = false;
      }
      return { verifySent };
    },
    signInEmail: async (email, password) => {
      await signInWithEmailAndPassword(auth, email, password);
    },
    setPassword: async (password) => {
      const u = auth.currentUser;
      if (!u) throw new Error('auth/no-current-user');
      await updatePassword(u, password);
    },
    signInGoogle: async () => {
      if (!appConfig.features.googleSignIn) throw new Error('Google sign-in is switched off in config.');
      const g = new GoogleAuthProvider();
      g.setCustomParameters({ prompt: 'select_account' });
      // A phone cannot hold a popup: the provider window opens behind the browser and the promise
      // comes back as auth/internal-error. Touch devices leave the page and come back instead.
      if (touchOnly()) {
        await signInWithRedirect(auth, g);
        return;
      }
      await signInWithPopup(auth, g);
    },
    signInMicrosoft: async () => {
      if (!appConfig.features.microsoftSignIn) throw new Error('Microsoft sign-in is switched off in config.');
      const p = new OAuthProvider('microsoft.com');
      p.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, p);
    },
    signInCustom: async (customToken) => {
      await signInWithCustomToken(auth, customToken);
    },
    ready: async () => {
      // Coming back from the Google redirect: finish that sign-in before anything reads a session.
      await getRedirectResult(auth).catch(() => undefined);
      await auth.authStateReady();
    },
    resetPassword: async (email) => {
      applyMailLang(firebaseReady().auth);
      const settings = verifySettings();
      try {
        await sendPasswordResetEmail(auth, email, settings);
      } catch (e: any) {
        // A deploy domain Firebase has not authorised must not cost the person their reset mail:
        // only that refusal is retried without the return address.
        const code = String(e?.code || '');
        if (!settings || !/continue-uri/.test(code)) throw e;
        await sendPasswordResetEmail(auth, email);
      }
    },
    sendVerificationEmail: async () => {
      if (!auth.currentUser) throw new Error('no-session');
      await sendVerify(auth.currentUser);
    },
    idToken: async () => {
      const u = auth.currentUser;
      if (!u) return '';
      return u.getIdToken().catch(() => '');
    },
    reload: async () => {
      const u = auth.currentUser;
      if (!u) return;
      await reloadUser(u);
      // The Firestore rules read the token's email_verified claim, and the cached token keeps the
      // old value for up to an hour. Force a refresh so "I verified it, refresh" works at once.
      await u.getIdToken(true).catch(() => undefined);
      emit(await withClaims(auth.currentUser));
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
    signUpEmail: async (email) => {
      set({ uid: 'demo-' + email, email, name: null, emailVerified: true, provider: 'local', photo: null });
      return { verifySent: true };
    },
    setPassword: async () => undefined,
    signInEmail: async (email) => set({ uid: 'demo-' + email, email, name: null, emailVerified: true, provider: 'local', photo: null }),
    signInGoogle: async () => set({ uid: 'demo-google', email: 'demo@google.local', name: 'Demo', emailVerified: true, provider: 'local', photo: null }),
    signInMicrosoft: async () => set({ uid: 'demo-microsoft', email: 'demo@microsoft.local', name: 'Demo', emailVerified: true, provider: 'local', photo: null }),
    signInCustom: async (token) => set({ uid: 'demo-custom-' + token.slice(0, 8), email: null, name: null, emailVerified: true, provider: 'telegram', photo: null }),
    ready: async () => undefined,
    resetPassword: async () => undefined,
    sendVerificationEmail: async () => undefined,
    idToken: async () => '',
    reload: async () => undefined,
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
    setPassword: fail,
    signInEmail: fail,
    signInGoogle: fail,
    signInMicrosoft: fail,
    signInCustom: fail,
    idToken: async () => '',
    ready: async () => undefined,
    resetPassword: fail,
    sendVerificationEmail: fail,
    reload: fail,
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
