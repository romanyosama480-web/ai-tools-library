import puppeteer from 'puppeteer-core';
const mark = (size, bg, fill4) => `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;padding:0;background:${bg};width:${size}px;height:${size}px}
  svg{display:block;width:${size}px;height:${size}px}
</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 78 78">
  <g transform="rotate(45 39 39)">
    <rect x="12" y="12" width="24" height="24" rx="7" fill="#111113"/>
    <rect x="42" y="12" width="24" height="24" rx="7" fill="#111113"/>
    <rect x="12" y="42" width="24" height="24" rx="7" fill="#111113"/>
    <rect x="42" y="42" width="24" height="24" rx="7" fill="${fill4}"/>
  </g></svg>`;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
for (const [path, size, bg] of [['/tmp/mirror/public/favicon-32.png', 32, 'transparent'], ['/tmp/mirror/public/apple-touch-icon.png', 180, '#F7F7F5']]) {
  await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await p.setContent(mark(size, bg, '#173A28'), { waitUntil: 'load' });
  await p.screenshot({ path, omitBackground: bg === 'transparent' });
  console.log('wrote', path, size);
}
await b.close();
