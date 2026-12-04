import React, { useState } from 'react';
import { auth } from '../auth';
import { useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { roleLabels } from '../roles';
import { Btn, Field, Notice } from '../ui/kit';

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
  const { t, session, role, signOut } = useStore();
  if (!session) return null;
  return (
    <div className="panel">
      <p>
        {t('role')}: <strong>{role ? roleLabels[role][useStore().lang] : '—'}</strong>
      </p>
      <div className="row">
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
