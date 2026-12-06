import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const PW = readFileSync('/tmp/tm_pass.txt', 'utf8').trim();
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 2500));
const gated = await p.evaluate(() => /لازم حساب|سجّل دخولك|An account is required/.test(document.body.innerText));
console.log('gated at start', gated);
if (gated) {
  await p.evaluate(() => { const l = [...document.querySelectorAll('button,a')].find((e) => /تسجيل الدخول|Sign in/.test(e.textContent || '')); if (l) l.click(); });
  await new Promise((s) => setTimeout(s, 1500));
  await p.evaluate(() => { const l = [...document.querySelectorAll('button,a')].find((e) => /البريد الإلكتروني|Email/.test(e.textContent || '')); if (l) l.click(); });
  await new Promise((s) => setTimeout(s, 1200));
  const em = await p.$('input[type="email"]');
  if (em) { await em.click({ clickCount: 3 }); await em.type('eaiworldqa153816@euploading.com'); }
  const pw = await p.$('input[type="password"]');
  if (pw) { await pw.click({ clickCount: 3 }); await pw.type(PW); }
  await p.evaluate(() => { const s = [...document.querySelectorAll('button')].find((e) => /^(دخول|تسجيل الدخول|Sign in|Log in)$/.test((e.textContent || '').trim())); if (s) s.click(); });
  await new Promise((s) => setTimeout(s, 6000));
}
const t = await p.evaluate(() => document.body.innerText.slice(0, 160).replace(/\n+/g, ' | '));
console.log('after', t);
console.log('signed-in', await p.evaluate(() => !/لازم حساب|An account is required|Confirm the address/.test(document.body.innerText)));
await b.close();
