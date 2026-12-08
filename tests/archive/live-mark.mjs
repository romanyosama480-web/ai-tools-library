// The live mark, signed out: the fourth tile must be the site's own brand green, the tab icon
// must carry the same colour, and the served bundle must be the one just built.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 3 });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.evaluate(async () => {
  try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.unregister())); } catch {}
  try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch {}
}).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await wait(2000);
const read = () => p.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  const icon = document.querySelector('link[rel=icon]');
  const svg = icon && icon.href.startsWith('data:') ? decodeURIComponent(icon.href) : '';
  const js = performance.getEntriesByType('resource').map(e => e.name).filter(n => /\/assets\/.*\.js$/.test(n));
  return { logo4: cs.getPropertyValue('--t-logo-4').trim(), brand: cs.getPropertyValue('--t-brand').trim(), iconRed: /#5C1C14/i.test(svg), iconGreen: /#173A28/i.test(svg), js };
});
console.log('AR ' + JSON.stringify(await read()));
const shot = async (n) => { const el = await p.$('[data-testid=appbar] svg'); const bx = await el.boundingBox(); await p.screenshot({ path: `/downloads/live-${n}.png`, clip: { x: bx.x - 6, y: bx.y - 6, width: bx.width + 12, height: bx.height + 12 } }); };
await shot('mark-ar');
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(y => ['EN','Arabic','عربي'].includes((y.textContent||'').trim())); if (x) x.click(); });
await wait(1300);
console.log('EN ' + JSON.stringify(await read()));
await shot('mark-en');
await b.close();
