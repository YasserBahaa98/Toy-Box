// Two rules, so the installed app is never stuck on an old version and still works offline:
//  * pages, manifest: ask the network first (skipping the HTTP cache), fall back to the saved copy
//  * /assets/ files: their names change whenever their content does, so a saved copy is always right
// Games are saved as they are opened, not all up front, so 30 games don't mean a big first download.
const CACHE = 'toy-box-v1', MAX_FILES = 400, NET_TIMEOUT = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function save(req, res) {
  if (!res.ok) return;
  const c = await caches.open(CACHE);
  await c.put(req, res);
  const keys = await c.keys();
  // oldest first; leftovers of earlier versions drop off the end
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((k) => c.delete(k)));
}

async function fresh(e) {
  const url = e.request.url.split(/[?#]/)[0];
  const saved = await (await caches.open(CACHE)).match(url);
  const net = fetch(url, { cache: 'no-cache' }).then((res) => { e.waitUntil(save(url, res.clone())); return res; });
  if (!saved) return net;
  // very slow connection: open the saved copy rather than keep a small child waiting
  net.catch(() => {});
  return Promise.race([net.catch(() => saved), new Promise((r) => setTimeout(() => r(saved), NET_TIMEOUT))]);
}

async function fixed(e) {
  const saved = await (await caches.open(CACHE)).match(e.request.url);
  if (saved) return saved;
  const res = await fetch(e.request);
  e.waitUntil(save(e.request.url, res.clone()));
  return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(url.pathname.includes('/assets/') ? fixed(e) : fresh(e));
});
