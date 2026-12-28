// Draw with your finger and penguins slide along the line, whatever it looks like. Three pens: ice is slippery, jelly
// is bouncy, rainbow whooshes them along, even uphill. Get them into the paddling pool; at the end comes the king. Every
// place is made up on the spot, and each has its own trouble: a shark, prickly urchins, wind, or a bird that pecks holes in your line.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { animalGeo } from '../../shared/animals.js';
import { GEO, blob, join, vcMat, flatMat, scatter, makeCrowd, clearGroup, put, once } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { tone } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, dealer } from '../../shared/math.js';

const SEG = 0.7, R = 0.85, GAP = 62, NEED = 4, SEA = -9.4, TAU = Math.PI * 2, PENS = { ice: '🧊', jelly: '🍇', rainbow: '🌈' };
const g = createGame({ id: 'penguin-slide', title: 'Penguin Slide', drag: true, fov: 34, far: 200, fog: [60, 190], sky: ['#5fb8ff', '#e6f8ff'], music: { bpm: 104, root: 330 },
  buttons: [{ key: 'ice', icon: PENS.ice, color: '#3d9bff', tap: true, at: 'tool t1' }, { key: 'jelly', icon: PENS.jelly, color: '#a66bff', tap: true, at: 'tool t2' }, { key: 'rainbow', icon: PENS.rainbow, color: '#ff9f1c', tap: true, at: 'tool t3' }] });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 130, puffs: 110 });
const honk = (f = 1) => { tone({ f: 420 * f, f2: 300 * f, type: 'sawtooth', d: 0.12, v: 0.09 }); tone({ f: 520 * f, f2: 380 * f, type: 'sawtooth', t: 0.12, d: 0.14, v: 0.08 }); };
const looks = dealer([['#5fb8ff', '#e6f8ff', 0x2f9fe0], ['#2b2f77', '#7fe0c8', 0x2a6fb0], ['#ff9fb8', '#fff0d0', 0x4aa8d8], ['#ff8fc8', '#fff0c9', 0xff8fb8], ['#6a4fd8', '#ffc9e8', 0x7a6fe0], ['#ff7a4a', '#ffe0a0', 0x3f8fc0], ['#38c0c0', '#e6ffe0', 0x2fb89a], ['#0a0d2b', '#4f4fa8', 0x3a3f9a]]);

// ---------------------------------------------------------------- sea and ice
const sea = new THREE.Mesh(new THREE.PlaneGeometry(500, 160).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2f9fe0 })); sea.position.set(90, SEA, -40); sea.renderOrder = 10; scene.add(sea);
const front = new THREE.Mesh(new THREE.PlaneGeometry(500, 30), new THREE.MeshLambertMaterial({ color: 0x2688c9, transparent: true, opacity: 0.55, depthWrite: false })); front.position.set(90, SEA - 15, 6); scene.add(front);
const LONG = { axis: 'x', n: 8 };
scatter(scene, GEO.hill(), 26, (i) => ({ x: i * 14 - 60, y: SEA - 2, z: -70 - (i % 3) * 8, s: rand(9, 17), sy: 1.3, color: pick([0xdff1ff, 0xc9e6fb, 0xf4fbff]) }), vcMat, LONG);
scatter(scene, join([paint(new THREE.DodecahedronGeometry(1, 0).scale(1.6, 0.9, 1.2), 0xffffff)]), 34, () => ({ x: rand(-40, 240), y: SEA, z: -rand(9, 40), s: rand(0.7, 2.6) }), flatMat, LONG);
const cloudsM = scatter(scene, GEO.cloud(), 20, () => ({ x: rand(-60, 260), y: rand(13, 24), z: -60, s: rand(1.6, 3), ry: 0 }), vcMat, LONG);

// ---------------------------------------------------------------- places, made up anew. x and y are the middle of things
const troubles = dealer(['shark', 'urchin', 'wind', 'bird', 'urchin', 'shark']);
function invent(i) {
  const up = i > 0 && Math.random() < 0.35, from = [-17, up ? rand(-4, -1) : rand(3.5, 6.5)], pool = [rand(11, 14), up ? rand(-2, 1.5) : rand(-6, -2.5)], berg = [], ball = [], spike = [], many = i ? Math.floor(rand(3)) : 0, trouble = i ? troubles() : 'none';
  for (let k = 0; k < 40 && berg.length < many; k++) { const w = rand(2.4, 4.6), x = rand(-8, 5.5), top = rand(-5, 0.5); if (berg.every(([bx]) => Math.abs(bx - x) > 6.5)) berg.push([x, top - (top + 11.5) / 2, w, top + 11.5, top]); }
  const roof = (x) => berg.reduce((y, [bx, , w, , top]) => (Math.abs(bx - x) < w / 2 + 2 ? Math.max(y, top) : y), -9), clear = (x, y, d) => y > roof(x) + 2 && [...ball, ...spike, from, pool].every(([a, b]) => Math.hypot(a - x, b - y) > d);
  const put_ = (list, n, lo, hi) => { for (let k = 0; k < 60 && n > 0; k++) { const x = rand(-9, 8), y = rand(lo, hi); if (clear(x, y, 5.5)) { list.push([x, y]); n--; } } }; put_(ball, i ? Math.floor(rand(3)) : 0, -7, 3); if (trouble === 'urchin') put_(spike, 2 + Math.floor(rand(2)), -5, 5);
  const line = (x) => lerp(from[1] - 1.2, pool[1] + 3, clamp((x + 15) / 24, 0, 1)), way = [[-15.6, from[1] - 1.2], ...[-9, -4, 1, 6].map((x) => [x, Math.max(line(x), roof(x) + 1)]), [pool[0] - 3.5, pool[1] + 3]];
  return { from, pool, berg, ball, spike, trouble, way, pen: 'rainbow', fish: [-8, -2, 4].map((x) => [x + rand(-1.5, 1.5), Math.max(line(x) + rand(-1, 4), roof(x) + 2.4)]) };
}
const penguin = animalGeo('penguin').clone().translate(0, -1, 0).scale(1.05, 1.05, 1.05);
const flock = makeCrowd(scene, penguin, vcMat, 40), pals = [];
const fishC = makeCrowd(scene, join([blob(0, 0, 0, 0.75, 0.45, 0.25, 0xffa62b), paint(new THREE.ConeGeometry(0.45, 0.6, 5).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.85, 0, 0), 0xff7a2e), blob(0.4, 0.12, 0.2, 0.1, 0.12, 0.06, 0x1f1b2e, 0)]), vcMat, 16);
const poolGeo = join([cylY(3.7, 3.5, 2, 22, 0, 1, 0, 0xff7ab8), cylY(3.75, 3.75, 0.45, 22, 0, 1.1, 0, 0xffe14d), paint(new THREE.TorusGeometry(3.65, 0.4, 7, 24).rotateX(Math.PI / 2).translate(0, 2.05, 0), 0xffffff), paint(new THREE.CircleGeometry(3.4, 20).rotateX(-Math.PI / 2).translate(0, 1.95, 0), 0x6fdcff)]);
const floe = (w, h) => once(join([bx(w, h, 5, 0, -h / 2, 0, 0xcfeaff), bx(w + 0.5, 0.7, 5.5, 0, -0.35, 0, 0xffffff)]));
const igloo = join([blob(0, 0, 0, 2.6, 2.5, 2.2, 0xf4fbff, 2), blob(2, 0, 0.2, 1, 1.35, 1.1, 0xe0f1ff, 1), blob(2.5, 0, 0.3, 0.8, 1.05, 0.9, 0x3d5a8a, 1)]);
const jellyBall = join([blob(0, 0, 0, 1.8, 1.7, 1.6, 0xff8ad8, 2), ...[-1, 1].flatMap((s) => [blob(s * 0.55, 0.3, 1.4, 0.3, 0.36, 0.16, 0xffffff), blob(s * 0.55, 0.28, 1.54, 0.16, 0.2, 0.08, 0x1f1b2e)]), blob(0, -0.35, 1.5, 0.3, 0.14, 0.1, 0x8a2f5a)]);
const urchin = join([blob(0, 0, 0, 1, 1, 1, 0x5a3a8a, 1), ...Array.from({ length: 16 }, (_, i) => { const y = 1 - (i / 15) * 2, a = i * 2.4, q = Math.sqrt(1 - y * y); return cylY(0, 0.17, 0.95, 4, 0, 1.2, 0, 0x8a5fd0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q))); }), ...[-1, 1].flatMap((q) => [blob(q * 0.36, 0.15, 0.88, 0.24, 0.27, 0.12, 0xffffff), blob(q * 0.32, 0.12, 0.99, 0.12, 0.15, 0.06, 0x1f1b2e, 0)])]);
const shark = put(scene, join([blob(0, 0, 0, 1.5, 3.1, 1.4, 0x5a7fa8, 2), blob(0, 0.2, 0.55, 1.1, 2.6, 1, 0xeaf4ff, 2), blob(0, 1.9, 1.1, 0.85, 0.8, 0.5, 0x7a1f3a, 1), ...[0, 1, 2, 3, 4, 5].map((i) => paint(new THREE.ConeGeometry(0.16, 0.4, 4).rotateZ(i < 3 ? Math.PI : 0).translate(((i % 3) - 1) * 0.45, i < 3 ? 2.4 : 1.45, 1.5), 0xffffff)), ...[-1, 1].flatMap((q) => [blob(q * 0.85, 2.3, 0.75, 0.24, 0.27, 0.16, 0xffffff), blob(q * 0.85, 2.3, 0.9, 0.12, 0.15, 0.08, 0x1f1b2e, 0), paint(new THREE.ConeGeometry(0.6, 1.6, 4).scale(1, 1, 0.3).rotateZ(-q * 1.9).translate(q * 1.9, 0, 0), 0x4a6f98)]), paint(new THREE.ConeGeometry(1.4, 1.4, 4).scale(1, 1, 0.25).translate(0, -3.2, 0), 0x4a6f98)]), vcMat); shark.visible = false;
const pecker = put(scene, join([blob(0, 0, 0, 0.9, 0.75, 0.6, 0xff5a4d, 2), blob(-0.6, 0.7, 0, 0.55, 0.52, 0.5, 0xffffff, 1), paint(new THREE.ConeGeometry(0.17, 1, 6).rotateZ(2.4).translate(-1.3, 0.25, 0), 0xffb52e), blob(-0.5, 1.25, 0, 0.18, 0.4, 0.14, 0xff5a4d), blob(-0.78, 0.8, 0.42, 0.12, 0.15, 0.08, 0x1f1b2e, 0), blob(0.2, 0.2, 0.6, 0.65, 0.4, 0.15, 0xc93a30)]), vcMat); pecker.visible = false;
const kingGeo = join([animalGeo('penguin').clone().deleteAttribute('uv'), ...[0, 1, 2, 3, 4, 5].map((i) => paint(new THREE.ConeGeometry(0.14, 0.42, 6).translate(Math.cos(i * 1.047) * 0.36, 2.3, Math.sin(i * 1.047) * 0.36), 0xffd23f)), cylY(0.44, 0.42, 0.26, 10, 0, 2.05, 0, 0xffd23f)]).translate(0, -1, 0);
const sets = new THREE.Group(); scene.add(sets); const king = new THREE.Mesh(kingGeo, vcMat); scene.add(king); let whaleX = 0;
const whale = new THREE.Mesh(join([blob(0, 0, 0, 4.4, 2.2, 2.4, 0x4b7fd6, 2), blob(0.5, -0.7, 0.2, 3.8, 1.6, 2.3, 0xe6f1ff, 2), blob(-4.6, 1.4, 0.8, 1.2, 0.35, 0.9, 0x4b7fd6), blob(-4.6, 1.4, -0.8, 1.2, 0.35, 0.9, 0x4b7fd6), blob(2.6, 0.4, 1.9, 0.28, 0.36, 0.2, 0x1f1b2e)]), vcMat); whale.visible = false; scene.add(whale);

// ---------------------------------------------------------------- what the finger draws
const stick = (c, c2) => join([paint(new THREE.CylinderGeometry(0.3, 0.3, SEG + 0.12, 8).rotateZ(Math.PI / 2).scale(1, 1, 3.4), c), paint(new THREE.CylinderGeometry(0.16, 0.16, SEG + 0.14, 6).rotateZ(Math.PI / 2).scale(1, 1, 5.4).translate(0, 0.17, 0), c2)]);
const inks = { ice: makeCrowd(scene, stick(0x7fd0ff, 0xffffff), vcMat, 170), jelly: makeCrowd(scene, stick(0xa04df0, 0xd9a6ff), vcMat, 170), rainbow: makeCrowd(scene, stick(0xff5f8f, 0xffe14d), vcMat, 170) };
let hz, lines = [], walls = [], pen, last, stage, saved, total, spawn, ready, auto, clearT, kingP, ending, camX, S, X, picked, tipT;
const free = { ice: [], jelly: [], rainbow: [] };
function segment(x1, y1, x2, y2) {
  let o = free[pen].pop(); if (!o) { o = inks[pen].add(); } o.visible = true; o.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0); o.rotation.set(0, 0, Math.atan2(y2 - y1, x2 - x1)); o.scale.setScalar(1.35);
  lines.push({ x1, y1, x2, y2, pen, o, pop: 1 }); if (lines.length > 130) erase(lines.shift());
}
function erase(l) { l.o.visible = false; free[l.pen].push(l.o); }
function drawTo(px, py) {
  if (!last) { last = [px, py]; return; }
  for (let k = 0; k < 40; k++) { const dx = px - last[0], dy = py - last[1], d = Math.hypot(dx, dy); if (d < SEG) return; const nx = last[0] + (dx / d) * SEG, ny = last[1] + (dy / d) * SEG; segment(last[0], last[1], nx, ny); if (g.playing && Math.random() < 0.35) { const f = 500 + (ny + 9) * 40; tone({ f, f2: f * 1.2, type: 'sine', d: 0.06, v: 0.07 }); } if (Math.random() < 0.4) bits.puff({ x: nx, y: ny, z: 1 }, pen === 'ice' ? 0xffffff : pen === 'jelly' ? 0xd9a6ff : pick([0xff5f8f, 0xffe14d, 0x6fd3ff]), { n: 1, speed: 1, up: 1, size: 0.22 }); last = [nx, ny]; }
}
function choosePen(k, sound = true) { pen = k; last = null; for (const q of Object.keys(PENS)) g.button(q, PENS[q], q === k); if (sound) sfx.tap(); }
g.press = (key) => { if (PENS[key]) { choosePen(key); picked = true; g.pop({ ice: '🧊', jelly: 'BOING!', rainbow: 'WHOOSH!' }[key], null); } else last = null; };
g.release = (key) => { if (key === 'drag') last = null; };

// ---------------------------------------------------------------- a round
g.reset = () => {
  { const [a, b, c] = looks(); g.sky(a, b); g.air('snow'); sea.material.color.set(c); front.material.color.set(c).offsetHSL(0, 0, -0.08); } clearGroup(sets); fishC.clear(); flock.clear(); pals.length = 0; for (const l of lines) erase(l); lines = []; walls = []; const m = Math.random() < 0.5 ? -1 : 1; shark.visible = pecker.visible = false;
  S = [0, 1, 2, 3].map((i) => { const s = invent(i);
    const x0 = i * GAP, q = { ...s, x0, dir: m, from: [x0 + s.from[0] * m, s.from[1]], pool: [x0 + s.pool[0] * m, s.pool[1]], way: s.way.map(([x, y]) => [x0 + x * m, y]), home: [] };
    put(sets, floe(9, 16), vcMat, q.from[0] - m * 2.5, s.from[1], 0); const ig = put(sets, igloo, vcMat, q.from[0] - m * 4.6, s.from[1], -0.8); if (m < 0) ig.rotation.y = Math.PI;
    q.edge = q.from[0] + m * 2; wall(q.from[0] - m * 7, s.from[1], q.edge, s.from[1]); wall(q.edge, s.from[1], q.edge, s.from[1] - 16);
    q.poolM = put(sets, poolGeo, vcMat, q.pool[0], q.pool[1] - 1, 0); put(sets, floe(9.5, 14), vcMat, q.pool[0], q.pool[1] - 1, 0); q.back = q.pool[0] + m * 4; wall(q.back, q.pool[1] + 1, q.back + m * 1.4, q.pool[1] + 9); // a slope at the back so nobody flies past
    put(sets, once(join([bx(0.5, 8.4, 4.6, 0, 0, 0, 0xffffff), bx(0.7, 0.5, 4.8, 0, 4.2, 0, 0xff7ab8)])), vcMat, q.back + m * 0.9, q.pool[1] + 5, 0).rotation.z = -m * 0.17;
    for (const [x, y, w, h] of s.berg ?? []) { const bxx = x0 + x * m; put(sets, floe(w, h), vcMat, bxx, y + h / 2, 0); wall(bxx - w / 2, y + h / 2, bxx + w / 2, y + h / 2); wall(bxx - w / 2, y + h / 2, bxx - w / 2, y - h / 2); wall(bxx + w / 2, y + h / 2, bxx + w / 2, y - h / 2); }
    q.balls = (s.ball ?? []).map(([x, y]) => ({ x: x0 + x * m, y, m: put(sets, jellyBall, vcMat, x0 + x * m, y, 0), wob: 0 }));
    q.spikes = s.spike.map(([x, y]) => ({ x: x0 + x * m, y, m: put(sets, urchin, vcMat, x0 + x * m, y, 0) })); q.fishes = s.fish.map(([x, y]) => { const o = fishC.add(); o.visible = true; o.scale.setScalar(1.15); o.position.set(x0 + x * m, y, 0); return { o, y, got: false }; });
    return q;
  });
  stage = 0; total = 0; picked = false; kingP = null; king.visible = false; ending = 0; begin(0); camX = X.x0; g.count('🐟', 0); g.progress(0, '🐧'); g.look(camX, 0, 37, camX, -0.4, 0, 5, 0, true);
};
function wall(x1, y1, x2, y2) { walls.push({ x1, y1, x2, y2, pen: 'wall' }); }
function begin(i) { stage = i; X = S[i]; saved = 0; spawn = 0.5; ready = false; auto = null; clearT = 0; tipT = 0; last = null; choosePen(picked ? pen : X.pen, false); hz = { t: rand(3, 5), on: 0, x: 0, dir: pick([-1, 1]) }; if (i > 0 && g.playing) g.pop({ shark: '🦈', urchin: '🦔', wind: '🌬️', bird: '🐦' }[X.trouble], null); }
function newPal() { const o = flock.add(); o.visible = true; o.rotation.set(0, 0, 0); o.scale.setScalar(1); const p = { o, r: R, x: X.from[0] - X.dir * 3.5, y: X.from[1] + R, vx: 0, vy: 0, state: 'wait', slide: 0, t: 0, slow: 0, on: 0, p: rand(9), st: stage, lay: 0 }; pals.push(p); return p; }

/** Ouch: it lets go, spins away and drops into the sea. */
function ouch(p, text) { if (p === kingP) return; p.brave = g.t + 9; p.state = 'hurt'; p.t = 0; p.vy = 11; p.vx = -X.dir * rand(2, 5); total = Math.max(0, total - 1); g.count('🐟', total); if (g.playing) sfx.crash(0.7); g.oops(text, p.o.position, 0.5); bits.burst(p.o.position, [0x3c4a6b, 0xffffff], { n: 12, speed: 5, up: 7, size: 0.22 }); }
function trouble(dt) {
  const k = X.trouble; hz.t -= dt * (g.idle < 8 ? 1 : 0); const near = pals.filter((p) => p.state === 'go' && p.st === stage && p !== kingP && !(p.brave > g.t));
  for (const u of X.spikes) { u.m.rotation.z = Math.sin(g.t * 2 + u.x) * 0.3; u.m.scale.setScalar(1 + Math.sin(g.t * 5 + u.x) * 0.06); u.m.position.y = u.y + Math.sin(g.t * 1.3 + u.x) * 0.6; for (const p of near) if (Math.hypot(p.x - u.x, p.y - u.m.position.y) < 1.45 + p.r) ouch(p, pick(['🦔💥', 'OUCH!', '😵'])); }
  if (k === 'shark') { if (!hz.on && hz.t < 0) { hz.on = 0.001; hz.x = X.x0 + rand(-7, 6) * 1; for (let q = 0; q < 12 && X.berg.some(([bx, , w]) => Math.abs(X.x0 + bx * X.dir - hz.x) < w / 2 + 2); q++) hz.x = X.x0 + rand(-8, 7); } if (hz.on) { hz.on += dt; const q = (hz.on - 0.8) / 1.7; if (q < 0) { if (Math.random() < dt * 30) bits.puff({ x: hz.x + rand(-1, 1), y: SEA + 0.3, z: 1 }, 0xd9f4ff, { n: 1, speed: 1, up: 3, size: 0.35, g: 6, floor: SEA }); } else { if (!shark.visible) splash(hz.x); shark.visible = true; shark.position.set(hz.x, SEA - 3 + Math.sin(Math.min(1, q) * Math.PI) * 12.5, 0.3); shark.rotation.set(0, Math.sin(g.t * 3) * 0.3, q > 0.5 ? damp(shark.rotation.z, Math.PI, 9, dt) : 0); for (const p of near) if (Math.abs(p.x - hz.x) < 2 && Math.abs(p.y - shark.position.y) < 3) { ouch(p, '🦈 CHOMP!'); p.x = hz.x; p.vy = 14; } if (q >= 1) { shark.visible = false; splash(hz.x); hz.on = 0; hz.t = rand(2.5, 4.5); } } } }
  else if (k === 'wind') { if (hz.t < 0) { hz.t = hz.on ? rand(3, 4.5) : 2.2; hz.on = !hz.on; if (hz.on) { hz.dir = pick([-1, 1]); if (g.playing) sfx.whoosh(); } } if (hz.on) { for (const p of near) { p.vx += hz.dir * 13 * dt; p.vy += 4 * dt; } if (Math.random() < dt * 26) bits.puff({ x: X.x0 - hz.dir * 16 + rand(-8, 8), y: rand(-7, 9), z: 1 }, 0xffffff, { n: 1, speed: 0.4, up: 0.2, size: 0.3, vx: hz.dir * 24, life: 1 }); } }
  else if (k === 'bird') { // it pecks at the line; put your finger near it and it flies off
    if (!hz.on && hz.t < 0 && lines.length > 12) { hz.on = 0.001; hz.l = pick(lines); hz.n = 0; pecker.visible = true; hz.gone = 0; } if (hz.on) { hz.on += dt; const p = pecker.position; if (hz.gone) { hz.gone += dt; p.x += dt * 12; p.y += dt * 9; pecker.rotation.z += dt * 8; if (hz.gone > 1.6) { pecker.visible = false; hz.on = 0; hz.t = rand(5, 8); } } else { const q = Math.min(1, hz.on / 1.8), tx = hz.l.x1 + 1.4, ty = hz.l.y1 + 0.9; p.set(lerp(X.x0 + 20, tx, q), lerp(12, ty, q) + (q < 1 ? Math.sin(g.t * 9) * 0.3 : 0), 0.8); pecker.rotation.z = q < 1 ? Math.sin(g.t * 20) * 0.1 : Math.max(0, Math.sin(g.t * 16)) * 0.6; const seen = g.finger.on && V.copy(p).project(g.camera) && Math.hypot((V.x - g.finger.x) * g.camera.aspect, V.y - g.finger.y) < 0.4; if (seen) { hz.gone = 0.001; if (g.playing) { sfx.boing(); g.pop('😆', p); } } else if (q === 1 && hz.on > 2.2 + hz.n * 0.45) { hz.n++; const at = lines.reduce((a, b) => (Math.hypot(b.x1 - tx, b.y1 - ty) < Math.hypot(a.x1 - tx, a.y1 - ty) ? b : a), lines[0]); if (at) { lines.splice(lines.indexOf(at), 1); erase(at); bits.burst({ x: at.x1, y: at.y1, z: 0.5 }, [0xffffff, 0x7fd0ff], { n: 5, speed: 4, up: 5, size: 0.2 }); if (g.playing) sfx.knock(); } if (hz.n > 7 || !lines.length) { hz.gone = 0.001; g.oops('🐦', p, 0.2); } } } } }
}
function physics(p, dt) {
  p.vy -= 17 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.on = Math.max(0, p.on - dt);
  const hit = (s) => {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = dx * dx + dy * dy, k = clamp(((p.x - s.x1) * dx + (p.y - s.y1) * dy) / L, 0, 1), nx0 = p.x - (s.x1 + dx * k), ny0 = p.y - (s.y1 + dy * k), d2 = nx0 * nx0 + ny0 * ny0, rr = p.r + (s.pen === 'wall' ? 0 : 0.3); if (d2 >= rr * rr || d2 === 0) return;
    const d = Math.sqrt(d2), nx = nx0 / d, ny = ny0 / d; p.x += nx * (rr - d); p.y += ny * (rr - d); const vn = p.vx * nx + p.vy * ny; p.on = 0.12;
    if (s.pen === 'jelly' && vn < -1) { const up = Math.max(12.5, -vn * 0.95); p.vx += nx * (up - vn) + X.dir * 1.5; p.vy += ny * (up - vn); s.pop = 1; if (g.playing) { sfx.boing(); } bits.puff({ x: p.x, y: p.y - p.r, z: 0.5 }, 0xd9a6ff, { n: 5, speed: 3, size: 0.35 }); p.flip = 1; return; }
    if (vn < 0) { p.vx -= nx * vn; p.vy -= ny * vn; if (vn < -9 && g.playing) sfx.knock(); }
    const tx = -ny, ty = nx, vt = p.vx * tx + p.vy * ty, way = Math.abs(vt) > 1.5 ? Math.sign(vt) : Math.sign(tx * X.dir) || 1;
    if (s.pen === 'rainbow') { const a = Math.max(0, 15.5 - Math.abs(vt)) * 9 * dt; p.vx += tx * way * a; p.vy += ty * way * a; p.vy += 17 * ny * dt * 0.6; if (Math.random() < dt * 20) bits.puff({ x: p.x, y: p.y - 0.4, z: 0.6 }, pick([0xff5f8f, 0xffe14d, 0x6fd3ff, 0x7ed957]), { n: 1, speed: 0.8, size: 0.35 }); }
    else if (Math.abs(vt) < 5 && ny > 0.3) { p.vx += tx * Math.sign(tx * X.dir || 1) * 7 * dt; p.vy += ty * Math.sign(tx * X.dir || 1) * 7 * dt; } // flat lines still work
  };
  for (const s of lines) if (Math.abs(s.x1 - p.x) < 3 + p.r && Math.abs(s.y1 - p.y) < 3 + p.r) hit(s);
  for (const s of walls) if (Math.min(s.x1, s.x2) - 4 < p.x && Math.max(s.x1, s.x2) + 4 > p.x) hit(s);
  for (const b of X.balls) { if (b.gone) continue; const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy); if (d < 1.75 + p.r) { if (p === kingP) { b.gone = 0.001; b.vx = p.vx + X.dir * 6; if (g.playing) { sfx.boing(); sfx.whee(); g.pop('BONK!', b.m.position); } continue; } const nx = dx / d, ny = dy / d; p.x = b.x + nx * (1.75 + p.r); p.y = b.y + ny * (1.75 + p.r); p.vx = nx * 11 + X.dir * 4; p.vy = Math.abs(ny) * 9 + 6; b.wob = 1; p.flip = 1; if (g.playing) { sfx.boing(); sfx.giggle(); } } }
  const sp = Math.hypot(p.vx, p.vy); if (sp > 24) { p.vx *= 24 / sp; p.vy *= 24 / sp; }
}
function splash(x, big = 1) { bits.puff({ x, y: SEA + 0.4, z: 1 }, 0xd9f4ff, { n: 12 * big, speed: 3 * big, up: 10, size: 0.45 * big, g: 18, grow: 0.3, floor: SEA - 2 }); if (g.playing) sfx.splash(); }

g.update = (dt) => {
  const f = g.finger;
  if (g.playing && f.on && !ending) { const v = V.set(f.x, f.y, 0.5).unproject(g.camera).sub(g.camera.position), k = -g.camera.position.z / v.z; drawTo(g.camera.position.x + v.x * k, clamp(g.camera.position.y + v.y * k, SEA + 0.5, 11)); auto = null; tipT = 0; }
  else if (!auto) last = null;
  // on the title screen a line draws itself
  tipT += dt; if (!auto && !clearT && !ending && g.state === 'title' && tipT > 1 && !f.on) { if (lines.length > 70) { for (const l of lines.splice(0, 60)) erase(l); } choosePen(X.pen, false); auto = { at: 0, i: 0 }; last = null; tipT = 0; }
  if (auto) { auto.at += dt * 11; const w = X.way; let left = auto.at, i = 0; while (i < w.length - 1) { const L = Math.hypot(w[i + 1][0] - w[i][0], w[i + 1][1] - w[i][1]); if (left < L) { drawTo(lerp(w[i][0], w[i + 1][0], left / L), lerp(w[i][1], w[i + 1][1], left / L)); break; } left -= L; i++; } if (i === w.length - 1) { drawTo(...w[i]); auto = null; last = null; tipT = 0; } }
  if (lines.length > 3) ready = true; if (!clearT && !ending) trouble(dt);

  // penguins come out of the igloo, one after the other
  spawn -= dt; const mine = pals.filter((p) => p.st === stage && p.state !== 'home');
  if (spawn < 0 && !clearT && !kingP && mine.length < 5) { spawn = 1.25; newPal(); }
  let queue = 0;
  for (let i = pals.length - 1; i >= 0; i--) {
    const p = pals[i], o = p.o; p.t += dt;
    if (p.state === 'wait') { const spot = X.edge - X.dir * (1 + queue * 1.7), go = ready && (g.idle < 6 || !g.playing) && queue === 0 && Math.abs(p.x - spot) < 0.3 && p.t > 0.5; queue++; const dx = clamp(spot - p.x, -1, 1); p.x += dx * 5 * dt; p.y = X.from[1] + R + Math.abs(Math.sin(p.t * 9 + p.p)) * (Math.abs(dx) > 0.1 ? 0.25 : 0.08); o.rotation.set(0, X.dir * 0.9, Math.sin(p.t * 9 + p.p) * 0.12); if (go) { p.state = 'go'; p.vx = X.dir * 5; p.vy = 4; p.t = 0; if (g.playing) honk(rand(0.9, 1.3)); } }
    else if (p.state === 'go') {
      physics(p, dt / 2); physics(p, dt / 2); const sp = Math.hypot(p.vx, p.vy), d = p.vx >= 0 ? 1 : -1; p.flip = Math.max(0, (p.flip ?? 0) - dt * 1.7); p.lay = damp(p.lay, p.on > 0 ? 1 : 0.55, 8, dt); p.ang = damp(p.ang ?? 0, p.on > 0 ? Math.atan2(p.vy * d, Math.abs(p.vx)) : clamp(p.vy * 0.05 * d, -0.7, 0.7), 12, dt);
      o.rotation.set(0, d * 1.1, p.ang * 1 - d * p.lay * 1.2 - d * p.flip * TAU); p.slow = sp < 1 ? p.slow + dt : 0; if (p.slow > 1.4) { p.vy = 10; p.vx = X.dir * 6; p.slow = 0; p.flip = 1; if (g.playing) honk(1.5); }
      for (const q of X.fishes) if (!q.got && Math.hypot(q.o.position.x - p.x, q.o.position.y - p.y) < 1.5 + p.r * 0.5) { q.got = true; q.o.visible = false; total += 1; if (g.playing) { g.count('🐟', total); sfx.coin(total); g.pop('😋', q.o.position); } bits.burst(q.o.position, [0xffa62b, 0xffe14d], { n: 10, speed: 5, size: 0.25 }); }
      if (Math.abs(p.x - X.pool[0]) < 3.5 && p.y - p.r < X.pool[1] + 1.4 && p.y > X.pool[1] - 2) { if (p === kingP) { theEnd(); continue; } p.state = 'home'; const n = saved++; p.hx = X.pool[0] + ((n % 5) - 2) * 1.25; p.hz = n % 2 ? 0.7 : -0.7; X.home.push(p); if (g.playing) { sfx.splash(); sfx.coin(n + 3); g.pop(pick(['💦', '🥳', 'YAY!', '💙']), o.position); honk(1.2); tipT = Math.min(tipT, 3); } bits.puff({ x: p.x, y: X.pool[1] + 1.4, z: 1 }, 0xd9f4ff, { n: 12, speed: 3, up: 9, size: 0.4, g: 18, grow: 0.3, floor: X.pool[1] }); g.progress((stage + Math.min(1, saved / NEED)) / 4 - 0.02); if (saved >= NEED && !clearT && !kingP) { clearT = 0.001; g.confetti(60); if (g.playing) sfx.jingle(); } }
      else if (p.y < SEA || p.t > 16 || Math.abs(p.x - X.x0) > 30) { splash(p.x, p === kingP ? 2 : 1); if (g.playing && Math.random() < 0.5) g.pop(pick(['😂', '💦', '🤪']), o.position); p.state = 'back'; p.t = 0; p.bx = p.x; X.wet = (X.wet ?? 0) + 1; p.lift = p === kingP || X.wet % (X.wet > 7 ? 2 : 4) === 0; if (g.playing && X.wet % 5 === 0) g.oops(null, null, 0.1); if (p.lift) { whale.visible = true; p.bx = whaleX = X.x0 + X.dir * 5; if (g.playing) { sfx.grow(); g.pop('🐳', V.set(whaleX, SEA + 3, 0)); } } }
    } else if (p.state === 'hurt') { p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; o.rotation.z += dt * 14; if (p.y < SEA) { splash(p.x); p.state = 'back'; p.t = 0; p.bx = p.x; p.lift = false; }
    } else if (p.state === 'back') { const k = p.t / (p.lift ? 1.9 : 1.3), tx = p.lift ? X.pool[0] : X.edge - X.dir * 3, ty = p.lift ? X.pool[1] + 1.5 : X.from[1] + p.r; if (k < 0.35) { p.x = p.bx; p.y = SEA - 1.5; } else { const q = (k - 0.35) / 0.65; p.x = lerp(p.bx, tx, q); p.y = lerp(SEA, ty, q) + Math.sin(q * Math.PI) * 7; o.rotation.set(0, 0, q * TAU * 2); if (Math.random() < dt * 25) bits.puff({ x: p.x, y: p.y, z: 0 }, 0xd9f4ff, { n: 1, speed: 1, size: 0.3, g: 14, floor: SEA }); } if (k >= 1 && p.lift) { p.state = 'go'; p.t = 0; p.x = tx; p.y = ty; p.vx = 0; p.vy = -5; whale.visible = false; } else if (k >= 1) { p.state = 'wait'; p.t = 0; p.slow = 0; } }
    else if (p.state === 'home') { const w = S[p.st]; p.x = damp(p.x, p.hx, 6, dt); p.y = w.pool[1] + 1.5 + Math.abs(Math.sin(p.t * 5 + p.p)) * (clearT || ending ? 2 : 0.35); o.position.z = damp(o.position.z, p.hz, 6, dt); o.rotation.set(0, Math.sin(p.t * 2 + p.p) * 0.5, Math.sin(p.t * 6 + p.p) * 0.15); o.position.x = p.x; o.position.y = p.y; continue; }
    if (p !== kingP) o.position.set(p.x, p.y, 0); else { king.position.set(p.x, p.y, 0); king.rotation.copy(o.rotation); }
  }
  for (const l of lines) { if (l.pop > 0) { l.pop = Math.max(0, l.pop - dt * 4); l.o.scale.setScalar(1 + l.pop * 0.6); } }
  for (const s of S) { if (Math.abs(s.x0 - camX) > 50) continue; for (const b of s.balls) { if (b.gone) { b.gone += dt; b.m.position.set(b.x + b.vx * b.gone, b.y + 15 * b.gone - 13 * b.gone * b.gone, 3 * b.gone); b.m.rotation.z -= dt * 9; b.m.visible = b.m.position.y > SEA - 3; continue; } b.wob = damp(b.wob, 0, 4, dt); b.m.scale.set(1 + Math.sin(g.t * 30) * b.wob * 0.25, 1 - Math.sin(g.t * 30) * b.wob * 0.25 + Math.sin(g.t * 3) * 0.04, 1); } for (const q of s.fishes) if (!q.got) { q.o.position.y = q.y + Math.sin(g.t * 3 + q.o.position.x) * 0.25; q.o.rotation.y = Math.sin(g.t * 2 + q.y) * 0.6; } }

  if (clearT) { // everyone is in: on to the next place, or here comes the king
    clearT += dt; if (clearT > 1.9) {
      for (const p of [...pals]) if (p.st === stage && p.state !== 'home') { p.o.visible = false; pals.splice(pals.indexOf(p), 1); } for (const l of lines) erase(l); lines = []; clearT = 0; shark.visible = pecker.visible = false;
      if (stage < 3) begin(stage + 1); else { saved = 0; const k = newPal(); k.r = 1.9; k.state = 'go'; k.x = X.from[0]; k.y = X.from[1] + 1.9; k.vx = 0; k.hold = true; k.state = 'king'; k.o.visible = false; kingP = k; king.visible = true; king.scale.setScalar(1.95); ready = false; tipT = 0; g.shake(0.8); if (g.playing) { honk(0.5); g.pop('👑', k.o.position); sfx.grow(); } }
    }
  }
  if (kingP?.state === 'king') { king.position.set(X.from[0] - X.dir * 0.4, X.from[1] + 1.9 + Math.abs(Math.sin(g.t * 5)) * 0.3, 0); king.rotation.set(0, X.dir * 0.6, Math.sin(g.t * 5) * 0.08); if (ready && !f.on && !auto) { kingP.state = 'go'; kingP.t = 0; kingP.x = king.position.x; kingP.y = king.position.y; kingP.vx = X.dir * 6.5; kingP.vy = 4; if (g.playing) honk(0.6); } }
  if (ending) { ending += dt; king.position.y = X.pool[1] + 2.4 + Math.abs(Math.sin(g.t * 4)) * 1.4; king.rotation.set(0, 0, Math.sin(g.t * 6) * 0.15); if (Math.random() < dt * 14) bits.puff({ x: X.pool[0] + rand(-3, 3), y: X.pool[1] + 1.5, z: 1 }, 0xd9f4ff, { n: 2, speed: 2, up: 14, size: 0.4, g: 18, grow: 0.3, floor: SEA }); if (g.state === 'title' && ending > 5) g.reset(); }
  camX = damp(camX, ending ? X.pool[0] - X.dir * 3 : X.x0, 2.6, dt); g.look(camX, 0.4, ending ? 28 : 37, camX, ending ? -2 : -0.4, 0, 6, dt); cloudsM.position.x = Math.sin(g.t * 0.03) * 12;
  if (whale.visible) { const w = pals.find((p) => p.lift && p.state === 'back'); if (!w) whale.visible = false; else { whale.position.set(whaleX, SEA - 2.6 + Math.sin(clamp(w.t / 1.9, 0, 1) * Math.PI) * 2.8, 0); if (Math.random() < dt * 30) bits.puff({ x: whaleX, y: whale.position.y + 2, z: 0.5 }, 0xd9f4ff, { n: 2, speed: 1.5, up: 13, size: 0.45, g: 18, grow: 0.3, floor: SEA }); } }
  const near = (o) => Math.abs(o.position.x - camX) < 34; flock.sync(near); fishC.sync(near); for (const c of Object.values(inks)) c.sync(near); bits.update(dt);
};
function theEnd() { kingP.state = 'done'; ending = 0.001; g.slowmo(0.35, 0.8); g.shake(1.5); sfx.crash(2.5); for (let i = 0; i < 3; i++) { bits.puff({ x: X.pool[0], y: X.pool[1] + 1, z: 1 }, 0xd9f4ff, { n: 26, speed: 7, up: 18, size: 0.8, g: 18, grow: 0.4, floor: SEA }); } if (g.playing) { sfx.splash(); g.pop('💦 SPLASH! 💦', king.position); g.progress(1); g.later(2.2, () => g.win(g.stars(2, 6))); } king.position.x = X.pool[0]; }
const V = new THREE.Vector3();
g.start();
