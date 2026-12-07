import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { auth, type Session } from '../auth';
import { readRole, readSession, saveRole, saveSession } from '../auth/cache';
import { guarded, withTimeout } from './net';
import { queueLang } from './queue';
import { roles } from '../data/roles';
import { appConfig, type Lang } from '../config/appConfig';
import { makeT, type TKey } from '../i18n';
import { permissions, type Role } from '../roles';

// What happened when this account tried to become a full owner. The app used to hide this:
// the claim failed (unverified email, wrong address, register already taken) and the page
// quietly said "normal user". Now every outcome is kept and shown on the account page.
export type ClaimState =
  | { state: 'idle' }
  | { state: 'claimed' }
  | { state: 'refused'; phase: 'read' | 'claim'; code: string; message: string; emailVerified: boolean }
  | { state: 'mismatch' };

export type InviteState = { state: 'none' } | { state: 'accepted'; role: string } | { state: 'failed'; code: string };

// One definition of a confirmed identity, used by the gate and by the account page: a verified
// address, or a number / Telegram account our own server confirmed and signed into the token.
// The provider check covers the first paint, before the claims are read, because only our server
// mints a uid that starts with phone_ or tg_.
export const isConfirmedIdentity = (s: Session): boolean =>
  s.emailVerified ||
  s.phoneVerified === true ||
  s.telegramVerified === true ||
  s.provider === 'phone' ||
  s.provider === 'telegram';

const errorCode = (e: unknown): string => {
  const anyE = e as { code?: string; name?: string } | null;
  return String((anyE && (anyE.code || anyE.name)) || 'unknown');
};

const errorText = (e: unknown): string => {
  const anyE = e as { message?: string } | null;
  const raw = String((anyE && anyE.message) || e || 'unknown');
  // Firestore puts the whole rule trace on the message; the first line is the readable part.
  const first = raw.split('\n').map((l) => l.trim()).filter(Boolean)[0] || 'unknown';
  return first.length > 160 ? `${first.slice(0, 160)}...` : first;
};

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  defaultLang: Lang;
  setDefaultLang: (l: Lang) => Promise<void>;
  t: (k: TKey) => string;
  session: Session | null;
  role: Role | null;
  isFullOwner: boolean;
  canEdit: boolean;
  ready: boolean;
  authReady: boolean;
  // 'pending' while the session is being checked, 'degraded' when the account service did not
  // answer in time and the app is running on what this device remembers.
  authPhase: 'pending' | 'ready' | 'degraded';
  retryAuth: () => void;
  // Stop waiting for the account service and carry on with what this device remembers.
  useSavedCopy: () => void;
  // True when the role on screen came from this device, not from a live read.
  roleStale: boolean;
  sessionFromCache: boolean;
  // owner claim / verification surface
  claim: ClaimState;
  invite: InviteState;
  emailVerified: boolean;
  // Signed in with an address that has not been confirmed yet: the app shows the verification
  // wall instead of the library, the account page and admin.
  needsVerification: boolean;
  ownerEmailMatches: boolean;
  sendVerification: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  refreshRole: () => Promise<void>;
  signOut: () => Promise<void>;
};

const StoreCtx = createContext<Ctx | null>(null);
const LANG_KEY = 'eai.lang';
const SITE_LANG_KEY = 'eai.site-lang';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const firstSession = auth.current();
  const cachedSession = readSession();
  const [session, setSession] = useState<Session | null>(firstSession || cachedSession?.value || null);
  const [sessionFromCache, setSessionFromCache] = useState<boolean>(!firstSession && !!cachedSession);
  const [roleStale, setRoleStale] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  const [claim, setClaim] = useState<ClaimState>({ state: 'idle' });
  const [invite, setInvite] = useState<InviteState>({ state: 'none' });
  const [defaultLang, setDefaultLangState] = useState<Lang>(appConfig.defaultLang);
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
    // The owner's default as this device last saw it: stops the page painting one language
    // and flipping to the other while Firestore answers.
    try {
      const site = JSON.parse(localStorage.getItem(SITE_LANG_KEY) || 'null');
      if (site && typeof site.at === 'number' && Date.now() - site.at < 604800000 && (site.lang === 'ar' || site.lang === 'en')) return site.lang as Lang;
    } catch { /* ignore */ }
    return appConfig.defaultLang;
  });
  const [ready, setReady] = useState(false);
  const [authPhase, setAuthPhase] = useState<'pending' | 'ready' | 'degraded'>('pending');
  const [authNonce, setAuthNonce] = useState(0);
  const phaseRef = useRef<'pending' | 'ready' | 'degraded'>('pending');
  const movePhase = useCallback((p: 'pending' | 'ready' | 'degraded') => {
    phaseRef.current = p;
    setAuthPhase(p);
  }, []);

  // One read of the owner-set default, bounded: a visitor must not wait on Firestore, and must
  // not see Arabic flip to English after the page has painted either.
  useEffect(() => {
    guarded(roles.getDefaultLang(), 2500)
      .then((l) => {
        setDefaultLangState(l);
        try { localStorage.setItem(SITE_LANG_KEY, JSON.stringify({ lang: l, at: Date.now() })); } catch { /* ignore */ }
        if (!localStorage.getItem(LANG_KEY)) setLangState(l);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  // The session check is bounded twice: at seven seconds the screen stops saying "loading" and
  // explains what is happening, at fifteen it gives up and runs on the saved copy.
  useEffect(() => {
    let alive = true;
    movePhase('pending');
    const slow = setTimeout(() => {
      if (alive && phaseRef.current === 'pending') movePhase('degraded');
    }, 7000);
    withTimeout(auth.ready(), 15000)
      .then(() => {
        if (!alive) return;
        movePhase('ready');
        // With no line, Firebase has nothing to restore from: that is not a sign-out, and the
        // saved copy on this device is the only thing that can keep the library open.
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (offline && readSession()) {
          movePhase('degraded');
        } else {
          setSessionFromCache(false);
          if (!auth.current()) setSession(null);
        }
      })
      .catch(() => {
        if (alive) movePhase('degraded');
      })
      .finally(() => clearTimeout(slow));
    const unsub = auth.onChange((s) => {
      if (s) {
        setSession(s);
        setSessionFromCache(false);
        saveSession(s);
        return;
      }
      // A null while the session is still being checked is not a sign-out: Firebase reports
      // "no user yet" before it restores the saved one. Only a settled check, with a working
      // connection, can clear it.
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (phaseRef.current === 'ready' && !offline) setSession(null);
    });
    return () => {
      alive = false;
      clearTimeout(slow);
      unsub();
    };
  }, [authNonce, movePhase]);

  const resolveRole = useCallback(async (s: Session | null) => {
    setClaim({ state: 'idle' });
    setInvite({ state: 'none' });
    if (!s) {
      setRole(null);
      return;
    }
    const cachedRole = readRole(s.uid);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const isOwnerEmail = !!appConfig.ownerEmail && !!s.email && s.email.toLowerCase() === appConfig.ownerEmail.toLowerCase();
    if (offline && cachedRole) {
      // Nothing can be read right now; the last role this device saw is better than a blank
      // account page, as long as the screen says it is a saved copy.
      setRole(cachedRole.value);
      setRoleStale(true);
      return;
    }
    // A confirmed identity is either a verified address, or a number / Telegram account our own
    // server confirmed and signed into the token. Anything else gets no role, no member record
    // and no claim attempt: the gate keeps it out of the app and the rules refuse its reads. The
    // owner address is the remaining exception, so the owner can never be locked out of his site.
    const identityConfirmed = isConfirmedIdentity(s);
    if (!identityConfirmed && !isOwnerEmail) {
      setRole(null);
      return;
    }
    await guarded(roles.ensureMember(s.uid, s.email, { phone: s.phone ?? null, telegramId: s.telegramId ?? null }), 9000).catch(() => undefined);

    let owners: string[];
    try {
      owners = await guarded(roles.getOwners(), 9000);
    } catch (e) {
      if (cachedRole) {
        setRole(cachedRole.value);
        setRoleStale(true);
        return;
      }
      // Cannot even read the register (usually rules or network). Do not pretend: keep the
      // member role and report the real error.
      const memberRole = await roles.getMember(s.uid).catch(() => null);
      setRole(memberRole ?? 'user');
      setClaim({ state: 'refused', phase: 'read', code: errorCode(e), message: errorText(e), emailVerified: s.emailVerified });
      return;
    }

    if (isOwnerEmail && !owners.includes(s.uid) && appConfig.features.ownerClaim) {
      if (owners.length === 0) {
        // First run: the configured owner email claims the owners register. Security Rules only
        // allow this for that address, only while the register is empty, and only once the
        // account's email is verified. If the server refuses, keep the reason.
        try {
          await roles.claimFirstFullOwner(s.uid);
          owners = await roles.getOwners();
          if (owners.includes(s.uid)) setClaim({ state: 'claimed' });
          else
            setClaim({
              state: 'refused',
              phase: 'claim',
              code: 'claim-not-saved',
              message: 'the owners register was written but this account is not in it',
              emailVerified: s.emailVerified,
            });
        } catch (e) {
          setClaim({ state: 'refused', phase: 'claim', code: errorCode(e), message: errorText(e), emailVerified: s.emailVerified });
        }
      } else {
        // Someone (or a console edit) already created the register with a different account.
        setClaim({ state: 'mismatch' });
      }
    }

    // A pending invite for this verified address is claimed on sign-in. Unverified addresses
    // never claim (the rules refuse it too); the account page offers verification instead.
    if (!owners.includes(s.uid) && s.email && s.emailVerified) {
      const inv = await roles.myInvite(s.email).catch(() => null);
      if (inv) {
        try {
          await roles.acceptInvite(s.uid, s.email, inv);
          setInvite({ state: 'accepted', role: inv });
          if (inv === 'full_owner') owners = await roles.getOwners();
        } catch (e) {
          setInvite({ state: 'failed', code: errorCode(e) });
        }
      }
    }

    if (owners.includes(s.uid)) {
      setRole('full_owner');
      saveRole(s.uid, 'full_owner');
      return;
    }
    const memberRole = await guarded(roles.getMember(s.uid), 9000).catch(() => cachedRole ? cachedRole.value : null);
    setRole(memberRole ?? 'user');
    saveRole(s.uid, memberRole ?? 'user');
  }, []);

  useEffect(() => {
    resolveRole(session);
  }, [session, resolveRole]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', lang === 'ar' ? '\u0645\u0643\u062a\u0628\u0629 \u0645\u0631\u062a\u0628\u0629 \u0644\u0623\u062f\u0648\u0627\u062a \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064a: \u0643\u0644 \u0623\u062f\u0627\u0629 \u0641\u064a \u0642\u0633\u0645\u0647\u0627\u060c \u0628\u0623\u0633\u0645\u0627\u0621 \u0625\u0646\u062c\u0644\u064a\u0632\u064a\u0629 \u0648\u0634\u0631\u062d \u0628\u0627\u0644\u0645\u0635\u0631\u064a.' : 'An organised library of AI tools: every tool in its own section, with English names and plain explanations.');
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* storage blocked: the switch still works for this visit */
    }
    const s = auth.current();
    if (!s) return;
    // The choice is already on this device; the account copy can wait for the network.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) queueLang(s.uid, l);
    else void guarded(roles.setMyLang(s.uid, l), 9000).catch(() => queueLang(s.uid, l));
  }, []);

  const setDefaultLang = useCallback(async (l: Lang) => {
    await roles.setDefaultLang(l);
    setDefaultLangState(l);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      lang,
      setLang,
      defaultLang,
      setDefaultLang,
      t: makeT(lang),
      session,
      role,
      isFullOwner: permissions.manageOwners(role),
      canEdit: permissions.editLibrary(role),
      ready,
      authReady: authPhase !== 'pending',
      authPhase,
      retryAuth: () => setAuthNonce((n) => n + 1),
      useSavedCopy: () => {
        const saved = readSession();
        if (saved) {
          setSession(saved.value);
          setSessionFromCache(true);
        }
        movePhase('degraded');
      },
      roleStale,
      sessionFromCache,
      claim,
      invite,
      emailVerified: Boolean(session?.emailVerified),
      needsVerification:
        !!session &&
        !isConfirmedIdentity(session) &&
        !(!!appConfig.ownerEmail && !!session.email && session.email.toLowerCase() === appConfig.ownerEmail.toLowerCase()),
      ownerEmailMatches:
        !!appConfig.ownerEmail && !!session?.email && session.email.toLowerCase() === appConfig.ownerEmail.toLowerCase(),
      sendVerification: async () => {
        await auth.sendVerificationEmail();
      },
      refreshAccount: async () => {
        await auth.reload();
        await resolveRole(auth.current());
      },
      refreshRole: () => resolveRole(auth.current()),
      signOut: async () => {
        await auth.signOut().catch(() => undefined);
        saveSession(null);
        setSessionFromCache(false);
        setRole(null);
        setClaim({ state: 'idle' });
        setInvite({ state: 'none' });
      },
    }),
    [lang, setLang, defaultLang, setDefaultLang, session, role, ready, authPhase, claim, invite, resolveRole, roleStale, sessionFromCache, movePhase],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const v = useContext(StoreCtx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
