import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage(); await p.setViewport({width:1280,height:900});
await p.evaluateOnNewDocument(() => localStorage.setItem('eai.lang','en'));
for (const r of ['', 'explore','t/1','models']) {
 await p.goto('http://localhost:4173/#/'+r,{waitUntil:'networkidle2'}); await new Promise(x=>setTimeout(x,800));
 console.log(r, (await p.evaluate(()=>document.body.innerText)).replace(/\s+/g,' ').slice(0,300));
}
await p.screenshot({path:'/downloads/peek.png'});
await b.close();
