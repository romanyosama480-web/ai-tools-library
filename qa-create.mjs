import puppeteer from 'puppeteer-core';
import { writeFileSync, existsSync } from 'node:fs';
import crypto from 'node:crypto';
const log = (...a) => console.log(...a);
const address = 'eaiqa1234@euploading.com';
const pwFile = '/tmp/qa-pw.txt';
const APP_PW = existsSync(pwFile) ? null : 'Qa' + crypto.randomBytes(9).toString('hex') + '9x';
const PW = APP_PW || null;
if (PW) writeFileSync(pwFile, PW, { mode: 0o600 });
const tok = await (await fetch('https://api.mail.tm/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, password: 'Abcdefgh12345' }) })).json();
if (!tok.token) { log('TOKEN-FAIL'); process.exit(1); }
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa3', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
const clickText = async (re) => p.evaluate((src) => { const r = new RegExp(src); const el = [...document.querySelectorAll('button,a')].find((e) => r.test((e.textContent || '').trim())); if (el) { el.click(); return true; } return false; }, re.source);
const pickVisible = async (sel) => { for (const h of await p.$$(sel)) { const box = await h.boundingBox(); if (box && box.width > 0 && box.height > 0) return h; } return null; };
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 2000));
log('gate', await p.evaluate(() => /لازم حساب|An account is required/.test(document.body.innerText)));
log('tab', await clickText(/^(Create account|حساب جديد)$/));
await new Promise((s) => setTimeout(s, 1200));
const opt = await p.$('[data-testid=opt-google-email]'); if (opt) await opt.click();
await new Promise((s) => setTimeout(s, 1200));
const em = await pickVisible('input[type="email"]'); const pw = await pickVisible('input[type="password"]');
log('fields', !!em, !!pw);
if (em) { await em.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await em.type(address, { delay: 6 }); }
if (pw) { await pw.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await pw.type(PW, { delay: 6 }); }
const submitted = await p.evaluate(() => { const re = /^(Create account|إنشاء حساب|اعمل حساب)$/; const c = [...document.querySelectorAll('button')].filter((e) => re.test((e.textContent || '').trim()) && e.getAttribute('role') !== 'tab'); const el = c[c.length - 1]; if (el) { el.click(); return true; } return false; });
if (!submitted) { const pw2 = await p.$('input[type="password"]'); if (pw2) await pw2.press('Enter'); }
await new Promise((s) => setTimeout(s, 8000));
log('after-signup', (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 400));
// read the code out of the mailbox
let code = '', link = '';
for (let i = 0; i < 8 && !code && !link; i++) {
  await new Promise((s) => setTimeout(s, 3000));
  const list = await (await fetch('https://api.mail.tm/messages', { headers: { authorization: 'Bearer ' + tok.token } })).json();
  for (const m of list['hydra:member'] || []) {
    const full = await (await fetch('https://api.mail.tm/messages/' + m.id, { headers: { authorization: 'Bearer ' + tok.token } })).json();
    const body = (full.text || '') + ' ' + (full.html || []).join(' ');
    const c = body.match(/(?:^|\D)(\d{6})(?:\D|$)/);
    const l = (body.match(/https?:\/\/[^\s"'<>)]+/g) || []).find((u) => /firebaseapp|eai-world|verify|confirm/i.test(u));
    if (c) { code = c[1]; }
    if (l) { link = l.replace(/&amp;/g, '&'); }
    if (code || link) { log('mail', full.subject || '', 'code=' + (code ? 'yes' : 'no'), 'link=' + (link ? 'yes' : 'no')); break; }
  }
}
if (code) {
  const box = await pickVisible('input[inputmode="numeric"]') || await pickVisible('input[type="text"]') || await pickVisible('input:not([type=email]):not([type=password])');
  if (box) { await box.click({ clickCount: 3 }); await box.type(code, { delay: 20 }); }
  log('code-typed', !!box);
  await new Promise((s) => setTimeout(s, 400));
  await clickText(/^(أكّد الرمز|Confirm code|Verify)$/);
  await new Promise((s) => setTimeout(s, 8000));
  log('after-code', (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 400));
}
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 3000));
log('signed-in', await p.evaluate(() => !/لازم حساب|An account is required/.test(document.body.innerText)));
writeFileSync('/tmp/qa-state.json', JSON.stringify({ address, code: !!code, link: !!link }));
await b.close();
