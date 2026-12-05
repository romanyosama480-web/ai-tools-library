// Temporary harness: the Telegram-identity door (item 6), same throwaway key.
import { createServer } from 'node:http';
import { createVerify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const MOCK_PORT = 8799;
const APP = 'http://127.0.0.1:8788';
const SECRET = 's3cret-test';
const calls = [];
const mock = createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    let p = null;
    try { p = JSON.parse(b); } catch { /* ignore */ }
    calls.push(p);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"ok":true,"result":{"message_id":1}}');
  });
});
await new Promise((r) => mock.listen(MOCK_PORT, '127.0.0.1', r));

const post = async (path, body, headers = {}) => {
  const r = await fetch(APP + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  let j = null;
  try { j = await r.json(); } catch { /* ignore */ }
  return { status: r.status, json: j };
};
const hook = (u) => post('/api/tg/webhook', u, { 'x-telegram-bot-api-secret-token': SECRET });

const out = {};
const started = await post('/api/tg/start', { mode: 'identity' });
const token = started.json?.token;
out.startMode = started.json?.mode;
out.link = started.json?.link;
out.mintBeforeStart = (await post('/api/tg/session', { token })).json;

calls.length = 0;
await hook({ message: { chat: { id: 4242 }, from: { id: 4242, username: 'someone_tg' }, text: `/start ${token}` } });
out.botMessages = calls.length;
out.botText = calls[0]?.text;
out.botKeyboard = calls[0]?.reply_markup || null;
out.statusAfterStart = await (await fetch(`${APP}/api/tg/status?token=${token}`)).json();

const minted = await post('/api/tg/session', { token });
out.mint = { status: minted.status, uid: minted.json?.uid, shown: minted.json?.shown, mode: minted.json?.mode };
const [h, p, s] = String(minted.json?.customToken || '').split('.');
out.payload = p ? JSON.parse(Buffer.from(p, 'base64url').toString()) : null;
const v = createVerify('RSA-SHA256');
v.update(`${h}.${p}`);
v.end();
out.signatureValid = s ? v.verify(readFileSync('/tmp/sa-test.pub.pem', 'utf8'), Buffer.from(s, 'base64url')) : false;
out.mintTwice = (await post('/api/tg/session', { token })).json;

const phoneStart = await post('/api/tg/start', {});
out.phoneModeMintBeforeContact = (await post('/api/tg/session', { token: phoneStart.json.token })).json;

console.log('RESULT ' + JSON.stringify(out, null, 1));
mock.close();
process.exit(0);
