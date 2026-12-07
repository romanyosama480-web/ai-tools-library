// Labels inside pills must sit on the pill's own centre, on both axes. This measures the ink of
// the text (not the line box) against the pill around it, using the font's own metrics, so a
// font with a tall Arabic ascent cannot hide an off-centre label behind a tidy line box.
//   node tests/pill-centring.mjs <prefix> <origin>
import puppeteer from 'puppeteer-core';

const PREFIX = process.argv[2] || 'pill';
const ORIGIN = process.argv[3] || 'https://eai-world.pages.dev';
const TOL = Number(process.env.TOL || 1.5);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = () => {
  // The ink of the first text run inside an element, from the font's own ascent and descent.
  const ink = (el) => {
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && (n.nodeValue || '').trim());
    if (!node) return null;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lb = range.getClientRects()[0];
    if (!lb) return null;
    const cs = getComputedStyle(el);
    const c = document.createElement('canvas').getContext('2d');
    c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = c.measureText((node.nodeValue || '').trim());
    const asc = m.actualBoundingBoxAscent;
    const desc = m.actualBoundingBoxDescent;
    const emAsc = typeof m.fontBoundingBoxAscent === 'number' ? m.fontBoundingBoxAscent : asc;
    const emDesc = typeof m.fontBoundingBoxDescent === 'number' ? m.fontBoundingBoxDescent : desc;
    const half = (lb.height - (emAsc + emDesc)) / 2;
    const baseline = lb.top + half + emAsc;
    return { top: baseline - asc, bottom: baseline + desc, left: lb.left, right: lb.right, lineH: lb.height };
  };
  const one = (el, name) => {
    if (!el) return { name, missing: true };
    const b = el.getBoundingClientRect();
    const k = ink(el);
    if (!k) return { name, missing: 'text' };
    const gapTop = k.top - b.top;
    const gapBottom = b.bottom - k.bottom;
    const gapStart = k.left - b.left;
    const gapEnd = b.right - k.right;
    return {
      name,
      pill: [Math.round(b.width), Math.round(b.height)],
      vertical: Math.round((gapTop - gapBottom) * 10) / 10,
      horizontal: Math.round((gapStart - gapEnd) * 10) / 10,
      gapTop: Math.round(gapTop * 10) / 10,
      gapBottom: Math.round(gapBottom * 10) / 10,
      text: (el.textContent || '').trim().slice(0, 22),
    };
  };
  const rows = [];
  rows.push(one(document.querySelector('[data-testid=ms-link-soon]'), 'ms-soon'));
  const tabs = [...document.querySelectorAll('.auth-tabs button')];
  tabs.forEach((t, i) => rows.push(one(t, `tab-${i + 1}`)));
  const tg = document.querySelector('[data-testid=gate-open-telegram], .gate-wait button, .gate-wait .btn');
  rows.push(one(tg, 'telegram-open'));
  const cancel = [...document.querySelectorAll('button, a')].find((x) => /^إلغاء$|^Cancel$/.test((x.textContent || '').trim()));
  rows.push(one(cancel, 'cancel'));
  const labels = [...document.querySelectorAll('.gate-list .oauth-btn')].slice(0, 6);
  labels.forEach((l, i) => {
    const span = l.querySelector('span');
    rows.push(one(span || l, `row-label-${i + 1}`));
  });
  return rows;
};

for (const [w, h, tag] of [[430, 932, 'phone'], [1280, 1000, 'desktop']]) {
  for (const lang of ['ar', 'en']) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument((l) => {
      try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch { /* ignore */ }
    }, lang);
    await page.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
    // Open the Telegram row so its button and cancel link are on screen, then the Microsoft note.
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('.gate-list .oauth-btn')].find((x) => /تيليجرام|Telegram/.test(x.textContent || '') && !/الرقم|number/.test(x.textContent || ''));
      if (t) t.click();
    });
    await wait(900);
    const rows = await page.evaluate(probe);
    const bad = rows.filter((r) => !r.missing && (Math.abs(r.vertical) > TOL || Math.abs(r.horizontal) > TOL));
    console.log(`${PREFIX}-${tag}-${lang} ` + JSON.stringify({ measured: rows.filter((r) => !r.missing).length, missing: rows.filter((r) => r.missing).map((r) => r.name), off: bad }));
    bad.forEach((r) => problems.push(`${tag}/${lang}: "${r.text}" in ${r.name} is off centre by ${r.vertical}px vertically and ${r.horizontal}px horizontally`));
    await page.screenshot({ path: `/downloads/${PREFIX}-${tag}-${lang}.png` });
    await page.close();
  }
}
console.log(problems.length ? `${PREFIX.toUpperCase()}-FAIL ` + JSON.stringify(problems, null, 1) : `${PREFIX.toUpperCase()}-PASS`);
await browser.close();
process.exit(problems.length ? 1 : 0);
