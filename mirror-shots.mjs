import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
const base = 'http://127.0.0.1:8899/';

// 1. the admin route on the mirror-style build
await p.goto(base + '#/admin', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
const admin = await p.evaluate(() => ({
  hash: location.hash,
  notice: (document.body.innerText.match(/الإدارة مش مفعّلة[^\n]*/) || [''])[0].slice(0, 120),
  gate: Boolean(document.querySelector('[data-testid=login-gate]')),
  tabs: Boolean(document.querySelector('[data-testid=admin-tabs]')),
  activeRail: (document.querySelector('a[aria-current="page"]') || {}).textContent || '',
}));
console.log('ADMIN ' + JSON.stringify(admin));
await p.screenshot({ path: '/downloads/mirror-admin-notice.png' });
await p.screenshot({ path: '/downloads/mirror-admin-rail.png', clip: { x: 900, y: 0, width: 540, height: 520 } });

// 2. the library page, desktop
await p.goto(base + '#/explore', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2500));
const lib = await p.evaluate(() => ({ hash: location.hash, rows: document.querySelectorAll('.lib-item').length }));
console.log('LIB ' + JSON.stringify(lib));
await p.screenshot({ path: '/downloads/mirror-library-desktop.png' });

// 3. the library page, phone width
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await new Promise(r => setTimeout(r, 1500));
const phone = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth > window.innerWidth + 1, rows: document.querySelectorAll('.lib-item').length }));
console.log('PHONE ' + JSON.stringify(phone));
await p.screenshot({ path: '/downloads/mirror-library-phone.png' });
await b.close();
