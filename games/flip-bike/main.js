// Hold the gas, jump, and hold in the air to flip. A crooked landing, a rock, a cow, a missed gap or a slow loop is a
// CRASH: rider and bike fly apart and stars are lost. The whole track is made up anew every round, and so are the surprises.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal, makeHat, animalGeo } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, flatMat, scatter, shadow, clearGroup, once, put } from '../../shared/scenery.js';
import { nextPlace, PLANT } from '../../shared/places.js';
import { bx, cylY, cylZ, paint } from '../../shared/geo.js';
import { tone } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const MID = 1.1, ST = 0.5, X0 = -60, TAU = Math.PI * 2; // the bike turns around its middle, MID above the wheels
const g = createGame({ id: 'flip-bike', title: 'Flip Bike', fov: 42, far: 230, fog: [80, 210], buttons: [{ key: 'flip', icon: '🤸', color: '#a66bff' }, { key: 'gas', icon: '🏁', color: '#36c26e' }], music: { bpm: 140, root: 247 } });
const { scene, sfx } = g, bits = makeBits(scene), tumbler = makeTumbler(), motor = makeMotor('square');
const moo = () => { tone({ f: 170, f2: 120, type: 'sawtooth', d: 0.7, v: 0.14, a: 0.08 }); };

// ---------------------------------------------------------------- the track: pieces put one after the other
let hs = [], base = [], pits = [], loops = [], plan = [], end = 700, place_;
const at = (list, x) => { const f = clamp((x - X0) / ST, 0, list.length - 1.001), i = Math.floor(f); return list[i] + (list[i + 1] - list[i]) * (f - i); };
const H = (x) => at(hs, x), slope = (x) => (H(x + 0.3) - H(x - 0.3)) / 0.6, pitAt = (x) => pits.find((p) => x > p.a && x < p.b);
const ease = (k) => k * k * (3 - 2 * k), HARD = ['rock', 'cow', 'cactus', 'tnt'], SOFT = ['hay', 'pumpkin', 'chicken', 'barrel'];
function layout() {
  hs = []; pits = []; loops = []; plan = []; let y = 0; const X = () => X0 + hs.length * ST;
  const add = (len, f) => { const n = Math.round(len / ST), y0 = y; for (let i = 1; i <= n; i++) hs.push(y0 + f(i / n)); y = hs.at(-1); };
  const flat = (len) => add(len, () => 0), arc = (x, h, w) => { for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5; plan.push({ type: 'star', x: x + w * t, y: h + 2 + Math.sin(t * Math.PI) * 2.6 }); } };
  const rise = () => clamp(rand(-4, 4), -5 - y, 7 - y);
  const PIECE = {
    roll() { const n = Math.ceil(rand(2)), a = rand(0.8, 2), r = rise(), x = X(), len = rand(24, 38); add(len, (k) => Math.sin(k * TAU * n) * a * Math.sin(k * Math.PI) + r * ease(k)); if (Math.random() < 0.6) for (let i = 0; i < 5; i++) plan.push({ type: 'star', x: x + 8 + i * 2.2, y: null }); },
    bumps() { const n = 3 + Math.floor(rand(3)), a = rand(0.7, 1.2); add(n * 7, (k) => Math.abs(Math.sin(k * Math.PI * n)) * a); },
    gap() { flat(12); const h = rand(2.4, 3.6), w = rand(5.5, 9.5); add(10, (k) => h * k * k); const a = X(), top = y; arc(a, top, w + 3); for (let i = 0; i < w / ST; i++) hs.push(top - 10); y = top - h * rand(0.3, 0.9); pits.push({ a, b: X(), top, fails: 0, kind: pick(['water', 'water', 'mud', 'slime']) }); const down = clamp(y - (top - h), 0, 4); add(14, (k) => -down * ease(k)); },
    cliff() { flat(8); add(7, (k) => k * k * 1.6); const a = X(), top = y, d = rand(4, 7); y = top - d; hs.push(top - 0.6); arc(a, top - 1.5, 10); add(16, (k) => -1.2 * ease(k)); },
    table() { const h = rand(2.2, 3.4); add(10, (k) => h * k * k); arc(X(), y, 10); add(rand(6, 12), () => 0); add(11, (k) => -h * ease(k)); },
    loop() { flat(20); loops.push({ x: X(), y, r: rand(5.5, 7.5), fails: 0 }); flat(18); },
    soft() { const k = softs(), x = X() + 6; add(22, (q) => Math.sin(q * TAU) * 0.7 * Math.sin(q * Math.PI)); for (let i = 0; i < 4; i++) plan.push({ type: k, x: x + i * 2.4 }); },
    hard() { const n = 1 + (Math.random() < 0.3 + g.level * 0.05 ? 1 : 0); for (let i = 0; i < n; i++) { const x = X() + 13; flat(20); plan.push({ type: hards(), x }); plan.push({ type: 'star', x, y: y + 4.6 }, { type: 'star', x: x - 2.2, y: y + 4.1 }, { type: 'star', x: x + 2.2, y: y + 4.1 }); } },
    toy() { const x = X() + 9, k = pick(['jelly', 'boost', 'mud', 'jelly', 'boost']); flat(20); plan.push({ type: k, x }); if (k === 'jelly') for (let i = 0; i < 6; i++) plan.push({ type: 'star', x: x + 2 + i * 1.8, y: y + 5 + Math.sin((i / 5) * Math.PI) * 3 }); },
  };
  const softs = dealer(SOFT), hards = dealer(HARD), next = dealer(['roll', 'bumps', 'gap', 'gap', 'cliff', 'table', 'loop', 'soft', 'soft', 'hard', 'hard', 'hard', 'toy', 'toy', 'roll']);
  flat(60 + 26); while (X() < 560) PIECE[next()]();
  add(20, (k) => -y * ease(k)); add(16, (k) => 5.5 * k * k); end = X(); add(1, (k) => -5.5 * k); flat(190);
  // a calm line behind the track, for the meadow
  base = hs.map((_, i) => { let s = 0, n = 0; for (let k = i - 40; k <= i + 40; k += 8) { const x = X0 + k * ST, p = pitAt(x); s += p ? p.top - 2 : hs[clamp(k, 0, hs.length - 1)]; n++; } return s / n - 0.6; });
}
const world = new THREE.Group(), props = new THREE.Group(); scene.add(world, props);
const land = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), POND = { water: 0x38b6ee, mud: 0x8a5a34, slime: 0x7ddc3a }, LONG = { axis: 'x', n: 6 };
let clouds = null;
function buildWorld() {
  clearGroup(world); const P = (place_ = nextPlace()); g.sky(...P.sky); g.air(P.name);
  const ROWS = [[7, -14, P.dirt], [7, 0, P.dirt], [6.99, 0, P.land], [3.4, 0, P.land], [3.39, 0.02, 0xe2ad6b], [-3, 0.02, 0xe2ad6b], [-3.01, 0, P.land], [-8, 0, P.land], [-14, 0, P.side], [-120, 0, P.side]], R = ROWS.length, c = new THREE.Color(), LEN = 110;
  for (let from = 0; from < hs.length - 1; from += LEN) {
    const n = Math.min(LEN, hs.length - 1 - from), pos = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) { const h = hs[from + i], b = base[from + i], x = X0 + (from + i) * ST; ROWS.forEach(([z, y, hex], r) => { pos.push(x, r === 0 ? Math.min(h, b) + y : (z < -100 ? -1 : z < -13 ? b : h) + y, z); c.set(hex); col.push(c.r, c.g, c.b); }); }
    for (let i = 0; i < n; i++) for (let r = 0; r < R - 1; r++) { const a = i * R + r, b = a + R; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = once(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); put(world, geo, land).renderOrder = 10;
  }
  const clear = (x) => !pitAt(x - 3) && !pitAt(x + 3) && !pitAt(x), spot = (a, b, s0, s1) => () => { let x; do x = rand(-50, end + 150); while (!clear(x)); const z = -rand(a, b); return { x, y: z < -14 ? at(base, x) * (1 - (-z - 14) / 106) - 0.3 : lerp(H(x), at(base, x), clamp((-z - 8) / 6, 0, 1)) - 0.15, z, s: rand(s0, s1) }; };
  P.plants.slice(0, 2).forEach((k, i) => scatter(world, PLANT[k](), 70, spot(i ? 12 : 9, 60, 1.3, 2.7), vcMat, LONG)); P.small.forEach((k) => scatter(world, PLANT[k](), 30, spot(4.6, 14, 0.7, 1.4), vcMat, LONG));
  scatter(world, GEOhill, 34, (i) => ({ x: -60 + i * 28, y: -6, z: -112 - rand(18), s: rand(16, 30), sx: 1.3, color: P.hill }), vcMat, LONG);
  for (const p of pits) { const w = p.b - p.a, m = put(world, once(new THREE.BoxGeometry(w + 0.6, 6, 15)), new THREE.MeshLambertMaterial({ color: POND[p.kind] }), (p.a + p.b) / 2, p.top - 6.2, -0.6); m.renderOrder = 9; }
  for (const l of loops) { // a ribbon that goes round and shifts a little sideways, so the way out is next to the way in
    const pos = [], col = [], idx = [], N = 44; for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, off = (i / N - 0.5) * 3; for (const [w, r] of [[-1.5, 0], [1.5, 0]]) { pos.push(l.x + Math.sin(a) * (l.r + 0.12), l.y + l.r - Math.cos(a) * (l.r + 0.12), off + w); c.set((i >> 1) % 2 ? 0xff5f6d : 0xffffff); col.push(c.r, c.g, c.b); } if (i < N) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    const geo = once(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); put(world, geo, land);
  }
}
const GEOhill = GEO.hill(); clouds = scatter(scene, GEO.cloud(), 12, () => ({ x: rand(-70, 110), y: rand(24, 42), z: -100, s: rand(2.2, 4), ry: 0 }));

// ---------------------------------------------------------------- three bikes and a rider
const bike = new THREE.Group(), turn = new THREE.Group(); turn.rotation.y = Math.PI / 2; turn.position.y = -MID; bike.add(turn); scene.add(bike);
const tyreGeo = (fat) => join([paint(new THREE.TorusGeometry(0.56, 0.2, 8, 20).scale(1, 1, fat).rotateY(Math.PI / 2), 0x33313f), ...[0, 1, 2].map((i) => { const b = new THREE.BoxGeometry(0.08, 1, 0.09); b.rotateX((i * Math.PI) / 3); return paint(b, 0xe8ecf4); }), blob(0, 0, 0, 0.16 * fat, 0.16, 0.16, 0xffd23f, 1)]);
const rod = (y, z, len, rx, hex, r = 0.09) => { const c = new THREE.CylinderGeometry(r, r, len, 8).rotateX(rx); c.translate(0, y, z); return paint(c, hex); };
const frame = (c, c2, extra = []) => join([
  blob(0, 1.45, 0.3, 0.34, 0.32, 0.62, c, 2), blob(0, 1.4, -0.6, 0.3, 0.17, 0.65, 0x33313f, 2), blob(0, 1.75, -1.15, 0.24, 0.1, 0.5, c, 2), blob(0, 1.5, 1.12, 0.24, 0.09, 0.55, c, 2),
  blob(0, 0.98, 0, 0.3, 0.34, 0.42, 0xc9ced9, 1), rod(1.35, 0.95, 1.4, -0.35, 0xe8ecf4), rod(1.05, -0.62, 1.15, 1.05, c2), rod(0.75, -0.75, 1.1, Math.PI / 2, 0xc9ced9, 0.12), bx(1.3, 0.1, 0.1, 0, 2.05, 0.7, 0x33313f), blob(0, 1.85, 0.92, 0.2, 0.2, 0.14, 0xfff3a0, 2), ...extra]);
const RIDE = {
  sport: { icon: '🏍️', top: 18, flip: 10.5, jump: 9.5, wheel: 1, crush: false, geo: frame(0x2f7bff, 0xff4d4d, [bx(0.7, 0.12, 0.5, 0, 2.1, -1.5, 0xff4d4d)]), tyre: tyreGeo(1) },
  scoot: { icon: '🛵', top: 15.5, flip: 8.5, jump: 13, wheel: 0.85, crush: false, geo: frame(0xff7ab8, 0xffffff, [blob(0, 1.35, 1.05, 0.55, 0.75, 0.16, 0xff7ab8, 2), bx(0.7, 0.55, 0.6, 0, 1.95, -1.45, 0xffe14d), blob(0, 0.95, -0.7, 0.42, 0.4, 0.62, 0xff7ab8, 2)]), tyre: tyreGeo(1.2) },
  tank: { icon: '🚜', top: 15.5, flip: 7.5, jump: 9.5, wheel: 1.35, crush: true, geo: frame(0x36c26e, 0xffd23f, [bx(0.9, 0.4, 0.25, 0, 1.5, 1.75, 0xffd23f), ...[-1, 0, 1].map((i) => paint(new THREE.ConeGeometry(0.12, 0.4, 5).rotateX(Math.PI / 2).translate(i * 0.3, 1.5, 2.05), 0xffffff))]), tyre: tyreGeo(2.2) },
};
const frameM = put(turn, RIDE.sport.geo, vcMat), wheels = [1.1, -1.1].map((z) => put(turn, RIDE.sport.tyre, vcMat, 0, 0.76, z));
const flames = put(turn, join([paint(new THREE.CylinderGeometry(0.24, 0.3, 1.1, 9).rotateX(Math.PI / 2), 0xffffff), paint(new THREE.ConeGeometry(0.24, 0.5, 9).rotateX(Math.PI / 2).translate(0, 0, 0.8), 0xff4d5e)]), vcMat, 0.5, 1.25, -0.8); flames.visible = false;
let rider = null, ride = 'sport'; const dark = shadow(3.4); scene.add(dark);
function dress() { const r = RIDE[ride]; frameM.geometry = r.geo; wheels.forEach((w) => { w.geometry = r.tyre; w.scale.setScalar(r.wheel); w.position.y = 0.76 * r.wheel; }); }

// ---------------------------------------------------------------- things on the track
const KIND = {
  hay: { geo: join([cylZ(0.9, 0.9, 1.7, 14, 0, 0.9, 0, 0xf4cf5e), cylZ(0.6, 0.6, 1.74, 14, 0, 0.9, 0, 0xdfae3a), cylZ(0.3, 0.3, 1.78, 12, 0, 0.9, 0, 0xf4cf5e)]), bits: [0xf4cf5e, 0xdfae3a], snd: 'crash' },
  barrel: { geo: join([cylY(0.68, 0.68, 1.5, 12, 0, 0.75, 0, 0xff7043), cylY(0.71, 0.71, 0.14, 12, 0, 1.2, 0, 0xffffff), cylY(0.71, 0.71, 0.14, 12, 0, 0.3, 0, 0xffffff)]), bits: [0xff7043, 0xffffff], snd: 'knock' },
  pumpkin: { geo: PLANT.pumpkin().clone().scale(1.4, 1.4, 1.4), bits: [0xff8f2b, 0xffb867, 0xfff0b0], snd: 'squish', gone: true },
  chicken: { geo: join([blob(0, 0.62, 0, 0.6, 0.55, 0.45, 0xffffff, 2), blob(-0.42, 1.2, 0, 0.32, 0.36, 0.3, 0xffffff, 2), blob(-0.42, 1.6, 0, 0.16, 0.16, 0.08, 0xff3d3d, 1), blob(-0.76, 1.18, 0, 0.16, 0.08, 0.1, 0xffa62b, 1), blob(-0.6, 1.3, 0.22, 0.06, 0.08, 0.05, 0x2b2540, 1), blob(0.55, 0.95, 0, 0.24, 0.36, 0.14, 0xffffff, 1), blob(0, 0.66, 0.42, 0.34, 0.24, 0.1, 0xe9eef8, 1), cylY(0.05, 0.05, 0.3, 5, -0.1, 0.1, 0.12, 0xffa62b), cylY(0.05, 0.05, 0.3, 5, 0.1, 0.1, -0.12, 0xffa62b)]), bits: [0xffffff, 0xf3f6ff], snd: 'giggle' },
  rock: { hard: 1, geo: join([blob(0, 0.7, 0, 1.15, 1, 1.3, 0x8f93ab, 0), blob(0.8, 0.4, 0.5, 0.6, 0.55, 0.6, 0x7a7e98, 0), blob(-0.6, 0.35, -0.6, 0.6, 0.45, 0.6, 0xa3a6ba, 0)]), bits: [0x8f93ab, 0xb7b9c9], snd: 'crash' },
  cactus: { hard: 1, geo: PLANT.cactus(), bits: [0x4fae5a, 0xff7ab8], snd: 'squish' },
  cow: { hard: 1, geo: animalGeo('cow'), size: 1.15, bits: [0xffffff, 0xffb3c0], snd: 'knock' },
  tnt: { geo: join([bx(1.6, 1.5, 1.6, 0, 0.75, 0, 0xff3b30), bx(1.66, 0.5, 1.66, 0, 0.75, 0, 0xffffff), cylY(0.06, 0.06, 0.6, 5, 0, 1.75, 0, 0x33313f), blob(0, 2.1, 0, 0.18, 0.18, 0.18, 0xffc93d, 0)]), bits: [0xff3b30, 0xffc93d, 0xffffff], snd: 'boom', gone: true },
  jelly: { geo: join([blob(0, 0.55, 0, 1.7, 0.8, 1.5, 0xc64df0, 2), blob(-0.5, 0.8, 1.05, 0.2, 0.26, 0.12, 0xffffff, 1), blob(0.5, 0.8, 1.05, 0.2, 0.26, 0.12, 0xffffff, 1), blob(-0.5, 0.78, 1.15, 0.1, 0.14, 0.06, 0x1f1b2e, 0), blob(0.5, 0.78, 1.15, 0.1, 0.14, 0.06, 0x1f1b2e, 0)]), stay: true },
  boost: { geo: join([bx(5, 0.1, 3.4, 0, 0.06, 0, 0xff9f1c), ...[-1, 0, 1].flatMap((k) => [-1, 1].map((s) => bx(0.4, 0.12, 1.6, 0, 0, 0, 0xfff3a0).rotateY(s * 0.6).translate(k * 1.5, 0.1, s * 0.6)))]), stay: true },
  mud: { geo: join([paint(new THREE.CylinderGeometry(3.4, 3.4, 0.1, 18).scale(1, 1, 0.75).translate(0, 0.05, 0), 0x7a4a28), blob(1.2, 0.1, 0.6, 0.6, 0.16, 0.5, 0x94602f), blob(-1, 0.1, -0.5, 0.5, 0.14, 0.4, 0x94602f)]), stay: true },
};
const starGeo = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.32 : 0.72; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const e = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }); e.translate(0, 0, -0.1); return paint(e, 0xffd23f); })();
const bus = join([bx(5, 2.2, 2.6, 0, 1.6, 0, 0xffc42e), bx(5.04, 0.8, 2.64, 0, 2.05, 0, 0x8fdcff), ...[-1.9, -0.65, 0.65, 1.9].map((x) => bx(0.2, 0.84, 2.68, x, 2.05, 0, 0xffc42e)), bx(5.04, 0.16, 2.66, 0, 1.2, 0, 0x33313f), ...[-1.5, 1.5].map((x) => cylZ(0.55, 0.55, 2.7, 12, x, 0.55, 0, 0x33313f))]);
const boulder = put(scene, join([blob(0, 0, 0, 2.6, 2.6, 2.6, 0x9a8f86, 1), ...[[1.6, 1.6, 1], [-1.8, 1, 1.4], [0.4, -2, 1.5], [-0.6, 2.2, -1]].map(([x, y, z]) => blob(x, y, z, 0.8, 0.8, 0.8, 0x857a72, 0))]), vcMat);
const ufo = put(scene, join([blob(0, 0, 0, 3, 0.7, 3, 0xa9b6d6, 2), blob(0, 0.6, 0, 1.3, 1.1, 1.3, 0x9bf0d0, 2), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => blob(Math.cos(i * 0.785) * 2.6, -0.15, Math.sin(i * 0.785) * 2.6, 0.25, 0.25, 0.25, i % 2 ? 0xffe14d : 0xff5f8f, 0))]), vcMat);
let items = [], stars = [], pillows = [], fans = [];
const MPIL = [0xff7ab8, 0x6fd3ff, 0xffe14d, 0xb48bff, 0x8ee36b].map((color) => new THREE.MeshLambertMaterial({ color })), KPIL = new THREE.SphereGeometry(1, 12, 8).scale(1.7, 0.62, 1.3);
function addItem(type, px, up = 0) { const k = KIND[type], m = put(props, k.geo, vcMat, px, H(px) + up, 0); m.scale.setScalar(k.size ?? 1); m.rotation.y = type === 'chicken' ? rand(-0.4, 0.4) : type === 'cow' ? -0.9 : 0; const it = { m, k, type, x: px, hit: false, p: rand(9), vy: 0 }; items.push(it); return it; }
function addStar(px, py) { stars.push(put(props, starGeo, vcMat, px, py ?? H(px) + 1.7, 0)); }

// ---------------------------------------------------------------- the round
let x, y, vy, v, spin, rot, air, airT, turned, got, landed, lift, wob, safe, crashT, body, mate, loop, event, eventT, rocket, light, stuck, off;
const surprise = dealer(['boulder', 'ufo', 'starrain', 'rocket', 'light']);
g.reset = () => {
  clearGroup(props); tumbler.clear(); items = []; stars = []; pillows = []; layout(); buildWorld();
  x = 0; y = H(0); vy = 0; v = g.playing ? 0 : 12; rot = spin = airT = turned = got = lift = wob = crashT = rocket = light = stuck = off = 0; safe = 2; air = landed = false; loop = event = null; eventT = rand(9, 14); boulder.visible = ufo.visible = flames.visible = false; bike.visible = true;
  if (rider) rider.root.removeFromParent();
  rider = makeAnimal(undefined, 0.92); rider.body.rotation.x = 0.22; const bare = ['elephant', 'bunny', 'frog', 'lion', 'cow'].includes(rider.kind); if (!bare) { const hat = makeHat('helmet'); hat.position.set(0, 0.12, 0); hat.scale.set(1.04, 1, 1); rider.head.add(hat); } sit(); ride = pick(Object.keys(RIDE)); dress();
  for (const p of plan) if (p.type === 'star') addStar(p.x, p.y); else addItem(p.type, p.x);
  for (let i = 0; i < 5; i++) put(props, bus, flatMat, end + 6 + i * 5.6, H(end + 6), 0).scale.y = 1.1;
  for (let i = 0; i < 44; i++) { const m = put(props, KPIL, pick(MPIL)), r = rand(0, 7), a = rand(TAU); m.position.set(end + 45 + Math.cos(a) * r, H(end + 45) + 0.5 + (7 - r) * rand(0, 0.42), Math.sin(a) * r * 0.55); m.rotation.set(rand(-0.4, 0.4), rand(TAU), rand(-0.4, 0.4)); pillows.push(m); }
  fans = shuffle(['pig', 'cat', 'elephant', 'monkey', 'penguin', 'lion', 'cow']).slice(0, 5).map((k, i) => { const a = makeAnimal(k, 1.6); a.root.position.set(end + 34 + i * 5.5, H(end + 40), -6.5); a.mood = 1; props.add(a.root); return a; });
  g.count('⭐', 0); g.progress(0, '🏍️'); place(0, true);
  if (g.playing) { const all = Object.keys(RIDE); g.choose(all.map((k) => ({ icon: RIDE[k].icon })), (i) => { ride = all[i]; dress(); wob = 1; sfx.crash(0.6); g.pop('GO!', null); }, { low: true }); }
};
function sit() { turn.add(rider.root); rider.root.position.set(0, 1.42, -0.42); rider.root.rotation.set(0, 0, 0); rider.root.scale.setScalar(0.92); }

g.press = (key) => {
  if (key !== 'flip' || crashT > 0 || loop) return;
  if (!air && x < end - 17) { air = true; airT = 0; turned = 0; vy = Math.max(vy, 0) + RIDE[ride].jump; y += 0.05; sfx.boing(); rider.cheer = 1; }
};
/** Rider one way, bike the other, stars everywhere. where = put back here (otherwise: carry on from this spot). */
function crash(text, where = null) {
  if (crashT > 0 || landed || g.state === 'won' || x > end) return; crashT = 2.1; off = where; const w = Math.max(6, v);
  rider.root.getWorldPosition(P); scene.attach(rider.root); mate = { x: P.x, y: P.y, z: 0, vx: w * rand(0.7, 1.2), vy: rand(9, 14), vz: rand(-1, 4), r: rand(7, 12) }; body = { vx: w * rand(0.2, 0.5), vy: rand(5, 9), r: rand(-9, 9) };
  rider.cheer = 1; loop = null; air = false; v = 0; rocket = light = 0; flames.visible = false; g.slowmo(0.35, 0.5); bits.puff(bike.position, 0xffffff, { n: 14, speed: 6, up: 6, size: 0.7 }); bits.burst(bike.position, [0xff4d4d, 0x33313f, 0xc9ced9], { n: 16, speed: 8, up: 11, size: 0.35, floor: H(x) });
  if (g.playing) { sfx.crash(1.6); g.oops(text ?? pick(['💥', 'CRASH!', '😵', '🤕']), bike.position, 1); const lost = Math.min(5, got); got -= lost; g.count('⭐', got); for (let i = 0; i < lost; i++) { const m = put(props, starGeo, vcMat, x, y + 1.5, 0); tumbler.hit(m, rand(-7, 12), rand(8, 15), rand(-6, 6), { floor: H(x) + 0.4, life: 1.8 }); } }
}
const P = new THREE.Vector3();
function getUp() { // poof: back on the bike
  crashT = 0; if (off !== null) x = off; let p; while ((p = pitAt(x))) x = p.b + 1; x = Math.min(x, end - 40); y = H(x); vy = 0; rot = Math.atan(slope(x)); spin = 0; air = false; lift = 0; wob = 1; v = 5; safe = 2; bike.position.z = 0; sit(); boulder.visible = false; if (event === 'boulder') event = null;
  bits.puff({ x, y: y + 1.5, z: 1 }, 0xffffff, { n: 16, speed: 4, up: 4, size: 0.8 }); if (g.playing) sfx.pop(8);
}

function place(dt, snap = false) {
  if (!crashT) { bike.position.set(x, y + MID * RIDE[ride].wheel, loop ? (loop.a / TAU - 0.5) * 3 : damp(bike.position.z, 0, 6, dt)); bike.rotation.set(0, 0, rot); bike.scale.set(1 + wob * 0.18, 1 - wob * 0.25, 1); bike.visible = safe <= 0 || Math.sin(g.t * 26) > -0.4; }
  g.wake(bike.position, v, 0); const p = pitAt(x), h = p ? p.top - 4 : H(x), up = Math.max(0, y - h), big = loop ? 6 : 0;
  dark.position.set(bike.position.x, Math.min(h, y) + 0.1, 0); dark.rotation.z = Math.atan(p ? 0 : slope(x)) * 0.8; dark.scale.setScalar(clamp(3.6 - up * 0.2, 1.4, 3.6)); dark.visible = !crashT && !p && !loop;
  g.look(x + 5.5, y * 0.5 + h * 0.5 + 4.2, 21 + Math.min(12, up * 0.7) + big + (event === 'boulder' ? 5 : 0), x + (event === 'boulder' ? 1 : 4.2), y * 0.55 + h * 0.45 + 1.9, 0, 8, dt, snap); clouds.position.x = x * 0.93; clouds.position.y = h * 0.8;
}
const room = () => MID * (1 - Math.cos(rot - Math.atan(slope(x))));

g.update = (dt) => {
  if (g.state === 'title' && (x > 260 || crashT > 0 && crashT < 0.2)) g.reset();
  const R = RIDE[ride], demo = g.state === 'title', final = x > end - 60, done = landed || g.state === 'won', gas = g.held.gas || demo || (g.playing && x > end - 14), G = light > 0 ? 9 : 21; safe = Math.max(0, safe - dt); rocket = Math.max(0, rocket - dt); light = Math.max(0, light - dt); stuck -= dt; flames.visible = rocket > 0 && !crashT;
  if (demo && !air && !loop && !crashT && safe <= 0) { const o = items.find((i) => !i.hit && (i.k.hard || i.type === 'tnt') && i.x > x && i.x < x + 5.5); if (o) { air = true; airT = turned = 0; vy = Math.max(vy, 0) + 11; } }
  if (crashT > 0) { // both roll along the ground
    crashT -= dt; const b = bike.position, m = mate; body.vy -= 24 * dt; b.x += body.vx * dt; b.y += body.vy * dt; b.z = damp(b.z, 1, 2, dt); bike.rotation.z += body.r * dt; m.vy -= 24 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.z = clamp(m.z + m.vz * dt, -2, 4);
    const f1 = pitAt(b.x) ? -99 : H(b.x) + 0.8, f2 = pitAt(m.x) ? -99 : H(m.x) + 0.4; if (b.y < f1) { b.y = f1; body.vy *= -0.4; body.vx *= 0.7; body.r *= 0.6; } if (m.y < f2) { m.y = f2; if (m.vy < -4) { sfx.boing(); bits.puff({ x: m.x, y: m.y, z: m.z }, 0xe9cf9e, { n: 5, size: 0.4 }); } m.vy *= -0.55; m.vx *= 0.75; m.r *= 0.75; }
    rider.root.position.set(m.x, m.y, m.z); rider.root.rotation.z -= m.r * dt; rider.cheer = 1; x = damp(x, b.x, 4, dt); y = damp(y, Math.max(b.y - 1, pitAt(x) ? pitAt(x).top - 3 : -99), 4, dt); if (crashT <= 0) getUp();
  } else if (loop) { // round and round we go
    const l = loop.l; v += (gas ? 9 : -4) * dt - Math.sin(loop.a) * 15 * dt; v = Math.min(v, 24); loop.a += (v / l.r) * dt; x = l.x + Math.sin(loop.a) * l.r; y = l.y + l.r - Math.cos(loop.a) * l.r; rot = loop.a; bits.puff({ x, y, z: 0 }, 0xffd23f, { n: 1, speed: 0.6, size: 0.2 });
    if (v < 4 && loop.a > 1.1 && loop.a < 5) { l.fails++; crash('😵‍💫', l.fails > 1 ? l.x + 4 : l.x - 19); } else if (v < 1.5 && loop.a <= 1.1) { x = l.x - 14; y = H(x); loop = null; v = 0; rot = 0; if (g.playing) { sfx.oops(); g.pop('🏁 ❗', bike.position); } }
    else if (loop.a > TAU) { x = l.x + 0.6; y = l.y; rot = 0; l.done = true; loop = null; lift = 0; if (g.playing) { got += 5; g.count('⭐', got); g.pop('🌀 +5', bike.position); sfx.grow(); } rider.cheer = 1; }
  } else if (!done) {
    const slow = stuck > 0 ? 0.4 : 1, top = (final ? 20 : R.top) * slow + (rocket > 0 ? 9 : 0); v = damp(v, gas ? top : 0, gas ? (v < top ? 1.7 : 1) : 0.55, dt); if (!air) v = Math.max(gas ? 5 : 0, v - slope(x) * 9 * dt); if (final && x > end - 40) v = Math.max(v, 15); // everybody makes the last jump
    const before = x; x += v * dt; const pit = pitAt(x);
    if (air && before <= end && x > end) launch(19);
    if (!air) {
      const h = pit ? -99 : H(x), was = H(before), fly = y + vy * dt - G * dt * dt;
      if (pit || (fly - h > 0.1 && slope(x) < 0.1 && vy > 3) || h < was - 1 || x > end) { air = true; airT = 0; turned = 0; y = Math.max(fly, was); vy = Math.max(0, vy) + 1; if (g.playing) sfx.whoosh(); rider.cheer = 1; if (x > end) launch(Math.max(vy + 3.5, 14)); }
      else { lift = damp(lift, 0, 12, dt); y = h + lift; vy = dt > 0 ? clamp((h - was) / dt, -14, 14) : 0; rot = damp(rot, Math.atan(slope(x)) + (gas && v < 7 ? 0.35 : 0), 16, dt); }
      const l = loops.find((q) => !q.done && before <= q.x && x > q.x); if (l) { loop = { l, a: 0 }; if (v < 11) v *= 0.8; else v = Math.max(v, 16); if (g.playing) sfx.whee(); }
    } else {
      airT += dt; vy -= G * dt * (x > end ? 0.72 : 1); y += vy * dt; const flipDemo = demo && vy > -3 && y - H(x) > 2.5;
      if ((g.held.flip && airT > 0.16) || flipDemo) spin = damp(spin, R.flip, 12, dt);
      else { const want = Math.atan(pitAt(x + 3) ? 0 : slope(x + 2)) + TAU * Math.round((rot + spin * 0.1) / TAU); spin = clamp((want - rot) * 7, -6.5, 6.5); } // let go: it turns back to level, if there is time
      rot += spin * dt; turned += spin * dt;
      if (turned > 5.2) { turned -= TAU; rider.cheer = 1; if (g.playing) { got += 5; g.count('⭐', got); g.pop(pick(['🤸 +5', '🌀 +5', '😜 +5']), bike.position); sfx.grow(); } }
      if (pit && y < pit.top - 3.4) { splash(pit); } else if (!pit && y < H(x) + room() + (x > end + 40 ? 2.4 : 0) && vy < 2) touch(before);
      const l = loops.find((q) => !q.done && before <= q.x && x > q.x); if (l && y < l.y + l.r * 2) { if (y < l.y + 2.5) { air = false; loop = { l, a: 0 }; } else l.done = true; }
    }
  } else { v = damp(v, 0, 3, dt); rot = damp(rot, 0, 6, dt); y = damp(y, H(end + 45) + 2.2 + Math.abs(Math.sin(g.t * 5)) * 1.1, 8, dt); rider.cheer = 1; }

  if (!crashT) for (const it of items) meet(it, dt);
  for (const it of items) if (!it.hit) { if (it.type === 'cow') { it.m.rotation.y = -0.9 + Math.sin(g.t * 1.3 + it.p) * 0.6; it.m.position.y = H(it.x) + Math.abs(Math.sin(g.t * 3 + it.p)) * 0.12 + (it.fall ? 0 : 0); } else if (it.type === 'jelly') it.m.scale.y = 1 + Math.sin(g.t * 5 + it.p) * 0.08 + (it.sq = damp(it.sq ?? 0, 0, 4, dt)) * Math.sin(g.t * 30) * 0.4; if (it.fall) { it.vy -= 20 * dt; it.m.position.y += it.vy * dt; it.m.rotation.z += dt * 4; if (it.m.position.y < H(it.x)) { it.fall = false; it.m.position.y = H(it.x); it.m.rotation.z = 0; bits.puff(it.m.position, 0xffffff, { n: 6, size: 0.5 }); if (g.playing) sfx.knock(); } } }
  for (let i = stars.length - 1; i >= 0; i--) {
    const s = stars[i]; s.rotation.y = g.t * 3 + i; if (s.userData.vy !== undefined) { s.userData.vy = Math.max(-7, s.userData.vy - 9 * dt); s.position.y = Math.max(H(s.position.x) + 1.5, s.position.y + s.userData.vy * dt); }
    if (!crashT && Math.abs(s.position.x - bike.position.x) < 1.6 && Math.abs(s.position.y - y - 1.2) < 2.6) { props.remove(s); stars.splice(i, 1); bits.burst(s.position, [0xffd23f, 0xfff3a0], { n: 6, speed: 4, up: 4, size: 0.2, vx: v * 0.7, floor: -20 }); if (g.playing) { g.count('⭐', ++got); sfx.coin(got); } }
  }
  if (!final && !done && !demo) surprises(dt);
  wheels.forEach((w) => { w.rotation.x += (v / (0.76 * R.wheel)) * dt; }); wob = damp(wob, 0, 7, dt);
  if (!air && !done && !crashT && v > 3 && Math.random() < dt * 16) bits.puff({ x: x - 1.3, y: y + 0.2, z: rand(-0.4, 0.4) }, stuck > 0 ? 0x7a4a28 : 0xe9cf9e, { n: 1, size: 0.3, vx: 2 });
  if (rocket > 0) bits.puff({ x: x - 2.2, y: y + 1.2, z: 0.4 }, pick([0xff6a1f, 0xffc93d, 0xff3b2e]), { n: 1, speed: 1, up: 1, size: 0.5, life: 0.4, vx: -6 });
  motor.set(g.playing && !done && !crashT ? 0.35 + (gas ? 0.25 : 0) : 0, 60 + v * 3.4 + (air ? 45 : 0) + Math.abs(vy) * 2);
  rider.update(dt); if (x > end - 60) fans.forEach((f) => f.update(dt)); tumbler.update(dt); bits.update(dt); g.progress(x / (end + 45)); place(dt);
};

function meet(it, dt) {
  if (it.hit || it.fall) return; const p = it.m.position, near = Math.abs(p.x - x - 0.5) < (it.k.stay ? 2 : 1.6), dy = y - p.y; if (!near || dy > 1.9) return;
  if (it.type === 'jelly') { if (vy < 6 && !loop) { air = true; airT = turned = 0; vy = 16; y = p.y + 1; it.sq = 1; if (g.playing) { sfx.boing(); g.pop('BOING!', p); } rider.cheer = 1; } return; }
  if (it.type === 'boost') { if (dy < 0.6 && rocket < 0.5) { rocket = 1.1; v += 5; if (g.playing) { sfx.whoosh(); g.pop('⚡', p); } } return; }
  if (it.type === 'mud') { if (dy < 0.4) { if (stuck <= 0 && g.playing) { sfx.squish(); g.pop('🤢', p); } stuck = 0.35; if (Math.random() < dt * 30) bits.burst({ x, y, z: 1 }, [0x7a4a28, 0x94602f], { n: 3, speed: 4, up: 8, size: 0.3, floor: H(x) }); } return; }
  it.hit = true; bits.burst({ x: p.x, y: p.y + 0.8, z: 0 }, it.k.bits, { n: 10, vx: v * 0.6, floor: p.y, size: 0.32 }); if (it.k.gone) it.m.visible = false; else tumbler.hit(it.m, v * rand(0.7, 1.4) + 4, it.type === 'chicken' ? rand(13, 18) : rand(7, 12), rand(-5, 3), { floor: p.y + 0.3, life: 1.9 });
  if (g.playing) { sfx[it.k.snd](); g.shake(0.2); }
  if (it.type === 'tnt') { bits.puff(p, 0xffb04a, { n: 20, speed: 8, up: 8, size: 1.3 }); air = true; airT = 0; turned = 0; vy = 19; spin = 8; y += 0.5; if (g.playing) { g.shake(1.3); g.pop('KABOOM!', p); } rider.cheer = 1; return; } // up you go: land it if you can
  if (it.type === 'cow' && g.playing) moo();
  if (it.k.hard && !R().crush && rocket <= 0 && safe <= 0) { crash(it.type === 'cow' ? '🐮💫' : it.type === 'cactus' ? '🌵 OUCH!' : null); return; }
  if (it.k.hard) v *= 0.7; rider.cheer = 1; if (g.playing) { g.count('⭐', ++got); if (Math.random() < 0.35) g.pop(it.type === 'chicken' ? '🐔' : pick(['💥', '😂']), p); }
}
const R = () => RIDE[ride];
function splash(pit) { bits.puff({ x, y: pit.top - 3, z: 1 }, POND[pit.kind], { n: 24, speed: 5, up: 13, size: 0.6, g: 20, grow: 0.3, floor: pit.top - 5 }); if (g.playing) sfx.splash(); pit.fails++; crash({ water: '💦', mud: '💩', slime: '🤢' }[pit.kind], pit.fails > 1 ? pit.b + 5 : pit.a - 30); }
function launch(up) { vy = up; y = Math.max(y, H(end - 0.5)); v = Math.max(v, 17); g.slowmo(0.45, 1.6); sfx.whee(); g.pop('😲', bike.position); }
function touch(before) {
  if (x > end + 28) { // into the pillows
    landed = true; air = false; sfx.boing(); sfx.crash(2); g.shake(0.8); bits.puff(bike.position, 0xffffff, { n: 22, speed: 8, up: 7, size: 0.7, life: 1.4 });
    for (const p of pillows) if (Math.random() < 0.6) tumbler.hit(p, rand(-9, 9), rand(8, 17), rand(-6, 6), { floor: H(end + 45) + 0.5, life: 60, spin: 5 });
    g.later(1.2, () => g.win(g.stars(1, 4))); return;
  }
  const wallHit = pitAt(before) && y < H(x) - 1.2; if (wallHit) { const p = pitAt(before); p.fails++; crash('BONK!', p.fails > 1 ? p.b + 5 : p.a - 30); return; }
  const away = Math.abs(((rot - Math.atan(slope(x)) + Math.PI) % TAU + TAU) % TAU - Math.PI); y = Math.max(H(x) + room(), y); bits.puff({ x, y: y + 0.2, z: 0 }, 0xe9cf9e, { n: 8, speed: 3.5, size: 0.4 }); wob = 1;
  if (x > end) { vy = 8; sfx.boing(); airT = 0; return; }
  if (away > 1.15 && safe <= 0) { crash(); return; }
  air = false; spin = 0; lift = Math.min(1, y - H(x)); rot -= TAU * Math.round((rot - Math.atan(slope(x))) / TAU); vy = 0; if (g.playing) sfx.knock(); if (airT > 0.7) g.shake(0.25);
}
// ---------------------------------------------------------------- now and then something happens
function surprises(dt) {
  if (!event) { if (v > 3) eventT -= dt; if (eventT > 0 || crashT || loop) return; event = surprise(); eventT = 9; ev.t = 0; ev.n = 0; ev.x = x - 26; if (x > end - 190) event = 'starrain'; g.pop({ boulder: '😱', ufo: '🛸', starrain: '🌠', rocket: '🚀', light: '🎈' }[event], null); if (event === 'rocket') { rocket = 4; sfx.whoosh(); } else if (event === 'light') { light = 7; sfx.whee(); } else if (event === 'boulder') { sfx.boom(); } }
  ev.t += dt; const h = pitAt(ev.x) ? pitAt(ev.x).top - 1 : H(ev.x);
  if (event === 'boulder') { boulder.visible = true; ev.x += (ev.t < 7 ? clamp(10 + (x - ev.x) * 0.16, 10, 17) : 5) * dt; boulder.position.set(ev.x, damp(boulder.position.y, h + 2.5, ev.t < 0.05 ? 1e3 : 9, dt), 0); boulder.rotation.z -= dt * 5; if (Math.random() < dt * 20) bits.puff({ x: ev.x - 1, y: h + 0.3, z: 2 }, 0xe9cf9e, { n: 1, size: 0.7 }); if (ev.t % 0.7 < dt) g.shake(0.25); if (Math.abs(ev.x - x) < 2.4 && y < h + 4 && !crashT && !loop && safe <= 0) crash('🪨💫'); if (ev.t > 9) { event = null; boulder.visible = false; } }
  else if (event === 'ufo') { ufo.visible = true; const k = Math.min(1, ev.t / 1.2), out = Math.max(0, ev.t - 6); ufo.position.set(damp(ufo.position.x, x + 21, ev.t < 0.05 ? 1e3 : 4, dt), H(x + 15) + 13 + (1 - k) * 18 + out * 16 + Math.sin(g.t * 3), -1); ufo.rotation.y += dt * 4; ufo.rotation.z = Math.sin(g.t * 4) * 0.12; if (ev.t > 1.4 + ev.n * 1.1 && ev.n < 4) { ev.n++; const px = ufo.position.x + 2; if (!pitAt(px) && !loops.some((l) => Math.abs(l.x - px) < 9)) { const it = addItem(pick(['cow', 'chicken', 'pumpkin', 'hay', 'chicken', 'jelly']), px); it.m.position.y = ufo.position.y - 1; it.fall = true; it.vy = 0; sfx.pop(ev.n * 3); } } if (ev.t > 8) { event = null; ufo.visible = false; } }
  else if (event === 'starrain') { if (ev.t > ev.n * 0.22 && ev.n < 22) { ev.n++; addStar(x + rand(10, 24), y + 17); stars.at(-1).userData.vy = 0; } if (ev.t > 6) event = null; }
  else if (ev.t > 7) event = null;
}
const ev = { t: 0, n: 0, x: 0 };
g.start();
