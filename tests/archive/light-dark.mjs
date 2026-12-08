// Light against dark, side by side: the same card and the same button in both modes.
//   node tests/light-dark.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chan = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = (rgb) => { const [r, g, bb] = (rgb.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(bb); };
const ratio = (a, c) => { const la = lum(a), lc = lum(c); const hi = Math.max(la, lc), lo = Math.min(la, lc); return ((hi + 0.05) / (lo + 0.05)).toFixed(2); };

const out = {};
for (const mode of ['light', 'dark']) {
  const p = await b.newPage();
  await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: mode }]);
  await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForSelector('.tcard .tact', { timeout: 60000 });
  await wait(600);
  const read = () => p.evaluate(() => {
    const card = document.querySelector('.tcard');
    const btn = card.querySelector('.tact');
    const cs = getComputedStyle(btn);
    return {
      page: getComputedStyle(document.body).backgroundColor,
      card: getComputedStyle(card).backgroundColor,
      cardText: getComputedStyle(card.querySelector('.tcard-name') || card).color,
      btnBg: cs.backgroundColor, btnFg: cs.color, pressed: btn.getAttribute('aria-pressed'),
    };
  });
  const rest = await read();
  await p.evaluate(() => document.querySelector('.tcard .tact').click());
  await wait(450);
  const pressed = await read();
  await p.evaluate(() => document.querySelector('.tcard .tact').click());
  await wait(350);
  const el = await p.$('.tcard');
  if (el) await el.screenshot({ path: `/downloads/card-${mode}.png` });
  out[mode] = {
    page: rest.page, card: rest.card, cardText: rest.cardText,
    restBtn: rest.btnBg, restLabel: rest.btnFg, restLabelContrast: ratio(rest.btnFg, rest.btnBg), restBtnVsCard: ratio(rest.btnBg, rest.card),
    pressedBtn: pressed.btnBg, pressedLabel: pressed.btnFg, pressedLabelContrast: ratio(pressed.btnFg, pressed.btnBg), pressedBtnVsCard: ratio(pressed.btnBg, pressed.card),
    cardTextContrast: ratio(rest.cardText, rest.card),
  };
  await p.close();
}
console.log(JSON.stringify(out, null, 1));
const L = out.light, D = out.dark;
console.log(`light: card ${L.card}, button ${L.restBtn}, label ${L.restLabel} (${L.restLabelContrast}:1), button vs card ${L.restBtnVsCard}:1, card text ${L.cardTextContrast}:1`);
console.log(`dark : card ${D.card}, button ${D.restBtn}, label ${D.restLabel} (${D.restLabelContrast}:1), button vs card ${D.restBtnVsCard}:1, card text ${D.cardTextContrast}:1`);
await b.close();
