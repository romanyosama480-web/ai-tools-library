// POST /api/alt/link  { owner, second, ownerCode, secondCode }
// Attaches a second address to the account that already lives on the first one.
//
// The rule this file exists to keep: the uid is never taken from the request. It is read from
// Firebase's own record for the OWNER address, and only after a code mailed to that address and
// a code mailed to the SECOND address both checked out. The second address must not already
// belong to another account. Nothing is written before both codes are right, so an address
// cannot be attached by guessing.
//
// The result is one KV record, altmap:<second> = uid, which /api/otp/signin reads so that
// either address opens the same account.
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

const signJwt = async (clientEmail: string, privateKeyPem: string, scope: string) => {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ iss: clientEmail, sub: clientEmail, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const key = await crypto.subtle.importKey('pkcs8', pemToPkcs8(privateKeyPem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
};

const accessToken = async (clientEmail: string, privateKey: string) => {
  const assertion = await signJwt(clientEmail, privateKey, 'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(assertion)}`,
  });
  if (!r.ok) return '';
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  return j.access_token || '';
};

const uidForEmail = async (project: string, email: string, clientEmail: string, privateKey: string) => {
  const bearer = await accessToken(clientEmail, privateKey);
  if (!bearer) return { uid: '', ok: false };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email: [email] }),
  });
  if (!r.ok) return { uid: '', ok: false };
  const j = (await r.json().catch(() => ({}))) as { users?: { localId?: string; email?: string }[] };
  const hit = (j.users || []).find((u) => String(u.email || '').toLowerCase() === email);
  return { uid: hit?.localId || '', ok: true };
};

// One code, checked against its stored hash, with the same attempt counting the sign-in door
// uses. The record is deleted on success so a code cannot be replayed.
const checkCode = async (env: any, role: string, email: string, code: string) => {
  const key = `alt:${role}:${email}`;
  const raw = await env.OTP_CODES.get(key);
  if (!raw) return 'expired';
  const record = JSON.parse(raw) as { hash: string; attempts: number };
  if (record.attempts >= MAX_ATTEMPTS) {
    await env.OTP_CODES.delete(key);
    return 'too_many';
  }
  if ((await sha256(code)) !== record.hash) {
    record.attempts += 1;
    await env.OTP_CODES.put(key, JSON.stringify(record), { expirationTtl: 600 });
    return 'wrong';
  }
  return 'ok';
};

export const onRequestPost = async (context: any) => {
  const { request, env } = context;
  let owner = '';
  let second = '';
  let ownerCode = '';
  let secondCode = '';
  try {
    const body = await request.json();
    owner = String(body?.owner || '').trim().toLowerCase();
    second = String(body?.second || '').trim().toLowerCase();
    ownerCode = String(body?.ownerCode || '').replace(/\D/g, '');
    secondCode = String(body?.secondCode || '').replace(/\D/g, '');
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!owner || !second || owner === second || ownerCode.length !== 6 || secondCode.length !== 6) {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!env?.OTP_CODES || !env?.FIREBASE_SA) return json({ ok: false, error: 'not_configured' }, 503);

  const ip = String(request.headers.get('cf-connecting-ip') || 'unknown');
  const ipKey = `alt_ip:${ip}`;
  const ipUsed = Number((await env.OTP_CODES.get(ipKey)) || 0);
  if (ipUsed >= IP_PER_HOUR) return json({ ok: false, error: 'rate_limited' }, 429);
  await env.OTP_CODES.put(ipKey, String(ipUsed + 1), { expirationTtl: 3600 });

  // Both proofs first: nothing is looked up and nothing is written until both codes are right.
  const ownerCheck = await checkCode(env, 'owner', owner, ownerCode);
  if (ownerCheck !== 'ok') return json({ ok: false, error: ownerCheck, field: 'ownerCode' }, 400);
  const secondCheck = await checkCode(env, 'second', second, secondCode);
  if (secondCheck !== 'ok') return json({ ok: false, error: secondCheck, field: 'secondCode' }, 400);
  // Both codes are right, so they are spent together. A wrong second code never burns the
  // first one: the person can correct it without asking for another mail.
  await env.OTP_CODES.delete(`alt:owner:${owner}`);
  await env.OTP_CODES.delete(`alt:second:${second}`);

  let sa: { client_email?: string; private_key?: string; project_id?: string } = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json({ ok: false, error: 'not_configured' }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) {
    return json({ ok: false, error: 'not_configured' }, 503);
  }

  const ownerLookup = await uidForEmail(sa.project_id, owner, sa.client_email, sa.private_key);
  if (!ownerLookup.ok) return json({ ok: false, error: 'lookup_failed' }, 502);
  if (!ownerLookup.uid) return json({ ok: false, error: 'no_account', field: 'owner' }, 404);

  const secondLookup = await uidForEmail(sa.project_id, second, sa.client_email, sa.private_key);
  if (!secondLookup.ok) return json({ ok: false, error: 'lookup_failed' }, 502);
  if (secondLookup.uid && secondLookup.uid !== ownerLookup.uid) {
    return json({ ok: false, error: 'second_in_use', field: 'second' }, 409);
  }
  if (secondLookup.uid === ownerLookup.uid) {
    return json({ ok: true, uid: ownerLookup.uid, already: true });
  }

  await env.OTP_CODES.put(`altmap:${second}`, ownerLookup.uid);
  await env.OTP_CODES.delete(`alt_rl:owner:${owner}`);
  await env.OTP_CODES.delete(`alt_rl:second:${second}`);

  const at = new Date().toISOString();
  console.log(JSON.stringify({ event: 'alt_email_linked', owner, second, uid: ownerLookup.uid, at, ip }));
  return json({ ok: true, uid: ownerLookup.uid, second });
};
