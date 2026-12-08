// Why is the Telegram panel's text centred in Arabic? Read the computed values up the chain,
// and measure where the full stop lands relative to the Latin word it belongs to.
//   node tests/panel-probe.mjs [origin]
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2] || 'https://eai-world.pages.dev';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.evaluateOnNewDocument(() => {
  try { localStorage.setItem('ailib.prefs.v1', JSON.stringify({ view: 'cards', big: false, lang: 'ar' })); } catch { /* ignore */ }
});
await p.goto(ORIGIN + '/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('[data-testid=login-gate]', { timeout: 60000 });
await p.evaluate(() => {
  const t = [...document.querySelectorAll('.gate-list .oauth-btn')].find((x) => /تيليجرام|Telegram/.test(x.textContent || '') && !/الرقم|number/.test(x.textContent || ''));
  if (t) t.click();
});
await wait(900);
console.log(JSON.stringify(await p.evaluate(() => {
  const panel = document.querySelector('.phone-panel');
  if (!panel) return { missing: true };
  const lead = panel.querySelector('.phone-lead');
  const open = panel.querySelector('.phone-open');
  const cancel = panel.querySelector('.linkish');
  const pr = panel.getBoundingClientRect();
  const lr = lead.getBoundingClientRect();
  const chain = [];
  let el = lead;
  while (el && chain.length < 6) { chain.push({ cls: String(el.className || el.tagName).slice(0, 24), ta: getComputedStyle(el).textAlign }); el = el.parentElement; }
  // the full stop and the Latin word it follows
  const text = lead.textContent || '';
  const node = lead.firstChild;
  const idxLatin = text.search(/[A-Za-z]+/);
  const latin = text.match(/[A-Za-z]+/);
  const rectOf = (from, to) => {
    const r = document.createRange();
    r.setStart(node, from); r.setEnd(node, to);
    const q = r.getBoundingClientRect();
    return [Math.round(q.left), Math.round(q.right), Math.round(q.top), Math.round(q.bottom)];
  };
  return {
    dir: document.documentElement.dir,
    text,
    panel: [Math.round(pr.left), Math.round(pr.right), Math.round(pr.width)],
    lead: [Math.round(lr.left), Math.round(lr.right), Math.round(lr.width)],
    chain,
    latin: latin ? { word: latin[0], rect: rectOf(idxLatin, idxLatin + latin[0].length) } : null,
    period: (() => { const i = text.lastIndexOf('.'); return i >= 0 ? { rect: rectOf(i, i + 1) } : null; })(),
    openAlign: open ? getComputedStyle(open).alignSelf : null,
    openBox: open ? [Math.round(open.getBoundingClientRect().left), Math.round(open.getBoundingClientRect().right)] : null,
    cancelAlign: cancel ? getComputedStyle(cancel).alignSelf : null,
    cancelBox: cancel ? [Math.round(cancel.getBoundingClientRect().left), Math.round(cancel.getBoundingClientRect().right)] : null,
  };
}), null, 1));
await b.close();
