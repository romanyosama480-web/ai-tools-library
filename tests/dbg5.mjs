import puppeteer from 'puppeteer-core';
const [,,origin]=process.argv;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
await p.goto(origin+'/#/settings',{waitUntil:'load'});
await new Promise(r=>setTimeout(r,6000));
const out=await p.evaluate(()=>({radios:document.querySelectorAll('[role="radio"]').length,
  theme:document.documentElement.getAttribute('data-theme'),
  text:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,300)}));
console.log(JSON.stringify(out,null,1));
await b.close();
