// Everything a one- or two-button game needs around its own idea: renderer, loop, touch, sound, title and
// win screens, hint hand, camera shake, slow motion and automatic quality for slow phones.
//
//   const g = createGame({ id, title, sky: [top, bottom], buttons: [{ key: 'go', icon: '🚀' }] });
//   g.reset = () => {...}            build / rewind the round (called once at load and before every replay)
//   g.update = (dt) => {...}         every frame, also behind the title and win screens (check g.playing)
//   g.press = (key) => {...}         optional; g.release too. Or just read g.held[key] in update.
//   g.win()                          the round is over: confetti and a replay button
//   g.start()                        call last
//
// Small hands miss buttons, so the WHOLE screen is the button (two buttons: left half / right half).
import * as THREE from 'three';
import '@fontsource/fredoka/latin-700.css';
import './engine.css';
import { initSynth, resume, suspend, isMuted, setMuted } from './synth.js';
import { sfx, makeMusic } from './sfx.js';
import { burstConfetti } from './confetti.js';
import { clamp, damp } from './math.js';

const h = (tag, cls, html = '', parent = document.body) => {
  const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.append(e); return e;
};

export function createGame({ id, title, sky = ['#4fc3f7', '#e3f7ff'], buttons, fov = 50, far = 220, fog = [90, 210], music }) {
  // ---------------------------------------------------------------- 3D
  const canvas = h('canvas', 'gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.background = skyTexture(sky);
  scene.fog = new THREE.Fog(sky[1], fog[0], fog[1]);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.3, far);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfcbe0, 2.0));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.1); sun.position.set(-20, 40, 25); scene.add(sun);

  let ratio = Math.min(devicePixelRatio || 1, 1.5); // the 3D picture only; text and buttons stay sharp
  function resize() {
    renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
  }
  addEventListener('resize', resize); resize();

  // ---------------------------------------------------------------- screen furniture
  const hud = h('div', 'hud off');
  const counter = h('div', 'counter', '', hud), bar = h('div', 'bar', '<i></i><span></span>', hud);
  const mute = h('button', 'mute', isMuted() ? '🔇' : '🔊'); mute.setAttribute('aria-label', 'Sound');
  const pads = buttons.map((b, i) => {
    const e = h('div', `pad ${buttons.length > 1 && i === 0 ? 'left' : 'right'} off`, `<span>${b.icon}</span>`);
    e.style.setProperty('--c', b.color || '#2ecc71'); return e;
  });
  const hand = h('div', 'hand off', '👆');
  const titleBox = h('div', 'title', `<h1>${title}</h1><button class="play" aria-label="Play">▶</button>`);
  const winBox = h('div', 'title win off', '<h1>🎉 Yay! 🎉</h1><button class="play again" aria-label="Play again">↻</button>');

  const music_ = makeMusic(music);
  const g = {
    id, THREE, scene, camera, renderer, sun, sfx, held: {}, t: 0, idle: 0, state: 'title', fov,
    get playing() { return g.state === 'playing'; },
    reset() {}, update() {}, press() {}, release() {},

    count(icon, n) { const s = `${icon} ${n}`; if (counter.textContent !== s) { counter.textContent = s; bump(counter); } },
    progress(k, icon) { bar.style.setProperty('--k', clamp(k, 0, 1).toFixed(3)); if (icon && bar.lastChild.textContent !== icon) bar.lastChild.textContent = icon; bar.classList.add('on'); },
    /** Big emoji that pops up over a 3D point (or mid-screen). */
    pop(text, at) {
      if (document.querySelectorAll('.float').length > 6) return;
      const e = h('div', 'float', text); let x = 50, y = 35;
      if (at) { v.copy(at).project(camera); x = clamp((v.x + 1) * 50, 10, 90); y = clamp((1 - v.y) * 50 - 14, 18, 70); }
      e.style.left = `${x}%`; e.style.top = `${y}%`; setTimeout(() => e.remove(), 1100);
    },
    shake(amount = 0.4) { shake = Math.max(shake, amount); },
    slowmo(speed = 0.3, sec = 0.6) { slow = speed; slowLeft = sec; },
    confetti: burstConfetti,
    /** Run fn after some game time (stops with the game, is dropped on replay). */
    later(sec, fn) { timers.push({ left: sec, fn }); },
    /** Smooth chase camera: eased position + target. snap = jump there. */
    look(px, py, pz, tx, ty, tz, rate = 5, dt = 0.016, snap = false) {
      if (snap || !camReady) { camP.set(px, py, pz); camT.set(tx, ty, tz); camReady = true; return; }
      camP.set(damp(camP.x, px, rate, dt), damp(camP.y, py, rate, dt), damp(camP.z, pz, rate, dt));
      camT.set(damp(camT.x, tx, rate, dt), damp(camT.y, ty, rate, dt), damp(camT.z, tz, rate, dt));
    },
    win() {
      if (g.state !== 'playing') return;
      g.state = 'won'; letGo(); burstConfetti(200); sfx.jingle();
      hud.classList.add('off'); pads.forEach((p) => p.classList.add('off')); hand.classList.add('off');
      setTimeout(() => { if (g.state === 'won') { winBox.classList.remove('off'); winAt = performance.now(); } }, 1500);
    },
    start() {
      g.reset(); renderer.setAnimationLoop(frame);
    },
  };
  const v = new THREE.Vector3(), camP = new THREE.Vector3(), camT = new THREE.Vector3();
  let camReady = false, shake = 0, slow = 1, slowLeft = 0, timers = [], winAt = 0, everPressed = false;

  // ---------------------------------------------------------------- touch: the whole screen is the button
  const pointers = new Map();
  const down = (key) => {
    if (!g.playing) return;
    if (!g.held[key]) { g.held[key] = true; g.press(key); pads[buttons.findIndex((b) => b.key === key)].classList.add('down'); }
    g.idle = 0; everPressed = true; hand.classList.add('off');
  };
  const up = (key) => {
    if (!g.held[key]) return;
    g.held[key] = false; pads[buttons.findIndex((b) => b.key === key)].classList.remove('down');
    if (g.playing) g.release(key);
  };
  const letGo = () => { pointers.clear(); buttons.forEach((b) => up(b.key)); };
  addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('button, a')) return;
    const key = buttons[buttons.length > 1 && e.clientX > innerWidth / 2 ? 1 : 0].key;
    pointers.set(e.pointerId, key); down(key);
  });
  const lift = (e) => { const key = pointers.get(e.pointerId); if (key === undefined) return; pointers.delete(e.pointerId); if (![...pointers.values()].includes(key)) up(key); };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift); addEventListener('blur', letGo);
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  // keyboard: Space / Right = main button, Left = the other one
  const keyOf = (e) => (e.code === 'Space' || e.code === 'ArrowRight' || e.code === 'ArrowUp' ? buttons.at(-1).key : e.code === 'ArrowLeft' ? buttons[0].key : null);
  addEventListener('keydown', (e) => { const k = keyOf(e); if (k && !e.repeat) down(k); });
  addEventListener('keyup', (e) => { const k = keyOf(e); if (k) up(k); });

  mute.addEventListener('click', () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
  function begin() {
    initSynth(); sfx.tap(); titleBox.classList.add('off'); winBox.classList.add('off');
    timers = []; slowLeft = 0; g.idle = 0; g.state = 'playing';
    g.reset();
    hud.classList.remove('off'); pads.forEach((p) => p.classList.remove('off')); if (!everPressed) hand.classList.remove('off');
  }
  titleBox.querySelector('button').addEventListener('click', begin);
  // ignore the taps still coming in from the end of the round
  winBox.querySelector('button').addEventListener('click', () => { if (performance.now() - winAt > 400) begin(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); suspend(); } else resume(); });
  document.addEventListener('pointerdown', resume, { passive: true });

  // ---------------------------------------------------------------- loop
  let last = 0, slowFrames = 0, frames = 0;
  function step(real) {
    if (slowLeft > 0) { slowLeft -= real; real *= slow; }
    const dt = real;
    g.t += dt; g.idle += dt;
    for (const t of [...timers]) if ((t.left -= dt) <= 0) { timers.splice(timers.indexOf(t), 1); t.fn(); }
    g.update(dt);
    if (g.playing) music_(dt);
    shake = Math.max(0, shake - dt * 1.6);
    // tall (portrait) screens would crop the sides: widen the view to keep them
    const want = camera.aspect < 1.3 ? (2 * Math.atan(Math.tan((g.fov * Math.PI) / 360) * Math.min(2.2, 1.3 / camera.aspect)) * 180) / Math.PI : g.fov;
    camera.fov = want; camera.updateProjectionMatrix();
    camera.position.copy(camP).add(v.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)); camera.lookAt(camT);
  }
  function frame(now) {
    const gap = now - (last || now); if (last && gap < 10) return; // 120 Hz screens: 60 a second is plenty and keeps the phone cool
    last = now;
    step(clamp(gap / 1000, 0, 0.05));
    renderer.render(scene, camera);
    // slow phone? draw fewer pixels, a step at a time
    if (gap > 0 && gap < 400) { frames++; if (gap > 23) slowFrames++; }
    if (frames >= 60) { if (slowFrames > 25 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.82); resize(); } frames = slowFrames = 0; }
  }

  // for scripts/check.mjs: run the game without waiting for real time
  window.__game = {
    g, begin, down, up, key: buttons.at(-1).key,
    advance(sec) { for (let i = 0; i < sec * 60 && g.state !== 'won'; i++) step(1 / 60); },
  };
  return g;
}

function bump(e) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

function skyTexture([top, bottom]) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top); grd.addColorStop(0.62, bottom); g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
