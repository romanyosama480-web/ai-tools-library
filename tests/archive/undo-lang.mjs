// A language switch is not an edit to the visitor's copy, so it must never raise the undo toast.
// Runs against a static-profile build with the gate open, where a real change still must.
//   node tests/undo-lang.mjs [origin]
import puppeteer from 'puppeteer-core';

const ORIGIN = process.argv[2] || 'http://localhost:4410';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

const pill = () => page.evaluate(() => {
  const e = document.querySelector('[data-testid=undo-pill], .pf-undo');
  return e ? (e.textContent || '').trim() : null;
});
const langButton = () => page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => ['EN', 'Arabic', 'عربي'].includes((x.textContent || '').trim()) && x.getBoundingClientRect().width > 0);
  if (!b) return null;
  b.click();
  return (b.textContent || '').trim();
});
const dir = () => page.evaluate(() => document.documentElement.dir);
// The toast lives for six seconds; watch the whole window rather than one instant.
const watchPill = async (ms) => {
  const seen = [];
  for (let t = 0; t < ms; t += 250) {
    const v = await pill();
    if (v) seen.push({ at: t, text: v });
    await wait(250);
  }
  return seen;
};

await page.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await wait(1200);
const start = await dir();
ok((await pill()) === null, 'the undo toast was already up on a fresh load');

// ---- language out and back: never a change ----
const seen1 = [];
for (const step of ['out', 'back', 'out', 'back']) {
  const label = await langButton();
  ok(label !== null, `no language button found on the ${step} step`);
  seen1.push(...(await watchPill(1600)));
  const d = await dir();
  ok(d === (start === 'rtl' ? (step === 'out' ? 'ltr' : 'rtl') : (step === 'out' ? 'rtl' : 'ltr')), `direction did not follow the language on the ${step} step (dir=${d})`);
}
const langPill = await watchPill(5000);
const anyLangPill = [...seen1, ...langPill];
console.log('LANG-SWITCH pill sightings: ' + JSON.stringify(anyLangPill));
ok(anyLangPill.length === 0, `a language switch raised the undo toast: ${JSON.stringify(anyLangPill.slice(0, 3))}`);

// ---- a real change still raises it, and undo still works ----
await page.evaluate(() => { location.hash = '#/explore'; });
await wait(1400);
const changed = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Compact view|عرض مضغوط|Detailed view|عرض مفصل/.test(x.textContent || ''));
  if (!b) return false;
  b.click();
  return true;
});
ok(changed, 'the compact-view control was not found on the explore page');
await wait(900);
const realPill = await pill();
console.log('REAL-CHANGE pill: ' + JSON.stringify(realPill));
ok(realPill !== null, 'a real change did not raise the undo toast');
ok(realPill !== null && /^Undo last change \(1\)$|^تراجع عن آخر تغيير \(1\)$/.test(realPill), `the undo toast does not say what it is: ${realPill}`);
await page.screenshot({ path: '/downloads/undo-real-change.png' });

// undo puts the view back and the toast goes away
const before = await page.evaluate(() => document.querySelectorAll('[data-testid=explore-row], .explore-row, li').length);
await page.evaluate(() => { const b = document.querySelector('[data-testid=undo-pill] button, .pf-undo button'); if (b) b.click(); });
await wait(900);
const afterUndo = await pill();
console.log('AFTER-UNDO pill: ' + JSON.stringify(afterUndo) + ' rows ' + before);
ok(afterUndo === null, 'the undo toast stayed up after undo');
const viewBack = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Compact view|عرض مضغوط/.test(x.textContent || ''));
  return Boolean(b);
});
ok(viewBack, 'undo did not put the detailed view back');

ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(problems.length ? 'UNDO-LANG-FAIL ' + JSON.stringify(problems, null, 1) : 'UNDO-LANG-PASS');
await browser.close();
