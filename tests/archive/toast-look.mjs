// The undo toast as it ships, in Arabic and English, with no injected CSS: the real control,
// raised by a real change on the real page. Used for before/after captures.
//   node tests/toast-look.mjs <prefix> [origin]
import puppeteer from 'puppeteer-core';

const PREFIX = process.argv[2] || 'look';
const ORIGIN = process.argv[3] || 'http://localhost:4410';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const setLang = async (want) => {
  const dir = await page.evaluate(() => document.documentElement.dir);
  if ((want === 'en' && dir === 'ltr') || (want === 'ar' && dir === 'rtl')) return true;
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => ['EN', 'Arabic', 'عربي', 'English'].includes((x.textContent || '').trim()) && x.getBoundingClientRect().width > 0);
    if (b) b.click();
  });
  await wait(1200);
  return (await page.evaluate(() => document.documentElement.dir)) === (want === 'en' ? 'ltr' : 'rtl');
};

const raise = async () => {
  for (let i = 0; i < 12; i += 1) {
    if (await page.evaluate(() => !!document.querySelector('.pf-undo'))) return true;
    const found = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /Compact view|عرض مضغوط|Detailed view|عرض مفصل/.test(x.textContent || ''));
      if (!b) return false;
      b.click();
      return true;
    });
    await wait(700);
    if (found && (await page.evaluate(() => !!document.querySelector('.pf-undo')))) return true;
    await wait(400);
  }
  return false;
};

const measure = () => page.evaluate(() => {
  const t = document.querySelector('.pf-undo');
  const b = t && t.querySelector('button');
  if (!t || !b) return null;
  const cs = getComputedStyle(t);
  const bs = getComputedStyle(b);
  const r = t.getBoundingClientRect();
  return {
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    radius: cs.borderRadius, bg: cs.backgroundColor, edge: cs.borderColor, shadow: cs.boxShadow, opacity: cs.opacity,
    text: (b.textContent || '').trim(), color: bs.color, size: bs.fontSize, family: bs.fontFamily.split(',')[0], weight: bs.fontWeight,
    buttonH: Math.round(b.getBoundingClientRect().height),
  };
});

await page.goto(ORIGIN + '/#/explore', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
await wait(1500);
for (const lang of ['ar', 'en']) {
  await setLang(lang);
  await page.evaluate(() => { location.hash = '#/explore'; });
  await wait(900);
  const up = await raise();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await wait(600);
  const m = await measure();
  console.log(`${PREFIX}-${lang.toUpperCase()} ` + JSON.stringify({ up, ...m }));
  await page.screenshot({ path: `/downloads/toast-${PREFIX}-${lang}.png` });
  // back to a clean page for the next language
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('[data-testid=appbar]', { timeout: 60000 });
  await wait(1600);
}
await browser.close();
