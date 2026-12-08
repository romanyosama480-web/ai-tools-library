// A visitor's first load of the live site: any page error, any failed request, and does the gate
// render and answer its own controls. Cheap regression net after a run of deploys.
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2] || 'https://eai-world.pages.dev';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const errs = []; const bad = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(0, 90)); });
await p.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForSelector('[data-testid=login-gate]', { timeout: 45000 });
await new Promise((r) => setTimeout(r, 1200));
const state = await p.evaluate(() => ({
  gate: !!document.querySelector('[data-testid=login-gate]'),
  lang: document.querySelector('[data-testid=lang-switch]') ? document.querySelector('[data-testid=lang-switch]').textContent.trim() : null,
  rows: document.querySelectorAll('.gate-list .oauth-btn').length,
  tabs: document.querySelectorAll('.auth-tabs button').length,
}));
console.log(JSON.stringify({ state, errs, bad }, null, 1));
const ok = state.gate && state.rows >= 6 && state.tabs === 2 && errs.length === 0 && bad.length === 0;
console.log(ok ? 'LIVE-SMOKE-PASS' : 'LIVE-SMOKE-FAIL');
await b.close();
process.exit(ok ? 0 : 1);
