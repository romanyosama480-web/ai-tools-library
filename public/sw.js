/* EAI World service worker.
   Two jobs: open the site when the network is gone, and never let a request hang.
   - The shell and the built assets are cached at install, so a reload with no connection
     still paints the app instead of the browser's error page.
   - Navigations try the network first with a short deadline, so a weak connection falls
     back to the saved copy instead of waiting.
   - API calls are never cached and never hang: offline they answer at once with a clear
     error the app turns into an Arabic message.
   The list below is written by scripts/sw-build.mjs after every build. */

const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;

const SHELL = 'eai-shell-' + VERSION;
const RUNTIME = 'eai-runtime-' + VERSION;
const NAV_TIMEOUT = 3500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      // One bad file must not abort the whole install; the rest still gets cached.
      await Promise.all(
        PRECACHE.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith('eai-') && n !== SHELL && n !== RUNTIME)
          .map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

const offlinePage = (request) => {
  // The one page a visitor sees when nothing is cached: it follows the language the browser
  // asked for, because the app itself cannot run here.
  const wantsArabic = !/^en/i.test(String((request && request.headers.get('accept-language')) || 'ar'));
  const t = wantsArabic
    ? {
        lang: 'ar',
        dir: 'rtl',
        title: 'الصفحة دي مش محفوظة على الجهاز',
        body: 'مفيش اتصال بالإنترنت، والصفحة دي ما اتفتحتش قبل كده عشان تتخزن. لو فتحتها قبل كده هتلاقيها شغالة من غير نت، وإلا محتاج اتصال.',
        again: 'حاول تاني',
        doc: 'EAI World — مفيش اتصال',
      }
    : {
        lang: 'en',
        dir: 'ltr',
        title: 'This page is not saved on this device',
        body: 'There is no internet connection, and this page has not been opened here before, so there is no saved copy. Pages you have opened before still work offline; anything else needs a connection.',
        again: 'Try again',
        doc: 'EAI World — offline',
      };
  return new Response(
    `<!doctype html><html lang="${t.lang}" dir="${t.dir}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.doc}</title>
<style>
  html,body{margin:0;height:100%;background:#f6f1ea;color:#2b211a;font-family:system-ui,"Segoe UI",Tahoma,sans-serif}
  .w{max-width:520px;margin:0 auto;padding:14vh 24px;text-align:center}
  .m{font-weight:800;letter-spacing:.12em;font-size:13px;color:#8a6f58}
  h1{font-size:24px;margin:18px 0 10px}
  p{line-height:1.9;color:#4a3c31;margin:0 0 22px}
  button{font:inherit;padding:12px 22px;border-radius:999px;border:0;background:#2b211a;color:#fff;cursor:pointer}
</style></head><body><div class="w">
<div class="m">EAI WORLD</div>
<h1>${t.title}</h1>
<p>${t.body}</p>
<button onclick="location.reload()">${t.again}</button>
</div></body></html>`,
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );
};

const offlineApi = () =>
  new Response(JSON.stringify({ ok: false, error: 'offline' }), {
    status: 503,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-eai-offline': '1' },
  });

const fetchWithDeadline = async (request, ms) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(request, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
};

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // API: live only. Offline it answers immediately instead of hanging the screen.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request).catch(offlineApi));
    return;
  }

  // Fonts and any other cross-origin asset: cache after the first success.
  if (url.origin !== self.location.origin) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        try {
          const res = await fetch(request);
          if (res && (res.ok || res.type === 'opaque')) {
            const cache = await caches.open(RUNTIME);
            cache.put(request, res.clone()).catch(() => undefined);
          }
          return res;
        } catch {
          return new Response('', { status: 504 });
        }
      })(),
    );
    return;
  }

  // The catalogue files change with a deploy: serve the saved copy at once, refresh behind it.
  if (url.pathname === '/tools.json' || url.pathname === '/categories.json') {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        const network = fetch(request)
          .then(async (res) => {
            if (res && res.ok) {
              const cache = await caches.open(SHELL);
              cache.put(request, res.clone()).catch(() => undefined);
            }
            return res;
          })
          .catch(() => null);
        return cached || (await network) || new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
      })(),
    );
    return;
  }

  // A page load: the network gets a short deadline, then the saved shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetchWithDeadline(request, NAV_TIMEOUT);
          if (res && res.ok) {
            const cache = await caches.open(SHELL);
            cache.put('/index.html', res.clone()).catch(() => undefined);
            return res;
          }
          throw new Error('bad-status');
        } catch {
          const cache = await caches.open(SHELL);
          const saved = (await cache.match('/index.html')) || (await caches.match('/index.html')) || (await caches.match('/'));
          return saved || offlinePage(request);
        }
      })(),
    );
    return;
  }

  // Everything else built into the app: cache first, then network.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const res = await fetch(request);
        if (res && res.ok) {
          const cache = await caches.open(SHELL);
          cache.put(request, res.clone()).catch(() => undefined);
        }
        return res;
      } catch {
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});
