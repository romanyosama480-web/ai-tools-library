import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2000);
await p.evaluate(async () => {
  try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((r) => r.unregister())); } catch (e) {}
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {}
}).catch(() => undefined);
await p.reload({ waitUntil: 'networkidle2' }).catch(() => undefined);
await wait(3000);
const signed = !(await p.$('[data-testid=login-gate]'));
const ar = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (await ar()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); }
const count = (needle) => p.evaluate((n) => { const t = document.body.innerText; return t.split(n).length - 1; }, needle);
const out = { signed, english: !(await ar()) };
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(2000);
out.enSettings = { yourSettings: await count('YOUR SETTINGS'), arabicChars: await p.evaluate(() => (document.body.innerText.match(/[\u0600-\u06FF]/g) || []).length) };
out.enHeadings = await p.evaluate(() => [...document.querySelectorAll('.file-group-label, .file-group-heading')].map((e) => e.textContent.trim()).slice(0, 14));
await p.screenshot({ path: '/downloads/fix-settings-en.png' }).catch(() => undefined);
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(1500);
out.arSettings = { idaatak: await count('إعداداتك') };
out.arHeadings = await p.evaluate(() => [...document.querySelectorAll('.file-group-label, .file-group-heading')].map((e) => e.textContent.trim()).slice(0, 14));
await p.screenshot({ path: '/downloads/fix-settings-ar.png' }).catch(() => undefined);
await p.evaluate(() => { location.hash = '#/personalize'; });
await wait(1800);
out.arPersonalize = { idaatak: await count('إعداداتك'), arabicChars: await p.evaluate(() => (document.body.innerText.match(/[\u0600-\u06FF]/g) || []).length) };
await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); });
await wait(1500);
out.enPersonalize = { yourSettings: await count('YOUR SETTINGS'), arabicChars: await p.evaluate(() => (document.body.innerText.match(/[\u0600-\u06FF]/g) || []).length) };
await p.screenshot({ path: '/downloads/fix-personalize-en.png' }).catch(() => undefined);
console.log(JSON.stringify(out, null, 1));
await b.close();
