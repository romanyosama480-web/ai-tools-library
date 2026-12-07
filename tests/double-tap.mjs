// Item 6: a double tap on a card body opens the tool; one tap does nothing; a scroll or a drag
// never opens anything; the card's own controls keep working; the keyboard path still works.
//   node tests/double-tap.mjs [origin]
import puppeteer from 'puppeteer-core';

const ORIGIN = process.argv[2] || 'http://localhost:4432';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

const hash = () => page.evaluate(() => window.location.hash || '/');
const home = async () => { await page.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.tcard', { timeout: 45000 }); await wait(500); };
// a point on the card's body: the description line, clear of every control
const bodyPoint = async () => page.evaluate(() => {
  const card = document.querySelector('.tcard');
  const d = card.querySelector('.tcard-desc') || card;
  const r = d.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(10, r.height / 2)) };
});

await home();
const start = await hash();

// 1. one tap does nothing
let p = await bodyPoint();
await page.mouse.click(p.x, p.y);
await wait(450);
ok(await hash() === start, `a single tap changed the page to ${await hash()}`);

// 2. two taps open the tool
await home();
p = await bodyPoint();
await page.mouse.click(p.x, p.y);
await wait(90);
await page.mouse.click(p.x, p.y);
await wait(600);
const afterDouble = await hash();
ok(afterDouble !== start && /^#\/(t|c)\//.test(afterDouble), `a double tap did not open the tool (hash is ${afterDouble})`);
console.log('double tap opened: ' + afterDouble);

// 3. a scroll that ends where it started still opens nothing
await home();
p = await bodyPoint();
for (let i = 0; i < 2; i += 1) {
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x, p.y - 60, { steps: 6 });
  await page.mouse.up();
  await wait(60);
}
await wait(500);
ok(await hash() === start, `dragging the card body opened ${await hash()}`);

// 4. two taps in a row on the card's own button only press the button
await home();
const btn = await page.evaluate(() => {
  const b = document.querySelector('.tcard .tact');
  const r = b.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
await page.mouse.click(btn.x, btn.y);
await wait(90);
await page.mouse.click(btn.x, btn.y);
await wait(500);
ok(await hash() === start, `two quick taps on the card's own button opened ${await hash()}`);
const pressed = await page.evaluate(() => document.querySelector('.tcard .tact').getAttribute('aria-pressed'));
ok(pressed === 'false', `two taps on the button left it pressed=${pressed}, it should have toggled back off`);

// 5. the keyboard still opens the card
await home();
await page.evaluate(() => document.querySelector('.tcard .tcard-name').focus());
await page.keyboard.press('Enter');
await wait(600);
const afterKey = await hash();
ok(/^#\/(t|c)\//.test(afterKey), `the keyboard did not open the tool (hash is ${afterKey})`);
console.log('keyboard opened: ' + afterKey);

console.log(problems.length ? 'DOUBLE-TAP-FAIL\n' + JSON.stringify(problems, null, 1) : 'DOUBLE-TAP-PASS one tap does nothing, two taps open, drags and inner controls are left alone, the keyboard works');
await browser.close();
process.exit(problems.length ? 1 : 0);
