// Does a blocked /api/otp/send end in a visible Arabic message, with the address kept?
import puppeteer from 'puppeteer-core';

const BASE = 'https://eai-world.pages.dev/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--lang=ar'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setRequestInterception(true);
page.on('request', (req) => {
  if (/\/api\/otp\//.test(req.url())) req.abort('failed').catch(() => undefined);
  else req.continue().catch(() => undefined);
});
await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
await page.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
await page.waitForSelector('.appbar', { timeout: 25000 }).catch(() => undefined);
await wait(2000);
// sign-up tab
await page.evaluate(() => {
  const b = Array.from(document.querySelectorAll('button')).find((x) => /حساب جديد/.test(x.textContent || ''));
  if (b) b.click();
});
await wait(600);
await page.click('[data-testid="opt-google-email"]').catch(() => undefined);
await wait(600);
await page.click('input[type="email"]', { clickCount: 3 });
await page.type('input[type="email"]', 'qa-blocked@example.com');
await page.click('input[type="password"]', { clickCount: 3 });
await page.type('input[type="password"]', 'Str0ng-Pass-1');
// press the real submit button, not Enter
const clicked = await page.evaluate(() => {
  const b = Array.from(document.querySelectorAll('form button[type="submit"], form button')).find((x) => /إنشاء حساب|سجّل|تسجيل الدخول/.test(x.textContent || ''));
  if (b) {
    b.click();
    return (b.textContent || '').trim();
  }
  return '';
});

let notice = '';
for (let i = 0; i < 25; i += 1) {
  await wait(800);
  notice = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('.notice, [class*="notice"], [role="alert"]'));
    return els.map((e) => (e.textContent || '').trim()).filter(Boolean).join(' | ');
  });
  if (/ما وصلش|ماردّش|مشكلة|مفيش اتصال|جرّب تاني/.test(notice)) break;
}
await page.screenshot({ path: '/downloads/prod-fault-06-otp-blocked.png' });
const kept = await page.evaluate(() => (document.querySelector('input[type="email"]') || {}).value || '');
console.log(JSON.stringify({ clicked, notice: notice.slice(0, 220), kept }));
await browser.close();
