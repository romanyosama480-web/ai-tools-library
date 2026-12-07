import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 2500));
const out = await p.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  const mark = document.querySelector('svg[aria-label], header svg, .appbar-brand svg');
  const fills = mark ? [...mark.querySelectorAll('rect')].map(r => r.getAttribute('fill') || getComputedStyle(r).fill) : [];
  const icon = document.querySelector('link[rel=icon]');
  return { logo4: cs.getPropertyValue('--t-logo-4').trim(), brand: cs.getPropertyValue('--t-brand').trim(), logo1: cs.getPropertyValue('--t-logo-1').trim(), fills, icon: icon ? icon.href.slice(0, 40) : null, iconSvg: icon && icon.href.startsWith('data:') ? decodeURIComponent(icon.href).slice(0, 600) : null };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
