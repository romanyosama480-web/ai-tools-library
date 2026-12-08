import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 900 });
await p.evaluateOnNewDocument(() => {
  try {
    localStorage.setItem('eai.lang', 'en');
  } catch (e) {}
});
await p.setRequestInterception(true);
p.on('request', (r) => (/\/api\/otp\//.test(r.url()) ? r.abort('failed') : r.continue()).catch(() => undefined));
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
await p.waitForSelector('.appbar', { timeout: 25000 }).catch(() => {});
await p.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
await p.waitForSelector('.appbar', { timeout: 25000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 2500));
// first: a real verdict from Firebase must keep its own message, not become a generic one
await p.click('[data-testid="opt-google-email"]').catch(() => {});
await new Promise((r) => setTimeout(r, 500));
await p.click('input[type="email"]', { clickCount: 3 });
await p.type('input[type="email"]', 'qa-nobody@example.com');
await p.click('input[type="password"]', { clickCount: 3 });
await p.type('input[type="password"]', 'Str0ng-Pass-1');
await p.keyboard.press('Enter');
let authNotice = '';
for (let i = 0; i < 20; i += 1) {
  await new Promise((r) => setTimeout(r, 700));
  authNotice = await p.evaluate(() => Array.from(document.querySelectorAll('.notice, [class*="notice"], [role="alert"]')).map((e) => (e.textContent || '').trim()).filter(Boolean).join(' | '));
  if (authNotice) break;
}
console.log('AUTH_VERDICT: ' + authNotice);
// then: the code endpoint blocked, in sign-up mode
await p.evaluate(() => {
  const b = Array.from(document.querySelectorAll('button')).find((x) => /Create account|حساب جديد/.test(x.textContent || ''));
  if (b) b.click();
});
await new Promise((r) => setTimeout(r, 700));
await p.click('[data-testid="opt-google-email"]').catch(() => {});
await new Promise((r) => setTimeout(r, 500));
await p.click('input[type="email"]', { clickCount: 3 });
await p.type('input[type="email"]', 'qa-blocked@example.com');
await p.click('input[type="password"]', { clickCount: 3 });
await p.type('input[type="password"]', 'Str0ng-Pass-1');
await p.keyboard.press('Enter');
let notice = '';
for (let i = 0; i < 15; i += 1) {
  await new Promise((r) => setTimeout(r, 800));
  notice = await p.evaluate(() => Array.from(document.querySelectorAll('.notice, [class*="notice"], [role="alert"]')).map((e) => (e.textContent || '').trim()).filter(Boolean).join(' | '));
  if (notice) break;
}
await p.screenshot({ path: '/downloads/en-fault-05-english-otp-blocked.png' }).catch(() => {});
console.log(JSON.stringify({ notice }));
await b.close();
