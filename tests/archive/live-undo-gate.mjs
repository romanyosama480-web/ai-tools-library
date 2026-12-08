// The live sign-in gate, signed out: switching the language must not raise the undo toast, and
// coming back must leave the gate exactly as it was. Reads the screen and captures each state.
//   node tests/live-undo-gate.mjs
import puppeteer from 'puppeteer-core';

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
const watchPill = async (ms) => {
  const seen = [];
  for (let t = 0; t < ms; t += 250) {
    const v = await pill();
    if (v) seen.push({ at: t, text: v });
    await wait(250);
  }
  return seen;
};
const langButton = () => page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => ['EN', 'Arabic', 'عربي', 'English'].includes((x.textContent || '').trim()) && x.getBoundingClientRect().width > 0);
  if (!b) return null;
  b.click();
  return (b.textContent || '').trim();
});
// Everything on the gate that should not move: the card, the sign-in rows, the Microsoft row.
const shape = () => page.evaluate(() => {
  const box = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  };
  const gate = document.querySelector('[data-testid=login-gate]');
  return {
    dir: document.documentElement.dir,
    gate: box('[data-testid=login-gate]'),
    card: box('.file-card, .pf-card'),
    google: box('[data-testid=opt-google-link]'),
    ms: box('[data-testid=opt-microsoft-link]'),
    rows: gate ? gate.querySelectorAll('[data-testid^=opt-]').length : 0,
    heading: (gate ? (gate.querySelector('h1,h2') || {}).textContent || '' : '').trim().slice(0, 40),
  };
});

await page.goto('https://eai-world.pages.dev/', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
// A fresh worker, so what is measured is the bundle the deploy just published.
await page.evaluate(async () => {
  try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch { /* none */ }
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch { /* none */ }
}).catch(() => undefined);
await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await wait(1500);

const js = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/assets\/.*\.js$/.test(n)));
console.log('BUNDLE ' + JSON.stringify(js));
ok((await pill()) === null, 'the undo toast was already up on a fresh signed-out load');

// ---- Arabic, the default ----
const ar0 = await shape();
console.log('GATE-AR ' + JSON.stringify(ar0));
await page.screenshot({ path: '/downloads/undo-gate-ar.png' });
ok(ar0.dir === 'rtl', `the gate did not open right-to-left (dir=${ar0.dir})`);
ok(ar0.rows >= 2, 'the gate shows fewer sign-in rows than expected');

// ---- switch to English, watch the whole six-second toast window ----
ok((await langButton()) !== null, 'no language button on the gate');
const enSeen = await watchPill(6800);
const en = await shape();
console.log('GATE-EN ' + JSON.stringify(en));
await page.screenshot({ path: '/downloads/undo-gate-en.png' });
ok(en.dir === 'ltr', `English did not flip the page (dir=${en.dir})`);
ok(enSeen.length === 0, `switching to English raised the undo toast: ${JSON.stringify(enSeen.slice(0, 3))}`);

// ---- back to Arabic: nothing else moved ----
ok((await langButton()) !== null, 'no language button to switch back');
const backSeen = await watchPill(6800);
const ar1 = await shape();
console.log('GATE-AR-BACK ' + JSON.stringify(ar1));
await page.screenshot({ path: '/downloads/undo-gate-ar-back.png' });
ok(backSeen.length === 0, `switching back raised the undo toast: ${JSON.stringify(backSeen.slice(0, 3))}`);
ok(ar1.dir === 'rtl', `the gate did not come back right-to-left (dir=${ar1.dir})`);
ok(JSON.stringify(ar1.gate) === JSON.stringify(ar0.gate), `the gate moved: ${JSON.stringify(ar0.gate)} then ${JSON.stringify(ar1.gate)}`);
ok(JSON.stringify(ar1.ms) === JSON.stringify(ar0.ms), `the Microsoft row moved: ${JSON.stringify(ar0.ms)} then ${JSON.stringify(ar1.ms)}`);
ok(JSON.stringify(ar1.google) === JSON.stringify(ar0.google), `the Google row moved: ${JSON.stringify(ar0.google)} then ${JSON.stringify(ar1.google)}`);
ok(ar1.heading === ar0.heading, `the gate heading changed: "${ar0.heading}" then "${ar1.heading}"`);
ok(ar1.rows === ar0.rows, `the gate lost or gained a sign-in row: ${ar0.rows} then ${ar1.rows}`);
// the page must not be padded for a toast that is not there
const reserved = await page.evaluate(() => {
  const w = document.querySelector('.pf-wrap');
  return w ? w.classList.contains('has-undo') : null;
});
console.log('WRAP has-undo ' + reserved);
ok(reserved === false, 'the page still reserves room for the toast');

ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(problems.length ? 'UNDO-GATE-FAIL ' + JSON.stringify(problems, null, 1) : 'UNDO-GATE-PASS');
await browser.close();
