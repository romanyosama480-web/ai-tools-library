import React, { useEffect, useState } from 'react';
import { auth, type Session } from '../auth';
import { isConfirmedIdentity, useStore } from '../app/store';
import { appConfig } from '../config/appConfig';
import { roleLabels } from '../roles';
import { Badge, Btn, Notice } from '../ui/kit';
import { GoogleIcon, MailIcon, MicrosoftIcon, PhoneIcon, TelegramIcon } from '../ui/authicons';
import { NetError, guarded, isNetError, netFetch, netMessage } from '../app/net';

import { Avatar, authErrorKey, initials, readRecent, RECENT_KEY, rememberAccount } from './accountShared';

// The sign-in door lives in its own file now; every existing import of it still works.





// The linking door, for a person who is already signed in: Telegram gets attached to the
// account in front of them. It reuses the same server session the sign-in door uses, then
// hands the session to /api/tg/link with this account's own ID token.
import { clearPendingTg, readPendingTg, savePendingTg } from './tgPending';

export function LinkTelegramCard() {
  const { t, lang } = useStore();
  // The same device-held session as the gate: the tab that comes back from Telegram resumes the
  // session it opened instead of offering to start another one.
  const [pending] = useState(() => readPendingTg());
  // Coming back to a reloaded account page: show the open door instead of leaving it below the fold.
  useEffect(() => {
    if (!pending) return;
    requestAnimationFrame(() => document.querySelector('[data-testid=tg-link-card]')?.scrollIntoView({ block: 'center' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [stage, setStage] = useState<'idle' | 'waiting' | 'done' | 'expired'>(pending ? 'waiting' : 'idle');
  const [link, setLink] = useState(pending ? pending.link : '');
  const [token, setToken] = useState(pending ? pending.token : '');
  const [shown, setShown] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await netFetch('/api/tg/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'identity' }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; token?: string; link?: string };
      if (!r.ok || !j.ok || !j.token || !j.link) throw new Error('start_failed');
      setToken(j.token);
      setLink(j.link);
      setNote('');
      setStage('waiting');
      savePendingTg({ token: j.token, mode: 'identity', link: j.link, at: Date.now() });
    } catch (e) {
      setErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const idToken = await auth.idToken();
        if (!idToken) return;
        const r = await netFetch('/api/tg/linked', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
        });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; linked?: boolean; telegram?: { shown?: string } };
        if (stop || !j?.ok || !j.linked) return;
        clearPendingTg();
        setShown(j.telegram?.shown || '');
        setStage('done');
      } catch {
        /* leave the card idle */
      }
    })();
    return () => {
      stop = true;
    };
  }, []);

  const finish = async (tok: string) => {
    setErr('');
    try {
      const idToken = await auth.idToken();
      const r = await netFetch('/api/tg/link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ token: tok }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; telegram?: { shown?: string } };
      if (!r.ok || !j.ok) {
        clearPendingTg();
        setErr(t(j.error === 'already_linked' ? 'tgAlreadyLinked' : j.error === 'expired' ? 'phoneExpired' : 'phoneUnavailable'));
        setStage('expired');
        return;
      }
      clearPendingTg();
      setShown(j.telegram?.shown || '');
      setStage('done');
    } catch {
      setErr(t('phoneUnavailable'));
      setStage('expired');
    }
  };

  useEffect(() => {
    if (stage !== 'waiting' || !token) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await netFetch(`/api/tg/status?token=${token}`);
        const j = (await r.json().catch(() => ({}))) as { status?: string };
        if (stop) return;
        if (j.status === 'identity_confirmed') {
          void finish(token);
          return;
        }
        if (j.status === 'expired' || j.status === 'linked' || j.status === 'minted') {
          clearPendingTg();
          setStage('expired');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, token]);

  // The button a returning visitor presses: one read, and the link finishes at once.
  const resume = async () => {
    setErr('');
    setNote('');
    setBusy(true);
    try {
      const r = await netFetch(`/api/tg/status?token=${token}`);
      const j = (await r.json().catch(() => ({}))) as { status?: string };
      if (j.status === 'identity_confirmed') {
        await finish(token);
        return;
      }
      if (j.status === 'expired' || j.status === 'linked' || j.status === 'minted') {
        clearPendingTg();
        setStage('expired');
        return;
      }
      setNote(t('tgStillWaiting'));
    } catch (e) {
      setErr(isNetError(e) ? netMessage(e.kind, lang) : t('phoneUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  if (!appConfig.features.tgLink) return null;

  return (
    <div className="acc-card" data-testid="tg-link-card">
      <h3>{t('tgIdentityOption')}</h3>
      {stage === 'idle' && (
        <>
          <p className="hint">{t('tgLinkLead')}</p>
          {err && <Notice tone="warn">{err}</Notice>}
          <Btn onClick={start} disabled={busy}>
            {t('tgIdentityOption')}
          </Btn>
        </>
      )}
      {stage === 'waiting' && (
        <>
          <p className="phone-lead">{t('tgIdentityWaitLead')}</p>
          <a className="oauth-btn" href={link} target="_blank" rel="noreferrer">
            <TelegramIcon /> <span>{t('openTelegram')}</span>
          </a>
          <p className="hint">{t('tgIdentityWaitHint')}</p>
          <p className="hint">{t('tgResumeHint')}</p>
          <Btn onClick={resume} disabled={busy} data-testid="tg-link-resume">{t('tgResumeBtn')}</Btn>
          {note && <Notice tone="plain">{note}</Notice>}
        </>
      )}
      {stage === 'done' && (
        <>
          <Badge tone="accent">{t('tgIdentityDone')}</Badge>
          {shown && <p className="hint"><bdi>{shown}</bdi></p>}
          <p className="hint">{t('tgIdentityNote')}</p>
        </>
      )}
      {stage === 'expired' && (
        <>
          {err && <Notice tone="warn">{err}</Notice>}
          <Btn onClick={() => { setStage('idle'); setErr(''); }}>{t('tryAgain')}</Btn>
        </>
      )}
    </div>
  );
}

export function AccountPanel() {
  const { t, lang, session, role, claim, invite, emailVerified, ownerEmailMatches, sendVerification, refreshAccount, signOut } = useStore();
  const [busy, setBusy] = useState<'send' | 'refresh' | null>(null);
  const [sent, setSent] = useState('');
  const [verifyErr, setVerifyErr] = useState('');

  useEffect(() => {
    if (session) rememberAccount(session);
  }, [session]);

  if (!session) return null;

  const doSend = async () => {
    setBusy('send');
    setVerifyErr('');
    setSent('');
    try {
      await guarded(sendVerification(), 20000);
      setSent(t('verificationSent'));
    } catch (e: any) {
      setVerifyErr(isNetError(e) ? netMessage(e.kind, lang) : `${t('verificationFailed')} ${String(e?.code || e?.message || e)}`);
    } finally {
      setBusy(null);
    }
  };
  const doRefresh = async () => {
    setBusy('refresh');
    try {
      await guarded(refreshAccount(), 20000);
    } finally {
      setBusy(null);
    }
  };
  const via =
    session.provider === 'google'
      ? t('viaGoogle')
      : session.provider === 'microsoft'
        ? t('viaMicrosoft')
        : session.provider === 'phone'
          ? t('viaPhone')
          : session.provider === 'telegram'
            ? t('viaTelegram')
            : session.codeOnly
              ? t('viaCode')
              : t('viaPassword');
  // A confirmed number or Telegram account counts exactly like a verified address here.
  const confirmed = isConfirmedIdentity(session);
  // The identity line never prints an address this account does not have.
  const identity =
    session.name || session.email || session.phone || (session.provider === 'telegram' ? t('confirmedTelegram') : t('identityConfirmed'));
  const roleHelp = role === 'full_owner' ? t('roleHelpFull') : role === 'partial_owner' ? t('roleHelpPartial') : t('roleHelpUser');

  return (
    <div className="account-card">
      <div className="acc-head">
        <Avatar s={session} big />
        <div className="acc-id">
          <strong>{session.name ? session.name : <bdi>{identity}</bdi>}</strong>
          {session.name && (session.email || session.phone) ? <bdi className="acc-mail">{session.email || session.phone}</bdi> : null}
          <div className="acc-badges">
            <Badge tone="accent">{role ? roleLabels[role][lang] : '—'}</Badge>
            {claim.state === 'refused' && <Badge tone="warn">{t('claimBadge')}</Badge>}
            {confirmed ? <Badge tone="accent">{t('verified')}</Badge> : <Badge tone="warn">{t('notVerified')}</Badge>}
          </div>
        </div>
      </div>
      <p className="acc-help">{roleHelp}</p>

      <dl className="acc-rows">
        <div><dt>{t('role')}</dt><dd>{role ? roleLabels[role][lang] : '—'}</dd></div>
        <div><dt>{t('signedInWith')}</dt><dd>{via}</dd></div>
        {session.email ? (
          <div><dt>{t('emailStatus')}</dt><dd><bdi>{session.email}</bdi></dd></div>
        ) : (
          <div>
            <dt>{session.provider === 'phone' ? t('confirmedNumber') : t('confirmedTelegram')}</dt>
            <dd><bdi>{session.phone || session.telegramId || '—'}</bdi></dd>
          </div>
        )}
      </dl>

      {!confirmed && (
        <div className="notice notice-warn claim">
          <p>{t('unverifiedNotice')}</p>
          <div className="row">
            <Btn kind="ghost" disabled={busy !== null} onClick={doSend}>{t('sendVerification')}</Btn>
            <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>{t('iVerified')}</Btn>
          </div>
          {sent && <Notice tone="plain">{sent}</Notice>}
          {verifyErr && <Notice tone="error">{verifyErr}</Notice>}
        </div>
      )}

      {claim.state === 'refused' && (
        <div className="notice notice-error claim" role="alert">
          <p><strong>{t('claimFailedTitle')}</strong></p>
          <p>{claim.code === 'permission-denied' ? t('claimFailedDenied') : t('claimFailedOther')}</p>
          <p className="hint">
            {t('technicalDetails')}: <bdi className="code">{claim.code}</bdi> · <bdi className="code">{claim.message}</bdi>
          </p>
          <div className="row">
            {!claim.emailVerified && <Btn kind="ghost" disabled={busy !== null} onClick={doSend}>{t('sendVerification')}</Btn>}
            <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>{t('retryClaim')}</Btn>
          </div>
          {sent && <Notice tone="plain">{sent}</Notice>}
          {verifyErr && <Notice tone="error">{verifyErr}</Notice>}
        </div>
      )}

      {claim.state === 'mismatch' && (
        <div className="notice notice-warn claim" role="status"><p>{t('claimMismatch')}</p></div>
      )}
      {invite.state === 'accepted' && <Notice tone="plain">{t('inviteAccepted')} {roleLabels[invite.role as keyof typeof roleLabels]?.[lang]}</Notice>}
      {invite.state === 'failed' && <Notice tone="error">{t('inviteFailed')} <bdi className="code">{invite.code}</bdi></Notice>}
      {claim.state === 'claimed' && <Notice tone="plain">{t('claimDone')}</Notice>}
      {ownerEmailMatches && claim.state === 'idle' && <p className="hint">{t('ownerBootstrap')}</p>}

      <div className="acc-actions">
        {session.email ? <Btn kind="ghost" disabled={busy !== null} onClick={doRefresh}>{t('iVerified')}</Btn> : null}
        <Btn kind="ghost" onClick={() => signOut()}>{t('switchAccount')}</Btn>
        <Btn kind="danger" onClick={() => signOut()}>{t('signOutAll')}</Btn>
      </div>
      <p className="hint">{t('switchHint')}</p>
    </div>
  );
}

