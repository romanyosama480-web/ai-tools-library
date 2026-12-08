import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 900 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
await p.waitForSelector('.appbar', { timeout: 25000 }).catch(() => {});
await p.evaluate(() => localStorage.removeItem('eai.signin.draft.v1'));
await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
await p.waitForSelector('.appbar', { timeout: 25000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 2000));
await p.click('[data-testid="opt-google-email"]').catch(() => {});
await new Promise((r) => setTimeout(r, 600));
await p.evaluate(() => {
  const l = Array.from(document.querySelectorAll('button,a')).find((x) => /طلب رمز/.test(x.textContent || ''));
  if (l) l.click();
});
await new Promise((r) => setTimeout(r, 600));
await p.click('input[type="email"]', { clickCount: 3 });
await p.type('input[type="email"]', 'eaiworldqa153816@euploading.com');
const btns = await p.evaluate(() => Array.from(document.querySelectorAll('.gate button')).map((x) => (x.textContent || '').trim()).filter(Boolean));
await p.evaluate(() => {
  const f = document.querySelector('.gate form');
  if (f) {
    const s = f.querySelector('button[type="submit"]') || f.querySelector('button');
    if (s) s.click();
  }
});
await new Promise((r) => setTimeout(r, 7000));
const txt = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
await p.screenshot({ path: '/downloads/replay-00-send.png' }).catch(() => {});
console.log(JSON.stringify({ btns: btns.slice(0, 8), text: txt.slice(0, 600) }));
await b.close();
