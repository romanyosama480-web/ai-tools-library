// The Telegram instruction panel, measured from the rendered text, not from element boxes:
//   1. where the paragraph's first line actually starts against the panel's content edge
//   2. where the full stop lands relative to the Latin word it belongs to
//   3. the label's gaps inside the filled button, and the label box centre against the button centre
//   node tests/panel-check.mjs <prefix> [origin]
import puppeteer from 'puppeteer-core';

const PREFIX = process.argv[2] || 'panel';
const ORIGIN = process.argv[3] || 'https://eai-world.pages.dev';
const TOL = 1.5;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const r1 = (n) => Math.round(n * 10) / 10;

const read = () => {
  const r1 = (n) => Math.round(n * 10) / 10;
  const panel = document.querySelector('.phone-panel');
  if (!panel) return { missing: true };
  const lead = panel.querySelector('.phone-lead');
  const hint = panel.querySelector('.hint');
  const open = panel.querySelector('.phone-open');
  const cancel = panel.querySelector('.linkish');
  const cs = getComputedStyle(panel);
  const rtl = cs.direction === 'rtl';
  const pr = panel.getBoundingClientRect();
  const padS = parseFloat(cs.paddingInlineStart || cs.paddingLeft);
  const padE = parseFloat(cs.paddingInlineEnd || cs.paddingRight);
  const contentStart = rtl ? pr.right - padS : pr.left + padS;
  const contentEnd = rtl ? pr.left + padE : pr.right - padE;

  // the real line boxes of an element's text
  const lines = (el) => {
    if (!el) return null;
    const rg = document.createRange();
    rg.selectNodeContents(el);
    return [...rg.getClientRects()].filter((q) => q.width > 1).map((q) => ({
      left: r1(q.left), right: r1(q.right), top: r1(q.top), bottom: r1(q.bottom),
    }));
  };
  // the box of one text node slice
  const slice = (node, from, to) => {
    const rg = document.createRange();
    rg.setStart(node, from); rg.setEnd(node, to);
    const q = rg.getBoundingClientRect();
    return [r1(q.left), r1(q.right), r1(q.top), r1(q.bottom)];
  };
  const textNode = (el) => {
    if (!el) return null;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) if ((n.nodeValue || '').trim()) return n;
    return null;
  };
  const leadNode = textNode(lead);
  const leadText = lead ? (lead.textContent || '') : '';
  let latin = null; let stop = null;
  if (leadNode) {
    const m = (leadNode.nodeValue || '').match(/[A-Za-z][A-Za-z0-9]*/);
    if (m) { const i = leadNode.nodeValue.indexOf(m[0]); latin = { word: m[0], box: slice(leadNode, i, i + m[0].length) }; }
    const d = leadText.lastIndexOf('.');
    if (d >= 0) {
      // find which text node holds the final full stop
      const w = document.createTreeWalker(lead, NodeFilter.SHOW_TEXT);
      let n; let acc = 0; let holder = null; let at = -1;
      while ((n = w.nextNode())) {
        const v = n.nodeValue || '';
        if (d >= acc && d < acc + v.length) { holder = n; at = d - acc; break; }
        acc += v.length;
      }
      if (holder) {
        stop = { box: slice(holder, at, at + 1) };
        if (at > 0) stop.prev = slice(holder, at - 1, at);
      }
    }
  }
  const btn = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const n = textNode(el);
    if (!n) return null;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    const q = rg.getClientRects()[0];
    if (!q) return null;
    return {
      text: (el.textContent || '').trim().slice(0, 24),
      box: [r1(r.width), r1(r.height)],
      gaps: { left: r1(q.left - r.left), right: r1(r.right - q.right), top: r1(q.top - r.top), bottom: r1(r.bottom - q.bottom) },
      centreDelta: { x: r1((q.left + q.right) / 2 - (r.left + r.right) / 2), y: r1((q.top + q.bottom) / 2 - (r.top + r.bottom) / 2) },
      lineHeight: getComputedStyle(el).lineHeight,
      display: getComputedStyle(el).display,
    };
  };
  const edgeOf = (el) => {
    // A line is several run rects (an Arabic run, a Latin run, the full stop). Its start edge
    // is the far edge of the whole first line, not of the first run in DOM order.
    const ls = lines(el);
    if (!ls || !ls.length) return null;
    const top = ls[0].top;
    const same = ls.filter((q) => Math.abs(q.top - top) < 2);
    return rtl ? Math.max(...same.map((q) => q.right)) : Math.min(...same.map((q) => q.left));
  };
  return {
    dir: rtl ? 'rtl' : 'ltr',
    panel: [r1(pr.left), r1(pr.right)],
    content: [r1(contentStart), r1(contentEnd)],
    leadTextAlign: lead ? getComputedStyle(lead).textAlign : null,
    hintTextAlign: hint ? getComputedStyle(hint).textAlign : null,
    leadLines: lines(lead),
    hintLines: lines(hint),
    leadStart: edgeOf(lead),
    hintStart: edgeOf(hint),
    cancelEdge: edgeOf(cancel),
    openEdge: edgeOf(open),
    openBox: open ? [r1(open.getBoundingClientRect().left), r1(open.getBoundingClientRect().right)] : null,
    openBoxStart: open ? (rtl ? r1(open.getBoundingClientRect().right) : r1(open.getBoundingClientRect().left)) : null,
    latin, stop,
    openBtn: btn(open),
  };
};

for (const [w, h, tag] of [[430, 932, 'phone'], [1280, 1000, 'desktop']]) {
  for (const lang of ['ar', 'en']) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument((l) => {
      try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: l })); } catch { /* ignore */ }
    }, lang);
    // The panel opens only after POST /api/tg/start answers. On the live domain the Pages
    // Function does; a local preview has no functions, so answer it the way the function does.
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
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('.gate-list .oauth-btn')].find((x) => /تيليجرام|Telegram/.test(x.textContent || '') && !/الرقم|number/.test(x.textContent || ''));
      if (t) t.click();
    });
    await wait(1000);
    const m = await page.evaluate(read);
    const who = `${tag}/${lang}`;
    if (m.missing) { problems.push(`${who}: the panel did not open`); await page.close(); continue; }
    console.log(`${PREFIX}-${who} ` + JSON.stringify(m));

    // 1. the paragraph's first line begins at the panel's content edge
    ok(Math.abs(m.leadStart - m.content[0]) <= TOL, `${who}: the paragraph's first line starts at ${m.leadStart}, the panel's content edge is ${m.content[0]} (${m.leadTextAlign})`);
    ok(m.hintStart === null || Math.abs(m.hintStart - m.content[0]) <= TOL, `${who}: the secondary line starts at ${m.hintStart}, not ${m.content[0]} (${m.hintTextAlign})`);
    // 2. the full stop stays with the Latin word at the end of the sentence
    if (m.stop && m.stop.prev) {
      // horizontal distance between two rects on the same line: zero when they touch
      const gap = Math.max(0, Math.max(m.stop.prev[0], m.stop.box[0]) - Math.min(m.stop.prev[1], m.stop.box[1]));
      ok(gap <= 3, `${who}: the full stop is ${r1(gap)}px away from the letter before it (stop ${JSON.stringify(m.stop.box)}, before ${JSON.stringify(m.stop.prev)})`);
    }
    // 3. the label is centred inside the filled button
    const g = m.openBtn;
    if (g) {
      ok(Math.abs(g.gaps.left - g.gaps.right) <= TOL, `${who}: "${g.text}" horizontal gaps differ (left ${g.gaps.left}, right ${g.gaps.right})`);
      ok(Math.abs(g.gaps.top - g.gaps.bottom) <= TOL, `${who}: "${g.text}" vertical gaps differ (top ${g.gaps.top}, bottom ${g.gaps.bottom})`);
      ok(Math.abs(g.centreDelta.x) <= TOL && Math.abs(g.centreDelta.y) <= TOL, `${who}: "${g.text}" label centre is off the button centre by (${g.centreDelta.x}, ${g.centreDelta.y})`);
    }
    // 4. the filled button and the cancel link sit on the text's start side
    ok(m.openBoxStart === null || Math.abs(m.openBoxStart - m.content[0]) <= TOL, `${who}: the filled button's box starts at ${m.openBoxStart}, the panel's content edge is ${m.content[0]}`);
    ok(m.cancelEdge === null || Math.abs(m.cancelEdge - m.content[0]) <= TOL, `${who}: the cancel link starts at ${m.cancelEdge}, the panel's content edge is ${m.content[0]}`);
    await page.screenshot({ path: `/downloads/${PREFIX}-${tag}-${lang}.png` });
    await page.close();
  }
}
console.log(problems.length ? `${PREFIX.toUpperCase()}-FAIL ` + JSON.stringify(problems, null, 1) : `${PREFIX.toUpperCase()}-PASS`);
await browser.close();
process.exit(problems.length ? 1 : 0);
