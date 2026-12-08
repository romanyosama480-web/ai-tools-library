// What is on the gate right now, and what does each Telegram row do?
//   node tests/gate-debug.mjs [origin]
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2] || 'http://localhost:4411';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const logs = [];
p.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 160)));
p.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url().slice(0, 120) + ' ' + ((r.failure() || {}).errorText || '')));
p.on('response', (r) => { if (r.status() >= 400) logs.push('http ' + r.status() + ': ' + r.url().slice(0, 120)); });
p.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
await p.evaluateOnNewDocument(() => {
  try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: 'ar' })); } catch { /* ignore */ }
});
await p.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 1200));
console.log('rows: ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.gate-list .oauth-btn')].map((x) => (x.textContent || '').trim().slice(0, 40)))));
console.log('gate: ' + await p.evaluate(() => !!document.querySelector('[data-testid=login-gate]')));
console.log('body: ' + (await p.evaluate(() => (document.body.innerText || '').slice(0, 200))).replace(/\n/g, ' | '));
const clicked = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('.gate-list .oauth-btn')];
  const t = rows.find((x) => /تيليجرام|Telegram/.test(x.textContent || '') && !/الرقم|number/.test(x.textContent || ''));
  if (!t) return 'no row';
  t.click();
  return (t.textContent || '').trim().slice(0, 40);
});
await new Promise((r) => setTimeout(r, 1500));
console.log('clicked: ' + clicked);
console.log('panel: ' + JSON.stringify(await p.evaluate(() => {
  const el = document.querySelector('.phone-panel');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent || '').slice(0, 80) };
})));
console.log('logs: ' + JSON.stringify(logs.slice(-6)));
await b.close();
