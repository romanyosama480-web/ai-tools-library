// The visitor's theme: semantics, persistence, first paint, keyboard, and the two ways
// auto resolves.  node tests/theme-switch.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`); };

const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
const open = async (route = '#/settings') => {
  await p.goto(ORIGIN + '/' + route, { waitUntil: 'load' });
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => (document.body.innerText || '').trim().length); if (n > 400) break; await wait(250); }
  await wait(600);
};
const state = () => p.evaluate(() => ({
  theme: document.documentElement.getAttribute('data-theme'),
  stored: (() => { try { return JSON.parse(localStorage.getItem('ailib.prefs.v1') || '{}').theme; } catch { return null; } })(),
  bodyBg: getComputedStyle(document.body).backgroundColor,
}));
const clickOption = (ar) => p.evaluate((label) => {
  const el = [...document.querySelectorAll('[role="radio"]')].find((x) => (x.textContent || '').includes(label));
  if (!el) return false; el.click(); return true;
}, ar);

// 1. semantics
await open();
const sem = await p.evaluate(() => {
  const g = document.querySelector('[role="radiogroup"]');
  const radios = [...(g ? g.querySelectorAll('[role="radio"]') : [])];
  return { hasGroup: !!g, labelled: g ? g.getAttribute('aria-labelledby') : null,
    count: radios.length, checked: radios.filter((r) => r.getAttribute('aria-checked') === 'true').length,
    tab0: radios.filter((r) => r.tabIndex === 0).length, tabMinus: radios.filter((r) => r.tabIndex === -1).length,
    labels: radios.map((r) => (r.textContent || '').trim()),
    size: radios[0] ? Math.round(radios[0].getBoundingClientRect().height) : 0 };
});
check('three-way choice is a radiogroup with a label', sem.hasGroup && !!sem.labelled);
check('exactly three radios', sem.count === 3, JSON.stringify(sem.labels));
check('exactly one checked', sem.checked === 1);
check('roving tabindex (one stop)', sem.tab0 === 1 && sem.tabMinus === 2);
check('target height at least 36px', sem.size >= 36, `${sem.size}px`);

// 2. choosing dark applies and stores it
check('clicking "always dark" works', await clickOption('غامق'));
await wait(800);
let s = await state();
check('document carries data-theme=dark', s.theme === 'dark', s.theme);
check('choice is stored', s.stored === 'dark', String(s.stored));

// 3. first painted frame is already dark
await p.evaluateOnNewDocument(() => {
  window.__probe = {};
  requestAnimationFrame(() => {
    window.__probe.frameTheme = document.documentElement.getAttribute('data-theme');
    window.__probe.frameBg = getComputedStyle(document.body).backgroundColor;
    const paints = performance.getEntriesByType('paint');
    window.__probe.firstPaint = paints.length ? paints[0].startTime : null;
    window.__probe.probeAt = performance.now();
  });
});
await p.reload({ waitUntil: 'load' });
const probe = await p.evaluate(() => window.__probe || {});
for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => document.querySelectorAll('[role="radio"]').length); if (n === 3) break; await wait(250); }
const darkBg = /rgb\((\d+), (\d+), (\d+)\)/.exec(probe.frameBg || '');
const darkish = darkBg ? (Number(darkBg[1]) < 60 && Number(darkBg[2]) < 60) : false;
check('first frame already in dark (attribute)', probe.frameTheme === 'dark', String(probe.frameTheme));
check('first frame already in dark (painted colour)', darkish, String(probe.frameBg));

// 4. keyboard, RTL: ArrowLeft is "next" visually
const kb = await p.evaluate(() => {
  const radios = [...document.querySelectorAll('[role="radio"]')];
  const checked = radios.find((r) => r.getAttribute('aria-checked') === 'true');
  checked.focus(); return { before: checked.textContent.trim(), dir: document.documentElement.dir };
});
await p.keyboard.press('ArrowLeft'); await wait(600);
const after = await p.evaluate(() => {
  const radios = [...document.querySelectorAll('[role="radio"]')];
  const checked = radios.find((r) => r.getAttribute('aria-checked') === 'true');
  return { checked: checked ? checked.textContent.trim() : null, focus: document.activeElement ? document.activeElement.textContent.trim() : null };
});
check('ArrowLeft moves the choice in RTL and keeps focus with it', after.checked !== kb.before && after.focus === after.checked, `${kb.before} -> ${after.checked}`);

// 5. light overrides a dark device
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
check('clicking "always light" works', await clickOption('فاتح'));
await wait(800);
s = await state();
const lightish = /rgb\(2[0-9][0-9], 2[0-9][0-9], 2[0-9][0-9]\)/.test(s.bodyBg);
check('light wins over a dark device', s.theme === 'light' && lightish, `${s.theme} ${s.bodyBg}`);

// 6. auto follows the device
check('clicking "follow device" works', await clickOption('حسب'));
await wait(800);
s = await state();
const autoDark = /rgb\((\d+), (\d+), (\d+)\)/.exec(s.bodyBg);
check('auto follows a dark device', s.theme === 'auto' && autoDark && Number(autoDark[1]) < 60, `${s.theme} ${s.bodyBg}`);

// 7. English labels
await p.evaluate(() => { const el = [...document.querySelectorAll('[role="radio"]')]; if (el[0]) el[0].focus(); });
await p.evaluate(() => { const b2 = [...document.querySelectorAll('button')].find((x) => /English/.test(x.textContent || '')); if (b2) b2.click(); });
await wait(1500);
const en = await p.evaluate(() => [...document.querySelectorAll('[role="radio"]')].map((r) => (r.textContent || '').trim()));
check('the choice is labelled in English too', en.some((x) => /Always dark/i.test(x)) && en.some((x) => /Follow device/i.test(x)), JSON.stringify(en));

console.log(fails === 0 ? 'THEME-SWITCH-PASS' : `THEME-SWITCH ${fails} failed`);
await b.close();
process.exit(fails === 0 ? 0 : 1);
