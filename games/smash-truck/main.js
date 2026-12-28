// A monster truck arena that is different every time. Drag to drive, 🔥 = ram, 🦘 = jump and stomp. Smash enough things and
// the boss shows up. Rivals, dynamite, oil and the boss's shock waves can throw you on your roof: then tap to get up again.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal, animalGeo, ANIMALS } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, flatMat, scatter, ground, shadow, clearGroup, makeCrowd, once, put } from '../../shared/scenery.js';
import { nextPlace, PLANT } from '../../shared/places.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { tone, noise } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const TAU = Math.PI * 2, G = 26;
const g = createGame({ id: 'smash-truck', title: 'Smash Truck', drag: true, fov: 46, far: 230, fog: [90, 210], music: { bpm: 132, root: 220 },
  buttons: [{ key: 'ram', icon: '🔥', color: '#ff5a4d', tap: true, at: 'high' }, { key: 'jump', icon: '🦘', color: '#36c26e', tap: true }] });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 230, puffs: 100 }), tumbler = makeTumbler(), motor = makeMotor();
const honk = () => { tone({ f: 220, type: 'sawtooth', d: 0.5, v: 0.1 }); tone({ f: 277, type: 'sawtooth', d: 0.5, v: 0.1 }); }, roar = () => { tone({ f: 150, f2: 55, type: 'sawtooth', d: 1, v: 0.25, a: 0.08 }); noise({ d: 0.9, v: 0.2, f: 500, f2: 150, q: 1.2 }); };

// ---------------------------------------------------------------- the arena
const world = new THREE.Group(), props = new THREE.Group(); scene.add(world, props); const field = ground(scene, 0xffffff); field.position.y = -0.1;
let round_, W, D, bumps, slicks; // round or square, half width, half depth, hills to jump from, oil
const inside = (x, z, m) => (round_ ? (x / (W - m)) ** 2 + (z / (D - m)) ** 2 < 1 : Math.abs(x) < W - m && Math.abs(z) < D - m);
const edge = (t) => { if (round_) return [Math.cos(t * TAU) * W, Math.sin(t * TAU) * D]; const q = (t * 4) % 4, k = (q % 1) * 2 - 1; return q < 1 ? [k * W, -D] : q < 2 ? [W, k * D] : q < 3 ? [-k * W, D] : [-W, -k * D]; };
const floorAt = (x, z) => { let y = 0; for (const b of bumps) { const d = Math.hypot(x - b.x, z - b.z) / b.r; if (d < 1) { const k = 1 - d * d; y = Math.max(y, b.h * k * k * (2 - k)); } } return y; };
const FANC = [0xff8a5c, 0x6fd3ff, 0xffe14d, 0xff7ab8, 0x8ee36b, 0xb48bff], fanGeo = join([blob(0, 0.7, 0, 0.75, 0.9, 0.7, 0xffffff, 1), blob(-0.28, 1.05, 0.55, 0.17, 0.2, 0.1, 0x2b2540, 0), blob(0.28, 1.05, 0.55, 0.17, 0.2, 0.1, 0x2b2540, 0)]);
const tyres = join([0, 1].map((i) => paint(new THREE.TorusGeometry(0.85, 0.42, 6, 12).rotateX(Math.PI / 2).translate(0, 0.45 + i * 0.8, 0), i ? 0xffffff : 0xff4d5e)));
let fanRows = [];
function buildArena() {
  clearGroup(world); const P = nextPlace(); g.sky(...P.sky); g.air(P.name); field.material.color.set(P.side); round_ = Math.random() < 0.5; W = rand(30, 38); D = rand(22, 28);
  const shape = round_ ? new THREE.CircleGeometry(1, 40).scale(W + 0.5, D + 0.5, 1) : new THREE.PlaneGeometry(W * 2, D * 2), base = new THREE.Color(P.dirt).lerp(new THREE.Color(0xffe3b8), 0.45).getHex(); put(world, once(shape.rotateX(-Math.PI / 2)), new THREE.MeshLambertMaterial({ color: base }), 0, 0, 0).renderOrder = 9;
  const n = 68; scatter(world, tyres, n, (i) => { const [x, z] = edge(i / n); return { x: x * 1.02, z: z * 1.02, s: 1.1, ry: 0 }; });
  bumps = []; for (let i = 0; i < 40 && bumps.length < 2 + Math.floor(rand(2)); i++) { const b = { x: rand(-W, W) * 0.7, z: rand(-D, D) * 0.65, r: rand(6.5, 9), h: rand(2.6, 3.8) }; if (Math.hypot(b.x, b.z - 10) > b.r + 5 && bumps.every((q) => Math.hypot(q.x - b.x, q.z - b.z) > q.r + b.r)) bumps.push(b); }
  for (const b of bumps) { const geo = new THREE.CircleGeometry(b.r, 26, 0).rotateX(-Math.PI / 2), rings = new THREE.RingGeometry(0.01, b.r, 26, 8).rotateX(-Math.PI / 2), p = rings.attributes.position, col = [], c = new THREE.Color(); geo.dispose(); for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, floorAt(b.x + p.getX(i), b.z + p.getZ(i)) + 0.03); c.set(Math.round((d / b.r) * 8) % 3 === 1 ? 0xffc93d : base).offsetHSL(0, 0, -0.05); col.push(c.r, c.g, c.b); } rings.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); rings.computeVertexNormals(); put(world, once(rings), vcMat, b.x, 0, b.z); }
  slicks = []; for (let i = 0; i < 30 && slicks.length < 3; i++) { const s = { x: rand(-W, W) * 0.8, z: rand(-D, D) * 0.8, r: rand(2, 3) }; if (free(s.x, s.z, 4) && Math.hypot(s.x, s.z - 10) > 8) { slicks.push(s); put(world, once(new THREE.CircleGeometry(s.r, 16).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x2f2b45 }), s.x, 0.05, s.z); put(world, once(new THREE.CircleGeometry(s.r * 0.5, 12).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x6a5fa8 }), s.x - 0.4, 0.07, s.z - 0.3); } }
  const out = (m) => () => { let x, z; do { x = rand(-85, 85); z = rand(-95, 34); } while (inside(x, z, -m)); return { x, z, s: rand(1.6, 3) }; };
  P.plants.slice(0, 2).forEach((k) => scatter(world, PLANT[k](), 34, out(13))); scatter(world, PLANT[P.small[0]](), 24, out(9)); scatter(world, hillGeo, 12, (i) => ({ x: i * 20 - 110, y: -5, z: -105 - (i % 3) * 8, s: rand(14, 24), sx: 1.4, color: P.hill }));
  fanRows = [0, 1].map((r) => scatter(world, fanGeo, 44, (i) => { const [x, z] = edge(0.5 + (i + r * 0.5) / 44 * (round_ ? 0.5 : 0.25)), k = 1 + (3 + r * 2.4) / Math.hypot(x, z), at = round_ ? [x * k, z * k] : [((i + r * 0.5) / 43 - 0.5) * W * 2, -D - 3 - r * 2.4]; return { x: at[0], y: 0.2 + r * 1.3, z: at[1], s: 1.15, ry: 0, color: pick(FANC) }; }));
}
const hillGeo = GEO.hill(), sky = scatter(scene, GEO.cloud(), 9, (i) => ({ x: i * 24 - 95, y: rand(26, 40), z: -100, s: rand(2.4, 4), ry: 0 }));

// ---------------------------------------------------------------- trucks
const wheelGeo = join([paint(new THREE.CylinderGeometry(0.95, 0.95, 0.8, 16).rotateZ(Math.PI / 2), 0x33313f), paint(new THREE.CylinderGeometry(0.5, 0.5, 0.86, 10).rotateZ(Math.PI / 2), 0xffd23f), ...Array.from({ length: 9 }, (_, i) => paint(new THREE.BoxGeometry(0.84, 0.22, 0.3).translate(0, 0.95, 0).rotateX((i / 9) * TAU), 0x45435a))]);
const hull = (c, c2, extra = []) => join([bx(2.1, 0.75, 4.3, 0, 1.75, 0, c), bx(2.0, 0.55, 1.4, 0, 2.3, 1.3, c), bx(2.16, 0.18, 4.36, 0, 1.75, 0, c2), bx(2.2, 0.35, 0.4, 0, 1.45, 2.25, 0xc9ced9), bx(1.8, 0.75, 0.12, 0, 2.75, 0.62, 0xa6e4ff), bx(2.0, 0.6, 0.15, 0, 2.3, -2.1, c), bx(0.15, 0.6, 2.2, 0.98, 2.3, -1, c), bx(0.15, 0.6, 2.2, -0.98, 2.3, -1, c), ...[-1, 1].map((s) => cylY(0.13, 0.13, 1.5, 8, s * 0.95, 3, -1.3, 0xc9ced9)), bx(2.4, 0.25, 0.3, 0, 1, 1.45, 0x55536b), bx(2.4, 0.25, 0.3, 0, 1, -1.45, 0x55536b), ...extra]);
const eyes = (y, z) => [-1, 1].flatMap((s) => [blob(s * 0.6, y, z, 0.34, 0.36, 0.2, 0xffffff, 2), blob(s * 0.56, y, z + 0.16, 0.16, 0.2, 0.08, 0x1f1b2e, 1)]), teeth = (y, z) => [-2, -1, 0, 1, 2].map((i) => paint(new THREE.ConeGeometry(0.17, 0.4, 4).rotateX(Math.PI).translate(i * 0.38, y, z), 0xffffff));
const TRUCK = { // jump, ram seconds, wait after a ram, speed
  dino: { icon: '🦖', jump: 16, ram: 1.1, wait: 2.4, speed: 16, geo: hull(0x4fbf4a, 0xd9f59a, [...eyes(2.6, 2), ...teeth(1.35, 2.35), ...[0, 1, 2, 3].map((i) => paint(new THREE.ConeGeometry(0.3, 0.7, 4).translate(i % 2 ? 1.05 : -1.05, 2.9, -0.2 - i * 0.5), 0xff9f3d)), blob(0, 2, -2.7, 0.45, 0.4, 0.8, 0x4fbf4a)]) },
  bull: { icon: '🐂', jump: 12, ram: 1.7, wait: 2, speed: 15.5, geo: hull(0xb5653a, 0xffe3b0, [...eyes(2.6, 2), blob(0, 1.9, 2.4, 0.75, 0.42, 0.3, 0xffb3a0), ...[-1, 1].flatMap((s) => [paint(new THREE.ConeGeometry(0.24, 1.3, 7).rotateZ(-s * 1.1).translate(s * 1.45, 3, 1.5), 0xfff3dc), blob(s * 0.25, 1.95, 2.68, 0.1, 0.12, 0.06, 0x6a3020, 0)])]) },
  shark: { icon: '🦈', jump: 12, ram: 1.2, wait: 1.1, speed: 18.5, geo: hull(0x3f8fe0, 0xffffff, [...eyes(2.6, 2), ...teeth(1.35, 2.35), paint(new THREE.ConeGeometry(0.8, 1.7, 4).scale(0.25, 1, 1).rotateX(-0.35).translate(0, 3.5, -1.3), 0x3f8fe0), blob(0, 2.2, -2.8, 0.14, 0.95, 0.5, 0x3f8fe0)]) },
};
const truck = new THREE.Group(), tilt = new THREE.Group(); truck.rotation.order = 'YXZ'; truck.add(tilt); scene.add(truck); const hullM = put(tilt, TRUCK.dino.geo, flatMat), wheels = [[1.3, 1.45], [-1.3, 1.45], [1.3, -1.45], [-1.3, -1.45]].map(([x, z]) => put(tilt, wheelGeo, vcMat, x, 0.95, z)); let driver = null;
const rivalGeo = [0x9b5de5, 0xffb52e, 0x33333d, 0xff7ab8].map((c) => join([hull(c, 0xffffff, [...[-1, 1].flatMap((s) => [blob(s * 0.55, 2.62, 2, 0.32, 0.32, 0.2, 0xfff27a, 1), blob(s * 0.5, 2.58, 2.16, 0.13, 0.17, 0.08, 0x1f1b2e, 0), bx(0.75, 0.14, 0.2, 0, 0, 0, 0x1f1b2e).rotateZ(-s * -0.45).translate(s * 0.52, 2.98, 2.1)])]).toNonIndexed(), ...[[1.3, 1.45], [-1.3, 1.45], [1.3, -1.45], [-1.3, -1.45]].map(([x, z]) => wheelGeo.clone().translate(x, 0.95, z).toNonIndexed())]));
const dark = makeCrowd(scene, new THREE.CircleGeometry(2.3, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20283c, transparent: true, opacity: 0.28, depthWrite: false }), 8);
const ring = put(scene, new THREE.TorusGeometry(1, 0.05, 5, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
const shroom = put(scene, PLANT.shroom().clone().scale(1.1, 1.1, 1.1), vcMat), bigBall = put(scene, join([blob(0, 0, 0, 2.6, 2.6, 2.6, 0xffffff, 2), ...[0, 1, 2].map((i) => blob(Math.sin(i * 2.1) * 0.9, 0.3, Math.cos(i * 2.1) * 0.9, 1.9, 2.1, 1.9, [0xff5f6d, 0x45b8ff, 0xffe14d][i], 2))]), vcMat);

// ---------------------------------------------------------------- things to smash
const crate = (c, d) => join([bx(1.5, 1.5, 1.5, 0, 0, 0, c), bx(1.56, 0.22, 1.56, 0, 0.6, 0, d), bx(1.56, 0.22, 1.56, 0, -0.6, 0, d)]);
const KIND = {
  crate: { geo: crate(0xf2b35b, 0xb9772f), r: 0.75, bits: [0xf2b35b, 0xb9772f], snd: 'crash', flat: true },
  gift: { geo: join([bx(1.5, 1.5, 1.5, 0, 0, 0, 0x9b5de5), bx(1.54, 1.54, 0.3, 0, 0, 0, 0xffe14d), bx(0.3, 1.54, 1.54, 0, 0, 0, 0xffe14d), blob(0.25, 0.85, 0, 0.3, 0.18, 0.18, 0xffe14d), blob(-0.25, 0.85, 0, 0.3, 0.18, 0.18, 0xffe14d)]), r: 0.75, bits: [0xff5f8f, 0xffe14d, 0x6fd3ff, 0x8ee36b], snd: 'pop', flat: true },
  melon: { geo: join([blob(0, 0, 0, 0.8, 0.75, 0.8, 0x2fa84f, 2), ...[0, 1, 2, 3].map((i) => paint(new THREE.TorusGeometry(0.785, 0.06, 5, 14).scale(1, 0.94, 1).rotateY(i * 0.785), 0x9be36b))]), r: 0.75, bits: [0xff4d5e, 0xff6b78, 0x2fa84f], snd: 'squish', gone: true },
  can: { geo: join([cylY(0.62, 0.62, 1.3, 12, 0, 0, 0, 0x33b5e5), cylY(0.64, 0.64, 0.4, 12, 0, 0, 0, 0xffffff), cylY(0.55, 0.55, 1.42, 12, 0, 0, 0, 0xd5dae5)]), r: 0.7, bits: [0x33b5e5, 0xffffff], snd: 'knock' },
  pin: { geo: join([blob(0, -0.3, 0, 0.48, 0.8, 0.48, 0xffffff, 2), blob(0, 0.72, 0, 0.3, 0.36, 0.3, 0xffffff, 1), cylY(0.3, 0.34, 0.16, 10, 0, 0.36, 0, 0xff3d3d)]), r: 1.05, bits: [0xffffff, 0xff3d3d], snd: 'knock' },
  donut: { geo: join([paint(new THREE.TorusGeometry(0.75, 0.42, 7, 14).rotateX(Math.PI / 2), 0xe0a35c), paint(new THREE.TorusGeometry(0.75, 0.43, 7, 14).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, 0.12, 0), 0xff7ab8)]), r: 0.42, bits: [0xe0a35c, 0xff7ab8, 0xffe14d], snd: 'squish', gone: true },
  snowman: { solo: true, geo: join([blob(0, -1, 0, 1.1, 1, 1.1, 0xffffff, 2), blob(0, 0.45, 0, 0.8, 0.75, 0.8, 0xffffff, 1), blob(0, 1.5, 0, 0.58, 0.55, 0.58, 0xffffff, 1), blob(0.2, 1.62, 0.52, 0.08, 0.08, 0.06, 0x2b2540, 0), blob(-0.2, 1.62, 0.52, 0.08, 0.08, 0.06, 0x2b2540, 0), blob(0, 1.47, 0.75, 0.09, 0.09, 0.32, 0xff8a2b, 0), cylY(0.65, 0.65, 0.1, 12, 0, 1.95, 0, 0x4a3f6b), cylY(0.4, 0.4, 0.6, 12, 0, 2.25, 0, 0x4a3f6b)]), r: 1.9, bits: [0xffffff, 0xeaf6ff], snd: 'crash' },
  car: { solo: true, geo: join([bx(1.9, 0.8, 3.6, 0, -0.2, 0, 0x45b8c8), bx(1.6, 0.7, 1.8, 0, 0.5, -0.1, 0xcdf0ff), bx(1.65, 0.12, 1.85, 0, 0.9, -0.1, 0x45b8c8), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(new THREE.CylinderGeometry(0.42, 0.42, 0.35, 9).rotateZ(Math.PI / 2).translate(a * 0.9, -0.55, b * 1.1), 0x33313f))]), r: 0.95, wide: 1.6, bits: [0x45b8c8, 0xcdf0ff, 0x33313f], snd: 'crash', worth: 3 },
  loo: { solo: true, geo: join([bx(1.7, 3, 1.7, 0, 0, 0, 0x9a6540), bx(2, 0.25, 2, 0, 1.6, 0, 0x7a4a2a), bx(1.1, 2.3, 0.1, 0, -0.25, 0.87, 0xc98a52), blob(0, 0.45, 0.92, 0.24, 0.24, 0.05, 0xffe14d, 1)]), r: 1.5, bits: [0x9a6540, 0xffffff, 0x7a4a2a], snd: 'crash', worth: 2, loo: true },
  tnt: { solo: true, bad: true, geo: join([cylY(0.8, 0.8, 1.9, 12, 0, 0, 0, 0xff3b30), cylY(0.84, 0.84, 0.55, 12, 0, 0, 0, 0xffffff), cylY(0.06, 0.06, 0.5, 5, 0, 1.15, 0, 0x33313f), blob(0, 1.45, 0, 0.2, 0.2, 0.2, 0xffc93d, 0)]), r: 0.95, bits: [0xff3b30, 0xffc93d], snd: 'boom', gone: true },
  wall: { solo: true, tough: true, geo: join([...[0, 1, 2, 3].flatMap((r) => [-1, 0, 1].map((i) => bx(1.12, 0.62, 1, (i + (r % 2) * 0.35 - 0.17) * 1.18, r * 0.68 - 1.05, 0, r % 2 ? 0xc65a45 : 0xd9705a)))]), r: 1.35, wide: 1.9, bits: [0xc65a45, 0xd9705a, 0xe8c0b0], snd: 'crash', worth: 3 },
};
for (const k of Object.values(KIND)) k.crowd = makeCrowd(scene, k.geo, k.flat ? flatMat : vcMat, 150);
let items = [];
function add(kind, x, y, z, ry = 0, drop = 0) { const k = KIND[kind], m = k.crowd.add(); m.position.set(x, y + drop, z); m.rotation.set(0, ry, 0); m.scale.setScalar(1); m.visible = true; const it = { m, k, kind, y, hit: false, vy: 0 }; items.push(it); return it; }
const free = (x, z, r) => inside(x, z, r + 1) && bumps.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + r) && slicks.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r) && items.every((i) => i.hit || Math.hypot(i.m.position.x - x, i.m.position.z - z) > r + (i.k.wide ?? 1));
const SHAPES = { // piles of things in made-up forms: put(column, row, depth)
  pyramid: (q) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) q(i - (3 - r) / 2, r, 0); }, tower: (q) => { const h = 4 + Math.floor(rand(3)); for (let r = 0; r < h; r++) for (let i = 0; i < 2; i++) q(i - 0.5, r, 0); },
  ring: (q) => { for (let i = 0; i < 9; i++) { q(Math.cos((i / 9) * TAU) * 1.7, 0, Math.sin((i / 9) * TAU) * 1.7); if (i % 3 === 0) q(Math.cos((i / 9) * TAU) * 1.7, 1, Math.sin((i / 9) * TAU) * 1.7); } }, row: (q) => { for (let i = 0; i < 7; i++) q(i - 3, 0, Math.sin(i) * 0.6); },
  block: (q) => { for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) q(i - 1, r, j - 0.5); }, arch: (q) => { for (let r = 0; r < 3; r++) { q(-1.6, r, 0); q(1.6, r, 0); } for (let i = -2; i < 3; i++) q(i * 0.8, 3, 0); }, bowl: (q) => { for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) q(i - r / 2, 0, -r * 0.9); }, stairs: (q) => { for (let i = 0; i < 4; i++) for (let r = 0; r <= i; r++) q(i - 1.5, r, 0); },
};
const shapes = dealer(Object.keys(SHAPES)), stacks = dealer(['crate', 'gift', 'melon', 'can', 'donut', 'pin', 'crate']), solos = dealer(['car', 'loo', 'snowman', 'wall', 'tnt', 'car', 'snowman', 'tnt', 'wall']);
function pile(x, z, drop = 0) { const kind = stacks(), k = KIND[kind], a = rand(TAU), c = Math.cos(a), s = Math.sin(a); SHAPES[kind === 'pin' ? 'bowl' : shapes()]((i, r, j) => { const px = i * k.r * 2.1 * (kind === 'donut' ? 1.4 : 1), pz = j * k.r * 2.1; add(kind, x + px * c - pz * s, k.r + r * k.r * 2, z + px * s + pz * c, -a, drop); }); }
const place_ = (r, fn) => { for (let i = 0; i < 90; i++) { const x = rand(-W, W), z = rand(-D, D); if (free(x, z, r) && Math.hypot(x - pos.x, z - pos.z) > r + 5) { fn(x, z); return true; } } return false; };

// ---------------------------------------------------------------- bosses
const face = (y, z, s = 1) => [-1, 1].flatMap((q) => [blob(q * 1.1 * s, y, z, 0.7 * s, 0.75 * s, 0.35, 0xffffff, 2), blob(q * 1 * s, y, z + 0.3, 0.3 * s, 0.4 * s, 0.16, 0x1f1b2e, 1), bx(1.5 * s, 0.28, 0.35, 0, 0, 0, 0x1f1b2e).rotateZ(q * 0.42).translate(q * 1.05 * s, y + 0.85 * s, z + 0.2)]);
const BOSS = {
  robot: { icon: '🤖', bits: [0x9fb4cc, 0xff4d5e, 0xffe14d], geo: () => join([bx(5, 4.6, 4, 0, 3.6, 0, 0x9fb4cc), bx(4, 2.8, 3.4, 0, 7.4, 0, 0xc3d2e4), ...face(7.6, 1.8), bx(2.4, 0.5, 0.3, 0, 6.4, 1.75, 0x4a3b5c), cylY(0.12, 0.12, 1.6, 6, 0, 9.6, 0, 0x5a6b80), blob(0, 10.6, 0, 0.5, 0.5, 0.5, 0xff4d5e), ...[-1, 1].flatMap((s) => [bx(1.2, 3.6, 1.4, s * 3.4, 3.8, 0.4, 0x5a6b80), blob(s * 3.4, 1.8, 0.6, 1, 1, 1, 0xff4d5e), bx(1.6, 1.6, 2.4, s * 1.4, 0.7, 0.3, 0x5a6b80)]), ...[0xff5a5a, 0xffe14d, 0x5fe08a].map((c, i) => blob((i - 1) * 1.2, 4, 2.05, 0.4, 0.4, 0.15, c))]) },
  gum: { icon: '👾', bits: [0xc64df0, 0xff8fe8, 0xffffff], geo: () => join([blob(0, 3.6, 0, 4, 3.9, 3.6, 0xb04de0, 2), blob(0, 2.6, 1, 2.9, 2.5, 2.9, 0xe0a0ff, 2), ...face(5.4, 2.9, 1.1), blob(0, 3.4, 3.7, 1.4, 0.7, 0.35, 0x4a1540, 2), ...[-1, 0, 1].map((i) => paint(new THREE.ConeGeometry(0.25, 0.6, 4).rotateX(Math.PI).translate(i * 0.7, 3.8, 4), 0xffffff)), ...[-1, 1].flatMap((s) => [paint(new THREE.ConeGeometry(0.6, 1.8, 7).rotateZ(-s * 0.4).translate(s * 2, 7.8, 0), 0xffe14d), blob(s * 4, 3, 0.6, 1, 1.4, 1, 0xb04de0)])]) },
  snow: { icon: '⛄', bits: [0xffffff, 0xdff1ff, 0xff8a2b], geo: () => join([blob(0, 2.6, 0, 3.6, 3, 3.6, 0xffffff, 2), blob(0, 6.4, 0, 2.6, 2.4, 2.6, 0xf2f8ff, 2), ...face(7.1, 2.1, 0.9), paint(new THREE.ConeGeometry(0.45, 2.4, 8).rotateX(Math.PI / 2).translate(0, 6.3, 3.4), 0xff8a2b), cylY(2.4, 2.4, 0.4, 16, 0, 8.6, 0, 0x4a3f6b), cylY(1.6, 1.6, 2, 16, 0, 9.7, 0, 0x4a3f6b), cylY(1.65, 1.65, 0.5, 16, 0, 9.1, 0, 0xff5f6d), ...[-1, 1].map((s) => bx(3.4, 0.35, 0.35, 0, 0, 0, 0x7a4b2a).rotateZ(s * 0.5).translate(s * 3.9, 5.2, 0.4)), ...[1.6, 2.8, 4].map((y) => blob(0, y, 3.5 - Math.abs(y - 2.8) * 0.25, 0.3, 0.3, 0.2, 0x33313f, 0))]) },
  hen: { icon: '🐔', bits: [0xffffff, 0xff4d5e, 0xffa62b], geo: () => join([blob(0, 3.8, 0, 3.4, 3.2, 3.9, 0xffffff, 2), blob(0, 7.6, 1.6, 1.9, 2.2, 1.9, 0xffffff, 2), ...face(8.1, 3.1, 0.75), paint(new THREE.ConeGeometry(0.8, 1.8, 6).rotateX(Math.PI / 2).translate(0, 7.1, 4), 0xffa62b), ...[-1, 0, 1].map((i) => blob(0, 9.9 - Math.abs(i) * 0.3, 1.6 + i * 0.8, 0.4, 0.8, 0.6, 0xff4d5e)), blob(0, 5.9, 3.4, 0.4, 0.8, 0.3, 0xff4d5e), ...[-1, 1].flatMap((s) => [blob(s * 3.3, 4, -0.3, 0.6, 1.8, 2.3, 0xe8edf6, 1), cylY(0.3, 0.3, 1.6, 6, s * 1.2, 0.8, 0, 0xffa62b), blob(s * 1.2, 0.15, 0.6, 0.9, 0.2, 1.1, 0xffa62b, 0)])]) },
};
const bossM = put(scene, BOSS.gum.geo(), vcMat), bossGeo = {}, bossDeal = dealer(Object.keys(BOSS));

// ---------------------------------------------------------------- a round
const pos = new THREE.Vector3(), V = new THREE.Vector3(); let head, speed, vy, air, kind = 'dino', ram, ramWait, over, taps, safe, size, giant, spin, score, need, done, rivals, boss, wave, event, eventT, eventN, ballV, birds, wob, demoT, demoAt, pitch, bank;
const surprise = dealer(['drop', 'ball', 'shroom', 'tntrain']);
g.reset = () => {
  clearGroup(props); tumbler.clear(); items = []; for (const k of Object.values(KIND)) k.crowd.clear(); dark.clear(); pos.set(0, 0, 10); buildArena();
  head = Math.PI; speed = vy = ram = ramWait = over = taps = spin = giant = score = done = wob = pitch = bank = 0; size = 1; air = false; safe = 2; boss = wave = event = null; eventT = rand(8, 12); demoT = 0; bossM.visible = ring.visible = shroom.visible = bigBall.visible = false;
  for (let i = 0; i < 8; i++) place_(3.4, (x, z) => pile(x, z)); for (let i = 0; i < 9; i++) place_(2.1, (x, z) => { const k = solos(); add(k, x, KIND[k].r, z, k === 'loo' || k === 'snowman' ? rand(-0.5, 0.5) : rand(TAU)); });
  need = Math.min(44 + g.level * 2, 62);
  rivals = shuffle([0, 1, 2, 3]).slice(0, Math.min(3, 2 + (g.level > 3 ? 1 : 0))).map((c, i) => { const root = new THREE.Group(); put(root, rivalGeo[c], vcMat); const d = put(root, animalGeo(pick(ANIMALS)), vcMat, 0, 1.8, -0.5); d.scale.setScalar(0.95); root.rotation.order = 'YXZ'; props.add(root); return { root, x: (i % 2 ? 1 : -1) * W * 0.6, z: -D * 0.5 + i * 6, h: 0, v: 0, y: 0, vy: 0, out: 0, mad: 0, wait: rand(7, 11) + i * 4, to: null, sh: dark.add() }; }); mine = dark.add();
  if (driver) tilt.remove(driver.root); driver = makeAnimal(undefined, 0.95); driver.root.position.set(0, 1.75, -0.5); tilt.add(driver.root); hullM.geometry = TRUCK[kind].geo;
  g.count('💥', 0); g.progress(0, '🚚'); g.button('ram', '🔥'); draw(0, true);
  if (g.playing) { const all = Object.keys(TRUCK); g.choose(all.map((k) => ({ icon: TRUCK[k].icon })), (i) => { kind = all[i]; hullM.geometry = TRUCK[kind].geo; wob = 1; honk(); }, { low: true }); }
};
let mine;
g.press = (key) => {
  if (over > 0) { taps++; wob = 1; sfx.knock(); tilt.rotation.x += 0.2; if (taps >= 4) over = Math.min(over, 0.01); return; } if (key === 'jump') jump(); else if (key === 'ram') nitro();
};
function jump() { if (air || spin > 0) return; air = true; vy = TRUCK[kind].jump; pos.y += 0.05; sfx.boing(); driver.cheer = 1; }
function nitro() { if (ramWait > 0) { sfx.tap(); return; } ram = TRUCK[kind].ram; ramWait = ram + TRUCK[kind].wait; speed = 30; sfx.whoosh(); g.shake(0.3); driver.cheer = 1; }
/** On your roof! Loot falls out; tap to rock the truck until it stands again. */
function flip(text, fx = 0, fz = 0) {
  if (over > 0 || safe > 0 || giant > 0 || g.state !== 'playing' || done) return false; over = 5; taps = 0; air = true; vy = 13; pos.y += 0.1; ram = 0; speed = 0; push.set(fx, 0, fz); sfx.crash(1.6); g.oops(text ?? pick(['💥', '🙃', '😵']), pos, 1); g.slowmo(0.4, 0.5);
  const lost = boss ? 0 : Math.min(5, score); if (!boss) { score -= lost; g.count('💥', score); g.progress(score / need); } for (let i = 0; i < lost; i++) { const it = add('crate', pos.x + rand(-4, 4), 0.75, pos.z + rand(-4, 4), rand(TAU), 6 + rand(5)); it.fresh = 1.5; } bits.burst(pos, [0xc9ced9, 0x33313f, 0xffd23f], { n: 18, speed: 8, up: 12, size: 0.35 }); return true;
}
const push = new THREE.Vector3();
function smash(it) {
  it.hit = true; const p = it.m.position, q = it.k, dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz) || 1, v = Math.max(8, speed); if (q.gone) it.m.visible = false; else tumbler.hit(it.m, (dx / d) * v * rand(0.4, 0.9) + Math.sin(head) * v * 0.6, rand(8, 16), (dz / d) * v * rand(0.4, 0.9) + Math.cos(head) * v * 0.6, { floor: q.r * 0.6 });
  bits.burst(p, q.bits, { n: q.gone ? 12 : 5, speed: 7, up: 10, size: 0.42 }); if (g.t - (smash.at || 0) > 0.05) { smash.at = g.t; if (q.snd !== 'boom') sfx[q.snd](); }
  if (q.loo) { const a = put(props, animalGeo(pick(ANIMALS)), vcMat, p.x, 1, p.z); tumbler.hit(a, rand(-6, 6), 20, rand(-3, 6), { floor: 0.5, life: 3 }); sfx.whee(); g.pop('🚽😱', p); }
  if (q.bad) { boom(p); return; } if (!g.playing || boss) return; score += q.worth ?? 1; g.count('💥', score); g.progress(score / need); g.shake(0.25); if (Math.random() < 0.07) g.pop(pick(['💥', '🤩', '😂', 'WOW!', 'BAM!']), p); if (score >= need) showBoss();
}
function boom(p) { sfx.boom(); g.shake(1.1); bits.puff(p, 0xffb04a, { n: 18, speed: 8, up: 9, size: 1.4 }); bits.puff(p, 0x5a5468, { n: 8, speed: 5, up: 10, size: 1.3, life: 1.2 }); g.pop('KABOOM!', p); for (const it of items) if (!it.hit && Math.hypot(it.m.position.x - p.x, it.m.position.z - p.z) < 6) { if (it.k.bad) g.later(0.18, () => !it.hit && smash(it)); else smash(it); } for (const r of rivals) if (r.out <= 0 && Math.hypot(r.x - p.x, r.z - p.z) < 6) knock(r); if (boss && Math.hypot(boss.x - p.x, boss.z - p.z) < 9) hurt(1); if (Math.hypot(pos.x - p.x, pos.z - p.z) < 5.5 && pos.y < 4 && ram <= 0) flip('💣😵', pos.x - p.x, pos.z - p.z); }
function knock(r) { r.out = 3.4; r.vy = 14; r.y = 0.1; r.mad = 0; r.wait = rand(7, 11); r.px = (r.x - pos.x) * 1.6; r.pz = (r.z - pos.z) * 1.6; sfx.crash(1.3); g.shake(0.6); bits.burst({ x: r.x, y: 2, z: r.z }, [0xc9ced9, 0xffd23f, 0x33313f], { n: 16, speed: 8, up: 12, size: 0.4 }); if (g.playing) { g.pop(pick(['BONK!', '🤣', '🙃']), r.root.position); if (!boss) { score = Math.min(need - 1, score + 4); g.count('💥', score); g.progress(score / need); } } }
function showBoss() { const k = bossDeal(); bossM.geometry = bossGeo[k] ??= BOSS[k].geo(); boss = { k, hp: 5, max: 5, x: pos.x > 0 ? -W * 0.45 : W * 0.45, z: -D * 0.35, y: 34, vy: 0, t: 0, hop: 2.4, hit: 0, h: 0, s: 1 }; bossM.visible = true; event = null; bigBall.visible = shroom.visible = false; g.progress(1, BOSS[k].icon); g.pop('⚠️ BOSS! ⚠️', null); roar(); g.count('❤️', 5); }
function hurt(n) { if (!boss || boss.hit > 0 || boss.y > 5 || boss.hp <= 0) return; boss.hp -= n; boss.hit = 0.7; sfx.crash(1.8); g.shake(0.8); bits.burst({ x: boss.x, y: 5 * boss.s, z: boss.z + 1 }, BOSS[boss.k].bits, { n: 26, speed: 9, up: 12, size: 0.6 }); g.count('❤️', Math.max(0, Math.ceil(boss.hp - 0.01))); g.progress(clamp(boss.hp / boss.max, 0, 1)); if (n >= 1) g.pop(pick(['POW!', 'BAM!', 'OUCH!']), V.set(boss.x, 8, boss.z));
  if (boss.hp <= 0.01) { done = 0.001; boss.hp = 0; g.slowmo(0.3, 1.2); g.shake(2); sfx.boom(); roar(); g.pop('💥💥💥', V.set(boss.x, 6, boss.z)); bossM.visible = false; ring.visible = false; wave = null; for (let i = 0; i < 4; i++) bits.burst({ x: boss.x, y: 3 + i * 2, z: boss.z }, BOSS[boss.k].bits, { n: 34, speed: 13, up: 18, size: 0.9, life: 2 }); for (let i = 0; i < 26; i++) { const it = add('gift', boss.x, 1, boss.z); it.hit = true; tumbler.hit(it.m, rand(-15, 15), rand(12, 26), rand(-12, 14), { floor: 0.75, life: 30, spin: 5 }); } g.later(2.6, () => g.win(g.stars(3, 7))); } }

g.update = (dt) => {
  const T = TRUCK[kind], demo = g.state === 'title', live = g.playing && !done; safe = Math.max(0, safe - dt); ram = Math.max(0, ram - dt); ramWait = Math.max(0, ramWait - dt); spin = Math.max(0, spin - dt); giant = Math.max(0, giant - dt); wob = damp(wob, 0, 4, dt); size = damp(size, giant > 0 ? 1.75 : 1, 5, dt);
  if (g.playing) g.button('ram', null, ramWait <= 0);
  // ------------------------------------------------ driving: towards the finger
  let goal = 0, dx = 0, dz = 0;
  if (g.finger.on && live) { V.set(g.finger.x, g.finger.y, 0.5).unproject(g.camera).sub(g.camera.position); const k = -g.camera.position.y / Math.min(-0.05, V.y); dx = g.camera.position.x + V.x * k - pos.x; dz = g.camera.position.z + V.z * k - pos.z; goal = clamp((Math.hypot(dx, dz) - 1.5) * 2.2, 0, T.speed); }
  else if (demo) { demoT -= dt; if (demoT < 0 || !demoAt || demoAt.hit) { demoT = 5; demoAt = pick(items.filter((i) => !i.hit && !i.k.bad && !i.k.tough)); if (!demoAt) { g.reset(); return; } } dx = demoAt.m.position.x - pos.x; dz = demoAt.m.position.z - pos.z; goal = T.speed * 0.8; if (Math.random() < dt * 0.4) jump(); }
  if (over > 0) { over -= dt; if (over <= 0 && !air) { over = 0; safe = 2.2; air = true; vy = 9; pos.y += 0.05; tilt.rotation.x = 0; sfx.boing(); if (g.playing) g.pop(pick(['💪', '😎', '🙌']), pos); } else if (over <= 0) over = 0.05; goal = 0; push.multiplyScalar(Math.exp(-3 * dt)); pos.x += push.x * dt * 2; pos.z += push.z * dt * 2; }
  if (spin > 0) { head += dt * 13; goal = speed * 0.9; } else if (goal > 0.3 && over <= 0) { let a = Math.atan2(dx, dz) - head; a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; const turn = clamp(a * 7, -5.2, 5.2) * (air ? 0.4 : 1); head += turn * dt; bank = damp(bank, -turn * 0.035 * Math.min(1, speed / 10), 8, dt); goal *= Math.abs(a) > 1.2 ? 0.45 : 1; } else bank = damp(bank, 0, 8, dt);
  if (ram > 0) goal = 30; if (!air || ram > 0) speed = damp(speed, over > 0 ? 0 : goal, goal > speed ? 3.4 : 2.6, dt); const sx = Math.sin(head), sz = Math.cos(head); if (spin > 0) { pos.x += slide.x * dt; pos.z += slide.z * dt; } else { pos.x += sx * speed * dt; pos.z += sz * speed * dt; }
  if (!inside(pos.x, pos.z, 2.4)) { const k = Math.hypot(pos.x / (W - 2.4), pos.z / (D - 2.4)); if (round_) { pos.x /= k; pos.z /= k; } else { pos.x = clamp(pos.x, -W + 2.4, W - 2.4); pos.z = clamp(pos.z, -D + 2.4, D - 2.4); } if (speed > 14 && g.t - (bump.at ?? 0) > 0.6) { bump.at = g.t; sfx.boing(); wob = 1; g.shake(0.3); speed *= 0.3; ram = 0; } }
  const f = floorAt(pos.x, pos.z), rise = dt > 0 ? (f - bump.y) / dt : 0; bump.y = f;
  if (!air) { if (pos.y + vy * dt - G * dt * dt > f + 0.05 && vy > 3) { air = true; sfx.whee(); driver.cheer = 1; if (g.playing) g.pop(pick(['🤸', '😮', 'WHEEE!']), pos); } else { pos.y = f; vy = clamp(rise, -12, 12); } }
  if (air) { vy -= G * dt; pos.y += vy * dt; if (pos.y <= f) { const hard = -vy; pos.y = f; air = false; vy = 0; wob = 1; if (hard > 6) { sfx.crash(1); g.shake(0.4); bits.puff(pos, 0xe9d3ac, { n: 12, speed: 7, up: 2, size: 0.7 }); if (over <= 0) for (const it of items) if (!it.hit && Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z) < 4.6 * size && !(it.k.bad)) smash(it); if (boss && Math.hypot(boss.x - pos.x, boss.z - pos.z) < 6.5) hurt(1); } } }
  pitch = damp(pitch, air ? clamp(-vy * 0.04, -0.4, 0.5) : -Math.atan((floorAt(pos.x + sx * 1.6, pos.z + sz * 1.6) - floorAt(pos.x - sx * 1.6, pos.z - sz * 1.6)) / 3.2), 12, dt);
  if (!air && spin <= 0 && over <= 0 && safe <= 0 && giant <= 0) for (const s of slicks) if (Math.hypot(pos.x - s.x, pos.z - s.z) < s.r && speed > 5) { spin = 1; slide.set(sx * speed * 0.8, 0, sz * speed * 0.8); if (g.playing) { sfx.skid(); g.pop('🌀', pos); } }

  // ------------------------------------------------ what did we hit?
  const hw = 1.55 * size, hl = 2.5 * size;
  for (const it of items) {
    const p = it.m.position; if (it.hit) continue; if (it.fresh > 0) it.fresh -= dt; if (p.y > it.y) { it.vy -= G * dt; p.y = Math.max(it.y, p.y + it.vy * dt); if (p.y === it.y && it.vy < -8) { it.vy = 0; bits.puff(p, 0xffffff, { n: 2, size: 0.5 }); if (Math.random() < 0.4) sfx.knock(); } }
    if (over > 0 || it.fresh > 0) continue; const ox = p.x - pos.x, oz = p.z - pos.z; if (Math.abs(ox) > 6 || Math.abs(oz) > 6) continue; const lx = Math.abs(ox * sz - oz * sx), lz = Math.abs(ox * sx + oz * sz), r = it.k.wide ?? it.k.r;
    if (lx < hw + r * 0.8 && lz < hl + r * 0.8 && p.y + it.k.r > pos.y && p.y - it.k.r < pos.y + 3.2 * size) { if (it.k.tough && ram <= 0 && giant <= 0 && !air) { if (speed > 3) { speed = 0; pos.x -= sx * 1.2; pos.z -= sz * 1.2; wob = 1; it.shook = 0.5; if (g.playing) { sfx.boing(); g.pop('🔥 ❗', p); } } continue; } smash(it); }
    else if (p.y > 1.8 && lx < hw + 1.7 && lz < hl + 1.7 && pos.y < p.y && (speed > 4 || air) && !it.k.solo) smash(it);
    if (it.shook > 0) { it.shook -= dt; it.m.rotation.z = Math.sin(g.t * 40) * it.shook * 0.15; }
  }
  if (items.length > 400) items = items.filter((i) => !i.hit);
  // ------------------------------------------------ rivals: they drive about, then get cross and come for you
  for (const r of rivals) {
    if (r.out > 0) { r.out -= dt; r.vy -= G * dt; r.y = Math.max(0, r.y + r.vy * dt); r.x += (r.px ?? 0) * dt; r.z += (r.pz ?? 0) * dt; r.px *= 0.97; r.pz *= 0.97; r.root.rotation.z = r.out > 0.6 ? damp(r.root.rotation.z, Math.PI, 7, dt) : damp(r.root.rotation.z, 0, 12, dt); }
    else {
      r.wait -= dt; if (r.wait < 0 && live && !boss && g.idle < 4 && over <= 0) { r.wait = rand(9, 14); r.mad = 4.2; honk(); g.pop('😡', r.root.position); } r.mad = Math.max(0, r.mad - dt); if (!r.to || Math.hypot(r.to[0] - r.x, r.to[1] - r.z) < 3) r.to = [rand(-W, W) * 0.8, rand(-D, D) * 0.8]; const tx = r.mad ? pos.x : r.to[0], tz = r.mad ? pos.z : r.to[1]; let a = Math.atan2(tx - r.x, tz - r.z) - r.h; a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; r.h += clamp(a * 4, -2.6, 2.6) * dt; r.v = damp(r.v, r.mad ? 15.5 : 7, 2, dt); r.x += Math.sin(r.h) * r.v * dt; r.z += Math.cos(r.h) * r.v * dt; r.y = 0; r.root.rotation.z = damp(r.root.rotation.z, 0, 8, dt);
      if (r.mad && Math.random() < dt * 25) bits.puff({ x: r.x - Math.sin(r.h) * 2, y: 1.5, z: r.z - Math.cos(r.h) * 2 }, 0x6a6474, { n: 1, up: 3, size: 0.5 });
      if (Math.hypot(r.x - pos.x, r.z - pos.z) < 3.6 * Math.max(1, size * 0.8) && pos.y < 2.4 && over <= 0) { if (ram > 0 || giant > 0 || (kind === 'bull' && speed > 11 && !r.mad)) knock(r); else if (r.mad && flip('🚚💥', Math.sin(r.h) * 9, Math.cos(r.h) * 9)) { r.mad = 0; r.v = 0; } else { const d = Math.hypot(r.x - pos.x, r.z - pos.z) || 1; r.x += ((r.x - pos.x) / d) * 6 * dt; r.z += ((r.z - pos.z) / d) * 6 * dt; if (g.t - (r.at ?? 0) > 0.8) { r.at = g.t; sfx.knock(); wob = 0.6; r.to = null; } } }
      else if (Math.hypot(r.x - pos.x, r.z - pos.z) < 3.2 && pos.y >= 2.4 && vy < 0) { knock(r); vy = 12; }
    }
    if (!inside(r.x, r.z, 2.5)) { r.x = clamp(r.x, -W * 0.92 + 1, W * 0.92 - 1) * (inside(r.x, r.z, 2.4) ? 1 : 0.985); r.z = clamp(r.z, -D + 2.5, D - 2.5) * (inside(r.x, r.z, 2.4) ? 1 : 0.985); r.to = null; }
    const y = Math.max(r.y, floorAt(r.x, r.z)); r.root.position.set(r.x, y + (Math.abs(r.root.rotation.z) > 1.5 ? 3.4 : Math.abs(Math.sin(g.t * 14 + r.x)) * 0.08), r.z); r.root.rotation.y = r.h; r.sh.position.set(r.x, y + 0.08, r.z); r.root.visible = !(done && boss); r.sh.visible = r.root.visible;
  }
  if (boss && !done) bossTurn(dt); if (wave) { wave.r += 13 * dt; const d = Math.hypot(pos.x - wave.x, pos.z - wave.z); ring.visible = true; ring.position.set(wave.x, 0.5, wave.z); ring.scale.set(wave.r, 8, wave.r); if (Math.abs(d - wave.r) < 0.8 && pos.y < 0.7 && ram <= 0) flip('🌊😵', (pos.x - wave.x) * 0.6, (pos.z - wave.z) * 0.6); if (wave.r > 17) { wave = null; ring.visible = false; } }
  if (live && !boss) surprises(dt); if (done && g.state === 'won') driver.cheer = 1;

  if (ram > 0) bits.puff({ x: pos.x - sx * 2.6 * size, y: pos.y + 1.6, z: pos.z - sz * 2.6 * size }, pick([0xffa62b, 0xffe14d, 0xff5a4d]), { n: 2, speed: 1.4, size: 0.55 * size, life: 0.4 }); else if (!air && speed > 6 && Math.random() < dt * 16) bits.puff({ x: pos.x - sx * 2, y: pos.y + 0.3, z: pos.z - sz * 2 }, 0xe9d3ac, { n: 1, size: 0.5 });
  motor.set(g.playing ? 0.3 + Math.min(0.45, speed * 0.03) : 0, 48 + speed * 4 + (over > 0 ? 50 : 0)); fanRows.forEach((r, i) => { r.position.y = Math.abs(Math.sin(g.t * (done ? 9 : 4) + i * 1.5)) * (done || ram > 0 ? 1 : 0.35); });
  driver.update(dt); tumbler.update(dt); bits.update(dt); draw(dt); const near = (o) => Math.abs(o.position.x - pos.x) < 45; for (const k of Object.values(KIND)) k.crowd.sync(near);
};
const bump = { at: 0, y: 0 }, slide = new THREE.Vector3();
function draw(dt, snap = false) {
  truck.position.set(pos.x, pos.y, pos.z); truck.rotation.y = head; g.wake(pos, Math.sin(head) * speed, Math.cos(head) * speed); truck.scale.setScalar(size * (1 + Math.sin(g.t * 22) * 0.08 * wob)); truck.visible = safe <= 0 || !g.playing || Math.sin(g.t * 25) > -0.4; const up = over > 0 && !(over < 0.06);
  tilt.rotation.z = damp(tilt.rotation.z, up ? Math.PI : 0, up ? 6 : 11, dt); tilt.rotation.x = up ? Math.sin(g.t * 9) * 0.08 * (1 + wob * 4) : damp(tilt.rotation.x, pitch, 14, dt); truck.rotation.z = up ? 0 : bank; tilt.position.y = damp(tilt.position.y, up ? 3.3 : 0, 9, dt) + (up ? 0 : Math.sin(g.t * 17) * 0.012); wheels.forEach((w) => { w.rotation.x += (up ? 20 : speed / 0.95) * dt; });
  mine.position.set(pos.x, floorAt(pos.x, pos.z) + 0.1, pos.z); mine.scale.setScalar(size * clamp(1 - (pos.y - mine.position.y) * 0.05, 0.5, 1)); dark.sync(() => true);
  const wide = boss ? 5 : 0; if (done && g.state === 'won') g.look(pos.x + 5, 6, pos.z + 13, pos.x, 2.4, pos.z, 2.5, dt); else g.look(pos.x * 0.86, 15.5 + wide * 0.8 + size * 2 + pos.y * 0.3, pos.z * 0.9 + 17.5 + wide, pos.x * 0.86, 0.5 + pos.y * 0.3, pos.z * 0.9 - 2.5 - wide * 0.5, 6, dt, snap);
}
function bossTurn(dt) {
  const b = boss; b.t += dt; b.hit = Math.max(0, b.hit - dt); b.vy -= 34 * dt; b.y += b.vy * dt; const d = Math.hypot(pos.x - b.x, pos.z - b.z) || 1; b.s = damp(b.s, 0.62 + 0.38 * (b.hp / b.max), 4, dt);
  if (b.y <= 0) { if (b.vy < -10) { wave = { x: b.x, z: b.z, r: 2.5 }; sfx.boom(); g.shake(1); bits.puff({ x: b.x, y: 0.4, z: b.z }, 0xe9d3ac, { n: 16, speed: 9, up: 2, size: 1 }); b.sq = 1; for (const it of items) if (!it.hit && Math.hypot(it.m.position.x - b.x, it.m.position.z - b.z) < 4) smash(it); } b.y = 0; b.vy = 0; b.hop -= dt; if (b.hop < 0 && g.idle < 6) { b.hop = rand(1.3, 2.1); b.vy = 17; b.vx = clamp(pos.x - b.x, -9, 9) * 0.75; b.vz = clamp(pos.z - b.z, -9, 9) * 0.75; tone({ f: 130, f2: 260, type: 'square', d: 0.25, v: 0.1 }); } }
  else if (b.vx !== undefined) { b.x = clamp(b.x + b.vx * dt, -W + 6, W - 6); b.z = clamp(b.z + b.vz * dt, -D + 6, D - 6); }
  if (d < 5.2 * b.s && b.y < 2.5 && over <= 0) { if (ram > 0) { hurt(1); ram = 0; } else if (giant > 0 || speed > 8) hurt(0.34); if (safe <= 0 && b.vy < -4 && b.y > 0.3) flip('🙃', pos.x - b.x, pos.z - b.z); pos.x += ((pos.x - b.x) / d) * 2.2; pos.z += ((pos.z - b.z) / d) * 2.2; if (speed > 6) { speed = 0; wob = 1; sfx.boing(); } }
  b.h = Math.atan2(pos.x - b.x, pos.z - b.z); b.sq = damp(b.sq ?? 0, 0, 5, dt); const q = 1 + Math.sin(g.t * 26) * (b.sq * 0.12 + b.hit * 0.18) + Math.sin(g.t * 4) * 0.02; bossM.position.set(b.x, b.y, b.z); bossM.rotation.set(0, b.h * 0.8, Math.sin(g.t * 2.4) * 0.05); bossM.scale.set(b.s * (2 - q), b.s * q, b.s * (2 - q));
}
// ---------------------------------------------------------------- now and then something happens
function surprises(dt) {
  const left = items.filter((i) => !i.hit && !i.k.bad).length; eventT -= dt * (g.idle < 5 ? 1 : 0); if (!event && (eventT < 0 || (left < need - score + 8 && g.idle < 5))) { event = left < need - score + 14 ? 'drop' : surprise(); eventT = rand(9, 13); eventN = 0; if (event === 'drop') { g.pop('📦⬇️', null); sfx.whee(); for (let i = 0; i < 3; i++) place_(3.2, (x, z) => pile(x, z, 26 + i * 8)); event = null; } else if (event === 'tntrain') { g.pop('💣', null); for (let i = 0; i < 4; i++) place_(1.2, (x, z) => add('tnt', x, 0.95, z, 0, 22 + i * 7)); event = null; } else if (event === 'shroom') { shroom.visible = place_(2, (x, z) => shroom.position.set(x, 0, z)); g.pop('🍄', shroom.position); eventN = 14; } else { bigBall.visible = true; bigBall.position.set(rand(-W, W) * 0.6, 24, rand(-D, D) * 0.4); ballV = new THREE.Vector3(rand(-4, 4), 0, rand(-4, 4)); eventN = 13; g.pop('🏐', null); } }
  if (event === 'shroom') { eventN -= dt; shroom.scale.setScalar(1 + Math.sin(g.t * 6) * 0.1); shroom.rotation.y += dt; if (Math.hypot(shroom.position.x - pos.x, shroom.position.z - pos.z) < 3.4) { giant = 7; sfx.grow(); g.pop('BIG!', pos); wob = 1; eventN = 0; } if (eventN <= 0) { shroom.visible = false; event = null; } }
  if (event === 'ball') { // push it into things
    eventN -= dt; const b = bigBall.position; ballV.y -= G * dt; b.addScaledVector(ballV, dt); if (b.y < 2.6) { b.y = 2.6; ballV.y = Math.abs(ballV.y) > 4 ? -ballV.y * 0.7 : 0; if (ballV.y > 3) sfx.boing(); } if (!inside(b.x, b.z, 3)) { ballV.x = -Math.sign(b.x) * Math.abs(ballV.x) * (Math.abs(b.x) > W * 0.5 ? 1 : 0.4); ballV.z = -Math.sign(b.z) * Math.abs(ballV.z) * (Math.abs(b.z) > D * 0.5 ? 1 : 0.4); b.x *= 0.985; b.z *= 0.985; } bigBall.rotation.x += ballV.z * dt * 0.4; bigBall.rotation.z -= ballV.x * dt * 0.4;
    const d = Math.hypot(b.x - pos.x, b.z - pos.z); if (d < 4.6 && b.y < 6) { ballV.x = ((b.x - pos.x) / d) * (9 + speed); ballV.z = ((b.z - pos.z) / d) * (9 + speed); ballV.y = 9; sfx.boing(); g.pop('BOING!', b); } if (b.y < 5) for (const it of items) if (!it.hit && Math.hypot(it.m.position.x - b.x, it.m.position.z - b.z) < 3.4 && Math.hypot(ballV.x, ballV.z) > 3) smash(it); if (eventN <= 0) { bigBall.visible = false; event = null; bits.puff(b, 0xffffff, { n: 12, speed: 6, size: 1 }); sfx.pop(2); }
  }
}
g.start();
