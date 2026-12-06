import type { Session } from './index';
import type { Role } from '../roles';

/* What the device remembers about this person between visits.
   Firebase keeps its own copy of the signed-in user; this is the same idea for the two
   things the app needs before the network answers: who is signed in, and what role they
   had last time. Both carry the time they were written, so the screen can say "saved copy"
   instead of presenting yesterday's answer as today's. */

const SESSION_KEY = 'eai.session.v1';
const ROLE_KEY = 'eai.role.v1';

export type Cached<T> = { value: T; ts: number; uid: string };

const read = <T,>(key: string): Cached<T> | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (!raw || typeof raw !== 'object' || !('value' in raw) || !('ts' in raw)) return null;
    return raw as Cached<T>;
  } catch {
    return null;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or full storage: the app still works, it just forgets between visits */
  }
};

export const saveSession = (s: Session | null) => {
  if (!s) {
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(ROLE_KEY);
    } catch {
      /* ignore */
    }
    return;
  }
  write(SESSION_KEY, { value: s, ts: Date.now(), uid: s.uid });
};

export const readSession = (): Cached<Session> | null => read<Session>(SESSION_KEY);

export const saveRole = (uid: string, role: Role | null) => write(ROLE_KEY, { value: role, ts: Date.now(), uid });

export const readRole = (uid: string): Cached<Role | null> | null => {
  const c = read<Role | null>(ROLE_KEY);
  return c && c.uid === uid ? c : null;
};
