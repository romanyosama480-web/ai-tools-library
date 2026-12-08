// Item 9, measured: every pill control on the sign-in gate, its real rendered text box against
// its own container box. Centre deltas in both axes, per control, in both languages.
//   node tests/gate-centring.mjs <prefix> [origin]
import puppeteer from 'puppeteer-core';

const PREFIX = process.argv[2] || 'gate';
const ORIGIN = process.argv[3] || 'https://eai-world.pages.dev';
const TOL = 1.5;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

const SELECTORS = [
  ['.auth-tabs button', 'the sign in / create account tabs'],
  ['.gate-list .oauth-btn', 'the rows that open a way in'],
  ['.gate-soon', 'the coming soon badge'],
  ['.phone-open', 'the filled button in the panel'],
  ['.linkish', 'the cancel link'],
  ['.gate-wait button', 'the waiting controls'],
];

const measure = (selectors) => {
  const r1 = (n) => Math.round(n * 10) / 10;
  const out = [];
  for (const [sel, label] of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      if (!el.getClientRects().length) continue;
      // the deepest text this control actually shows, so a label span is measured, not the box
      const nodes = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) if ((n.nodeValue || '').trim()) nodes.push(n);
      if (!nodes.length) continue;
      const r = el.getBoundingClientRect();
      let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
      for (const node of nodes) {
        const rg = document.createRange();
        rg.selectNodeContents(node);
        for (const q of rg.getClientRects()) {
          if (q.width < 1) continue;
          left = Math.min(left, q.left); right = Math.max(right, q.right);
          top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom);
        }
      }
      if (!isFinite(left)) continue;
      out.push({
        sel, label,
        text: (el.textContent || '').trim().slice(0, 22),
        box: [r1(r.width), r1(r.height)],
        gaps: { left: r1(left - r.left), right: r1(r.right - right), top: r1(top - r.top), bottom: r1(r.bottom - bottom) },
        delta: { x: r1((left + right) / 2 - (r.left + r.right) / 2), y: r1((top + bottom) / 2 - (r.top + r.bottom) / 2) },
        display: getComputedStyle(el).display,
        lineHeight: getComputedStyle(el).lineHeight,
      });
    }
  }
  return out;
};

for (const [w, h, tag] of [[430, 932, 'phone'], [1280, 1000, 'desktop']]) {
  for (const lang of ['ar', 'en']) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument((l) => {
      try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch { /* ignore */ }
    }, lang);
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      if (r.url().endsWith('/api/tg/start')) {
        return r.respond({
          status: 200,
          contentType: 'application/json',
          headers: { 'cache-control': 'no-store' },
          body: JSON.stringify({ ok: true, mode: 'identity', token: 'testtoken', link: 'https://t.me/eaiworld_verify_bot?start=testtoken', bot: 'eaiworld_verify_bot', expiresIn: 900 }),
        });
      }
      return r.continue();
    });
    await page.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
    // open the Telegram panel so the filled button and the cancel link are on screen too
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('.gate-list .oauth-btn')].find((x) => /تيليجرام|Telegram/.test(x.textContent || '') && !/الرقم|number/.test(x.textContent || ''));
      if (t) t.click();
    });
    await wait(900);
    const rows = await page.evaluate(measure, SELECTORS);
    const who = `${tag}/${lang}`;
    for (const m of rows) {
      // The rows that open a way in put their label on the start side, after the icon: only the
      // vertical axis is a centring question there. Every other control is centred in both axes.
      const startAligned = m.sel === '.gate-list .oauth-btn';
      const off = Math.abs(m.delta.y) > TOL || (!startAligned && Math.abs(m.delta.x) > TOL);
      console.log(`${PREFIX}-${who} ${off ? 'OFF ' : 'ok  '} ${m.label} | "${m.text}" | box ${m.box.join('x')} | gaps l${m.gaps.left} r${m.gaps.right} t${m.gaps.top} b${m.gaps.bottom} | centre (${m.delta.x}, ${m.delta.y}) | ${m.display} lh ${m.lineHeight}`);
      if (off) problems.push(`${who}: ${m.label} "${m.text}" is off centre by (${m.delta.x}, ${m.delta.y}) - gaps left ${m.gaps.left} right ${m.gaps.right} top ${m.gaps.top} bottom ${m.gaps.bottom}`);
    }
    await page.screenshot({ path: `/downloads/${PREFIX}-${tag}-${lang}.png` });
    await page.close();
  }
}
console.log(problems.length ? `${PREFIX.toUpperCase()}-FAIL ${problems.length} off\n` + JSON.stringify(problems, null, 1) : `${PREFIX.toUpperCase()}-PASS every control centred within ${TOL}px`);
await browser.close();
process.exit(problems.length ? 1 : 0);
