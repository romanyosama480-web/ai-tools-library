import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { auth, type Session } from '../auth';
import { roles } from '../data/roles';
import { appConfig, type Lang } from '../config/appConfig';
import { makeT, type TKey } from '../i18n';
import { permissions, type Role } from '../roles';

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
  refreshRole: () => Promise<void>;
  signOut: () => Promise<void>;
};

const StoreCtx = createContext<Ctx | null>(null);
const LANG_KEY = 'eai.lang';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(auth.current());
  const [role, setRole] = useState<Role | null>(null);
  const [defaultLang, setDefaultLangState] = useState<Lang>(appConfig.defaultLang);
  const [lang, setLangState] = useState<Lang>((localStorage.getItem(LANG_KEY) as Lang) || appConfig.defaultLang);
  const [ready, setReady] = useState(false);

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

  useEffect(() => auth.onChange(setSession), []);

  const resolveRole = useCallback(async (s: Session | null) => {
    if (!s) {
      setRole(null);
      return;
    }
    await roles.ensureMember(s.uid, s.email).catch(() => undefined);
    let owners = await roles.getOwners().catch(() => [] as string[]);
    // First run: the configured owner email claims the owners register. Security Rules only
    // allow this for that address, and only while the register is empty.
    if (owners.length === 0 && s.email && s.email.toLowerCase() === appConfig.ownerEmail.toLowerCase()) {
      await roles.claimFirstFullOwner(s.uid).catch(() => undefined);
      owners = await roles.getOwners().catch(() => [] as string[]);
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
      refreshRole: () => resolveRole(auth.current()),
      signOut: async () => {
        await auth.signOut();
        setRole(null);
      },
    }),
    [lang, setLang, defaultLang, setDefaultLang, session, role, ready, resolveRole],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const v = useContext(StoreCtx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
