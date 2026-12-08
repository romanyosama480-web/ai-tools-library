import puppeteer from 'puppeteer-core';
const [,,origin]=process.argv;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
await p.goto(origin+'/#/t/1',{waitUntil:'load'});
await new Promise(r=>setTimeout(r,4000));
const out=await p.evaluate(()=>({txt:(document.body.innerText||'').length,hash:location.hash,
  labels:document.querySelectorAll('.file-group-label').length,
  pressed:document.querySelectorAll('.file-button[aria-pressed="true"]').length,
  meta:document.querySelectorAll('.lib-meta a').length,
  det:document.querySelectorAll('.pf-det a').length,
  gate:document.querySelectorAll('.gate-soon').length,
  theme:document.documentElement.getAttribute('data-theme')}));
console.log(JSON.stringify(out));
await b.close();
