import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/chrome-qa3', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
await p.goto('https://eai-world.pages.dev/#/explore', { waitUntil: 'networkidle2', timeout: 40000 });
await new Promise((s) => setTimeout(s, 3500));
const probe = () => p.evaluate(() => {
  const t = document.querySelector('[data-testid=filters-toggle]');
  const blk = document.querySelector('[data-testid=filters-block]');
  const shown = (e) => !!e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== 'none';
  const card = document.querySelector('.lib-list > li');
  const nav = [...document.querySelectorAll('.rail-sheet')].filter(shown).length;
  return { gated: /لازم حساب|An account is required/.test(document.body.innerText), cards: document.querySelectorAll('.lib-list > li').length, navs: nav, toggle: t ? t.textContent.trim() : null, expanded: t ? t.getAttribute('aria-expanded') : null, block: shown(blk), firstCardY: card ? Math.round(card.getBoundingClientRect().y) : null };
});
console.log('desk-fresh', JSON.stringify(await probe()));
await p.screenshot({ path: '/downloads/r61-live-member-1440.png' });
await b.close();
