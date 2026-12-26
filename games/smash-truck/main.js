// The truck drives and steers itself into everything. Hold the button for turbo. It grows as it smashes.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal, makeHat } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, flatMat, scatter, ground, shadow, clearGroup, makeCrowd } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { clamp, damp, rand, pick } from '../../shared/math.js';

const END = 900, RAMPS = [150, 340, 530, 720], RAMP_LEN = 9, RAMP_H = 3, G = 26;

const g = createGame({ id: 'smash-truck', title: 'Smash Truck', sky: ['#3fa9f5', '#ffe9c9'], fov: 52, far: 190, fog: [100, 185], buttons: [{ key: 'go', icon: '🚀', color: '#ff5a4d' }], music: { bpm: 132, root: 220 } });
const { scene, sfx } = g, bits = makeBits(scene), tumbler = makeTumbler(), motor = makeMotor();

// ---------------------------------------------------------------- world
ground(scene, 0x8fdc6a, 700, 1400).position.z = 450;
const road = new THREE.Mesh(new THREE.PlaneGeometry(13, 1300).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe9c58f })); road.position.set(0, 0.03, 450); scene.add(road);
scatter(scene, join([bx(0.5, 0.05, 3, 0, 0.06, 0, 0xfff6e0)]), 130, (i) => ({ x: 0, z: -80 + i * 9, ry: 0 }), vcMat, { axis: 'z', n: 7 });
scatter(scene, join([bx(0.4, 0.5, 2.6, 0, 0.25, 0, 0xffffff)]), 360, (i) => ({ x: i % 2 ? 6.9 : -6.9, z: -60 + (i >> 1) * 6, ry: 0, color: (i >> 1) % 2 ? 0xff5a4d : 0xffffff }), vcMat, { axis: 'z', n: 9 });
const LONG = { axis: 'z', n: 7 };
const side = (i, a, b) => (i % 2 ? 1 : -1) * rand(a, b);
scatter(scene, GEO.tree(), 90, (i) => ({ x: side(i, 11, 60), z: rand(-40, END + 130), s: rand(1.2, 2.2) }), vcMat, LONG);
scatter(scene, GEO.pine(), 70, (i) => ({ x: side(i, 12, 70), z: rand(-40, END + 130), s: rand(1.2, 2.2) }), vcMat, LONG);
scatter(scene, GEO.bush(), 60, (i) => ({ x: side(i, 8.5, 16), z: rand(-40, END + 100), s: rand(0.9, 1.6) }), vcMat, LONG);
scatter(scene, GEO.house(), 18, (i) => ({ x: side(i, 16, 28), z: 30 + i * 52, s: 1.6, ry: i % 2 ? -Math.PI / 2 : Math.PI / 2 }), vcMat, LONG);
const sky = scatter(scene, GEO.cloud(), 14, () => ({ x: rand(-90, 90), y: rand(24, 42), z: rand(60, 160), s: rand(2, 3.5), ry: Math.PI }));
const wedge = () => { // ramp: a box whose back edge is squashed to the floor
  const b = new THREE.BoxGeometry(8, RAMP_H, RAMP_LEN), p = b.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setY(i, -RAMP_H / 2 + 0.02);
  b.translate(0, RAMP_H / 2, RAMP_LEN / 2); b.computeVertexNormals(); return paint(b, 0xffa62b);
};
const arrow = (z) => bx(1.2, 0.1, 1.2, 0, (z / RAMP_LEN) * RAMP_H + 0.05, z, 0xffffff);
const rampGeo = join([wedge(), arrow(3), arrow(6)]);
for (const z of RAMPS) { const m = new THREE.Mesh(rampGeo, flatMat); m.position.z = z; scene.add(m); }

// ---------------------------------------------------------------- the truck
const truck = new THREE.Group(), tilt = new THREE.Group(); truck.add(tilt); scene.add(truck);
const wheelGeo = (() => {
  const t = new THREE.CylinderGeometry(0.95, 0.95, 0.8, 18).rotateZ(Math.PI / 2);
  return join([paint(t, 0x33313f), paint(new THREE.CylinderGeometry(0.5, 0.5, 0.86, 12).rotateZ(Math.PI / 2), 0xffd23f), ...Array.from({ length: 9 }, (_, i) => { const b = new THREE.BoxGeometry(0.84, 0.22, 0.3); b.translate(0, 0.95, 0); b.rotateX((i / 9) * Math.PI * 2); return paint(b, 0x45435a); })]);
})();
tilt.add(new THREE.Mesh(join([
  bx(2.1, 0.75, 4.3, 0, 1.75, 0, 0xff3d3d), bx(2.0, 0.55, 1.4, 0, 2.3, 1.3, 0xff3d3d), bx(2.16, 0.18, 4.36, 0, 1.75, 0, 0xffffff),
  bx(2.2, 0.35, 0.4, 0, 1.45, 2.25, 0xc9ced9), bx(1.8, 0.75, 0.12, 0, 2.75, 0.62, 0xa6e4ff), bx(2.0, 0.6, 0.15, 0, 2.3, -2.1, 0xff3d3d),
  bx(0.15, 0.6, 2.2, 0.98, 2.3, -1, 0xff3d3d), bx(0.15, 0.6, 2.2, -0.98, 2.3, -1, 0xff3d3d),
  blob(0.65, 2.3, 2.02, 0.26, 0.26, 0.12, 0xfff3a0, 2), blob(-0.65, 2.3, 2.02, 0.26, 0.26, 0.12, 0xfff3a0, 2),
  ...[-1, 1].map((s) => cylY(0.13, 0.13, 1.5, 8, s * 0.95, 3, -1.3, 0xc9ced9)), bx(2.4, 0.25, 0.3, 0, 1, 1.45, 0x55536b), bx(2.4, 0.25, 0.3, 0, 1, -1.45, 0x55536b),
]), flatMat));
const wheels = [[1.3, 1.45], [-1.3, 1.45], [1.3, -1.45], [-1.3, -1.45]].map(([x, z]) => { const w = new THREE.Mesh(wheelGeo, vcMat); w.position.set(x, 0.95, z); tilt.add(w); return w; });
let driver = null;
const blobShadow = shadow(5); scene.add(blobShadow);

// ---------------------------------------------------------------- things to smash
const crate = (c, d) => () => join([bx(1.5, 1.5, 1.5, 0, 0, 0, c), bx(1.56, 0.22, 1.56, 0, 0.6, 0, d), bx(1.56, 0.22, 1.56, 0, -0.6, 0, d)]);
const KIND = {
  crate: { geo: crate(0xf2b35b, 0xb9772f), r: 0.75, bits: [0xf2b35b, 0xb9772f], snd: 'crash' },
  gift: { geo: () => join([bx(1.5, 1.5, 1.5, 0, 0, 0, 0x9b5de5), bx(1.54, 1.54, 0.3, 0, 0, 0, 0xffe14d), bx(0.3, 1.54, 1.54, 0, 0, 0, 0xffe14d), blob(0.25, 0.85, 0, 0.3, 0.18, 0.18, 0xffe14d), blob(-0.25, 0.85, 0, 0.3, 0.18, 0.18, 0xffe14d)]), r: 0.75, bits: [0xff5f8f, 0xffe14d, 0x6fd3ff, 0x8ee36b], snd: 'pop' },
  melon: { geo: () => join([blob(0, 0, 0, 0.8, 0.75, 0.8, 0x2fa84f, 2), ...[0, 1, 2, 3].map((i) => { const t = new THREE.TorusGeometry(0.785, 0.06, 5, 20); t.scale(1, 0.94, 1); t.rotateY(i * 0.785); return paint(t, 0x9be36b); })]), r: 0.75, bits: [0xff4d5e, 0xff6b78, 0x2fa84f, 0x33313f], snd: 'squish' },
  can: { geo: () => join([cylY(0.55, 0.55, 1.3, 14, 0, 0, 0, 0x33b5e5), cylY(0.57, 0.57, 0.4, 14, 0, 0, 0, 0xffffff), cylY(0.5, 0.5, 1.4, 14, 0, 0, 0, 0xd5dae5)]), r: 0.65, bits: [0x33b5e5, 0xffffff, 0xd5dae5], snd: 'knock' },
  pin: { geo: () => join([blob(0, -0.3, 0, 0.48, 0.8, 0.48, 0xffffff, 2), blob(0, 0.72, 0, 0.3, 0.36, 0.3, 0xffffff, 2), cylY(0.3, 0.34, 0.16, 12, 0, 0.36, 0, 0xff3d3d)]), r: 1.1, bits: [0xffffff, 0xff3d3d], snd: 'knock' },
  jelly: { geo: () => join([blob(0, -0.2, 0, 1.3, 1.1, 1.3, 0xff5fb0, 2), blob(0.4, 0.3, 0.7, 0.2, 0.2, 0.2, 0xffd0ea, 1), blob(0, 1, 0, 0.3, 0.3, 0.3, 0xff3d3d, 2)]), r: 1.1, bits: [0xff5fb0, 0xff8fcb], snd: 'boing' },
  snowman: { geo: () => join([blob(0, -1, 0, 1.1, 1, 1.1, 0xffffff, 2), blob(0, 0.45, 0, 0.8, 0.75, 0.8, 0xffffff, 2), blob(0, 1.5, 0, 0.58, 0.55, 0.58, 0xffffff, 2), blob(0.2, 1.62, -0.52, 0.08, 0.08, 0.06, 0x2b2540), blob(-0.2, 1.62, -0.52, 0.08, 0.08, 0.06, 0x2b2540), blob(0, 1.47, -0.75, 0.09, 0.09, 0.32, 0xff8a2b), cylY(0.65, 0.65, 0.1, 14, 0, 1.95, 0, 0x4a3f6b), cylY(0.4, 0.4, 0.6, 14, 0, 2.25, 0, 0x4a3f6b)]), r: 1.9, bits: [0xffffff, 0xeaf6ff], snd: 'crash' },
  donut: { geo: () => { const t = new THREE.TorusGeometry(0.75, 0.42, 9, 18).rotateX(Math.PI / 2), i = new THREE.TorusGeometry(0.75, 0.43, 9, 18).rotateX(Math.PI / 2); i.scale(1, 0.8, 1); i.translate(0, 0.12, 0); return join([paint(t, 0xe0a35c), paint(i, pick([0xff7ab8, 0x8a5636]))]); }, r: 0.42, bits: [0xe0a35c, 0xff7ab8, 0xffe14d], snd: 'squish' },
};
const props = new THREE.Group(); scene.add(props);
for (const [name, k] of Object.entries(KIND)) k.crowd = makeCrowd(scene, k.geo(), name === 'crate' || name === 'gift' ? flatMat : vcMat, 260);
let items = [];
function add(kind, x, y, z, s) {
  const k = KIND[kind], m = k.crowd.add();
  m.position.set(x, y * s, z); m.scale.setScalar(s); if (kind !== 'snowman') m.rotation.y = rand(-0.2, 0.2); items.push({ m, k, kind, s, hit: false });
}
const pile = (kind, x, z, s, w, h, r, base = r) => { for (let row = 0; row < h; row++) for (let i = 0; i < w - row; i++) add(kind, x + (i - (w - row - 1) / 2) * r * 2.08 * s, base + row * r * 2, z, s); };
const SETS = [
  (x, z, s) => pile('crate', x, z, s, 3, 3, 0.75), (x, z, s) => pile('can', x, z, s, 4, 4, 0.66), (x, z, s) => pile('gift', x, z, s, 3, 2, 0.75),
  (x, z, s) => { for (let i = 0; i < 5; i++) add('melon', x + (i - 2) * 1.7 * s, 0.75, z + Math.abs(i - 2) * 1.2, s); },
  (x, z, s) => { for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) add('pin', x + (i - r / 2) * 1.3 * s, 1.1, z + r * 1.3 * s, s); },
  (x, z, s) => { add('jelly', x - 1.6 * s, 1.1, z, s); add('jelly', x + 1.6 * s, 1.1, z + 1, s); },
  (x, z, s) => { add('snowman', x, 1.95, z, s); add('snowman', x + 2.6 * s, 1.95, z + 3, s * 0.8); },
  (x, z, s) => { for (let c = -1; c <= 1; c++) for (let i = 0; i < 4; i++) add('donut', x + c * 2.5 * s, 0.42 + i * 0.84, z, s); },
];

// ---------------------------------------------------------------- round
let z, x, y, vy, speed, size, sizeTo, smashed, air, airTime, flips, wobble, finale, pitch = 0, fans = [];
g.reset = () => {
  clearGroup(props); tumbler.clear(); items = []; for (const k of Object.values(KIND)) k.crowd.clear(); finale = false;
  z = 0; x = 0; y = 0; vy = 0; speed = 12; size = 1; sizeTo = 1; smashed = 0; air = false; wobble = 0;
  if (driver) tilt.remove(driver.root);
  driver = makeAnimal(undefined, 0.95); driver.root.position.set(0, 1.75, -0.5); tilt.add(driver.root);
  let last = -1;
  for (let d = 34; d < END - 45; d += 15) {
    if (RAMPS.some((r) => d > r - 9 && d < r + 16)) continue;
    let k; do k = Math.floor(rand(SETS.length)); while (k === last); last = k;
    SETS[k](rand(-3, 3), d, 1 + (d / END) * 0.75);
  }
  for (let r = 0; r < 5; r++) for (let i = 0; i < 7; i++) add((r + i) % 2 ? 'gift' : 'crate', (i - 3) * 1.95, 0.75 + r * 1.5, END, 1.25);
  fans = ['bear', 'bunny', 'frog', 'lion', 'pig', 'panda'].map((k, i) => { const a = makeAnimal(k, 2); a.root.position.set((i % 2 ? 1 : -1) * (6.5 + (i >> 1) * 3), 0, END + 17 - (i >> 1) * 2); a.root.rotation.y = i % 2 ? -0.35 : 0.35; a.mood = 1; const h = makeHat('party'); h.position.y = 0.5; a.head.add(h); props.add(a.root); return a; });
  g.count('💥', 0); g.progress(0, '🚚'); place(0, true);
};

function smash(it) {
  it.hit = true; const p = it.m.position, k = it.k;
  tumbler.hit(it.m, (p.x - x) * 3 + rand(-4, 4), rand(7, 14) + speed * 0.15, speed * rand(0.9, 1.5), { floor: k.r * 0.6 * it.s });
  bits.burst(p, k.bits, { n: 5, speed: 6, up: 9, size: 0.38 * it.s, vz: speed * 0.7 });
  if (k.snd === 'squish') { it.m.visible = false; bits.burst(p, k.bits, { n: 9, speed: 7, up: 10, size: 0.5 * it.s, vz: speed * 0.8 }); }
  if (g.t - (smash.at || 0) > 0.05) { smash.at = g.t; sfx[k.snd](); }
  if (!g.playing) return;
  smashed++; g.count('💥', smashed); g.shake(0.28); driver.cheer = 1;
  if (smashed % 12 === 0) g.pop(pick(['💥', '🤩', '😂', 'WOW!', 'BOOM!']), p);
  const to = Math.min(2, 1 + Math.floor(smashed / 28) * 0.25);
  if (to > sizeTo) { sizeTo = to; sfx.grow(); g.pop('⬆️', truck.position); wobble = 1; }
}

function place(dt, snap = false) {
  truck.position.set(x, y, z); truck.scale.setScalar(size * (1 + Math.sin(g.t * 22) * 0.1 * wobble));
  blobShadow.position.set(x, 0.07, z); blobShadow.scale.setScalar(5.5 * size * clamp(1 - y / 25, 0.4, 1));
  const back = 9 + size * 5, turbo = g.held.go ? 2.5 : 0;
  if (finale && g.state === 'won') g.look(x + 6, 5.5, z + 21, x, 3.2, z - 2, 2.5, dt); // turn round: here comes the proud driver
  else g.look(x * 0.5 + 5 + size * 1.5, 4 + size * 2.6 + y * 0.5, z - back - turbo, x * 0.7, 1.5 + size + y * 0.6, z + 9, 7, dt, snap);
  sky.position.z = z;
}

g.update = (dt) => {
  if (!g.playing && g.state !== 'won' && z > 130) { z = 0; g.reset(); } // the title screen shows an endless demo
  const turbo = g.held.go || (g.playing && g.idle > 7 && Math.sin(g.t * 0.8) > 0);
  speed = damp(speed, z > END + 12 ? 0 : g.state === 'won' ? 0 : turbo ? 29 : 14, z > END ? 2.2 : 2.6, dt);
  z += speed * dt;
  // steer towards the next thing that is still standing
  let aim = 0; const next = items.find((it) => !it.hit && it.m.position.z > z + 2);
  if (next && next.m.position.z < z + 45) aim = clamp(next.m.position.x, -4, 4);
  if (RAMPS.some((r) => z > r - 26 && z < r + RAMP_LEN)) aim = 0;
  const dx = clamp((aim - x) * 2.2, -9, 9); x += dx * dt;

  // ramps and jumps
  const ramp = RAMPS.find((r) => z >= r && z < r + RAMP_LEN);
  if (!air) {
    if (ramp !== undefined) y = ((z - ramp) / RAMP_LEN) * RAMP_H;
    else if (y > 0.5) {
      air = true; vy = 5 + speed * 0.38; airTime = 0; flips = speed > 21 ? 1 : 0; sfx.whee(); driver.cheer = 1; if (g.playing) g.pop(flips ? '🤸' : '😮', truck.position);
      air = { total: (vy + Math.sqrt(vy * vy + 2 * G * y)) / G };
    } else y = 0;
  } else {
    airTime += dt; vy -= G * dt; y += vy * dt;
    if (y <= 0) { y = 0; air = false; wobble = 0.8; sfx.crash(1.3); g.shake(0.7); bits.puff(truck.position, 0xe9d3ac, { n: 14, speed: 6, up: 3, size: 0.8 }); }
  }
  if (!air) { // each axle follows the ground, so the truck climbs onto the ramp instead of diving into it
    const half = 1.45 * size, top = (at) => { const r = RAMPS.find((q) => at >= q && at < q + RAMP_LEN + 3); return r === undefined ? 0 : (Math.min(at - r, RAMP_LEN) / RAMP_LEN) * RAMP_H; }, front = top(z + half), back = top(z - half);
    if (ramp !== undefined || front > 0) y = Math.max(y, (front + back) / 2);
    pitch = damp(pitch, -Math.atan2(front - back, half * 2) - (turbo && !front ? 0.1 : 0), 14, dt);
  } else pitch = damp(pitch, -0.3 * (1 - airTime / air.total), 14, dt);
  tilt.rotation.x = pitch - (air ? flips * Math.PI * 2 * clamp(airTime / air.total, 0, 1) : 0) + Math.sin(g.t * 17) * 0.012;
  tilt.position.y = air && flips ? Math.sin(clamp(airTime / air.total, 0, 1) * Math.PI) * 1.5 : 0;
  tilt.rotation.z = -dx * 0.02; truck.rotation.y = dx * 0.025;
  wheels.forEach((w) => { w.rotation.x += (speed / (0.95 * size)) * dt; });
  size = damp(size, sizeTo, 5, dt); wobble = damp(wobble, 0, 4, dt);

  // hits
  const hw = 1.5 * size, hl = 2.4 * size;
  for (const it of items) {
    if (it.hit) continue; const p = it.m.position, r = it.k.r * it.s;
    if (Math.abs(p.z - z) < hl + r && Math.abs(p.x - x) < hw + r && p.y + r > y && p.y - r < y + 3.4 * size) smash(it);
    // things stacked above a gap come down with the rest
    else if (p.z < z && Math.abs(p.x - x) < hw + 3 && p.y > 2 && p.z > z - 6) smash(it);
  }
  if (z > END - 5 && !finale) {
    finale = true; g.slowmo(0.3, 1.1); g.shake(1); items.filter((i) => !i.hit).slice(-35).forEach((it) => g.later(rand(0.1, 0.45), () => !it.hit && smash(it)));
    sfx.crash(3); g.later(2.4, () => g.win());
  }

  if (turbo && speed > 16) { const p = truck.position; bits.puff({ x: p.x + rand(-0.8, 0.8), y: y + 1.4 * size, z: z - 2.4 * size }, pick([0xffa62b, 0xffe14d, 0xff5a4d]), { n: 1, speed: 0.8, size: 0.4 * size, life: 0.4, vz: speed * 0.5 }); }
  else if (!air && speed > 5 && Math.random() < dt * 14) bits.puff({ x: x + rand(-1, 1), y: 0.3, z: z - 2 * size }, 0xe9d3ac, { n: 1, size: 0.4 * size });
  motor.set(g.playing ? 0.75 : 0, 48 + speed * 3.4);
  driver.update(dt); if (z > END - 180) fans.forEach((f) => f.update(dt)); tumbler.update(dt); bits.update(dt);
  for (const k of Object.values(KIND)) k.crowd.sync((o) => o.position.z > z - 22 && o.position.z < z + 165);
  fans.forEach((f) => { f.root.visible = z > END - 180; });
  g.progress(z / END); place(dt);
};
g.start();
