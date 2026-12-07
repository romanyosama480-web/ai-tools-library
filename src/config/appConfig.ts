// ---------------------------------------------------------------------------
// Every guess in this app lives here, so it is easy to swap without touching UI.
// Anything marked GUESS is a decision the owner can change in one line.
// ---------------------------------------------------------------------------

export type Lang = 'ar' | 'en';
export type AuthProvider = 'firebase' | 'supabase' | 'local';
export type DataProvider = 'firebase' | 'local';

// Accounts need a real Firebase project (or the emulator). Without one the app runs in the
// static profile: the library works, no sign-in link is shown, and nothing calls Firebase.
const accountsConfigured = Boolean(import.meta.env.VITE_FB_API_KEY) || import.meta.env.VITE_EMULATOR === '1';

export const appConfig = {
  appName: 'EAI World',

  // True only on a build that names the owner address, which is the only copy allowed to
  // bootstrap the owners register.
  ownerBootstrap: Boolean(import.meta.env.VITE_OWNER_EMAIL),
  tagline: 'Every AI. One world.',

  // Owner identity. The same address is written into firestore.rules as the only account
  // allowed to claim the first full-owner record, and that claim also needs a verified email.
  // Empty when the build does not set VITE_OWNER_EMAIL: a public copy must carry no address at
  // all, and it then resolves ownership only from the owners register at runtime.
  ownerEmail: (import.meta.env.VITE_OWNER_EMAIL as string) || '',

  // GUESS: Arabic first, and the owner can change the default from Settings.
  defaultLang: 'ar' as Lang,
  ownerCanChangeDefaultLang: true,

  providers: {
    // GUESS: Firebase chosen because the whole role model was proven on its free tier.
    // Override at build time for a no-account static deployment:
    //   VITE_AUTH_PROVIDER=local VITE_DATA_PROVIDER=local npm run build
    auth: (import.meta.env.VITE_AUTH_PROVIDER as AuthProvider) || ('firebase' as AuthProvider),
    // GUESS: catalogue ships as a static file (zero database reads); Firestore holds roles only.
    data: (import.meta.env.VITE_DATA_PROVIDER as DataProvider) || ('firebase' as DataProvider),
    // Written but not implemented yet: swapping is semi-automatic, see docs.
    authAlternatives: ['supabase'] as AuthProvider[],
  },

  hosting: {
    // Cloudflare Pages: 500 builds/month, 20,000 files, no bandwidth limit stated on its limits page.
    primary: 'cloudflare-pages',
    // GitHub Pages: 1 GB site, 100 GB/month soft bandwidth, needs a public repo.
    mirror: 'github-pages',
    buildCommand: 'npm run build',
    outputDir: 'dist',
  },

  emulator: {
    // Build with VITE_EMULATOR=1 to point at the local Firebase Emulator Suite.
    enabled: import.meta.env.VITE_EMULATOR === '1',
    projectId: 'eai-app',
    authPort: 9399,
    firestorePort: 8383,
  },

  features: {
    // Claiming the owners register by the first verified account. Off unless a build asks for
    // it, so a copy anyone can open can never be claimed by a stranger; the build fails loudly
    // if this is asked for without accounts (see vite.config.ts).
    ownerClaim: (import.meta.env.VITE_OWNER_CLAIM || '0') === '1',
    // Accounts are off in the static profile (no Firebase project needed at all).
    accounts: (import.meta.env.VITE_ACCOUNTS || '1') === '1' && accountsConfigured,
    accountsConfigured,
    googleSignIn: true,
    // Switch off with VITE_MS_SIGNIN=0 until the Microsoft provider is enabled in the Firebase console.
    microsoftSignIn: (import.meta.env.VITE_MS_SIGNIN || '1') === '1',
    // Phone sign-in stays off until there is a free SMS route. While it is false nothing renders,
    // so a visitor never sees a half-built option.
    phoneSignIn: (import.meta.env.VITE_PHONE_SIGNIN || '0') === '1',
    // Email codes need a sender that reaches any inbox. Until one exists the sign-up uses
    // Firebase's own verification email, so the switch stays off and nothing looks broken.
    otpCodes: (import.meta.env.VITE_OTP_CODES || '0') === '1',
    // Telegram can be attached to the account that is already signed in, not only used to open a
    // separate one. Off by default: the linking door is new and nothing on the live sign-in path
    // depends on it.
    tgLink: (import.meta.env.VITE_TG_LINK || '0') === '1',
    // Login wall: nobody sees the library without an account. Client-side gate plus Firestore rules
    // for the data in Firestore; the static catalogue files are still public URLs (see docs).
    requireLogin: (import.meta.env.VITE_REQUIRE_LOGIN || '1') === '1',
    // The owner ruled Apple out. Flip to true only if he asks.
    appleSignIn: false,
    emailSignIn: true,
  },

  // GUESS: how many tools a page shows. Cheap to change.
  pageSize: 40,
};

export type AppConfig = typeof appConfig;
