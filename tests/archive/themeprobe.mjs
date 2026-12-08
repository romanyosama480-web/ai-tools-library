import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('https://eai-world.pages.dev/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise(r => setTimeout(r, 2000));
const out = await p.evaluate(async () => {
  const url = 'https://firestore.googleapis.com/v1/projects/eai-world-82750/databases/(default)/documents/meta/theme?key=AIzaSyD1PA89REKplwiAPcocnjEKKmmjbaC2Euo';
  try {
    const r = await fetch(url);
    const j = await r.json();
    const f = j.fields || {};
    const tok = f.tokens && f.tokens.mapValue && f.tokens.mapValue.fields || {};
    const pick = (k) => { const v = tok[k]; return v && v.mapValue ? JSON.stringify(v.mapValue.fields) : null; };
    const shape = f.shape && f.shape.mapValue && f.shape.mapValue.fields || {};
    return { status: r.status, logo4: pick('logo4'), logo1: pick('logo1'), brand: pick('brand'), bg: pick('bg'), shapeKeys: Object.keys(shape).slice(0, 60) };
  } catch (e) { return { err: String(e).slice(0, 200) }; }
});
console.log(JSON.stringify(out, null, 1));
await b.close();
