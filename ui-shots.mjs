import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:8899/#/explore', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
const closed = await p.evaluate(() => ({
  toggle: Boolean(document.querySelector('[data-testid=filters-toggle]')),
  toggleText: (document.querySelector('[data-testid=filters-toggle]') || {}).innerText || '',
  blockVisible: (() => { const e = document.querySelector('[data-testid=filters-block]'); return e ? getComputedStyle(e).display !== 'none' : null; })(),
  firstRowY: (document.querySelector('.lib-item') || {getBoundingClientRect:()=>({top:0})}).getBoundingClientRect().top,
  placeholder: (document.querySelector('.file-field') || {}).placeholder || '',
}));
console.log('PHONE-CLOSED ' + JSON.stringify(closed));
await p.screenshot({ path: '/downloads/explore-phone-filters-closed.png' });
await p.click('[data-testid=filters-toggle]');
await new Promise(r => setTimeout(r, 700));
const open = await p.evaluate(() => ({
  blockVisible: (() => { const e = document.querySelector('[data-testid=filters-block]'); return e ? getComputedStyle(e).display !== 'none' : null; })(),
  expanded: document.querySelector('[data-testid=filters-toggle]').getAttribute('aria-expanded'),
}));
console.log('PHONE-OPEN ' + JSON.stringify(open));
await p.screenshot({ path: '/downloads/explore-phone-filters-open.png' });
await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await new Promise(r => setTimeout(r, 900));
const desk = await p.evaluate(() => ({
  toggle: getComputedStyle(document.querySelector('[data-testid=filters-toggle]')).display,
  block: getComputedStyle(document.querySelector('[data-testid=filters-block]')).display,
  placeholder: (document.querySelector('.file-field') || {}).placeholder || '',
}));
console.log('DESKTOP ' + JSON.stringify(desk));
await p.screenshot({ path: '/downloads/explore-desktop-hint.png' });
await b.close();
