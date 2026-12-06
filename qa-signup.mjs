import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
import crypto from 'node:crypto';

const APP_PW = 'Qa' + crypto.randomBytes(9).toString('hex') + '9x';
const log = (...a) => console.log(...a);

// The provider account was created first; its credentials live in /tmp only.
const address = 'eaiqa1234@euploading.com';
const MAIL_PW = 'Abcdefgh12345';
const tok = await (await fetch('https://api.mail.tm/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, password: MAIL_PW }) })).json();
if (!tok.token) { log('TOKEN-FAIL', JSON.stringify(tok).slice(0, 160)); process.exit(1); }
writeFileSync('/tmp/qa-mailbox.json', JSON.stringify({ address, MAIL_PW, token: tok.token }, null, 2));
log('MAILBOX', address);

// 2. sign up through the app's own form
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa2', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 160)); });
p.on('response', async (r) => {
  const u = r.url();
  if (/identitytoolkit|accounts:signUp|accounts:signIn/i.test(u)) {
    let body = ''; try { body = (await r.text()).slice(0, 220); } catch { /* body gone */ }
    console.log('NET', r.status(), u.split('/').slice(-1)[0].slice(0, 40), body);
  }
});
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 2000));
const clickText = async (re) => p.evaluate((src) => { const r = new RegExp(src); const el = [...document.querySelectorAll('button,a')].find((e) => r.test((e.textContent || '').trim())); if (el) { el.click(); return true; } return false; }, re.source);
log('tab', await clickText(/^(Create account|حساب جديد)$/));
await new Promise((s) => setTimeout(s, 1200));
const opt = await p.$('[data-testid=opt-google-email]'); if (opt) await opt.click();
await new Promise((s) => setTimeout(s, 1200));
const pickVisible = async (sel) => {
  const handles = await p.$$(sel);
  for (const h of handles) { const box = await h.boundingBox(); if (box && box.width > 0 && box.height > 0) return h; }
  return null;
};
const em = await pickVisible('input[type="email"]'); const pw = await pickVisible('input[type="password"]');
log('fields', !!em, !!pw);
if (em) { await em.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await em.type(address, { delay: 8 }); }
if (pw) { await pw.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await pw.type(APP_PW, { delay: 8 }); }
log('typed', await p.evaluate(() => [...document.querySelectorAll('input')].filter((i) => i.offsetParent).map((i) => i.type + '=' + i.value.length).join(',')));
const btns = await p.evaluate(() => [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim()).filter(Boolean).slice(0, 20));
log('buttons', JSON.stringify(btns));
const submitted = await p.evaluate(() => {
  // The tab and the submit button can share wording; take the one inside the form.
  const re = /^(Create account|إنشاء حساب|اعمل حساب)$/;
  const cands = [...document.querySelectorAll('button')].filter((e) => re.test((e.textContent || '').trim()) && e.getAttribute('role') !== 'tab');
  const el = cands[cands.length - 1];
  if (el) { el.click(); return true; }
  return false;
});
if (!submitted) { const pw2 = await p.$('input[type="password"]'); if (pw2) await pw2.press('Enter'); }
await new Promise((s) => setTimeout(s, 9000));
log('after-signup', (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 620));

// 3. the verification mail, read through the provider's own API
let link = '';
for (let i = 0; i < 10 && !link; i++) {
  await new Promise((s) => setTimeout(s, 3000));
  const list = await (await fetch('https://api.mail.tm/messages', { headers: { authorization: 'Bearer ' + tok.token } })).json();
  for (const m of list['hydra:member'] || []) {
    const full = await (await fetch('https://api.mail.tm/messages/' + m.id, { headers: { authorization: 'Bearer ' + tok.token } })).json();
    const body = (full.text || '') + ' ' + (full.html || []).join(' ');
    const m1 = body.match(/https?:\/\/[^\s"'<>)]+/g) || [];
    const hit = m1.find((u) => /firebaseapp|eai-world|verify|confirm/i.test(u));
    if (hit) { link = hit.replace(/&amp;/g, '&'); break; }
  }
}
log('mail-link', link ? 'found' : 'missing');
if (!link) { writeFileSync('/tmp/qa-app-pass.txt', APP_PW); await b.close(); process.exit(2); }

// 4. follow the link, then refresh the app's own state
const v = await b.newPage();
await v.goto(link, { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 3000));
log('verify-page', (await v.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 160));
await p.goto('https://eai-world.pages.dev/#/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((s) => setTimeout(s, 2500));
await clickText(/أكدت البريد|verified it, refresh|refresh status/i);
await new Promise((s) => setTimeout(s, 6000));
const signedIn = await p.evaluate(() => !/An account is required|لازم حساب/.test(document.body.innerText));
log('SIGNED-IN', signedIn);
writeFileSync('/tmp/qa-app-pass.txt', APP_PW);
writeFileSync('/tmp/qa-mailbox.json', JSON.stringify({ address, MAIL_PW, token: tok.token, appPassFile: '/tmp/qa-app-pass.txt' }, null, 2));
await b.close();
