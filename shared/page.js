// Added to every game page by vite.config.js.
import './page.css';
import { registerWorker } from './worker.js';

registerWorker('../../');

const home = document.createElement('a');
home.id = 'home-btn';
home.href = '../../';
home.setAttribute('aria-label', 'All games');
home.innerHTML = '<svg viewBox="0 0 48 48"><path d="M24 7 5 24h6v16h9V29h8v11h9V24h6z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
// a tap here must never also count as a tap in the game
home.addEventListener('pointerdown', (e) => e.stopPropagation());
// going home must not pile up pages behind the phone's Back button
home.addEventListener('click', (e) => { e.preventDefault(); if (history.length > 1 && document.referrer === home.href) history.back(); else location.replace(home.href); });
document.body.append(home);

// two thumbs or quick taps must not zoom the page, open a menu or start a drag
for (const ev of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu', 'dragstart']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
