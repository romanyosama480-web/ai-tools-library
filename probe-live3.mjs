import puppeteer from 'puppeteer-core';
const B = 'https://eai-world.pages.dev/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const out = [];
for (const [lang, width] of [['ar', 390], ['en', 390], ['ar', 320], ['en', 320]]) {
  const p = await browser.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', lang, width, String(e).slice(0, 160)));
  await p.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch {} }, lang);
  await p.goto(B + '#/signin', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await p.waitForSelector('input[type=email]', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 2500));
  if (!(await p.$('input[type=email]'))) { await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('input[type=email]', { timeout: 25000 }); await new Promise((r) => setTimeout(r, 1500)); }
  const step1 = await p.evaluate(() => ({
    title: document.querySelector('#auth-title')?.textContent,
    sub: document.querySelector('.auth-sub')?.textContent,
    hint: document.querySelector('form.auth-form small')?.textContent,
    buttons: [...document.querySelectorAll('form.auth-form button, .gate-list button, .gate-section')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 9),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  await p.screenshot({ path: `/downloads/gate-new-${lang}-${width}-1-email.png` });
  await p.evaluate((v) => {
    const el = document.querySelector('input[type=email]');
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    el.focus(); s.call(el, 'someone@example.com'); el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await p.evaluate(() => document.querySelector('form.auth-form button[type=submit]').click());
  await new Promise((r) => setTimeout(r, 1000));
  const step2 = await p.evaluate(() => ({
    title: document.querySelector('#auth-title')?.textContent,
    hasPw: !!document.querySelector('input[type=password]'),
    buttons: [...document.querySelectorAll('form.auth-form button')].map((b) => (b.textContent || '').trim()).filter(Boolean),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    gap: (() => { const i = document.querySelector('input[type=password]'); const t = document.querySelector('.pw-toggle'); if (!i || !t) return null; const r = i.getBoundingClientRect(); const q = t.getBoundingClientRect(); return Math.round(Math.max(r.left, q.left) - Math.min(r.right, q.right)); })(),
    tap: (() => { const b = document.querySelector('form.auth-form button[type=submit]'); return b ? Math.round(b.getBoundingClientRect().height) : null; })(),
  }));
  await p.screenshot({ path: `/downloads/gate-new-${lang}-${width}-2-password.png` });
  if (!step2.hasPw) console.log('BODY', lang, width, JSON.stringify(await p.evaluate(() => ({ url: location.hash, text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 160), forms: document.querySelectorAll('form.auth-form').length }))));
  out.push({ lang, width, step1, step2 });
  await p.close();
}
for (const r of out) console.log(r.lang, r.width, JSON.stringify(r.step1), '||', JSON.stringify(r.step2));
await browser.close();
