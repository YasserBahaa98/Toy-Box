// A race against five animals. Choose who drives and what they drive, steer left and right, and use the third button
// for whatever you picked up: pies, bananas, rockets, a stampede of chickens. In the air the same button does a flip.
// The track is invented anew every round. Rocks, barrels and wandering cows send you tumbling; your place decides the stars.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal, makeHat, animalGeo, ANIMALS } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, scatter, makeCrowd, ground, clearGroup, once, put } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { tone } from '../../shared/synth.js';
import { nextPlace, PLANT } from '../../shared/places.js';
import { clamp, damp, lerp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const TAU = Math.PI * 2, LAPS = 3, WIDE = 7, FACE = { bear: '🐻', panda: '🐼', cat: '🐱', dog: '🐶', bunny: '🐰', pig: '🐷', frog: '🐸', lion: '🦁', elephant: '🐘', monkey: '🐵', penguin: '🐧', cow: '🐮' };
const g = createGame({
  id: 'zoo-racers', title: 'Zoo Racers', fov: 58, far: 320, fog: [120, 300], music: { bpm: 138, root: 262 },
  buttons: [{ key: 'left', icon: '⬅️', color: '#3d9bff' }, { key: 'right', icon: '➡️', color: '#3d9bff' }, { key: 'use', icon: '📣', color: '#ff9f1c', tap: true, at: 'high' }],
});
const { scene, sfx } = g, bits = makeBits(scene, { chips: 150, puffs: 90 }), motor = makeMotor('sawtooth');
const honk = () => { tone({ f: 392, type: 'square', d: 0.12, v: 0.09 }); tone({ f: 494, type: 'square', t: 0.14, d: 0.2, v: 0.09 }); };

// ---------------------------------------------------------------- a new track every round
const ROAD = [0x6b7690, 0x8fb4dd, 0xb79cff, 0x5f6f86, 0xc98f6a, 0x7f86c9], KERB = [[0xff5f6d, 0xffffff], [0x3d9bff, 0xffffff], [0xffe14d, 0xff7ab8], [0x36c26e, 0xffffff], [0xff9f1c, 0x33313f]], hillGeo = GEO.hill(), houseGeo = GEO.house();
/** Somewhere new, with its own bends and hills. */
function invent() {
  const P = nextPlace(), wild = rand(9, 19); let last = 0;
  return { name: P.name, sky: P.sky, land: P.land, side: P.side, road: pick(ROAD), kerb: pick(KERB), plants: [[P.plants[0], 60], [pick(P.plants), 30], [P.small[0], 45], ['house', 8]], shape: Array.from({ length: pick([10, 12, 13]) }, () => (last = clamp(rand(-wild, wild), last - 25, last + 25))), hill: rand(1.5, 6.5), wave: [pick([2, 3, 4]), rand(6), pick([4, 5, 6]), rand(6)], wide: rand(1, 1.35) };
}
const land = ground(scene, 0xffffff, 700, 700); land.position.y = -1;
const track = new THREE.Group(); scene.add(track); const A = new THREE.Vector3(), B = new THREE.Vector3();
function buildTrack(T) {
  const n = T.shape.length, raw = T.shape.map((k, i) => { const a = (i / n) * TAU, R = 74 + k; return new THREE.Vector3(Math.cos(a) * R * T.wide, 0, Math.sin(a) * R * 0.92); });
  const curve = new THREE.CatmullRomCurve3(raw, true), N = 260, P = curve.getSpacedPoints(N).slice(0, N), len = curve.getLength(), step = len / N;
  P.forEach((p, i) => { p.y = T.hill * (1 + Math.sin((i / N) * TAU * T.wave[0] + T.wave[1])) * 0.5 + (T.hill * 0.4) * (1 + Math.sin((i / N) * TAU * T.wave[2] + T.wave[3])) * 0.5; });
  const at = (i) => P[((i % N) + N) % N], head = P.map((_, i) => Math.atan2(at(i + 1).x - at(i - 1).x, at(i + 1).z - at(i - 1).z)), slope = P.map((_, i) => Math.atan2(at(i + 1).y - at(i - 1).y, step * 2));
  const group = track, SIZE = 26, c = new THREE.Color();
  for (let from = 0; from < N; from += SIZE) {
    const pos = [], col = [], idx = [];
    const edge = (i, d, y) => { const p = at(i), h = head[((i % N) + N) % N]; return [p.x + Math.cos(h) * d, y ?? p.y, p.z - Math.sin(h) * d]; };
    const quad = (i, a, b, hex, ya, yb, up = 0, j = i + 1) => { const v = pos.length / 3; for (const [k, d, y] of [[i, a, ya], [i, b, yb], [j, a, ya], [j, b, yb]]) { const q = edge(k, d, y?.(k)); q[1] += up; pos.push(...q); } c.set(hex); for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b); idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); };
    for (let i = from; i < Math.min(N, from + SIZE); i++) {
      quad(i, -WIDE, WIDE, i === 0 || i === 1 ? 0xffffff : T.road); const k = T.kerb[(i >> 1) % 2]; quad(i, -WIDE - 1.1, -WIDE, k, null, null, 0.08); quad(i, WIDE, WIDE + 1.1, k, null, null, 0.08);
      const foot = () => -1.1; quad(i, -20, -WIDE - 1.1, T.side, foot, null); quad(i, WIDE + 1.1, 20, T.side, null, foot);
      if (i % 4 < 2 && i > 2) quad(i, -0.18, 0.18, 0xffffff, null, null, 0.05);
      if (i < 2) for (let q = 0; q < 14; q++) if ((q + i) % 2) quad(i, -WIDE + q, -WIDE + q + 1, 0x33313f, null, null, 0.05);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(once(geo), vcMat); m.renderOrder = 5; group.add(m);
  }
  const far = (x, z, d) => P.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > d * d);
  for (const [kind, count] of T.plants) scatter(group, kind === 'house' ? houseGeo : PLANT[kind](), count, () => { for (let k = 0; k < 200; k++) { const x = rand(-150, 150), z = rand(-125, 125); if (far(x, z, kind === 'house' ? 20 : 15)) return { x, y: -1, z, s: rand(1.3, 2.2) * (kind === 'house' ? 1.3 : 1) }; } return { x: 0, y: -60, z: 0 }; }, vcMat, { axis: 'x', n: 6 });
  scatter(group, hillGeo, 16, (i) => ({ x: Math.cos(i * 0.39) * 215, y: -8, z: Math.sin(i * 0.39) * 195, s: rand(24, 44), sy: 0.8, color: c.set(T.land).offsetHSL(0.02, 0, -0.04 * (i % 3)).getHex() }));
  // start arch
  const h0 = head[0], arch = new THREE.Mesh(once(join([...[-1, 1].map((s) => cylY(0.45, 0.45, 9, 9, s * 8.6, 4.5, 0, 0xffffff)), bx(18.4, 2.2, 0.8, 0, 8.6, 0, 0xff5f6d), ...Array.from({ length: 18 }, (_, i) => bx(1, 0.7, 0.9, -8.5 + i, i % 2 ? 8.9 : 8.2, 0, 0xffffff))])), vcMat); arch.position.copy(P[0]); arch.rotation.y = h0; group.add(arch);
  return { T, N, P, head, slope, len, step, group };
}
let K = null; // the track in use
/** Where is a racer that has driven s and is d to the side? */
function spot(s, d, out) {
  const f = (((s % K.len) + K.len) % K.len) / K.step, i = Math.floor(f) % K.N, j = (i + 1) % K.N, k = f - Math.floor(f), a = K.P[i], b = K.P[j];
  let dh = K.head[j] - K.head[i]; if (dh > Math.PI) dh -= TAU; if (dh < -Math.PI) dh += TAU; const h = K.head[i] + dh * k;
  out.pos.set(lerp(a.x, b.x, k) + Math.cos(h) * d, lerp(a.y, b.y, k), lerp(a.z, b.z, k) - Math.sin(h) * d); out.h = h; out.slope = lerp(K.slope[i], K.slope[j], k); return out;
}
const S1 = { pos: new THREE.Vector3() }, S2 = { pos: new THREE.Vector3() }, bend = (s) => { const i = Math.floor(((((s % K.len) + K.len) % K.len) / K.step)) % K.N; let d = K.head[(i + 3) % K.N] - K.head[i]; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// ---------------------------------------------------------------- what they drive
const wheel = (x, y, z, r, w) => [paint(new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2).translate(x, y, z), 0x33313f), paint(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.06, 8).rotateZ(Math.PI / 2).translate(x, y, z), 0xffffff)];
const RIDE = { // speed, side = how quickly it steers, hop = how high it jumps, push = how hard it bumps
  kart: { icon: '🏎️', speed: 1.05, side: 1, hop: 1, push: 1, seat: 0.45, geo: (c) => join([blob(0, 0.6, 0.1, 1, 0.42, 1.9, c, 2), bx(2.3, 0.14, 0.6, 0, 0.5, 1.75, 0xffffff), bx(2.1, 0.14, 0.6, 0, 1.35, -1.6, c), bx(0.12, 0.7, 0.3, -0.7, 1, -1.6, 0xffffff), bx(0.12, 0.7, 0.3, 0.7, 1, -1.6, 0xffffff), ...[[-1, 1.1], [1, 1.1]].flatMap(([x, z]) => wheel(x * 1.05, 0.42, z, 0.42, 0.45)), ...[-1, 1].flatMap((x) => wheel(x * 1.1, 0.5, -1.15, 0.52, 0.55))]) },
  bike: { icon: '🏍️', speed: 1.02, side: 1.35, hop: 1.4, push: 0.8, seat: 0.85, geo: (c) => join([blob(0, 1, 0, 0.42, 0.42, 1.2, c, 2), blob(0, 1.25, 0.8, 0.36, 0.36, 0.45, 0xffffff), bx(1.3, 0.12, 0.12, 0, 1.7, 0.85, 0x33313f), ...wheel(0, 0.62, 1.3, 0.62, 0.4), ...wheel(0, 0.62, -1.25, 0.62, 0.5), ...[-1, 1].map((s) => paint(new THREE.CylinderGeometry(0.14, 0.2, 1.4, 7).rotateX(Math.PI / 2 - 0.2).translate(s * 0.35, 0.75, -1.2), 0xdfe6f2))]) },
  monster: { icon: '🚜', speed: 0.99, side: 0.9, hop: 0.9, push: 3, seat: 1.45, geo: (c) => join([bx(1.9, 0.9, 3, 0, 1.6, 0.1, c), bx(2, 0.25, 3.1, 0, 1.2, 0.1, 0xffffff), blob(-0.55, 1.75, 1.6, 0.25, 0.25, 0.12, 0xfff3a0), blob(0.55, 1.75, 1.6, 0.25, 0.25, 0.12, 0xfff3a0), cylY(0.14, 0.14, 1.3, 7, 0.75, 2.6, 0.9, 0xdfe6f2), ...[[-1, 1.15], [1, 1.15], [-1, -1.15], [1, -1.15]].flatMap(([x, z]) => wheel(x * 1.2, 0.95, z, 0.95, 0.75))]) },
};
const PAINT = [0xff4d5e, 0x3d9bff, 0xffc93d, 0x36c26e, 0xa66bff, 0xff7ab8];
const racers = new THREE.Group(); scene.add(racers);
const dark = makeCrowd(scene, new THREE.CircleGeometry(1.7, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20283c, transparent: true, opacity: 0.28, depthWrite: false }), 8);

// ---------------------------------------------------------------- things on the road
const add = (geo, n, m = vcMat) => makeCrowd(scene, geo, m, n);
const boxes = add(join([bx(1.7, 1.7, 1.7, 0, 1.2, 0, 0xffc93d), bx(1.76, 1.76, 0.4, 0, 1.2, 0, 0xff5f8f), bx(0.4, 1.76, 1.76, 0, 1.2, 0, 0xff5f8f), blob(-0.35, 2.3, 0, 0.35, 0.2, 0.2, 0xff5f8f), blob(0.35, 2.3, 0, 0.35, 0.2, 0.2, 0xff5f8f)]), 40);
const pads = add(join([bx(3.6, 0.1, 3.4, 0, 0.07, 0, 0xff9f1c), ...[-1, 0, 1].flatMap((k) => [-1, 1].map((s) => bx(1.7, 0.12, 0.42, 0, 0, 0, 0xfff3a0).rotateY(s * 0.6).translate(s * 0.62, 0.1, k * 1.05)))]), 20);
const ramps = add(join([(() => { const q = new THREE.BufferGeometry(), w = 2.6, l = 3.2, h = 1.9, v = [[-w, 0, -l], [w, 0, -l], [-w, h, l], [w, h, l], [-w, 0, l], [w, 0, l]], f = [[0, 2, 1], [1, 2, 3], [2, 4, 3], [3, 4, 5], [0, 4, 2], [1, 3, 5]]; q.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3)); q.computeVertexNormals(); return paint(q, 0x45b8ff); })(), ...[-0.6, 0.6].map((z) => bx(4.4, 0.1, 0.5, 0, 0, 0, 0xffffff).rotateX(-0.29).translate(0, 1 + z * 0.94 * 0.6, z * 2))]), 16);
const muds = add(join([paint(new THREE.CircleGeometry(1.9, 12).rotateX(-Math.PI / 2).translate(0, 0.07, 0), 0x8a5a34), paint(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2).translate(1.5, 0.06, 0.9), 0x8a5a34), blob(0.3, 0.1, 0.2, 0.5, 0.14, 0.4, 0xa9713f)]), 14);
const bananas = add(join([-1, 0, 1].map((i) => blob(i * 0.42, 0.35 - Math.abs(i) * 0.18, 0, 0.36, 0.22, 0.24, 0xffe14d)).concat(blob(0.75, 0.2, 0, 0.12, 0.12, 0.12, 0x7a4b2a))), 60);
const pies = add(join([cylY(0.75, 0.5, 0.35, 12, 0, 0, 0, 0xe0a35c), blob(0, 0.25, 0, 0.7, 0.4, 0.7, 0xffffff), blob(0, 0.65, 0, 0.2, 0.2, 0.2, 0xff3b5c)]), 90);
const chickens = add(join([blob(0, 0.9, 0, 0.7, 0.75, 0.85, 0xffffff), blob(0, 1.75, 0.45, 0.42, 0.45, 0.42, 0xffffff), blob(0, 2.2, 0.45, 0.12, 0.25, 0.3, 0xff3b5c), blob(0, 1.65, 0.95, 0.14, 0.1, 0.24, 0xffa62b), ...[-1, 1].flatMap((s) => [blob(s * 0.2, 1.85, 0.8, 0.07, 0.09, 0.05, 0x1f1b2e, 0), blob(s * 0.72, 1, -0.1, 0.16, 0.4, 0.5, 0xe8edf6), cylY(0.05, 0.05, 0.5, 4, s * 0.25, 0.2, 0, 0xffa62b)])]), 72);
const rocks = add(join([blob(0, 0.9, 0, 1.5, 1.2, 1.4, 0x8d93a8), blob(0.8, 0.5, 0.6, 0.8, 0.65, 0.7, 0x7b8197), ...[-1, 1].flatMap((s) => [blob(s * 0.4 - 0.1, 1.2, -1.2, 0.2, 0.26, 0.1, 0xffffff, 0), blob(s * 0.4 - 0.1, 1.17, -1.29, 0.1, 0.13, 0.06, 0x1f1b2e, 0)])]), 60);
const barrels = add(join([paint(new THREE.CylinderGeometry(1, 1, 2.6, 12).rotateZ(Math.PI / 2), 0xc98a4b), ...[-0.8, 0.8].map((x) => paint(new THREE.CylinderGeometry(1.06, 1.06, 0.25, 12).rotateZ(Math.PI / 2).translate(x, 0, 0), 0x6a6a7a)), bx(0.5, 0.3, 2.04, 0, 0, 0, 0xffe14d)]), 8);
const cows = add(animalGeo('cow').clone().scale(1.5, 1.5, 1.5), 6), CROWDS = [rocks, barrels, cows];
const tumbler = makeTumbler(), warn = makeCrowd(scene, new THREE.CircleGeometry(2, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.45, depthWrite: false }), 30);
const ITEMS = { zap: '⚡', shield: '🛡️',  pie: '🥧', banana: '🍌', rocket: '🚀', chicken: '🐔', triple: '🥧' };

// ---------------------------------------------------------------- a race
const bubble = put(scene, new THREE.SphereGeometry(2.3, 14, 10), new THREE.MeshBasicMaterial({ color: 0x9be8ff, transparent: true, opacity: 0.35, depthWrite: false })); bubble.visible = false;
let falls = [], evT = 12, cars, me, road, flying, birds, state, go, camS, podium = new THREE.Group(), finished, order, tick, rank, chooseAt, who, ride; scene.add(podium);
function makeCar(kind, type, color, s, d, player) {
  const R = RIDE[type], root = new THREE.Group(); root.rotation.order = 'YXZ'; const body = new THREE.Mesh(once(R.geo(color)), vcMat); root.add(body); let a = null;
  if (player) { a = makeAnimal(kind, 1.05); a.root.position.set(0, R.seat, -0.25); root.add(a.root); } else { const m = new THREE.Mesh(animalGeo(kind), vcMat); m.scale.setScalar(1.05); m.position.set(0, R.seat, -0.25); root.add(m); }
  const cream = new THREE.Mesh(blob(0, 0, 0, 0.85, 0.6, 0.4, 0xffffff, 1), vcMat); cream.position.set(0, R.seat + 1.55, 0.35); cream.visible = false; root.add(cream);
  racers.add(root); return { kind, type, R, root, body, a, cream, s, d, v: 0, want: d, think: rand(1, 2), y: 0, vy: 0, spin: 0, boost: 0, item: null, uses: 0, use: 0, lean: 0, flip: 0, skill: rand(-0.6, 0.6), sh: dark.add(), place: 0, done: false, wob: rand(9), hurt: 0, roll: 0, small: 0, shield: 0, size: 1 };
}
function lay() { // the road: choices left and right, again and again
  for (const c of [boxes, pads, ramps, muds, bananas, pies, chickens, warn, ...CROWDS]) c.clear(); falls = []; tumbler.clear();
  road = []; flying = []; birds = [];
  const put = (type, crowd, s, d, lift = 0) => { const o = crowd.add(); o.rotation.order = 'YXZ'; const q = spot(s, d, S1); o.position.copy(q.pos); o.position.y += lift; o.rotation.set(-q.slope, q.h, 0); o.scale.setScalar(1); o.visible = true; road.push({ type, o, s: s % K.len, d, off: 0, lift, p: rand(6) }); };
  const rows = dealer(ROWS); let s = 24; for (const d of [-4.5, 0, 4.5]) put('box', boxes, s, d);
  while ((s += rand(26, 38)) < K.len - 34) rows()(put, s, pick([-1, 1]));
}
const ROWS = [
  (put, s) => { for (const d of [-4.5, 0, 4.5]) put('box', boxes, s, d); },
  (put, s, k) => { put('ramp', ramps, s, k * 3.6); put('box', boxes, s, -k * 3.6); put('box', boxes, s + 8, -k * 3.6); }, // jump, or presents?
  (put, s, k) => { put('mud', muds, s, k * 3.5); put('pad', pads, s, -k * 3.8); },
  (put, s, k) => { put('rock', rocks, s, k * 4); put('rock', rocks, s, k * 0.6); put('box', boxes, s, -k * 4.6); },
  (put, s, k) => { put('barrel', barrels, s, k * 4, 1); put('barrel', barrels, s + 9, -k * 4, 1); },
  (put, s, k) => { put('cow', cows, s, k * 3); put('pad', pads, s + 12, -k * 3); },
  (put, s, k) => { put('rock', rocks, s, -4); put('rock', rocks, s, 4); put('ramp', ramps, s - 9, 0); },
  (put, s, k) => { put('box', boxes, s, 0); put('mud', muds, s + 5, k * 2); put('cow', cows, s + 14, 0); },
  (put, s, k) => { put('pad', pads, s, k * 4); put('ramp', ramps, s + 13, k * 3.5); put('barrel', barrels, s + 16, -k * 3, 1); },
];
const HARD = { rock: 2.4, barrel: 2.3, cow: 2 };
/** Rocks lie still, barrels roll from side to side, cows go for a walk. Things already passed move somewhere else for the next lap. */
function roam(dt) {
  for (const r of road) {
    if (r.once) continue;
    const past = (((me.s - r.s) % K.len) + K.len) % K.len; if (past > 40 && past < 60) { if (!r.moved) { r.moved = true; r.d = clamp(-r.d + rand(-2.5, 2.5), -4.8, 4.8); r.o.scale.setScalar(1); r.o.visible = r.off <= 0; still(r); } } else if (past > 100) r.moved = false;
    if (r.off > 0) continue; if (r.type === 'barrel') { r.d = Math.sin(g.t * 1.1 + r.p) * 5; still(r); r.o.rotation.set(r.d, S1.h + Math.PI / 2, 0); } else if (r.type === 'cow') { r.d += Math.cos(g.t * 0.7 + r.p) * 3 * dt; r.d = clamp(r.d, -5.5, 5.5); still(r); r.o.position.y += Math.abs(Math.sin(g.t * 6 + r.p)) * 0.3; r.o.rotation.y = S1.h + (Math.cos(g.t * 0.7 + r.p) > 0 ? 1.57 : -1.57); }
  }
}
function still(r) { const q = spot(r.s, r.d, S1); r.o.position.copy(q.pos); r.o.position.y += r.lift; r.o.rotation.set(r.type === 'cow' ? 0 : -q.slope, q.h, 0); }
/** Now and then something happens to everybody. */
function surprise() {
  evT = rand(9, 15); const k = pick(['rocks', 'rocks', 'chicken', 'cream']);
  if (k === 'rocks') { g.pop('☄️❗', null); sfx.zap(); for (let i = 0; i < 4; i++) { const s = me.s + 40 + i * 13 + rand(5), d = rand(-5, 5), o = rocks.add(), w = warn.add(), q = spot(s, d, S1); w.position.copy(q.pos); w.position.y += 0.15; w.scale.setScalar(1); w.visible = o.visible = true; o.scale.setScalar(1.15); o.position.copy(q.pos); o.position.y += 60; o.rotation.set(0, q.h, 0); falls.push({ o, w, s: s % K.len, d, y: q.pos.y, h: 26 + i * 7 }); } }
  else if (k === 'chicken') { g.pop('🐔❗', null); sfx.giggle(); for (let i = 0; i < 9; i++) { const o = chickens.add(); o.visible = true; o.scale.setScalar(0.9); o.rotation.order = 'YXZ'; birds.push({ o, s: me.s - 26 - (i % 3) * 2.6, d: rand(-6, 6), v: 41, life: 6, p: rand(9), by: null }); } }
  else { g.pop('🥧❗', null); sfx.whoosh(); for (let i = 0; i < 5; i++) { const o = pies.add(); o.visible = true; o.scale.setScalar(1.3); flying.push({ o, s: me.s + 95 + i * 9, d: rand(-5, 5), v: -13, to: null, by: null, life: 7 }); } }
}
/** Over and over, wheels in the air, and back on the road. */
function tumble(c, r) {
  if (c.roll > 0 || c.ram > 0) return; if (c.shield > 0) { c.shield = 0; if (c === me && g.playing) { sfx.pop(3); g.pop('🛡️💥', c.root.position); } c.boost = Math.max(c.boost, 0.4); return; }
  c.roll = 1; c.rs = pick([-1, 1]); c.v *= 0.3; c.vy = 10; c.y = Math.max(c.y, 0.05); c.boost = 0; c.item = null; const p = c.root.position, seen = Math.abs(c.s - me.s) < 60 && g.playing; bits.burst(p, [0xffc93d, 0x9fb0c8, 0xffffff], { n: 14, speed: 8, up: 10, floor: p.y }); bits.puff(p, 0xffffff, { n: 8, speed: 5, up: 5, size: 0.7, floor: p.y });
  if (c === me) { if (g.playing) sfx.crash(2.2); g.oops(r === 'cow' ? 'MOOO!' : pick(['CRASH!', 'OUCH!', 'BONK!']), p, 1.2); } else if (seen) { sfx.crash(1); g.pop(pick(['😂', '🙃', '😵']), p); }
}
g.reset = () => {
  clearGroup(track); K = buildTrack(invent()); evT = rand(9, 14); bubble.visible = false;
  g.sky(...K.T.sky); g.air(K.T.name); land.material.color.set(K.T.land); clearGroup(racers); clearGroup(podium); podium.visible = false; dark.clear(); lay();
  state = g.playing ? 'choose' : 'race'; go = 0; finished = 0; order = []; tick = 0; rank = 6; chooseAt = 0; who ??= pick(ANIMALS); ride ??= 'kart';
  const others = shuffle(ANIMALS.filter((k) => k !== who)), types = Object.keys(RIDE); cars = [];
  for (let i = 0; i < 5; i++) cars.push(makeCar(others[i], types[i % 3], PAINT[i + 1], -7 - (i >> 1) * 6, i % 2 ? 3.5 : -3.5, false));
  me = makeCar(who, ride, PAINT[0], -25, 0, true); cars.push(me); camS = me.s;
  g.count('🏁', `1/${LAPS}`); g.progress(0, FACE[who]); g.button('use', '📣'); cars.forEach((c) => place(c, 0.01)); cam(0, true);
  if (g.playing) { const three = shuffle(ANIMALS).slice(0, 3);
    g.choose(three.map((k) => ({ icon: FACE[k] })), (i) => { who = three[i]; swap(); g.later(0.45, () => g.choose(types.map((k) => ({ icon: RIDE[k].icon })), (j) => { ride = types[j]; swap(); state = 'count'; go = 3.2; })); }); }
};
function swap() { racers.remove(me.root); me.sh.visible = false; cars.pop(); me = makeCar(who, ride, PAINT[0], -25, 0, true); me.sh.visible = true; cars.push(me); for (const c of cars) if (c !== me && c.kind === who) { racers.remove(c.root); c.sh.visible = false; const n = makeCar(pick(ANIMALS.filter((k) => cars.every((q) => q.kind !== k))), c.type, PAINT[1 + cars.indexOf(c)], c.s, c.d, false); cars[cars.indexOf(c)] = n; } g.progress(0, FACE[who]); cars.forEach((c) => place(c, 0.01)); }

// ---------------------------------------------------------------- the action button
g.press = (key) => { if (key === 'use' && state === 'race') act(me); };
function act(c) {
  const mine = c === me && g.playing;
  if (c.y > 0.7) { if (c.flip <= 0) { c.flip = 1; if (mine) { sfx.whee(); g.pop(pick(['🤸', '😎', 'WOW!']), c.root.position); } } return; }
  if (!c.item) { if (mine) { honk(); c.vy = 5; c.y = Math.max(c.y, 0.02); c.a.cheer = 1; } return; }
  const it = c.item; if (--c.uses <= 0) c.item = null;
  if (it === 'pie' || it === 'triple') { const ahead = cars.filter((q) => q !== c && !q.done && q.s > c.s && q.s - c.s < 70).sort((a, b) => a.s - b.s)[0]; const o = pies.add(); o.visible = true; o.scale.setScalar(1.3); flying.push({ o, s: c.s + 3, d: c.d, v: c.v + 30, to: ahead, by: c, life: 2.6 }); if (mine) { sfx.whoosh(); c.a.cheer = 1; } }
  else if (it === 'banana') { const o = bananas.add(), q = spot(c.s - 4, c.d, S1); o.position.copy(q.pos); o.position.y += 0.05; o.scale.setScalar(1.3); o.visible = true; road.push({ type: 'banana', o, s: ((c.s - 4) % K.len + K.len) % K.len, d: c.d, off: 0, once: true }); if (mine) { sfx.squish(); g.pop('🍌', c.root.position); } }
  else if (it === 'zap') { for (const q of cars) if (q !== c && q.s > c.s - 4 && !q.done) { if (q.shield > 0) { q.shield = 0; continue; } q.small = 4; q.v *= 0.6; if (q === me) g.oops('⚡🤏', q.root.position, 0.6); else if (mine) g.pop('🤏', q.root.position); } if (mine || c.s - me.s < 60) sfx.zap(); if (mine) g.shake(0.6); }
  else if (it === 'shield') { c.shield = 9; if (mine) { sfx.grow(); g.pop('🛡️', c.root.position); } }
  else if (it === 'rocket') { c.boost = Math.max(c.boost, 3.4); c.ram = 3.4; if (mine) { sfx.whoosh(); sfx.whee(); g.shake(0.5); g.pop('🚀', c.root.position); } }
  else { for (let i = 0; i < 9; i++) { const o = chickens.add(); o.visible = true; o.scale.setScalar(0.9); o.rotation.order = 'YXZ'; birds.push({ o, s: c.s + 5 + (i % 3) * 2.4, d: clamp(c.d + ((i / 3 | 0) - 1) * 2.6, -6, 6), v: c.v + 15, life: 5, p: rand(9), by: c }); } if (mine) { sfx.giggle(); g.pop('🐔🐔🐔', c.root.position); } }
}
function give(c) {
  if (c.item) return; const mine = c === me; c.item = pick(mine ? ['pie', 'triple', 'banana', 'rocket', 'chicken', 'zap', 'shield'] : ['pie', 'banana', 'rocket', 'pie', 'banana', 'rocket', 'zap']); c.uses = c.item === 'triple' ? 3 : c.item === 'banana' ? 2 : 1; c.use = rand(1.5, 5);
  if (mine && g.playing) { sfx.coin(5); g.pop(ITEMS[c.item], c.root.position); c.a.cheer = 1; }
}
function bonk(c, how) {
  if (c.spin > 0 || c.ram > 0 || c.roll > 0) return false; if (c.shield > 0) { c.shield = 0; if (c === me && g.playing) { sfx.pop(3); g.pop('🛡️💥', c.root.position); } return false; } c.spin = 1; if (c === me) g.oops(null); c.v *= 0.45; const mine = c === me && g.playing, seen = Math.abs(c.s - me.s) < 60 && g.playing;
  if (how === 'pie') { c.cream.visible = true; c.hurt = 2.6; bits.puff(c.root.position, 0xffffff, { n: 14, speed: 6, up: 7, size: 0.8 }); if (seen) { sfx.squish(); g.pop(pick(['🥧😂', 'SPLAT!', '🤪']), c.root.position); } }
  else if (how === 'mud' || how === 'banana') { bits.puff(c.root.position, how === 'mud' ? 0x8a5a34 : 0xffe14d, { n: 12, speed: 5, up: 7, size: 0.5, g: 12 }); if (seen) { sfx.squish(); if (mine) g.pop('😵‍💫', c.root.position); } }
  else { c.vy = 9; c.y = Math.max(c.y, 0.02); if (seen) { sfx.boing(); g.pop(pick(['😂', 'BOING!', '🤪']), c.root.position); } }
  if (seen) sfx.giggle(); return true;
}

// ---------------------------------------------------------------- every frame
function drive(c, dt, auto) {
  const free = c.spin <= 0 && c.roll <= 0; c.roll = Math.max(0, c.roll - dt * 0.75); c.small = Math.max(0, c.small - dt); c.shield = Math.max(0, c.shield - dt); c.size = damp(c.size, c.small > 0 ? 0.45 : 1, 8, dt); let steer = 0;
  if (auto) {
    c.think -= dt; if (c.think <= 0) { c.think = rand(0.7, 1.8); c.want = rand(-5, 5); const see = road.filter((r) => r.off <= 0).map((r) => ({ r, k: (((r.s - c.s) % K.len) + K.len) % K.len })).filter((q) => q.k < 34 && q.k > 4).sort((a, b) => a.k - b.k)[0]; if (see) c.want = see.r.type === 'mud' || see.r.type === 'banana' || (HARD[see.r.type] && Math.random() < 0.85) ? (see.r.d > 0 ? see.r.d - 4.5 : see.r.d + 4.5) : see.r.d; }
    steer = clamp((c.want - c.d) * 0.8, -1, 1); if (c.item && (c.use -= dt) < 0) act(c); if (c.y > 1.5 && c.flip <= 0 && Math.random() < dt * 2) act(c);
  } else steer = (g.held.left ? 1 : 0) - (g.held.right ? 1 : 0); // +d is to the driver's left
  c.lean = damp(c.lean, steer, 7, dt); if (free) c.d += c.lean * 11 * c.R.side * dt; c.d -= bend(c.s) * c.v * 0.32 * dt;
  if (Math.abs(c.d) > WIDE - 0.7) { c.d = Math.sign(c.d) * (WIDE - 0.7); if (c === me && Math.random() < dt * 14) bits.puff(c.root.position, 0xffffff, { n: 1, speed: 1.5, size: 0.3 }); }
  // friendly race: those behind drive faster, those ahead look back and wave
  let top = 26 * c.R.speed + (c.boost > 0 ? 13 : 0); if (c !== me) top += c.skill + clamp((me.s - c.s) * 0.12, -8, 4.5); else top += 0.8 + clamp((Math.max(...cars.map((q) => q.s)) - c.s) * 0.06, 0, 4);
  if (c.small > 0) top *= 0.75; if (c.roll > 0) top = 3; if (c === me && g.playing && !c.done && g.idle > 7) top = 0; if (c.done) top = 15; if (!free) top *= 0.45; c.v = damp(c.v, top, c.boost > 0 ? 4 : 1.8, dt); c.boost = Math.max(0, c.boost - dt); c.ram = Math.max(0, (c.ram ?? 0) - dt); c.spin = Math.max(0, c.spin - dt * 1.1); c.hurt -= dt; if (c.hurt < 0) c.cream.visible = false;
  const was = c.s; c.s += c.v * dt;
  if (c.y > 0 || c.vy > 0) { c.vy -= 21 * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; if (c.vy < -6) { bits.puff(c.root.position, 0xe9dcc0, { n: 6, speed: 3, size: 0.4 }); if (c === me && g.playing) { sfx.knock(); g.shake(0.25); } } if (c.tricked) { c.tricked = false; c.boost = Math.max(c.boost, 1.6); if (c === me && g.playing) { sfx.grow(); g.pop('⚡', c.root.position); } } c.vy = 0; } }
  if (c.flip > 0) { c.flip = Math.max(0, c.flip - dt * 1.6); c.tricked = true; }
  if (c.boost > 0 && Math.random() < dt * (c === me ? 24 : 40)) bits.puff({ x: c.root.position.x - Math.sin(S2.h) * 2, y: c.root.position.y + 0.7, z: c.root.position.z - Math.cos(S2.h) * 2 }, pick([0xff6a1f, 0xffc93d]), { n: 1, speed: 0.8, up: 1, size: c === me ? 0.26 : 0.45, life: c === me ? 0.22 : 0.4, grow: 0.4 });
  for (const r of road) { // what are we driving over?
    if (r.off > 0) continue; const k = ((r.s - was) % K.len + K.len) % K.len; if (k > c.v * dt + 1.6 && k < K.len - (HARD[r.type] ? 1.5 : 0) || Math.abs(r.d - c.d) > (r.type === 'ramp' ? 3 : 2.3)) continue;
    if (r.type === 'box') { if (c.y < 2.5) { r.off = 3; r.o.visible = false; give(c); if (Math.abs(c.s - me.s) < 60) bits.burst(r.o.position, [0xffc93d, 0xff5f8f, 0xffffff], { n: 10, speed: 6, up: 8, size: 0.35 }); } }
    else if (c.y > 0.5) continue;
    else if (HARD[r.type]) { if (Math.abs(r.d - c.d) > HARD[r.type] || c.roll > 0) continue; r.off = r.falls ? 1e9 : 6; tumbler.hit(r.o, Math.sin(S2.h) * c.v * 0.8, rand(8, 14), Math.cos(S2.h) * c.v * 0.8, { floor: r.o.position.y + 0.3, life: 2 }); if (c.R.push > 2 && r.type !== 'cow') { c.v *= 0.7; if (c === me && g.playing) { sfx.crash(1.2); g.shake(0.6); g.pop('💪', c.root.position); } } else tumble(c, r.type); }
    else if (r.type === 'pad') { if (c.boost < 1) { c.boost = 1.7; if (c === me && g.playing) { sfx.whoosh(); g.pop('⚡', c.root.position); g.shake(0.3); } } }
    else if (r.type === 'ramp') { if (c.vy <= 0 && c.y <= 0.02) { c.y = 0.6; c.vy = 10.5 * c.R.hop; c.boost = Math.max(c.boost, 0.6); if (c === me && g.playing) { sfx.whee(); c.a.cheer = 1; } } }
    else if (r.age !== c && bonk(c, r.type) && r.once) { r.off = 1e9; r.o.visible = false; }
  }
}
function place(c, dt) {
  const q = spot(c.s, c.d, S2), o = c.root; o.position.copy(q.pos); o.position.y += c.y + Math.abs(Math.sin(c.s * 0.8 + c.wob)) * 0.05;
  o.rotation.set(-q.slope - clamp(c.vy * 0.035, -0.3, 0.4) - c.flip * TAU - c.roll * c.roll * TAU, q.h + c.lean * 0.3 + c.spin * c.spin * TAU * 2, -c.lean * (c.type === 'bike' ? 0.45 : 0.13) + (c.rs ?? 0) * c.roll * TAU * 2); o.scale.setScalar(c.size); g.wake(o.position, Math.sin(q.h) * c.v, Math.cos(q.h) * c.v); if (c === me) { bubble.visible = c.shield > 0; if (bubble.visible) { bubble.position.copy(o.position); bubble.position.y += 1.2; } } if (c.roll > 0) o.position.y += Math.sin(c.roll * Math.PI) * 1.2;
  c.sh.position.copy(q.pos); c.sh.position.y += 0.12; c.sh.rotation.set(-q.slope, q.h, 0, 'YXZ'); c.sh.scale.setScalar(clamp(1 - c.y * 0.08, 0.4, 1)); c.a?.update(dt);
}
function cam(dt, snap) {
  camS = snap ? me.s : me.s; const q = spot(camS - 9.5, me.d * 0.72, S1); A.copy(q.pos); const f = spot(camS + 9, me.d * 0.72, S1); B.copy(f.pos); const lift = me.y * 0.55, wide = me.boost > 0 ? 1 : 0;
  g.fov = damp(g.fov, 58 + wide * 12, 4, dt); g.look(A.x, A.y + 5 + lift, A.z, B.x, B.y + 1.6 + lift, B.z, 11, dt, snap);
}

g.update = (dt) => {
  if (g.state === 'title' && me.s > K.len * 0.9) g.reset();
  if (state === 'choose') { cars.forEach((c) => place(c, dt)); const q = spot(me.s, me.d, S1); g.look(q.pos.x + Math.sin(q.h + 0.5) * 9, q.pos.y + 3.4, q.pos.z + Math.cos(q.h + 0.5) * 9, q.pos.x, q.pos.y + 1.6, q.pos.z, 5, dt); dark.sync(() => true); return; }
  if (state === 'count') { const was = Math.ceil(go); go -= dt; const n = Math.ceil(go); if (n !== was) { if (n > 0) { g.pop(['', '1', '2', '3'][n] ?? '', null); tone({ f: 440, type: 'square', d: 0.15, v: 0.07 }); } else { state = 'race'; g.pop('GO!', null); tone({ f: 880, type: 'square', d: 0.5, v: 0.08 }); cars.forEach((c) => { c.v = 14; }); } } cars.forEach((c) => { c.wob += dt * 30; place(c, dt); c.root.position.y += Math.abs(Math.sin(c.wob)) * 0.06; }); motor.set(0.5, 70 + (Math.sin(go * 9) + 1) * 30); }
  else if (state === 'race') {
    const auto = !g.playing; roam(dt); tumbler.update(dt); if (g.playing && !me.done && (evT -= dt) < 0) surprise();
    for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.h -= 17 * dt; f.o.position.y = f.y + Math.max(0, f.h); f.o.rotation.z += dt * 4; f.w.scale.setScalar(0.6 + Math.abs(Math.sin(g.t * 9)) * 0.5); if (f.h > 0) continue; f.w.visible = false; f.o.rotation.z = 0; bits.puff(f.o.position, 0xe9dcc0, { n: 8, speed: 5, up: 4, size: 0.7, floor: f.y }); if (Math.abs(f.o.position.x - me.root.position.x) + Math.abs(f.o.position.z - me.root.position.z) < 70) { sfx.crash(1); g.shake(0.3); } road.push({ type: 'rock', o: f.o, s: f.s, d: f.d, off: 0, once: true, falls: true, lift: 0, p: 0 }); falls.splice(i, 1); }
    for (const c of cars) { drive(c, dt, c !== me || auto || me.done); place(c, dt); }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { // bumping
      const a = cars[i], b = cars[j]; if (Math.abs(a.s - b.s) > 3 || Math.abs(a.d - b.d) > 2.2 || Math.abs(a.y - b.y) > 1.5) continue; const s = a.d >= b.d ? 1 : -1; a.d += s * 7 * dt * b.R.push; b.d -= s * 7 * dt * a.R.push;
      if (a.ram > 0) bonk(b, 'ram'); else if (b.ram > 0) bonk(a, 'ram'); else if (a.R.push > b.R.push * 2 && a === me) bonk(b, 'ram'); else if (b === me && b.R.push > a.R.push * 2) bonk(a, 'ram');
    }
    for (let i = flying.length - 1; i >= 0; i--) { const p = flying[i]; p.life -= dt; if (p.to?.spin > 0) p.to = null; if (p.to) p.d = damp(p.d, p.to.d, 5, dt); p.s += p.v * dt; const q = spot(p.s, p.d, S1); p.o.position.copy(q.pos); p.o.position.y += 1.7 + Math.sin(p.life * 9) * 0.2; p.o.rotation.set(1.1, q.h, p.life * 9); const t = cars.find((c) => c !== p.by && Math.abs(c.s - p.s) < 2.6 && Math.abs(c.d - p.d) < 2.2); if (t) bonk(t, 'pie'); if (t || p.life < 0) { p.o.visible = false; flying.splice(i, 1); } }
    for (let i = birds.length - 1; i >= 0; i--) { const b = birds[i]; b.life -= dt; b.s += b.v * dt; const q = spot(b.s, b.d + Math.sin(b.p + b.life * 7) * 0.5, S1); b.o.position.copy(q.pos); b.o.position.y += Math.abs(Math.sin(b.p + b.life * 13)) * 0.8; b.o.rotation.set(0, q.h, Math.sin(b.p + b.life * 13) * 0.25); for (const c of cars) if (c !== b.by && Math.abs(c.s - b.s) < 2.2 && Math.abs(c.d - b.d) < 1.9) bonk(c, 'bird'); if (b.life < 0) { bits.puff(b.o.position, 0xffffff, { n: 5, size: 0.5 }); b.o.visible = false; birds.splice(i, 1); } }
    for (const r of road) if (r.off > 0 && r.off < 1e8 && (r.off -= dt) <= 0) { r.o.visible = true; r.o.scale.setScalar(1); still(r); }
    for (const r of road) if (r.type === 'box' && r.o.visible) r.o.rotation.y += dt * 2;
    // laps and places
    const sorted = [...cars].sort((a, b) => (b.doneAt ? 1e6 - b.doneAt : b.s) - (a.doneAt ? 1e6 - a.doneAt : a.s)), now = sorted.indexOf(me) + 1; tick += dt;
    if (g.playing && !me.done) {
      if (now !== rank && tick > 1) { if (now < rank && tick > 3) { sfx.coin(6 - now); if (now === 1) { g.pop('🥇', me.root.position); me.a.cheer = 1; } } rank = now; }
      const lap = clamp(Math.floor(me.s / K.len) + 1, 1, LAPS); if (lap !== me.lap) { if (lap > 1) { g.pop(lap === LAPS ? '🏁 LAST LAP!' : `${lap}/${LAPS}`, null); sfx.grow(); } me.lap = lap; }
      g.count(['', '🥇', '🥈', '🥉', '🏅', '🏅', '🏅'][now], `${lap}/${LAPS}`); g.progress(me.s / (K.len * LAPS)); g.button('use', me.y > 0.7 ? '🤸' : me.item ? ITEMS[me.item] : '📣');
    }
    for (const c of cars) if (!c.done && c.s > K.len * LAPS) { c.done = true; c.doneAt = tick; order.push(c); if (c === me && g.playing) { g.slowmo(0.35, 0.9); sfx.jingle(); g.confetti(120); g.pop(['🥇', '🥈', '🥉'][Math.min(2, order.length - 1)], me.root.position); g.later(2.2, party); } }
    motor.set(g.playing && !me.done ? 0.55 : 0, 60 + me.v * 2.6 + (me.boost > 0 ? 40 : 0) + me.y * 12); cam(dt);
  } else { // on the podium
    podium.children.forEach((o) => o.update?.(dt)); const t = g.t * 0.25; g.look(podium.position.x + Math.sin(podium.rotation.y + Math.sin(t) * 0.5) * 14, podium.position.y + 5, podium.position.z + Math.cos(podium.rotation.y + Math.sin(t) * 0.5) * 14, podium.position.x, podium.position.y + 3.6, podium.position.z, 3, dt); motor.set(0, 60);
    if (Math.random() < dt * 5) bits.burst({ x: podium.position.x + rand(-7, 7), y: 8, z: podium.position.z + rand(-4, 2) }, PAINT, { n: 6, speed: 4, up: 4, size: 0.3, g: 9 });
  }
  const px = me.root.position, near = (o) => (o.position.x - px.x) ** 2 + (o.position.z - px.z) ** 2 < 150 * 150; for (const c of [boxes, pads, ramps, muds, bananas, pies, chickens, warn, ...CROWDS]) c.sync(near); dark.sync(() => state !== 'podium'); bits.update(dt);
};
function party() {
  state = 'podium'; racers.children.forEach((o) => { o.visible = false; }); podium.visible = true; const q = spot(K.len * 0.03, 0, S1); podium.position.copy(q.pos); podium.rotation.y = q.h; g.fov = 50;
  const all = [...order, ...cars.filter((c) => !order.includes(c)).sort((a, b) => b.s - a.s)], mine = Math.min(2, all.indexOf(me)), top = all.filter((c) => c !== me); top.splice(mine, 0, me);
  podium.add(new THREE.Mesh(once(join([bx(3.6, 3, 3, 0, 1.5, 0, 0xffd23f), bx(3.6, 2, 3, -3.6, 1, 0, 0xdfe6f2), bx(3.6, 1.3, 3, 3.6, 0.65, 0, 0xe8a05c), blob(0, 1.6, 1.5, 0.7, 0.7, 0.12, 0xffffff), blob(-3.6, 1, 1.5, 0.5, 0.5, 0.12, 0xffffff), blob(3.6, 0.7, 1.5, 0.4, 0.4, 0.12, 0xffffff)])), vcMat));
  top.slice(0, 6).forEach((c, i) => { const a = makeAnimal(c.kind, c === me ? 1.5 : 1.25), spots = [[0, 3, 0], [-3.6, 2, 0], [3.6, 1.3, 0], [-7.6, 0, 0.5], [7.6, 0, 0.5], [9.8, 0, -0.5]]; a.root.position.set(...spots[i]); a.mood = 1; if (c === me || i === 0) { const h = makeHat(i === 0 ? 'crown' : 'party'); h.position.y = 0.5; a.head.add(h); } const y = spots[i][1], p = rand(6); a.root.update = (dt) => { a.update(dt); a.root.position.y = y + Math.abs(Math.sin(g.t * 5 + p)) * (c === me ? 0.9 : 0.4); }; podium.add(a.root); });
  g.look(podium.position.x + Math.sin(q.h) * 14, podium.position.y + 5, podium.position.z + Math.cos(q.h) * 14, podium.position.x, podium.position.y + 3.6, podium.position.z, 5, 0, true); const n = all.indexOf(me); g.win(n === 0 ? 3 : n < 3 ? 2 : 1);
}
g.start();
