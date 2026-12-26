// The bike rides by itself over bumps and ramps. The button jumps on the ground and flips in the air.
// Nobody ever crashes: a crooked landing is a silly bounce.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal, makeHat } from '../../shared/animals.js';
import { makeMotor } from '../../shared/sfx.js';
import { GEO, blob, join, vcMat, flatMat, scatter, shadow, clearGroup } from '../../shared/scenery.js';
import { bx, cylY, cylZ, paint } from '../../shared/geo.js';
import { clamp, damp, rand, pick } from '../../shared/math.js';

const MID = 1.1; // the bike turns around its middle, this high above the wheels
const END = 700, G = 21, TAU = Math.PI * 2;
const g = createGame({ id: 'flip-bike', title: 'Flip Bike', sky: ['#5bbcff', '#fff0d0'], fov: 42, far: 230, fog: [80, 210], buttons: [{ key: 'flip', icon: '🤸', color: '#36c26e' }], music: { bpm: 140, root: 247 } });
const { scene, sfx } = g, bits = makeBits(scene), tumbler = makeTumbler(), motor = makeMotor('square');

// ---------------------------------------------------------------- hills with a kicker every so often
const KICK = []; for (let x = 45; x < END - 40; x += 52) KICK.push({ x, h: 2.6 + (x / END) * 1.4, w: 10 });
KICK.push({ x: END, h: 5.5, w: 16 });
const roll = (x) => { const k = clamp((END - 30 - x) / 30, 0, 1); return (Math.sin(x * 0.06) * 1.3 + Math.sin(x * 0.137 + 1) * 0.6) * k; };
function H(x) {
  let h = roll(x);
  for (const k of KICK) { if (x > k.x - k.w && x <= k.x) { const s = (x - k.x + k.w) / k.w; h += k.h * s * s; } else if (x > k.x && x < k.x + 1) h += k.h * (1 - (x - k.x)); }
  return h;
}
const slope = (x) => (H(x + 0.2) - H(x - 0.2)) / 0.4;
{
  // a strip of land, one row of points per depth: cut front, dirt track, meadow running back
  const ROWS = [[7, -14, 0xb5743a], [7, 0, 0xc98a4b], [6.99, 0, 0x7ed957], [3.4, 0, 0x7ed957], [3.39, 0.02, 0xe2ad6b], [-3, 0.02, 0xe2ad6b], [-3.01, 0, 0x7ed957], [-14, 0, 0x86df60], [-120, 0, 0x9be87a]];
  const X0 = -60, N = Math.ceil((END + 190 - X0) / 0.8), pos = [], col = [], idx = [], c = new THREE.Color(), R = ROWS.length;
  for (let i = 0; i <= N; i++) { const x = X0 + i * 0.8, h = H(x), b = roll(x); ROWS.forEach(([z, y, hex], r) => { pos.push(x, r === 0 ? y : (z < -13 ? (z < -100 ? -1 : b) : h) + y, z); c.set(hex); col.push(c.r, c.g, c.b); }); }
  for (let i = 0; i < N; i++) for (let r = 0; r < R - 1; r++) { const a = i * R + r, b = a + R; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const land = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), len = 75; // in pieces, so only the ones in view are drawn
  for (let i = 0; i < N; i += len) {
    const n = Math.min(len, N - i), part = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) part.setAttribute(k, new THREE.BufferAttribute(geo.attributes[k].array.slice(i * R * 3, (i + n + 1) * R * 3), 3));
    part.setIndex(idx.slice(0, n * (R - 1) * 6)); const m = new THREE.Mesh(part, land); m.renderOrder = 10; scene.add(m);
  }
}
const LONG = { axis: 'x', n: 6 };
const back = (a, b, s0, s1) => () => { const x = rand(-50, END + 150), z = -rand(a, b); return { x, y: z < -14 ? roll(x) * (1 - (-z - 14) / 106) - 0.2 : H(x) - 0.1, z, s: rand(s0, s1) }; };
scatter(scene, GEO.tree(), 80, back(8, 55, 1.2, 2.2), vcMat, LONG); scatter(scene, GEO.pine(), 80, back(12, 80, 1.5, 3), vcMat, LONG); scatter(scene, GEO.bush(), 60, back(5, 14, 0.8, 1.4), vcMat, LONG);
scatter(scene, GEO.hill(), 34, (i) => ({ x: -60 + i * 28, y: -6, z: -112 - rand(18), s: rand(16, 30), sx: 1.3, color: pick([0x74cfa0, 0x8adbb0, 0x68c4b4]) }), vcMat, LONG);
const clouds = scatter(scene, GEO.cloud(), 12, () => ({ x: rand(-70, 110), y: rand(24, 42), z: -100, s: rand(2.2, 4), ry: 0 }));

// ---------------------------------------------------------------- bike and rider
const bike = new THREE.Group(), turn = new THREE.Group(); turn.rotation.y = Math.PI / 2; turn.position.y = -MID; bike.add(turn); scene.add(bike);
const tyre = join([paint(new THREE.TorusGeometry(0.56, 0.2, 8, 20).rotateY(Math.PI / 2), 0x33313f), ...[0, 1, 2].map((i) => { const b = new THREE.BoxGeometry(0.08, 1, 0.09); b.rotateX((i * Math.PI) / 3); return paint(b, 0xe8ecf4); }), blob(0, 0, 0, 0.16, 0.16, 0.16, 0xffd23f, 1)]);
const wheels = [1.1, -1.1].map((z) => { const w = new THREE.Mesh(tyre, vcMat); w.position.set(0, 0.76, z); turn.add(w); return w; });
const rod = (y, z, len, rx, hex, r = 0.09) => { const c = new THREE.CylinderGeometry(r, r, len, 8).rotateX(rx); c.translate(0, y, z); return paint(c, hex); };
turn.add(new THREE.Mesh(join([
  blob(0, 1.45, 0.3, 0.34, 0.32, 0.62, 0x2f7bff, 2), blob(0, 1.4, -0.6, 0.3, 0.17, 0.65, 0x33313f, 2), blob(0, 1.75, -1.15, 0.24, 0.1, 0.5, 0x2f7bff, 2), blob(0, 1.5, 1.12, 0.24, 0.09, 0.55, 0x2f7bff, 2),
  blob(0, 0.98, 0, 0.3, 0.34, 0.42, 0xc9ced9, 1), rod(1.35, 0.95, 1.4, -0.35, 0xe8ecf4), rod(1.05, -0.62, 1.15, 1.05, 0xff4d4d), rod(0.75, -0.75, 1.1, Math.PI / 2, 0xc9ced9, 0.12),
  bx(1.3, 0.1, 0.1, 0, 2.05, 0.7, 0x33313f), blob(0, 1.85, 0.92, 0.2, 0.2, 0.14, 0xfff3a0, 2),
]), vcMat));
let rider = null; const dark = shadow(3.4); scene.add(dark);

// ---------------------------------------------------------------- things on the track
const KIND = {
  hay: { geo: () => join([cylZ(0.9, 0.9, 1.7, 14, 0, 0.9, 0, 0xf4cf5e), cylZ(0.6, 0.6, 1.74, 14, 0, 0.9, 0, 0xdfae3a), cylZ(0.3, 0.3, 1.78, 12, 0, 0.9, 0, 0xf4cf5e)]), bits: [0xf4cf5e, 0xdfae3a], snd: 'crash' },
  barrel: { geo: () => join([cylY(0.6, 0.6, 1.5, 12, 0, 0.75, 0, 0xff7043), cylY(0.68, 0.68, 0.5, 12, 0, 0.75, 0, 0xff7043), cylY(0.64, 0.64, 0.12, 12, 0, 1.2, 0, 0xffffff), cylY(0.64, 0.64, 0.12, 12, 0, 0.3, 0, 0xffffff)]), bits: [0xff7043, 0xffffff], snd: 'knock' },
  pumpkin: { geo: () => join([...[0, 1, 2, 3, 4].map((i) => blob(Math.cos(i * 1.257) * 0.35, 0.65, Math.sin(i * 1.257) * 0.35, 0.5, 0.62, 0.5, 0xff8f2b, 2)), cylY(0.08, 0.12, 0.4, 6, 0, 1.35, 0, 0x3f8f3a)]), bits: [0xff8f2b, 0xffb867, 0xfff0b0], snd: 'squish' },
  chicken: { geo: () => join([blob(0, 0.62, 0, 0.6, 0.55, 0.45, 0xffffff, 2), blob(-0.42, 1.2, 0, 0.32, 0.36, 0.3, 0xffffff, 2), blob(-0.42, 1.6, 0, 0.16, 0.16, 0.08, 0xff3d3d, 1), blob(-0.76, 1.18, 0, 0.16, 0.08, 0.1, 0xffa62b, 1), blob(-0.6, 1.3, 0.22, 0.06, 0.08, 0.05, 0x2b2540, 1), blob(0.55, 0.95, 0, 0.24, 0.36, 0.14, 0xffffff, 1), blob(0, 0.66, 0.42, 0.34, 0.24, 0.1, 0xe9eef8, 1), cylY(0.05, 0.05, 0.3, 5, -0.1, 0.1, 0.12, 0xffa62b), cylY(0.05, 0.05, 0.3, 5, 0.1, 0.1, -0.12, 0xffa62b)]), bits: [0xffffff, 0xf3f6ff], snd: 'giggle' },
};
for (const k of Object.values(KIND)) k.geo = k.geo();
const starGeo = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.32 : 0.72; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const e = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }); e.translate(0, 0, -0.1); return paint(e, 0xffd23f); })();
const bus = join([bx(5, 2.2, 2.6, 0, 1.6, 0, 0xffc42e), bx(5.04, 0.8, 2.64, 0, 2.05, 0, 0x8fdcff), ...[-1.9, -0.65, 0.65, 1.9].map((x) => bx(0.2, 0.84, 2.68, x, 2.05, 0, 0xffc42e)), bx(5.04, 0.16, 2.66, 0, 1.2, 0, 0x33313f), ...[-1.5, 1.5].map((x) => cylZ(0.55, 0.55, 2.7, 12, x, 0.55, 0, 0x33313f))]);
const props = new THREE.Group(); scene.add(props);
let items = [], stars = [], pillows = [], fans = [];

let x, y, vy, v, spin, rot, air, airT, turned, got, landed, lift, wob, silly;
g.reset = () => {
  clearGroup(props); tumbler.clear(); items = []; stars = []; pillows = [];
  x = 0; y = H(0); vy = 0; v = 13; rot = 0; spin = 0; air = false; airT = 0; turned = 0; got = 0; landed = false; lift = 0; wob = 0; silly = 0;
  if (rider) turn.remove(rider.root);
  rider = makeAnimal(undefined, 0.92); rider.root.position.set(0, 1.42, -0.42); rider.body.rotation.x = 0.22;
  const hat = makeHat('helmet'); hat.position.set(0, 0.12, 0); if (!['elephant', 'bunny'].includes(rider.kind)) hat.scale.set(1.04, 1, 1); rider.head.add(hat); hat.visible = !['elephant', 'bunny', 'frog', 'lion', 'cow'].includes(rider.kind); turn.add(rider.root);
  for (const k of KICK.slice(0, -1)) {
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(starGeo, vcMat), t = 0.12 + i * 0.24; m.position.set(k.x + 13 * t, H(k.x) + 1.6 + 9.4 * t - 10 * t * t, 0); props.add(m); stars.push(m); }
    const kind = pick(Object.keys(KIND)), at = k.x + 22;
    for (let i = 0; i < 4; i++) { const kd = KIND[kind], m = new THREE.Mesh(kd.geo, vcMat), px = at + i * 2.3; m.position.set(px, H(px), 0); m.rotation.y = kind === 'chicken' ? rand(-0.4, 0.4) : 0; props.add(m); items.push({ m, k: kd, kind, hit: false }); }
  }
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(bus, flatMat); m.position.set(END + 6 + i * 5.6, H(END + 6), 0); m.scale.y = 1.1; props.add(m); }
  for (let i = 0; i < 44; i++) { // the soft landing
    const m = new THREE.Mesh(KPIL, pick(MPIL)), r = rand(0, 7), a = rand(TAU);
    m.position.set(END + 45 + Math.cos(a) * r, H(END + 45) + 0.5 + (7 - r) * rand(0, 0.42), Math.sin(a) * r * 0.55); m.rotation.set(rand(-0.4, 0.4), rand(TAU), rand(-0.4, 0.4)); props.add(m); pillows.push(m);
  }
  fans = ['pig', 'cat', 'elephant', 'monkey', 'penguin'].map((k, i) => { const a = makeAnimal(k, 1.6); a.root.position.set(END + 34 + i * 5.5, H(END + 40), -6.5); a.mood = 1; props.add(a.root); return a; });
  g.count('⭐', 0); g.progress(0, '🏍️'); place(0, true);
};
const MPIL = [0xff7ab8, 0x6fd3ff, 0xffe14d, 0xb48bff, 0x8ee36b].map((color) => new THREE.MeshLambertMaterial({ color }));
const KPIL = (() => { const b = new THREE.SphereGeometry(1, 12, 8); b.scale(1.7, 0.62, 1.3); return b; })();

g.press = () => {
  if (air || x > END - 17) return; // the last ramp is a big jump by itself
  air = true; airT = 0; turned = 0; vy = Math.max(vy, 0) + 9; sfx.boing(); rider.cheer = 1;
};
function place(dt, snap = false) {
  bike.position.set(x, y + MID, 0); bike.rotation.z = rot; bike.scale.set(1 + wob * 0.18, 1 - wob * 0.25, 1);
  const h = H(x), up = Math.max(0, y - h);
  dark.position.set(x, Math.min(h, y) + 0.08, 0); dark.rotation.z = Math.atan(slope(x)) * 0.8; dark.scale.setScalar(clamp(3.6 - up * 0.2, 1.4, 3.6));
  g.look(x + 5.5, y * 0.55 + h * 0.45 + 4.2, 21 + up * 0.7, x + 4.2, y * 0.6 + h * 0.4 + 1.9, 0, 8, dt, snap);
  clouds.position.x = x * 0.93;
}

g.update = (dt) => {
  if (g.state === 'title' && x > 180) g.reset();
  const final = x > END - 60, done = landed || g.state === 'won';
  if (!done) {
    v = damp(v, final ? 19 : 13.5, 1.5, dt); const before = x; x += v * dt;
    if (air && before <= END && x > END) launch(19); // already in the air at the top of the last ramp
    if (!air) {
      const h = H(x), was = H(x - v * dt), fly = y + vy * dt - G * dt * dt;
      if ((fly - h > 0.1 && slope(x) < 0.1 && vy > 3) || x > END) { // the ground dropped away: we're off! (Past the last ramp always, even after landing right on its edge.)
        air = true; airT = 0; turned = 0; y = fly; vy += 1; sfx.whoosh(); rider.cheer = 1;
        if (x > END) launch(Math.max(vy + 3.5, 14));
      } else { lift = damp(lift, 0, 12, dt); y = h + lift; vy = dt > 0 ? clamp((h - was) / dt, -14, 14) : 0; rot = damp(rot, Math.atan(slope(x)), 16, dt); }
    } else {
      airT += dt; vy -= G * dt * (x > END ? 0.72 : 1); y += vy * dt;
      const auto = (g.idle > 6 || g.state === 'title') && vy > -6 && y - H(x) > 1.2;
      if (g.held.flip && airT > 0.12 || auto || silly > 0) spin = damp(spin, 9.5, 12, dt);
      else { // let go: turn the short way back to level
        const want = Math.atan(slope(x + 2)) + TAU * Math.round((rot + spin * 0.12) / TAU); spin = clamp((want - rot) * 9, -9, 9);
      }
      silly = Math.max(0, silly - dt); rot += spin * dt; turned += spin * dt;
      if (turned > 5.2) { turned -= TAU; if (g.playing) { got += 5; g.count('⭐', got); g.pop(pick(['🤸 +5', '🌀 +5', '😜 +5']), bike.position); sfx.grow(); } rider.cheer = 1; }
      if (y < H(x) + room() + (x > END + 40 ? 2.4 : 0) && vy < 2) touch();
    }
  } else { v = damp(v, 0, 3, dt); rot = damp(rot, 0, 6, dt); y = damp(y, H(END + 45) + 2.2 + Math.abs(Math.sin(g.t * 5)) * 1.1, 8, dt); rider.cheer = 1; }

  for (const it of items) {
    if (it.hit) continue; const p = it.m.position;
    if (Math.abs(p.x - x - 0.6) < 1.7 && y - p.y < 1.7) {
      it.hit = true; const bird = it.kind === 'chicken';
      tumbler.hit(it.m, v * rand(0.9, 1.4), bird ? rand(13, 18) : rand(7, 12), rand(-5, 3), { floor: p.y + 0.3, life: 1.8 });
      bits.burst({ x: p.x, y: p.y + 0.8, z: 0 }, it.k.bits, { n: 9, vx: v * 0.6, floor: p.y, size: 0.3 }); if (it.kind === 'pumpkin') it.m.visible = false;
      sfx[it.k.snd](); if (bird) sfx.squish(); g.shake(0.2); rider.cheer = 1; if (g.playing) { g.count('⭐', ++got); if (Math.random() < 0.3) g.pop(bird ? '🐔' : pick(['💥', '😂']), p); }
    }
  }
  for (let i = stars.length - 1; i >= 0; i--) {
    const s = stars[i]; s.rotation.y = g.t * 3 + i;
    if (Math.abs(s.position.x - x) < 1.6 && Math.abs(s.position.y - y - 1.2) < 2.6) { props.remove(s); stars.splice(i, 1); bits.burst(s.position, [0xffd23f, 0xfff3a0], { n: 6, speed: 4, up: 4, size: 0.2, vx: v * 0.7, floor: -20 }); if (g.playing) g.count('⭐', ++got); sfx.coin(got); }
  }
  wheels.forEach((w) => { w.rotation.x += (v / 0.76) * dt; });
  wob = damp(wob, 0, 7, dt);
  if (!air && !done && Math.random() < dt * 16) bits.puff({ x: x - 1.3, y: y + 0.2, z: rand(-0.4, 0.4) }, 0xe9cf9e, { n: 1, size: 0.3, vx: 2 });
  motor.set(g.playing && !done ? 0.55 : 0, 70 + v * 3 + (air ? 45 : 0) + Math.abs(vy) * 2);
  rider.update(dt); if (x > END - 60) fans.forEach((f) => f.update(dt)); tumbler.update(dt); bits.update(dt); g.progress(x / (END + 45)); place(dt);
};

function launch(up) { vy = up; y = Math.max(y, H(END)); g.slowmo(0.45, 1.6); sfx.whee(); g.pop('😲', bike.position); }
/** Space an upside-down bike needs so that rider and wheels stay above the ground. */
const room = () => MID * (1 - Math.cos(rot - Math.atan(slope(x))));
function touch() {
  if (x > END + 28) { // into the pillows
    landed = true; air = false; sfx.boing(); sfx.crash(2); g.shake(0.8); bits.puff(bike.position, 0xffffff, { n: 22, speed: 8, up: 7, size: 0.7, life: 1.4 });
    for (const p of pillows) if (Math.random() < 0.6) tumbler.hit(p, rand(-9, 9), rand(8, 17), rand(-6, 6), { floor: H(END + 45) + 0.5, life: 60, spin: 5 });
    g.later(1.2, () => g.win()); return;
  }
  y = Math.max(H(x) + room(), y); const off = Math.abs(((rot - Math.atan(slope(x)) + Math.PI) % TAU + TAU) % TAU - Math.PI);
  bits.puff({ x, y: y + 0.2, z: 0 }, 0xe9cf9e, { n: 8, speed: 3.5, size: 0.4 }); wob = 1;
  if (off > 1.1 || x > END) { vy = 8; silly = off > 1.1 ? 0.45 : 0; sfx.boing(); sfx.giggle(); if (g.playing) g.pop(pick(['😵‍💫', '🤪', 'BOING!']), bike.position); rider.cheer = 1; airT = 0; return; } // silly bounce, then on we go
  air = false; spin = 0; lift = y - H(x); rot -= TAU * Math.round((rot - Math.atan(slope(x))) / TAU); vy = 0; sfx.knock(); if (airT > 0.7) g.shake(0.25);
}
g.start();
