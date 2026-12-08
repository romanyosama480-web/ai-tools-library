// End to end: sign in with the throwaway QA mailbox, make a change with the network down,
// confirm it is kept and announced, then confirm it lands in Firestore when the line returns.
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = 'https://eai-world.pages.dev/';
const PROJECT = 'eai-world-82750';
const MAILBOX = 'eaiworldqa153816@euploading.com';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

const tmToken = JSON.parse(readFileSync('/tmp/tm_tok.json', 'utf8'));
const token = tmToken.token || tmToken.access_token || tmToken;

const mailGet = async (path) => {
  const r = await fetch(`https://api.mail.tm${path}`, { headers: { authorization: `Bearer ${token}` } });
  return { status: r.status, body: await r.json().catch(() => null) };
};

// 1. the code, from the mailbox
const readCode = async (sinceMs) => {
  for (let i = 0; i < 24; i += 1) {
    const list = await mailGet('/messages');
    if (list.status !== 200) return { error: `mail.tm ${list.status}` };
    const msgs = (list.body?.['hydra:member'] || []).filter((m) => new Date(m.createdAt).getTime() >= sinceMs - 120000);
    if (msgs.length) {
      const one = await mailGet(`/messages/${msgs[0].id}`);
      const body = String(one.body?.text || one.body?.html?.join(' ') || '');
      const m = body.match(/\b(\d{6})\b/);
      if (m) return { code: m[1], subject: msgs[0].subject };
    }
    await wait(2500);
  }
  return { error: 'no code arrived' };
};

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--lang=ar'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
let authHeader = '';
await page.setRequestInterception(true);
page.on('request', (req) => {
  const h = req.headers();
  if (!authHeader && /firestore\.googleapis\.com/.test(req.url()) && h.authorization) authHeader = h.authorization;
  req.continue().catch(() => undefined);
});
const shot = async (n) => {
  try {
    await page.screenshot({ path: `/downloads/replay-${n}.png` });
    return true;
  } catch {
    return false;
  }
};
const body = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 500));
const readDoc = async (uid) => {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`, {
    headers: { authorization: authHeader },
  });
  return { status: r.status, body: await r.json().catch(() => null) };
};

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
  await page.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
  await wait(2000);

  // open the email form first, then take the code door inside it
  await page.click('[data-testid="opt-google-email"]').catch(() => undefined);
  await wait(700);
  const opened = await page.evaluate(() => {
    const link = Array.from(document.querySelectorAll('button, a')).find((b) => /طلب رمز/.test(b.textContent || ''));
    if (link) {
      link.click();
      return true;
    }
    return false;
  });
  out.codeDoorLink = opened;
  await wait(800);
  await page.click('input[type="email"]', { clickCount: 3 });
  await page.type('input[type="email"]', MAILBOX);
  const since = Date.now();
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('form button[type="submit"], form button')).find((x) => /أرسل|ابعت|إرسال|التالي/.test(x.textContent || ''));
    if (b) b.click();
  });
  await wait(4000);
  out.afterSend = (await body()).slice(0, 160);
  const got = await readCode(since);
  out.mail = got.error || `code ${got.code ? 'received' : 'missing'} (${got.subject || ''})`;
  if (!got.code) {
    await shot('01-no-code');
    console.log(JSON.stringify(out));
    await browser.close();
    process.exit(0);
  }

  // type the code and sign in
  await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('input'));
    const codeInput = inputs.find((i) => (i.getAttribute('inputmode') || '') === 'numeric' || /رمز/.test(i.getAttribute('aria-label') || '') || i.type === 'tel' || i.type === 'text');
    if (codeInput) {
      codeInput.focus();
      codeInput.value = '';
    }
  });
  const codeField = await page.$('input[inputmode="numeric"]');
  if (codeField) await codeField.type(got.code);
  else await page.keyboard.type(got.code);
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('form button[type="submit"], form button')).find((x) => /دخول|تأكيد|تحقق/.test(x.textContent || ''));
    if (b) b.click();
  });
  for (let i = 0; i < 20; i += 1) {
    await wait(1000);
    const t = await body();
    if (/الرئيسية|استكشاف|قائمتي|حسابي/.test(t)) break;
  }
  const signedIn = /الرئيسية|استكشاف|قائمتي/.test(await body());
  out.signedIn = signedIn;
  const uid = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('eai.session.v1') || '{}')?.uid || '';
    } catch {
      return '';
    }
  });
  out.uid = uid;
  await wait(2500);
  if (!authHeader) {
    // one more page load so the app talks to Firestore while interception is on
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(4000);
  }
  out.hasToken = Boolean(authHeader);
  const before = uid ? await readDoc(uid) : { status: 0 };
  out.beforeStatus = before.status;
  out.beforeLang = before.body?.fields?.lang?.stringValue ?? null;
  out.beforeShot = await shot('02-signed-in');

  // 2. change with the network down
  await page.setOfflineMode(true);
  await wait(1200);
  await page.click('.appbar-actions .lang').catch(() => undefined);
  await wait(2500);
  const offlineText = await body();
  out.queued = /مستني يترفع/.test(offlineText);
  out.offlineText = offlineText.slice(0, 200);
  out.queuedShot = await shot('03-queued-offline');

  // 3. line back: it must reach Firestore and the strip must clear
  await page.setOfflineMode(false);
  let landed = null;
  for (let i = 0; i < 20; i += 1) {
    await wait(2000);
    const after = uid ? await readDoc(uid) : { status: 0 };
    const lang = after.body?.fields?.lang?.stringValue ?? null;
    if (lang && lang !== out.beforeLang) {
      landed = lang;
      break;
    }
  }
  out.landedLang = landed;
  await wait(3000);
  const afterText = await body();
  out.stripCleared = !/مستني يترفع/.test(afterText);
  out.afterShot = await shot('04-synced');
  console.log(JSON.stringify(out));
} catch (e) {
  out.error = String(e).slice(0, 200);
  console.log(JSON.stringify(out));
} finally {
  await browser.close();
}
