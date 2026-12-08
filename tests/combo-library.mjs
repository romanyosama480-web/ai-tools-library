// Combination check: the four library controls together, then language, then a reload.
//   node tests/combo-library.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

const state = () => p.evaluate(() => ({
  count: (document.querySelector('[data-testid=cat-count]') || {}).textContent || '',
  search: (document.querySelector('.cat-toolbar input[type=search]') || {}).value || '',
  filter: (document.querySelectorAll('.cat-toolbar .pick-value')[0] || {}).textContent || '',
  sort: (document.querySelectorAll('.cat-toolbar .pick-value')[1] || {}).textContent || '',
  grid: (document.querySelector('[data-testid=tool-grid]') || {}).className || '',
  lang: (document.querySelector('.pf-wrap') || {}).getAttribute ? document.querySelector('.pf-wrap').getAttribute('data-lang') : '',
  cards: [...document.querySelectorAll('.tcard')].slice(0, 12).map((c) => ({
    name: (c.querySelector('.tcard-name') || {}).textContent || '',
    price: (c.querySelector('.tcard-price') || {}).textContent || '',
  })),
  total: document.querySelectorAll('.tcard').length,
}));

const openPick = async (i) => {
  for (let k = 0; k < 4; k++) {
    const open = await p.evaluate((n) => { const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[n]; return btn ? btn.getAttribute('aria-expanded') : null; }, i);
    if (open === 'true') return true;
    await p.evaluate((n) => document.querySelectorAll('.cat-toolbar .pick-btn')[n].click(), i);
    await wait(250);
  }
  return false;
};
const choose = async (i, label) => {
  await openPick(i);
  const done = await p.evaluate((n, want) => {
    const wrap = document.querySelectorAll('.cat-toolbar .pick')[n];
    const list = wrap && wrap.querySelector('.pick-list');
    const hit = list && [...list.querySelectorAll('[role=option]')].find((o) => o.textContent.replace('✓','').trim() === want);
    if (hit) { hit.click(); return true; }
    return false;
  }, i, label);
  await wait(400);
  return done;
};

await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard', { timeout: 60000 });
await wait(500);

// all four controls at once
ok(await choose(0, 'مجاني'), 'could not choose the free filter');
await p.click('.cat-toolbar input[type=search]');
await p.type('.cat-toolbar input[type=search]', 'ai');
await wait(500);
ok(await choose(1, 'الترتيب: الاسم'), 'could not choose sort by name');
await p.evaluate(() => { const b = [...document.querySelectorAll('.cat-view button')].find((x) => /قائمة|List/.test(x.textContent)); if (b) b.click(); });
await wait(400);

const s1 = await state();
console.log('combined ar:', JSON.stringify({ count: s1.count, search: s1.search, filter: s1.filter, sort: s1.sort, grid: s1.grid, total: s1.total }));
ok(s1.filter.includes('مدفوع') === false && /مجاني/.test(s1.filter), `the filter button does not name the free filter: ${s1.filter}`);
ok(s1.search === 'ai', `the search field lost its word: "${s1.search}"`);
ok(/is-list/.test(s1.grid), `the list view is off: ${s1.grid}`);
ok(s1.cards.length > 0 && s1.cards.every((c) => c.price.trim() === 'مجاني'), `not every card is free: ${JSON.stringify(s1.cards.slice(0, 4))}`);
const names = s1.cards.map((c) => c.name.trim());
const sorted = [...names].sort((x, y) => x.localeCompare(y, 'ar'));
ok(JSON.stringify(names) === JSON.stringify(sorted), `cards are not in name order: ${JSON.stringify(names.slice(0, 5))} vs ${JSON.stringify(sorted.slice(0, 5))}`);

// language switch keeps all four
await p.evaluate(() => document.querySelector('[data-testid="lang-switch"]').click());
await wait(800);
const s2 = await state();
console.log('after language switch:', JSON.stringify({ count: s2.count, search: s2.search, filter: s2.filter, sort: s2.sort, grid: s2.grid, lang: s2.lang }));
ok(s2.lang === 'en', `the language did not switch: ${s2.lang}`);
ok(s2.search === 'ai' && /is-list/.test(s2.grid) && /Filter/.test(s2.filter) && /Sort/.test(s2.sort), `the four controls did not survive the language switch: ${JSON.stringify({ search: s2.search, filter: s2.filter, sort: s2.sort, grid: s2.grid })}`);

// reload: what survives is what the store keeps
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForSelector('.tcard', { timeout: 60000 });
await wait(500);
const s3 = await state();
console.log('after reload:', JSON.stringify({ count: s3.count, search: s3.search, filter: s3.filter, sort: s3.sort, grid: s3.grid, lang: s3.lang }));

console.log(problems.length ? 'COMBO-LIBRARY-FAIL\n' + JSON.stringify(problems, null, 1) : 'COMBO-LIBRARY-PASS filter + search + sort + list view hold together, across a language switch');
await b.close();
process.exit(problems.length ? 1 : 0);
