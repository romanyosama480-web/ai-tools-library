// The same faults, in English: every resilience surface must read properly and never fall back
// to Arabic. Real Chrome, live site.
import puppeteer from 'puppeteer-core';

const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
const log = (n, ok, d) => {
  out.push({ n, ok, d });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n}: ${d}`);
};

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });

const newPage = async (ctx) => {
  const p = await (ctx || browser).newPage();
  await p.setViewport({ width: 1280, height: 900 });
  await p.evaluateOnNewDocument(() => {
    try {
      localStorage.setItem('eai.lang', 'en');
    } catch (e) {
      /* ignore */
    }
  });
  return p;
};
const shot = async (p, n) => {
  try {
    await p.screenshot({ path: `/downloads/en-fault-${n}.png` });
    return true;
  } catch {
    return false;
  }
};
const text = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700));
const hasArabic = (s) => /[\u0600-\u06FF]/.test(s);

try {
  const page = await newPage();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
  await wait(2500);
  await shot(page, '01-english-gate');
  const gate = await text(page);
  log('english-gate', /Sign in|Create account|An account is required/i.test(gate), gate.slice(0, 140));

  // the toggle both ways, and the choice survives a reload
  await page.click('.appbar-actions .lang').catch(() => undefined);
  await wait(1200);
  const toAr = await text(page);
  log('toggle-to-arabic', /تسجيل الدخول|الرئيسية|أهلاً/.test(toAr), toAr.slice(0, 90));
  await page.click('.appbar-actions .lang').catch(() => undefined);
  await wait(1200);
  const toEn = await text(page);
  log('toggle-to-english', /Sign in|Home|Welcome/.test(toEn), toEn.slice(0, 90));
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await wait(3000);
  const afterReload = await text(page);
  log('toggle-survives-reload', /Sign in|Home|Welcome/.test(afterReload) && !hasArabic(afterReload.replace(/عربي/g, '').slice(0, 120)), afterReload.slice(0, 90));

  await page.evaluate(() => {
    localStorage.setItem(
      'eai.session.v1',
      JSON.stringify({ value: { uid: 'qa-en', email: 'qa@example.com', name: 'QA', emailVerified: true, provider: 'password', photo: null }, ts: Date.now(), uid: 'qa-en' }),
    );
  });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await wait(2000);

  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await wait(3000);
  await shot(page, '02-english-offline');
  const off = await text(page);
  log('english-offline-strip', off.includes('You are offline'), off.slice(0, 170));
  const arabicOutsideToggle = off.replace(/عربي/g, '');
  log('english-offline-no-arabic', !hasArabic(arabicOutsideToggle.slice(0, 400)), off.slice(0, 160));

  await page.evaluate(() => {
    window.location.hash = '#/t/1';
  });
  await wait(1800);
  await shot(page, '03-english-offline-article');
  log('english-offline-article', (await text(page)).length > 300, (await text(page)).slice(0, 120));

  await page.setOfflineMode(false);
  await wait(3500);
  await shot(page, '04-english-back-online');
  const back = await text(page);
  log('english-back-online', back.includes('Back online'), back.slice(0, 140));
  await page.close();

  // blocked OTP endpoint, in English
  const p2 = await newPage();
  await p2.setRequestInterception(true);
  p2.on('request', (r) => (/\/api\/otp\//.test(r.url()) ? r.abort('failed') : r.continue()).catch(() => undefined));
  await p2.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await p2.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
  await wait(2000);
  await p2.click('[data-testid="opt-google-email"]').catch(() => undefined);
  await wait(500);
  await p2.click('input[type="email"]', { clickCount: 3 });
  await p2.type('input[type="email"]', 'qa-blocked@example.com');
  await p2.click('input[type="password"]', { clickCount: 3 });
  await p2.type('input[type="password"]', 'Str0ng-Pass-1');
  await p2.keyboard.press('Enter');
  let msg = '';
  for (let i = 0; i < 15; i += 1) {
    await wait(800);
    const notice = await p2.evaluate(() => Array.from(document.querySelectorAll('.notice, [class*="notice"], [role="alert"]')).map((e) => (e.textContent || '').trim()).filter(Boolean).join(' | '));
    if (/did not reach|did not answer|too many|No internet|Network|server has a problem|not valid/i.test(notice)) {
      msg = notice;
      break;
    }
  }
  await shot(p2, '05-english-otp-blocked');
  log('english-otp-blocked', Boolean(msg), (msg || (await text(p2))).slice(0, 170));
  await p2.close();

  // the bundle never arrives, first visit, English
  const ctx = await browser.createBrowserContext();
  const p3 = await newPage(ctx);
  await p3.setRequestInterception(true);
  p3.on('request', (r) => (/\/assets\/.*\.js$/.test(r.url()) ? r.abort('failed') : r.continue()).catch(() => undefined));
  await p3.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await wait(11500);
  await shot(p3, '06-english-bundle-blocked');
  const boot = await text(p3);
  log('english-boot-slow', /taking longer than expected|Opening the site/i.test(boot), boot.slice(0, 170));
  log('english-boot-no-arabic', !hasArabic(boot), boot.slice(0, 120));
  await p3.close();
  await ctx.close();

  // throttled, English
  const p4 = await newPage();
  const cdp = await p4.target().createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (200 * 1024) / 8 });
  await p4.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await wait(5000);
  await shot(p4, '07-english-slow');
  const slow = await text(p4);
  log('english-slow', slow.length > 60, slow.slice(0, 140));
  await p4.close();
} finally {
  await browser.close();
  console.log(JSON.stringify(out));
}
