import puppeteer from 'puppeteer-core';
const B = 'http://localhost:8899/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0,160)));
await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await p.goto(B, { waitUntil: 'networkidle2' });
await p.evaluate(() => {
  const uid = 'eg7k54RxP1OUL3br0OqDwDriNGx1';
  const s = { uid, email: 'eaiworldqa153816@euploading.com', name: 'QA', emailVerified: true, provider: 'password', photo: null };
  localStorage.setItem('eai.session.v1', JSON.stringify({ value: s, ts: Date.now(), uid }));
  localStorage.setItem('eai.role.v1', JSON.stringify({ value: 'full_owner', ts: Date.now(), uid }));
});
await p.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2500));
// the saved-copy path is a real app feature: use it instead of faking a session
const btn = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')];
  const i = btns.findIndex((x) => /saved copy|النسخة المحفوظة/.test(x.textContent || ''));
  return i;
});
console.log('savedCopyButton', btn);
if (btn >= 0) { await p.evaluate((i) => [...document.querySelectorAll('button')][i].click(), btn); await new Promise(r => setTimeout(r, 2500)); }
await p.goto(B + '#/admin', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2500));
const hasEditor = await p.evaluate(() => Boolean(document.querySelector('[data-testid="theme-editor"]')));
console.log('editor', hasEditor, 'url', p.url());
if (hasEditor) {
  const el = await p.$('[data-testid="theme-editor"]');
  await el.screenshot({ path: '/downloads/v-editor-ar.png' });
  await p.evaluate(() => document.querySelector('[data-testid="token-logo4"]').click());
  await new Promise(r => setTimeout(r, 300));
  await p.evaluate(() => document.querySelector('[data-testid="sw-red-600"]').click());
  await new Promise(r => setTimeout(r, 400));
  const fills = await p.evaluate(() => [...document.querySelectorAll('.logo-tiles rect')].map((r) => getComputedStyle(r).fill));
  console.log('after pick tile4 red600 ->', JSON.stringify(fills));
  await el.screenshot({ path: '/downloads/v-editor-ar-picked.png' });
  // header in the same shot
  await p.screenshot({ path: '/downloads/v-admin-header-after-pick.png', clip: { x: 0, y: 0, width: 1440, height: 90 } });
  // English
  await p.click('.appbar .lang');
  await new Promise(r => setTimeout(r, 900));
  await (await p.$('[data-testid="theme-editor"]')).screenshot({ path: '/downloads/v-editor-en.png' });
}
console.log('ERRORS', JSON.stringify(errs.slice(0,6)));
await b.close();
