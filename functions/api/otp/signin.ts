// POST /api/otp/signin  { email, code }
// The code door on the sign-in tab: a correct six-digit code that was mailed to the address
// becomes a Firebase custom token for the account that owns that address.
//
// The minting rule, in code and nowhere else: the uid is never taken from the request. It is
// read from Firebase's own record for the verified address, and only after the code for that
// exact address checked out. An address with no account gets nothing.
//
// Bindings: OTP_CODES (KV), FIREBASE_SA (secret, the service account JSON).

const MAX_ATTEMPTS = 5;
const IP_PER_HOUR = 20;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const sha256 = async (value: string) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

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

const signJwt = async (
  clientEmail: string,
  privateKeyPem: string,
  uid: string,
  claims: Record<string, unknown>,
) => {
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

// A service-account access token, so the lookup below is the admin lookup and never a public one.
const accessToken = async (clientEmail: string, privateKey: string) => {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      scope: 'https://www.googleapis.com/auth/identitytoolkit',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(privateKey),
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

// The sign-up tab's code door: an address nobody has an account for yet gets one, with no
// password at all. Its proof is the same six digits, so the account starts verified.
const markEmailVerified = async (project: string, uid: string, clientEmail: string, privateKey: string) => {
  const bearer = await accessToken(clientEmail, privateKey);
  if (!bearer) return false;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`, {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ localId: uid, emailVerified: true }),
  });
  return r.ok;
};

const createUser = async (project: string, email: string, clientEmail: string, privateKey: string) => {
  const bearer = await accessToken(clientEmail, privateKey);
  if (!bearer) return '';
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts`, {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email, emailVerified: true }),
  });
  const j = (await r.json().catch(() => ({}))) as { localId?: string; error?: { message?: string } };
  if (r.ok && j.localId) return j.localId;
  if (String(j?.error?.message || '') === 'DUPLICATE_EMAIL') return uidForEmail(project, email, clientEmail, privateKey);
  return '';
};

type Found = { uid: string; hasPassword: boolean };

const lookupUser = async (project: string, email: string, clientEmail: string, privateKey: string): Promise<Found> => {
  const bearer = await accessToken(clientEmail, privateKey);
  if (!bearer) return { uid: '', hasPassword: false };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email: [email] }),
  });
  if (!r.ok) return { uid: '', hasPassword: false };
  const j = (await r.json().catch(() => ({}))) as {
    users?: { localId?: string; email?: string; passwordHash?: string }[];
  };
  const hit = (j.users || []).find((u) => String(u.email || '').toLowerCase() === email);
  // No password hash means this address has never had a password: it was opened by a code.
  return { uid: hit?.localId || '', hasPassword: Boolean(hit?.passwordHash) };
};

const uidForEmail = async (project: string, email: string, clientEmail: string, privateKey: string) =>
  (await lookupUser(project, email, clientEmail, privateKey)).uid;


export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  let email = '';
  let code = '';
  let create = false;
  try {
    const body = await request.json();
    email = String(body?.email || '').trim().toLowerCase();
    code = String(body?.code || '').replace(/\D/g, '');
    create = body?.create === true;
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!email || code.length !== 6) return json({ ok: false, error: 'bad_request' }, 400);
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json({ ok: false, error: 'not_configured' }, 503);

  // One address cannot be guessed at from many places, and one place cannot spray addresses.
  const ip = String(request.headers.get('cf-connecting-ip') || 'unknown');
  const ipKey = `si_ip:${ip}`;
  const ipUsed = Number((await env.OTP_CODES.get(ipKey)) || 0);
  if (ipUsed >= IP_PER_HOUR) return json({ ok: false, error: 'rate_limited' }, 429);
  await env.OTP_CODES.put(ipKey, String(ipUsed + 1), { expirationTtl: 3600 });

  const key = `otp:${email}`;
  const raw = await env.OTP_CODES.get(key);
  if (!raw) return json({ ok: false, error: 'expired' }, 400);

  const record = JSON.parse(raw) as { hash: string; attempts: number };
  if (record.attempts >= MAX_ATTEMPTS) {
    await env.OTP_CODES.delete(key);
    return json({ ok: false, error: 'too_many' }, 429);
  }
  if ((await sha256(code)) !== record.hash) {
    record.attempts += 1;
    await env.OTP_CODES.put(key, JSON.stringify(record), { expirationTtl: 600 });
    return json({ ok: false, error: 'wrong' }, 400);
  }

  // The code is right, and it is spent whether or not an account turns out to exist.
  await env.OTP_CODES.delete(key);
  await env.OTP_CODES.delete(`rl:${email}`);

  let sa: { client_email?: string; private_key?: string; project_id?: string } = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json({ ok: false, error: 'not_configured' }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) {
    return json({ ok: false, error: 'not_configured' }, 503);
  }

  // A second address attached to an existing account: /api/alt/link wrote this record only
  // after codes mailed to both addresses checked out, so the uid here is as trustworthy as
  // Firebase's own record for a primary address.
  const mapped = await env.OTP_CODES.get(`altmap:${email}`);
  const found = mapped ? { uid: mapped, hasPassword: false } : await lookupUser(sa.project_id, email, sa.client_email, sa.private_key);
  let uid = found.uid;
  let hasPassword = found.hasPassword;
  if (!uid && create) {
    const made = await createUser(sa.project_id, email, sa.client_email, sa.private_key);
    if (made) {
      uid = made;
      hasPassword = false;
    }
  }
  if (!uid) return json({ ok: false, error: 'no_account' }, 404);

  // The code just came out of that inbox, so the address is proven. Mark the record itself, not
  // only the token: an account created earlier through the password path is unverified in
  // Firebase, and a custom token's claims do not survive a refresh, so without this the person
  // would be walled again about an hour later. The service account here already has the right.
  await markEmailVerified(sa.project_id, uid, sa.client_email, sa.private_key);

  // The session says whether this address has a password, so the account page can name the way
  // in truthfully instead of claiming a password the account does not have.
  const claims: Record<string, unknown> = { email, email_verified: true };
  if (mapped) claims.linked_email = true;
  if (!hasPassword) claims.code_only = true;
  const customToken = await signJwt(sa.client_email, sa.private_key, uid, claims);

  // Every code sign-in leaves a trace: who, when, from where.
  const at = new Date().toISOString();
  console.log(JSON.stringify({ event: create ? 'otp_signup' : 'otp_signin', email, uid, at, ip }));
  await env.OTP_CODES.put(
    `si:${at}:${email}`,
    JSON.stringify({ email, uid, at, ip }),
    { expirationTtl: 60 * 60 * 24 * 30 },
  );

  return json({ ok: true, customToken, uid });
};
