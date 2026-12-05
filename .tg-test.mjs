// Temporary harness: the Telegram verification half, against a local mock of the
// Telegram Bot API. Nothing here talks to the real bot.
import { createServer } from 'node:http';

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
    calls.push({ url: req.url, body: parsed });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result: { message_id: calls.length } }));
  });
});
await new Promise((r) => mock.listen(MOCK_PORT, '127.0.0.1', r));

const post = async (path, body, headers = {}) => {
  const r = await fetch(APP + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  let j = null;
  try { j = await r.json(); } catch { /* ignore */ }
  return { status: r.status, json: j };
};
const get = async (path) => {
  const r = await fetch(APP + path);
  let j = null;
  try { j = await r.json(); } catch { /* ignore */ }
  return { status: r.status, json: j };
};
const hook = (update, secret = SECRET) => post('/api/tg/webhook', update, { 'x-telegram-bot-api-secret-token': secret });
const texts = () => calls.map((c) => c.body?.text || '');
const codeFromChat = () => {
  const t = texts().join('\n');
  const m = t.match(/(\d{6})/);
  return m ? m[1] : '';
};

const out = {};

// 1. the site opens a session
const started = await post('/api/tg/start', {});
out.start = { status: started.status, hasToken: !!started.json?.token, link: started.json?.link };
const token = started.json?.token;

// 2. wrong secret is refused
out.badSecret = (await hook({ message: { chat: { id: 1 }, from: { id: 1 }, text: `/start ${token}` } }, 'nope')).status;

// 3. /start binds the chat and sends exactly one message with a contact button
calls.length = 0;
out.startBind = (await hook({ message: { chat: { id: 555 }, from: { id: 555 }, text: `/start ${token}` } })).status;
out.startBindMessages = calls.length;
out.startBindKeyboard = JSON.stringify(calls[0]?.body?.reply_markup || {});
out.statusAfterBind = (await get(`/api/tg/status?token=${token}`)).json;

// 4. a forwarded contact card (not the sender's own) is ignored
calls.length = 0;
await hook({ message: { chat: { id: 555 }, from: { id: 555 }, contact: { user_id: 999, phone_number: '+201000000001' } } });
out.forwardedContactMessages = calls.length;

// 5. the sender's own contact produces exactly one message, and it carries a 6-digit code
calls.length = 0;
await hook({ message: { chat: { id: 555 }, from: { id: 555 }, contact: { user_id: 555, phone_number: '+201097214409' } } });
out.contactMessages = calls.length;
out.contactText = texts()[0];
const code = codeFromChat();
out.codeLooksRight = /^\d{6}$/.test(code);
out.statusAfterContact = (await get(`/api/tg/status?token=${token}`)).json;

// 6. arbitrary text gets silence
calls.length = 0;
await hook({ message: { chat: { id: 555 }, from: { id: 555 }, text: 'hello? are you there' } });
await hook({ message: { chat: { id: 555 }, from: { id: 555 }, text: '/help' } });
out.chatterMessages = calls.length;

// 7. wrong code is refused, right code verifies, and only then does the number come back
const wrong = code === '111111' ? '222222' : '111111';
out.wrongCode = (await post('/api/tg/verify', { token, code: wrong })).json;
const ok = await post('/api/tg/verify', { token, code });
out.rightCode = ok.json;
out.statusAfterVerify = (await get(`/api/tg/status?token=${token}`)).json;

// 8. a second chat cannot ride on the first chat's session
calls.length = 0;
const other = await post('/api/tg/start', {});
await hook({ message: { chat: { id: 777 }, from: { id: 777 }, contact: { user_id: 777, phone_number: '+201000000002' } } });
out.unboundChatMessages = calls.length;
out.otherTokenUntouched = (await get(`/api/tg/status?token=${other.json.token}`)).json;

// 9. unknown token is reported as expired, never as verified
out.unknownToken = (await get('/api/tg/status?token=0123456789abcdef0123456789abcdef')).json;

console.log('RESULT ' + JSON.stringify(out, null, 1));
mock.close();
process.exit(0);
