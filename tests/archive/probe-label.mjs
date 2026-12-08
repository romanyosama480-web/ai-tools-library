import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
await p.goto(ORIGIN + '/#/t/1', { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2000));
const out = await p.evaluate(() => {
  const el = document.querySelector('.file-group-label');
  const btn = document.querySelector('.file-button.is-compact');
  const cs = el ? getComputedStyle(el) : null;
  const root = getComputedStyle(document.documentElement);
  return {
    label: el ? { text: el.textContent.trim().slice(0, 20), color: cs.color, bg: getComputedStyle(el.parentElement).backgroundColor, inline: el.getAttribute('style') } : null,
    tokens: {
      tText2: root.getPropertyValue('--t-text2').trim(),
      dsInk2: root.getPropertyValue('--ds-ink-2').trim(),
      tSurface: root.getPropertyValue('--t-surface').trim(),
      dsWhite: root.getPropertyValue('--ds-white').trim(),
      accent: root.getPropertyValue('--t-accent').trim(),
      dsSuccess: root.getPropertyValue('--ds-success').trim(),
    },
    button: btn ? { color: getComputedStyle(btn).color, bg: getComputedStyle(btn).backgroundColor } : null,
  };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
