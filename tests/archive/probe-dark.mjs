import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
for (const mode of ['light','dark']) {
  const p = await b.newPage();
  await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: mode }]);
  await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForSelector('.tcard', { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 600));
  const info = await p.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const card = document.querySelector('.tcard');
    return {
      htmlTheme: document.documentElement.getAttribute('data-theme'),
      wrapTheme: (document.querySelector('.pf-wrap') || {}).getAttribute ? document.querySelector('.pf-wrap').getAttribute('data-theme') : null,
      tSurface: cs.getPropertyValue('--t-surface').trim(),
      tText: cs.getPropertyValue('--t-text').trim(),
      tBrand: cs.getPropertyValue('--t-brand').trim(),
      pfInk: cs.getPropertyValue('--pf-ink').trim(),
      cardBg: getComputedStyle(card).backgroundColor,
      cardClass: card.className,
      cardInline: card.getAttribute('style'),
      parentClass: card.parentElement ? card.parentElement.className : '',
      cardSurface: getComputedStyle(card).getPropertyValue('--t-surface').trim(),
      wrapSurface: (() => { const w = document.querySelector('.pf-wrap'); return w ? getComputedStyle(w).getPropertyValue('--t-surface').trim() : null; })(),
      libItemBg: (() => { const e = document.querySelector('.lib-item'); return e ? getComputedStyle(e).backgroundColor : null; })(),
      cardName: getComputedStyle(card.querySelector('.tcard-name')).color,
    };
  });
  console.log(mode, JSON.stringify(info));
  await p.close();
}
await b.close();
