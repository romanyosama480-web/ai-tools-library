import puppeteer from 'puppeteer-core';
const [,,origin,mode]=process.argv;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await p.goto(origin+'/#/settings',{waitUntil:'load'}); await wait(3500);
if(mode!=='auto'){
  await p.evaluate(m=>{const b=[...document.querySelectorAll('button.file-button')].find(x=>new RegExp(m==='dark'?'غامق دايمًا':'فاتح دايمًا').test(x.textContent||''));if(b)b.click();},mode);
  await wait(1000);
}
await p.goto(origin+'/#/t/1',{waitUntil:'load'}); await wait(3500);
const out=await p.evaluate(()=>{
  const parse=c=>{const s=c||'';const m=s.match(/[\d.]+/g);if(!m)return null;let v=m.map(Number);
    if(/^color\(/i.test(s))v=v.map(x=>x*255);return v;};
  const ch=v=>{const c=v/255;return c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4);};
  const L=a=>0.2126*ch(a[0])+0.7152*ch(a[1])+0.0722*ch(a[2]);
  const bgOf=el=>{const layers=[];let n=el;while(n){const c=getComputedStyle(n).backgroundColor;
      if(c&&c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')layers.push(c);n=n.parentElement;}
    let base=[255,255,255];
    for(const c of layers.reverse()){const v=parse(c);const a=v.length>3?v[3]:1;
      base=[v[0]*a+base[0]*(1-a),v[1]*a+base[1]*(1-a),v[2]*a+base[2]*(1-a)];}
    return base;};
  const one=sel=>{const el=document.querySelector(sel);if(!el)return null;const fg=parse(getComputedStyle(el).color).slice(0,3);
    const bg=bgOf(el);const la=L(fg),lb=L(bg);
    return {t:(el.textContent||'').trim().slice(0,18),fg:`rgb(${fg.join(',')})`,bg:`rgb(${bg.map(x=>Math.round(x)).join(',')})`,
      ratio:+(((Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05)).toFixed(2))};};
  return {theme:document.documentElement.getAttribute('data-theme'),label:one('.file-group-label'),chip:one('.file-button[aria-pressed="true"]')};
});
console.log(JSON.stringify(out));
await b.close();
