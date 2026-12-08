import React, { useEffect, useState } from 'react';
import { auth, type Session } from '../auth';
import { isConfirmedIdentity, useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { roleLabels } from '../roles';
import { Badge, Btn, Notice } from '../ui/kit';
import { GoogleIcon, MailIcon, MicrosoftIcon, PhoneIcon, TelegramIcon } from '../ui/authicons';
import { NetError, guarded, isNetError, netFetch, netMessage } from '../app/net';

import { AccountPanel, LinkTelegramCard } from './account-panel';
import { Avatar, authErrorKey, DRAFT_KEY, type Draft, initials, readDraft, readRecent, type Recent, RECENT_KEY, rememberAccount } from './accountShared';

// The provider domains each door speaks for, so a switch can drop the address the other door left.
const GOOGLE_DOMAINS = ['gmail.com', 'googlemail.com'];
const OTHER_PROVIDER_DOMAINS = ['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'outlook.sa'];

export function SignInPage() {
  const { t, session, lang } = useStore();
  const draft = readDraft();
  const [mode, setMode] = useState<'in' | 'up'>(draft.mode === 'up' ? 'up' : 'in');
  const [email, setEmail] = useState(typeof draft.email === 'string' ? draft.email : '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [recent, setRecent] = useState<Recent[]>(readRecent());
  // Email sign-up is two steps: ask for a code, then create the account only once the code is
  // right. Nothing is created for an address nobody has proved they can read.
  const [stage, setStage] = useState<'form' | 'code'>(draft.stage === 'code' ? 'code' : 'form');
  const [code, setCode] = useState('');
  const [emailKind, setEmailKind] = useState<'any' | 'google' | 'microsoft'>('any');
  // Set when the visitor took the code door instead of typing a password. Sign-up then makes
  // the account from the code alone, so there is no password to ask for.
  const [codeOnly, setCodeOnly] = useState(Boolean(draft.codeOnly));
  // Whatever step the person reached is written down, so a reload does not start them over.
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ email, mode, stage, codeOnly } satisfies Draft));
    } catch {
      /* storage blocked: the form still works for this visit */
    }
  }, [email, mode, stage, codeOnly]);

  // Two Telegram doors share one state machine: a confirmed number (the fifth option) and a
  // confirmed Telegram account (the sixth option). Both end at the same server-minted session.
  const [tgMode, setTgMode] = useState<'phone' | 'identity' | null>(null);
  const [tgStage, setTgStage] = useState<'off' | 'waiting' | 'code' | 'signing' | 'done' | 'expired'>('off');
  const [tgToken, setTgToken] = useState('');
  const [tgLink, setTgLink] = useState('');
  const [tgShown, setTgShown] = useState('');
  const [tgCode, setTgCode] = useState('');
  const [tgErr, setTgErr] = useState('');
  const [tgBusy, setTgBusy] = useState(false);
  const [tgNoKey, setTgNoKey] = useState(false);
  const [msNote, setMsNote] = useState(false);

  const resetTg = () => {
    setTgMode(null);
    setTgStage('off');
    setTgToken('');
    setTgLink('');
    setTgShown('');
    setTgCode('');
    setTgErr('');
    setTgNoKey(false);
  };

  // One tap opens a door and the same tap closes it again. Nothing in this gate is a one-way
  // trip, so a person who opened the wrong row gets out with the control they used to get in.
  const openEmailDoor = (kind: 'google' | 'microsoft') => {
    setStage('form');
    setCode('');
    setCodeOnly(false);
    const next = emailKind === kind ? 'any' : kind;
    setEmailKind(next);
    // Switching doors must not carry the other provider's address into this one: tapping the
    // Microsoft row while the field holds someone@gmail.com used to leave the gmail address
    // sitting under a placeholder that asks for outlook.com.
    if (next !== 'any') {
      const domain = (email.split('@')[1] || '').toLowerCase();
      const other = next === 'google' ? OTHER_PROVIDER_DOMAINS : GOOGLE_DOMAINS;
      if (domain && other.includes(domain)) setEmail('');
    }
  };
  // A Telegram door keeps its own row in place and puts its panel under it, so the row itself
  // is the close control. Same for the two email doors above.
  const phoneDoorOpen = tgMode === 'phone' && tgStage !== 'off';
  const tgDoorOpen = tgMode === 'identity' && tgStage !== 'off';

  // The server mints a session only for what Telegram itself confirmed. If its signing key is
  // not configured yet, the door says so instead of pretending the person is signed in.
  const finishTg = async (token: string) => {
    setTgStage('signing');
    setTgErr('');
    try {
      // Signed in already, with the linking door on: attach this Telegram identity to the
      // account in front of us instead of opening a second one for it.
      if (appConfig.features.tgLink && auth.current()) {
        const idToken = await auth.idToken();
        const lr = await netFetch('/api/tg/link', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ token }),
        });
        const lj = (await lr.json().catch(() => ({}))) as { ok?: boolean; error?: string; telegram?: { shown?: string } };
        if (!lr.ok || !lj.ok) {
          setTgErr(
            t(
              lj.error === 'already_linked'
                ? 'tgAlreadyLinked'
                : lj.error === 'expired' || lj.error === 'not_verified'
                  ? 'phoneExpired'
                  : 'phoneUnavailable',
            ),
          );
          setTgStage('expired');
          return;
        }
        setTgShown(lj.telegram?.shown || '');
        setTgStage('done');
        return;
      }
      const r = await netFetch('/api/tg/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; customToken?: string; error?: string };
      if (!r.ok || !j.ok || !j.customToken) {
        if (j.error === 'not_configured' || r.status === 503) {
          setTgNoKey(true);
          setTgStage('done');
          return;
        }
        setTgErr(j.error === 'not_verified' ? t('phoneExpired') : t('phoneUnavailable'));
        setTgStage(j.error === 'not_verified' || j.error === 'expired' ? 'expired' : 'done');
        return;
      }
      await auth.signInCustom(j.customToken);
    } catch (e) {
      setTgErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
      // A dropped connection is not an expired link: keep the token so the retry works.
      setTgStage(isNetError(e) ? 'off' : 'expired');
    }
  };

  // While the visitor is in Telegram, this tab asks the server what happened there.
  // It stops on its own when the stage changes or the session expires.
  useEffect(() => {
    if (tgStage !== 'waiting' || !tgToken) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await netFetch(`/api/tg/status?token=${tgToken}`, {}, { timeout: 8000 });
        const j = (await r.json().catch(() => ({}))) as { status?: string; phone?: string };
        if (stop) return;
        if (j.status === 'identity_confirmed') {
          void finishTg(tgToken);
          return;
        }
        if (j.status === 'code_sent') {
          setTgShown(j.phone || '');
          setTgStage('code');
          return;
        }
        if (j.status === 'expired') {
          setTgStage('expired');
          return;
        }
      } catch {
        /* keep waiting */
      }
      if (!stop) timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 2000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [tgStage, tgToken]);

  if (session) {
    return (
      <section>
        <AccountPanel />
        <LinkTelegramCard />
      </section>
    );
  }

  const run = async (fn: () => Promise<void>, okMsg = '') => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      // Firebase's own calls retry quietly for a long time; bounded here so the button never
      // spins for ever when the account service is unreachable.
      await guarded(fn(), 20000);
      setMsg(okMsg);
    } catch (e: any) {
      const raw = String(e?.message || '');
      if (isNetError(e)) {
        setErr(netMessage(e.kind, lang));
        // The message sits under the options; bring it into view so a failure is never
        // something the person has to go looking for.
        requestAnimationFrame(() => document.querySelector('.gate [role="alert"], .gate .notice')?.scrollIntoView({ block: 'center' }));
        return;
      }
      if (raw.startsWith('otp')) {
        setErr(t(raw as any));
        return;
      }
      const key = authErrorKey(String(e?.code || ''));
      setErr(key === 'errOther' ? `${t(key)} ${String(e?.code || e?.message || e)}` : t(key));
      requestAnimationFrame(() => document.querySelector('.gate [role="alert"], .gate .notice')?.scrollIntoView({ block: 'center' }));
    } finally {
      setBusy(false);
    }
  };
  const otpErrorKey = (raw: string): import('../i18n').TKey => {
    switch (raw) {
      case 'wrong':
        return 'otpWrong';
      case 'expired':
        return 'otpExpired';
      case 'too_many':
        return 'otpTooMany';
      case 'rate_limited':
        return 'otpRateLimited';
      case 'not_configured':
        return 'otpNotConfigured';
      case 'bad_email':
        return 'otpBadEmail';
      case 'no_account':
        return 'otpNoAccount';
      default:
        return 'otpSendFailed';
    }
  };
  const postOtp = async (path: 'send' | 'verify') => {
    const r = await netFetch(`/api/otp/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(path === 'send' ? { email } : { email, code: code.trim() }),
    });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (j.error === 'offline') throw new NetError('offline');
    if (!r.ok || !j.ok) throw new Error(otpErrorKey(String(j.error || 'send_failed')));
  };
  // The code door, on the sign-in tab: the same six digits that prove the address also open
  // the account that address belongs to. The server decides whose account that is.
  const signInWithCode = async (create: boolean) => {
    const r = await netFetch('/api/otp/signin', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, code: code.trim(), create }),
    });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; customToken?: string; error?: string };
    if (j.error === 'offline') throw new NetError('offline');
    if (!r.ok || !j.ok || !j.customToken) throw new Error(`otp_${String(j.error || 'send_failed')}`);
    await auth.signInCustom(j.customToken);
    setStage('form');
    setCode('');
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'in') {
      if (stage === 'code') {
        run(() => signInWithCode(false));
        return;
      }
      run(() => auth.signInEmail(email, password));
      return;
    }
    if (!appConfig.features.otpCodes) {
      // No code sender configured: the address is proven with Firebase's own verification email.
      run(() => auth.signUpEmail(email, password));
      return;
    }
    if (stage === 'form') {
      run(async () => {
        setCodeOnly(false);
        await postOtp('send');
        setStage('code');
      }, t('otpSent'));
      return;
    }
    if (codeOnly) {
      run(async () => {
        await signInWithCode(true);
        setCodeOnly(false);
      });
      return;
    }
    run(async () => {
      await postOtp('verify');
      await auth.signUpEmail(email, password);
      setStage('form');
      setCode('');
    });
  };
  const emailForm = (
      <form className="auth-form" id={emailKind === 'microsoft' ? 'gate-microsoft-email-panel' : 'gate-google-email-panel'} onSubmit={submit} data-testid="email-form">
        {stage === 'code' ? (
          <>
            <p className="otp-lead">
              {t('otpLead')} <bdi>{email}</bdi>
            </p>
            <label className="af"><span>{t('otpLabel')}</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </label>
            <Btn type="submit" disabled={busy || code.length !== 6}>{t('otpVerifyBtn')}</Btn>
            <button type="button" className="linkish" disabled={busy} onClick={() => run(async () => { await postOtp('send'); }, t('otpSent'))}>
              {t('otpResend')}
            </button>
            <button type="button" className="linkish" disabled={busy} onClick={() => { setStage('form'); setCodeOnly(false); setCode(''); setMsg(''); setErr(''); }}>
              {t('otpBack')}
            </button>
          </>
        ) : (
          <>
            <label className="af"><span>{t('email')}</span>
              <input
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                dir="ltr"
                placeholder={emailKind === 'google' ? 'name@gmail.com' : emailKind === 'microsoft' ? 'name@outlook.com' : ''}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="af"><span>{t('password')}</span>
              <span className="pw">
                <input type={show ? 'text' : 'password'} required minLength={mode === 'up' ? 8 : undefined} dir="ltr" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="pw-toggle" onClick={() => setShow(!show)}>{show ? t('hidePassword') : t('showPassword')}</button>
              </span>
              {mode === 'up' && <small>{t('passwordHint')}</small>}
            </label>
            <button type="button" className="linkish" data-testid="code-instead" disabled={busy || !email} onClick={() => run(async () => { setCodeOnly(true); await postOtp('send'); setStage('code'); }, t('otpSent'))}>
              {t('codeInstead')}
            </button>
            <Btn type="submit" disabled={busy}>{mode === 'in' ? t('signIn') : t('createAccount')}</Btn>
            {mode === 'in' && (
              <button type="button" className="linkish" disabled={busy || !email} onClick={() => run(() => auth.resetPassword(email), t('resetSent'))}>
                {t('resetPassword')}
              </button>
            )}
          </>
        )}
      </form>
  );
  const startTg = async (mode: 'phone' | 'identity') => {
    setTgMode(mode);
    setTgErr('');
    setTgNoKey(false);
    setTgBusy(true);
    try {
      const r = await netFetch('/api/tg/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; token?: string; link?: string };
      if (!r.ok || !j.ok || !j.token || !j.link) throw new Error('start_failed');
      setTgToken(j.token);
      setTgLink(j.link);
      setTgCode('');
      setTgShown('');
      setTgStage('waiting');
    } catch (e) {
      setTgErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
      setTgStage('off');
    } finally {
      setTgBusy(false);
    }
  };

  const verifyTg = async () => {
    setTgErr('');
    setTgBusy(true);
    try {
      const r = await netFetch('/api/tg/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: tgToken, code: tgCode.trim() }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; phone?: string };
      if (!r.ok || !j.ok) {
        const key =
          j.error === 'wrong' ? 'phoneWrong' : j.error === 'expired' || j.error === 'no_code' ? 'phoneExpired' : j.error === 'too_many' ? 'phoneTooMany' : 'phoneUnavailable';
        setTgErr(t(key));
        if (j.error === 'expired' || j.error === 'no_code' || j.error === 'too_many') setTgStage('expired');
        return;
      }
      setTgShown(j.phone || '');
      await finishTg(tgToken);
    } catch (e) {
      setTgErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
    } finally {
      setTgBusy(false);
    }
  };

  const useRecent = (r: Recent) => {
    if (r.provider === 'google') run(() => auth.signInGoogle());
    else if (r.provider === 'microsoft') run(() => auth.signInMicrosoft());
    else {
      setMode('in');
      setEmail(r.email);
    }
  };

  // One panel, two doors. The phone door adds the code step; the Telegram door has none.
  const tgPanel = (
    <div className="phone-panel" id={tgMode === 'identity' ? 'gate-tg-panel' : 'gate-phone-panel'} data-testid={tgMode === 'identity' ? 'tg-panel' : 'phone-panel'}>
      {tgStage === 'waiting' && (
        <>
          <p className="phone-lead">{tgMode === 'identity' ? t('tgIdentityWaitLead') : t('phoneWaitLead')}</p>
          <a className="btn phone-open" href={tgLink} target="_blank" rel="noreferrer">{t('phoneOpenTelegram')}</a>
          <p className="hint">{tgMode === 'identity' ? t('tgIdentityWaitHint') : t('phoneWaitHint')}</p>
          <button type="button" className="linkish" onClick={resetTg}>{t('phoneCancel')}</button>
        </>
      )}
      {tgStage === 'code' && (
        <>
          <p className="phone-lead">
            {t('phoneCodeLead')} <bdi dir="ltr">{tgShown}</bdi>
          </p>
          <label className="af"><span>{t('otpLabel')}</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              value={tgCode}
              onChange={(e) => setTgCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            />
          </label>
          <Btn type="button" disabled={tgBusy || tgCode.length !== 6} onClick={verifyTg}>{t('otpVerifyBtn')}</Btn>
        </>
      )}
      {tgStage === 'signing' && <p className="phone-lead">{t('tgSigningIn')}</p>}
      {tgStage === 'done' && (
        <div className="phone-done">
          <Badge tone="accent">{tgMode === 'identity' ? t('tgIdentityDone') : t('phoneConfirmed')}</Badge>
          {tgShown && <p className="phone-lead" dir="ltr"><bdi>{tgShown}</bdi></p>}
          <p className="hint">{tgMode === 'identity' ? t('tgIdentityNote') : t('phoneConfirmedNote')}</p>
          {tgNoKey && <p className="hint">{t('tgNoKey')}</p>}
        </div>
      )}
      {tgStage === 'expired' && (
        <>
          <p className="phone-lead">{t('phoneExpired')}</p>
          <Btn type="button" disabled={tgBusy} onClick={() => startTg(tgMode || 'phone')}>{t('phoneRestart')}</Btn>
        </>
      )}
      {tgErr && <Notice tone="error">{tgErr}</Notice>}
    </div>
  );

  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <h2 id="auth-title" className="auth-title">{stage === 'code' ? t('otpTitle') : mode === 'in' ? t('welcomeBack') : t('createTitle')}</h2>
      <p className="auth-sub">{appConfig.features.requireLogin ? (appConfig.features.microsoftSignIn ? t('gateNote') : t('gateNoteNoMs')) : t('needAccount')}</p>

      <div className="auth-tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')} type="button">{t('tabSignIn')}</button>
        <button role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')} type="button">{t('tabSignUp')}</button>
      </div>

      {recent.length > 0 && mode === 'in' && (
        <div className="recent">
          <p className="recent-label">{t('recentAccounts')}</p>
          {recent.map((r) => (
            <div className="recent-row" key={r.email}>
              <button type="button" className="recent-main" disabled={busy} onClick={() => useRecent(r)}>
                <span className="avatar" aria-hidden="true">{r.email.slice(0, 1).toUpperCase()}</span>
                <span className="recent-text"><bdi>{r.email}</bdi><small>{r.provider === 'google' ? t('viaGoogle') : r.provider === 'microsoft' ? t('viaMicrosoft') : t('viaPassword')}</small></span>
              </button>
              <button type="button" className="recent-x" aria-label={t('forget')} onClick={() => {
                const n = readRecent().filter((x) => x.email !== r.email);
                localStorage.setItem(RECENT_KEY, JSON.stringify(n));
                setRecent(n);
              }}>×</button>
            </div>
          ))}
        </div>
      )}

      <div className="gate-list">
        {/* 1 and 2: an email account. Password now; the code step sits behind one switch. */}
        <button
          type="button"
          className={`oauth-btn gate-opt${emailKind === 'google' ? ' on' : ''}`}
          aria-expanded={emailKind === 'google'}
          aria-controls="gate-google-email-panel"
          onClick={() => openEmailDoor('google')}
          data-testid="opt-google-email"
        >
          <GoogleIcon /> <span>{t(mode === 'in' ? 'optGoogleEmailIn' : 'optGoogleEmailUp')}</span>
        </button>
        {emailKind === 'google' && emailForm}
        <button
          type="button"
          className={`oauth-btn gate-opt${emailKind === 'microsoft' ? ' on' : ''}`}
          aria-expanded={emailKind === 'microsoft'}
          aria-controls="gate-microsoft-email-panel"
          onClick={() => openEmailDoor('microsoft')}
          data-testid="opt-microsoft-email"
        >
          <MicrosoftIcon /> <span>{t(mode === 'in' ? 'optMicrosoftEmailIn' : 'optMicrosoftEmailUp')}</span>
        </button>
        {emailKind === 'microsoft' && emailForm}
        {/* 3: Google, no password. */}
        <button type="button" className="oauth-btn" disabled={busy} onClick={() => run(() => auth.signInGoogle())} data-testid="opt-google-link">
          <GoogleIcon /> <span>{t('optLinkGoogle')}</span>
        </button>
        {/* 4: Microsoft, no password. Always visible, with its state written beside it. */}
        <button
          type="button"
          className="oauth-btn"
          aria-describedby="ms-link-note"
          aria-expanded={msNote}
          onClick={() => setMsNote((v) => !v)}
          data-testid="opt-microsoft-link"
        >
          <MicrosoftIcon /> <span>{t('optLinkMicrosoft')}</span>
          <span className="gate-soon" data-testid="ms-link-soon">{t('msSoon')}</span>
        </button>
        {msNote && <p className="gate-wait" id="ms-link-note" data-testid="ms-note-detail">{t('msPendingDetail')}</p>}
        {/* 5 and 6: the two Telegram doors, each with its own panel in place of its button. */}
        <button
          type="button"
          className={`oauth-btn gate-opt${phoneDoorOpen ? ' on' : ''}`}
          aria-expanded={phoneDoorOpen}
          aria-controls="gate-phone-panel"
          onClick={() => { if (phoneDoorOpen) resetTg(); else void startTg('phone'); }}
          data-testid="phone-option"
        >
          <PhoneIcon /> <span>{t('optPhoneTelegram')}</span>
        </button>
        {phoneDoorOpen && tgPanel}
        <button
          type="button"
          className={`oauth-btn gate-opt${tgDoorOpen ? ' on' : ''}`}
          aria-expanded={tgDoorOpen}
          aria-controls="gate-tg-panel"
          onClick={() => { if (tgDoorOpen) resetTg(); else void startTg('identity'); }}
          data-testid="tg-option"
        >
          <TelegramIcon /> <span>{t('tgIdentityOption')}</span>
        </button>
        {tgDoorOpen && tgPanel}
      </div>




      {msg && <Notice tone="plain">{msg}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
    </section>
  );
}
