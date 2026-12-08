// Batch 5: the tool page's own actions.
//   node tests/toolpage.mjs <origin>
import puppeteer from 'puppeteer-core';
const ORIGIN = process.argv[2] || 'http://localhost:4456';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const ok = (c, m) => { if (!c) problems.push(m); };
const heads = () => p.evaluate(() => [...document.querySelectorAll('h1,h2,h3')].map((e) => e.textContent.trim()).filter(Boolean));
const acts = () => p.evaluate(() => [...document.querySelectorAll('.pf-acts button')].map((e) => e.textContent.trim()));

await p.goto(ORIGIN + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForSelector('.tcard', { timeout: 60000 });
await wait(800);

// 1. tapping a card opens that tool's own page
const cardName = await p.evaluate(() => { const e = document.querySelector('.tcard .tcard-name'); return e ? e.textContent.trim() : null; });
await p.evaluate(() => { const e = document.querySelector('.tcard .tcard-name'); e.click(); });
await p.waitForSelector('.pf-acts', { timeout: 20000 });
await wait(200);
const hash = await p.evaluate(() => location.hash);
ok(/^#\/t\/\d+/.test(hash), `tapping a card did not open a tool page (${hash})`);
const h = await heads();
ok(h.some((x) => x === cardName || x.includes(cardName)), `the tool page heading does not name ${cardName}: ${JSON.stringify(h.slice(0, 4))}`);
console.log(`card "${cardName}" -> ${hash}, heading ${JSON.stringify(h[0])}`);

// 2. every outbound link is a real https link
const links = await p.evaluate(() => [...document.querySelectorAll('a[href^="http"]')].map((a) => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel') || '', target: a.getAttribute('target') || '' })));
const bad = links.filter((l) => !/^https:\/\/[^/\s]+\./.test(l.href) || l.href === '#');
ok(links.length > 0, 'the tool page carries no outbound link at all');
ok(bad.length === 0, `bad outbound links: ${JSON.stringify(bad.slice(0, 3))}`);
const official = await p.evaluate(() => { const a = [...document.querySelectorAll('a[href^="http"]')].find((x) => /الموقع الرسمي|Official site/.test(x.textContent)); return a ? a.getAttribute('href') : null; });
ok(!!official, 'no "official site" link on the tool page');
console.log(`outbound links: ${links.length}, official site ${official}`);

// 3. add to my list, then find it there
const before = await acts();
const addLabel = before.find((x) => /قائمتي|my list/.test(x));
await p.evaluate(() => { const btn = [...document.querySelectorAll('.pf-acts button')].find((x) => /قائمتي|my list/.test(x.textContent)); if (btn) btn.click(); });
await wait(500);
const after = await acts();
ok(!!addLabel && /★/.test(after.find((x) => /قائمتي|my list/.test(x)) || ''), `the add-to-list button did not change state (${JSON.stringify(before)} -> ${JSON.stringify(after)})`);
console.log(`add to list: "${addLabel}" -> "${after.find((x) => /قائمتي|my list/.test(x))}"`);
await p.goto(ORIGIN + '/#/mine', { waitUntil: 'domcontentloaded' });
await p.waitForFunction((n) => (document.body.innerText || '').includes(n), { timeout: 20000 }, cardName).catch(() => {});
await wait(200);
const mineHas = await p.evaluate((n) => (document.body.innerText || '').includes(n), cardName);
ok(mineHas, `"${cardName}" is not in my list after adding it`);
console.log(`my list contains "${cardName}": ${mineHas}`);

// 4. compare button changes state too
await p.goto(ORIGIN + '/#/t/' + hash.split('/').pop(), { waitUntil: 'domcontentloaded' });
await p.waitForSelector('.pf-acts', { timeout: 20000 });
await wait(200);
const beforeC = await acts();
await p.evaluate(() => { const btn = [...document.querySelectorAll('.pf-acts button')].find((x) => /قارن|Compare/.test(x.textContent)); if (btn) btn.click(); });
await wait(500);
const afterC = await acts();
ok(JSON.stringify(beforeC) !== JSON.stringify(afterC), `the compare button did not change state (${JSON.stringify(beforeC)})`);
console.log(`compare: ${JSON.stringify(beforeC)} -> ${JSON.stringify(afterC)}`);

// 5. the choice survives a reload
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForSelector('.pf-acts', { timeout: 20000 });
await wait(200);
const reloaded = await acts();
ok(reloaded.some((x) => /في المقارنة|In compare/.test(x)) && reloaded.some((x) => /★/.test(x)), `the list and compare choices did not survive a reload (${JSON.stringify(reloaded)})`);
console.log(`after reload: ${JSON.stringify(reloaded)}`);

// 6. a related-tool chip leads to another tool page
let chip = await p.evaluate(() => { const a = document.querySelector('.pf-chip'); return a ? { name: a.textContent.trim(), href: a.getAttribute('href') } : null; });
if (!chip) {
  await p.goto(ORIGIN + '/#/t/30', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.pf-acts', { timeout: 20000 });
  await wait(300);
  chip = await p.evaluate(() => { const a = document.querySelector('.pf-chip'); return a ? { name: a.textContent.trim(), href: a.getAttribute('href') } : null; });
  console.log('first card had no related chips; using the GitHub Copilot page instead');
}
if (chip) {
  await p.evaluate(() => document.querySelector('.pf-chip').click());
  await wait(900);
  const h2 = await heads();
  const newHash = await p.evaluate(() => location.hash);
  ok(newHash !== hash && h2.some((x) => x.includes(chip.name)), `the related chip "${chip.name}" did not open its tool (${newHash}, ${JSON.stringify(h2.slice(0, 3))})`);
  console.log(`chip "${chip.name}" -> ${newHash}, heading ${JSON.stringify(h2[0])}`);
} else {
  problems.push('no related-tool chip on this page to test');
}

console.log(problems.length ? 'TOOLPAGE-FAIL\n' + JSON.stringify(problems, null, 1) : 'TOOLPAGE-PASS card link, official links, add to list, compare, persistence and related chips all work');
await b.close();
process.exit(problems.length ? 1 : 0);
