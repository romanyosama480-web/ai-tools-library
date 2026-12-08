// Dark mode across the site: every visible text element measured against the colour actually
// behind it. Anything under 4.5:1 (3:1 for large or bold text) is listed.
//   node tests/dark-sweep.mjs <origin> [light|dark]
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const MODE = process.argv[3] || 'dark';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
// Two widths: controls that only exist on the desktop layout (the pressed option chips among
// them) are invisible to a phone-width pass, which is how a 3.61:1 chip stayed hidden.
const VIEWPORTS = [{ width: 430, height: 932, deviceScaleFactor: 2, label: 'phone' }, { width: 1280, height: 900, deviceScaleFactor: 1, label: 'desktop' }];
await p.setViewport(VIEWPORTS[0]);
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: MODE }]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const measure = () => p.evaluate(() => {
  const parse = (c) => {
    const str = c || '';
    const m = str.match(/[\d.]+/g);
    if (!m) return null;
    let v = m.map(Number);
    if (/^color\(/i.test(str)) v = v.map((x) => x * 255);        // color(srgb 0.93 0.85 0.52)
    else if (str.includes('%')) v = v.map((x) => (x / 100) * 255); // rgb(93% 85% 52%)
    return v;
  };
  const chan = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = ([r, g, b]) => 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
  const ratio = (a, c) => { const la = lum(a), lc = lum(c); const hi = Math.max(la, lc), lo = Math.min(la, lc); return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => {
    let node = el;
    while (node && node !== document.documentElement) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (c && (c.length === 3 || c[3] > 0.4)) return c.slice(0, 3);
      node = node.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor) || [255, 255, 255];
  };
  const out = [];
  const all = [...document.querySelectorAll('body *')];
  for (const el of all) {
    if (el.children.length > 0 && !(el.textContent || '').trim()) continue;
    const text = (el.textContent || '').trim();
    if (!text || text.length < 2) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.3) continue;
    const fg = parse(cs.color);
    if (!fg) continue;
    const size = parseFloat(cs.fontSize);
    const bold = Number(cs.fontWeight) >= 600;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    const bg = bgOf(el);
    const c = ratio(fg.slice(0, 3), bg);
    if (c < need) out.push({ text: text.slice(0, 40), tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 40), fg: `rgb(${fg.slice(0, 3).join(',')})`, bg: `rgb(${bg.join(',')})`, ratio: c.toFixed(2), need, size, bold });
  }
  return out;
});

const pages = ['#/', '#/explore', '#/t/1', '#/settings', '#/mine', '#/compare'];
let total = 0;
// Both ways a visitor can be in dark: the auto path (system preference) and the explicit
// theme choice. The sweep only ever tested auto, and the pressed-chip defect lived in the
// forced path - a green auto number said nothing about it.
for (const vp of VIEWPORTS) {
  await p.setViewport(vp);
  // Both theme paths a visitor can be in: auto (device) and the explicit choice from Settings,
  // which sets data-theme from the stored pref. Both are reachable, so both are swept.
  for (const variant of ['auto', 'forced']) {
  for (const route of pages) {
    await p.goto(ORIGIN + '/' + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
    // Wait for the app to actually paint. A fixed 1800ms was shorter than the cold boot, so
    // the sweep was measuring half-rendered pages - which is why a 3.61:1 chip read as clean.
    if (variant === 'forced') {
      await p.evaluate((t) => {
        let prefs = {};
        try { prefs = JSON.parse(localStorage.getItem('ailib.prefs.v1') || '{}') || {}; } catch (e) { prefs = {}; }
        prefs.theme = t;
        localStorage.setItem('ailib.prefs.v1', JSON.stringify(prefs));
      }, MODE);
      await p.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    let painted = 0;
    for (let i = 0; i < 40; i++) {
      painted = await p.evaluate(() => (document.body.innerText || '').trim().length);
      if (painted > 400) break;
      await wait(250);
    }
    await wait(600);
    const bad = await measure();
    total += bad.length;
    console.log(`${route} (${MODE}/${variant}/${vp.label}): ${bad.length} text elements under the contrast floor`);
    for (const x of bad.slice(0, 400)) console.log(`   ${x.ratio}:1 (needs ${x.need}) ${x.tag}.${x.cls} "${x.text}" ${x.fg} on ${x.bg}`);
  }
  }
}
console.log(total === 0 ? `DARK-SWEEP-PASS nothing under the floor in ${MODE}` : `DARK-SWEEP ${total} elements under the floor in ${MODE}`);
await b.close();
