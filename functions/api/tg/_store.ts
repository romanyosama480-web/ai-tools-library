// One store for a Telegram session, and it is Firestore.
//
// Why not KV: a session written by the webhook (in whatever edge Telegram reaches) has to be read
// by the visitor's browser a second later, from their own edge. Cloudflare KV is cached at the
// edge for up to 60 seconds, so the browser kept reading "awaiting_chat" for a session the bot had
// already confirmed. Firestore reads are strongly consistent, so both sides see the same record.
//
// Access is server-side only, with the service account in FIREBASE_SA. The rules refuse every
// client read and write on these collections, so a token in a URL cannot be used to read anybody
// else's session.
//
// Bindings: FIREBASE_SA (the service account JSON). For local tests only, FIRESTORE_EMULATOR
// (e.g. http://127.0.0.1:8383) sends the same calls at the emulator, which needs no credentials.

export type TgSession = {
  mode: 'phone' | 'identity';
  status: string;
  createdAt: number;
  updatedAt: number;
  chatId?: number;
  fromId?: number;
  tgUserId?: string;
  tgUsername?: string | null;
  phone?: string;
  phoneVerifiedBy?: string;
  hash?: string | null;
  attempts?: number;
  sentAt?: number;
  confirmedAt?: number;
  deviceId?: string;
};

export const TTL_MS = 15 * 60 * 1000;

type Sa = { client_email?: string; private_key?: string; project_id?: string };

const b64url = (bytes: Uint8Array | string) => {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let s = '';
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const pemToPkcs8 = (pem: string) => {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, '').replace(/-----END PRIVATE KEY-----/, '').replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
};

export const readSa = (env: any): Sa | null => {
  try {
    const sa = JSON.parse(String(env?.FIREBASE_SA || ''));
    return sa && sa.client_email && sa.private_key ? sa : null;
  } catch {
    return null;
  }
};

const accessToken = async (sa: Sa): Promise<string> => {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(String(sa.private_key)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  const assertion = `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`,
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  return j.access_token || '';
};

// The emulator takes any bearer and needs no project in the host, so a local run is honest about
// the same code path without a real service account.
const base = (env: any, sa: Sa) =>
  String(env?.FIRESTORE_EMULATOR || '').replace(/\/$/, '') ||
  `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)`;

const headers = async (env: any, sa: Sa) => {
  const emu = String(env?.FIRESTORE_EMULATOR || '');
  const token = emu ? 'owner' : await accessToken(sa);
  return { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
};

const enc = (v: unknown): Record<string, unknown> => {
  if (typeof v === 'number') return { integerValue: String(Math.trunc(v)) };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (v === null || v === undefined) return { nullValue: null };
  return { stringValue: String(v) };
};

const dec = (f: any): unknown => {
  if (!f || typeof f !== 'object') return undefined;
  if ('stringValue' in f) return f.stringValue;
  if ('integerValue' in f) return Number(f.integerValue);
  if ('booleanValue' in f) return f.booleanValue;
  if ('nullValue' in f) return null;
  if ('timestampValue' in f) return f.timestampValue;
  return undefined;
};

export const getDoc = async (env: any, path: string): Promise<Record<string, any> | null> => {
  const sa = readSa(env);
  if (!sa) return null;
  const r = await fetch(`${base(env, sa)}/documents/${path}`, { headers: await headers(env, sa) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`firestore_read_${r.status}`);
  const doc = (await r.json().catch(() => ({}))) as any;
  const out: Record<string, any> = {};
  for (const [k, f] of Object.entries(doc?.fields || {})) out[k] = dec(f);
  return out;
};

export const setDoc = async (env: any, path: string, data: Record<string, unknown>): Promise<boolean> => {
  const sa = readSa(env);
  if (!sa) return false;
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) fields[k] = enc(v);
  const r = await fetch(`${base(env, sa)}/documents/${path}`, {
    method: 'PATCH',
    headers: await headers(env, sa),
    body: JSON.stringify({ fields }),
  });
  return r.ok;
};

export const deleteDoc = async (env: any, path: string): Promise<void> => {
  const sa = readSa(env);
  if (!sa) return;
  await fetch(`${base(env, sa)}/documents/${path}`, { method: 'DELETE', headers: await headers(env, sa) }).catch(() => undefined);
};

const key = (token: string) => `tgSessions/${token}`;

export const readSession = async (env: any, token: string): Promise<TgSession | null> => {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const doc = await getDoc(env, key(token));
  if (!doc) return null;
  const session = doc as unknown as TgSession;
  if (!session.createdAt || Date.now() - session.createdAt > TTL_MS) {
    await deleteDoc(env, key(token));
    return null;
  }
  return session;
};

export const writeSession = async (env: any, token: string, session: TgSession): Promise<boolean> =>
  setDoc(env, key(token), { ...session, updatedAt: Date.now() });

export const chatIndex = (chatId: number | string) => `tgChats/${chatId}`;
// A device is what ties a confirmed session back to the browser that started it, so the site never
// depends on a token surviving in a URL. One device points at its newest session.
export const deviceIndex = (deviceId: string) => `tgDevices/${deviceId}`;
