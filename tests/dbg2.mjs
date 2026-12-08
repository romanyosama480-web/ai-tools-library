import puppeteer from 'puppeteer-core';
const [,,origin]=process.argv;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);
await p.goto(origin+'/#/settings',{waitUntil:'load'});
await new Promise(r=>setTimeout(r,4000));
const out=await p.evaluate(()=>{
  const els=[...document.querySelectorAll('[aria-pressed="true"]')];
  return {theme:document.documentElement.getAttribute('data-theme'),count:els.length,
    first:els[0]?{tag:els[0].tagName,cls:els[0].className,color:getComputedStyle(els[0]).color,bg:getComputedStyle(els[0]).backgroundColor,text:els[0].textContent.trim().slice(0,20)}:null};
});
console.log(JSON.stringify(out,null,1));
await b.close();
