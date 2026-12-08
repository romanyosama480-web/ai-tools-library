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
await new Promise((r) => setTimeout(r, 500));
await p.evaluate(() => {
  const l = Array.from(document.querySelectorAll('button,a')).find((x) => /طلب رمز/.test(x.textContent || ''));
  if (l) l.click();
});
await new Promise((r) => setTimeout(r, 800));
const stage1 = await p.evaluate(() => ({
  buttons: Array.from(document.querySelectorAll('.gate button')).map((x) => (x.textContent || '').trim()).filter(Boolean),
  inputs: Array.from(document.querySelectorAll('.gate input')).map((i) => `${i.type}|${i.getAttribute('inputmode') || ''}|${i.placeholder || ''}|${i.getAttribute('data-testid') || ''}`),
  text: document.querySelector('.gate')?.innerText.replace(/\s+/g, ' ').slice(0, 300),
}));
await p.click('input[type="email"]', { clickCount: 3 });
await p.type('input[type="email"]', 'eaiworldqa153816@euploading.com');
await p.evaluate(() => {
  const f = document.querySelector('.gate form');
  const s = f && (f.querySelector('button[type="submit"]') || f.querySelector('button'));
  if (s) s.click();
});
await new Promise((r) => setTimeout(r, 6000));
const stage2 = await p.evaluate(() => ({
  buttons: Array.from(document.querySelectorAll('.gate button')).map((x) => (x.textContent || '').trim()).filter(Boolean),
  inputs: Array.from(document.querySelectorAll('.gate input')).map((i) => `${i.type}|${i.getAttribute('inputmode') || ''}|${i.placeholder || ''}`),
  text: document.querySelector('.gate')?.innerText.replace(/\s+/g, ' ').slice(0, 400),
}));
console.log(JSON.stringify({ stage1, stage2 }, null, 1));
await b.close();
