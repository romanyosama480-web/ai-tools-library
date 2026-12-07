import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const out = {};
for (const [name, w, h] of [['desk', 1440, 900], ['phone', 390, 844]]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: name === 'phone' ? 2 : 1 });
  const state = () => p.evaluate(() => {
    const t = document.querySelector('[data-testid=filters-toggle]');
    const blk = document.querySelector('[data-testid=filters-block]');
    const card = document.querySelector('.lib-list > li');
    const r = (e) => (e ? Math.round(e.getBoundingClientRect().y) : null);
    const shown = (e) => { if (!e) return null; const b2 = e.getBoundingClientRect(); return b2.width > 0 && b2.height > 0 && getComputedStyle(e).display !== 'none'; };
    return { toggleText: t ? t.textContent.trim() : null, expanded: t ? t.getAttribute('aria-expanded') : null, blockShown: shown(blk), toggleY: r(t), firstCardY: r(card) };
  });
  await p.goto('http://127.0.0.1:8901/#/explore', { waitUntil: 'networkidle0' });
  await new Promise((x) => setTimeout(x, 350));
  out[name] = { initial: await state() };
  await p.screenshot({ path: `/downloads/r61-${name}-collapsed.png` });
  await p.click('[data-testid=filters-toggle]');
  await new Promise((x) => setTimeout(x, 200));
  out[name].opened = await state();
  await p.evaluate(() => { const row = document.querySelector('[data-testid=filters-block] .file-choice-row'); row.querySelectorAll('button')[1].click(); });
  await new Promise((x) => setTimeout(x, 250));
  out[name].withFilter = await state();
  if (name === 'desk') await p.screenshot({ path: '/downloads/r61-desk-filter-open.png' });
  await p.click('[data-testid=filters-toggle]');
  await new Promise((x) => setTimeout(x, 200));
  out[name].closedByUser = await state();
  if (name === 'desk') await p.screenshot({ path: '/downloads/r61-desk-filter-closed-active.png' });
  await p.close();
}
await b.close();
console.log(JSON.stringify(out, null, 1));
