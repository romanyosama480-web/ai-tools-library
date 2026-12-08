import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard', { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1200));
const hits = await p.evaluate(() => {
  const card = document.querySelector('.tcard');
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    const walk = (list) => {
      for (const r of list) {
        if (r.cssRules) { walk(r.cssRules); continue; }
        if (!r.selectorText) continue;
        let match = false;
        try { match = card.matches(r.selectorText); } catch { continue; }
        if (!match) continue;
        const bg = r.style.getPropertyValue('background-color') || r.style.getPropertyValue('background');
        if (bg) out.push({ sel: r.selectorText.slice(0, 70), bg, important: r.style.getPropertyPriority('background-color') || r.style.getPropertyPriority('background') });
      }
    };
    walk(rules);
  }
  return { computed: getComputedStyle(card).backgroundColor, surface: getComputedStyle(card).getPropertyValue('--t-surface').trim(), hits: out.slice(-8) };
});
console.log(JSON.stringify(hits, null, 1));
await b.close();
