// Hold to climb, let go to glide down. Pop balloons, fly through rings for a loop, bounce off everything.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeAnimal, makeHat, ANIMALS } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, scatter, shadow, clearGroup } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { clamp, damp, rand, pick, shuffle } from '../../shared/math.js';

const END = 780, TOP = 17, TAU = Math.PI * 2, COLORS = [0xff4d6d, 0xffb52e, 0xffe14d, 0x4cd97b, 0x45b8ff, 0xa66bff, 0xff7ad1];
const g = createGame({ id: 'balloon-plane', title: 'Balloon Plane', sky: ['#38a8ff', '#d9f5ff'], fov: 42, far: 260, fog: [110, 250], buttons: [{ key: 'up', icon: '⬆️', color: '#3d9bff' }], music: { bpm: 112, root: 294 } });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 130, puffs: 150 }), motor = makeMotor('triangle');

// ---------------------------------------------------------------- sea, islands, sky
const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 320).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2fb3e8 })); sea.position.z = -70; sea.renderOrder = 10; scene.add(sea);
const foam = scatter(scene, paint(new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2), 0x7fd6f5), 70, () => ({ x: rand(-40, END + 90), y: 0.05, z: rand(-60, 12), s: rand(0.7, 2), sx: 2.4, sz: 0.22, ry: 0 }), new THREE.MeshBasicMaterial({ color: 0x7fd6f5 })); // sparkles instead of 1,500 moving water points
const isle = join([blob(0, -0.6, 0, 7, 1.6, 5, 0xffe2a0, 2), blob(0, 0, 0, 5.4, 1.9, 3.8, 0x7ed957, 2)]);
const LONG = { axis: 'x', n: 5 };
const spots = Array.from({ length: 22 }, (_, i) => ({ x: i * 42 - 30 + rand(-8, 8), z: -rand(22, 75), s: rand(1.2, 2.8), ry: 0 }));
scatter(scene, isle, 22, (i) => spots[i], vcMat, LONG);
scatter(scene, GEO.palm(), 44, (i) => { const p = spots[i >> 1]; return { x: p.x + rand(-3, 3) * p.s, y: 1.4 * p.s, z: p.z + rand(-1.5, 1.5) * p.s, s: rand(1.3, 2.2) }; }, vcMat, LONG);
scatter(scene, GEO.hill(), 16, (i) => ({ x: i * 62 - 60, y: -4, z: -150, s: rand(16, 30), sx: 1.6, color: pick([0x7fd0d8, 0x92dcd6, 0x74c2dc]) }), vcMat, LONG);
const far = scatter(scene, GEO.cloud(), 16, () => ({ x: rand(-110, 140), y: rand(20, 55), z: -140, s: rand(3, 6), ry: 0 }));

// ---------------------------------------------------------------- plane
const plane = new THREE.Group(), turn = new THREE.Group(); turn.rotation.y = Math.PI / 2; plane.add(turn); scene.add(plane);
turn.add(new THREE.Mesh(join([
  blob(0, 0, 0, 0.95, 0.95, 2.3, 0xff4d5e, 3), blob(0, 0, 1.75, 0.72, 0.72, 0.55, 0xffd23f, 2), bx(7, 0.16, 1.5, 0, -0.35, 0.35, 0xffd23f), bx(1.2, 0.18, 1.52, 2.6, -0.35, 0.35, 0xffffff), bx(1.2, 0.18, 1.52, -2.6, -0.35, 0.35, 0xffffff),
  bx(2.7, 0.13, 0.8, 0, 0.2, -2.1, 0xffd23f), bx(0.15, 1.2, 0.85, 0, 0.8, -2.15, 0xffd23f), blob(0, 0.75, 0.75, 0.6, 0.45, 0.18, 0xc8f1ff, 2),
  ...[-1, 1].map((s) => cylY(0.07, 0.07, 0.8, 6, s * 0.6, -1.05, 0.7, 0xffffff)), ...[-1, 1].map((s) => blob(s * 0.6, -1.45, 0.7, 0.16, 0.32, 0.32, 0x33313f, 2)),
]), vcMat));
const prop = new THREE.Mesh(join([bx(0.24, 2.6, 0.08, 0, 0, 0, 0x5a4a7a), bx(2.6, 0.24, 0.08, 0, 0, 0, 0x5a4a7a), blob(0, 0, 0.1, 0.22, 0.22, 0.28, 0xffffff, 2)]), vcMat); prop.position.z = 2.3; turn.add(prop);
let pilot = null; const dark = shadow(6); scene.add(dark);

// ---------------------------------------------------------------- things in the air
const balloonGeo = join([blob(0, 0, 0, 0.95, 1.12, 0.95, 0xffffff, 2), (() => { const c = new THREE.ConeGeometry(0.2, 0.3, 8); c.translate(0, -1.2, 0); return paint(c, 0xffffff); })(), paint(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 4).translate(0, -2.1, 0), 0xffffff)]);
const balloonMat = COLORS.map((color) => new THREE.MeshLambertMaterial({ color }));
const ringGeo = new THREE.TorusGeometry(3.1, 0.34, 10, 36).rotateY(Math.PI / 2 - 0.5), ringMat = new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x7a5200 });
const cloudGeo = GEO.cloud(), cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x99a6b5 });
const basket = join([blob(0, 4.6, 0, 2.3, 2.6, 2.3, 0xff7ab8, 2), ...[0, 1, 2, 3].map((i) => { const t = new THREE.TorusGeometry(2.32, 0.2, 6, 24, Math.PI); t.scale(1, 1.13, 1); t.rotateZ(-Math.PI / 2); t.rotateY((i * TAU) / 4); t.translate(0, 4.6, 0); return paint(t, 0xffffff); }), bx(1.9, 1, 1.5, 0, 0, 0, 0xc98a4b), ...[-0.8, 0.8].map((x) => cylY(0.04, 0.04, 2, 4, x, 1.5, 0, 0x8a5a3a))]);
const whale = new THREE.Mesh(join([blob(0, 0, 0, 3.2, 1.8, 1.8, 0x4b7fd6, 3), blob(0.4, -0.7, 0, 2.7, 1.3, 1.5, 0xe6f1ff, 3), blob(-3.4, 0.7, 0.8, 0.9, 0.25, 0.8, 0x4b7fd6, 1), blob(-3.4, 0.7, -0.8, 0.9, 0.25, 0.8, 0x4b7fd6, 1), blob(1.9, 0.2, 1.48, 0.2, 0.26, 0.12, 0x1f1b2e, 1), blob(1.97, 0.3, 1.58, 0.07, 0.07, 0.05, 0xffffff, 1)]), vcMat); scene.add(whale);
const props = new THREE.Group(); scene.add(props);
let things = [], fans = [];
const FLIGHT = (x) => 9 + Math.sin(x * 0.045) * 4 + Math.sin(x * 0.11) * 1.6; // a nice wavy route: most things sit on it
function put(type, o, x, y, r) { o.position.set(x, y, 0); props.add(o); const t = { type, o, x, y, r, hit: false, vx: 0, vy: 0, spin: 0, p: rand(6) }; things.push(t); return t; }
const balloon = (x, y) => { const m = new THREE.Mesh(balloonGeo, balloonMat[things.length % 7]); m.userData.c = COLORS[things.length % 7]; put('balloon', m, x, y, 1.1); };

let x, y, vy, pops, loop, whaleT, dizzy, over, trail, flown;
g.reset = () => {
  clearGroup(props); things = []; x = 0; y = 9; vy = 0; pops = 0; loop = 0; whaleT = 2; dizzy = 0; over = false; trail = 0; flown = false; whale.userData.x = undefined; whale.userData.k = 0;
  if (pilot) turn.remove(pilot.root);
  pilot = makeAnimal(undefined, 0.78); pilot.root.position.set(0, -0.02, -0.35); turn.add(pilot.root);
  const kinds = shuffle(ANIMALS);
  for (let d = 26, i = 0; d < END - 30; d += 19, i++) {
    const f = FLIGHT(d);
    if (i % 6 === 3) { const m = new THREE.Mesh(ringGeo, ringMat); put('ring', m, d, clamp(f, 7, 12), 3.2); }
    else if (i % 6 === 5) { const b = new THREE.Group(), a = makeAnimal(kinds[i % kinds.length], 0.95); b.add(new THREE.Mesh(basket, vcMat)); a.root.position.y = 0.35; a.mood = 0.6; b.add(a.root); put('basket', b, d, clamp(f - 2, 4, 9), 2.4).a = a; }
    else if (i % 6 === 1) { const m = new THREE.Mesh(cloudGeo, cloudMat); m.scale.setScalar(1.15); put('cloud', m, d, f, 2.2); balloon(d + 7, FLIGHT(d + 7)); }
    else { const n = 5 + (i % 3); for (let k = 0; k < n; k++) balloon(d + (k % 3) * 2.5 - 2.5, FLIGHT(d) + (Math.floor(k / 3) - 0.6) * 2.7 + (k % 2) * 0.6); }
  }
  for (let k = 0; k < 40; k++) balloon(END + 5 + (k % 8) * 2.6, 4.5 + Math.floor(k / 8) * 2.7 + (k % 2) * 0.7); // the big finish
  const land = new THREE.Mesh(isle, vcMat); land.scale.set(4.5, 2, 3); land.position.set(END + 44, 0, -14); props.add(land);
  fans = shuffle(ANIMALS).slice(0, 6).map((k, i) => { const a = makeAnimal(k, 2); a.root.position.set(END + 30 + i * 5.5, 3.4, -10 - (i % 2) * 2); a.mood = 1; const h = makeHat('party'); h.position.y = 0.5; a.head.add(h); props.add(a.root); return a; });
  g.count('🎈', 0); g.progress(0, '✈️'); place(0, true);
};

function place(dt, snap = false) {
  const a = loop > 0 ? (1 - loop) * TAU : 0, R = 3.6;
  plane.position.set(x + Math.sin(a) * R, y + (1 - Math.cos(a)) * R, 0);
  plane.rotation.z = a + clamp(vy * 0.045, -0.4, 0.45) + dizzy * Math.sin(g.t * 24) * 0.5; plane.rotation.x = dizzy * Math.sin(g.t * 17) * 0.4 - 0.16;
  dark.position.set(plane.position.x, 0.5, 0); dark.scale.setScalar(clamp(7 - y * 0.25, 2.5, 7));
  g.look(x + 9, 6.4 + y * 0.42, 30, x + 7.5, 4.6 + y * 0.42, 0, 9, dt, snap); far.position.x = x * 0.92; sea.position.x = x;
}

function hit(t, p) {
  t.hit = true; const live = g.playing;
  if (t.type === 'balloon') {
    props.remove(t.o); bits.burst(t.o.position, [t.o.userData.c, 0xffffff], { n: 9, speed: 7, up: 5, size: 0.28, g: 12, floor: -5, vx: 8, life: 0.8 }); sfx.pop(pops);
    if (live) { pops++; g.count('🎈', pops); if (pops % 10 === 0) { g.pop(pick(['🥳', '🎉', 'POP!', '😍']), p); pilot.cheer = 1; sfx.giggle(); } }
  } else if (t.type === 'ring') {
    loop = 1; sfx.whee(); pilot.cheer = 1; bits.burst(t.o.position, [0xffd23f, 0xfff3a0], { n: 26, speed: 8, up: 8, size: 0.3, vx: 10, floor: -5 }); props.remove(t.o); if (live) g.pop('🌀', p);
  } else if (t.type === 'cloud') {
    bits.puff(t.o.position, 0xffffff, { n: 22, speed: 6, up: 5, size: 1, life: 1, vx: 7 }); props.remove(t.o); sfx.whoosh(); if (live) g.pop('💨', p);
  } else {
    t.vx = 26; t.vy = 9; t.spin = 6; dizzy = 1; vy = 5; sfx.boing(); sfx.giggle(); g.shake(0.4); t.a.mood = 1; if (live) g.pop('😂', p);
  }
}

g.update = (dt) => {
  if (g.state === 'title' && x > 220) g.reset();
  if (g.held.up) flown = true;
  const auto = !g.playing || !flown || g.idle > 5, won = g.state === 'won' || over;
  const next = things.find((t) => !t.hit && t.x > x + 5), aim = next ? clamp(next.y, 4, 15) : 9;
  if (auto || won) vy = damp(vy, clamp((aim - y) * 1.6, -7, 7), 4, dt);
  else {
    vy = damp(vy, g.held.up ? 10 : -4.5, 3.2, dt);
    // a little help: drift towards something close by
    if (next && next.x - x < 14 && Math.abs(next.y - y) < 4.5) vy += (next.y - y) * 2.4 * dt * 2;
  }
  if (loop <= 0) y += vy * dt;
  if (y > TOP) { y = TOP; vy = Math.min(vy, 0); }
  if (y < 2.2) { y = 2.2; vy = 11; sfx.splash(); sfx.boing(); dizzy = 0.6; pilot.cheer = 1; bits.puff({ x, y: 0.8, z: 0 }, 0xbfeaff, { n: 18, speed: 5, up: 9, size: 0.5, g: 18, vx: 10, grow: 0.3, floor: -3 }); if (g.playing) g.pop('💦', plane.position); }
  x += (won ? 11 : 13.5) * dt; loop = Math.max(0, loop - dt * 0.85); dizzy = damp(dizzy, 0, 2.2, dt);

  const p = plane.position;
  for (const t of things) {
    if (t.x < x - 45 || t.x > x + 60) { t.o.visible = false; continue; }
    t.o.visible = true;
    if (t.type === 'ring') t.o.scale.setScalar(1 + Math.sin(g.t * 5) * 0.05);
    if (t.a) t.a.update(dt);
    if (t.hit) { if (t.type === 'basket') { t.o.position.x += t.vx * dt; t.o.position.y += t.vy * dt; t.o.rotation.y += t.spin * dt; t.o.rotation.z = Math.sin(g.t * 7) * 0.25; t.vx *= 1 - dt; } continue; }
    t.o.position.y = t.y + Math.sin(g.t * 1.6 + t.p) * 0.3; if (t.type === 'balloon') t.o.rotation.z = Math.sin(g.t * 2 + t.p) * 0.12;
    const cy = t.type === 'basket' ? t.o.position.y + 2.4 : t.o.position.y;
    if (t.type === 'ring' ? Math.abs(p.x - t.x) < 1 && Math.abs(p.y - cy) < 3.4 : Math.abs(p.x - t.x) < t.r + 1.5 && Math.abs(p.y - cy) < t.r + (t.type === 'basket' ? 1.6 : 1)) hit(t, p);
  }
  // coloured smoke
  trail += dt; if (trail > 0.055) { trail = 0; bits.puff({ x: p.x - Math.cos(plane.rotation.z) * 2.6, y: p.y - Math.sin(plane.rotation.z) * 2.6, z: 0 }, COLORS[Math.floor(g.t * 6) % 7], { n: 1, speed: 0.2, up: 0.2, size: loop > 0 ? 0.55 : 0.34, life: loop > 0 ? 1.6 : 1, grow: 1 }); }
  // the whale says hello
  whaleT -= dt; if (whaleT < 0 && x < END - 50) { whaleT = rand(8, 12); whale.userData.x = x + 20; }
  const w = whale.userData.x !== undefined; whale.visible = w;
  if (w) { const k = (whale.userData.k = (whale.userData.k ?? 0) + dt * 0.55); whale.position.set(whale.userData.x + k * 14 - 4, -3 + Math.sin(k * Math.PI) * 9, -9); whale.rotation.z = 1 - k * 2; if (k > 1) { whale.userData.x = undefined; whale.userData.k = 0; bits.puff({ x: whale.position.x, y: 0.5, z: -9 }, 0xe2f7ff, { n: 16, speed: 5, up: 9, size: 0.7, g: 18, grow: 0.3, floor: -3 }); if (g.playing) sfx.splash(); } }
  foam.position.y = Math.sin(g.t * 1.5) * 0.04;

  if (x > END + 26 && !over) { over = true; pilot.mood = 1; loop = 1; sfx.whee(); g.later(1.4, () => { loop = 1; g.win(); }); }
  if (g.state === 'won' && x > END + 44) x = END + 44; // circle over the party island
  if (g.state === 'won' && loop <= 0 && Math.sin(g.t) > 0) loop = 1;
  prop.rotation.z += dt * 30; pilot.update(dt); if (x > END - 60) fans.forEach((f) => f.update(dt)); bits.update(dt);
  motor.set(g.playing ? 0.6 : 0, 95 + (g.held.up ? 45 : 0) + vy * 3); g.progress(x / (END + 26)); place(dt);
};
g.start();
