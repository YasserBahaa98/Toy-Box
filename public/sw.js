// Three rules, so the installed app is never stuck on an old version and still works without internet:
//  * pages, manifest: ask the network first (skipping the HTTP cache), fall back to the saved copy
//  * /assets/ files: their names change whenever their content does, so a saved copy is always right
//  * once the grid is quiet it sends { keep: [pages] }: every game is saved, and files no game uses any more are dropped
// Its own name: the normal edition lives on the same site, and neither may clean up the other's files.
const CACHE = 'game-box-blood-v1', NET_TIMEOUT = 1500;
const saved = async (url) => (await caches.open(CACHE)).match(url);
const plain = (url) => url.split(/[?#]/)[0];

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(page(new URL('./', location).href).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(caches.delete('toy-box-v1').then(() => self.clients.claim())));

async function save(url, res) { if (res.ok) await (await caches.open(CACHE)).put(url, res); }

// the files a page or stylesheet asks for
const uses = (text, base) => [...text.matchAll(/(?:src|href)="([^"]+)"|url\(["']?([^)"']+)/g)].map((m) => m[1] || m[2]).filter((u) => /assets\/|\.(png|svg|webmanifest)$/.test(u)).map((u) => new URL(u, base).href).filter((u) => u.startsWith(location.origin));

// save a page with everything it needs; returns the list of files
async function page(url) {
  const res = await fetch(url, { cache: 'no-cache' }); if (!res.ok) throw new Error(url);
  const files = new Set(), look = uses(await res.clone().text(), url);
  while (look.length) {
    const f = look.pop(); if (files.has(f)) continue; files.add(f);
    let r = await saved(f); if (!r) { r = await fetch(f); await save(f, r.clone()); }
    if (f.endsWith('.css')) look.push(...uses(await r.text(), f));
  }
  await save(url, res); // the page last: a saved page always has its files
  return files;
}

async function keep(pages) {
  const used = new Set();
  for (const p of pages) for (const f of await page(new URL(p, location).href)) used.add(f); // any failure stops here, before the cleaning
  const c = await caches.open(CACHE);
  for (const k of await c.keys()) if (k.url.includes('/assets/') && !used.has(k.url) && !/\.jpg$/.test(k.url)) await c.delete(k);
}
self.addEventListener('message', (e) => { if (Array.isArray(e.data?.keep)) e.waitUntil(keep(e.data.keep).catch(() => {})); });

async function fresh(e, net) {
  const old = await saved(plain(e.request.url));
  if (!old) {
    try { return await net; } catch (err) { if (e.request.mode !== 'navigate') throw err; return Response.redirect(new URL('./', location).href); } // never opened, no internet: back to the grid
  }
  // slow, broken or no connection: open the saved copy rather than keep a small child waiting
  return Promise.race([net.then((r) => (r.ok ? r : old), () => old), new Promise((r) => setTimeout(() => r(old), NET_TIMEOUT))]);
}

async function fixed(e) {
  const old = await saved(e.request.url); if (old) return old;
  const res = await fetch(e.request); e.waitUntil(save(e.request.url, res.clone())); return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.search === '?new') return; // the grid asks if there is a new version: straight to the network
  if (url.pathname.includes('/assets/')) { e.respondWith(fixed(e)); return; }
  const net = fetch(plain(e.request.url), { cache: 'no-cache' });
  e.waitUntil(net.then((r) => save(plain(e.request.url), r.clone())).catch(() => {})); // a late answer is still saved for next time
  e.respondWith(fresh(e, net.then((r) => r.clone())));
});
