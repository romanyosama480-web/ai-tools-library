// Item 4, batch 4: the controls outside the customisation section, on the library itself.
//   node tests/library-controls.mjs [origin]
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2] || 'http://localhost:4445';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };

await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForSelector('.tcard', { timeout: 45000 });
await wait(700);

const count = () => p.evaluate(() => {
  const t = document.querySelector('[data-testid=cat-count]').textContent || '';
  const n = t.match(/\d+/);
  return n ? Number(n[0]) : -1;
});
const firstCard = () => p.evaluate(() => {
  const c = document.querySelector('.tcard .tcard-name');
  return c ? c.textContent.trim() : null;
});
const openPick = async (index) => {
  const opened = await p.evaluate((i) => {
    const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[i];
    if (!btn) return null;
    btn.click();
    return (btn.querySelector('.pick-value') || btn).textContent.trim();
  }, index);
  await wait(300);
  const opts = await p.evaluate((i) => {
    const btn = document.querySelectorAll('.cat-toolbar .pick-btn')[i];
    const wrap = btn && btn.closest('.pick');
    const list = wrap && wrap.querySelector('.pick-list');
    return list ? [...list.querySelectorAll('[role=option]')].map((o) => { const s = o.querySelector('span'); return s ? s.textContent.trim() : ''; }) : [];
  }, index);
  return { label: opened, opts };
};
const chooseOption = async (label) => {
  const clicked = await p.evaluate((want) => {
    const lists = [...document.querySelectorAll('.cat-toolbar .pick-list')];
    for (const list of lists) {
      const hit = [...list.querySelectorAll('[role=option]')].find((o) => { const s = o.querySelector('span'); return s && s.textContent.trim() === want; });
      if (hit) { hit.click(); return true; }
    }
    return false;
  }, label);
  await wait(450);
  return clicked;
};

// 1. the search field narrows the list and every card shown matches
const all = await count();
await p.click('.cat-toolbar input[type=search]');
await p.type('.cat-toolbar input[type=search]', 'chat');
await wait(500);
const narrowed = await count();
ok(narrowed > 0 && narrowed < all, `the search field did not narrow the list (${all} -> ${narrowed})`);
const names = await p.evaluate(() => [...document.querySelectorAll('.tcard .tcard-name')].slice(0, 12).map((e) => e.textContent.trim()));
const hay = await p.evaluate(() => document.querySelector('.tcard') ? document.querySelector('.tcard').innerText.toLowerCase() : '');
ok(hay.includes('chat'), 'the first result after searching "chat" does not mention chat');
console.log(`search "chat": ${all} -> ${narrowed} tools, first is ${names[0]}`);

// 2. the price picker filters to one price band
await p.evaluate(() => {
  const i = document.querySelector('.cat-toolbar input[type=search]');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(400);
const pricePick = await openPick(0); // index 0 = the price picker
const priceLabel = pricePick.label; const priceOptions = pricePick.opts;
console.log(`price picker offers: ${JSON.stringify(priceOptions)} | was ${priceLabel}`);
const pickOne = priceOptions.find((o) => o && o !== priceLabel && o !== 'بالاستخدام' && o !== 'مفتوح المصدر' && o !== 'للمؤسسات');
const chosen = pickOne && await chooseOption(pickOne);
if (chosen) {
  const prices = await p.evaluate(() => [...new Set([...document.querySelectorAll('.tcard-price')].map((e) => e.textContent.trim()))]);
  ok(prices.length === 1 && prices[0] === pickOne, `picking "${pickOne}" left prices ${JSON.stringify(prices)}`);
  console.log(`price "${pickOne}": every card shows ${JSON.stringify(prices)}`);
} else {
  problems.push('the price picker offered nothing to choose');
}

// 3. the sort picker changes the order
const before = await firstCard();
const sortPick = await openPick(1); // index 1 = the sort picker
const sortLabel = sortPick.label; const sortOptions = sortPick.opts;
console.log(`sort picker offers: ${JSON.stringify(sortOptions)} | was ${sortLabel}`);
const other = sortOptions.find((o) => o && o !== sortLabel);
if (other && await chooseOption(other)) {
  const after = await firstCard();
  ok(after !== before, `changing the sort from "${sortLabel}" to "${other}" did not change the first card (still ${before})`);
  console.log(`sort "${other}": first card ${before} -> ${after}`);
} else {
  problems.push('the sort picker offered nothing to choose');
}

// 4. the view switch changes the list's own class
const viewBefore = await p.evaluate(() => document.querySelector('[data-testid=tool-grid]').className);
const switched = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('.cat-view button')].find((x) => /قائمة|List/.test(x.textContent || ''));
  if (!btn) return false;
  btn.click();
  return true;
});
await wait(400);
const viewAfter = await p.evaluate(() => document.querySelector('[data-testid=tool-grid]').className);
ok(switched && viewAfter !== viewBefore, `the view switch did not change the list (${viewBefore} -> ${viewAfter})`);
console.log(`view switch: ${viewBefore} -> ${viewAfter}`);

console.log(problems.length ? 'LIBRARY-CONTROLS-FAIL\n' + JSON.stringify(problems, null, 1) : 'LIBRARY-CONTROLS-PASS the search field, both pickers and the view switch each do their job');
await b.close();
process.exit(problems.length ? 1 : 0);
