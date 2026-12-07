import React, { useState } from 'react';
import type { Lang } from '../config/appConfig';
import { Notice } from '../ui/kit';

// Adding a second address to an account, from the gate.
//
// Both addresses prove themselves with a code mailed to them: the one the account already
// lives on, and the new one. The server checks both and attaches them; this component only
// collects the four values and shows what came back. Nothing here decides who the account is.
const TXT = {
  intro: {
    ar: 'أضف بريدًا ثانيًا لنفس الحساب. هنبعت كود لكل بريد، وبعد ما الاتنين يتأكدوا، أي واحد فيهم هيفتح نفس الحساب.',
    en: 'Add a second address to the same account. Each address gets its own code, and once both are confirmed either one opens the same account.',
  },
  owner: { ar: 'البريد اللي عليه حسابك', en: 'The address your account is on' },
  second: { ar: 'البريد التاني', en: 'The second address' },
  send: { ar: 'ابعت الكود', en: 'Send the code' },
  sent: { ar: 'الكود اتبعت. شوف بريدك.', en: 'Code sent. Check that inbox.' },
  code: { ar: 'الكود', en: 'Code' },
  link: { ar: 'اربط البريدين', en: 'Link the two addresses' },
  done: { ar: 'اتربط. من دلوقتي أي بريد فيهم يفتح نفس الحساب.', en: 'Linked. From now on either address opens the same account.' },
  close: { ar: 'إغلاق', en: 'Close' },
};

const ERR: Record<string, { ar: string; en: string }> = {
  bad_request: { ar: 'راجع البيانات: لازم بريدين مختلفين وكود من ٦ أرقام لكل واحد.', en: 'Check the details: two different addresses and a six-digit code for each.' },
  bad_email: { ar: 'صيغة البريد مش صح.', en: 'That address does not look right.' },
  expired: { ar: 'الكود انتهت صلاحيته. ابعت كود جديد.', en: 'That code has expired. Send a new one.' },
  wrong: { ar: 'الكود مش صح.', en: 'That code is not right.' },
  too_many: { ar: 'محاولات كتير على الكود. ابعت كود جديد.', en: 'Too many tries on that code. Send a new one.' },
  no_account: { ar: 'مفيش حساب على البريد الأول. اعمل حساب الأول أو راجع البريد.', en: 'No account lives on the first address. Create one first, or check the address.' },
  second_in_use: { ar: 'البريد التاني مربوط بحساب تاني.', en: 'That second address already belongs to another account.' },
  rate_limited: { ar: 'محاولات كتير. جرّب بعد شوية.', en: 'Too many attempts. Try again in a little while.' },
  send_failed: { ar: 'الإرسال فشل. جرّب تاني.', en: 'Sending failed. Try again.' },
  not_configured: { ar: 'البريد مش متظبط على السيرفر.', en: 'Mail is not configured on the server.' },
  lookup_failed: { ar: 'مش قادرين نسأل عن الحساب دلوقتي. جرّب تاني.', en: 'We cannot check the account right now. Try again.' },
};

const say = (k: keyof typeof TXT, lang: Lang) => TXT[k][lang === 'ar' ? 'ar' : 'en'];

export function AddSecondEmail({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const [owner, setOwner] = useState('');
  const [second, setSecond] = useState('');
  const [ownerSent, setOwnerSent] = useState(false);
  const [secondSent, setSecondSent] = useState(false);
  const [ownerCode, setOwnerCode] = useState('');
  const [secondCode, setSecondCode] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const ar = lang === 'ar';

  const send = async (role: 'owner' | 'second') => {
    const email = (role === 'owner' ? owner : second).trim().toLowerCase();
    setErr('');
    if (!email) return;
    setBusy(role);
    try {
      const r = await fetch('/api/alt/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, role }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!r.ok || !j.ok) {
        setErr((j.error && ERR[j.error] && ERR[j.error][ar ? 'ar' : 'en']) || (ar ? 'الإرسال فشل.' : 'Sending failed.'));
        return;
      }
      if (role === 'owner') setOwnerSent(true);
      else setSecondSent(true);
    } catch {
      setErr(ar ? 'مفيش اتصال. جرّب تاني.' : 'No connection. Try again.');
    } finally {
      setBusy('');
    }
  };

  const link = async () => {
    setErr('');
    setBusy('link');
    try {
      const r = await fetch('/api/alt/link', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ owner: owner.trim().toLowerCase(), second: second.trim().toLowerCase(), ownerCode, secondCode }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!r.ok || !j.ok) {
        setErr((j.error && ERR[j.error] && ERR[j.error][ar ? 'ar' : 'en']) || (ar ? 'الربط فشل.' : 'Linking failed.'));
        return;
      }
      setDone(true);
    } catch {
      setErr(ar ? 'مفيش اتصال. جرّب تاني.' : 'No connection. Try again.');
    } finally {
      setBusy('');
    }
  };

  const ready = ownerSent && secondSent && ownerCode.replace(/\D/g, '').length === 6 && secondCode.replace(/\D/g, '').length === 6;

  return (
    <div className="addemail" data-testid="add-email-panel">
      <p className="addemail-intro">{say('intro', lang)}</p>
      {done ? (
        <>
          <Notice tone="plain">{say('done', lang)}</Notice>
          <button type="button" className="addemail-btn" onClick={onClose} data-testid="add-email-close">{say('close', lang)}</button>
        </>
      ) : (
        <>
          <label className="addemail-field">
            <span>{say('owner', lang)}</span>
            <input
              type="email"
              dir="ltr"
              value={owner}
              onChange={(e) => { setOwner(e.target.value); setOwnerSent(false); }}
              autoComplete="email"
              data-testid="add-email-owner"
            />
          </label>
          {!ownerSent ? (
            <button type="button" className="addemail-btn" onClick={() => send('owner')} disabled={busy === 'owner' || !owner.trim()} data-testid="add-email-owner-send">{say('send', lang)}</button>
          ) : (
            <label className="addemail-field">
              <span>{say('code', lang)}</span>
              <input
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                value={ownerCode}
                onChange={(e) => setOwnerCode(e.target.value.replace(/\D/g, ''))}
                data-testid="add-email-owner-code"
              />
            </label>
          )}
          <label className="addemail-field">
            <span>{say('second', lang)}</span>
            <input
              type="email"
              dir="ltr"
              value={second}
              onChange={(e) => { setSecond(e.target.value); setSecondSent(false); }}
              autoComplete="email"
              data-testid="add-email-second"
            />
          </label>
          {!secondSent ? (
            <button type="button" className="addemail-btn" onClick={() => send('second')} disabled={busy === 'second' || !second.trim()} data-testid="add-email-second-send">{say('send', lang)}</button>
          ) : (
            <label className="addemail-field">
              <span>{say('code', lang)}</span>
              <input
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                value={secondCode}
                onChange={(e) => setSecondCode(e.target.value.replace(/\D/g, ''))}
                data-testid="add-email-second-code"
              />
            </label>
          )}
          {err ? <Notice tone="error">{err}</Notice> : null}
          <button type="button" className="addemail-btn" onClick={link} disabled={!ready || busy === 'link'} data-testid="add-email-link">{say('link', lang)}</button>
        </>
      )}
    </div>
  );
}
