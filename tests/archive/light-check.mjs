import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
await p.evaluate(async () => { try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {} try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {} }).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(2500);
const hasAr = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (await hasAr()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1100); }
const st = await p.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  ground: getComputedStyle(document.querySelector('.file-ground')).backgroundColor,
  chip: (() => { const e = document.querySelector('.tcard-tag.is-ar'); return e ? getComputedStyle(e).color : 'none'; })(),
  name: (() => { const e = document.querySelector('.card-name, .lib-name, .tcard-name'); return e ? getComputedStyle(e).color : 'none'; })(),
  logo: (() => { const e = document.querySelector('.appbar-brand b'); return e ? getComputedStyle(e).color : 'none'; })(),
}));
await p.screenshot({ path: '/downloads/light-home-after.png' }).catch(() => undefined);
console.log(JSON.stringify(st));
await b.close();
