import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const routes = ['', 'explore', 'companies', 'mine', 'compare', 'search', 'settings', 'about', 'news', 'models', 'surfaces', 'sources', 'guide', 't/chatgpt', 'co/openai', 'c/writing'];
let toolPath = null;
const rows = [];
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  for (const r of routes) {
    const errs = [];
    p.removeAllListeners('console'); p.removeAllListeners('pageerror');
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
    await p.goto(`http://127.0.0.1:8901/#/${r}`, { waitUntil: 'networkidle0' });
    if (r === 'explore' && !toolPath) {
      toolPath = await p.evaluate(() => { const a = document.querySelector('.lib-list a[href*="/t/"]'); return a ? a.getAttribute('href').replace(/^#\//, '') : null; });
      if (toolPath) routes.push(toolPath);
    }
    await new Promise((x) => setTimeout(x, 250));
    const info = await p.evaluate(() => {
      const shown = [...document.querySelectorAll('.rail-sheet')].filter((e) => { const r2 = e.getBoundingClientRect(); return r2.width > 0 && r2.height > 0 && getComputedStyle(e).display !== 'none'; });
      return { navShown: shown.length, navInGroup: shown.map((e) => !!e.closest('.file-group')), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, h1: (document.querySelector('.file-group-heading') || document.querySelector('h1'))?.textContent?.slice(0, 22) || null };
    });
    rows.push({ w, r: r || 'home', ...info, errs: errs.length ? errs : undefined });
  }
  await p.close();
}
await b.close();
for (const r of rows) console.log(JSON.stringify(r));
