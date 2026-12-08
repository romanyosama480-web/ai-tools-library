// The same query must return the same tools whichever language is on screen.
//   node tests/search-parity.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

const lang = () => p.evaluate(() => document.querySelector('.pf-wrap').getAttribute('data-lang'));
const ensureLang = async (want) => {
  if ((await lang()) === want) return;
  await p.evaluate(() => document.querySelector('[data-testid="lang-switch"]').click());
  await wait(800);
};
const collect = async () => {
  for (let i = 0; i < 40; i++) {
    const more = await p.$('.cat-more');
    if (!more) break;
    await more.click();
    await wait(120);
  }
  return p.evaluate(() => ({
    count: (document.querySelector('[data-testid=cat-count]') || {}).textContent || '',
    ids: [...document.querySelectorAll('.tcard')].map((c) => c.getAttribute('data-tool-id') || (c.querySelector('.tcard-name') || {}).textContent || '').sort(),
  }));
};

await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard', { timeout: 60000 });
await wait(400);

for (const q of ['ai', 'photo', 'كتابة', 'video', 'مونتاج']) {
  await ensureLang('ar');
  await p.evaluate(() => { const i = document.querySelector('.cat-toolbar input[type=search]'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await wait(250);
  await p.click('.cat-toolbar input[type=search]');
  await p.type('.cat-toolbar input[type=search]', q);
  await wait(450);
  const ar = await collect();
  await ensureLang('en');
  await wait(400);
  const en = await collect();
  const num = (x) => Number((x.match(/\d+/) || [0])[0]);
  const same = num(ar.count) === num(en.count) && JSON.stringify(ar.ids) === JSON.stringify(en.ids);
  console.log(`"${q}": ar ${ar.count} (${ar.ids.length} cards), en ${en.count} (${en.ids.length} cards) -> ${same ? 'same set' : 'DIFFERENT'}`);
  if (!same) {
    const onlyAr = ar.ids.filter((x) => !en.ids.includes(x)).slice(0, 6);
    const onlyEn = en.ids.filter((x) => !ar.ids.includes(x)).slice(0, 6);
    problems.push(`"${q}" differs: ar ${ar.count} vs en ${en.count}; only in ar ${JSON.stringify(onlyAr)}; only in en ${JSON.stringify(onlyEn)}`);
  }
}

console.log(problems.length ? 'SEARCH-PARITY-FAIL\n' + JSON.stringify(problems, null, 1) : 'SEARCH-PARITY-PASS every query returned the same count and the same tools in both languages');
await b.close();
process.exit(problems.length ? 1 : 0);
