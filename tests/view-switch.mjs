// The grid/list switch must sit fully inside its toolbar, with both segments fully inside the
// switch's own surface, at phone width in both languages. Measured, not eyeballed.
//   node tests/view-switch.mjs <prefix> <origin>
import puppeteer from 'puppeteer-core';
const PREFIX = process.argv[2] || 'view';
const ORIGIN = process.argv[3] || 'http://localhost:4410';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
await p.goto(ORIGIN + '/#/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await wait(1800);
const measure = () => p.evaluate(() => {
  const sw = document.querySelector('.cat-view');
  const bar = sw && sw.closest('.cat-toolbar');
  if (!sw || !bar) return null;
  const r = sw.getBoundingClientRect();
  const pr = bar.getBoundingClientRect();
  const segs = [...sw.querySelectorAll('button')].map((x) => {
    const q = x.getBoundingClientRect();
    return { text: (x.textContent || '').trim(), left: Math.round(q.left), right: Math.round(q.right), w: Math.round(q.width), h: Math.round(q.height), inside: q.left >= r.left - 0.5 && q.right <= r.right + 0.5 };
  });
  const cs = getComputedStyle(sw);
  return {
    switch: { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) },
    parent: { left: Math.round(pr.left), right: Math.round(pr.right), w: Math.round(pr.width) },
    insideParent: r.left >= pr.left - 0.5 && r.right <= pr.right + 0.5,
    clipped: sw.scrollWidth > sw.clientWidth + 1,
    overflow: cs.overflowX,
    segs,
  };
});
for (const lang of ['ar', 'en']) {
  const dir = await p.evaluate(() => document.documentElement.dir);
  if ((lang === 'en') !== (dir === 'ltr')) {
    await p.evaluate(() => { const el = document.querySelector('[data-testid=lang-switch]'); if (el) el.click(); });
    await wait(1300);
  }
  await p.evaluate(() => { location.hash = '#/explore'; });
  await wait(900);
  const m = await measure();
  console.log(`${PREFIX}-${lang.toUpperCase()} ` + JSON.stringify(m));
  ok(!!m, 'the view switch is not on the explore page');
  if (m) {
    ok(m.insideParent, `the switch is not inside its toolbar (${m.switch.left}-${m.switch.right} in ${m.parent.left}-${m.parent.right})`);
    ok(!m.clipped, 'the switch clips its own content');
    ok(m.segs.length === 2, `expected two segments, found ${m.segs.length}`);
    m.segs.forEach((s) => ok(s.inside, `the "${s.text}" segment is not fully inside the switch (${s.left}-${s.right} in ${m.switch.left}-${m.switch.right})`));
    if (m.segs.length === 2) ok(Math.abs(m.segs[0].w - m.segs[1].w) <= 1, `the two segments are not weighted the same (${m.segs[0].w} vs ${m.segs[1].w})`);
  }
  const el = await p.$('.cat-view');
  const box = el && (await el.boundingBox());
  if (box) await p.screenshot({ path: `/downloads/${PREFIX}-${lang}.png`, clip: { x: 0, y: Math.max(0, box.y - 60), width: 390, height: Math.min(240, box.height + 90) } });
}
console.log(problems.length ? `${PREFIX.toUpperCase()}-FAIL ` + JSON.stringify(problems, null, 1) : `${PREFIX.toUpperCase()}-PASS`);
await b.close();
