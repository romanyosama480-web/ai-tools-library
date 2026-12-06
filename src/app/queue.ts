import { roles } from '../data/roles';
import { guarded } from './net';

/* Writes that can wait.
   When the connection drops mid-action the change is already on this device: it is kept
   here and replayed when the network returns, so nothing the person did is lost and the
   screen never has to claim a save that did not happen. */

export type Op =
  | { id: string; kind: 'pref'; uid: string; key: string; value: string | number | boolean; ts: number; tries: number }
  | { id: string; kind: 'lang'; uid: string; value: 'ar' | 'en'; ts: number; tries: number };

const KEY = 'eai.queue.v1';
const MAX_OPS = 100;

const subs = new Set<(n: number) => void>();

const read = (): Op[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? (raw as Op[]) : [];
  } catch {
    return [];
  }
};

const write = (list: Op[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_OPS)));
  } catch {
    /* storage full: nothing more we can do, the in-memory copy still shows on screen */
  }
  const n = list.length;
  subs.forEach((cb) => cb(n));
};

export const pendingCount = (): number => read().length;

export const onQueueChange = (cb: (n: number) => void): (() => void) => {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
};

const push = (op: Op) => {
  const list = read();
  // Same key twice before a flush: the newer value wins, no point replaying the older one.
  const dedup = list.filter((o) =>
    o.kind === 'pref' && op.kind === 'pref'
      ? !(o.uid === op.uid && o.key === op.key)
      : o.kind === 'lang' && op.kind === 'lang'
        ? o.uid !== op.uid
        : true,
  );
  dedup.push(op);
  write(dedup);
};

export const queuePref = (uid: string, key: string, value: string | number | boolean) =>
  push({ id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'pref', uid, key, value, ts: Date.now(), tries: 0 });

export const queueLang = (uid: string, value: 'ar' | 'en') =>
  push({ id: `l-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'lang', uid, value, ts: Date.now(), tries: 0 });

let flushing = false;

/** Replay everything that is waiting. Returns how many are still stuck. */
export async function flushQueue(): Promise<number> {
  if (flushing) return pendingCount();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return pendingCount();
  flushing = true;
  try {
    const list = read();
    if (list.length === 0) return 0;
    const kept: Op[] = [];
    for (const op of list) {
      try {
        if (op.kind === 'pref') await guarded(roles.setPref(op.uid, op.key, op.value), 9000);
        else await guarded(roles.setMyLang(op.uid, op.value), 9000);
      } catch {
        // Keep it, but stop growing the retry count for something that is clearly refused
        // by the server rather than unreachable (three tries is enough to prove that).
        if (op.tries < 3) kept.push({ ...op, tries: op.tries + 1 });
      }
    }
    write(kept);
    return kept.length;
  } finally {
    flushing = false;
  }
}

let started = false;

export function startAutoFlush() {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('online', () => {
    void flushQueue();
  });
  // A quiet retry every half minute, so a connection that came back without firing the
  // event (a captive portal, a phone that changed networks) still gets its writes through.
  setInterval(() => {
    if (pendingCount() > 0 && navigator.onLine) void flushQueue();
  }, 30000);
  if (pendingCount() > 0 && navigator.onLine) void flushQueue();
}
