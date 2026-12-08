// POST /api/tg/link  { token }   Authorization: Bearer <Firebase ID token>
// The linking door: a Telegram identity that Telegram itself confirmed is attached to the
// account that is already signed in, instead of becoming an account of its own.
//
// Safety rules, in code and nowhere else:
//   - the caller must present a real Firebase ID token; its uid comes from Google's own
//     accounts:lookup answer, never from the request body;
//   - the Telegram id comes from the server-side session, never from the request body;
//   - one Telegram identity belongs to one account: a second account asking for the same
//     identity is refused with already_linked, and nothing is written.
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

const signJwt = async (clientEmail: string, privateKeyPem: string, payload: Record<string, unknown>) => {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${b64url(new Uint8Array(sig))}`;
};

// One access token for both Google calls below: identity lookup and Firestore.
const accessToken = async (clientEmail: string, privateKey: string) => {
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt(clientEmail, privateKey, {
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${assertion}`,
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  return j.access_token || '';
};

const docUrl = (project: string, path: string) =>
  `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}`;

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  const auth = String(request.headers.get('authorization') || '');
  const idToken = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  if (!idToken) return json({ ok: false, error: 'no_session' }, 401);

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
  // Attaching the same identity twice is the same outcome, not an error: the card and the bot's
  // button can both finish the same session.
  if (session.mode !== 'identity' || (session.status !== 'identity_confirmed' && session.status !== 'linked') || !session.tgUserId) {
    return json({ ok: false, error: 'not_verified' }, 403);
  }
  const tgId = String(session.tgUserId).replace(/[^0-9]/g, '');
  if (!tgId) return json({ ok: false, error: 'not_verified' }, 403);

  let sa: { client_email?: string; private_key?: string; project_id?: string } = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json({ ok: false, error: 'not_configured' }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) return json({ ok: false, error: 'not_configured' }, 503);

  const bearer = await accessToken(sa.client_email, sa.private_key);
  if (!bearer) return json({ ok: false, error: 'not_configured' }, 503);
  const authed = { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' };

  // Whose account is this? Google answers, not the browser.
  const lookup = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup', {
    method: 'POST',
    headers: authed,
    body: JSON.stringify({ idToken }),
  });
  const looked = (await lookup.json().catch(() => ({}))) as { users?: { localId?: string }[] };
  const uid = looked?.users?.[0]?.localId || '';
  if (!lookup.ok || !uid) return json({ ok: false, error: 'no_session' }, 401);

  // Is this Telegram identity already someone else's?
  const existing = await fetch(docUrl(sa.project_id, `tgLinks/${tgId}`), { headers: authed });
  if (existing.ok) {
    const doc = (await existing.json().catch(() => ({}))) as any;
    const owner = doc?.fields?.uid?.stringValue || '';
    if (owner && owner !== uid) return json({ ok: false, error: 'already_linked' }, 409);
  } else if (existing.status !== 404) {
    return json({ ok: false, error: 'link_failed' }, 502);
  }

  const shown = session.tgUsername ? `@${session.tgUsername}` : tgId;
  const now = new Date().toISOString();
  const username = session.tgUsername ? String(session.tgUsername) : '';

  const writeLink = await fetch(
    `${docUrl(sa.project_id, `tgLinks/${tgId}`)}?updateMask.fieldPaths=uid&updateMask.fieldPaths=username&updateMask.fieldPaths=at`,
    {
      method: 'PATCH',
      headers: authed,
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          username: { stringValue: username },
          at: { timestampValue: now },
        },
      }),
    },
  );
  if (!writeLink.ok) return json({ ok: false, error: 'link_failed' }, 502);

  const writeUser = await fetch(`${docUrl(sa.project_id, `users/${uid}`)}?updateMask.fieldPaths=telegram`, {
    method: 'PATCH',
    headers: authed,
    body: JSON.stringify({
      fields: {
        telegram: {
          mapValue: {
            fields: {
              id: { stringValue: tgId },
              username: { stringValue: username },
              at: { timestampValue: now },
            },
          },
        },
      },
    }),
  });
  if (!writeUser.ok) return json({ ok: false, error: 'link_failed' }, 502);

  // One session, one link: the session is spent.
  await writeSession(env, token, { ...session, status: 'linked' });

  return json({ ok: true, telegram: { id: tgId, username, shown } });
};

export const onRequestOptions = async () =>
  new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'POST, OPTIONS',
    },
  });
