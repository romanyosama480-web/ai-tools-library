import puppeteer from 'puppeteer-core';
const BASE = 'https://eai-world.pages.dev/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
await wait(2500);
const ar = () => p.evaluate(() => /[\u0600-\u06FF]/.test((document.querySelector('nav') || document.body).textContent || ''));
if (await ar()) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => ['EN', 'Arabic', 'عربي'].includes((y.textContent || '').trim())); if (x) x.click(); }); await wait(1200); }
await p.evaluate(() => { location.hash = '#/settings'; });
await wait(4000);
const info = await p.evaluate(() => [...document.querySelectorAll('.file-group-heading')].slice(0, 4).map((e) => { const cs = getComputedStyle(e); return { t: e.textContent.trim(), color: cs.color, opacity: cs.opacity, anim: cs.animationName, filter: cs.filter }; }));
await p.screenshot({ path: '/downloads/fix-settings-en.png' }).catch(() => undefined);
console.log(JSON.stringify(info, null, 1));
await b.close();
