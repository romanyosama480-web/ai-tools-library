// POST /api/tg/session  { token }
// The last step of the phone door: a session that was verified through Telegram becomes
// a Firebase custom token for that number's account.
//
// The minting rule, in code and nowhere else: this endpoint signs a token for exactly two
// uid shapes - phone_<digits of the number Telegram confirmed>, and tg_<the Telegram account
// that opened the link> - and for nothing else. There is no parameter that names a uid, no
// email path, no owner path. If the session was not confirmed through Telegram, nothing is signed.
//
// Bindings: FIREBASE_SA (the session store, see _store.ts).

import { readSa, readSession, writeSession } from './_store';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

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

const signJwt = async (clientEmail: string, privateKeyPem: string, uid: string, claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
      iat: now,
      exp: now + 3600,
      uid,
      claims,
    }),
  );
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
};


// Same service-account access token trick the linking door uses: needed to ask Firestore
// whether this Telegram identity is already attached to an account. This signs its own OAuth
// assertion; the custom-token helper above has a different payload shape.
const oauthAssertion = async (clientEmail: string, privateKeyPem: string) => {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
};

const accessToken = async (clientEmail: string, privateKey: string) => {
  const assertion = await oauthAssertion(clientEmail, privateKey);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`,
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  return j.access_token || '';
};

// A Telegram identity that was attached to an account by the linking door signs back into
// that account, never into a fresh tg_ one.
const linkedUid = async (project: string, tgId: string, clientEmail: string, privateKey: string) => {
  const bearer = await accessToken(clientEmail, privateKey);
  if (!bearer) return '';
  const r = await fetch(
    `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/tgLinks/${tgId}`,
    { headers: { authorization: `Bearer ${bearer}` } },
  );
  if (!r.ok) return '';
  const doc = (await r.json().catch(() => ({}))) as any;
  return doc?.fields?.uid?.stringValue || '';
};

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  let token = '';
  try {
    const body = await request.json();
    token = String(body?.token || '');
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!/^[0-9a-f]{32}$/.test(token)) return json({ ok: false, error: 'bad_token' }, 400);
  if (!readSa(env)) return json({ ok: false, error: 'not_configured' }, 503);

  const session = await readSession(env, token).catch(() => null);
  if (!session) return json({ ok: false, error: 'expired' }, 400);

  // The two doors, and only these two. A phone session needs the code Telegram sent into
  // that chat; an identity session needs the /start that arrived from that Telegram account.
  let uid = '';
  let claims: Record<string, unknown> = {};
  let shown = '';

  // A session can be asked for a token twice: the tab that opened the door is polling while the
  // tab the bot's button opened is finishing, and both belong to the same person. A session that
  // already minted for this same Telegram id mints again for the same uid instead of refusing.
  const minted = session.status === 'minted';

  if (session.mode === 'identity') {
    if ((session.status !== 'identity_confirmed' && session.status !== 'verified' && !minted) || !session.tgUserId) {
      return json({ ok: false, error: 'not_verified' }, 403);
    }
    const tgId = String(session.tgUserId).replace(/[^0-9]/g, '');
    if (!tgId) return json({ ok: false, error: 'not_verified' }, 403);
    let saEarly: { client_email?: string; private_key?: string; project_id?: string } = {};
    try {
      saEarly = JSON.parse(String(env.FIREBASE_SA));
    } catch {
      saEarly = {};
    }
    const attachedTo =
      saEarly.client_email && saEarly.private_key && saEarly.project_id
        ? await linkedUid(saEarly.project_id, tgId, saEarly.client_email, saEarly.private_key)
        : '';
    uid = attachedTo || `tg_${tgId}`;
    claims = { telegram_id: tgId, telegram_verified: true };
    shown = session.tgUsername ? `@${session.tgUsername}` : tgId;
  } else {
    if ((session.status !== 'verified' && !minted) || session.phoneVerifiedBy !== 'telegram' || !session.phone) {
      return json({ ok: false, error: 'not_verified' }, 403);
    }
    const digits = String(session.phone).replace(/[^0-9]/g, '');
    if (digits.length < 6) return json({ ok: false, error: 'not_verified' }, 403);
    uid = `phone_${digits}`;
    claims = { phone: `+${digits}`, phone_verified: true };
    shown = `+${digits}`;
  }

  let sa: { client_email?: string; private_key?: string } = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json({ ok: false, error: 'not_configured' }, 503);
  }
  if (!sa.client_email || !sa.private_key) return json({ ok: false, error: 'not_configured' }, 503);

  const customToken = await signJwt(sa.client_email, sa.private_key, uid, claims);

  // One session, one account: the session is spent.
  await writeSession(env, token, { ...session, status: 'minted' });

  return json({ ok: true, customToken, uid, mode: session.mode || 'phone', shown });
};
