// The language switch names the language it switches to, in that language, and its accessible
// name is the visible text. Live, signed out, both directions.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r=>r.unregister())); } catch {} try { const ks = await caches.keys(); await Promise.all(ks.map(k=>caches.delete(k))); } catch {} }).catch(()=>undefined);
await p.reload({ waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await wait(1500);
const read = () => p.evaluate(() => {
  const el = document.querySelector('[data-testid=lang-switch]');
  const js = performance.getEntriesByType('resource').map(e=>e.name).filter(n=>/\/assets\/.*\.js$/.test(n));
  if (!el) return { found: false, js };
  return { found: true, text: (el.textContent||'').trim(), lang: el.getAttribute('lang'), name: (el.getAttribute('aria-label') || el.textContent || '').trim(), dir: document.documentElement.dir, js };
});
const ar = await read();
console.log('GATE-AR ' + JSON.stringify(ar));
ok(ar.text === 'English', `the Arabic page offers "${ar.text}" instead of English`);
ok(ar.lang === 'en', `the switch does not declare the language it offers (lang=${ar.lang})`);
ok(ar.name === ar.text, 'the accessible name is not the visible text');
await p.screenshot({ path: '/downloads/lang-gate-ar.png' });
await p.evaluate(() => document.querySelector('[data-testid=lang-switch]').click());
await wait(1400);
const en = await read();
console.log('GATE-EN ' + JSON.stringify(en));
ok(en.text === 'عربي', `the English page offers "${en.text}" instead of عربي`);
ok(en.lang === 'ar', `the switch does not declare Arabic (lang=${en.lang})`);
ok(en.name === en.text, 'the accessible name is not the visible text in English');
ok(en.dir === 'ltr', 'the page did not switch to English');
await p.screenshot({ path: '/downloads/lang-gate-en.png' });
console.log(problems.length ? 'LANG-SWITCH-FAIL ' + JSON.stringify(problems, null, 1) : 'LANG-SWITCH-PASS');
await b.close();
