import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { auth, type Session } from '../auth';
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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(auth.current());
  const [role, setRole] = useState<Role | null>(null);
  const [claim, setClaim] = useState<ClaimState>({ state: 'idle' });
  const [invite, setInvite] = useState<InviteState>({ state: 'none' });
  const [defaultLang, setDefaultLangState] = useState<Lang>(appConfig.defaultLang);
  const [lang, setLangState] = useState<Lang>((localStorage.getItem(LANG_KEY) as Lang) || appConfig.defaultLang);
  const [ready, setReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  // One read of the owner-set default, so a visitor gets it on first paint.
  useEffect(() => {
    roles
      .getDefaultLang()
      .then((l) => {
        setDefaultLangState(l);
        if (!localStorage.getItem(LANG_KEY)) setLangState(l);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    auth.ready().catch(() => undefined).finally(() => setAuthReady(true));
    return auth.onChange(setSession);
  }, []);

  const resolveRole = useCallback(async (s: Session | null) => {
    setClaim({ state: 'idle' });
    setInvite({ state: 'none' });
    if (!s) {
      setRole(null);
      return;
    }
    const isOwnerEmail = !!s.email && s.email.toLowerCase() === appConfig.ownerEmail.toLowerCase();
    // A confirmed identity is either a verified address, or a number / Telegram account our own
    // server confirmed and signed into the token. Anything else gets no role, no member record
    // and no claim attempt: the gate keeps it out of the app and the rules refuse its reads. The
    // owner address is the remaining exception, so the owner can never be locked out of his site.
    const identityConfirmed = isConfirmedIdentity(s);
    if (!identityConfirmed && !isOwnerEmail) {
      setRole(null);
      return;
    }
    await roles.ensureMember(s.uid, s.email, { phone: s.phone ?? null, telegramId: s.telegramId ?? null }).catch(() => undefined);

    let owners: string[];
    try {
      owners = await roles.getOwners();
    } catch (e) {
      // Cannot even read the register (usually rules or network). Do not pretend: keep the
      // member role and report the real error.
      const memberRole = await roles.getMember(s.uid).catch(() => null);
      setRole(memberRole ?? 'user');
      setClaim({ state: 'refused', phase: 'read', code: errorCode(e), message: errorText(e), emailVerified: s.emailVerified });
      return;
    }

    if (isOwnerEmail && !owners.includes(s.uid)) {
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
      return;
    }
    const memberRole = await roles.getMember(s.uid).catch(() => null);
    setRole(memberRole ?? 'user');
  }, []);

  useEffect(() => {
    resolveRole(session);
  }, [session, resolveRole]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem(LANG_KEY, l);
    const s = auth.current();
    if (s) roles.setMyLang(s.uid, l).catch(() => undefined);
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
      authReady,
      claim,
      invite,
      emailVerified: Boolean(session?.emailVerified),
      needsVerification:
        !!session &&
        !isConfirmedIdentity(session) &&
        !(!!session.email && session.email.toLowerCase() === appConfig.ownerEmail.toLowerCase()),
      ownerEmailMatches: !!session?.email && session.email.toLowerCase() === appConfig.ownerEmail.toLowerCase(),
      sendVerification: async () => {
        await auth.sendVerificationEmail();
      },
      refreshAccount: async () => {
        await auth.reload();
        await resolveRole(auth.current());
      },
      refreshRole: () => resolveRole(auth.current()),
      signOut: async () => {
        await auth.signOut();
        setRole(null);
        setClaim({ state: 'idle' });
        setInvite({ state: 'none' });
      },
    }),
    [lang, setLang, defaultLang, setDefaultLang, session, role, ready, authReady, claim, invite, resolveRole],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const v = useContext(StoreCtx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
