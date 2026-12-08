// The Microsoft door, driven end to end against a mocked provider.
//   npx esbuild functions/api/ms/*.ts --bundle --format=esm --platform=neutral --outdir=/tmp/msbuild
//   node tests/ms-mock.mjs
// Nothing here talks to Microsoft or to Firebase: every outbound call is stubbed, so the flow
// can be proved today and only the two secrets change when the registration exists.
import { generateKeyPairSync } from 'node:crypto';
import * as startMod from '/tmp/msbuild/start.js';
import * as callbackMod from '/tmp/msbuild/callback.js';
const start = startMod.onRequestGet;
const callback = callbackMod.onRequestGet;

const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const SA = JSON.stringify({ client_email: 'svc@eai.iam.gserviceaccount.com', private_key: pem, project_id: 'eai-world-82750' });
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// ---- 1. the start half
const startRes = await start({ request: new Request('https://eai-world.pages.dev/api/ms/start'), env: { MS_CLIENT_ID: 'client-123' } });
ok(startRes.status === 302, `start did not redirect (${startRes.status})`);
const loc = new URL(startRes.headers.get('location') || '');
ok(loc.hostname === 'login.microsoftonline.com', `start sent the browser to ${loc.hostname}`);
ok(loc.searchParams.get('client_id') === 'client-123', 'start lost the client id');
ok(loc.searchParams.get('redirect_uri') === 'https://eai-world.pages.dev/api/ms/callback', `redirect_uri was ${loc.searchParams.get('redirect_uri')}`);
ok(loc.searchParams.get('scope') === 'openid profile email', `scope was ${loc.searchParams.get('scope')}`);
ok(loc.searchParams.get('response_type') === 'code', 'start did not ask for a code');
const state = loc.searchParams.get('state') || '';
ok(/^[0-9a-f]{32}$/.test(state), `state was ${state}`);
const cookieHeader = startRes.headers.get('set-cookie') || '';
ok(cookieHeader.includes(`eai_ms_state=${state}`) && cookieHeader.includes('HttpOnly'), 'the state cookie was not set as HttpOnly');

// ---- 2. the callback half, against a mocked provider
const seen = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  seen.push(u);
  if (u.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'g-token' }), { status: 200 });
  if (u.includes('identitytoolkit.googleapis.com') && u.includes('accounts:lookup')) {
    return new Response(JSON.stringify({ users: [{ localId: 'UID123', email: 'someone@outlook.com' }] }), { status: 200 });
  }
  if (u.startsWith('https://login.microsoftonline.com/')) {
    const body = String(init?.body || '');
    ok(body.includes('grant_type=authorization_code'), 'the callback did not exchange an authorization code');
    ok(body.includes('client_secret=s3cret'), 'the callback did not send the secret');
    const idToken = `${b64u({ alg: 'RS256' })}.${b64u({ email: 'someone@outlook.com', tid: 'x' })}.sig`;
    return new Response(JSON.stringify({ id_token: idToken, access_token: 'ms' }), { status: 200 });
  }
  return new Response('{}', { status: 404 });
};
const env = { MS_CLIENT_ID: 'client-123', MS_CLIENT_SECRET: 's3cret', FIREBASE_SA: SA };
const cbReq = new Request(`https://eai-world.pages.dev/api/ms/callback?code=abc&state=${state}`, { headers: { cookie: `eai_ms_state=${state}` } });
const cbRes = await callback({ request: cbReq, env });
ok(cbRes.status === 302, `callback did not redirect (${cbRes.status})`);
const back = cbRes.headers.get('location') || '';
ok(back.includes('ms=ok'), `callback came back with ${back}`);
const token = decodeURIComponent((back.split('&t=')[1] || ''));
const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
ok(claims.uid === 'UID123', `the custom token carried uid ${claims.uid}, expected the Firebase uid`);
ok(claims.claims?.email === 'someone@outlook.com', 'the custom token lost the verified address');
ok(claims.iss === 'svc@eai.iam.gserviceaccount.com', 'the custom token was not signed by the service account');

// ---- 3. the refusals
const badState = await callback({ request: new Request(`https://eai-world.pages.dev/api/ms/callback?code=abc&state=deadbeef`, { headers: { cookie: `eai_ms_state=${state}` } }), env });
ok((badState.headers.get('location') || '').includes('ms=state'), 'a mismatched state was not refused');

globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'g' }), { status: 200 });
  if (u.includes('accounts:lookup')) return new Response(JSON.stringify({ users: [] }), { status: 200 });
  return new Response(JSON.stringify({ id_token: `${b64u({})}.${b64u({ email: 'nobody@outlook.com' })}.s` }), { status: 200 });
};
const noAccount = await callback({ request: new Request(`https://eai-world.pages.dev/api/ms/callback?code=abc&state=${state}`, { headers: { cookie: `eai_ms_state=${state}` } }), env });
ok((noAccount.headers.get('location') || '').includes('ms=noaccount'), 'an address with no account was not refused');

console.log('MS-CALLS ' + JSON.stringify(seen.map((u) => u.split('?')[0])));
console.log(fail.length ? 'MS-MOCK-FAIL ' + JSON.stringify(fail) : 'MS-MOCK-PASS');
process.exit(fail.length ? 1 : 0);
