// Before/after capture + measurement for one build, one theme.
//   node tests/shots.mjs <origin> <light|dark> <tag>
// Backgrounds are composited through every ancestor (alpha and color(srgb ...) included)
// before the ratio is taken, so a tinted badge is measured against what actually paints.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'fs';
const [,,origin,theme,tag]=process.argv;
mkdirSync('/downloads/shots',{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
const routes=['#/settings','#/signin','#/t/1'];
const sels=['.file-button[aria-pressed="true"]','.gate-soon','.lib-meta a','.file-group-label'];
for(const r of routes){
  await p.goto(origin+'/'+r,{waitUntil:'load'});
  await p.evaluate(t=>{localStorage.setItem('eai-theme',t);document.documentElement.setAttribute('data-theme',t);},theme);
  await p.reload({waitUntil:'load'});
  await new Promise(r=>setTimeout(r,4000));
  await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  for(const sel of sels){
    const el=await p.$(sel); if(!el) continue;
    const info=await el.evaluate(n=>{
      const layers=[];let q=n;
      while(q){const c=getComputedStyle(q).backgroundColor;if(c&&c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')layers.push(c);q=q.parentElement;}
      const r=n.getBoundingClientRect();
      return {text:(n.textContent||'').trim().slice(0,40),color:getComputedStyle(n).color,layers,
        box:{x:r.x,y:r.y,w:r.width,h:r.height}};});
    const parseC=c=>{const m=(c.match(/[\d.]+/g)||[]).map(Number);
      if(c.startsWith('color(')) return [m[0]*255,m[1]*255,m[2]*255,m.length>3?m[3]:1];
      return [m[0]||0,m[1]||0,m[2]||0,m.length>3?m[3]:1];};
    const ch=v=>{const c=v/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;};
    const L=a=>0.2126*ch(a[0])+0.7152*ch(a[1])+0.0722*ch(a[2]);
    let base=[255,255,255];
    for(const c of [...info.layers].reverse()){const [r,g,b,a]=parseC(c);
      base=[r*a+base[0]*(1-a), g*a+base[1]*(1-a), b*a+base[2]*(1-a)];}
    const fg=parseC(info.color).slice(0,3);
    const la=L(fg),lb=L(base);
    const ratio=((Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05)).toFixed(2);
    const bg=`rgb(${base.map(v=>Math.round(v)).join(', ')})`;
    const name=sel.replace(/[^a-z0-9]+/gi,'_');
    const clip={x:Math.max(0,info.box.x-14),y:Math.max(0,info.box.y-14),width:Math.min(700,info.box.w+28),height:Math.min(300,info.box.h+28)};
    if(clip.width>4&&clip.height>4) await p.screenshot({path:`/downloads/shots/${tag}-${theme}-${name}.png`,clip});
    console.log([tag,theme,r,sel,JSON.stringify(info.text),info.color,'on',bg,'=',ratio].join(' | '));
  }
}
await b.close();
