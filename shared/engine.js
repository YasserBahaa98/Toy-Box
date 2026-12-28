// Everything a one- or two-button game needs around its own idea: renderer, loop, touch, sound, title and
// win screens, hint hand, camera shake, slow motion and automatic quality for slow phones.
//
//   const g = createGame({ id, title, sky: [top, bottom], buttons: [{ key: 'go', icon: '🚀' }] });
//   g.reset = () => {...}            build / rewind the round (called once at load and before every replay)
//   g.update = (dt) => {...}         every frame, also behind the title and win screens (check g.playing)
//   g.press = (key) => {...}         optional; g.release too. Or just read g.held[key] in update.
//   g.win(stars)                     the round is over: confetti, 1 to 3 stars (fewer for crashes) and a replay button
//   g.start()                        call last
//
// music: { bpm, root } tunes the background music; music: false = the game makes its own.
// drag: true = steer with a finger: g.finger { on, x, y } follows it (-1..1 across the screen).
// A button with tap: true is a round action button of its own (at: 'mid' puts it bottom centre), next to the big halves.
// g.choose([{ icon, color? }, ...], fn)  stops the game and shows big picture cards; fn(index) gets the choice.
// g.level starts at 0 and goes up after every win (remembered), so each round can be a new one.
//
// Nothing plays itself: a game that nobody touches waits, and the hint hand comes back. Only the title screen may show a demo.
// Extras (show.js): g.sparkle(p, colors), g.confetti(n), g.air('snow') = small things floating in the air (the name of a
// place from places.js, or none), g.wake(p, vx, vz) every frame = something fast stirs that air. Fingers leave stars by themselves.
// g.oops(text, at) is for crashes and falls: sad sound, shake, a mark against the stars. g.stars() counts them up.
//
// Small hands miss buttons, so the WHOLE screen is the button (two buttons: left half / right half).
import * as THREE from 'three';
import { makeRenderer, makeSky, warmUp } from './fast.js';
import '@fontsource/fredoka/latin-700.css';
import './engine.css';
import { initSynth, resume, suspend, isMuted, setMuted } from './synth.js';
import { sfx, makeMusic } from './sfx.js';
import { makeShow } from './show.js';
import { clamp, damp } from './math.js';
import { read, write } from './save.js';

const COLORS = ['#ff5f8f', '#3d9bff', '#36c26e', '#ff9f1c'];
const h = (tag, cls, html = '', parent = document.body) => {
  const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.append(e); return e;
};

export function createGame({ id, title, sky = ['#4fc3f7', '#e3f7ff'], buttons = [{ key: 'go', icon: '👆' }], drag = false, fov = 50, far = 220, fog = [90, 210], music }) {
  // ---------------------------------------------------------------- 3D
  const canvas = h('canvas', 'gl');
  const picture = makeRenderer(canvas), { renderer } = picture;
  const scene = new THREE.Scene();
  const back = makeSky(scene, sky[0], sky[1]);
  scene.fog = new THREE.Fog(sky[1], fog[0], fog[1]);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.3, far);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfcbe0, 2.0));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.1); sun.position.set(-20, 40, 25); scene.add(sun);

  const show = makeShow(scene, camera);

  function resize() {
    picture.resize();
    camera.aspect = innerWidth / innerHeight;
  }
  addEventListener('resize', resize); resize();

  // ---------------------------------------------------------------- screen furniture
  const hud = h('div', 'hud off');
  const counter = h('div', 'counter', '', hud), bar = h('div', 'bar', '<i><b></b></i><u><span></span></u>', hud);
  const fill = bar.querySelector('b'), knob = bar.querySelector('u'); let barAt = -1, barOn = false, counted = '';
  const mute = h('button', 'mute', isMuted() ? '🔇' : '🔊'); mute.setAttribute('aria-label', 'Sound');
  const sides = drag ? [{ key: 'drag' }] : buttons.filter((b) => !b.tap), keys = [...new Set([...sides, ...buttons].map((b) => b.key))];
  const pads = buttons.map((b) => {
    const e = h('div', `pad ${b.tap ? `tap ${b.at ?? 'right'}` : sides.length > 1 && b === sides[0] ? 'left' : 'right'} off`, `<span>${b.icon}</span>`);
    e.dataset.key = b.key; e.style.setProperty('--c', b.color || '#2ecc71'); return e;
  });
  const padOf = (key) => pads.find((p) => p.dataset.key === key), cards = h('div', 'cards off'); let choice = null;
  const hand = h('div', `hand off${drag ? ' swipe' : ''}`, '👆');
  const titleBox = h('div', 'title', `<h1>${title}</h1><button class="play" aria-label="Play">▶</button>`);
  const winBox = h('div', 'title win off', '<h1>🎉 Yay! 🎉</h1><p class="stars"><b>⭐</b><b>⭐</b><b>⭐</b></p><button class="play again" aria-label="Play again">↻</button>');

  const music_ = music === false ? () => {} : makeMusic(music);
  const g = {
    id, THREE, scene, camera, renderer, sun, sfx, held: {}, finger: { on: false, x: 0, y: 0 }, level: read(`${id}.level`, 0), mishaps: 0, t: 0, idle: 0, state: 'title', fov,
    get playing() { return g.state === 'playing'; },
    reset() {}, update() {}, press() {}, release() {},

    count(icon, n) { const s = `${icon} ${n}`; if (counted !== s) { counted = s; counter.textContent = s; bump(counter); } },
    progress(k, icon) {
      const now = Math.round(clamp(k, 0, 1) * 200) / 200; // moved with transforms only: no page layout while playing
      if (now !== barAt) { barAt = now; fill.style.transform = `translateX(${(now - 1) * 100}%)`; knob.style.transform = `translateX(${now * 100}%)`; }
      if (icon && knob.firstChild.textContent !== icon) knob.firstChild.textContent = icon;
      if (!barOn) { barOn = true; bar.classList.add('on'); }
    },
    sky(top, bottom) { back.userData.paint(top, bottom); scene.fog.color.set(bottom); },
    /** Big emoji that pops up over a 3D point (or mid-screen). */
    pop(text, at) {
      if (floats > 5) return;
      floats++;
      const e = h('div', 'float', text); let x = 50, y = 35;
      if (at) { v.copy(at).project(camera); x = clamp((v.x + 1) * 50, 10, 90); y = clamp((1 - v.y) * 50 - 14, 18, 70); }
      e.style.left = `${x}%`; e.style.top = `${y}%`; setTimeout(() => { e.remove(); floats--; }, 1100);
    },
    /** Change what an action button shows; ready = false greys it out. */
    button(key, icon, ready = true) { const p = padOf(key), s = p.firstChild; if (icon && s.textContent !== icon) { s.textContent = icon; bump(s); } if (p.classList.contains('wait') === ready) p.classList.toggle('wait', !ready); },
    choose(list, fn, { low = false } = {}) { // low: smaller cards along the bottom, so the scene stays in view
      letGo(); cards.innerHTML = ''; cards.classList.remove('off'); cards.classList.toggle('low', low); hand.classList.add('off'); sfx.grow();
      list.forEach((c, i) => {
        const e = h('button', 'card', `<span>${c.icon}</span>`, cards); e.style.setProperty('--c', c.color ?? COLORS[i % 4]); e.style.animationDelay = `${i * 0.12}s`;
        tapOn(e, () => { if (choice?.age > 0.35) take(i); });
      });
      choice = { fn, age: 0, n: list.length };
    },
    get choosing() { return !!choice; },
    shake(amount = 0.4) { shake = Math.max(shake, amount); },
    slowmo(speed = 0.3, sec = 0.6) { slow = speed; slowLeft = sec; },
    confetti: show.confetti, sparkle: show.sparkle, air: show.air, wake: show.wake,
    /** Run fn after some game time (stops with the game, is dropped on replay). */
    later(sec, fn) { timers.push({ left: sec, fn }); },
    /** Smooth chase camera: eased position + target. snap = jump there. */
    look(px, py, pz, tx, ty, tz, rate = 5, dt = 0.016, snap = false) {
      if (snap || !camReady) { camP.set(px, py, pz); camT.set(tx, ty, tz); camReady = true; return; }
      camP.set(damp(camP.x, px, rate, dt), damp(camP.y, py, rate, dt), damp(camP.z, pz, rate, dt));
      camT.set(damp(camT.x, tx, rate, dt), damp(camT.y, ty, rate, dt), damp(camT.z, tz, rate, dt));
    },
    /** Something went wrong: crash, fall, splat. */
    oops(text, at, k = 0.6) { if (!g.playing) return; g.mishaps++; g.shake(k); sfx.oops(); if (text) g.pop(text, at); },
    /** 3 stars for up to `good` mishaps, 2 for up to `fair`. */
    stars: (good = 1, fair = 4) => (g.mishaps <= good ? 3 : g.mishaps <= fair ? 2 : 1),
    win(stars = 3) {
      if (g.state !== 'playing') return;
      [...winBox.querySelectorAll('.stars b')].forEach((e, i) => e.classList.toggle('no', i >= stars));
      g.state = 'won'; g.level++; write(`${id}.level`, g.level); letGo(); show.confetti(200); sfx.jingle();
      hud.classList.add('off'); pads.forEach((p) => p.classList.add('off')); hand.classList.add('off');
      setTimeout(() => { if (g.state === 'won') { winBox.classList.remove('off'); winAt = performance.now(); } }, 1500);
    },
    start() {
      g.reset(); warmUp(renderer, scene, camera); renderer.setAnimationLoop(frame);
    },
  };
  const v = new THREE.Vector3(), camP = new THREE.Vector3(), camT = new THREE.Vector3();
  let floats = 0, camReady = false, shake = 0, slow = 1, slowLeft = 0, timers = [], winAt = 0, everPressed = false;

  function take(i) {
    const { fn } = choice; choice = null; cards.children[i].classList.add('taken'); sfx.coin(4); g.idle = 0; const mine = [...cards.children];
    setTimeout(() => { if (!choice && cards.contains(mine[0])) cards.classList.add('off'); }, 420); fn(i);
  }

  // ---------------------------------------------------------------- touch: the whole screen is the button
  const pointers = new Map();
  const down = (key) => {
    if (!g.playing || choice) return;
    if (!g.held[key]) { g.held[key] = true; padOf(key)?.classList.add('down'); }
    g.press(key); // every new finger counts, also while another one is resting on the glass
    g.idle = 0; everPressed = true; hand.classList.add('off');
  };
  const up = (key) => {
    if (!g.held[key]) return;
    g.held[key] = false; padOf(key)?.classList.remove('down');
    if (g.playing) g.release(key);
  };
  const letGo = () => { pointers.clear(); g.finger.on = false; keys.forEach(up); };
  addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('button, a')) return;
    if (choice) return;
    show.touch((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    const key = e.target.closest?.('.pad.tap')?.dataset.key ?? sides[sides.length > 1 && e.clientX > innerWidth / 2 ? 1 : 0].key;
    pointers.set(e.pointerId, key); if (key === 'drag') point(e); down(key);
  });
  const point = (e) => { g.finger.on = g.playing; g.finger.x = (e.clientX / innerWidth) * 2 - 1; g.finger.y = 1 - (e.clientY / innerHeight) * 2; };
  if (drag) addEventListener('pointermove', (e) => { if (pointers.get(e.pointerId) === 'drag') { point(e); show.touch(g.finger.x, g.finger.y, true); } });
  const lift = (e) => { const key = pointers.get(e.pointerId); if (key === undefined) return; pointers.delete(e.pointerId); if (key === 'drag' && ![...pointers.values()].includes(key)) g.finger.on = false; if (![...pointers.values()].includes(key)) up(key); };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift); addEventListener('blur', letGo);
  document.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  // keyboard: Left / Right = the halves, Space / Up = the action button (or the main one)
  const keyOf = (e) => (e.code === 'Space' || e.code === 'ArrowUp' ? buttons.at(-1).key : e.code === 'ArrowRight' ? sides.at(-1).key : e.code === 'ArrowLeft' ? sides[0].key : null);
  addEventListener('keydown', (e) => { const k = keyOf(e); if (k && !e.repeat) down(k); });
  addEventListener('keyup', (e) => { const k = keyOf(e); if (k) up(k); });

  mute.addEventListener('click', () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
  function begin() {
    initSynth(); sfx.tap(); titleBox.classList.add('off'); winBox.classList.add('off');
    timers = []; slowLeft = 0; g.idle = g.mishaps = 0; g.state = 'playing'; choice = null; cards.classList.add('off');
    g.reset();
    hud.classList.remove('off'); pads.forEach((p) => p.classList.remove('off')); if (!everPressed) hand.classList.remove('off');
  }
  // a small finger slides while it presses, so lifting it anywhere counts; on the title the whole screen is the button
  const tapOn = (box, fn) => { let on = null; box.addEventListener('pointerdown', (e) => { on = e.pointerId; }); addEventListener('pointerup', (e) => { if (e.pointerId === on) { on = null; fn(); } }); box.addEventListener('click', fn); };
  tapOn(titleBox, () => { if (g.state === 'title') begin(); });
  // ignore the taps still coming in from the end of the round
  tapOn(winBox.querySelector('button'), () => { if (g.state === 'won' && performance.now() - winAt > 400) begin(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); suspend(); } else resume(); });
  document.addEventListener('pointerdown', resume, { passive: true });

  // ---------------------------------------------------------------- loop
  let last = 0;
  function step(real) {
    if (slowLeft > 0) { slowLeft -= real; real *= slow; }
    const dt = real;
    if (choice) { choice.age += dt; shake = 0; return; } // the game waits until a card is chosen
    g.t += dt; g.idle = keys.some((k) => g.held[k]) ? 0 : g.idle + dt; // a resting thumb is still playing
    if (g.playing && g.idle > 5 && hand.classList.contains('off')) hand.classList.remove('off'); // "your turn!"
    for (const t of [...timers]) if ((t.left -= dt) <= 0) { timers.splice(timers.indexOf(t), 1); t.fn(); }
    g.update(dt); show.update(dt, picture.rich);
    if (g.playing) music_(dt);
    shake = Math.max(0, shake - dt * 1.6);
    // tall (portrait) screens would crop the sides: widen the view to keep them
    const want = camera.aspect < 1.3 ? (2 * Math.atan(Math.tan((g.fov * Math.PI) / 360) * Math.min(2.2, 1.3 / camera.aspect)) * 180) / Math.PI : g.fov;
    camera.fov = want; camera.updateProjectionMatrix();
    camera.position.copy(camP).add(v.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)); camera.lookAt(camT);
  }
  function frame(now) {
    if (!picture.due(now)) return;
    const gap = now - (last || now); last = now;
    picture.stats?.begin();
    step(clamp(gap / 1000, 0, 0.05)); show.frame(clamp(gap / 1000, 0, 0.05));
    renderer.render(scene, camera);
    picture.stats?.end();
  }

  // for scripts/check.mjs: run the game without waiting for real time (cards get picked at random)
  window.__game = {
    g, begin, down, up, keys, key: sides.at(-1).key,
    pick(i) { if (choice) take(i % choice.n); },
    advance(sec) { for (let i = 0; i < sec * 60 && g.state !== 'won'; i++) { if (choice?.age > 0.5) take(Math.floor(Math.random() * choice.n)); step(1 / 60); } },
  };
  return g;
}

function bump(e) { e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 300); }
