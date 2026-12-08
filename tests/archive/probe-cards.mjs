import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 430, height: 932 });
await p.goto(process.argv[2] || 'http://localhost:4415/', { waitUntil: 'networkidle2', timeout: 60000 });
await p.waitForSelector('.tcard', { timeout: 60000 });
await new Promise((r) => setTimeout(r, 500));
console.log(JSON.stringify(await p.evaluate(() => {
  const cards = [...document.querySelectorAll('.tcard')];
  const first = cards[0];
  return {
    cards: cards.length,
    tact: document.querySelectorAll('.tact').length,
    pfbb: document.querySelectorAll('.pf-bb').length,
    pfbbInCard: document.querySelectorAll('.tcard .pf-bb').length,
    firstCardHtml: first ? first.innerHTML.replace(/\s+/g, ' ').slice(0, 420) : null,
  };
}), null, 1));
await b.close();
