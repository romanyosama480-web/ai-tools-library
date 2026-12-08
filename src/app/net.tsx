import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

/* One place that owns the network.
   Every request in the app goes through here, so there is a single answer to three
   questions: how long do we wait, how many times do we try again, and what does the
   person see in Arabic when it does not work. Nothing in the UI is allowed to wait
   forever, and no failure is allowed to reach the screen as an English SDK string. */

export type NetErrorKind = 'offline' | 'timeout' | 'network' | 'server' | 'ratelimit' | 'auth' | 'bad';

export class NetError extends Error {
  kind: NetErrorKind;
  status: number;
  constructor(kind: NetErrorKind, message: string = kind, status = 0) {
    super(message);
    this.name = 'NetError';
    this.kind = kind;
    this.status = status;
  }
}

export const isNetError = (e: unknown): e is NetError => e instanceof NetError;

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Resolve or reject within `ms`, so a promise from an SDK that retries forever still ends. */
export function withTimeout<T>(p: Promise<T>, ms: number, kind: NetErrorKind = 'timeout'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new NetError(kind)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const MESSAGES: Record<NetErrorKind, { ar: string; en: string }> = {
  offline: {
    ar: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.',
    en: 'No internet connection. Check your network and try again.',
  },
  timeout: {
    ar: 'الخادم ماردّش في الوقت المتوقع. الشبكة شكلها بطيئة أو الخدمة واقفة — جرّب تاني.',
    en: 'The server did not answer in time. The network looks slow or the service is down — try again.',
  },
  network: {
    ar: 'الطلب ما وصلش للخادم. الشبكة قطعت في النص — جرّب تاني.',
    en: 'The request did not reach the server. The connection dropped mid-way — try again.',
  },
  server: {
    ar: 'فيه مشكلة في الخادم دلوقتي. جرّب تاني بعد شوية.',
    en: 'The server has a problem right now. Try again in a moment.',
  },
  ratelimit: {
    ar: 'طلبات كتير في وقت قصير. استنى دقيقة وجرّب تاني، ومش محتاج تعمل حاجة تانية.',
    en: 'Too many requests in a short time. Wait a minute and try again. Nothing else is needed.',
  },
  auth: {
    ar: 'الجلسة انتهت أو اتلغت. سجّل دخولك تاني.',
    en: 'Your session ended or was revoked. Sign in again.',
  },
  bad: {
    ar: 'الطلب مش مظبوط. جرّب تاني.',
    en: 'The request was not valid. Try again.',
  },
};

export const netMessage = (kind: NetErrorKind, lang: 'ar' | 'en' = 'ar'): string =>
  (MESSAGES[kind] || MESSAGES.bad)[lang] || MESSAGES.bad.ar;

/** Any error, from fetch or from a Firebase call, turned into something the UI can show. */
export function toNetError(e: unknown): NetError {
  if (e instanceof NetError) return e;
  const anyE = e as { code?: string; name?: string; message?: string } | null;
  const code = String((anyE && (anyE.code || anyE.name)) || '');
  if (code === 'auth/network-request-failed' || code === 'unavailable' || code === 'firestore/unavailable') {
    return new NetError(navigator.onLine === false ? 'offline' : 'network', code);
  }
  if (code === 'auth/id-token-expired' || code === 'auth/user-token-expired' || code === 'auth/user-disabled') {
    return new NetError('auth', code);
  }
  if (code === 'auth/too-many-requests' || code === 'resource-exhausted') return new NetError('ratelimit', code);
  if (code === 'deadline-exceeded') return new NetError('timeout', code);
  return new NetError('bad', code || 'unknown');
}

// ---- network status, shared by every screen
type Listener = (ok: boolean, ms: number, kind?: NetErrorKind) => void;
const listeners = new Set<Listener>();
export const reportRequest = (ok: boolean, ms: number, kind?: NetErrorKind) => listeners.forEach((cb) => cb(ok, ms, kind));

export type NetState = {
  online: boolean;
  slow: boolean;
  lastOkAt: number | null;
  justBack: boolean;
  pending: number;
};

type Ctx = NetState & { noteOk: () => void; noteQueued: (n: number) => void };
const NetCtx = createContext<Ctx>({ online: true, slow: false, lastOkAt: null, justBack: false, pending: 0, noteOk: () => undefined, noteQueued: () => undefined });

export function NetProvider({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [slow, setSlow] = useState(false);
  const [lastOkAt, setLastOkAt] = useState<number | null>(null);
  const [justBack, setJustBack] = useState(false);
  const [pending, setPending] = useState(0);
  const wasOffline = useRef(!online);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markSlow = useCallback(() => {
    setSlow(true);
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = setTimeout(() => setSlow(false), 45000);
  }, []);

  useEffect(() => {
    const on = () => {
      setOnline(true);
      if (wasOffline.current) {
        setJustBack(true);
        setTimeout(() => setJustBack(false), 5000);
      }
      wasOffline.current = false;
    };
    const off = () => {
      setOnline(false);
      wasOffline.current = true;
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const cb: Listener = (ok, ms, kind) => {
      if (ok) {
        setLastOkAt(Date.now());
        if (ms > 3000) markSlow();
      } else if (kind === 'timeout' || kind === 'network') {
        markSlow();
      }
    };
    listeners.add(cb);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      listeners.delete(cb);
    };
  }, [markSlow]);

  // The queue lives in localStorage; this keeps the banner honest about how much is waiting.
  useEffect(() => {
    let stop = false;
    import('./queue')
      .then((m) => {
        if (stop) return;
        setPending(m.pendingCount());
        m.onQueueChange((n) => setPending(n));
        m.startAutoFlush();
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);

  const value = useMemo<Ctx>(
    () => ({ online, slow, lastOkAt, justBack, pending, noteOk: () => setLastOkAt(Date.now()), noteQueued: (n) => setPending(n) }),
    [online, slow, lastOkAt, justBack, pending],
  );
  return <NetCtx.Provider value={value}>{children}</NetCtx.Provider>;
}

export const useNet = (): Ctx => useContext(NetCtx);

// ---- the one request function
export type FetchOpts = { timeout?: number; retries?: number; label?: string };

export async function netFetch(input: string, init: RequestInit = {}, opts: FetchOpts = {}): Promise<Response> {
  const { timeout = 12000, retries = 0 } = opts;
  const started = Date.now();
  let attempt = 0;
  for (;;) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reportRequest(false, 0, 'offline');
      throw new NetError('offline');
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(input, { ...init, signal: ctrl.signal });
      clearTimeout(timer);
      // The worker answers 503 with this header when it could not reach the network at all.
      // That is a connection failure, not a server verdict.
      if (res.status === 503 && res.headers.get('x-eai-offline')) {
        if (attempt < retries) {
          attempt += 1;
          await sleep(400 * attempt);
          continue;
        }
        reportRequest(false, Date.now() - started, 'network');
        throw new NetError('network', 'offline');
      }
      if (res.status === 429) {
        reportRequest(false, Date.now() - started, 'ratelimit');
        throw new NetError('ratelimit', 'ratelimit', 429);
      }
      if (res.status >= 500) {
        if (attempt < retries) {
          attempt += 1;
          await sleep(400 * attempt);
          continue;
        }
        reportRequest(false, Date.now() - started, 'server');
        throw new NetError('server', 'server', res.status);
      }
      reportRequest(true, Date.now() - started);
      return res;
    } catch (e) {
      clearTimeout(timer);
      // A verdict the request already produced keeps its own meaning. The catch below exists to
      // classify a transport failure; re-classifying a 429 thrown just above would tell the
      // visitor their connection broke when the server simply said "too many, wait".
      if (e instanceof NetError) {
        reportRequest(false, Date.now() - started, e.kind);
        throw e;
      }
      const err = e as { name?: string } | null;
      const kind: NetErrorKind =
        err && err.name === 'AbortError'
          ? 'timeout'
          : typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'offline'
            : 'network';
      if (attempt < retries) {
        attempt += 1;
        await sleep(400 * attempt);
        continue;
      }
      reportRequest(false, Date.now() - started, kind);
      throw new NetError(kind, kind);
    }
  }
}

/** JSON in one step: parses, and turns a non-JSON body into a clear error instead of a crash. */
export async function netJson<T>(input: string, init: RequestInit = {}, opts: FetchOpts = {}): Promise<T> {
  const res = await netFetch(input, init, opts);
  try {
    return (await res.json()) as T;
  } catch {
    throw new NetError('bad', 'bad-json', res.status);
  }
}

/** Firebase and other SDK calls: bounded wait, classified error, never an endless await. */
export async function guarded<T>(p: Promise<T>, ms = 8000): Promise<T> {
  try {
    return await withTimeout(p, ms);
  } catch (e) {
    if (e instanceof NetError) {
      reportRequest(false, ms, e.kind);
      throw e;
    }
    // Only a transport-shaped SDK error is ours to reclassify. A real verdict from the service
    // (wrong password, account exists, permission denied) keeps its own code and its own message.
    const code = String((e as { code?: string } | null)?.code || '');
    if (code) {
      const ne = toNetError(e);
      if (ne.kind !== 'bad') {
        reportRequest(false, ms, ne.kind);
        throw ne;
      }
      throw e;
    }
    // Anything else already says what happened (otp_send_failed, start_failed, …): keep it.
    throw e;
  }
}

// The clock follows the language: Arabic numerals in Arabic, Latin numerals in English.
// A banner is the one place a stray Arabic-Indic digit would land in an English sentence.
const timeOf = (ts: number, lang: 'ar' | 'en') =>
  new Date(ts).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

/** The strip at the top of the app: offline, weak connection, back online, or writes waiting. */
export function NetBanner({ lang }: { lang: 'ar' | 'en' }) {
  const { online, slow, lastOkAt, justBack, pending } = useNet();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 20000);
    return () => clearInterval(t);
  }, []);
  void tick;

  let tone: 'off' | 'slow' | 'ok' | 'queue' | null = null;
  let text = '';
  if (!online) {
    tone = 'off';
    text =
      lang === 'ar'
        ? `مفيش اتصال بالإنترنت. اللي بتشوفه نسخة محفوظة على جهازك${lastOkAt ? ` من ${timeOf(lastOkAt, lang)}` : ''}، وأي تغيير بتعمله بيتحفظ هنا وهيتزامن أول ما الشبكة ترجع.`
        : `You are offline. You are reading a copy saved on this device${lastOkAt ? ` from ${timeOf(lastOkAt, lang)}` : ''}; changes are kept here and will sync when the connection returns.`;
  } else if (justBack) {
    tone = 'ok';
    text = lang === 'ar' ? 'رجعت الشبكة. بنحدّث البيانات.' : 'Back online. Refreshing the data.';
  } else if (slow) {
    tone = 'slow';
    text = lang === 'ar' ? 'الشبكة بطيئة دلوقتي. الطلبات بتاخد وقت أطول، وبنحاول تاني لوحدنا.' : 'The connection is slow right now. Requests take longer and we retry on our own.';
  } else if (pending > 0) {
    tone = 'queue';
    text =
      lang === 'ar'
        ? `في ${pending} تغيير محفوظ على الجهاز مستني يترفع.`
        : `${pending} change${pending === 1 ? '' : 's'} saved on this device, waiting to sync.`;
  }
  if (!tone) return null;
  return (
    <div className={`net-banner is-${tone}`} role="status" aria-live="polite" data-testid="net-banner">
      <span className="net-dot" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
