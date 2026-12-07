import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const vis = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; }).catch(() => null);
const yOf = async (p, sel) => { const e = await p.$(sel); if (!e) return null; const r = await e.boundingBox(); return r ? Math.round(r.y) : null; };
const out = {};
for (const [name, width, height] of [['phone', 390, 844], ['desk', 1440, 900]]) {
  const p = await b.newPage();
  await p.setViewport({ width, height });
  await p.goto('http://127.0.0.1:8901/#/explore', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 400));
  out[name] = {
    titleY: await yOf(p, '.file-group-heading'),
    navY: await yOf(p, '.rail-sheet'),
    navVisible: await vis(p, '.rail-sheet'),
    navInGroup: await p.$$eval('.rail-sheet', (els) => els.length > 0 && !!els[0].closest('.file-group')),
    navCount: await p.$$eval('.rail-sheet', (els) => els.length),
    navShown: await p.$$eval('.rail-sheet', (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }).length),
    filterToggle: await vis(p, '[data-testid=filters-toggle]'),
    selectToggle: await vis(p, '[data-testid=select-toggle]'),
    bulkBar: await vis(p, '.pf-bulk'),
    count: (await p.$eval('.lib-count', (e) => e.textContent.trim()).catch(() => null)),
    note: (await p.$eval('.pf-note', (e) => e.textContent.trim()).catch(() => null)),
    firstCardY: await yOf(p, '.lib-list > li'),
  };
  await p.screenshot({ path: `/downloads/r60-${name}-explore.png`, fullPage: name === 'phone' });
  await p.goto('http://127.0.0.1:8901/#/companies', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 300));
  out[name].companies = { navInGroup: await p.$$eval('.rail-sheet', (els) => els.length > 0 && !!els[0].closest('.file-group')), titleY: await yOf(p, '.file-group-heading'), navY: await yOf(p, '.rail-sheet') };
  if (name === 'phone') await p.screenshot({ path: '/downloads/r60-phone-companies.png' });
  await p.goto('http://127.0.0.1:8901/#/explore', { waitUntil: 'networkidle0' });
  await p.click('[data-testid=select-toggle]');
  await new Promise((r) => setTimeout(r, 250));
  out[name].afterTap = { bar: await vis(p, '.pf-bulk'), done: await vis(p, '[data-testid=select-done]') };
  if (name === 'phone') await p.screenshot({ path: '/downloads/r60-phone-selecting.png' });
  await p.click('[data-testid=select-done]');
  await new Promise((r) => setTimeout(r, 250));
  out[name].afterDone = { bar: await vis(p, '.pf-bulk'), toggle: await vis(p, '[data-testid=select-toggle]') };
  await p.close();
}
await b.close();
console.log(JSON.stringify(out, null, 1));
