// One question: with Firebase held, does a password sign-in end in a clear Arabic message?
import puppeteer from 'puppeteer-core';

const BASE = 'https://eai-world.pages.dev/';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--lang=ar'],
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setRequestInterception(true);
page.on('request', (req) => {
  if (/googleapis\.com|firebaseapp\.com|identitytoolkit/.test(req.url())) return; // held, never answers
  req.continue().catch(() => undefined);
});
await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
await wait(1500);
await page.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
await wait(2000);
await page.click('[data-testid="opt-google-email"]').catch(() => undefined);
await wait(500);
await page.click('input[type="email"]', { clickCount: 3 });
await page.type('input[type="email"]', 'qa-blocked@example.com');
await page.click('input[type="password"]', { clickCount: 3 });
await page.type('input[type="password"]', 'Str0ng-Pass-1');
await page.keyboard.press('Enter');

const started = Date.now();
let found = '';
for (let i = 0; i < 30; i += 1) {
  await wait(1000);
  const notice = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('[class*="notice"], [role="alert"], .gate p'));
    return els.map((e) => (e.textContent || '').trim()).filter(Boolean).join(' | ');
  });
  if (/ماردّش|ما وصلش|مشكلة في الاتصال|مفيش اتصال|جرّب تاني/.test(notice)) {
    found = notice;
    break;
  }
}
await page.screenshot({ path: '/downloads/prod-fault-07-firebase-held-signin.png' });
console.log(JSON.stringify({ ok: Boolean(found), seconds: Math.round((Date.now() - started) / 1000), notice: found.slice(0, 200) }));
await browser.close();
