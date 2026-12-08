// The filter picker's label, in both languages, default and with a filter chosen.
//   node tests/pick-label.mjs <origin> <tag>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const TAG = process.argv[3];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

const shot = async (name) => {
  const el = await p.$('.cat-toolbar');
  if (el) await el.screenshot({ path: `/downloads/pick-${TAG}-${name}.png` });
  else await p.screenshot({ path: `/downloads/pick-${TAG}-${name}.png` });
};
const read = () => p.evaluate(() => {
  const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[0];
  const fields = [...document.querySelectorAll('.cat-toolbar .cat-field .cat-sr')];
  return {
    shown: btn ? btn.querySelector('.pick-value').textContent.trim() : null,
    aria: btn ? btn.getAttribute('aria-label') : null,
    fieldLabel: fields.length > 1 ? fields[1].textContent.trim() : null,
  };
});
const expanded = () => p.evaluate(() => { const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[0]; return btn ? btn.getAttribute('aria-expanded') : null; });
const openList = async () => {
  for (let i = 0; i < 4; i++) {
    if ((await expanded()) === 'true') return true;
    await p.evaluate(() => { const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[0]; if (btn) btn.click(); });
    await wait(250);
  }
  return (await expanded()) === 'true';
};
const listLabels = () => p.evaluate(() => {
  const list = document.querySelectorAll('.cat-toolbar .pick-list')[0];
  return list ? [...list.querySelectorAll('[role=option]')].map((o) => o.textContent.replace('✓', '').trim()) : [];
});
const listRows = () => p.evaluate(() => {
  const list = document.querySelectorAll('.cat-toolbar .pick-list')[0];
  if (!list) return null;
  return [...list.querySelectorAll('[role=option]')].map((o) => ({
    text: o.textContent.replace('✓', '').trim(),
    active: o.className.includes('is-active'),
    on: o.className.includes('is-on') || o.getAttribute('aria-selected') === 'true',
  }));
});
const choose = (label) => p.evaluate((want) => {
  const list = document.querySelectorAll('.cat-toolbar .pick-list')[0];
  const hit = list && [...list.querySelectorAll('[role=option]')].find((o) => o.textContent.replace('✓', '').trim() === want);
  if (hit) { hit.click(); return true; }
  return false;
}, label);

for (const lang of ['ar', 'en']) {
  await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForSelector('.tcard', { timeout: 60000 });
  await wait(800);
  if (lang === 'en') {
    const isAr = await p.evaluate(() => (document.querySelector('.pf-wrap') || {}).getAttribute ? document.querySelector('.pf-wrap').getAttribute('data-lang') : 'ar');
    if (isAr !== 'en') { await p.evaluate(() => document.querySelector('[data-testid="lang-switch"]').click()); await wait(700); }
  }
  // put the filter back to its first option so "default" really is the default
  await openList();
  await p.evaluate(() => {
    const list = document.querySelectorAll('.cat-toolbar .pick-list')[0];
    const first = list && list.querySelector('[role=option]');
    if (first) first.click();
  });
  await wait(450);
  out[lang + 'Default'] = await read();
  await shot(lang + '-default');
  out[lang + 'Opened'] = await openList();
  out[lang + 'Options'] = await listLabels();
  await shot(lang + '-open');
  const want = lang === 'ar' ? 'مدفوع' : 'Paid';
  out[lang + 'Chosen'] = await choose(want);
  await wait(500);
  out[lang + 'Selected'] = await read();
  await shot(lang + '-selected');
  await openList();
  out[lang + 'Reopened'] = await listRows();
  await shot(lang + '-reopened');
}
console.log(JSON.stringify(out, null, 1));
await b.close();
