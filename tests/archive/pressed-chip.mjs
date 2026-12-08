// The ink of a pressed control, measured the same way the sweep measures: every element with
// aria-pressed="true" on the routes that carry them, in both ways a visitor can be in dark.
//   node tests/pressed-chip.mjs <origin> <light|dark>   -> exit 1 if any is under the floor
import puppeteer from 'puppeteer-core';
const [,,ORIGIN,MODE='dark']=process.argv;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:MODE}]);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const measure=()=>p.evaluate(()=>{
  const parse=c=>{const s=c||'';const m=s.match(/[\d.]+/g);if(!m)return null;let v=m.map(Number);
    if(/^color\(/i.test(s))v=v.map(x=>x*255);else if(s.includes('%'))v=v.map(x=>(x/100)*255);return v;};
  const chan=v=>{const c=v/255;return c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4);};
  const lum=([r,g,b])=>0.2126*chan(r)+0.7152*chan(g)+0.0722*chan(b);
  const bgOf=el=>{let n=el;while(n&&n!==document.documentElement){const c=parse(getComputedStyle(n).backgroundColor);
    if(c&&(c.length===3||c[3]>0.4))return c.slice(0,3);n=n.parentElement;}
    return parse(getComputedStyle(document.body).backgroundColor)||[255,255,255];};
  const out=[];
  for(const el of document.querySelectorAll('[aria-pressed="true"]')){
    const text=(el.textContent||'').trim(); if(!text) continue;
    const r=el.getBoundingClientRect(); if(r.width<4||r.height<4) continue;
    const cs=getComputedStyle(el);
    const fg=parse(cs.color), bg=bgOf(el); if(!fg) continue;
    const la=lum(fg.slice(0,3)), lb=lum(bg);
    const ratio=(Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05);
    const size=parseFloat(cs.fontSize), bold=Number(cs.fontWeight)>=600;
    const need=size>=24||(size>=18.66&&bold)?3:4.5;
    out.push({text:text.slice(0,24),fg:`rgb(${fg.slice(0,3).join(',')})`,bg:`rgb(${bg.join(',')})`,ratio:ratio.toFixed(2),need});
  }
  return out;
});
let fails=0;
for(const variant of ['auto','forced']){
  for(const route of ['#/settings','#/t/1']){
    await p.goto(ORIGIN+'/'+route,{waitUntil:'domcontentloaded',timeout:60000});
    if(variant==='forced'){await p.evaluate(t=>localStorage.setItem('eai-theme',t),MODE);await p.reload({waitUntil:'domcontentloaded',timeout:60000});}
    for(let i=0;i<40;i++){const n=await p.evaluate(()=>(document.body.innerText||'').trim().length);if(n>400)break;await wait(250);}
    await wait(600);
    const rows=await measure();
    for(const x of rows){
      const bad=Number(x.ratio)<x.need; if(bad) fails++;
      console.log(`${route} (${MODE}/${variant}) ${bad?'FAIL':'ok  '} ${x.ratio}:1 (needs ${x.need}) "${x.text}" ${x.fg} on ${x.bg}`);
    }
    if(!rows.length) console.log(`${route} (${MODE}/${variant}) no pressed control rendered`);
  }
}
console.log(fails===0?`PRESSED-CHIP-PASS nothing pressed under the floor in ${MODE}`:`PRESSED-CHIP ${fails} pressed controls under the floor in ${MODE}`);
await b.close();
process.exit(fails===0?0:1);
