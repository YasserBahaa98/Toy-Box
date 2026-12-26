// Build a silly car (choose a body, wheels and a gadget), then drive it over the hills. GO is the pedal, the other
// button is your gadget. Friends hop on along the way. Three times the road is blocked: you choose how to get past.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal, makeHat, animalGeo, ANIMALS } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, flatMat, scatter, makeCrowd, shadow, clearGroup, once } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { tone, noise } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, shuffle } from '../../shared/math.js';

const TAU = Math.PI * 2, END = 560, G = 24, STOPS = [130, 285, 440];
const g = createGame({ id: 'crazy-cars', title: 'Crazy Cars', fov: 40, far: 240, fog: [90, 210], music: { bpm: 126, root: 277 }, buttons: [{ key: 'gadget', icon: '🚀', color: '#a66bff' }, { key: 'go', icon: '🏁', color: '#36c26e' }] });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 170, puffs: 110 }), tumbler = makeTumbler(), motor = makeMotor('sawtooth');
const toot = () => { for (let i = 0; i < 5; i++) tone({ f: rand(70, 130), f2: rand(50, 90), type: 'sawtooth', t: i * 0.07, d: 0.09, v: 0.22 }); noise({ d: 0.35, v: 0.12, f: 260, f2: 160, q: 3 }); };

// ---------------------------------------------------------------- car parts. The car drives towards +x.
const S = (x, y, z, sx, sy, sz, c, d) => blob(x, y, z, sx, sy, sz, c, d);
const holes = (list) => list.map(([x, y, z, r]) => S(x, y, z, r, r, 0.12, 0xe0a52e));
const BODY = {
  bath: { icon: '🛁', seat: [-0.3, 0.75], geo: () => join([S(0, 0.6, 0, 2.5, 0.95, 1.3, 0xffffff, 2), S(0, 1.15, 0, 2.2, 0.35, 1.05, 0x7fd8ff, 2), ...[[-1.3, 0.5], [0.9, -0.5], [1.4, 0.3], [-0.2, 0.8], [0.4, 0.7]].map(([x, z]) => S(x, 1.5, z, 0.35, 0.32, 0.35, 0xffffff)), cylY(0.12, 0.12, 1, 6, 2.1, 1.7, 0, 0xffc93d), bx(0.6, 0.16, 0.16, 1.85, 2.15, 0, 0xffc93d)]) },
  banana: { icon: '🍌', seat: [-0.2, 0.75], geo: () => join([paint(new THREE.TorusGeometry(2.6, 0.72, 8, 14, 1.9).rotateZ(-Math.PI / 2 - 0.95).translate(0, 3.05, 0), 0xffe14d), S(-2.15, 1.75, 0, 0.45, 0.35, 0.35, 0x7a4b2a), S(2.15, 1.75, 0, 0.45, 0.35, 0.35, 0x7a4b2a)]) },
  duck: { icon: '🦆', seat: [-0.7, 1.15], geo: () => join([S(-0.2, 0.75, 0, 2.2, 1.05, 1.25, 0xffd93d, 2), S(-2.2, 1.35, 0, 0.6, 0.5, 0.5, 0xffd93d), S(1.5, 2.1, 0, 0.95, 0.95, 0.9, 0xffd93d, 2), S(2.5, 1.9, 0, 0.55, 0.2, 0.5, 0xff8c2e), ...[-1, 1].flatMap((s) => [S(1.95, 2.4, s * 0.62, 0.2, 0.24, 0.14, 0x1f1b2e), S(2.02, 2.5, s * 0.72, 0.07, 0.07, 0.05, 0xffffff, 0), S(-0.5, 0.95, s * 1.15, 1.1, 0.55, 0.25, 0xffc21f)])]) },
  shoe: { icon: '👟', seat: [-1.1, 1.25], geo: () => join([bx(4.8, 0.45, 1.9, 0, 0.25, 0, 0xffffff), S(1.1, 0.75, 0, 1.45, 0.75, 0.95, 0xff4d5e, 2), S(-1, 1, 0, 1.4, 1.1, 0.92, 0xff4d5e, 2), S(2.2, 0.6, 0, 0.5, 0.5, 0.85, 0xffffff), ...[0, 1, 2].map((i) => bx(0.16, 0.12, 1.2, 0.3 + i * 0.42, 1.6 - i * 0.14, 0, 0xffffff)), ...[-1, 1].map((s) => bx(1.6, 0.25, 0.1, -0.7, 0.95, s * 0.93, 0xffe14d))]) },
  bed: { icon: '🛏️', seat: [-0.6, 0.85], geo: () => join([bx(4.6, 0.4, 2.3, 0, 0.4, 0, 0xa9713f), bx(4.4, 0.5, 2.2, 0, 0.8, 0, 0xffffff), bx(2.6, 0.56, 2.28, 0.9, 0.84, 0, 0x5fa8ff), bx(0.3, 2, 2.4, -2.3, 1.1, 0, 0xa9713f), bx(0.3, 1.2, 2.4, 2.3, 0.8, 0, 0xa9713f), S(-1.6, 1.15, 0, 0.5, 0.25, 0.8, 0xffe3f0), ...[-1, 1].map((s) => S(-2.3, 2.2, s * 1, 0.25, 0.25, 0.25, 0xffc93d))]) },
  cheese: { icon: '🧀', seat: [-0.9, 1.25], geo: () => join([(() => { const h = new THREE.Shape([new THREE.Vector2(-2.3, 0.1), new THREE.Vector2(2.6, 0.1), new THREE.Vector2(-2.3, 2)]); return paint(new THREE.ExtrudeGeometry(h, { depth: 2, bevelEnabled: false }).translate(0, 0, -1), 0xffc93d); })(), ...[-1, 1].flatMap((s) => holes([[-1.5, 1, s, 0.3], [-0.6, 0.55, s, 0.22], [0.4, 0.5, s, 0.26], [-1.8, 0.45, s, 0.16]]))]) },
};
const disc = (r, w, c, seg = 14) => paint(new THREE.CylinderGeometry(r, r, w, seg).rotateX(Math.PI / 2), c);
const WHEEL = { // r = size, bump = rides like a box, bounce = jumps off the ground
  donut: { icon: '🍩', r: 0.75, bump: 0, bounce: 0.2, speed: 1, geo: () => join([paint(new THREE.TorusGeometry(0.52, 0.27, 7, 16), 0xe0a35c), paint(new THREE.TorusGeometry(0.52, 0.25, 7, 16).translate(0, 0, 0.1), 0xff8ac2), ...Array.from({ length: 9 }, (_, i) => bx(0.16, 0.06, 0.06, 0, 0, 0, [0xffffff, 0xffe14d, 0x45b8ff][i % 3]).rotateZ(i * 1.9).translate(Math.cos(i * 0.7) * 0.54, Math.sin(i * 0.7) * 0.54, 0.35))]) },
  ball: { icon: '🏀', r: 0.85, bump: 0, bounce: 1, speed: 1, geo: () => join([S(0, 0, 0, 0.85, 0.85, 0.6, 0xff8c2e, 2), bx(1.72, 0.07, 1.1, 0, 0, 0, 0x33313f), bx(0.07, 1.72, 1.1, 0, 0, 0, 0x33313f)]) },
  gift: { icon: '🎁', r: 0.8, bump: 1, bounce: 0.3, speed: 0.95, geo: () => join([bx(1.4, 1.4, 0.8, 0, 0, 0, 0x36c26e), bx(0.32, 1.44, 0.86, 0, 0, 0, 0xffe14d), bx(1.44, 0.32, 0.86, 0, 0, 0, 0xffe14d)]) },
  monster: { icon: '🚜', r: 1.25, bump: 0, bounce: 0.35, speed: 1.08, geo: () => join([disc(1.25, 0.9, 0x33313f, 16), disc(0.6, 0.98, 0xffc93d, 10), ...Array.from({ length: 10 }, (_, i) => bx(0.35, 0.3, 0.92, 1.25, 0, 0, 0x4a4757).rotateZ((i * TAU) / 10))]) },
  pizza: { icon: '🍕', r: 0.85, bump: 0.25, bounce: 0.2, speed: 1, geo: () => join([disc(0.85, 0.34, 0xe0a35c), disc(0.72, 0.4, 0xffd45c), ...[0, 1, 2, 3, 4].map((i) => disc(0.15, 0.46, 0xff4d4d, 8).translate(Math.cos(i * 1.257) * 0.42, Math.sin(i * 1.257) * 0.42, 0))]) },
  melon: { icon: '🍉', r: 0.8, bump: 0, bounce: 0.3, speed: 1.02, geo: () => join([disc(0.8, 0.5, 0x3fae49), disc(0.7, 0.54, 0xe8ffd9), disc(0.62, 0.58, 0xff5f6d), ...[0, 1, 2, 3, 4, 5].map((i) => S(Math.cos(i * 1.047) * 0.38, Math.sin(i * 1.047) * 0.38, 0.3, 0.05, 0.09, 0.03, 0x33313f, 0))]) },
};
const GADGET = {
  rocket: { icon: '🚀', wait: 2.6, geo: () => join([paint(new THREE.CylinderGeometry(0.42, 0.42, 1.8, 10).rotateZ(Math.PI / 2), 0xffffff), paint(new THREE.ConeGeometry(0.42, 0.8, 10).rotateZ(-Math.PI / 2).translate(1.3, 0, 0), 0xff4d5e), ...[0, 1, 2].map((i) => bx(0.6, 0.6, 0.1, 0, 0.4, 0, 0xff4d5e).rotateX((i * TAU) / 3).translate(-0.8, 0, 0))]) },
  spring: { icon: '🦘', wait: 0.5, geo: () => join([0, 1, 2, 3].map((i) => paint(new THREE.TorusGeometry(0.42, 0.1, 5, 12).rotateX(Math.PI / 2).translate(0, i * 0.25 - 0.4, 0), i % 2 ? 0xdfe6f2 : 0x9fb0c8)).concat(S(0, 0.65, 0, 0.55, 0.16, 0.55, 0xff5f8f))) },
  balloon: { icon: '🎈', wait: 3.2, geo: () => join([S(0, 1.9, 0, 0.75, 0.9, 0.75, 0xff4d6d, 2), S(-0.8, 1.5, 0.3, 0.6, 0.72, 0.6, 0xffc93d, 2), S(0.8, 1.6, -0.2, 0.62, 0.74, 0.62, 0x45b8ff, 2), cylY(0.03, 0.03, 1.4, 4, 0, 0.4, 0, 0xffffff)]) },
  fart: { icon: '💨', wait: 1.2, geo: () => join([paint(new THREE.CylinderGeometry(0.42, 0.24, 1.2, 10).rotateZ(Math.PI / 2 + 0.15), 0x8fd14f), paint(new THREE.TorusGeometry(0.44, 0.1, 5, 12).rotateY(Math.PI / 2).translate(-0.6, -0.05, 0), 0x5fa32e)]) },
  prop: { icon: '🚁', wait: 2.4, geo: () => join([cylY(0.09, 0.09, 1.7, 6, 0, 0.6, 0, 0xdfe6f2), S(0, 1.5, 0, 0.2, 0.16, 0.2, 0xff5f6d)]) },
};
const made = {}, part = (set, kind) => (made[kind] ??= set[kind].geo());

// ---------------------------------------------------------------- hills, a lake and a canyon
const THEME = [
  { sky: ['#41b0ff', '#e2f8ff'], top: 0x7fd957, dirt: 0xc98f56, far: 0xa5e08a, plants: ['tree', 'bush'], hill: 0x8fd6a0 },
  { sky: ['#ff9f7a', '#ffe9c4'], top: 0xf2c66d, dirt: 0xd9824a, far: 0xf7d99a, plants: ['palm', 'rock'], hill: 0xe8a06a },
  { sky: ['#8aa8ff', '#f1f0ff'], top: 0xf4f9ff, dirt: 0x9fb4e0, far: 0xe3ecfb, plants: ['pine', 'rock'], hill: 0xbccbf0 },
];
let kinds = ['wall', 'lake', 'canyon']; const WIDTH = 26;
const calm = (x) => STOPS.reduce((k, s) => Math.min(k, clamp((x < s ? s - 12 - x : x - s - WIDTH - 14) / 14, 0, 1)), clamp((END - 34 - x) / 20, 0, 1) * clamp((x - 6) / 16, 0, 1));
function H(x) {
  let y = (Math.sin(x * 0.085) * 1.9 + Math.sin(x * 0.19 + 1) * 0.8 + Math.sin(x * 0.043) * 1.4 + 1) * calm(x);
  STOPS.forEach((s, i) => { const a = s + 8, b = s + WIDTH; if (kinds[i] !== 'wall' && x > a && x < b) { const e = Math.min(x - a, b - x); y -= kinds[i] === 'lake' ? Math.min(3, e * 0.9) : Math.min(26, e * 14); } });
  return y;
}
const slope = (x) => (H(x + 0.8) - H(x - 0.8)) / 1.6;
const world = new THREE.Group(), props = new THREE.Group(), helper = new THREE.Group(); scene.add(world, props, helper);
function buildWorld(T) {
  clearGroup(world);
  const c = new THREE.Color(), STEP = 1, X0 = -40, N = END + 130, SIZE = 75, ROWS = [[5.5, -30, T.dirt], [5.5, -0.5, T.dirt], [5.5, 0, T.top], [-3.5, 0, T.top], [-14, 0.3, T.far], [-60, 3, T.far]];
  for (let from = 0; from < N; from += SIZE) {
    const pos = [], col = [], idx = [], cols = Math.min(SIZE, N - from) + 1;
    for (let i = 0; i < cols; i++) { const x = X0 + (from + i) * STEP, y = H(x); for (const [z, dy, hex] of ROWS) { pos.push(x, z === -60 ? dy : y + dy, z); c.set(hex); const k = 1 + Math.sin(x * 0.8) * 0.02; col.push(c.r * k, c.g * k, c.b * k); } }
    for (let i = 0; i < cols - 1; i++) for (let j = 0; j < ROWS.length - 1; j++) { const a = i * ROWS.length + j, b = a + ROWS.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, vcMat); once(geo); m.renderOrder = 5; world.add(m);
  }
  const dry = (x) => STOPS.every((s) => x < s + 4 || x > s + WIDTH + 4), LONG = { axis: 'x', n: 8 };
  T.plants.forEach((k, q) => scatter(world, once(GEO[k]()), 46, () => { let x; do x = rand(-30, END + 70); while (!dry(x)); const z = -rand(q ? 5 : 8, 26); return { x, y: H(x) + (-z > 14 ? 0.3 : 0) - 0.15, z, s: rand(1.2, 2.2) }; }, vcMat, LONG));
  scatter(world, once(GEO.hill()), 18, (i) => ({ x: i * 42 - 60, y: -2, z: -64, s: rand(12, 24), sx: 1.5, color: T.hill }), vcMat, LONG);
  STOPS.forEach((s, i) => { if (kinds[i] !== 'lake') return; const w = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH - 7, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x38b6ee })); w.position.set(s + 4 + WIDTH / 2, -0.75, -6.4); once(w.geometry); world.add(w); const f = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH - 9, 4), new THREE.MeshLambertMaterial({ color: 0x2a9ad6 })); f.position.set(s + 4 + WIDTH / 2, -2.75, 5.55); once(f.geometry); world.add(f); });
}
const clouds = scatter(scene, GEO.cloud(), 14, () => ({ x: rand(-90, 90), y: rand(22, 44), z: -70, s: rand(1.6, 3.6), ry: 0 }));

// ---------------------------------------------------------------- things to bump into, and friends who want a ride
const PROP = {
  box: join([bx(1.7, 1.7, 1.7, 0, 0, 0, 0xd9a05b), bx(1.78, 0.25, 1.78, 0, 0.6, 0, 0xb87d3d), bx(1.78, 0.25, 1.78, 0, -0.6, 0, 0xb87d3d)]), melon: join([S(0, 0, 0, 0.95, 0.9, 0.95, 0x4fbf5b, 2), ...[0, 1, 2].map((i) => paint(new THREE.TorusGeometry(0.92, 0.07, 4, 14).rotateY(i * 1.047), 0x2f8a3a))]),
  pin: join([S(0, -0.3, 0, 0.42, 0.8, 0.42, 0xffffff), S(0, 0.75, 0, 0.27, 0.32, 0.27, 0xffffff), cylY(0.24, 0.24, 0.16, 9, 0, 0.42, 0, 0xff4d5e)]), jelly: join([S(0, 0, 0, 0.95, 0.85, 0.95, 0xff7ab8, 2), S(0.25, 0.1, 0.8, 0.1, 0.14, 0.06, 0x1f1b2e, 0), S(-0.25, 0.1, 0.8, 0.1, 0.14, 0.06, 0x1f1b2e, 0)]),
};
const crowds = Object.fromEntries(Object.entries(PROP).map(([k, geo]) => [k, makeCrowd(scene, geo, vcMat, 44)]));
const cake = join([cylY(5, 5, 3.4, 22, 0, 1.7, 0, 0xffc9dd), cylY(5.2, 5.2, 0.7, 22, 0, 3.6, 0, 0xffffff), cylY(3.2, 3.2, 2.6, 18, 0, 5.1, 0, 0xffe39a), cylY(3.4, 3.4, 0.6, 18, 0, 6.6, 0, 0xff8ab5), ...Array.from({ length: 10 }, (_, i) => S(Math.cos(i * 0.628) * 4.4, 4.2, Math.sin(i * 0.628) * 4.4, 0.5, 0.5, 0.5, i % 2 ? 0xff4d6d : 0x7ed957)), ...[-1, 0, 1].flatMap((x) => [cylY(0.16, 0.16, 1.4, 6, x, 7.6, 0, 0x45b8ff), S(x, 8.6, 0, 0.22, 0.4, 0.22, 0xffa62b)])]);

// how to get past: every tool works, each in its own way. k goes from 0 to 1.
const HELP = {
  wall: { hammer: { icon: '🔨', sec: 2.4 }, bomb: { icon: '🧨', sec: 2.6 }, elephant: { icon: '🐘', sec: 3 } },
  lake: { whale: { icon: '🐳', sec: 3.4 }, lift: { icon: '🎈', sec: 4 }, boat: { icon: '🛟', sec: 3.8 } },
  canyon: { cannon: { icon: '💣', sec: 3.4 }, rainbow: { icon: '🌈', sec: 3.6 }, wings: { icon: '🪽', sec: 3.6 } },
};
const HGEO = {
  hammer: () => join([bx(0.5, 9, 0.5, 0, 4.5, 0, 0xc98a4b), bx(5, 3, 3, 0, 9.5, 0, 0xff5f6d), bx(0.7, 3.2, 3.2, 2.4, 9.5, 0, 0xffffff), bx(0.7, 3.2, 3.2, -2.4, 9.5, 0, 0xffffff)]),
  bomb: () => join([S(0, 1.4, 0, 1.4, 1.4, 1.4, 0x3a3a4a, 2), cylY(0.35, 0.35, 0.5, 8, 0, 2.9, 0, 0x6a6a7a), cylY(0.07, 0.07, 1, 4, 0, 3.5, 0, 0xffe3b0), S(-0.4, 1.8, 1.1, 0.2, 0.26, 0.1, 0xffffff, 0), S(0.4, 1.8, 1.1, 0.2, 0.26, 0.1, 0xffffff, 0)]),
  elephant: () => animalGeo('elephant').clone().rotateY(Math.PI / 2).scale(2.6, 2.6, 2.6),
  whale: () => join([S(0, 0, 0, 5.4, 2.2, 3, 0x4b7fd6, 2), S(1, -0.8, 0, 4.4, 1.6, 2.6, 0xe6f1ff, 2), S(-5.6, 1.2, 1.2, 1.4, 0.35, 1.2, 0x4b7fd6), S(-5.6, 1.2, -1.2, 1.4, 0.35, 1.2, 0x4b7fd6), S(3.6, 0.3, 2.1, 0.3, 0.4, 0.2, 0x1f1b2e), S(3.7, 0.45, 2.28, 0.1, 0.1, 0.06, 0xffffff, 0)]),
  lift: () => join(Array.from({ length: 11 }, (_, i) => S(Math.sin(i * 2.4) * 2.1, 6.2 + (i % 4) * 0.95, Math.cos(i * 2.4) * 1.4, 0.95, 1.1, 0.95, [0xff4d6d, 0xffc93d, 0x45b8ff, 0x7ed957, 0xc78bff][i % 5])).concat([-1, 0, 1].map((x) => cylY(0.04, 0.04, 4.4, 4, x * 0.8, 3.6, 0, 0xffffff)))),
  boat: () => join([paint(new THREE.TorusGeometry(2.7, 0.72, 8, 20).rotateX(Math.PI / 2).scale(1.15, 1, 0.8), 0xffffff), ...[0, 1, 2, 3].map((i) => paint(new THREE.TorusGeometry(2.7, 0.75, 8, 5, 0.8).rotateX(Math.PI / 2).rotateY(i * 1.571).scale(1.15, 1, 0.8), 0xff5f6d))]),
  cannon: () => join([paint(new THREE.CylinderGeometry(2.4, 2.9, 8, 16, 1, true).translate(0, 3, 0), 0x4a4a62), paint(new THREE.TorusGeometry(2.45, 0.4, 6, 18).rotateX(Math.PI / 2).translate(0, 7, 0), 0xffc93d), S(0, -0.8, 0, 2.9, 1.6, 2.9, 0x4a4a62, 2)]).rotateZ(-0.75),
  rainbow: () => join([0xff5a5a, 0xffa53d, 0xffe14d, 0x6fdc6f, 0x5ab8ff, 0x9b6bff].map((c, i) => paint(new THREE.TorusGeometry(WIDTH / 2 - 1 - i * 0.55, 0.32, 5, 26, Math.PI).scale(1, 0.55, 7), c))),
  wings: () => join([-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => S(-0.4 - i * 0.3, 1 + i * 0.25, s * (1.6 + i * 1.1), 0.9 - i * 0.1, 0.16, 0.85, i % 2 ? 0xffffff : 0xe3efff)))),
};

// ---------------------------------------------------------------- the car
const car = new THREE.Group(), tilt = new THREE.Group(); car.add(tilt); scene.add(car); const dark = shadow(7); scene.add(dark);
const bodyM = new THREE.Mesh(PROP.box, flatMat), gadM = new THREE.Mesh(PROP.box, vcMat), blade = new THREE.Mesh(join([bx(5, 0.1, 0.5, 0, 0, 0, 0xffc93d), bx(0.5, 0.1, 5, 0, 0, 0, 0xffc93d)]), vcMat); tilt.add(bodyM, gadM, blade);
const wheels = [[1.55, 1.05], [-1.55, 1.05], [1.55, -1.05], [-1.55, -1.05]].map(([x, z]) => { const m = new THREE.Mesh(PROP.box, vcMat); m.userData = { x, z }; car.add(m); return m; });
let parts, driver, riders, waiting, things, stage, x, y, v, vy, air, rot, wait, burn, float, met, passed, helpT, tool, tools, blocks, T, lastSay, zoom, done, spin, squash, drop;
const rideY = () => WHEEL[parts.wheels].r * 0.95;
function dress(first) {
  bodyM.geometry = part(BODY, parts.body); bodyM.visible = true; const w = WHEEL[parts.wheels], b = BODY[parts.body]; wheels.forEach((m) => { m.geometry = part(WHEEL, parts.wheels); m.position.set(m.userData.x, w.r, m.userData.z * (w.r > 1 ? 1.45 : 1.25)); });
  gadM.geometry = part(GADGET, parts.gadget); const k = parts.gadget; gadM.position.set(k === 'spring' ? 0 : -2.3, k === 'spring' ? -0.35 : k === 'rocket' ? 1.5 : k === 'balloon' ? 1.4 : k === 'prop' ? 2 : 0.9, 0); blade.position.set(-2.3, 3.5, 0); blade.visible = k === 'prop' && gadM.visible; tilt.position.y = rideY();
  driver.root.position.set(b.seat[0], b.seat[1], 0); g.button('gadget', GADGET[k].icon); if (!first) { squash = 1; }
}
g.reset = () => {
  const t = g.level % THEME.length; kinds = [['wall', 'lake', 'canyon'], ['canyon', 'wall', 'lake'], ['lake', 'canyon', 'wall']][t]; if (T !== THEME[t]) { T = THEME[t]; g.sky(...T.sky); buildWorld(T); }
  clearGroup(props); clearGroup(helper); tumbler.clear(); Object.values(crowds).forEach((c) => c.clear()); things = []; riders?.forEach((r) => tilt.remove(r.m)); riders = []; waiting = [];
  parts = { body: pick(Object.keys(BODY)), wheels: pick(Object.keys(WHEEL)), gadget: pick(Object.keys(GADGET)) }; if (driver) tilt.remove(driver.root);
  const pals = shuffle(ANIMALS); driver = makeAnimal(pals[0], 1.05); driver.root.rotation.y = Math.PI / 2 - 0.45; tilt.add(driver.root); const hat = makeHat('cap'); hat.position.set(0, 0.5, 0); hat.scale.setScalar(1.1); driver.head.add(hat);
  x = 0; y = 0; v = vy = rot = burn = float = 0; air = false; wait = 0; met = 0; passed = 0; tool = null; helpT = 0; lastSay = 0; zoom = 0; done = 0; spin = 0; squash = 0; drop = 0; blocks = [];
  for (const [i, k] of pals.slice(1, 8).entries()) { const m = new THREE.Mesh(animalGeo(k), vcMat), px = 40 + i * 70 + (i % 2) * 12; m.scale.setScalar(0.95); m.rotation.y = 0.3; props.add(m); waiting.push({ m, x: STOPS.some((s) => px > s - 6 && px < s + WIDTH + 6) ? px + 38 : px, t: -1, p: rand(6) }); }
  const add = (kind, px, up = 0, z = 0) => { const o = crowds[kind].add(); o.position.set(px, H(px) + up, z); o.rotation.set(0, rand(-0.2, 0.2), 0); o.scale.setScalar(1); o.visible = true; const q = { kind, o, x: px, hit: false }; things.push(q); return q; };
  for (let px = 26, i = 0; px < END - 30; px += 17, i++) { if (STOPS.some((s) => px > s - 12 && px < s + WIDTH + 8)) continue; const k = i % 4; if (k === 0) for (let q = 0; q < 6; q++) add('box', px + (q % 3) * 1.8, 0.9 + (q / 3 | 0) * 1.75); else if (k === 1) for (let q = 0; q < 6; q++) add('pin', px + (q % 3) * 1.1, 1.1, (q / 3 | 0) * 1.6 - 0.8); else if (k === 2) for (let q = 0; q < 4; q++) add('melon', px + q * 1.9, 0.9, (q % 2) - 0.5); else for (let q = 0; q < 3; q++) add('jelly', px + q * 3, 0.8); }
  STOPS.forEach((s, i) => { if (kinds[i] === 'wall') for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) { const q = add('box', s + 11 + c * 1.8, 0.9 + r * 1.75); q.wall = true; } });
  const big = new THREE.Mesh(cake, vcMat); big.position.set(END, 0, 0); props.add(big); things.push({ kind: 'cake', o: big, x: END - 5, hit: false });
  g.count('🐾', 0); g.progress(0, '🏎️'); gadM.visible = true;
  if (g.playing) { stage = 'build'; zoom = 1; choosePart(0); } else { stage = 'drive'; }
  dress(true); place(0, true);
};
const STEPS = [['body', BODY], ['wheels', WHEEL], ['gadget', GADGET]];
function choosePart(i) {
  if (i === 0) { bodyM.visible = gadM.visible = blade.visible = false; wheels.forEach((w) => { w.visible = false; }); driver.root.visible = false; }
  const [key, set] = STEPS[i], three = shuffle(Object.keys(set)).slice(0, 3);
  g.choose(three.map((k) => ({ icon: set[k].icon })), (j) => {
    parts[key] = three[j]; if (i === 0) { bodyM.visible = driver.root.visible = true; } if (i === 1) wheels.forEach((w) => { w.visible = true; }); if (i === 2) gadM.visible = true; dress(); drop = 1; driver.cheer = 1;
    g.later(0.42, () => { sfx.crash(0.8); g.shake(0.4); squash = 1; bits.puff({ x, y: 0.5, z: 1 }, 0xffffff, { n: 14, speed: 5, up: 3, size: 0.6 }); bits.burst({ x, y: 2, z: 1 }, [0xffe14d, 0xff5f8f, 0x45b8ff], { n: 14, speed: 6, up: 8, size: 0.3 }); });
    if (i < 2) g.later(1.35, () => choosePart(i + 1)); else g.later(1.4, () => { stage = 'drive'; v = 6; g.pop('GO!', null); sfx.jingle(); });
  });
}

// ---------------------------------------------------------------- buttons
g.press = (key) => { if (key === 'gadget' && stage === 'drive') gadget(); };
function gadget() {
  if (wait > 0) return; const k = parts.gadget, live = g.playing; wait = GADGET[k].wait; driver.cheer = 1;
  if (k === 'rocket') { burn = 1.5; if (live) { sfx.whoosh(); g.shake(0.4); g.pop('🔥', car.position); } }
  else if (k === 'spring') { jump(14); if (live) sfx.boing(); }
  else if (k === 'balloon') { float = 2.4; jump(6); if (live) sfx.whee(); }
  else if (k === 'prop') { float = 1.8; jump(10); if (live) sfx.whoosh(); }
  else { burn = 0.6; jump(6); if (live) { toot(); g.pop(pick(['💨😂', '🤢', 'PFFFT!']), car.position); } bits.puff({ x: x - 3, y: y + 1.6, z: 0 }, 0xa8d86a, { n: 16, speed: 2.5, up: 2, size: 0.8, life: 1.3, vx: -4 }); riders.forEach((r) => { r.hop = 1; }); }
}
function jump(up) { air = true; vy = Math.max(vy, 0) + up; y += 0.05; squash = -0.6; }

function finishHelp() { clearGroup(helper); stage = 'drive'; tool = null; passed++; v = 13; y = Math.max(y, H(x)); vy = 0; air = y > H(x) + 0.3; rot = 0; sfx.grow(); if (g.playing) g.pop(pick(['🥳', 'YES!', '👏']), car.position); }
function boom(q, vx, up) { q.hit = true; tumbler.hit(q.o, vx + rand(-4, 6), rand(up * 0.5, up), rand(-7, 5), { floor: 0.9, life: 2.4 }); }
/** One moment of getting past the thing in the way. */
function help(dt) {
  helpT += dt; const s = STOPS[passed], k = Math.min(1, helpT / tool.sec), a = s, b = s + WIDTH + 8, h = helper.children[0], arc = (from, to, up) => { const q = clamp((k - from) / (to - from), 0, 1); x = lerp(a, b, q); y = Math.sin(q * Math.PI) * up; rot = Math.cos(q * Math.PI) * 0.5 * (q > 0 && q < 1 ? 1 : 0); return q; }, once = (at, fn) => { if (k >= at && !tool.done.has(at)) { tool.done.add(at); fn(); } }, wall = things.filter((q) => q.wall && !q.hit);
  switch (tool.name) {
    case 'hammer': h.position.set(s + 3, 0, -0.5); h.rotation.z = k < 0.35 ? 0.5 + k : lerp(0.85, -1.45, clamp((k - 0.35) / 0.12, 0, 1)); once(0.45, () => { wall.forEach((q) => boom(q, 16, 16)); sfx.crash(2.4); g.shake(1.2); g.pop('BONK!', car.position); }); if (k > 0.6) x = lerp(a, b, (k - 0.6) / 0.4); break;
    case 'bomb': h.position.set(lerp(s + 2, s + 9, Math.min(1, k * 2.4)), 0, 0.6); h.rotation.z = -Math.min(1, k * 2.4) * TAU; h.scale.setScalar(k > 0.45 ? 1 + Math.sin(k * 90) * 0.12 : 1); if (k > 0.45 && k < 0.6) bits.puff({ x: s + 9, y: 4, z: 0.6 }, 0xffc93d, { n: 1, speed: 1, up: 2, size: 0.3 }); once(0.6, () => { h.visible = false; wall.forEach((q) => boom(q, 6, 26)); sfx.crash(3.4); g.shake(1.8); g.pop('KABOOM!', car.position); bits.puff({ x: s + 11, y: 3, z: 0 }, 0xffb04a, { n: 22, speed: 9, up: 9, size: 1.5 }); bits.puff({ x: s + 11, y: 3, z: 0 }, 0x6a6474, { n: 14, speed: 6, up: 12, size: 1.6, life: 1.3 }); }); if (k > 0.68) x = lerp(a, b, (k - 0.68) / 0.32); break;
    case 'elephant': h.position.set(lerp(s - 14, b + 14, k), Math.abs(Math.sin(k * 40)) * 0.8, 1.4); h.rotation.z = Math.sin(k * 40) * 0.08; for (const q of wall) if (q.x < h.position.x + 3) { boom(q, 15, 15); if (Math.random() < 0.5) sfx.knock(); g.shake(0.4); } once(0.3, () => { sfx.crash(2); g.pop('TOOOT!', car.position); tone({ f: 300, f2: 620, type: 'sawtooth', d: 0.7, v: 0.12 }); }); if (k > 0.5) x = lerp(a, b, (k - 0.5) / 0.5); break;
    case 'whale': { once(0.02, () => sfx.splash()); const up = clamp(k / 0.22, 0, 1); const q = clamp((k - 0.28) / 0.6, 0, 1); x = k < 0.28 ? lerp(a, s + 12, clamp((k - 0.14) / 0.14, 0, 1)) : lerp(s + 12, b, q); y = k < 0.28 ? Math.sin(clamp((k - 0.14) / 0.14, 0, 1) * Math.PI) * 3 + clamp((k - 0.14) / 0.14, 0, 1) * 2 : 2 * (1 - clamp((q - 0.85) / 0.15, 0, 1)) + Math.sin(q * 14) * 0.3; h.position.set(k < 0.28 ? s + 12 : Math.min(x, s + WIDTH - 4), lerp(-5, -0.4, up) + Math.sin(k * 24) * 0.3, 0); rot = Math.sin(k * 20) * 0.1; if (k > 0.3 && Math.random() < dt * 22) bits.puff({ x: h.position.x - 4, y: 0, z: 2 }, 0xe2f7ff, { n: 2, speed: 3, up: 6, size: 0.5, g: 16, floor: -2 }); once(0.45, () => { sfx.splash(); g.pop('🐳💦', car.position); bits.puff({ x: h.position.x + 2, y: 3, z: 0 }, 0xbfeaff, { n: 20, speed: 2.4, up: 15, size: 0.5, g: 18, floor: -2 }); }); break; }
    case 'boat': { const q = clamp((k - 0.12) / 0.76, 0, 1); x = lerp(a, b, q); y = q > 0.08 && q < 0.92 ? Math.sin(g.t * 6) * 0.35 + 0.2 : 0; rot = Math.sin(g.t * 5) * 0.16; h.position.set(x, y + 0.3, 0); h.rotation.set(0, k * 5, rot); if (q > 0 && q < 0.95 && Math.random() < dt * 26) bits.puff({ x: x - 3, y: 0, z: 1 }, 0xe2f7ff, { n: 2, speed: 2.5, up: 5, size: 0.45, g: 16, floor: -2 }); once(0.15, () => { sfx.splash(); g.pop('🏄', car.position); }); once(0.5, () => sfx.giggle()); break; }
    case 'lift': arc(0.12, 1, 9); rot = Math.sin(g.t * 3) * 0.14; h.position.set(x, y, 0); h.rotation.z = -rot; once(0.12, () => sfx.whee()); once(0.55, () => g.pop('🎈', car.position)); once(0.9, () => { for (let i = 0; i < 6; i++) g.later(i * 0.06, () => sfx.pop(i)); bits.burst({ x, y: y + 7, z: 0 }, [0xff4d6d, 0xffc93d, 0x45b8ff], { n: 24, speed: 6, up: 6, size: 0.35 }); }); break;
    case 'cannon': h.position.set(s - 0.5, 1.4, 0); once(0.28, () => { sfx.whee(); }); if (k < 0.45) { const q = clamp(k / 0.26, 0, 1); x = a; y = Math.sin(q * Math.PI) * 6 + q * 1.6; rot = q * 0.8; h.scale.setScalar(k > 0.28 ? 1 + Math.sin(k * 120) * 0.05 : 1); car.visible = q < 1; } else { car.visible = true; once(0.45, () => { sfx.crash(3); g.shake(1.6); g.pop('BOOM!', car.position); bits.puff({ x: s + 5, y: 7, z: 0 }, 0xdfe6f2, { n: 22, speed: 6, up: 6, size: 1.3 }); }); const q = (k - 0.45) / 0.55; x = lerp(s + 5, b, q); y = lerp(6, 0, q) + Math.sin(q * Math.PI) * 11; rot = -q * TAU * 2; } break;
    case 'rainbow': { const g2 = clamp(k / 0.25, 0, 1); h.position.set(s + 4 + WIDTH / 2, 0, 0); h.scale.set(g2, g2, 1); once(0.02, () => sfx.grow()); const q = clamp((k - 0.27) / 0.7, 0, 1), R = WIDTH / 2 - 0.6; x = lerp(a, b, q); const u = clamp((x - h.position.x) / R, -1, 1); y = Math.sqrt(1 - u * u) * R * 0.55; rot = q > 0 && q < 1 && Math.abs(u) < 1 ? Math.atan(-u * 0.55 / Math.sqrt(Math.max(0.12, 1 - u * u))) : 0; if (q > 0 && Math.random() < dt * 24) bits.burst({ x, y: y + 0.5, z: 0 }, [0xff5a5a, 0xffe14d, 0x6fdc6f, 0x5ab8ff], { n: 2, speed: 3, up: 6, size: 0.25, g: 8, floor: -20 }); once(0.6, () => g.pop('🌈', car.position)); break; }
    case 'wings': { arc(0.1, 1, 7.5); y += Math.sin(g.t * 11) * 0.5 * (k > 0.12 && k < 0.95 ? 1 : 0); rot *= 0.6; h.position.set(x, y + rideY(), 0); h.rotation.set(0, 0, rot); h.scale.set(1, 1 + Math.sin(g.t * 11) * 1.6, 1); if (Math.random() < dt * 3) sfx.whoosh(); once(0.5, () => { sfx.giggle(); g.pop('🐔', car.position); }); if (Math.random() < dt * 8) bits.puff({ x, y, z: 2 }, 0xffffff, { n: 1, speed: 1, up: 0.5, size: 0.25, g: 2, floor: -20 }); break; }
  }
  if (k >= 1) { car.visible = true; x = b; y = H(b); finishHelp(); }
}

function place(dt, snap = false) {
  car.position.set(x, y, 0); car.rotation.z = rot; const w = WHEEL[parts.wheels], turn = -x / w.r, hop = w.bump && !air ? Math.abs(Math.sin(turn * 2)) * 0.32 * w.bump : 0;
  wheels.forEach((m, i) => { m.rotation.z = turn; m.position.y = w.r * (w.bump ? 0.85 : 1) + Math.abs(Math.sin(turn * 2 + (i % 2) * 0.8)) * 0.3 * w.bump; }); squash = damp(squash, 0, 6, dt);
  const sq = squash * Math.cos(g.t * 26) * 0.2; tilt.scale.set(1 - sq, 1 + sq, 1 - sq); tilt.position.y = rideY() + hop + drop * 9; drop = Math.max(0, drop - dt * 2.4); tilt.rotation.z = Math.sin(turn * 2) * 0.05 * w.bump + Math.sin(g.t * 20) * 0.012; blade.rotation.y += dt * (float > 0 ? 40 : 9);
  dark.position.set(x, Math.max(H(x), -0.7) + 0.08, 0); dark.rotation.z = Math.atan(slope(x)) * 0.8; dark.scale.setScalar(clamp(7.5 - (y - H(x)) * 0.35, 2.5, 7.5));
  const wide = stage === 'help' ? 7 : 0; zoom = damp(zoom, stage === 'build' ? 1 : 0, 2.2, dt); const z = lerp(23 + wide + Math.max(0, y - 4) * 0.7, 12, zoom);
  g.look(x + lerp(5.5, 1.5, zoom) + (stage === 'help' ? 4 : 0), y * 0.5 + 5 - zoom * 1.6, z, x + lerp(5, 0, zoom) + (stage === 'help' ? 4 : 0), y * 0.6 + lerp(3, 1.9, zoom), 0, stage === 'help' ? 5 : 8, dt, snap); clouds.position.x = x * 0.9;
}

g.update = (dt) => {
  if (g.state === 'title' && x > 118) g.reset();
  const auto = !g.playing || g.idle > 4, w = WHEEL[parts.wheels]; wait = Math.max(0, wait - dt); burn = Math.max(0, burn - dt); float = Math.max(0, float - dt); lastSay -= dt;
  if (stage === 'drive') {
    const gas = g.held.go || auto || done; let top = (gas ? 17 : 6) * w.speed + (burn > 0 ? 15 : 0) - (air ? 0 : slope(x) * 9); if (done) top = 0; v = damp(v, Math.max(3, top), burn > 0 ? 3 : 1.4, dt); if (done) v = damp(v, 0, 4, dt);
    x += v * dt; const h = H(x);
    if (air) { vy -= (float > 0 ? (vy > 3 ? 26 : 1) : G) * dt; if (float > 0 && vy < 0) vy = Math.max(vy, -1.5); y += vy * dt; rot = damp(rot, clamp(vy * 0.03, -0.4, 0.4), 4, dt); if (y <= h) { y = h; const hard = -vy; air = false; vy = 0; squash = clamp(hard * 0.09, 0, 1.2); bits.puff({ x, y: h + 0.2, z: 1 }, 0xf3e3c3, { n: 7, speed: 4, size: 0.45 }); if (g.playing) { sfx.knock(); if (hard > 11) g.shake(0.35); } if (hard > 7 && w.bounce > 0.3) jump(hard * 0.45 * w.bounce); } }
    else { const fly = y + vy * dt - G * dt * dt; vy = dt > 0 ? clamp((h - y) / dt, -14, 14) : 0; if (fly - h > 0.12 && vy > 4 && v > 12) { air = true; y = fly; driver.cheer = 1; } else y = h; rot = damp(rot, Math.atan((H(x + 1.6) - H(x - 1.6)) / 3.2), 14, dt); }
    if (auto && g.playing && wait <= 0 && Math.random() < dt * 0.35) gadget(); if (!g.playing && wait <= 0 && Math.random() < dt * 0.4) gadget();
    if (burn > 0) bits.puff({ x: x - 3.4, y: y + 2, z: 0 }, parts.gadget === 'fart' ? 0xa8d86a : pick([0xff6a1f, 0xffc93d, 0xff3b2e]), { n: 1, speed: 1, up: 1, size: 0.6, life: 0.5, vx: -6, grow: 0.7 }); if (w.bump && v > 8 && Math.random() < dt * 6 && g.playing) sfx.knock();
    const s = STOPS[passed]; if (s && x >= s) { // blocked! choose
      x = s; v = 0; y = H(s); vy = 0; air = false; rot = 0; burn = float = 0; stage = 'think'; if (g.playing) { sfx.boing(); g.pop('😮', car.position); } const set = HELP[kinds[passed]], names = Object.keys(set), take = (i) => { const n = names[i]; tool = { ...set[n], name: n, done: new Set() }; helpT = 0; clearGroup(helper); helper.add(new THREE.Mesh((made[`h-${n}`] ??= HGEO[n]()), n === 'cannon' ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : vcMat)); stage = 'help'; };
      if (g.playing) g.later(0.9, () => g.choose(names.map((n) => ({ icon: set[n].icon })), take, { low: true })); else take(Math.floor(rand(3)));
    }
  } else if (stage === 'help') help(dt);
  // friends hop on
  for (const p of waiting) {
    if (p.t < 0) { p.m.position.set(p.x, H(p.x) + Math.abs(Math.sin(g.t * 5 + p.p)) * 0.5, -2.2); p.m.rotation.z = Math.sin(g.t * 7 + p.p) * 0.12; if (x > p.x - 3) { p.t = 0; p.from = p.m.position.clone(); const n = riders.length; p.seat = [[-1.5, 0], [0.9, 0], [-0.4, 0], [1.4, 0], [-1.6, 0], [0.4, 0], [-0.6, 0]][n]; p.lift = n < 2 ? 0.7 : n < 4 ? 2 : 3.2; riders.push(p); if (g.playing) { met++; g.count('🐾', met); sfx.whee(); g.pop('💛', p.m.position); } } }
    else if (p.t < 1) { p.t += dt * 1.9; const k = Math.min(1, p.t); p.m.position.set(lerp(p.from.x, x + p.seat[0], k), lerp(p.from.y, y + rideY() + p.lift + 0.6, k) + Math.sin(k * Math.PI) * 5, lerp(-2.2, 0, k)); p.m.rotation.set(0, 0.9, -k * TAU); if (k >= 1) { props.remove(p.m); tilt.add(p.m); p.m.rotation.set(0, 0.9, 0); p.m.scale.setScalar(0.8); sfx.boing(); squash = 0.6; driver.cheer = 1; } }
    else { p.hop = Math.max(0, (p.hop ?? 0) - dt * 2); p.m.position.set(p.seat[0], BODY[parts.body].seat[1] + p.lift + Math.sin(g.t * 9 + p.p) * 0.06 + Math.sin(p.hop * Math.PI) * 1.6 + clamp(-vy * 0.03, 0, 0.5), p.seat[1] - 0.35); p.m.rotation.z = Math.sin(g.t * 5 + p.p) * 0.1; }
  }
  // bump!
  for (const q of things) {
    if (q.hit || x + 2.9 < q.x || q.x < x - 6 || stage !== 'drive') continue; if (q.kind !== 'cake' && y > q.o.position.y + 1.2) continue; q.hit = true;
    if (q.kind === 'cake') { q.o.visible = false; done = 1; g.slowmo(0.3, 0.8); sfx.squish(); sfx.crash(2.5); g.shake(1.6); g.pop('🎂 SPLAT!', car.position); bits.puff({ x: END, y: 3, z: 0 }, 0xffffff, { n: 40, speed: 11, up: 12, size: 1.4, life: 1.5, g: 9 }); bits.burst({ x: END, y: 4, z: 0 }, [0xffc9dd, 0xffe39a, 0xff4d6d, 0x7ed957], { n: 70, speed: 13, up: 18, size: 0.8, life: 2 }); g.later(1.6, () => { if (g.state !== 'playing') return; g.win(); }); continue; }
    if (q.kind === 'jelly') { jump(11); q.hit = false; q.x -= 1e4; if (g.playing) { sfx.boing(); if (lastSay < 0) { lastSay = 2; g.pop('BOING!', car.position); } } driver.cheer = 1; continue; }
    tumbler.hit(q.o, v * rand(0.8, 1.5), rand(6, 15), rand(-9, 5), { floor: H(q.x + 10) + 0.8, life: 2.2 }); if (g.playing) { if (q.kind === 'melon') sfx.squish(); else sfx.knock(); if (lastSay < 0) { lastSay = 3; g.pop(pick(['CRASH!', '😂', 'BAM!']), q.o.position); sfx.crash(0.8); } } bits.burst(q.o.position, q.kind === 'melon' ? [0xff5f6d, 0x3fae49] : q.kind === 'pin' ? [0xffffff, 0xff4d5e] : [0xd9a05b, 0xb87d3d], { n: 5, speed: 5, up: 8, size: 0.3, vx: v * 0.7 });
  }
  if (done && g.state === 'won') { riders.forEach((r) => { if (r.hop < 0.05 && Math.random() < dt * 3) r.hop = 1; }); driver.mood = 1; }
  driver.update(dt); tumbler.update(dt); bits.update(dt); g.progress(x / END); place(dt); motor.set(g.playing && stage === 'drive' ? 0.5 : 0, 55 + v * 3.4 + (burn > 0 ? 50 : 0)); if (g.playing) g.button('gadget', null, wait <= 0);
  const near = (o) => Math.abs(o.position.x - x - 4) < 34 + Math.max(0, y); for (const c of Object.values(crowds)) c.sync(near);
};
g.start();
