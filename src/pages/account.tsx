import React, { useEffect, useState } from 'react';
import { auth, type Session } from '../auth';
import { isConfirmedIdentity, useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { roleLabels } from '../roles';
import { Badge, Btn, Notice } from '../ui/kit';
import { GoogleIcon, MailIcon, MicrosoftIcon, PhoneIcon, TelegramIcon } from '../ui/authicons';
import { NetError, guarded, isNetError, netFetch, netMessage } from '../app/net';

import { Avatar, authErrorKey, initials, readRecent, RECENT_KEY, rememberAccount, VERIFY_SEND_FAILED, VERIFY_SENT_AT, VERIFY_MAIL_EVENT } from './accountShared';

// The sign-in door lives in its own file now; every existing import of it still works.
import { SignInPage } from './signin';
export { SignInPage };

export { authErrorKey, rememberAccount } from './accountShared';


import { AccountPanel, LinkTelegramCard } from './account-panel';

export function AccountPage() {
  const { t, session } = useStore();
  if (!session) return <SignInPage />;
  return (
    <section>
      <h1>{t('accountTitle')}</h1>
      <AccountPanel />
      <LinkTelegramCard />
    </section>
  );
}

// The wall an email/password account meets until it confirms the address.
// Firebase creates the account before anyone proves they own the address, so this screen is what
// turns "any email works" into "the address has to be yours": no library, no account page, no
// admin, and the Firestore rules refuse the same account's reads until email_verified is true.
// The owner address is let through by the shell, so the owner can never lock himself out.
export function VerifyEmailWall() {
  const { t, session, lang, sendVerification, refreshAccount, signOut } = useStore();
  const [busy, setBusy] = useState<'send' | 'refresh' | 'out' | null>(null);
  const [sent, setSent] = useState('');
  const [still, setStill] = useState(false);
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(0);
  // True when the confirmation mail could not be sent while the account was being created. Read
  // once, on mount: the gate hands the person straight here from the sign-up screen.
  const [sendFailed, setSendFailed] = useState(false);
  useEffect(() => {
    const read = () => {
      let at = 0;
      let failed = false;
      try {
        at = Number(sessionStorage.getItem(VERIFY_SENT_AT) || 0);
        failed = sessionStorage.getItem(VERIFY_SEND_FAILED) === '1';
      } catch {
        /* storage blocked: the resend button below is still the way out */
      }
      setSendFailed(failed);
      // A link was just mailed by the sign-up screen, so the countdown starts from that send
      // rather than from zero: the same second must not fire a second mail.
      const spent = at ? Math.max(0, Math.floor((Date.now() - at) / 1000)) : 60;
      if (spent < 60) setLeft(60 - spent);
    };
    read();
    window.addEventListener(VERIFY_MAIL_EVENT, read);
    return () => window.removeEventListener(VERIFY_MAIL_EVENT, read);
  }, []);

  // A short wait between sends: the mail provider rate-limits hard, and a person who taps twice
  // should get a clear countdown instead of a "too many requests" error.
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setInterval(() => setLeft((n) => (n > 0 ? n - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [left > 0]);

  const doSend = async () => {
    setBusy('send');
    setErr('');
    setSent('');
    setStill(false);
    try {
      await guarded(sendVerification(), 20000);
      setSent(t('verificationSent'));
      setLeft(60);
      setSendFailed(false);
      try {
        sessionStorage.removeItem(VERIFY_SEND_FAILED);
        sessionStorage.setItem(VERIFY_SENT_AT, String(Date.now()));
      } catch {
        /* storage blocked */
      }
    } catch (e: any) {
      // Not "server problem, try later": a mail that did not go out is a mail that did not go
      // out, and pressing again is the fix, so the screen says exactly that.
      setSendFailed(true);
      setErr(isNetError(e) ? netMessage(e.kind, lang) : t('verificationFailed'));
    } finally {
      setBusy(null);
    }
  };
  const doRefresh = async () => {
    setBusy('refresh');
    setErr('');
    setSent('');
    setStill(false);
    try {
      await guarded(refreshAccount(), 20000);
      const now = auth.current();
      if (now && !now.emailVerified) setStill(true);
    } finally {
      setBusy(null);
    }
  };
  const doOut = async () => {
    setBusy('out');
    try {
      await signOut();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="verify-wall" data-testid="verify-wall">
      <h2 className="auth-title">{t('verifyTitle')}</h2>
      <p className="auth-sub">{t('verifyLead')}</p>
      {session?.email ? <p className="verify-mail"><bdi>{session.email}</bdi></p> : null}
      {sendFailed && <Notice tone="error">{t('verifySendFailed')}</Notice>}
      <p className="auth-sub">{t('verifySteps')}</p>
      <div className="row">
        <Btn disabled={busy !== null || left > 0} onClick={doSend}>
          {t('verifyResend')}{left > 0 ? ` · ${left}s` : ''}
        </Btn>
        <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>{t('iVerified')}</Btn>
      </div>
      {sent && <Notice tone="plain">{sent}</Notice>}
      {still && <Notice tone="warn">{t('verifyStill')}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      <p className="hint">{t('verifyWhy')}</p>
      <button type="button" className="linkish" disabled={busy !== null} onClick={doOut}>{t('verifyWrongEmail')}</button>
    </div>
  );
}


