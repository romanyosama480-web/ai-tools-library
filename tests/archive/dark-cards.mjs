// Dark mode: do the card buttons still read, and how do they sit against the card?
//   node tests/dark-cards.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lum = (rgb) => { const [r, g, bb] = (rgb.match(/\d+/g) || [0, 0, 0]).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * bb) / 255; };
const contrast = (a, c) => { const la = lum(a), lc = lum(c); const hi = Math.max(la, lc), lo = Math.min(la, lc); return ((hi + 0.05) / (lo + 0.05)).toFixed(2); };

await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard .tact', { timeout: 60000 });
await wait(600);
const read = () => p.evaluate(() => {
  const card = document.querySelector('.tcard');
  const btn = card.querySelector('.tact');
  const cs = getComputedStyle(btn);
  return {
    theme: (document.querySelector('.pf-wrap') || {}).className || '',
    page: getComputedStyle(document.body).backgroundColor,
    card: getComputedStyle(card).backgroundColor,
    btnBg: cs.backgroundColor, btnFg: cs.color, pressed: btn.getAttribute('aria-pressed'),
    label: (btn.textContent || '').trim().slice(0, 16),
  };
});
const rest = await read();
await p.evaluate(() => document.querySelector('.tcard .tact').click());
await wait(450);
const pressed = await read();
await p.evaluate(() => document.querySelector('.tcard .tact').click());
await wait(350);
const el = await p.$('.tcard');
if (el) await el.screenshot({ path: '/downloads/dark-card.png' });

console.log(JSON.stringify({ rest: { ...rest, pageLum: lum(rest.page).toFixed(2), cardLum: lum(rest.card).toFixed(2) }, pressed }, null, 1));
console.log(`rest: label ${rest.btnFg} on ${rest.btnBg} = ${contrast(rest.btnFg, rest.btnBg)}:1; button vs card = ${contrast(rest.btnBg, rest.card)}:1`);
console.log(`pressed: label ${pressed.btnFg} on ${pressed.btnBg} = ${contrast(pressed.btnFg, pressed.btnBg)}:1; button vs card = ${contrast(pressed.btnBg, pressed.card)}:1`);
await b.close();
