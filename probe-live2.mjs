import puppeteer from 'puppeteer-core';
const B = 'https://eai-world.pages.dev/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const out = [];
for (const [lang, width] of [['ar', 390], ['en', 390]]) {
  const p = await browser.newPage();
  await p.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch {} }, lang);
  await p.goto(B + '#/signin', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1200));
  const step1 = await p.evaluate(() => ({
    title: document.querySelector('#auth-title')?.textContent,
    sub: document.querySelector('.auth-sub')?.textContent,
    buttons: [...document.querySelectorAll('form.auth-form button, .gate-list button')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 9),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  await p.screenshot({ path: `/tmp/live-${lang}-${width}-1email.png` });
  await p.evaluate((v) => {
    const el = document.querySelector('input[type=email]');
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    el.focus(); s.call(el, 'someone@example.com'); el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await new Promise((r) => setTimeout(r, 900));
  const step2 = await p.evaluate(() => ({
    title: document.querySelector('#auth-title')?.textContent,
    hasPw: !!document.querySelector('input[type=password]'),
    buttons: [...document.querySelectorAll('form.auth-form button')].map((b) => (b.textContent || '').trim()).filter(Boolean),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    pad: document.querySelector('input[type=password]') ? getComputedStyle(document.querySelector('input[type=password]')).paddingInlineEnd : null,
    gap: (() => { const i = document.querySelector('input[type=password]'); const t = document.querySelector('.pw-toggle'); if (!i || !t) return null; const r = i.getBoundingClientRect(); const q = t.getBoundingClientRect(); return Math.round(Math.max(r.left, q.left) - Math.min(r.right, q.right)); })(),
  }));
  await p.screenshot({ path: `/tmp/live-${lang}-${width}-2pw.png` });
  out.push({ lang, width, step1, step2 });
  await p.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
