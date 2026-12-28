import '@fontsource/fredoka/latin-700.css';
import './style.css';
import { read, write } from '../shared/save.js';
import { registerWorker } from '../shared/worker.js';

registerWorker('./');

// Every games/<id>/game.json becomes a tile; thumb.jpg is made by `npm run thumbs`.
const id = (path) => path.split('/').at(-2);
const info = import.meta.glob('../games/*/game.json', { eager: true, import: 'default' });
const thumbs = Object.fromEntries(Object.entries(import.meta.glob('../games/*/thumb.jpg', { eager: true, query: '?url', import: 'default' })).map(([p, url]) => [id(p), url]));
const games = Object.entries(info).map(([p, g]) => ({ id: id(p), ...g })).sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title));

document.getElementById('grid').append(...games.map((g, i) => {
  const a = document.createElement('a'); a.className = 'tile'; a.href = `./games/${g.id}/`; a.style.setProperty('--c', g.color); a.dataset.id = g.id;
  const img = document.createElement('img'); img.alt = ''; img.width = 480; img.height = 300; img.decoding = 'async'; if (i > 5) img.loading = 'lazy';
  if (thumbs[g.id]) img.src = thumbs[g.id];
  const name = document.createElement('span'); name.textContent = g.title;
  a.append(img, name); return a;
}));

for (const ev of ['contextmenu', 'dragstart']) document.addEventListener(ev, (e) => e.preventDefault()); // a long press is not a menu
// once the grid is quiet, save every game so all of them work without internet
if (!navigator.connection?.saveData) navigator.serviceWorker?.ready.then((r) => setTimeout(() => r.active?.postMessage({ keep: ['./', ...games.map((g) => `./games/${g.id}/`)] }), 2500));

// back on the grid (from a game, or the app was in the background): if a new version is out, show it. Never inside a game.
const mine = document.querySelector('script[src*="assets/"]')?.getAttribute('src'); let leaving = false, asking = false;
async function update() {
  if (!mine || asking || leaving || document.hidden) return;
  asking = true;
  try { const r = await fetch('./?new', { cache: 'no-store' }); if (r.ok && !(await r.text()).includes(mine) && !leaving && !document.hidden) location.reload(); } catch { /* no internet: keep what we have */ }
  asking = false;
}
document.getElementById('grid').addEventListener('click', () => { leaving = true; });
document.addEventListener('visibilitychange', () => { leaving = false; update(); });
addEventListener('pageshow', (e) => { leaving = false; if (e.persisted) update(); });

// one install for everything
const install = document.getElementById('install'); let ask = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; install.hidden = false; });
addEventListener('appinstalled', () => { install.hidden = true; });
install.addEventListener('click', async () => { install.hidden = true; await ask?.prompt(); ask = null; });

const app = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const showVersion = () => { document.getElementById('ver').textContent = `Blood edition · ${__BUILD__} · ${innerWidth}×${innerHeight} · ${app ? 'app' : 'browser'}`; };
addEventListener('resize', showVersion); showVersion();

// three quick taps on the version text: show the real speed in every game (or stop showing it)
let taps = [];
document.getElementById('ver').addEventListener('click', () => {
  taps = [...taps.filter((t) => performance.now() - t < 1500), performance.now()]; if (taps.length < 3) return;
  taps = []; const on = !read('toybox.fps', false); write('toybox.fps', on); document.getElementById('ver').textContent = on ? 'speed line on' : 'speed line off';
});
