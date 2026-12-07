import puppeteer from 'puppeteer-core';
const log = (...a) => console.log(...a);
const address = 'eaiqa1234@euploading.com';
const tok = await (await fetch('https://api.mail.tm/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, password: 'Abcdefgh12345' }) })).json();
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa3', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
// 1. finish the Firebase verification page
let link = '';
const list = await (await fetch('https://api.mail.tm/messages', { headers: { authorization: 'Bearer ' + tok.token } })).json();
for (const m of list['hydra:member'] || []) {
  const full = await (await fetch('https://api.mail.tm/messages/' + m.id, { headers: { authorization: 'Bearer ' + tok.token } })).json();
  const body = (full.text || '') + ' ' + (full.html || []).join(' ');
  const l = (body.match(/https?:\/\/[^\s"'<>)]+/g) || []).find((u) => /firebaseapp|verify|confirm/i.test(u));
  if (l) { link = l.replace(/&amp;/g, '&'); break; }
}
const v = await b.newPage();
await v.goto(link, { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 2500));
const clicked = await v.evaluate(() => { const el = [...document.querySelectorAll('button,a')].find((e) => /COMPLETE VERIFICATION|complete verification/i.test(e.textContent || '')); if (el) { el.click(); return true; } return false; });
await new Promise((s) => setTimeout(s, 4000));
log('complete-clicked', clicked, (await v.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 100));
await v.close();
// 2. the app now
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 3000));
await p.evaluate(() => { const el = [...document.querySelectorAll('button,a')].find((e) => /أكدت البريد|حدّث الحالة|refresh/i.test(e.textContent || '')); if (el) el.click(); });
await new Promise((s) => setTimeout(s, 6000));
const probe = () => p.evaluate(() => {
  const t = document.querySelector('[data-testid=filters-toggle]');
  const blk = document.querySelector('[data-testid=filters-block]');
  const shown = (e) => !!e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== 'none';
  const navs = [...document.querySelectorAll('.rail-sheet')].filter(shown).length;
  const card = document.querySelector('.lib-list > li');
  return { gated: /لازم حساب|An account is required/.test(document.body.innerText), cards: document.querySelectorAll('.lib-list > li').length, navs, toggle: t ? t.textContent.trim() : null, expanded: t ? t.getAttribute('aria-expanded') : null, block: shown(blk), firstCardY: card ? Math.round(card.getBoundingClientRect().y) : null, admin: !!document.querySelector('a[href*="/admin"]') };
});
log('phone-390 ', JSON.stringify(await probe()));
await p.screenshot({ path: '/downloads/r61-live-member-390.png' });
await p.click('[data-testid=filters-toggle]');
await new Promise((s) => setTimeout(s, 400));
log('phone-open', JSON.stringify(await probe()));
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 3000));
log('desk-1440 ', JSON.stringify(await probe()));
await p.screenshot({ path: '/downloads/r61-live-member-1440.png' });
await b.close();
