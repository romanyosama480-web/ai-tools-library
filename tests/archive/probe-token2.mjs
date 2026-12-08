import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932 });
await p.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForSelector('.tcard .tact', { timeout: 45000 });
await new Promise((r) => setTimeout(r, 600));
const out = await p.evaluate(() => {
  const el = document.querySelector('.tcard .tact');
  const res = {};
  el.style.setProperty('background-color', 'rgb(7, 7, 7)', 'important');
  res.afterInlineImportant = getComputedStyle(el).backgroundColor;
  el.removeAttribute('style');
  // a fresh element inside the same card that only uses the token
  const probe = document.createElement('span');
  probe.style.background = 'var(--pf-tact-bg)';
  el.parentElement.appendChild(probe);
  res.probeWithToken = getComputedStyle(probe).backgroundColor;
  res.tokenOnButton = getComputedStyle(el).getPropertyValue('--pf-tact-bg').trim();
  probe.remove();
  return res;
});
console.log(JSON.stringify(out, null, 1));
const cdp = await p.target().createCDPSession();
await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.tcard .tact' });
const m = await cdp.send('CSS.getMatchedStylesForNode', { nodeId });
for (const r of m.matchedCSSRules || []) {
  const props = (r.rule.style.cssProperties || []).filter((x) => /background|color|border/.test(x.name)).map((x) => `${x.name}:${x.value}${x.important ? ' !important' : ''}`);
  if (props.length) console.log(r.rule.selectorList.text.slice(0, 90) + ' => ' + props.join('; ').slice(0, 200));
}
await b.close();
