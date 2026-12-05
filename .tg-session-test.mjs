// Temporary harness: minting a session for a verified phone, with a throwaway RSA key.
import { createServer } from 'node:http';
import { createVerify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const MOCK_PORT = 8799;
const APP = 'http://127.0.0.1:8788';
const SECRET = 's3cret-test';

const calls = [];
const mock = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    let parsed = null;
    try { parsed = JSON.parse(body); } catch { /* ignore */ }
    calls.push(parsed);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result: { message_id: calls.length } }));
  });
});
await new Promise((r) => mock.listen(MOCK_PORT, '127.0.0.1', r));

const post = async (path, body, headers = {}) => {
  const r = await fetch(APP + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  let j = null;
  try { j = await r.json(); } catch { /* ignore */ }
  return { status: r.status, json: j };
};
const hook = (update) => post('/api/tg/webhook', update, { 'x-telegram-bot-api-secret-token': SECRET });

const out = {};
const started = await post('/api/tg/start', {});
const token = started.json?.token;

// before any verification, minting is refused
out.mintBeforeVerify = (await post('/api/tg/session', { token })).json;

await hook({ message: { chat: { id: 999 }, from: { id: 999 }, text: `/start ${token}` } });
calls.length = 0;
await hook({ message: { chat: { id: 999 }, from: { id: 999 }, contact: { user_id: 999, phone_number: '+201097214409' } } });
const code = (calls.map((c) => c?.text || '').join(' ').match(/(\d{6})/) || [])[1];

// wrong code: still no mint
await post('/api/tg/verify', { token, code: '000000' });
out.mintAfterWrongCode = (await post('/api/tg/session', { token })).json;

// right code, then mint
out.verify = (await post('/api/tg/verify', { token, code })).json;
const minted = await post('/api/tg/session', { token });
out.mint = { status: minted.status, ok: minted.json?.ok, uid: minted.json?.uid, phone: minted.json?.phone };

// the token is a real RS256 JWT signed by the key, for that uid only
const jwt = String(minted.json?.customToken || '');
const [h, p, s] = jwt.split('.');
out.jwtShape = { parts: jwt.split('.').length, header: h ? JSON.parse(Buffer.from(h, 'base64url').toString()) : null };
const payload = p ? JSON.parse(Buffer.from(p, 'base64url').toString()) : null;
out.claims = payload ? { uid: payload.uid, claims: payload.claims, aud: payload.aud, iss: payload.iss, expIn: payload.exp - payload.iat } : null;
const pub = readFileSync('/tmp/sa-test.pub.pem', 'utf8');
const v = createVerify('RSA-SHA256');
v.update(`${h}.${p}`);
v.end();
out.signatureValid = s ? v.verify(pub, Buffer.from(s, 'base64url')) : false;

// a spent session cannot mint again
out.mintTwice = (await post('/api/tg/session', { token })).json;

// a made-up token cannot mint
out.mintUnknownToken = (await post('/api/tg/session', { token: 'b'.repeat(32) })).json;

console.log('RESULT ' + JSON.stringify(out, null, 1));
mock.close();
process.exit(0);
