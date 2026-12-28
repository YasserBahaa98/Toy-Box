// Drag to fly anywhere on the screen, tap 💦 to drop water bombs. Four lands in a row: at every fork you choose where to go
// next, and each land has its own trouble. Get hit and the plane tumbles down; you float back in under a parachute.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeAnimal, makeHat, animalGeo, ANIMALS } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, scatter, shadow, clearGroup, makeCrowd, once, put } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { noise } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const LEN = 230, LANDS = 4, TAU = Math.PI * 2, COLORS = [0xff4d6d, 0xffb52e, 0xffe14d, 0x4cd97b, 0x45b8ff, 0xa66bff, 0xff7ad1];
const g = createGame({ id: 'balloon-plane', title: 'Balloon Plane', sky: ['#38a8ff', '#d9f5ff'], drag: true, fov: 42, far: 260, fog: [110, 250], buttons: [{ key: 'bomb', icon: '💦', color: '#3d9bff', tap: true }], music: { bpm: 112, root: 294 } });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 170, puffs: 190 }), motor = makeMotor('triangle');

// ---------------------------------------------------------------- five lands
const LAND = {
  sea: { icon: '🏝️', sky: [0x38a8ff, 0xd9f5ff], water: 0x2fb3e8, isle: 0x7ed957, sand: 0xffe2a0, plant: 'palm', hill: 0x7fd0d8, trouble: ['whale', 'gull', 'balloonrow'] },
  storm: { icon: '⛈️', sky: [0x39406b, 0x9aa8c8], water: 0x3f5f8f, isle: 0x5f8f6a, sand: 0xa8a08a, plant: 'pine', hill: 0x5f6f96, trouble: ['zap', 'zap', 'gull'] },
  volcano: { icon: '🌋', sky: [0x5a2340, 0xffa05a], water: 0xff6a2e, isle: 0x6c525f, sand: 0x8a6270, plant: 'rock', hill: 0x7a4553, trouble: ['fire', 'fire', 'rockrain'] },
  candy: { icon: '🍭', sky: [0xff8fc8, 0xfff0c9], water: 0xc98fe8, isle: 0xffb3d9, sand: 0xfff0d8, plant: 'tree', hill: 0xffa9cf, trouble: ['gum', 'gull', 'gum'] },
  space: { icon: '🚀', sky: [0x07102e, 0x4a3f8f], water: 0x3a3f7a, isle: 0xb9bdd6, sand: 0x8f94c2, plant: 'rock', hill: 0x5a5f9a, trouble: ['rockrain', 'ufo', 'ufo'] },
};
const AIR = { sea: 'meadow', storm: 'desert', volcano: 'lava', candy: 'candy', space: 'moon' };
const NAMES = Object.keys(LAND), CA = new THREE.Color(), CB = new THREE.Color();
const seaMat = new THREE.MeshLambertMaterial({ color: 0x2fb3e8 }), sea = put(scene, new THREE.PlaneGeometry(420, 320).rotateX(-Math.PI / 2), seaMat, 0, 0, -70); sea.renderOrder = 10;
const foamMat = new THREE.MeshBasicMaterial({ color: 0x7fd6f5 }), foam = scatter(scene, paint(new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2), 0xffffff), 60, () => ({ x: rand(-80, 100), y: 0.05, z: rand(-60, 12), s: rand(0.7, 2), sx: 2.4, sz: 0.22, ry: 0 }), foamMat);
const far = scatter(scene, GEO.cloud(), 16, () => ({ x: rand(-110, 140), y: rand(20, 55), z: -140, s: rand(3, 6), ry: 0 })), hillGeo = GEO.hill(), isleGeo = {}, geoP = {};
const isle = (k) => (isleGeo[k] ??= join([blob(0, -0.6, 0, 7, 1.6, 5, LAND[k].sand, 2), blob(0, 0, 0, 5.4, 1.9, 3.8, LAND[k].isle, 2)]));
const lands = []; let route; // each stretch builds its own scenery when it is chosen

// ---------------------------------------------------------------- plane
const plane = new THREE.Group(), turn = new THREE.Group(); turn.rotation.y = Math.PI / 2; plane.add(turn); scene.add(plane);
put(turn, join([blob(0, 0, 0, 0.95, 0.95, 2.3, 0xff4d5e, 3), blob(0, 0, 1.75, 0.72, 0.72, 0.55, 0xffd23f, 2), bx(7, 0.16, 1.5, 0, -0.35, 0.35, 0xffd23f), bx(1.2, 0.18, 1.52, 2.6, -0.35, 0.35, 0xffffff), bx(1.2, 0.18, 1.52, -2.6, -0.35, 0.35, 0xffffff), bx(2.7, 0.13, 0.8, 0, 0.2, -2.1, 0xffd23f), bx(0.15, 1.2, 0.85, 0, 0.8, -2.15, 0xffd23f), blob(0, 0.75, 0.75, 0.6, 0.45, 0.18, 0xc8f1ff, 2), ...[-1, 1].map((s) => cylY(0.07, 0.07, 0.8, 6, s * 0.6, -1.05, 0.7, 0xffffff)), ...[-1, 1].map((s) => blob(s * 0.6, -1.45, 0.7, 0.16, 0.32, 0.32, 0x33313f, 2))]), vcMat);
const prop = put(turn, join([bx(0.24, 2.6, 0.08, 0, 0, 0, 0x5a4a7a), bx(2.6, 0.24, 0.08, 0, 0, 0, 0x5a4a7a), blob(0, 0, 0.1, 0.22, 0.22, 0.28, 0xffffff, 2)]), vcMat, 0, 0, 2.3); let pilot = null; const dark = shadow(6); scene.add(dark);
const chute = put(scene, join([...Array.from({ length: 8 }, (_, i) => paint(new THREE.SphereGeometry(2.4, 3, 5, (i * TAU) / 8, TAU / 8, 0, 1.45), i % 2 ? 0xffffff : 0xff5f8f)), ...[-1, 1].map((s) => bx(0.05, 2.6, 0.05, 0, 0, 0, 0xffffff).rotateZ(s * 0.75).translate(s * 1.15, -0.6, 0))]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
const bubble = put(scene, new THREE.IcosahedronGeometry(3.7, 2), new THREE.MeshLambertMaterial({ color: 0xaef0ff, transparent: true, opacity: 0.35, depthWrite: false }));

// ---------------------------------------------------------------- things in the air
const balloons = COLORS.map((c) => makeCrowd(scene, join([blob(0, 0, 0, 0.95, 1.12, 0.95, c, 2), paint(new THREE.ConeGeometry(0.2, 0.3, 7).translate(0, -1.2, 0), c), cylY(0.03, 0.03, 1.7, 4, 0, -2.1, 0, 0xffffff)]), vcMat, 60));
const GEOS = {
  ring: paint(new THREE.TorusGeometry(3.3, 0.34, 8, 30).rotateY(Math.PI / 2 - 0.5), 0xffd23f),
  gull: join([blob(0, 0, 0, 1.3, 0.75, 0.75, 0xffffff, 2), blob(-1.05, 0.45, 0, 0.6, 0.6, 0.55, 0xffffff, 1), paint(new THREE.ConeGeometry(0.22, 0.7, 6).rotateZ(Math.PI / 2).translate(-1.8, 0.35, 0), 0xffa62b), ...[-1, 1].flatMap((s) => [blob(-1.25, 0.65, s * 0.4, 0.14, 0.17, 0.08, 0x1f1b2e, 0), bx(0.4, 0.1, 0.1, 0, 0, 0, 0x1f1b2e).rotateZ(-0.4).translate(-1.3, 0.88, s * 0.45), blob(0.1, 0.35, s * 1.3, 0.55, 0.14, 1.1, 0xd9e3f2, 1)])]),
  zap: join([blob(0, 0, 0, 2.2, 1.1, 1.2, 0x565f80, 1), blob(1.8, -0.2, 0, 1.3, 0.8, 0.9, 0x4a5270, 1), blob(-1.8, -0.2, 0, 1.3, 0.8, 0.9, 0x4a5270, 1), blob(0.4, 0.7, 0, 1.2, 0.8, 0.9, 0x68729a, 1), ...[-1, 1].flatMap((s) => [blob(s * 0.7, 0.15, 1.15, 0.3, 0.34, 0.15, 0xffffff, 1), blob(s * 0.62, 0.1, 1.28, 0.14, 0.18, 0.08, 0x1f1b2e, 0), bx(0.6, 0.14, 0.15, 0, 0, 0, 0x1f1b2e).rotateZ(s * 0.4).translate(s * 0.7, 0.6, 1.2)])]),
  fire: join([blob(0, 0, 0, 1.2, 1.2, 1.2, 0xff5a1f, 1), blob(0, -0.8, 0, 0.8, 1.3, 0.8, 0xffa62b, 1), blob(0, -1.5, 0, 0.4, 1.1, 0.4, 0xffe14d, 0), ...[-1, 1].map((s) => blob(s * 0.4, 0.25, 1.05, 0.2, 0.26, 0.12, 0x2b1420, 0))]),
  rock: join([blob(0, 0, 0, 1.4, 1.25, 1.3, 0x8f8494, 0), blob(0.7, 0.5, 0.6, 0.6, 0.5, 0.5, 0x7a7082, 0), blob(-0.7, -0.4, 0.7, 0.45, 0.4, 0.4, 0xa89cae, 0)]),
  gum: join([blob(0, 0, 0, 1.9, 1.9, 1.7, 0xff7ad1, 2), blob(-0.7, 0.8, 1.2, 0.4, 0.3, 0.2, 0xffffff, 1), ...[-1, 1].map((s) => blob(s * 0.55, 0.05, 1.6, 0.17, 0.22, 0.1, 0x1f1b2e, 0))]),
  ufo: join([blob(0, 0, 0, 2.2, 0.55, 2, 0xa9b6d6, 2), blob(0, 0.5, 0, 1, 0.9, 1, 0x8ff0c0, 2), ...[0, 1, 2, 3, 4, 5].map((i) => blob(Math.cos(i * 1.047) * 1.9, -0.1, Math.sin(i * 1.047) * 1.7, 0.2, 0.2, 0.2, i % 2 ? 0xffe14d : 0xff5f8f, 0))]),
  spike: join([paint(new THREE.ConeGeometry(4.6, 14, 7).translate(0, 7, 0), 0xffffff), blob(0, 0, 0, 5.2, 1.6, 4, 0xe0d8e8, 1)]),
  shield: join([blob(0, 0, 0, 1, 1, 1, 0xaef0ff, 2), blob(0, 0, 0.9, 0.5, 0.5, 0.2, 0xffffff, 1)]), magnet: join([paint(new THREE.TorusGeometry(0.75, 0.27, 7, 14, Math.PI), 0xff3b4e), ...[-1, 1].flatMap((s) => [bx(0.5, 0.6, 0.5, s * 0.75, -0.3, 0, 0xff3b4e), bx(0.52, 0.4, 0.52, s * 0.75, -0.78, 0, 0xffffff)])]),
  rocket: join([cylY(0.45, 0.45, 1.6, 10, 0, 0, 0, 0xffffff), cylY(0, 0.45, 0.8, 10, 0, 1.2, 0, 0xff4d5e), bx(1.5, 0.6, 0.1, 0, -0.6, 0, 0xff4d5e)]),
};
const basketGeo = join([blob(0, 4.6, 0, 2.3, 2.6, 2.3, 0xff7ab8, 2), ...[0, 1, 2, 3].map((i) => paint(new THREE.TorusGeometry(2.32, 0.2, 5, 18, Math.PI).scale(1, 1.13, 1).rotateZ(-Math.PI / 2).rotateY((i * TAU) / 4).translate(0, 4.6, 0), 0xffffff)), bx(1.9, 1, 1.5, 0, 0, 0, 0xc98a4b), ...[-0.8, 0.8].map((x) => cylY(0.04, 0.04, 2, 4, x, 1.5, 0, 0x8a5a3a))]);
const whale = put(scene, join([blob(0, 0, 0, 3.2, 1.8, 1.8, 0x4b7fd6, 2), blob(0.4, -0.7, 0, 2.7, 1.3, 1.5, 0xe6f1ff, 2), blob(-3.4, 0.7, 0.8, 0.9, 0.25, 0.8, 0x4b7fd6, 1), blob(-3.4, 0.7, -0.8, 0.9, 0.25, 0.8, 0x4b7fd6, 1), blob(1.9, 0.2, 1.48, 0.2, 0.26, 0.12, 0x1f1b2e, 1), blob(1.97, 0.3, 1.58, 0.07, 0.07, 0.05, 0xffffff, 1)]), vcMat); whale.scale.setScalar(1.5);
const props = new THREE.Group(); scene.add(props); let things = [], fans = [], bombs = [];
const drops = makeCrowd(scene, join([blob(0, 0, 0, 0.55, 0.65, 0.55, 0x4cc3ff, 1), paint(new THREE.ConeGeometry(0.35, 0.7, 7).translate(0, 0.75, 0), 0x4cc3ff)]), vcMat, 12);
const HURT = { gull: '🐦💫', zap: '⚡😵', fire: '🔥😵', rock: '💥', ufo: '👽💥', spike: '⛰️💥', gum: 'BOING!' };
function thing(type, o, x, y, r, more = {}) { o.position.set(x, y, 0); const t = { type, o, x, y, r, hit: false, vx: 0, vy: 0, p: rand(6), bad: type in HURT, ...more }; things.push(t); return t; }
const mesh = (k) => { const m = new THREE.Mesh(GEOS[k], vcMat); props.add(m); return m; };
function balloon(x, y) { const i = things.length % 7, o = balloons[i].add(); o.scale.setScalar(1); o.visible = true; thing('balloon', o, x, y, 1.2, { c: COLORS[i] }); }
const SHAPE = [(q) => { for (let i = 0; i < 8; i++) q(i * 2.2, Math.sin(i * 0.8) * 2.4); }, (q) => { for (let i = 0; i < 9; i++) q(Math.cos((i / 9) * TAU) * 3.4 + 4, Math.sin((i / 9) * TAU) * 3.2); }, (q) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) q(i * 2.4, (r - 1) * 2.7); }, (q) => { for (let i = 0; i < 4; i++) { q(i * 2.2, i * 2 - 3); if (i) q(i * 2.2, 3 - i * 2 + 0.01); } }, (q) => { for (let i = 0; i < 7; i++) q(Math.abs(i - 3) * 1.8, (i - 3) * 1.9); }];
const shapes = dealer(SHAPE);
/** Fill one stretch: scenery, balloons in made-up shapes, trouble, friends to rescue, presents. */
function buildLand(n, name) {
  const L = LAND[name], x0 = n * LEN, grp = new THREE.Group(); scene.add(grp); lands[n] = { name, grp }; route[n] = name; const LONG = { axis: 'x', n: 3 }, spots = Array.from({ length: 9 }, (_, i) => ({ x: x0 + i * 26 + rand(-8, 8), z: -rand(22, 75), s: rand(1.2, 2.8), ry: 0 }));
  scatter(grp, isle(name), 9, (i) => spots[i], vcMat, LONG); scatter(grp, (geoP[L.plant] ??= GEO[L.plant]()), 22, (i) => { const p = spots[Math.floor(i / 2.5)]; return { x: p.x + rand(-3, 3) * p.s, y: 1.4 * p.s, z: p.z + rand(-1.5, 1.5) * p.s, s: rand(1.3, 2.2) }; }, vcMat, LONG); scatter(grp, hillGeo, 6, (i) => ({ x: x0 + i * 44 + 40, y: -4, z: -150, s: rand(16, 30), sx: 1.6, sy: name === 'volcano' ? 1.5 : 1, color: L.hill }), vcMat);
  const from = x0 + (n ? 34 : 30), to = x0 + LEN - 22, trouble = dealer(L.trouble), what = dealer(['shape', 'trouble', 'shape', 'trouble', 'rescue', 'trouble', 'ring', 'gift', 'spike', 'shape', 'trouble']);
  for (let x = from; x < to;) {
    const w = what(), y = rand(5, 14);
    if (w === 'shape') { shapes()((a, b) => balloon(x + a, clamp(y + b, 3, 17))); x += 21; } else if (w === 'ring') { for (let i = 0; i < 3; i++) thing('ring', mesh('ring'), x + i * 8, clamp(y + Math.sin(i + y) * 2, 5, 14), 3.3); x += 26; }
    else if (w === 'rescue') { const b = new THREE.Group(), kind = pick(ANIMALS); put(b, basketGeo, vcMat); put(b, animalGeo(kind), vcMat, 0, 0.35, 0).scale.setScalar(0.95); props.add(b); thing('rescue', b, x + 3, rand(4, 10), 2.4, { kind }); x += 13; } else if (w === 'gift') { const k = pick(['shield', 'magnet', 'rocket']); thing('gift', mesh(k), x + 2, y, 1.4, { k }); x += 10; }
    else if (w === 'spike') { const m = mesh('spike'), up = Math.random() < 0.3; m.scale.set(0.8, rand(0.55, 0.9), 0.8); m.material = new THREE.MeshLambertMaterial({ vertexColors: true, color: L.hill }); const h = 14 * m.scale.y; thing('spike', m, x + 4, up ? 19.5 : 0, 1, { h, up }); if (up) m.rotation.z = Math.PI; for (let i = 0; i < 4; i++) balloon(x - 1 + i * 3, up ? 4 : clamp(h + 3, 4, 16)); x += 20; }
    else { const k = trouble(); if (k === 'gull') { const n2 = 2 + Math.floor(rand(2)); for (let i = 0; i < n2; i++) thing('gull', mesh('gull'), x + i * 5, clamp(y + (i % 2 ? -3 : 3), 3, 16), 1.3, { fly: 5 }); x += 17; } else if (k === 'zap') { thing('zap', mesh('zap'), x + 2, rand(8, 16), 2, {}); x += 15; } else if (k === 'fire') { for (let i = 0; i < 2; i++) thing('fire', mesh('fire'), x + i * 7, 0, 1.2, { jump: 1 }); x += 17; } else if (k === 'rockrain') { for (let i = 0; i < 3; i++) thing('rock', mesh('rock'), x + i * 5, 26, 1.3, { fall: rand(20, 28) }); x += 17; } else if (k === 'gum') { thing('gum', mesh('gum'), x + 2, y, 2, {}); x += 12; } else if (k === 'ufo') { thing('ufo', mesh('ufo'), x + 3, y, 1.9, { hunt: 1 }); x += 15; } else if (k === 'whale') { thing('whale', new THREE.Object3D(), x + 6, 0, 3, { bad: false }); x += 14; } else { for (let i = 0; i < 6; i++) balloon(x + i * 2, y); x += 14; } }
  }
}

let x, y, vy, px, tx, ty, score, saved, loop, dizzy, over, trail, down, safe, shield, magnet, rocket, now, forkAt, mixT, whaleT, boss, pals;
g.reset = () => {
  clearGroup(props); for (const l of lands) if (l) { clearGroup(l.grp); scene.remove(l.grp); } lands.length = 0; route = []; things = []; bombs = []; balloons.forEach((b) => b.clear()); drops.clear(); for (let i = 0; i < 6; i++) { const o = drops.add(); o.visible = false; bombs.push({ o, t: 0, vx: 0, vy: 0 }); }
  x = 0; y = ty = 9; px = tx = 0; vy = score = saved = loop = dizzy = trail = down = shield = magnet = rocket = mixT = 0; over = false; safe = 2; now = 0; whaleT = null; whale.visible = chute.visible = bubble.visible = false; forkAt = 1; pals = []; boss = null; plane.visible = true;
  if (pilot) turn.remove(pilot.root); pilot = makeAnimal(undefined, 0.78); pilot.root.position.set(0, -0.02, -0.35); turn.add(pilot.root);
  buildLand(0, pick(NAMES)); paintSky(1); g.count('🎈', 0); g.progress(0, '✈️'); place(0, true);
};
let mixFrom = null;
function paintSky(k) { const a = mixFrom ? LAND[mixFrom] : LAND[route[now]], b = LAND[route[now]], m = (u, v) => CA.set(u).lerp(CB.set(v), k).getHexString(); g.sky(`#${m(a.sky[0], b.sky[0])}`, `#${m(a.sky[1], b.sky[1])}`); g.air(AIR[route[now]]); seaMat.color.set(a.water).lerp(CB.set(b.water), k); foamMat.color.copy(seaMat.color).lerp(CB.set(0xffffff), 0.35); }
function fork() { const three = shuffle(NAMES.filter((n) => n !== route.at(-1))).slice(0, 3), n = forkAt++, go = (i) => { buildLand(n, three[i]); if (g.playing) sfx.whee(); }; if (g.playing) g.choose(three.map((k) => ({ icon: LAND[k].icon })), go); else go(0); }
function finale() { // the party island, and a wall of balloons in front of it
  const e = LANDS * LEN; for (let k = 0; k < 40; k++) balloon(e + 5 + (k % 8) * 2.6, 4.5 + Math.floor(k / 8) * 2.7 + (k % 2) * 0.7); const land = put(props, isle(route.at(-1)), vcMat, e + 44, 0, -14); land.scale.set(4.5, 2, 3); boss = true;
  fans = [...pals, ...shuffle(ANIMALS)].slice(0, 7).map((k, i) => { const a = makeAnimal(k, 2); a.root.position.set(e + 29 + i * 5, 3.4, -10 - (i % 2) * 2); a.mood = 1; const h = makeHat('party'); h.position.y = 0.5; a.head.add(h); props.add(a.root); return a; });
}
g.press = (key) => { if (key === 'bomb' && !down) { const b = bombs.find((q) => q.t <= 0); if (!b) return; b.t = 2.5; b.vx = 17; b.vy = -2; b.o.visible = true; b.o.position.set(plane.position.x, plane.position.y - 1.3, 0); sfx.pop(10); } };
/** Hit! The plane spins into the deep and balloons fly away. */
function crash(t) {
  if (down || safe > 0 || over || g.state === 'won' || rocket > 0) return; if (shield > 0) { shield = 0; safe = 1.5; sfx.pop(2); bits.puff(plane.position, 0xaef0ff, { n: 16, speed: 6, up: 5, size: 0.7 }); if (g.playing) g.pop('🫧', plane.position); return; }
  down = 3.2; vy = 4; loop = 0; const lost = Math.min(5, score); if (g.playing) { score -= lost; g.count('🎈', score); sfx.crash(1.5); g.oops(HURT[t.type], plane.position, 1); g.slowmo(0.4, 0.4); for (let i = 0; i < lost; i++) bits.puff({ x: plane.position.x + rand(-1, 1), y: plane.position.y + 1, z: 0 }, COLORS[i], { n: 1, speed: 2, up: 14, size: 0.9, life: 1.8, grow: 0.1 }); } bits.burst(plane.position, [0xff4d5e, 0xffd23f, 0x33313f], { n: 18, speed: 7, up: 9, size: 0.35, floor: -5 });
}

function place(dt, snap = false) {
  const a = loop > 0 ? (1 - loop) * TAU : 0, R = 3.2; if (!down) { plane.position.set(x + px + Math.sin(a) * R, y + (1 - Math.cos(a)) * R, 0); plane.rotation.z = a + clamp(vy * 0.05, -0.55, 0.55) + dizzy * Math.sin(g.t * 24) * 0.5; plane.rotation.x = dizzy * Math.sin(g.t * 17) * 0.4 - 0.16; }
  g.wake(plane.position, 12, 0, 6); dark.position.set(plane.position.x, 0.5, 0); dark.scale.setScalar(clamp(7 - plane.position.y * 0.25, 2.5, 7)); plane.visible = !(safe > 0 && g.playing && Math.sin(g.t * 26) < -0.4); g.look(x + 9, 10.2, 29, x + 8.5, 8.4, 0, 9, dt, snap); far.position.x = x * 0.92; sea.position.x = x; foam.position.x = Math.floor(x / 60) * 60;
}

function hit(t, p) {
  const live = g.playing;
  if (t.type === 'gum') { if (g.t - (t.at ?? -9) < 0.6) return; t.at = g.t; vy = (p.y > t.o.position.y ? 1 : -1) * 16; dizzy = 1; ty = clamp(y + vy * 0.5, 3, 16); sfx.boing(); if (live) { sfx.giggle(); g.pop('BOING!', p); } return; }
  if (t.bad) { if (!down && safe <= 0 && !over) { crash(t); if (t.type !== 'spike') t.hit = true; } return; } t.hit = true;
  if (t.type === 'balloon') { t.o.visible = false; bits.burst(t.o.position, [t.c, 0xffffff], { n: 8, speed: 7, up: 5, size: 0.28, g: 12, floor: -5, vx: 8, life: 0.8 }); sfx.pop(score); if (live) { g.count('🎈', ++score); if (score % 12 === 0) { g.pop(pick(['🥳', '🎉', 'POP!', '😍']), p); pilot.cheer = 1; sfx.giggle(); } } }
  else if (t.type === 'ring') { t.o.visible = false; loop = 1; sfx.whee(); pilot.cheer = 1; bits.burst(t.o.position, [0xffd23f, 0xfff3a0], { n: 22, speed: 8, up: 8, size: 0.3, vx: 10, floor: -5 }); if (live) { score += 3; g.count('🎈', score); g.pop('🌀 +3', p); } }
  else if (t.type === 'gift') { t.o.visible = false; sfx.grow(); if (live) g.pop({ shield: '🫧', magnet: '🧲', rocket: '🚀' }[t.k], p); if (t.k === 'shield') shield = 14; else if (t.k === 'magnet') magnet = 10; else { rocket = 3.2; sfx.whoosh(); } }
  else if (t.type === 'rescue') { t.out = 1; saved++; pals.push(t.kind); sfx.jingle(); if (live) { score += 5; g.count('🎈', score); g.pop('💛 +5', p); } }
}
function splat(t) { // a water bomb hits something
  if (t.type === 'balloon' || t.type === 'rescue') return false; t.hit = true; bits.puff(t.o.position, 0x9be0ff, { n: 14, speed: 5, up: 6, size: 0.7 }); sfx.splash(); if (t.type === 'fire') { t.o.visible = false; g.pop('💨', t.o.position); noise({ d: 0.5, v: 0.2, f: 3000, f2: 900 }); } else { t.vx = 14; t.vy = 8; t.out = 1; g.pop(pick(['💦😂', 'SPLASH!', '🚿']), t.o.position); sfx.giggle(); } if (g.playing) { score += 2; g.count('🎈', score); } return true;
}

g.update = (dt) => {
  if (g.state === 'title' && x > LEN * 1.6) g.reset(); const demo = g.state === 'title', won = g.state === 'won' || over, END = LANDS * LEN, f = g.finger; safe = Math.max(0, safe - dt); shield = Math.max(0, shield - dt); magnet = Math.max(0, magnet - dt); rocket = Math.max(0, rocket - dt);
  const idle = g.playing && !g.finger.on && g.idle > 4 && !won; // nobody flies: hover on the spot and wait
  if (f.on && g.playing && !won) { V.set(f.x, f.y, 0.5).unproject(g.camera).sub(g.camera.position); const k = -g.camera.position.z / V.z; tx = clamp(g.camera.position.x + V.x * k - x + 2, -8, 20); ty = clamp(g.camera.position.y + V.y * k + 1, 1, 17); }
  else if (demo || won) { const next = things.find((t) => !t.hit && t.x > x + px + 4 && !t.bad); ty = next && !won ? clamp(next.y, 4, 15) : 9; tx = 0; const b = things.find((t) => t.bad && !t.hit && t.o.visible && Math.abs(t.o.position.x - x - px - 6) < 6 && Math.abs(t.o.position.y - y) < 4); if (b) ty = b.o.position.y > 9 ? 4 : 15; }
  const was = y; if (!down && loop <= 0) { y = damp(y, ty, 4.2, dt); vy = dt > 0 ? (y - was) / dt : 0; } if (!down) px = damp(px, tx, 3, dt); if (y < 2.4 && !down) { y = 2.4; ty = Math.max(ty, 6); dizzy = 0.6; bits.puff({ x: x + px, y: 0.8, z: 0 }, seaMat.color, { n: 14, speed: 5, up: 9, size: 0.5, g: 18, vx: 10, grow: 0.3, floor: -3 }); if (g.playing) sfx.splash(); if (route[now] === 'volcano' && g.playing) crash({ type: 'fire' }); }
  const speed = idle || down > 1.2 ? 2 : won ? 11 : rocket > 0 ? 26 : 14; x += (idle ? 0 : speed) * dt; loop = Math.max(0, loop - dt * 0.95); dizzy = damp(dizzy, 0, 2.2, dt);
  if (down) { // down it goes, then back under a parachute
    down -= dt; const p = plane.position; if (down > 1.7) { vy -= 17 * dt; p.y += vy * dt; p.x += 9 * dt; plane.rotation.z -= dt * 9; plane.rotation.x += dt * 5; bits.puff(p, 0x4a4757, { n: 1, speed: 0.6, up: 2, size: 0.7, life: 1.1 }); if (p.y < 0 && !crash.wet) { crash.wet = true; bits.puff({ x: p.x, y: 0.5, z: 0 }, seaMat.color, { n: 22, speed: 5, up: 14, size: 0.7, g: 19, grow: 0.3, floor: -3 }); if (g.playing) sfx.splash(); } }
    else { crash.wet = false; const k = 1 - down / 1.7; chute.visible = true; p.set(x + 1, lerp(24, 10, k), 0); plane.rotation.set(0, 0, Math.sin(g.t * 4) * 0.25); chute.position.set(p.x, p.y + 3.4, 0); chute.rotation.z = plane.rotation.z * 0.6; if (down <= 0) { down = 0; safe = 2.4; chute.visible = false; px = 1; y = ty = 10; vy = 0; sfx.pop(9); if (g.playing) g.pop('👍', p); } }
  }
  if (!won) { const at = Math.floor(clamp(x / LEN, 0, LANDS - 1)); if (at !== now && route[at]) { mixFrom = route[now]; now = at; mixT = 1; if (g.playing) g.pop(LAND[route[now]].icon, null); } if (forkAt < LANDS && x > forkAt * LEN - 40 && !g.choosing && !down) fork(); if (forkAt >= LANDS && !boss && x > END - 60) finale(); }
  if (mixT > 0) { mixT = Math.max(0, mixT - dt * 0.7); paintSky(1 - mixT); if (!mixT) mixFrom = null; }

  const p = plane.position;
  for (const t of things) {
    const o = t.o; if (t.x < x - 50) { if (o.visible) { o.visible = false; t.hit = true; } continue; } if (t.x > x + 60) { o.visible = false; continue; } if (!t.hit && !t.off) { o.visible = true; }
    if (t.hit) { if (t.out) { t.vy -= 14 * dt; if (t.type === 'rescue') { o.position.x += 20 * dt; o.position.y += 9 * dt; o.rotation.y += dt * 5; } else { o.position.x += t.vx * dt; o.position.y += t.vy * dt; o.rotation.z += dt * 8; } } else if (t.bad && t.type !== 'spike') o.visible = false; continue; }
    const live = x + 34 > t.x; if (t.type === 'gull') { if (live) t.x -= t.fly * dt; o.position.set(t.x, t.y + Math.sin(g.t * 3 + t.p) * 1.4, 0); o.scale.y = 1 + Math.sin(g.t * 16 + t.p) * 0.18; o.rotation.z = Math.sin(g.t * 16 + t.p) * 0.08; }
    else if (t.type === 'fire') { const k = (g.t * 0.45 + t.p) % 1.4; o.position.set(t.x, k < 1 ? Math.sin(k * Math.PI) * 14 - 2 : -4, 0); o.rotation.z = k > 0.5 ? Math.PI : 0; if (k < 1 && Math.random() < dt * 14) bits.puff(o.position, 0xffa62b, { n: 1, speed: 0.8, size: 0.5, life: 0.5 }); }
    else if (t.type === 'rock') { if (x + px + t.fall > t.x) { t.vy -= 7 * dt; t.y += t.vy * dt; } o.position.set(t.x, t.y, 0); o.rotation.x += dt * 3; o.rotation.z += dt * 2; if (t.y < -2) { t.hit = true; if (g.playing) sfx.splash(); bits.puff({ x: t.x, y: 0.5, z: 0 }, seaMat.color, { n: 10, speed: 3, up: 9, size: 0.5, g: 18, floor: -3 }); } }
    else if (t.type === 'ufo') { if (live) t.y = damp(t.y, y, 0.55, dt); o.position.set(t.x, t.y + Math.sin(g.t * 3) * 0.4, 0); o.rotation.y += dt * 4; }
    else if (t.type === 'zap') { o.position.y = t.y + Math.sin(g.t + t.p) * 0.5; const k = (g.t + t.p) % 2.2; t.zap = k < 0.75; if (t.zap) { if (Math.random() < dt * 40) bits.burst({ x: t.x + rand(-0.6, 0.6), y: o.position.y - 1.5 - rand(9), z: 0.5 }, [0xfff27a, 0xffffff], { n: 2, speed: 2, up: 0.5, size: 0.4, life: 0.3, g: 0, floor: -9 }); if (!t.snd && g.playing && live) { t.snd = 1; sfx.zap(); } } else t.snd = 0; o.scale.setScalar(t.zap ? 1.12 : 1 + Math.max(0, k - 1.7) * Math.sin(g.t * 50) * 0.2); }
    else if (t.type === 'whale') { if (x + px + 15 > t.x && whaleT === null) { whaleT = 0; whale.userData.x = t.x - 4; t.hit = true; } continue; }
    else if (t.type === 'gift' || t.type === 'ring') { o.position.y = t.y + Math.sin(g.t * 2 + t.p) * 0.4; if (t.type === 'gift') o.rotation.y += dt * 2; else o.scale.setScalar(1 + Math.sin(g.t * 5) * 0.05); }
    else if (t.type !== 'spike') { o.position.y = t.y + Math.sin(g.t * 1.6 + t.p) * 0.3; if (t.type === 'balloon') { o.rotation.z = Math.sin(g.t * 2 + t.p) * 0.12; if (magnet > 0 && Math.hypot(p.x - t.x, p.y - t.y) < 11) { t.x = damp(t.x, p.x, 5, dt); t.y = damp(t.y, p.y, 5, dt); o.position.x = t.x; } } }
    const cy = t.type === 'rescue' ? o.position.y + 2.4 : o.position.y, dx = Math.abs(p.x - t.x), dy = Math.abs(p.y - cy); if (!down) {
      if (t.type === 'spike') { const k = 1 - clamp(t.up ? (19.5 - p.y) / t.h : p.y / t.h, 0, 1); if (k > 0 && dx < 3.4 * k + 1) hit(t, p); } else if (t.type === 'zap' && t.zap && dx < 1.6 && p.y < o.position.y) hit(t, p); else if (dx < t.r + (t.bad ? 1.1 : 1.7) && dy < t.r + (t.type === 'rescue' ? 1.8 : t.bad ? 0.5 : 1.2)) hit(t, p);
    }
    if (!t.hit) for (const b of bombs) if (b.t > 0 && Math.hypot(b.o.position.x - t.x, b.o.position.y - cy) < t.r + 1.2 && t.type !== 'spike' && t.type !== 'ring' && t.type !== 'gift' && splat(t)) { b.t = 0; b.o.visible = false; break; }
  }
  for (const b of bombs) if (b.t > 0) { b.t -= dt; b.vy -= 20 * dt; b.o.position.x += b.vx * dt; b.o.position.y += b.vy * dt; b.o.rotation.z = 0.5; if (b.o.position.y < 0.2 || b.t <= 0) { b.t = 0; b.o.visible = false; bits.puff(b.o.position, 0xbfeaff, { n: 10, speed: 3, up: 8, size: 0.4, g: 18, floor: -3 }); if (g.playing) sfx.splash(); } }
  if (whaleT !== null) { whaleT += dt * 0.55; const k = whaleT; whale.visible = true; whale.position.set(whale.userData.x + k * 14 - 4, -3 + Math.sin(k * Math.PI) * 10, -2); whale.rotation.z = 1 - k * 2; if (Math.abs(p.x - whale.position.x) < 4.5 && Math.abs(p.y - whale.position.y) < 3 && !down) { vy = 14; ty = 15; dizzy = 1; if (g.t - (whale.at ?? 0) > 1.5) { whale.at = g.t; sfx.boing(); if (g.playing) g.pop('🐳 BOING!', p); } } if (k > 1) { whale.visible = false; whaleT = null; bits.puff({ x: whale.position.x, y: 0.5, z: -2 }, 0xe2f7ff, { n: 16, speed: 5, up: 9, size: 0.7, g: 18, grow: 0.3, floor: -3 }); if (g.playing) sfx.splash(); } }
  if (!down) { trail += dt; if (trail > 0.055) { trail = 0; bits.puff({ x: p.x - Math.cos(plane.rotation.z) * 2.6, y: p.y - Math.sin(plane.rotation.z) * 2.6, z: 0 }, rocket > 0 ? pick([0xff6a1f, 0xffc93d]) : COLORS[Math.floor(g.t * 6) % 7], { n: 1, speed: 0.2, up: 0.2, size: loop > 0 || rocket > 0 ? 0.6 : 0.34, life: loop > 0 ? 1.6 : 1, grow: 1 }); } }
  bubble.visible = shield > 0 && !down && (shield > 2 || Math.sin(g.t * 20) > 0); bubble.position.copy(p); bubble.scale.setScalar(1 + Math.sin(g.t * 5) * 0.03); foam.position.y = Math.sin(g.t * 1.5) * 0.04;
  if (x > END + 26 && !over && boss) { over = true; pilot.mood = 1; loop = 1; sfx.whee(); g.later(1.4, () => { loop = 1; g.win(g.stars(1, 4)); }); } if (over && x > END + 40) x = END + 40; if (g.state === 'won' && loop <= 0 && Math.sin(g.t) > 0) loop = 1;
  prop.rotation.z += dt * (down ? 5 : 30); pilot.update(dt); if (x > END - 60) fans.forEach((q) => q.update(dt)); bits.update(dt); motor.set(g.playing && !down ? 0.6 : 0, 95 + vy * 4 + (rocket > 0 ? 60 : 0)); g.progress(x / (END + 26)); place(dt); const near = (o) => Math.abs(o.position.x - x - 6) < 42; balloons.forEach((b) => b.sync(near)); drops.sync(() => true);
};
const V = new THREE.Vector3();
g.start();
