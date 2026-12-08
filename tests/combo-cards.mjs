// Combination check: the card's two buttons against the single tap and the view mode.
//   node tests/combo-cards.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const lum = (rgb) => { const [r, g, bb] = (rgb.match(/\d+/g) || [0, 0, 0]).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * bb) / 255; };

await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard .tact', { timeout: 60000 });
await wait(500);

const setView = async (label) => {
  await p.evaluate((l) => { const b = [...document.querySelectorAll('.cat-view button')].find((x) => new RegExp(l).test(x.textContent)); if (b) b.click(); }, label);
  await wait(400);
};
const paint = (i) => p.evaluate((n) => {
  const el = document.querySelectorAll('.tcard .tact')[n];
  const cs = getComputedStyle(el);
  return { bg: cs.backgroundColor, fg: cs.color, pressed: el.getAttribute('aria-pressed'), text: (el.textContent || '').trim().slice(0, 20) };
}, i);

for (const view of ['قائمة', 'شبكة']) {
  await setView(view);
  const hashBefore = await p.evaluate(() => location.hash);
  const rest = await paint(0);
  await p.evaluate(() => document.querySelectorAll('.tcard .tact')[0].click());
  await wait(450);
  const pressed = await paint(0);
  const hashAfter = await p.evaluate(() => location.hash);
  ok(rest.pressed !== 'true' && pressed.pressed === 'true', `${view}: the button did not report pressed (${rest.pressed} -> ${pressed.pressed})`);
  ok(lum(rest.bg) > 0.6 && lum(pressed.bg) < 0.4, `${view}: the button did not invert (rest ${rest.bg} lum ${lum(rest.bg).toFixed(2)}, pressed ${pressed.bg} lum ${lum(pressed.bg).toFixed(2)})`);
  ok(hashAfter === hashBefore, `${view}: pressing the button navigated (${hashBefore} -> ${hashAfter})`);
  console.log(`${view}: rest ${rest.bg} -> pressed ${pressed.bg}, aria ${rest.pressed} -> ${pressed.pressed}, hash ${hashAfter === hashBefore ? 'unchanged' : 'CHANGED'}`);
  await p.evaluate(() => document.querySelectorAll('.tcard .tact')[0].click()); // back to rest
  await wait(350);

  // the card body still opens the tool in this view
  const before = await p.evaluate(() => location.hash);
  await p.evaluate(() => { const e = document.querySelector('.tcard .tcard-name'); if (e) e.click(); });
  await p.waitForFunction(() => /^#\/t\//.test(location.hash), { timeout: 15000 }).catch(() => {});
  const after = await p.evaluate(() => location.hash);
  ok(/^#\/t\//.test(after) && after !== before, `${view}: the card body did not open the tool (${before} -> ${after})`);
  console.log(`${view}: card body ${before} -> ${after}`);
  await p.evaluate(() => history.back());
  await p.waitForSelector('.tcard .tact', { timeout: 20000 });
  await wait(400);
}

// a fast scroll must not open a card
await p.evaluate(() => { window.scrollTo(0, 0); });
await wait(200);
await p.mouse.move(215, 700);
await p.mouse.wheel({ deltaY: 2600 });
await wait(700);
const afterScroll = await p.evaluate(() => location.hash);
ok(!/^#\/t\//.test(afterScroll), `a fast scroll opened a card (${afterScroll})`);
console.log(`after a fast scroll: ${afterScroll}`);

console.log(problems.length ? 'COMBO-CARDS-FAIL\n' + JSON.stringify(problems, null, 1) : 'COMBO-CARDS-PASS the buttons invert without navigating, the card body opens the tool, and a fast scroll opens nothing, in both views');
await b.close();
process.exit(problems.length ? 1 : 0);
