// Browser test for the Telegram door, with the Telegram side driven synthetically.
//   npm run build:emulator
//   npx firebase emulators:exec --only firestore,auth --project eai-app "node tests/tg-gate.mjs"
//
// The point of this suite is the failure a phone actually produces: the visitor presses the row,
// Telegram takes the screen, the tab comes back reloaded, and the token that was only in React
// state is gone. So every check reloads the tab between opening the door and finishing it.
// The stub answers exactly what the deployed Functions answer, and the "bot" is one call that
// flips the session to identity_confirmed, which is what the webhook writes.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import admin from 'firebase-admin';

const ROOT = new URL('../dist-emu/', import.meta.url).pathname;
const PORT = 4189;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const sessions = new Map(); // token -> { mode, status, tgId, tgUsername }
const devices = new Map(); // deviceId -> token, as the server keeps it
const TG_ID = '777001';
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const readBody = async (req) => { let raw = ''; for await (const c of req) raw += c; try { return JSON.parse(raw || '{}'); } catch { return {}; } };

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  if (path === '/api/tg/start') {
    const body = await readBody(req);
    const token = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const mode = body.mode === 'identity' ? 'identity' : 'phone';
    sessions.set(token, { mode, status: 'awaiting_chat' });
    if (typeof body.deviceId === 'string' && /^[0-9a-f]{32}$/.test(body.deviceId)) devices.set(body.deviceId, token);
    json(res, 200, { ok: true, mode, token, link: `https://t.me/eaiworld_verify_bot?start=${token}`, bot: 'eaiworld_verify_bot', expiresIn: 900 });
    return;
  }
  if (path === '/api/tg/status') {
    const s = sessions.get(url.searchParams.get('token') || '');
    if (!s) { json(res, 200, { ok: true, status: 'expired' }); return; }
    const masked = s.phone ? `+20\u2022\u2022\u2022002` : null;
    json(res, 200, { ok: true, status: s.status, mode: s.mode, phone: s.phone ? masked : null, verifiedBy: s.status === 'verified' ? 'telegram' : null });
    return;
  }
  if (path === '/api/tg/claim') {
    const { deviceId } = await readBody(req);
    const token = devices.get(String(deviceId || ''));
    if (!token) { json(res, 200, { ok: false, error: 'none' }); return; }
    const s = sessions.get(token);
    if (!s) { json(res, 200, { ok: false, error: 'expired' }); return; }
    const done = s.status === 'identity_confirmed' || s.status === 'verified' || s.status === 'minted' || s.status === 'linked';
    json(res, 200, { ok: done, token, status: s.status, mode: s.mode, phone: s.phone ? '+20\u2022\u2022\u2022002' : null });
    return;
  }
  if (path === '/api/tg/verify') {
    const { token, code } = await readBody(req);
    const s = sessions.get(token || '');
    if (!s) { json(res, 400, { ok: false, error: 'expired' }); return; }
    if (s.status !== 'code_sent') { json(res, 400, { ok: false, error: 'no_code' }); return; }
    if (String(code) !== s.code) { json(res, 400, { ok: false, error: 'wrong' }); return; }
    s.status = 'verified';
    json(res, 200, { ok: true, phone: s.phone, verifiedBy: 'telegram' });
    return;
  }
  // the synthetic contact share: this is what the webhook writes when the person shares a number
  if (path === '/__contact') {
    const s = sessions.get(url.searchParams.get('token') || '');
    if (s) { s.status = 'code_sent'; s.code = '654321'; s.phone = '+201000000002'; }
    json(res, 200, { ok: Boolean(s) });
    return;
  }
  if (path === '/api/tg/session') {
    const { token } = await readBody(req);
    const s = sessions.get(token || '');
    if (!s) { json(res, 400, { ok: false, error: 'expired' }); return; }
    // the mode decides which door this is, exactly as the real endpoint does
    if (s.mode !== 'identity' && s.status === 'verified') {
      const uid = `phone_${String(s.phone).replace(/[^0-9]/g, '')}`;
      const customToken = await admin.auth().createCustomToken(uid, { phone_verified: true, phone: s.phone });
      s.status = 'minted';
      json(res, 200, { ok: true, customToken, uid, mode: s.mode, shown: s.phone });
      return;
    }
    if (s.status !== 'identity_confirmed' && s.status !== 'verified') { json(res, 403, { ok: false, error: 'not_verified' }); return; }
    const uid = `tg_${s.tgId}`;
    const customToken = await admin.auth().createCustomToken(uid, { telegram_id: s.tgId, telegram_verified: true });
    s.status = 'minted';
    json(res, 200, { ok: true, customToken, uid, mode: s.mode, shown: s.tgUsername ? `@${s.tgUsername}` : s.tgId });
    return;
  }
  if (path === '/api/tg/link' || path === '/api/tg/linked') {
    const auth = String(req.headers.authorization || '');
    const idToken = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : '';
    let uid = '';
    try { uid = (await admin.auth().verifyIdToken(idToken)).uid; } catch { json(res, 401, { ok: false, error: 'no_session' }); return; }
    const db = admin.firestore();
    if (path === '/api/tg/linked') {
      const snap = await db.doc(`users/${uid}`).get();
      const tg = (snap.data() || {}).telegram;
      if (!tg?.id) { json(res, 200, { ok: true, linked: false }); return; }
      json(res, 200, { ok: true, linked: true, telegram: { id: tg.id, username: tg.username || '', shown: tg.username ? `@${tg.username}` : tg.id } });
      return;
    }
    const { token } = await readBody(req);
    const s = sessions.get(token || '');
    if (!s) { json(res, 400, { ok: false, error: 'expired' }); return; }
    if (s.status !== 'identity_confirmed') { json(res, 403, { ok: false, error: 'not_verified' }); return; }
    const link = await db.doc(`tgLinks/${s.tgId}`).get();
    if (link.exists && link.data()?.uid && link.data().uid !== uid) { json(res, 409, { ok: false, error: 'already_linked' }); return; }
    await db.doc(`tgLinks/${s.tgId}`).set({ uid, username: s.tgUsername || '', at: new Date() }, { merge: true });
    await db.doc(`users/${uid}`).set({ telegram: { id: s.tgId, username: s.tgUsername || '', at: new Date() } }, { merge: true });
    s.status = 'linked';
    json(res, 200, { ok: true, telegram: { id: s.tgId, username: s.tgUsername || '', shown: s.tgUsername ? `@${s.tgUsername}` : s.tgId } });
    return;
  }
  if (path === '/__code') {
    const s = sessions.get(url.searchParams.get('token') || '');
    if (s) { s.status = 'code_sent'; s.code = '654321'; s.tgId = TG_ID; s.tgUsername = 'probe_user'; }
    json(res, 200, { ok: Boolean(s), code: '654321' });
    return;
  }
  // the synthetic Telegram: this is the one line the webhook writes
  if (path === '/__confirm') {
    const s = sessions.get(url.searchParams.get('token') || '');
    if (s) { s.status = 'identity_confirmed'; s.tgId = TG_ID; s.tgUsername = 'probe_user'; }
    json(res, 200, { ok: Boolean(s) });
    return;
  }
  if (path.startsWith('/api/')) { json(res, 200, { ok: true }); return; }
  try {
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : decodeURIComponent(path)));
    const info = await stat(file);
    const full = info.isDirectory() ? join(file, 'index.html') : file;
    res.writeHead(200, { 'content-type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(await readFile(full));
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8383';
admin.initializeApp({ projectId: 'eai-app' });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const B = `http://127.0.0.1:${PORT}/`;
let passed = 0;
const fails = [];
const check = async (name, fn) => {
  try { await fn(); console.log(`PASS  ${name}`); passed += 1; }
  catch (e) { console.log(`FAIL  ${name} :: ${e.message}`); fails.push(name); }
};
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pending = (p) => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('eai.tg.pending.v1') || 'null'); } catch { return null; } });
const set = (p, sel, v, i = 0) => p.evaluate((s, val, idx) => {
  const el = document.querySelectorAll(s)[idx];
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  el.focus(); setter.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true }));
}, sel, v, i);
const newPage = async (width = 390) => {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
  // Seed the profile once per tab. A reload must keep what the page wrote, which is the whole
  // point of this suite, so the wipe is guarded by a session flag instead of running every load.
  await p.evaluateOnNewDocument(() => {
    try {
      if (!sessionStorage.getItem('eai.tg.seeded')) {
        localStorage.clear();
        localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: 'ar' }));
        sessionStorage.setItem('eai.tg.seeded', '1');
      }
    } catch { /* ignore */ }
  });
  return p;
};

// 1 + 2. signed out: the door opens, and the tab that comes back still has it open
let gateToken = '';
await check('signed out: the Telegram row opens a session that survives a reload', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-option]', { timeout: 25000 });
  p.on('console', (m) => { if (m.type() === 'error') console.log('      console:', m.text().slice(0, 160)); });
  p.on('pageerror', (e) => console.log('      pageerror:', String(e).slice(0, 200)));
  await p.evaluate(() => document.querySelector('[data-testid=tg-option]').click());
  try {
    await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  } catch (e) {
    const dump = await p.evaluate(() => ({
      text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300),
      panel: !!document.querySelector('[data-testid=tg-panel]'),
      phonePanel: !!document.querySelector('[data-testid=phone-panel]'),
      pending: localStorage.getItem('eai.tg.pending.v1'),
      alerts: [...document.querySelectorAll('[role=alert], .notice')].map((x) => x.textContent.trim()).join(' | '),
    }));
    throw new Error(`no panel: ${JSON.stringify(dump)}`);
  }
  const link = await p.evaluate(() => document.querySelector('[data-testid=tg-panel] a[href*="t.me"]')?.getAttribute('href') || '');
  assert(/^https:\/\/t\.me\/eaiworld_verify_bot\?start=[0-9a-f]{32}$/.test(link), `the panel does not carry a usable bot link: ${link}`);
  const saved = await pending(p);
  assert(saved && /^[0-9a-f]{32}$/.test(saved.token), `no pending session was written: ${JSON.stringify(saved)}`);
  assert(saved.mode === 'identity', `the session was opened in the wrong mode: ${saved.mode}`);
  gateToken = saved.token;
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  const after = await pending(p);
  assert(after?.token === gateToken, `the reloaded tab lost the session: ${JSON.stringify(after)}`);
  await p.screenshot({ path: '/tmp/tg-resumed-ar-390.png' });
  await p.close();
});

// 3. the "I am back" button finishes without waiting for a timer
await check('signed out: a reloaded tab finishes by itself once the bot confirmed', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-option]', { timeout: 25000 });
  await p.evaluate(() => document.querySelector('[data-testid=tg-option]').click());
  await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  const saved = await pending(p);
  // the visitor is in Telegram and the tab comes back reloaded; the bot sends the digits while it
  // is back, and the page picks them up without anything being pressed
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  await fetch(`${B}__code?token=${saved.token}`);
  await p.waitForSelector('[data-testid=tg-panel] input[autocomplete=one-time-code]', { timeout: 25000 });
  await set(p, '[data-testid=tg-panel] input[autocomplete=one-time-code]', '654321');
  await p.evaluate(() => document.querySelector('[data-testid=tg-panel] .btn').click());
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 30000 });
  await p.screenshot({ path: '/tmp/tg-signed-in-ar-390.png' });
  const user = await admin.auth().getUser(`tg_${TG_ID}`).catch(() => null);
  assert(!!user, 'no account was created in Auth for the confirmed Telegram identity');
  assert((await pending(p)) === null, 'the finished session was left on the device');
  await p.close();
});

// 4. signed in: the account card attaches the handle, and survives the same reload
await check('signed in: the account card attaches the Telegram handle after a reload', async () => {
  const email = 'tg-owner@example.com';
  await admin.auth().createUser({ email, password: 'Passw0rd!123', emailVerified: true }).catch(() => undefined);
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  await set(p, 'input[type=email]', email);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await set(p, 'form.auth-form input[type=password]', 'Passw0rd!123');
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 30000 });
  await p.goto(`${B}#/account`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-link-card]', { timeout: 25000 });
  const hasBtn = await p.evaluate(() => !!document.querySelector('[data-testid=tg-link-card] button'));
  assert(hasBtn, 'the account card has no Telegram button');
  await p.evaluate(() => document.querySelector('[data-testid=tg-link-card] button').click());
  await p.waitForSelector('[data-testid=tg-link-resume]', { timeout: 20000 });
  const saved = await pending(p);
  assert(saved?.mode === 'identity', `the card did not write a pending session: ${JSON.stringify(saved)}`);
  await fetch(`${B}__confirm?token=${saved.token}`);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-link-resume]', { timeout: 25000 });
  await p.evaluate(() => document.querySelector('[data-testid=tg-link-resume]').click());
  await p.waitForFunction(() => /تم التأكيد|تيليجرام اتأكد|@probe_user/.test(document.body.innerText), { timeout: 30000 });
  await p.screenshot({ path: '/tmp/tg-linked-ar-390.png' });
  const uid = (await admin.auth().getUserByEmail(email)).uid;
  const doc = await admin.firestore().doc(`users/${uid}`).get();
  assert(doc.data()?.telegram?.id === TG_ID, `the handle was not written to users/${uid}: ${JSON.stringify(doc.data())}`);
  await p.close();
});

// 5. a session the server no longer knows says so, and stops being offered
await check('a dead session is cleared instead of being retried for ever', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-option]', { timeout: 25000 });
  await p.evaluate(() => document.querySelector('[data-testid=tg-option]').click());
  await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  const saved = await pending(p);
  sessions.delete(saved.token); // the server forgot it (expired)
  await p.waitForFunction(() => /انتهت الجلسة|expired/i.test(document.body.innerText), { timeout: 20000 });
  assert((await pending(p)) === null, 'a dead session was left on the device');
  await p.close();
});

// 6 + 7 + 8. the bot's button: the token arrives in the address and the site finishes by itself
await check('the bot button: a confirmed token in the address signs the person in with no press', async () => {
  const token = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  sessions.set(token, { mode: 'identity', status: 'identity_confirmed', tgId: TG_ID, tgUsername: 'probe_user' });
  const p = await newPage();
  await p.goto(`${B}?tg=${token}`, { waitUntil: 'domcontentloaded' });
  // The gate is also missing while the app is still booting, so wait for it first: it has to be
  // there before its disappearance can mean the person is signed in.
  await p.waitForSelector('[data-testid=login-gate]', { timeout: 30000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 35000 });
  const url = await p.evaluate(() => window.location.href);
  assert(!/[?&]tg=/.test(url), `the token was left in the address: ${url}`);
  assert((await pending(p)) === null, 'the finished session was left on the device');
  await p.screenshot({ path: '/tmp/tg-handoff-in-ar-390.png' });
  await p.close();
});

await check('the bot button: an unconfirmed token lands on the waiting panel for that token', async () => {
  const token = '00112233445566778899aabbccddeeff';
  sessions.set(token, { mode: 'identity', status: 'awaiting_chat' });
  const p = await newPage();
  await p.goto(`${B}?tg=${token}`, { waitUntil: 'domcontentloaded' });
  // A token from the bot carries no bot link, so the panel is its instruction line and the way
  // out; the poll does the finishing.
  await p.waitForSelector('[data-testid=tg-panel]', { timeout: 35000 });
  const saved = await pending(p);
  assert(saved?.token === token, `the panel is not for the token in the address: ${JSON.stringify(saved)}`);
  assert(saved.mode === 'identity', `wrong mode adopted: ${saved.mode}`);
  const url = await p.evaluate(() => window.location.href);
  assert(!/[?&]tg=/.test(url), `the token was left in the address: ${url}`);
  await p.screenshot({ path: '/tmp/tg-handoff-wait-ar-390.png' });
  await p.close();
});

await check('the bot button: a token the server does not know fails honestly instead of hanging', async () => {
  const p = await newPage();
  await p.goto(`${B}?tg=deadbeefdeadbeefdeadbeefdeadbeef`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /انتهت الجلسة|expired/i.test(document.body.innerText), { timeout: 30000 });
  assert((await pending(p)) === null, 'a dead token was left on the device');
  const url = await p.evaluate(() => window.location.href);
  assert(!/[?&]tg=/.test(url), `the token was left in the address: ${url}`);
  await p.screenshot({ path: '/tmp/tg-handoff-dead-ar-390.png' });
  await p.close();
});

await check('the bot button while signed in: the token attaches the handle with no press', async () => {
  const email = 'tg-handoff@example.com';
  await admin.auth().createUser({ email, password: 'Passw0rd!123', emailVerified: true }).catch(() => undefined);
  const token = 'ffeeddccbbaa99887766554433221100';
  // Its own Telegram id: the handle used by the earlier check is already attached to another
  // account, and one Telegram account belongs to one site account.
  const TG_ID_2 = '777002';
  sessions.set(token, { mode: 'identity', status: 'identity_confirmed', tgId: TG_ID_2, tgUsername: 'probe_two' });
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  await set(p, 'input[type=email]', email);
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForSelector('form.auth-form input[type=password]', { timeout: 20000 });
  await set(p, 'form.auth-form input[type=password]', 'Passw0rd!123');
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 30000 });
  // the button arrives while the person is already signed in: this is an attach, not a sign-in
  await p.goto(`${B}?tg=${token}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /#\/account/.test(window.location.href), { timeout: 35000 });
  await p.waitForSelector('[data-testid=tg-link-card]', { timeout: 25000 });
  const url = await p.evaluate(() => window.location.href);
  assert(!/[?&]tg=/.test(url), `the token was left in the address: ${url}`);
  const uid = (await admin.auth().getUserByEmail(email)).uid;
  const doc = await admin.firestore().doc(`users/${uid}`).get();
  assert(doc.data()?.telegram?.id === TG_ID_2, `the handle was not attached: ${JSON.stringify(doc.data())}`);
  await p.screenshot({ path: '/tmp/tg-handoff-linked-ar-390.png' });
  await p.close();
});

// 10. the number door is on the gate next to the Telegram one, and survives a reload too
await check('phone door: the row is on the gate, opens its own session, and survives a reload', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=phone-option]', { timeout: 25000 });
  const both = await p.evaluate(() => !!document.querySelector('[data-testid=phone-option]') && !!document.querySelector('[data-testid=tg-option]'));
  assert(both, 'the gate does not show both Telegram rows');
  await p.evaluate(() => document.querySelector('[data-testid=phone-option]').click());
  await p.waitForSelector('[data-testid=phone-panel]', { timeout: 25000 });
  const saved = await pending(p);
  assert(saved?.mode === 'phone', `the number door did not open a phone session: ${JSON.stringify(saved)}`);
  await p.screenshot({ path: '/tmp/tg-phone-wait-ar-390.png' });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=phone-panel]', { timeout: 25000 });
  const after = await pending(p);
  assert(after?.token === saved.token, `the reloaded tab lost the number session: ${JSON.stringify(after)}`);
  await p.close();
});

// 11. the code: the masked number, a wrong code said plainly, the right one signs the person in
await check('phone door: masked number, wrong code refused, right code signs in and the account shows it', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=phone-option]', { timeout: 25000 });
  await p.evaluate(() => document.querySelector('[data-testid=phone-option]').click());
  await p.waitForSelector('[data-testid=phone-panel]', { timeout: 25000 });
  const saved = await pending(p);
  // the person shares the number in Telegram, then comes back and presses the one button
  await fetch(`${B}__contact?token=${saved.token}`);
  // The number panel has no "I am back" button by the owner's instruction: the page polls and the
  // code step appears on its own, so the check waits for it instead of pressing anything.
  try {
    await p.waitForSelector('[data-testid=phone-panel] input[autocomplete=one-time-code]', { timeout: 25000 });
  } catch (e) {
    const dump = await p.evaluate(() => ({
      panel: document.querySelector('[data-testid=phone-panel]')?.innerText.replace(/\s+/g, ' ').slice(0, 260) || '(no panel)',
      resume: !!document.querySelector('[data-testid=tg-resume]'),
      inputs: [...document.querySelectorAll('input')].map((i) => i.getAttribute('autocomplete') || i.type).join(','),
    }));
    const st = await (await fetch(`${B}api/tg/status?token=${saved.token}`)).text();
    throw new Error(`no code step: ${JSON.stringify(dump)} status=${st}`);
  }
  const lead = await p.evaluate(() => document.querySelector('[data-testid=phone-panel]').innerText.replace(/\s+/g, ' '));
  assert(/\u2022/.test(lead) && /002/.test(lead), `the panel does not show the masked number: ${lead}`);
  await set(p, '[data-testid=phone-panel] input[autocomplete=one-time-code]', '000000');
  await p.evaluate(() => document.querySelector('[data-testid=phone-panel] .btn').click());
  await p.waitForFunction(() => /الرمز غلط|code is wrong/i.test(document.body.innerText), { timeout: 20000 });
  assert(!!(await p.$('[data-testid=phone-panel] input[autocomplete=one-time-code]')), 'a wrong code closed the code step');
  await set(p, '[data-testid=phone-panel] input[autocomplete=one-time-code]', '654321');
  await p.evaluate(() => document.querySelector('[data-testid=phone-panel] .btn').click());
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 30000 });
  await p.goto(`${B}#/account`, { waitUntil: 'domcontentloaded' });
  // The card names the confirmed number and carries the "موثّق" badge; the label is the part that
  // only exists for a phone-verified account.
  await p.waitForFunction(() => /002/.test(document.body.innerText) && /الرقم المؤكَّد|Confirmed number/.test(document.body.innerText), { timeout: 25000 });
  await p.screenshot({ path: '/tmp/tg-phone-account-ar-390.png' });
  await p.close();
});

await check('the device claim: a confirmed session finishes from a page with nothing in the address', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-option]', { timeout: 25000 });
  await p.evaluate(() => document.querySelector('[data-testid=tg-option]').click());
  await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  const saved = await pending(p);
  const deviceId = await p.evaluate(() => localStorage.getItem('eai.tg.device.v1'));
  assert(/^[0-9a-f]{32}$/.test(String(deviceId)), `no device id was kept: ${deviceId}`);
  assert(devices.get(deviceId) === saved.token, 'the server does not know this device');
  // the bot confirms, the saved session is thrown away, and the site is opened with no token at all
  await fetch(`${B}__confirm?token=${saved.token}`);
  await p.evaluate(() => localStorage.removeItem('eai.tg.pending.v1'));
  await p.goto(B, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=login-gate]', { timeout: 30000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 30000 });
  assert((await pending(p)) === null, 'the claim left a pending session behind');
  await p.screenshot({ path: '/tmp/tg-claim-in-ar-390.png' });
  await p.close();
});

await check('identity door: six digits from the bot sign the person in, with no storage and no URL', async () => {
  const p = await newPage();
  await p.goto(`${B}#/signin`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-option]', { timeout: 25000 });
  await p.evaluate(() => document.querySelector('[data-testid=tg-option]').click());
  await p.waitForSelector('[data-testid=tg-panel] a[href*="t.me"]', { timeout: 25000 });
  const saved = await pending(p);
  await fetch(`${B}__code?token=${saved.token}`);
  // the saved session is dropped on purpose: the page finds it again by the device id it keeps,
  // and the digits are what finishes the sign-in
  await p.evaluate(() => localStorage.removeItem('eai.tg.pending.v1'));
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-testid=tg-option]', { timeout: 25000 });
  await p.waitForSelector('[data-testid=tg-panel] input[autocomplete=one-time-code]', { timeout: 25000 });
  const lead = await p.evaluate(() => document.querySelector('[data-testid=tg-panel]').innerText.replace(/\s+/g, ' '));
  assert(/ستة أرقام|six digits/i.test(lead), `the panel does not ask for the digits: ${lead}`);
  await set(p, '[data-testid=tg-panel] input[autocomplete=one-time-code]', '000000');
  await p.evaluate(() => document.querySelector('[data-testid=tg-panel] .btn').click());
  await p.waitForFunction(() => /الرمز غلط|code is wrong/i.test(document.body.innerText), { timeout: 20000 });
  await set(p, '[data-testid=tg-panel] input[autocomplete=one-time-code]', '654321');
  await p.evaluate(() => document.querySelector('[data-testid=tg-panel] .btn').click());
  await p.waitForFunction(() => !document.querySelector('[data-testid=login-gate]'), { timeout: 30000 });
  await p.screenshot({ path: '/tmp/tg-code-in-ar-390.png' });
  await p.close();
});

await browser.close();
server.close();
console.log(`\n${passed}/${passed + fails.length} passed`);
if (fails.length) { console.log('failed: ' + fails.join('; ')); process.exit(1); }
