// POST /api/tg/session  { token }
// The last step of the phone door: a session that was verified through Telegram becomes
// a Firebase custom token for that number's account.
//
// The minting rule, in code and nowhere else: this endpoint signs a token for exactly two
// uid shapes - phone_<digits of the number Telegram confirmed>, and tg_<the Telegram account
// that opened the link> - and for nothing else. There is no parameter that names a uid, no
// email path, no owner path. If the session was not confirmed through Telegram, nothing is signed.
//
// Bindings: OTP_CODES (KV), FIREBASE_SA (secret, the service account JSON).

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
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json({ ok: false, error: 'not_configured' }, 503);

  const raw = await env.OTP_CODES.get(`tgsess:${token}`);
  if (!raw) return json({ ok: false, error: 'expired' }, 400);

  const session = JSON.parse(raw) as Record<string, any>;

  // The two doors, and only these two. A phone session needs the code Telegram sent into
  // that chat; an identity session needs the /start that arrived from that Telegram account.
  let uid = '';
  let claims: Record<string, unknown> = {};
  let shown = '';

  if (session.mode === 'identity') {
    if (session.status !== 'identity_confirmed' || !session.tgUserId) {
      return json({ ok: false, error: 'not_verified' }, 403);
    }
    const tgId = String(session.tgUserId).replace(/[^0-9]/g, '');
    if (!tgId) return json({ ok: false, error: 'not_verified' }, 403);
    uid = `tg_${tgId}`;
    claims = { telegram_id: tgId, telegram_verified: true };
    shown = session.tgUsername ? `@${session.tgUsername}` : tgId;
  } else {
    if (session.status !== 'verified' || session.phoneVerifiedBy !== 'telegram' || !session.phone) {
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
  await env.OTP_CODES.put(`tgsess:${token}`, JSON.stringify({ ...session, status: 'minted' }), {
    expirationTtl: 900,
  });

  return json({ ok: true, customToken, uid, mode: session.mode || 'phone', shown });
};
