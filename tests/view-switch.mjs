// The grid/list switch must sit fully inside its toolbar, with both segments fully inside the
// switch's own surface, at phone width in both languages. Measured, not eyeballed.
//   node tests/view-switch.mjs <prefix> <origin>
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
// Screenshots go to SHOT_DIR (default ./shots) so CI and this box both have a real
// place to write; /downloads exists only on the user's own machine.
const SHOTS = process.env.SHOT_DIR || 'shots';
mkdirSync(SHOTS, { recursive: true });

const PREFIX = process.argv[2] || 'view';
const ORIGIN = process.argv[3] || 'http://localhost:4410';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

const measure = () => {
  const sw = document.querySelector('.cat-view');
  const bar = sw && sw.closest('.cat-toolbar');
  if (!sw || !bar) return { missing: !sw ? 'switch' : 'toolbar' };
  const r = sw.getBoundingClientRect();
  const pr = bar.getBoundingClientRect();
  const segs = [...sw.querySelectorAll('button')].map((x) => {
    const q = x.getBoundingClientRect();
    return {
      text: (x.textContent || '').trim(),
      left: Math.round(q.left), right: Math.round(q.right), w: Math.round(q.width), h: Math.round(q.height),
      inside: q.left >= r.left - 0.5 && q.right <= r.right + 0.5,
    };
  });
  return {
    sw: { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) },
    bar: { left: Math.round(pr.left), right: Math.round(pr.right), w: Math.round(pr.width) },
    insideBar: r.left >= pr.left - 0.5 && r.right <= pr.right + 0.5,
    clipped: sw.scrollWidth > sw.clientWidth + 1,
    segs,
  };
};

for (const lang of ['ar', 'en']) {
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 390), height: 844, deviceScaleFactor: 2 });
  // The language the page opens in comes from the device, so set it before the first paint.
  await page.evaluateOnNewDocument((l) => {
    try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch { /* ignore */ }
  }, lang);
  // networkidle2 is a network condition, not a rendering one: the gate-off build can hold a
  // connection open (fonts, preview keep-alive) and the navigation then times out before the
  // switch is ever measured. Wait for the document, then for the appbar and the font set.
  await page.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
  // The switch lives in the library toolbar, which renders after the appbar; waiting for it is the
  // condition that actually matters, instead of hoping a fixed delay covered the render.
  await page.waitForSelector('.cat-view', { timeout: 60000 });
  await wait(2000);
  // Fonts change the segment widths, and on a cold runner the Arabic face can land after the fixed
  // wait. Wait for the font set, then for two identical measurements, before asserting anything.
  await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve())).catch(() => {});
  let m = await page.evaluate(measure);
  for (let i = 0; i < 20; i++) {
    await wait(250);
    const again = await page.evaluate(measure);
    if (JSON.stringify(again) === JSON.stringify(m)) break;
    m = again;
  }
  console.log(`${PREFIX}-${lang.toUpperCase()} ` + JSON.stringify(m));
  ok(!m.missing, `the ${m.missing} is not on the page in ${lang}`);
  if (!m.missing) {
    ok(m.insideBar, `the switch is not inside its toolbar (${m.sw.left}-${m.sw.right} in ${m.bar.left}-${m.bar.right})`);
    ok(!m.clipped, 'the switch clips its own content');
    ok(m.segs.length === 2, `expected two segments, found ${m.segs.length}`);
    m.segs.forEach((s) => ok(s.inside, `the "${s.text}" segment is not fully inside the switch (${s.left}-${s.right} in ${m.sw.left}-${m.sw.right})`));
    if (m.segs.length === 2) ok(Math.abs(m.segs[0].w - m.segs[1].w) <= 1, `the segments are not weighted the same (${m.segs[0].w} vs ${m.segs[1].w})`);
  }
  const el = await page.$('.cat-view');
  const box = el && (await el.boundingBox());
  if (box) {
    await page.screenshot({
      path: `${SHOTS}/${PREFIX}-${lang}.png`,
      clip: { x: 0, y: Math.max(0, box.y - 70), width: 390, height: Math.min(260, box.height + 110) },
    });
  }
  const dir = await page.evaluate(() => document.documentElement.dir);
  ok(dir === (lang === 'en' ? 'ltr' : 'rtl'), `the page did not open in ${lang} (dir=${dir})`);
  await page.close();
}

console.log(problems.length ? `${PREFIX.toUpperCase()}-FAIL ` + JSON.stringify(problems, null, 1) : `${PREFIX.toUpperCase()}-PASS`);
await browser.close();
process.exit(problems.length ? 1 : 0);
