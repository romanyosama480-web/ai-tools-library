import React, { useState } from 'react';
import { auth } from '../auth';
import { useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { roleLabels } from '../roles';
import { Badge, Btn, Field, Notice } from '../ui/kit';

export function SignInPage() {
  const { t, session } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (session) {
    return (
      <section>
        <h1>{t('account')}</h1>
        <p>
          <bdi>{session.email}</bdi>
        </p>
        <AccountPanel />
      </section>
    );
  }

  const run = async (fn: () => Promise<void>, okMsg: string) => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await fn();
      setMsg(okMsg);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="authbox">
      <h1>{t('signIn')}</h1>
      <p className="notice">{t('needAccount')}</p>
      <Field label={t('email')} value={email} onChange={setEmail} type="email" autoComplete="email" />
      <Field label={t('password')} value={password} onChange={setPassword} type="password" autoComplete="current-password" />
      <div className="row">
        <Btn disabled={busy} onClick={() => run(() => auth.signInEmail(email, password), '')}>
          {t('signIn')}
        </Btn>
        <Btn kind="ghost" disabled={busy} onClick={() => run(() => auth.signUpEmail(email, password), '')}>
          {t('createAccount')}
        </Btn>
      </div>
      {appConfig.features.googleSignIn && (
        <div className="row">
          <Btn kind="ghost" disabled={busy} onClick={() => run(() => auth.signInGoogle(), '')}>
            {t('continueWithGoogle')}
          </Btn>
        </div>
      )}
      <div className="row">
        <Btn kind="ghost" disabled={busy} onClick={() => run(() => auth.resetPassword(email), 'reset')}>
          {t('resetPassword')}
        </Btn>
      </div>
      <p className="hint">{t('ownerBootstrap')}</p>
      {msg && <Notice tone="plain">{msg}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
    </section>
  );
}

export function AccountPanel() {
  const {
    t,
    lang,
    session,
    role,
    claim,
    emailVerified,
    ownerEmailMatches,
    sendVerification,
    refreshAccount,
    signOut,
  } = useStore();
  const [busy, setBusy] = useState<'send' | 'refresh' | null>(null);
  const [sent, setSent] = useState('');
  const [verifyErr, setVerifyErr] = useState('');

  if (!session) return null;

  const doSend = async () => {
    setBusy('send');
    setVerifyErr('');
    setSent('');
    try {
      await sendVerification();
      setSent(t('verificationSent'));
    } catch (e: any) {
      setVerifyErr(`${t('verificationFailed')} ${String(e?.code || e?.message || e)}`);
    } finally {
      setBusy(null);
    }
  };

  const doRefresh = async () => {
    setBusy('refresh');
    try {
      await refreshAccount();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="panel account">
      <p className="kv">
        <span>{t('role')}</span>
        <strong>{role ? roleLabels[role][lang] : '—'}</strong>
        {claim.state === 'refused' && <Badge tone="warn">{t('claimBadge')}</Badge>}
      </p>
      <p className="kv">
        <span>{t('emailStatus')}</span>
        <bdi>{session.email}</bdi>
        {emailVerified ? <Badge tone="accent">{t('verified')}</Badge> : <Badge tone="warn">{t('notVerified')}</Badge>}
      </p>

      {!emailVerified && (
        <div className="notice notice-warn claim">
          <p>{t('unverifiedNotice')}</p>
          <div className="row">
            <Btn kind="ghost" disabled={busy !== null} onClick={doSend}>
              {t('sendVerification')}
            </Btn>
            <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>
              {t('iVerified')}
            </Btn>
          </div>
          {sent && <Notice tone="plain">{sent}</Notice>}
          {verifyErr && <Notice tone="error">{verifyErr}</Notice>}
        </div>
      )}

      {claim.state === 'refused' && (
        <div className="notice notice-error claim" role="alert">
          <p>
            <strong>{t('claimFailedTitle')}</strong>
          </p>
          <p>{claim.code === 'permission-denied' ? t('claimFailedDenied') : t('claimFailedOther')}</p>
          <p className="hint">
            {t('technicalDetails')}: <bdi className="code">{claim.code}</bdi> · <bdi className="code">{claim.message}</bdi>
          </p>
          <div className="row">
            {!claim.emailVerified && (
              <Btn kind="ghost" disabled={busy !== null} onClick={doSend}>
                {t('sendVerification')}
              </Btn>
            )}
            <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>
              {t('retryClaim')}
            </Btn>
          </div>
          {sent && <Notice tone="plain">{sent}</Notice>}
          {verifyErr && <Notice tone="error">{verifyErr}</Notice>}
        </div>
      )}

      {claim.state === 'mismatch' && (
        <div className="notice notice-warn claim" role="status">
          <p>{t('claimMismatch')}</p>
        </div>
      )}

      {claim.state === 'claimed' && <Notice tone="plain">{t('claimDone')}</Notice>}

      {ownerEmailMatches && claim.state === 'idle' && <p className="hint">{t('ownerBootstrap')}</p>}

      <div className="row">
        <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>
          {t('iVerified')}
        </Btn>
        <Btn kind="ghost" onClick={() => signOut()}>
          {t('signOut')}
        </Btn>
      </div>
    </div>
  );
}

export function AccountPage() {
  const { t, session } = useStore();
  if (!session) return <SignInPage />;
  return (
    <section>
      <h1>{t('account')}</h1>
      <p>
        <bdi>{session.email}</bdi>
      </p>
      <AccountPanel />
    </section>
  );
}
