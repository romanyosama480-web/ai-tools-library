import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(2500);
const hasAr = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
const toEn = async () => { if (await hasAr()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1100); } };
const toAr = async () => { if (!(await hasAr())) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1100); } };
const go = async (h) => { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await wait(650); };
await toEn();
await go('settings');
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => (y.textContent || '').trim() === 'Dark'); if (x) x.click(); });
await wait(1200);
const out = {};
const probe = () => p.evaluate(() => {
  const g = document.querySelector('.file-ground');
  const name = document.querySelector('.card-name, .lib-name, h2, h3');
  return { theme: document.documentElement.dataset.theme, ground: g ? getComputedStyle(g).backgroundColor : 'none', rail: (() => { const r = document.querySelector('.app-rail'); return r ? getComputedStyle(r).backgroundColor : 'none'; })(), name: name ? getComputedStyle(name).color : 'none' };
});
out.en = {};
for (const r of ['', 'explore', 't/1', 'models', 'companies', 'search']) {
  await go(r); out.en[r || 'home'] = await probe();
  await p.screenshot({ path: `/downloads/dark-en-${(r || 'home').replace(/\//g, '_')}.png` }).catch(() => undefined);
}
await toAr();
out.ar = {};
for (const r of ['', 'explore', 't/1', 'settings']) {
  await go(r); out.ar[r || 'home'] = await probe();
  await p.screenshot({ path: `/downloads/dark-ar-${(r || 'home').replace(/\//g, '_')}.png` }).catch(() => undefined);
}
await go('settings');
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['Follow device', 'حسب الجهاز'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(700);
out.reset = await p.evaluate(() => document.documentElement.dataset.theme);
console.log(JSON.stringify(out, null, 1));
await b.close();
