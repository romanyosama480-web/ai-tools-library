// Fault tests against the live site, in a real Chrome, with the network broken on purpose.
// Usage: node tests/prod-fault.mjs <set>   (set: a | b)
import puppeteer from 'puppeteer-core';

const BASE = 'https://eai-world.pages.dev/';
const OUT = '/downloads';
const set = process.argv[2] || 'a';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--lang=ar'],
});

const results = [];
const log = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700));
const shot = async (page, name) => {
  try {
    await page.screenshot({ path: `${OUT}/prod-fault-${name}.png` });
    return true;
  } catch (e) {
    console.log('shot failed', name, String(e).slice(0, 80));
    return false;
  }
};

const seed = (page) =>
  page.evaluate(() => {
    localStorage.setItem(
      'eai.session.v1',
      JSON.stringify({
        value: { uid: 'qa-offline', email: 'qa@example.com', name: 'QA', emailVerified: true, provider: 'password', photo: null },
        ts: Date.now(),
        uid: 'qa-offline',
      }),
    );
    localStorage.setItem('eai.role.v1', JSON.stringify({ value: 'user', ts: Date.now(), uid: 'qa-offline' }));
  });

try {
  if (set === 'a') {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
    await wait(2000);
    await shot(page, '01-live-normal');
    log('live-load', (await text(page)).length > 80, (await text(page)).slice(0, 120));

    const sw = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      return reg && reg.active ? 'active' : 'none';
    });
    await wait(2000);
    log('live-service-worker', sw === 'active', sw);

    await seed(page);
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await wait(3000);
    await shot(page, '02-live-offline-library');
    const off = await text(page);
    log('live-offline-library', off.includes('مفيش اتصال') && /الرئيسية|استكشاف/.test(off), off.slice(0, 150));

    await page.evaluate(() => {
      window.location.hash = '#/t/1';
    });
    await wait(1800);
    await shot(page, '03-live-offline-article');
    const art = await text(page);
    log('live-offline-article', art.length > 300, art.slice(0, 150));

    await page.evaluate(() => {
      window.location.hash = '#/guide';
    });
    await wait(1500);
    await shot(page, '04-live-offline-guide');
    log('live-offline-guide', (await text(page)).length > 300, (await text(page)).slice(0, 120));

    await page.setOfflineMode(false);
    await wait(4000);
    await shot(page, '05-live-back-online');
    log('live-back-online', (await text(page)).length > 200, (await text(page)).slice(0, 120));
    await page.close();
  }

  if (set === 'b') {
    // --- the code endpoint is unreachable: the sign-up must say so, keep what was typed,
    //     and offer the same button again.
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (/\/api\/otp\//.test(req.url())) req.abort('failed').catch(() => undefined);
      else req.continue().catch(() => undefined);
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
    await wait(1500);
    // start from a blank form, not from the draft the previous test left behind
    await page.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
    await wait(2000);
    // sign-up tab, then the email option
    await page.evaluate(() => {
      const tabs = Array.from(document.querySelectorAll('button'));
      const up = tabs.find((b) => /حساب جديد/.test(b.textContent || ''));
      if (up) up.click();
    });
    await wait(500);
    await page.click('[data-testid="opt-google-email"]').catch(() => undefined);
    await wait(500);
    await page.type('input[type="email"]', 'qa-blocked@example.com').catch(() => undefined);
    await page.type('input[type="password"]', 'Str0ng-Pass-1').catch(() => undefined);
    await page.keyboard.press('Enter');
    let msg = '';
    for (let i = 0; i < 20; i += 1) {
      await wait(800);
      const body = await text(page);
      if (/ما وصلش|ماردّش|بطيئة|مفيش اتصال|مشكلة في الاتصال|جرّب تاني/.test(body)) {
        msg = body;
        break;
      }
    }
    await shot(page, '06-otp-blocked');
    const kept = await page.evaluate(() => (document.querySelector('input[type="email"]') || {}).value || '');
    log('otp-blocked', Boolean(msg), (msg || (await text(page))).slice(0, 180));
    log('otp-keeps-typing', kept === 'qa-blocked@example.com', `email field: ${kept}`);
    await page.close();

    // --- Firebase held: signing in with a password must end in a clear message
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1280, height: 900 });
    await page2.setRequestInterception(true);
    page2.on('request', (req) => {
      if (/googleapis\.com|firebaseapp\.com|identitytoolkit/.test(req.url())) return;
      req.continue().catch(() => undefined);
    });
    await page2.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
    await wait(1500);
    await page2.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
    await page2.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await page2.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
    await wait(2000);
    await page2.click('[data-testid="opt-google-email"]').catch(() => undefined);
    await wait(400);
    await page2.type('input[type="email"]', 'qa-blocked@example.com').catch(() => undefined);
    await page2.type('input[type="password"]', 'Str0ng-Pass-1').catch(() => undefined);
    await page2.keyboard.press('Enter');
    let msg2 = '';
    for (let i = 0; i < 28; i += 1) {
      await wait(1000);
      const body = await text(page2);
      if (/ماردّش|ما وصلش|بطيئة|مشكلة في الاتصال|مفيش اتصال|جرّب تاني/.test(body)) {
        msg2 = body;
        break;
      }
    }
    await shot(page2, '07-firebase-held-signin');
    log('firebase-held-signin', Boolean(msg2), (msg2 || (await text(page2))).slice(0, 180));
    await page2.close();
  }
} finally {
  await browser.close();
  console.log(JSON.stringify(results));
}
