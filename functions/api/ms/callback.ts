// GET /api/ms/callback?code=...&state=...
// The Microsoft door, second half.
//
// The rule, same as the code door: the uid is never taken from the request. The address comes
// from the id_token Microsoft signed, and the uid comes from Firebase's own record for that
// address. No account is created here: an address with no account is told so, because a
// Microsoft sign-in must attach to the account the person already has, not fork a second one.
//
// Bindings: MS_CLIENT_ID, MS_CLIENT_SECRET, MS_TENANT (optional), MS_REDIRECT_URI (optional),
//           FIREBASE_SA (secret, the service account JSON).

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
  const payload = b64url(JSON.stringify({
    iss: clientEmail, sub: clientEmail,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: now, exp: now + 3600, uid, claims,
  }));
  const key = await crypto.subtle.importKey('pkcs8', pemToPkcs8(privateKeyPem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
};

const accessToken = async (clientEmail: string, privateKey: string) => {
  const assertion = await signJwt(clientEmail, privateKey, '', {});
  // signJwt above is for custom tokens; this one needs the OAuth scope shape instead.
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: clientEmail, sub: clientEmail, scope: 'https://www.googleapis.com/auth/identitytoolkit',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const key = await crypto.subtle.importKey('pkcs8', pemToPkcs8(privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  const jwt = `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
  void assertion;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(jwt)}`,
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

// The address Microsoft vouches for. The token is exchanged directly with Microsoft, so the
// signature is theirs; we read the claim, we do not trust anything the browser sent.
const emailFromIdToken = (idToken: string) => {
  try {
    const part = idToken.split('.')[1] || '';
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4)));
    const email = String(claims.email || claims.preferred_username || '').trim().toLowerCase();
    return email;
  } catch {
    return '';
  }
};

const cookie = (request: Request, name: string) => {
  const raw = request.headers.get('cookie') || '';
  const hit = raw.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : '';
};

export const onRequestGet = async (context: any) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const back = (params: string) => new Response(null, { status: 302, headers: { location: `${url.origin}/#/signin?${params}`, 'cache-control': 'no-store' } });

  if (!env?.MS_CLIENT_ID || !env?.MS_CLIENT_SECRET || !env?.FIREBASE_SA) return json({ ok: false, error: 'not_configured' }, 503);
  if (!code || !state || state !== cookie(request, 'eai_ms_state')) return back('ms=state');

  const redirectUri = env.MS_REDIRECT_URI || `${url.origin}/api/ms/callback`;
  const tenant = env.MS_TENANT || 'common';
  const tokenRes = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.MS_CLIENT_ID,
      client_secret: env.MS_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      scope: 'openid profile email',
    }).toString(),
  });
  if (!tokenRes.ok) return back('ms=exchange');
  const tokens = (await tokenRes.json().catch(() => ({}))) as { id_token?: string };
  const email = emailFromIdToken(tokens.id_token || '');
  if (!email) return back('ms=noemail');

  let sa: { client_email?: string; private_key?: string; project_id?: string } = {};
  try {
    sa = JSON.parse(String(env.FIREBASE_SA));
  } catch {
    return json({ ok: false, error: 'not_configured' }, 503);
  }
  if (!sa.client_email || !sa.private_key || !sa.project_id) return json({ ok: false, error: 'not_configured' }, 503);

  const found = await uidForEmail(sa.project_id, email, sa.client_email, sa.private_key);
  if (!found.ok) return back('ms=lookup');
  if (!found.uid) return back('ms=noaccount');

  const customToken = await signJwt(sa.client_email, sa.private_key, found.uid, { email, email_verified: true, ms_linked: true });
  console.log(JSON.stringify({ event: 'ms_signin', email, uid: found.uid, at: new Date().toISOString() }));
  // The token goes back in the fragment, which never reaches a server or a log.
  return new Response(null, {
    status: 302,
    headers: {
      location: `${url.origin}/#/signin?ms=ok&t=${encodeURIComponent(customToken)}`,
      'set-cookie': 'eai_ms_state=; Path=/api/ms; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
      'cache-control': 'no-store',
    },
  });
};
