// Opens every game in a real browser and fails if one is broken. Run by `npm run check` and before every deploy.
//   node scripts/check.mjs [game ids...] [--thumbs] [--shots DIR] [--classic]
// --classic plays with the plain JavaScript effects that browsers without Blood's WebAssembly get.
// For each game, at phone and tablet size: no errors, starts from its play button, home button reachable, buttons
// on screen, drawing work within budget. Games on shared/engine.js are also played to the end, twice, and must not win when nobody touches them.
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { availableParallelism } from 'node:os';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), thumbs = args.includes('--thumbs'), shotsAt = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--shots');
const all = readdirSync('games').filter((id) => existsSync(`games/${id}/index.html`)), ids = only.length ? only : all;
// The slowest phone we care about: OPPO A6, 720 x 1570 px, about 360 x 785 in page units.
const SCREENS = { phone: [785, 360], tablet: [1024, 768] };
const BUDGET = { calls: 130, tris: 120000 };
const SLOWDOWN = 4; // CPU throttle for the timing column (a guide, not a pass / fail rule: machines differ)

// count what each frame really draws, whatever the game is built with
const spy = () => {
  const s = (window.__draw = { calls: 0, tris: 0, maxCalls: 0, maxTris: 0, ms: [] });
  const P = WebGL2RenderingContext.prototype, wrap = (n, count) => { const f = P[n]; P[n] = function (...a) { s.calls++; if (a[0] === 4) s.tris += count(a) / 3; return f.apply(this, a); }; };
  wrap('drawElements', (a) => a[1]); wrap('drawArrays', (a) => a[2]); wrap('drawElementsInstanced', (a) => a[1] * a[4]); wrap('drawArraysInstanced', (a) => a[2] * a[3]);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { s.calls = s.tris = 0; const t0 = performance.now(); cb(t); if (!s.calls) return; s.ms.push(performance.now() - t0); s.maxCalls = Math.max(s.maxCalls, s.calls); s.maxTris = Math.max(s.maxTris, s.tris); });
};

// six seconds of clumsy but eager playing: random buttons, wild swipes, some long presses
const player = () => {
  window.__play = (sec) => {
    const g = __game.g, f = g.finger, any = () => Math.random() * 1.7 - 0.85, keys = __game.keys;
    for (let t = 0; t < sec && g.state !== 'won'; t += 1.5) {
      const key = keys[Math.floor(Math.random() * keys.length)], long = Math.random() < 0.6;
      if (key === 'drag') Object.assign(f, { on: true, x: any(), y: any() });
      __game.down(key);
      for (let k = 0; k < (long ? 7 : 3); k++) { if (f.on) { f.x = Math.max(-0.95, Math.min(0.95, f.x + any() * 0.4)); f.y = Math.max(-0.95, Math.min(0.95, f.y + any() * 0.4)); } __game.advance(0.17); }
      f.on = false; __game.up(key); __game.advance(long ? 0.3 : 1);
    }
    return g.state;
  };
};

const PORT = Number(process.env.PORT ?? 4199); // set PORT to run two checks side by side
const server = await preview({ preview: { port: PORT, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
const base = `http://127.0.0.1:${PORT}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const classic = args.includes('--classic'), problems = [], rows = Object.fromEntries(ids.map((id) => [id, { game: id }]));
const bad = (where, what) => { problems.push(`${where}: ${what}`); };

// the built effects core must belong to the Blood source next to it
const source = createHash('sha256').update(readFileSync('blood/spark/spark.blood', 'utf8').replaceAll('\r\n', '\n')).digest('hex');
if (!readFileSync('shared/spark.wasm.js', 'utf8').includes(source)) bad('blood', 'shared/spark.wasm.js is older than blood/spark/spark.blood: run `npm run blood`');

async function open(path, [width, height], where, opts = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: shotsAt ? 1 : 0.5, hasTouch: true, isMobile: true, serviceWorkers: 'block', ...opts });
  page.on('pageerror', (e) => bad(where, e.stack?.split('\n').slice(0, 3).join(' ') || e.message));
  page.on('console', (m) => { if (m.type() === 'error') bad(where, m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad(where, `${r.status()} ${r.url()}`); });
  if (classic) await page.addInitScript(() => localStorage.setItem('toybox.effects', '"classic"')); await page.addInitScript(spy); await page.addInitScript(player); await page.goto(base + path); return page;
}
const shot = async (page, name) => { if (shotsAt) { mkdirSync(shotsAt, { recursive: true }); await page.screenshot({ path: `${shotsAt}/${name}.png` }); } };
// real taps on a loaded software renderer can be slow, so press the button directly
const play = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);

async function checkGame(id, screen, size) {
  const info = JSON.parse(readFileSync(`games/${id}/game.json`)), row = rows[id];
  for (const key of ['title', 'color']) if (!info[key]) bad(id, `game.json has no "${key}"`);
  {
    const where = `${id} (${screen})`, page = await open(`games/${id}/`, size, where);
    try {
      await page.waitForSelector('#home-btn'); await page.waitForTimeout(700); await shot(page, `${id}-${screen}-title`);
      await play(page, info.play ?? '.title .play'); await page.waitForTimeout(1500);
      const engine = await page.evaluate(() => !!window.__game);
      const ui = await page.evaluate(() => {
        const out = [], seen = (e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && r.width > 4 && c.pointerEvents !== 'none' || e.matches('.pad:not(.off)'); };
        for (const e of document.querySelectorAll('button, .pad, #home-btn')) { if (e.closest('.off, .hidden, .out, .leaving') || !seen(e)) continue; const r = e.getBoundingClientRect(); if (r.right < 0 || r.left > innerWidth) continue; /* parked out of sight on purpose */ if (r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2) out.push(`${e.id || e.className} is off screen`); }
        const h = document.getElementById('home-btn').getBoundingClientRect(), hit = document.elementFromPoint(h.x + h.width / 2, h.y + h.height / 2);
        if (!hit?.closest('#home-btn')) out.push(`home button is covered by ${hit?.id || hit?.className}`);
        return out;
      });
      ui.forEach((u) => bad(where, u));
      if (engine) {
        if (screen === 'tablet' && (await page.evaluate(() => { __game.advance(100); return __game.g.state; })) === 'won') bad(where, 'it wins by itself: nobody touched it for 100 s');
        for (let round = 0; round < (screen === 'phone' ? 2 : 1); round++) {
          let t = 0, state;
          for (; t < 260; t += 6) {
            state = await page.evaluate(() => __play(6));
            if (state === 'won') break;
            await page.waitForTimeout(60); // draw a few real frames along the way
            if (round === 0 && (t === 12 || t === 30 || t === 48)) await shot(page, `${id}-${screen}-${t}s`);
          }
          if (state !== 'won') { bad(where, `round ${round + 1} did not finish in 260 s of game time`); break; }
          row.round = `${t} s`; await page.waitForSelector('.win:not(.off)', { timeout: 15000 }); await page.waitForTimeout(500); if (round === 0) await shot(page, `${id}-${screen}-win`);
          await play(page, '.win .play'); await page.waitForTimeout(300);
          if ((await page.evaluate(() => __game.g.state)) !== 'playing') bad(where, 'the replay button did not start a new round');
        }
      } else { await page.waitForTimeout(2500); await shot(page, `${id}-${screen}-play`); }
    } catch (e) { bad(where, e.message.split('\n')[0]); }
    await page.close();
  }
}

// Drawing work and code time in the middle of a game, on a slowed-down CPU.
async function measure(id) {
  const info = JSON.parse(readFileSync(`games/${id}/game.json`)), where = `${id} (speed)`, page = await open(`games/${id}/`, SCREENS.phone, where);
  await page.waitForSelector('#home-btn'); await play(page, info.play ?? '.title .play');
  await page.evaluate(() => { if (window.__game) { __play(24); __game.down(__game.key); } }); await page.waitForTimeout(info.play ? 3000 : 300);
  const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  await page.evaluate(() => { Object.assign(__draw, { maxCalls: 0, maxTris: 0 }); __draw.ms.length = 0; }); await page.waitForTimeout(2500);
  const d = await page.evaluate(() => ({ calls: __draw.maxCalls, tris: Math.round(__draw.maxTris), ms: __draw.ms.slice().sort((a, b) => a - b)[__draw.ms.length >> 1] ?? 0 }));
  Object.assign(rows[id], { 'draw calls': d.calls, triangles: d.tris, [`code ms/frame (CPU ÷${SLOWDOWN})`]: +d.ms.toFixed(1) });
  if (!d.calls) bad(where, 'nothing was drawn');
  const max = { ...BUDGET, ...info.budget }; if (d.calls > max.calls) bad(where, `${d.calls} draw calls (limit ${max.calls})`); if (d.tris > max.tris) bad(where, `${d.tris} triangles (limit ${max.tris})`);
  await page.close();
}

async function thumb(id) {
  const info = JSON.parse(readFileSync(`games/${id}/game.json`)), page = await open(`games/${id}/`, [768, 480], id, { deviceScaleFactor: 0.625, isMobile: false });
  await page.waitForSelector('#home-btn'); await page.waitForTimeout(600); if (info.play) await play(page, info.play); // the others show a demo behind the title
  await page.evaluate((sec) => { if (window.__game) __game.advance(sec); }, info.thumbAt ?? 6);
  if (!(await page.evaluate(() => !!window.__game))) await page.waitForTimeout((info.thumbAt ?? 6) * 1000);
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; } body > :not(canvas) * { visibility: hidden !important; }' }); await page.waitForTimeout(250);
  writeFileSync(`games/${id}/thumb.jpg`, await page.screenshot({ type: 'jpeg', quality: 74 })); await page.close(); console.log(`games/${id}/thumb.jpg`);
}

if (thumbs) { for (const id of ids) await thumb(id); console.log('Now build again so the grid picks them up.'); }
else {
  const jobs = Object.entries(SCREENS).flatMap(([screen, size]) => ids.map((id) => () => checkGame(id, screen, size)));
  await Promise.all(Array.from({ length: Math.max(1, Math.min(3, availableParallelism() - 1)) }, async () => { while (jobs.length) await jobs.shift()(); }));
  for (const id of ids) await measure(id); // one at a time, or they would slow each other down
  if (!only.length) for (const [screen, size] of Object.entries(SCREENS)) {
    const page = await open('', size, `grid (${screen})`), n = await page.locator('.tile').count(); if (n !== all.length) bad('grid', `${n} tiles for ${all.length} games`);
    for (const id of all) if (!existsSync(`games/${id}/thumb.jpg`)) bad('grid', `${id} has no picture: run npm run thumbs -- ${id}`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad('grid', 'scrolls sideways');
    await page.waitForTimeout(500); await shot(page, `grid-${screen}`); await page.close();
  }
  console.table(ids.map((id) => rows[id]));
}
await browser.close(); await server.close?.(); server.httpServer?.close();
if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${[...new Set(problems)].join('\n- ')}`); process.exit(1); }
if (!thumbs) console.log('All good.');
process.exit(0);
