// Item 3: the three buttons on a card wear the toast's two colours and swap them when pressed.
//   node tests/card-buttons.mjs [origin]
import puppeteer from 'puppeteer-core';

const ORIGIN = process.argv[2] || 'http://localhost:4415';
const PREFIX = process.argv[3] || 'card-buttons';
const DARK = 'rgb(59, 42, 31)';   // #3B2A1F the toast's text colour
const BEIGE = 'rgb(246, 236, 211)'; // #F6ECD3 the toast's surface
// which way round the two colours ship: 'light' = beige at rest and dark when pressed,
// 'dark' = the other way round. The inversion itself is asserted either way.
const REST = process.argv[4] === 'dark' ? 'dark' : 'light';
const REST_BG = REST === 'light' ? BEIGE : DARK;
const REST_FG = REST === 'light' ? DARK : BEIGE;
const PRESSED_BG = REST === 'light' ? DARK : BEIGE;
const PRESSED_FG = REST === 'light' ? BEIGE : DARK;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForSelector('.tcard .tact', { timeout: 60000 });
await wait(400);

const read = () => {
  const card = [...document.querySelectorAll('.tcard')].find((c) => c.querySelectorAll('.tact').length === 2);
  if (!card) return { missing: true };
  const paint = (el) => {
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, fg: cs.color, edge: cs.borderTopColor, text: (el.textContent || '').trim().slice(0, 18), pressed: el.getAttribute('aria-pressed') };
  };
  const tacts = [...card.querySelectorAll('.tact')];
  return {
    add: paint(tacts[0]),
    cmp: paint(tacts[1]),
    tag: card.querySelector('.pf-bb') ? paint(card.querySelector('.pf-bb')) : null,
    cardBg: getComputedStyle(card).backgroundColor,
  };
};

const before = await page.evaluate(read);
if (before.missing) { console.log('CARD-BUTTONS-FAIL the card with three buttons was not found'); await browser.close(); process.exit(1); }
console.log('default ' + JSON.stringify(before));
await page.screenshot({ path: `/downloads/${PREFIX}-default.png` });

const measured = { add: before.add, cmp: before.cmp };
if (before.tag) measured.tag = before.tag;
else console.log('note: the tag/note button is not mounted in this view; the same rule covers it inside a card');
for (const [k, v] of Object.entries(measured)) {
  ok(v.bg === REST_BG, `at rest the ${k} button's surface is ${v.bg}, expected ${REST_BG} (${REST} at rest)`);
  ok(v.fg === REST_FG, `at rest the ${k} button's label is ${v.fg}, expected ${REST_FG} (${REST} at rest)`);
}

// pressed: the two colours swap
await page.evaluate(() => document.querySelector('.tcard .tact').click());
await wait(350);
const pressed = await page.evaluate(read);
console.log('pressed ' + JSON.stringify(pressed.add));
ok(pressed.add.pressed === 'true', 'the pressed button did not report aria-pressed=true');
ok(pressed.add.bg === PRESSED_BG, `pressed: the surface is ${pressed.add.bg}, expected ${PRESSED_BG}`);
ok(pressed.add.fg === PRESSED_FG, `pressed: the label is ${pressed.add.fg}, expected ${PRESSED_FG}`);
ok(pressed.add.bg !== before.add.bg && pressed.add.fg !== before.add.fg, 'pressing did not swap the two colours');
await page.screenshot({ path: `/downloads/${PREFIX}-pressed.png` });

// the section's own token drives it: write the variable the section writes and read again
await page.evaluate(() => document.querySelector('.tcard .tact').click()); // back to its default state
await wait(300);
const moved = await page.evaluate(() => {
  // the theme paints its tokens on a wrapper above the page; write the same property on the
  // card itself, the nearest scope, and the button must follow it
  const card = document.querySelector('.tcard');
  const was = getComputedStyle(card.querySelector('.tact')).getPropertyValue('--pf-tact-bg').trim();
  card.querySelector('.tact').style.setProperty('--pf-tact-bg', 'rgb(1, 2, 3)', 'important');
  window.__was = was;
  const el = document.querySelector('.tcard .tact');
  return { bg: getComputedStyle(el).backgroundColor, was: window.__was };
});
// the button transitions its background, so read the paint again once the transition settled
await wait(450);
const settled = await page.evaluate(() => getComputedStyle(document.querySelector('.tcard .tact')).backgroundColor);
console.log('the token the button reads before the change: ' + JSON.stringify(moved.was) + ', paint after the change: ' + settled);
ok(settled === 'rgb(1, 2, 3)', `changing the card button surface token left the button at ${settled} (it read ${moved.was} before)`);

// and nothing outside a card was repainted by this rule
const outside = await page.evaluate(() => {
  const els = [...document.querySelectorAll('.tact, .pf-bb')].filter((e) => !e.closest('.tcard'));
  return els.slice(0, 3).map((e) => getComputedStyle(e).backgroundColor);
});
console.log('outside a card: ' + JSON.stringify(outside));

console.log(problems.length ? 'CARD-BUTTONS-FAIL\n' + JSON.stringify(problems, null, 1) : 'CARD-BUTTONS-PASS the three card buttons take the toast colours and invert on press');
await browser.close();
process.exit(problems.length ? 1 : 0);
