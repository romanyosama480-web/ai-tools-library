import React, { useEffect, useState } from 'react';
import { auth, type Session } from '../auth';
import { isConfirmedIdentity, useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { roleLabels } from '../roles';
import { Badge, Btn, Notice } from '../ui/kit';
import { GoogleIcon, MailIcon, MicrosoftIcon, PhoneIcon, TelegramIcon } from '../ui/authicons';
import { NetError, guarded, isNetError, netFetch, netMessage } from '../app/net';

import { AccountPanel, LinkTelegramCard } from './account-panel';
import { clearPendingTg, readDeviceId, readPendingTg, savePendingTg } from './tgPending';
import { takeHandoffToken } from './tgHandoff';
import { Avatar, authErrorKey, DRAFT_KEY, type Draft, initials, readDraft, readRecent, type Recent, RECENT_KEY, rememberAccount, noteVerifyMail } from './accountShared';

// The provider domains each door speaks for, so a switch can drop the address the other door left.
const GOOGLE_DOMAINS = ['gmail.com', 'googlemail.com'];
const OTHER_PROVIDER_DOMAINS = ['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'outlook.sa'];

// One Telegram door on the gate. The phone-share door keeps all of its code and its endpoints;
// this flag is the only thing keeping its row off the screen, so it can come back in one line.
const PHONE_DOOR_ON_GATE = true;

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
  const [emailKind, setEmailKind] = useState<'any' | 'google' | 'microsoft'>('any');
  // One decision per screen: the address first, then the password. A new account picks its
  // password before the account exists; Firebase creates it and mails the confirmation link
  // straight after. Nobody gets in until that link is used, and the wall does the holding.
  const [step, setStep] = useState<'email' | 'password' | 'setpw'>('email');
  const [pw2, setPw2] = useState('');
  // A reset link is a mail as well, so it gets the same countdown instead of a button that can be
  // tapped ten times.
  const [resetIn, setResetIn] = useState(0);
  useEffect(() => {
    if (resetIn <= 0) return;
    const id = window.setTimeout(() => setResetIn((n) => n - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resetIn]);
  // Whatever step the person reached is written down, so a reload does not start them over.
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ email, mode } satisfies Partial<Draft>));
    } catch {
      /* storage blocked: the form still works for this visit */
    }
  }, [email, mode]);

  // Two Telegram doors share one state machine: a confirmed number (the fifth option) and a
  // confirmed Telegram account (the sixth option). Both end at the same server-minted session.
  // A restored door is brought into view: on a phone the panel sits under the email form, and a
  // person who comes back should see that the door is still open without hunting for it.
  useEffect(() => {
    if (!tgRestored) return;
    requestAnimationFrame(() => document.querySelector('[data-testid=tg-panel]')?.scrollIntoView({ block: 'center' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A session that is still open is restored from the device: a visitor who went to Telegram and
  // came back to a reloaded tab finds the door open and still listening, instead of a dead screen.
  const [tgRestored] = useState(() => readPendingTg());
  const [tgMode, setTgMode] = useState<'phone' | 'identity' | null>(tgRestored ? tgRestored.mode : null);
  const [tgStage, setTgStage] = useState<'off' | 'waiting' | 'code' | 'signing' | 'done' | 'expired'>(tgRestored ? 'waiting' : 'off');
  const [tgToken, setTgToken] = useState(tgRestored ? tgRestored.token : '');
  const [tgLink, setTgLink] = useState(tgRestored ? tgRestored.link : '');
  const [tgNote, setTgNote] = useState('');
  const [tgShown, setTgShown] = useState('');
  const [tgCode, setTgCode] = useState('');
  const [tgErr, setTgErr] = useState('');
  const [tgBusy, setTgBusy] = useState(false);
  const [tgNoKey, setTgNoKey] = useState(false);
  // Telegram opens links in its own browser, where the account storage can be blocked. Saying so,
  // with the link to copy, is kinder than a sign-in that silently does nothing.
  const [tgInApp, setTgInApp] = useState(false);
  const [tgShareUrl, setTgShareUrl] = useState('');
  // The first characters of the session the page tried, so one screenshot names the leg that broke.
  const [tgRef, setTgRef] = useState('');
  const [msNote, setMsNote] = useState(false);

  const resetTg = () => {
    clearPendingTg();
    setTgNote('');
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
    setStep('email');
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
          setTgRef(token.slice(0, 8));
          setTgErr(
            t(
              lj.error === 'already_linked'
                ? 'tgAlreadyLinked'
                : lj.error === 'not_configured'
                  ? 'tgNoKey'
                  : lj.error === 'expired'
                    ? 'phoneExpired'
                    : lj.error === 'not_verified'
                      ? 'tgNotConfirmed'
                      : 'phoneUnavailable',
            ),
          );
          setTgStage('expired');
          return;
        }
        setTgShown(lj.telegram?.shown || '');
        clearPendingTg();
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
        setTgRef(token.slice(0, 8));
        if (j.error === 'not_configured' || r.status === 503) {
          setTgNoKey(true);
          setTgStage('done');
          return;
        }
        setTgErr(
          t(
            j.error === 'not_verified'
              ? 'tgNotConfirmed'
              : j.error === 'expired'
                ? 'phoneExpired'
                : j.error === 'bad_token'
                  ? 'phoneExpired'
                  : 'phoneUnavailable',
          ),
        );
        setTgStage(j.error === 'not_verified' || j.error === 'expired' ? 'expired' : 'done');
        return;
      }
      await auth.signInCustom(j.customToken);
      clearPendingTg();
    } catch (e) {
      setTgErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
      // A dropped connection is not an expired link: keep the token so the retry works.
      setTgStage(isNetError(e) ? 'off' : 'expired');
    }
  };

  // One read of what the server knows about this session. The poll calls it, and so does the
  // "I am back from Telegram" button, so nobody is ever stuck waiting on a timer that stopped.
  const checkTg = async (tok: string, quiet = false): Promise<void> => {
    // The device, not the address, is what a confirmed session is claimed with: ask for this
    // browser's newest session first, then read its state. A page opened from the bot with no
    // token at all therefore finishes on its own.
    let work = tok;
    try {
      const cr = await netFetch(
        '/api/tg/claim',
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceId: readDeviceId() }) },
        { timeout: 8000 },
      );
      const cj = (await cr.json().catch(() => ({}))) as { ok?: boolean; token?: string; status?: string; mode?: string; phone?: string };
      if (cj.token) {
        const mode = cj.mode === 'phone' ? 'phone' : 'identity';
        // Only a session that is still waiting is written back to the device: a claim that lands
        // after the sign-in finished must not put a spent session back in storage.
        const waiting = cj.status === 'awaiting_chat' || cj.status === 'awaiting_contact' || cj.status === 'code_sent';
        if (cj.token !== tok && waiting) {
          setTgToken(cj.token);
          setTgMode(mode);
          savePendingTg({ token: cj.token, mode, link: tgLink, at: Date.now() });
        }
        if (cj.ok) {
          await finishTg(cj.token);
          return;
        }
        if (cj.status === 'code_sent') {
          setTgShown(String(cj.phone || ''));
          setTgStage('code');
          return;
        }
        work = cj.token;
      }
    } catch {
      /* the token path below still works without the claim */
    }
    if (!work) return;
    const r = await netFetch(`/api/tg/status?token=${work}`, {}, { timeout: 8000 });
    const j = (await r.json().catch(() => ({}))) as { status?: string; phone?: string };
    if (j.status === 'identity_confirmed') {
      await finishTg(work);
      return;
    }
    if (j.status === 'code_sent') {
      setTgShown(j.phone || '');
      setTgStage('code');
      return;
    }
    if (j.status === 'too_many') {
      clearPendingTg();
      setTgErr(t('phoneTooMany'));
      setTgRef(work.slice(0, 8));
      setTgStage('expired');
      return;
    }
    if (j.status === 'expired' || j.status === 'minted' || j.status === 'linked') {
      clearPendingTg();
      setTgRef(work.slice(0, 8));
      setTgStage('expired');
      return;
    }
    if (!quiet) setTgNote(t('tgStillWaiting'));
  };
  // The button the returning visitor presses: no timer, one read, and the door finishes at once.
  const resumeTg = async () => {
    setTgErr('');
    setTgNote('');
    setTgBusy(true);
    try {
      await checkTg(tgToken);
    } catch (e) {
      setTgErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
    } finally {
      setTgBusy(false);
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
        await checkTg(tgToken, true);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tgStage, tgToken]);

  // Nothing in the address is needed any more: a page opened from the bot, or a tab that came
  // back, asks for this device's newest session on load and again whenever it regains focus.
  useEffect(() => {
    if (tgStage === 'off' && !tgToken) void checkTg('', true).catch(() => undefined);
    const on = () => {
      if (tgStage === 'waiting') void checkTg(tgToken, true).catch(() => undefined);
    };
    window.addEventListener('focus', on);
    document.addEventListener('visibilitychange', on);
    return () => {
      window.removeEventListener('focus', on);
      document.removeEventListener('visibilitychange', on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The bot's button lands here with the session token in the address. Adopt it before the
  // visitor does anything: drop any older pending session, show this one waiting, read the status
  // straight away, and let the poll above finish the sign-in without a press.
  useEffect(() => {
    const token = takeHandoffToken();
    if (!token) return;
    clearPendingTg();
    savePendingTg({ token, mode: 'identity', link: '', at: Date.now() });
    setTgMode('identity');
    setTgToken(token);
    setTgLink('');
    setTgErr('');
    setTgNote('');
    setTgStage('waiting');
    try {
      setTgInApp(/Telegram/i.test(navigator.userAgent));
      setTgShareUrl(`${window.location.origin}/?tg=${token}`);
    } catch {
      /* no navigator: nothing to detect */
    }
    void checkTg(token).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      const key = authErrorKey(String(e?.code || ''));
      setErr(key === 'errOther' ? `${t(key)} ${String(e?.code || e?.message || e)}` : t(key));
      requestAnimationFrame(() => document.querySelector('.gate [role="alert"], .gate .notice')?.scrollIntoView({ block: 'center' }));
    } finally {
      setBusy(false);
    }
  };
  // Firebase mails the reset link itself, so no sender of ours sits in this path.
  const sendReset = () =>
    run(async () => {
      await auth.resetPassword(email.trim());
      setResetIn(60);
    }, t('resetSent'));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'email') {
      if (!email.trim()) {
        setErr(t('gateErrEmail'));
        return;
      }
      setErr('');
      setMsg('');
      setStep(mode === 'in' ? 'password' : 'setpw');
      return;
    }
    if (step === 'password') {
      if (!password) {
        setErr(t('gateErrWrongPw'));
        return;
      }
      // Firebase does let an unconfirmed address sign in, and the gate then holds the person on
      // the confirmation wall until the link in the mail has been used.
      run(() => auth.signInEmail(email.trim(), password));
      return;
    }
    if (password.length < 8) {
      setErr(t('gateErrPwShort'));
      return;
    }
    if (password !== pw2) {
      setErr(t('gateErrPwMismatch'));
      return;
    }
    run(async () => {
      const { verifySent } = await auth.signUpEmail(email.trim(), password);
      // The account exists whether or not the mail went out. When it did not, the wall says so in
      // plain words and its resend button is the fix, so nothing here is a dead end.
      noteVerifyMail(Date.now(), !verifySent);
      setStep('email');
      setPassword('');
      setPw2('');
    });
  };
  const emailForm = (
      <form className="auth-form" id={emailKind === 'microsoft' ? 'gate-microsoft-email-panel' : 'gate-google-email-panel'} onSubmit={submit} data-testid="email-form">
        {step === 'email' ? (
          <>
            <label className="af"><span>{t('gateEmailLabel')}</span>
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
              <small>{t('gateEmailHint')}</small>
              {mode === 'up' && <small data-testid="signup-email-next">{t('gateSignupEmailNext')}</small>}
            </label>
            <Btn type="submit" disabled={busy || !email.trim()}>{t('gateContinue')}</Btn>
            {err && <Notice tone="error">{err}</Notice>}
          </>
        ) : step === 'password' ? (
          <>
            <p className="otp-lead" dir="ltr"><bdi>{email}</bdi></p>
            <label className="af"><span>{t('gatePwLabel')}</span>
              <span className="pw">
                <input type={show ? 'text' : 'password'} required dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="pw-toggle" onClick={() => setShow(!show)}>{show ? t('hidePassword') : t('showPassword')}</button>
              </span>
            </label>
            <Btn type="submit" disabled={busy || !password}>{t('gateSignInBtn')}</Btn>
            {err && <Notice tone="error">{err}</Notice>}
            <button type="button" className="linkish" data-testid="forgot-password" disabled={busy || resetIn > 0} onClick={sendReset}>
              {resetIn > 0 ? `${t('resetWait')} ${resetIn}` : t('gateForgot')}
            </button>
            <button type="button" className="linkish" disabled={busy} onClick={() => { setStep('email'); setPassword(''); setMsg(''); setErr(''); }}>
              {t('gateChangeEmail')}
            </button>
          </>
        ) : (
          <>
            <p className="otp-lead">{t('gateSetPwLead')}</p>
            <label className="af"><span>{t('gatePwLabel')}</span>
              <span className="pw">
                <input type={show ? 'text' : 'password'} required minLength={8} dir="ltr" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="pw-toggle" onClick={() => setShow(!show)}>{show ? t('hidePassword') : t('showPassword')}</button>
              </span>
              <small>{t('gateSetPwRules')}</small>
            </label>
            <label className="af"><span>{t('gatePwConfirm')}</span>
              <input type={show ? 'text' : 'password'} required minLength={8} dir="ltr" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </label>
            <p className="hint" data-testid="signup-next">{t('gateSignupNext')}</p>
            {/* The button stays available once both fields have something in them, so a mismatch
                is explained in words beside the fields instead of leaving a dead button. */}
            <Btn type="submit" disabled={busy || password.length < 8 || pw2.length < 8}>{t('gateCreateBtn')}</Btn>
            {err && <Notice tone="error">{err}</Notice>}
            <button type="button" className="linkish" disabled={busy} onClick={() => { setStep('email'); setPassword(''); setPw2(''); setMsg(''); setErr(''); }}>
              {t('gateBack')}
            </button>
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
        body: JSON.stringify({ mode, deviceId: readDeviceId() }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; token?: string; link?: string };
      if (!r.ok || !j.ok || !j.token || !j.link) throw new Error('start_failed');
      setTgToken(j.token);
      setTgLink(j.link);
      setTgCode('');
      setTgShown('');
      setTgNote('');
      setTgStage('waiting');
      // Written down before the visitor leaves for Telegram, so the tab that comes back can
      // pick the same session up again.
      savePendingTg({ token: j.token, mode, link: j.link, at: Date.now() });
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
          {tgLink ? <a className="btn phone-open" href={tgLink} target="_blank" rel="noreferrer">{t('phoneOpenTelegram')}</a> : null}
          {/* Both panels keep only the instruction and the way into Telegram, by the owner's
              word: the page polls and finishes by itself, so the helper lines and the "I am back"
              button are gone from both. */}
          {tgNote && <Notice tone="plain">{tgNote}</Notice>}
        </>
      )}
      {tgStage === 'code' && (
        <>
          <p className="phone-lead">
            {tgMode === 'identity' ? t('tgCodeLead') : t('phoneCodeLead')}
            {tgMode === 'identity' ? null : <> <bdi dir="ltr">{tgShown}</bdi></>}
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
          {tgRef && <p className="hint" data-testid="tg-ref" dir="ltr">#{tgRef}</p>}
          {/* Only after a real failure inside Telegram's own browser: the flow usually works
              there, and a user agent alone is not evidence that it did not. */}
          {tgInApp && (
            <>
              <p className="hint" data-testid="tg-inapp">{t('tgInAppLine')}</p>
              <p className="hint" dir="ltr"><bdi>{tgShareUrl}</bdi></p>
            </>
          )}
          <Btn type="button" disabled={tgBusy} onClick={() => startTg(tgMode || 'phone')}>{t('phoneRestart')}</Btn>
        </>
      )}
      {tgErr && <Notice tone="error">{tgErr}</Notice>}
    </div>
  );

  const gateTitle = step === 'setpw'
    ? t('gateSetPwTitle')
    : mode === 'in'
      ? (step === 'email' ? t('gateInTitle') : t('gatePwTitle'))
      : t('gateUpTitle');
  const gateSub = step === 'setpw'
    ? t('gateSetPwSub')
    : mode === 'in'
      ? (step === 'email' ? t('gateInSub') : t('gatePwSub'))
      : t('gateUpSub');
  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <h2 id="auth-title" className="auth-title">{gateTitle}</h2>
      <p className="auth-sub">{gateSub}</p>

      <div className="auth-tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setStep('email'); setErr(''); setMsg(''); }} type="button">{t('tabSignIn')}</button>
        <button role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setStep('email'); setErr(''); setMsg(''); }} type="button">{t('tabSignUp')}</button>
      </div>

      {recent.length > 0 && mode === 'in' && (
        <div className="recent">
          <p className="recent-label">{t('recentAccounts')}</p>
          {recent.map((r) => (
            <div className="recent-row" key={r.email}>
              <button type="button" className="recent-main" disabled={busy} onClick={() => useRecent(r)}>
                <span className="avatar" aria-hidden="true">{r.email.slice(0, 1).toUpperCase()}</span>
                <span className="recent-text"><bdi>{r.email.includes('@') ? <>{r.email.slice(0, r.email.indexOf('@') + 1)}<wbr />{r.email.slice(r.email.indexOf('@') + 1)}</> : r.email}</bdi><small>{r.provider === 'google' ? t('viaGoogle') : r.provider === 'microsoft' ? t('viaMicrosoft') : t('viaPassword')}</small></span>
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

      {emailForm}

      <div className="gate-list">
        {/* The Google door for an older account, kept apart from the email flow on purpose so it
            is never mistaken for the way in for an address and a site password. */}
        <p className="gate-section">{t('gateOldGoogleTitle')}</p>
        <button type="button" className="oauth-btn" disabled={busy} onClick={() => run(() => auth.signInGoogle())} data-testid="opt-google-link">
          <span className="oauth-main"><GoogleIcon /> <span>{t('gateGoogleRow')}</span></span>
        </button>
        {/* The Microsoft door: visible with its state written beside it, and its badge contained
            inside the row at every width. */}
        <button
          type="button"
          className="oauth-btn"
          aria-describedby="ms-link-note"
          aria-label={`${t('gateMsRow')} - ${t('msSoon')}`}
          aria-expanded={msNote}
          onClick={() => setMsNote((v) => !v)}
          data-testid="opt-microsoft-link"
        >
          <span className="oauth-main"><MicrosoftIcon /> <span>{t('gateMsRow')}</span></span>
          <span className="gate-soon" data-testid="ms-link-soon">{t('msSoon')}</span>
        </button>
        {msNote && <p className="gate-wait" id="ms-link-note" data-testid="ms-note-detail">{t('msPendingDetail')}</p>}
        {/* One Telegram door, with its panel in place of its button. The number door is kept in
            the code behind PHONE_DOOR_ON_GATE and off the gate. */}
        {PHONE_DOOR_ON_GATE && (
          <button
            type="button"
            className={`oauth-btn gate-opt${phoneDoorOpen ? ' on' : ''}`}
            aria-expanded={phoneDoorOpen}
            aria-controls="gate-phone-panel"
            onClick={() => { if (phoneDoorOpen) resetTg(); else void startTg('phone'); }}
            data-testid="phone-option"
          >
            <span className="oauth-main"><PhoneIcon /> <span>{t('optPhoneTelegram')}</span></span>
          </button>
        )}
        {PHONE_DOOR_ON_GATE && phoneDoorOpen && tgPanel}
        <button
          type="button"
          className={`oauth-btn gate-opt${tgDoorOpen ? ' on' : ''}`}
          aria-expanded={tgDoorOpen}
          aria-controls="gate-tg-panel"
          onClick={() => { if (tgDoorOpen) resetTg(); else void startTg('identity'); }}
          data-testid="tg-option"
        >
          <span className="oauth-main"><TelegramIcon /> <span>{t('tgIdentityOption')}</span></span>
        </button>
        {tgDoorOpen && tgPanel}
      </div>




      {msg && <Notice tone="plain">{msg}</Notice>}
    </section>
  );
}
