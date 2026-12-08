// The Microsoft row on the live gate: tapping it shows a reassurance note, in both languages,
// with the "coming soon" badge still beside it. Reads what is actually on screen and captures it.
//   node tests/live-ms-note.mjs
import puppeteer from 'puppeteer-core';

const AR = 'الربط بمايكروسوفت سيتوفر في أقرب وقت ممكن. يرجى التحلي بالصبر، شكراً لتفهمك.';
const EN = 'Microsoft linking will be available as soon as possible. Thank you for your patience.';
const BADGE_AR = 'سيتوفر قريباً';
const BADGE_EN = 'Coming soon';
const BANNED = /Entra|Azure|prepaid|بطاقة|جامعة|شغل|tenant/i;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

await page.goto('https://eai-world.pages.dev/#/signin', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=opt-microsoft-link]', { timeout: 60000 });
await wait(1500);

const read = () => page.evaluate(() => {
  const note = document.querySelector('[data-testid=ms-note-detail]');
  const badge = document.querySelector('[data-testid=ms-link-soon]');
  const row = document.querySelector('[data-testid=opt-microsoft-link]');
  return {
    dir: document.documentElement.dir,
    note: note ? (note.textContent || '').replace(/\s+/g, ' ').trim() : '',
    badge: badge ? (badge.textContent || '').trim() : '',
    expanded: row ? row.getAttribute('aria-expanded') : null,
  };
});

// ---- Arabic, the default ----
await page.evaluate(() => document.querySelector('[data-testid=opt-microsoft-link]').click());
await wait(700);
const ar = await read();
console.log('MS-AR ' + JSON.stringify(ar));
await page.screenshot({ path: '/downloads/ms-note-ar.png' });
ok(ar.note === AR, `Arabic note is not the approved sentence: ${ar.note}`);
ok(ar.badge === BADGE_AR, `Arabic badge is not "سيتوفر قريباً": ${ar.badge}`);
ok(ar.expanded === 'true', 'the row did not report itself open after the tap');
ok(!BANNED.test(ar.note), 'the Arabic note still carries technical wording');

// ---- English ----
const switched = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button,[role=tab],a')].find((b) => /English|EN\b/.test(b.textContent || '') && b.getBoundingClientRect().width > 0);
  if (el) { el.click(); return true; }
  return false;
});
await wait(1200);
const enRow = await page.evaluate(() => !!document.querySelector('[data-testid=opt-microsoft-link]'));
if (!(await page.evaluate(() => !!document.querySelector('[data-testid=ms-note-detail]')))) {
  await page.evaluate(() => { const b = document.querySelector('[data-testid=opt-microsoft-link]'); if (b) b.click(); });
  await wait(700);
}
const en = await read();
console.log('MS-EN ' + JSON.stringify({ switched, rowPresent: enRow, ...en }));
await page.screenshot({ path: '/downloads/ms-note-en.png' });
ok(en.dir === 'ltr', `English did not flip the page to ltr (dir=${en.dir})`);
ok(en.note === EN, `English note is not the approved sentence: ${en.note}`);
ok(en.badge === BADGE_EN, `English badge is not "Coming soon": ${en.badge}`);
ok(!BANNED.test(en.note), 'the English note still carries technical wording');

ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(problems.length ? 'MS-NOTE-FAIL ' + JSON.stringify(problems, null, 1) : 'MS-NOTE-PASS');
await browser.close();
