import '@fontsource/fredoka/latin-700.css';
import './style.css';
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

// one install for everything
const install = document.getElementById('install'); let ask = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; install.hidden = false; });
addEventListener('appinstalled', () => { install.hidden = true; });
install.addEventListener('click', async () => { install.hidden = true; await ask?.prompt(); ask = null; });

const app = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const showVersion = () => { document.getElementById('ver').textContent = `${__BUILD__} · ${innerWidth}×${innerHeight} · ${app ? 'app' : 'browser'}`; };
addEventListener('resize', showVersion); showVersion();
