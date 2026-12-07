// One tap on a card body opens the tool, immediately, and no scroll ever does.
// Real touch sequences at three speeds, not synthetic clicks.
//   node tests/single-tap.mjs [origin]
import puppeteer from 'puppeteer-core';

const ORIGIN = process.argv[2] || 'http://localhost:4435';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const cdp = await page.target().createCDPSession();

const hash = () => page.evaluate(() => window.location.hash || '#/');
const home = async () => {
  await page.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.tcard', { timeout: 45000 });
  await wait(600);
};
const bodyPoint = () => page.evaluate(() => {
  const card = document.querySelector('.tcard');
  const d = card.querySelector('.tcard-desc') || card;
  d.scrollIntoView({ block: 'center' });
  const r = d.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 8) };
});

const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
  type,
  touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 6, radiusY: 6, force: 1 }],
});

// a finger drag at a given speed: steps moves spread over `ms`
async function drag(x, y, dy, steps, ms) {
  await touch('touchStart', x, y);
  for (let i = 1; i <= steps; i += 1) {
    await wait(ms / steps);
    await touch('touchMove', x, y + (dy * i) / steps);
  }
  await touch('touchEnd', x, y + dy);
}

// 1. a genuine tap opens the tool, and it opens on release without a timer
await home();
let p = await bodyPoint();
await page.evaluate(() => {
  window.__t0 = 0; window.__t1 = 0;
  window.addEventListener('pointerup', () => { window.__t0 = performance.now(); }, true);
  window.addEventListener('hashchange', () => { if (!window.__t1) window.__t1 = performance.now(); });
});
await wait(350);   // the scroll from bringing the card into view has to settle first
await page.touchscreen.tap(p.x, p.y);
await wait(300);
const opened = await hash();
const lag = await page.evaluate(() => (window.__t0 && window.__t1 ? Math.round(window.__t1 - window.__t0) : -1));
ok(/^#\/(t|c)\//.test(opened), `a single tap did not open the tool (hash is ${opened})`);
ok(lag >= 0 && lag < 40, `the open came ${lag}ms after the release, which reads as a delay`);
console.log(`tap opened ${opened} in ${lag}ms after release`);

// 2. scrolls at three speeds never open a card
for (const [label, dy, steps, ms] of [['slow', -220, 30, 1200], ['medium', -260, 12, 400], ['fast', -320, 4, 90]]) {
  await home();
  p = await bodyPoint();
  await drag(p.x, p.y, dy, steps, ms);
  await wait(600);              // let any momentum finish
  ok(await hash() === '#/', `a ${label} scroll opened ${await hash()}`);
  const scrolled = await page.evaluate(() => window.scrollY);
  ok(scrolled > 0, `the ${label} scroll did not actually scroll the page (scrollY ${scrolled})`);
  console.log(`${label} scroll: page moved to ${scrolled}px, card did not open`);
}

// 3. a tap during the coast after a flick opens nothing
await home();
p = await bodyPoint();
await drag(p.x, p.y, -300, 4, 80);
await touch('touchStart', p.x, p.y + 200);
await touch('touchEnd', p.x, p.y + 200);
await wait(600);
ok(await hash() === '#/', `a tap while the page was still coasting opened ${await hash()}`);

// 4. a tap on the card's own button belongs to the button
await home();
const btn = await page.evaluate(() => {
  const b = document.querySelector('.tcard .tact');
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
await wait(400);   // let the scroll settle past the coast window before the tap
await page.touchscreen.tap(btn.x, btn.y);
await wait(400);
ok(await hash() === '#/', `a tap on the card's own button opened ${await hash()}`);
const pressed = await page.evaluate(() => document.querySelector('.tcard .tact').getAttribute('aria-pressed'));
ok(pressed === 'true', `the card's button did not take the tap (aria-pressed=${pressed})`);

// 5. the keyboard still opens the card
await home();
await page.evaluate(() => document.querySelector('.tcard .tcard-name').focus());
await page.keyboard.press('Enter');
await wait(500);
ok(/^#\/(t|c)\//.test(await hash()), `the keyboard did not open the tool (hash is ${await hash()})`);

console.log(problems.length ? 'SINGLE-TAP-FAIL\n' + JSON.stringify(problems, null, 1) : 'SINGLE-TAP-PASS one tap opens on release with no timer; slow, medium and fast scrolls and coasting taps never open a card; the card\'s own controls and the keyboard still work');
await browser.close();
process.exit(problems.length ? 1 : 0);
