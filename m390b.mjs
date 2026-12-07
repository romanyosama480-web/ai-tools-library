import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844 });
const probe = (sel) => p.$$eval(sel, (els) => els.map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { y: Math.round(r.y), h: Math.round(r.height), shown: r.width > 0 && r.height > 0 && cs.display !== 'none' }; }));
for (const route of ['explore', 'companies', 'mine', 'settings', '']) {
  await p.goto(`http://127.0.0.1:8901/#/${route}`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 350));
  const res = { route: route || 'home', title: (await p.$eval('.file-group-heading', (e) => Math.round(e.getBoundingClientRect().y)).catch(() => null)),
    hosted: await probe('.file-group .rail-sheet'), fallback: await probe('.rail-sheet-fallback') };
  console.log(JSON.stringify(res));
  if (route === 'explore') { await p.screenshot({ path: '/downloads/r60-phone-explore.png', fullPage: true }); }
  if (route === 'settings') { await p.screenshot({ path: '/downloads/r60-phone-settings.png' }); }
}
await b.close();
