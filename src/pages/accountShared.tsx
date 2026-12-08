import React from 'react';
import { type Session } from '../auth';

export const RECENT_KEY = 'eai.recent.accounts';
export type Recent = { email: string; provider: Session['provider'] };
export const readRecent = (): Recent[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
};
// The address and the step the person reached, kept on the device: if the connection drops
// and the page reloads, they land back on the same step with the same address typed.
export const DRAFT_KEY = 'eai.signin.draft.v1';
// Set when the confirmation mail could not be sent while the account was being created, so the
// wall can say that plainly instead of showing a screen that assumes a link is on its way.
export const VERIFY_SEND_FAILED = 'eai.verify.sendFailed';
// When the confirmation mail last went out. The wall reads it so a person who was just sent a
// link meets a countdown instead of a button that fires a second mail on the same second.
export const VERIFY_SENT_AT = 'eai.verify.sentAt';
// The wall can mount before the sign-up screen knows whether the mail left, so the send is
// announced as well as stored: the wall reads it on mount and hears it if it is already up.
export const VERIFY_MAIL_EVENT = 'eai:verify-mail';
export const noteVerifyMail = (sentAt: number, failed: boolean) => {
  try {
    sessionStorage.setItem(VERIFY_SENT_AT, String(sentAt));
    if (failed) sessionStorage.setItem(VERIFY_SEND_FAILED, '1');
    else sessionStorage.removeItem(VERIFY_SEND_FAILED);
  } catch {
    /* storage blocked: the wall still offers the resend button */
  }
  try {
    window.dispatchEvent(new Event(VERIFY_MAIL_EVENT));
  } catch {
    /* no window: nothing to announce */
  }
};
export type Draft = { email: string; mode: 'in' | 'up'; stage: 'form' | 'code'; codeOnly: boolean };
export const readDraft = (): Partial<Draft> => {
  try {
    return (JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') || {}) as Partial<Draft>;
  } catch {
    return {};
  }
};

// One place that turns Firebase auth errors into a clear message. Same email on a different
// method (Google / Microsoft / password) never makes a second account: Firebase refuses with
// account-exists-with-different-credential and we say which method to use.
export const authErrorKey = (code: string): import('../i18n').TKey => {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'errEmailInUse';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'errBadLogin';
    case 'auth/weak-password':
      return 'errWeak';
    case 'auth/popup-closed-by-user':
    case 'auth/popup-blocked':
    case 'auth/cancelled-popup-request':
      return 'errPopup';
    case 'auth/network-request-failed':
      return 'errNetwork';
    case 'auth/too-many-requests':
      return 'errTooMany';
    case 'auth/account-exists-with-different-credential':
      return 'accountExists';
    default:
      return 'errOther';
  }
};

export const rememberAccount = (s: Session) => {
  if (!s.email || s.provider === 'local') return;
  const list = readRecent().filter((r) => r.email.toLowerCase() !== s.email!.toLowerCase());
  list.unshift({ email: s.email, provider: s.provider });
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 4)));
};

export const initials = (s: Session) => {
  if (s.name || s.email) return (s.name || s.email || '?').trim().slice(0, 1).toUpperCase();
  // A Telegram account has no address: show the last two digits of the confirmed number rather
  // than a question mark on the person's own account.
  const digits = (s.phone || '').replace(/\D/g, '');
  if (digits) return digits.slice(-2);
  return s.provider === 'telegram' ? 'TG' : '?';
};

export function Avatar({ s, big }: { s: Session; big?: boolean }) {
  return s.photo ? (
    <img className={`avatar${big ? ' avatar-big' : ''}`} src={s.photo} alt="" referrerPolicy="no-referrer" />
  ) : (
    <span className={`avatar${big ? ' avatar-big' : ''}`} aria-hidden="true">{initials(s)}</span>
  );
}
