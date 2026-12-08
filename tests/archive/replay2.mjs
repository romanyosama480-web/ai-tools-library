// Replay proof: sign in with the QA mailbox through the code door, change something with the
// network down, confirm the device keeps it and says so, then confirm it lands in Firestore.
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = 'https://eai-world.pages.dev/';
const PROJECT = 'eai-world-82750';
const MAILBOX = 'eaiworldqa153816@euploading.com';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
const tm = JSON.parse(readFileSync('/tmp/tm_tok.json', 'utf8')).token;
const mail = async (path) => {
  const r = await fetch(`https://api.mail.tm${path}`, { headers: { authorization: `Bearer ${tm}` } });
  return { status: r.status, body: await r.json().catch(() => null) };
};

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  userDataDir: '/tmp/chrome-qa',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--lang=ar'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
let auth = '';
await page.setRequestInterception(true);
page.on('request', (r) => {
  const h = r.headers();
  if (!auth && /firestore\.googleapis\.com/.test(r.url()) && h.authorization) auth = h.authorization;
  r.continue().catch(() => undefined);
});
const shot = async (n) => {
  try {
    await page.screenshot({ path: `/downloads/replay-${n}.png` });
  } catch {}
};
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400));
const setValue = (sel, value) =>
  page.evaluate(
    (s, v) => {
      const el = document.querySelector(s);
      if (!el) return 'missing';
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return el.value;
    },
    sel,
    value,
  );
const doc = async (uid) => {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`, { headers: { authorization: auth } });
  return { status: r.status, body: await r.json().catch(() => null) };
};

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => {});
  await page.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => {});
  await wait(2500);

  await page.click('[data-testid="opt-google-email"]').catch(() => {});
  await wait(500);
  out.emailSet = await setValue('input[type="email"]', MAILBOX);
  await page.click('[data-testid="code-instead"]').catch(() => {});
  await wait(600);
  const since = Date.now();
  await page.click('[data-testid="email-form"] button[type="submit"]').catch(() => {});
  await wait(4000);
  out.afterSend = (await text()).slice(0, 140);

  let code = '';
  for (let i = 0; i < 24; i += 1) {
    const list = await mail('/messages');
    const msgs = (list.body?.['hydra:member'] || []).filter((m) => new Date(m.createdAt).getTime() >= since - 120000);
    if (msgs.length) {
      const one = await mail(`/messages/${msgs[0].id}`);
      const body = String(one.body?.text || (one.body?.html || []).join(' '));
      const m = body.match(/\b(\d{6})\b/);
      if (m) {
        code = m[1];
        break;
      }
    }
    await wait(2500);
  }
  out.code = code ? 'received' : 'none';
  if (!code) {
    await shot('01-no-code');
    console.log(JSON.stringify(out));
    await browser.close();
    process.exit(0);
  }

  await setValue('input[autocomplete="one-time-code"]', code);
  await page.click('[data-testid="email-form"] button[type="submit"]').catch(() => {});
  for (let i = 0; i < 20; i += 1) {
    await wait(1000);
    if (/الرئيسية|Home|قائمتي|My list/.test(await text())) break;
  }
  out.signedIn = /الرئيسية|Home|قائمتي|My list/.test(await text());
  const uid = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('eai.session.v1') || '{}')?.uid || '';
    } catch {
      return '';
    }
  });
  out.uid = uid;
  await wait(3000);
  if (!auth && uid) {
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await wait(5000);
  }
  // the ID token lives in Firebase's own IndexedDB record; read it there to check Firestore
  let idToken = '';
  try {
    idToken = await page.evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('firebaseLocalStorageDb');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const tx = db.transaction('firebaseLocalStorage', 'readonly');
      const all = await new Promise((res, rej) => {
        const q = tx.objectStore('firebaseLocalStorage').getAll();
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
      const v = all.map((a) => a && a.value).find((v) => v && v.stsTokenManager && v.stsTokenManager.accessToken);
      return v ? v.stsTokenManager.accessToken : '';
    });
  } catch (e) {
    out.tokenError = String(e).slice(0, 80);
  }
  if (idToken) auth = `Bearer ${idToken}`;
  out.token = Boolean(idToken);
  const before = uid ? await doc(uid) : { status: 0 };
  out.before = { status: before.status, lang: before.body?.fields?.lang?.stringValue ?? null };
  await shot('02-before');

  // the app must be in the opposite language to what is stored, so the queued write is a change
  const docLang = out.before.lang || 'ar';
  for (let i = 0; i < 3; i += 1) {
    const cur = await page.evaluate(() => document.documentElement.lang || 'ar');
    if (cur === docLang) break;
    await page.click('.appbar-actions .lang').catch(() => {});
    await wait(1500);
  }
  out.langBeforeOffline = await page.evaluate(() => document.documentElement.lang || 'ar');
  await wait(1500);
  out.docAfterAlign = (await doc(uid)).body?.fields?.lang?.stringValue ?? null;

  // the change, with the network down
  await page.setOfflineMode(true);
  await wait(1500);
  await page.click('.appbar-actions .lang').catch(() => {});
  await wait(2500);
  const off = await text();
  out.queueLength = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('eai.queue.v1') || '[]').length;
    } catch {
      return -1;
    }
  });
  out.queued = out.queueLength > 0;
  out.offlineText = off.slice(0, 150);
  await shot('03-queued');

  // the line comes back
  await page.setOfflineMode(false);
  let landed = null;
  for (let i = 0; i < 20; i += 1) {
    await wait(2000);
    const after = uid ? await doc(uid) : { status: 0 };
    const lang = after.body?.fields?.lang?.stringValue ?? null;
    if (lang && lang !== out.before.lang) {
      landed = lang;
      break;
    }
  }
  out.landed = landed;
  await wait(3000);
  out.stripCleared = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('eai.queue.v1') || '[]').length === 0;
    } catch {
      return false;
    }
  });
  await shot('04-synced');
  console.log(JSON.stringify(out));
} catch (e) {
  out.error = String(e).slice(0, 200);
  console.log(JSON.stringify(out));
} finally {
  await browser.close();
}
