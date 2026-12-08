import { chromium } from 'playwright';
const url=process.argv[2], tag=process.argv[3];
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:900}});
for (const theme of ['light','dark']) {
  await p.goto(url+'/#/t/1',{waitUntil:'load'});
  await p.evaluate(t=>{localStorage.setItem('eai-theme',t);document.documentElement.setAttribute('data-theme',t);},theme);
  await p.waitForTimeout(2200);
  const el=await p.$('.file-group-label');
  if(!el){console.log(theme,'no label');continue;}
  const info=await el.evaluate(n=>{const cs=getComputedStyle(n);let p=n,bg='rgba(0, 0, 0, 0)';while(p){const c=getComputedStyle(p).backgroundColor;if(c&&c!=='rgba(0, 0, 0, 0)'){bg=c;break;}p=p.parentElement;}return{text:n.textContent.trim(),color:cs.color,bg,size:cs.fontSize};});
  const r=(c)=>{const m=c.match(/\d+(\.\d+)?/g).map(Number);return m.slice(0,3);};
  const ch=v=>{const c=v/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;};
  const L=(a)=>0.2126*ch(a[0])+0.7152*ch(a[1])+0.0722*ch(a[2]);
  const A=r(info.color),B=r(info.bg);const la=L(A),lb=L(B);
  const ratio=((Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05)).toFixed(2);
  console.log(theme, JSON.stringify({...info,ratio}));
  await (await el.evaluateHandle(n=>n.closest('.file-group')||n.parentElement)).asElement().screenshot({path:`/downloads/gl-${tag}-${theme}.png`});
}
await b.close();
