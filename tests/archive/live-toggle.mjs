// A real visit to production: the gate's email rows must close on the same tap that opened
// them. No sign-in, no writes; the only thing this touches is the page.
//   node tests/live-toggle.mjs
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error('no control ' + s); el.click(); }, sel);
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const exp = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? String(el.getAttribute('aria-expanded')) : 'missing'; }, sel);

const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };

await page.goto('https://eai-world.pages.dev/#/signin', { waitUntil: 'networkidle2' });
await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await wait(800);
const assets = await page.evaluate(() => [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map((e) => e.src || e.href).join(' '));
console.log('LIVE-ASSETS ' + assets.replace(/https:\/\/eai-world\.pages\.dev\//g, ''));

for (const [name, row, panel] of [
  ['google', '[data-testid=opt-google-email]', '#gate-google-email-panel'],
  ['microsoft', '[data-testid=opt-microsoft-email]', '#gate-microsoft-email-panel'],
]) {
  ok(!(await has(panel)), `${name}: the panel was already open before any tap`);
  await click(row); await wait(700);
  const opened = await has(panel);
  const ariaOpen = await exp(row);
  if (name === 'google') await page.screenshot({ path: '/downloads/live-toggle-open.png' });
  await click(row); await wait(700);
  const closed = await has(panel);
  const ariaClosed = await exp(row);
  if (name === 'google') await page.screenshot({ path: '/downloads/live-toggle-closed.png' });
  console.log(`LIVE-ROW ${name} open=${opened}/${ariaOpen} closed=${!closed}/${ariaClosed}`);
  ok(opened, `${name}: the first tap did not open the panel`);
  ok(!closed, `${name}: the second tap on the same row did not close the panel`);
  ok(ariaOpen === 'true' && ariaClosed === 'false', `${name}: aria-expanded said ${ariaOpen} then ${ariaClosed}`);
}

ok(errors.length === 0, `page errors: ${JSON.stringify(errors.slice(0, 3))}`);
console.log(fail.length ? 'LIVE-TOGGLE-FAIL ' + JSON.stringify(fail) : 'LIVE-TOGGLE-PASS');
await browser.close();
