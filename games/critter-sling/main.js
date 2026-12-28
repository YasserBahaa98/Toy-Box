// Pull the critter back with your finger, aim, let go. Each kind can do something in the air: tap while it flies. Cheeky
// gobblins sit on towers that are built differently every time. They throw pies back: a hit knocks your next critter over.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createGame } from '../../shared/engine.js';
import { makeBits, makeTumbler } from '../../shared/bits.js';
import { makeAnimal } from '../../shared/animals.js';
import { GEO, blob, join, vcMat, scatter, ground, clearGroup, put, makeCrowd } from '../../shared/scenery.js';
import { nextPlace, PLANT } from '../../shared/places.js';
import { cylY, paint, bx } from '../../shared/geo.js';
import { tone } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const G = 16, ROUNDS = 4, SHOTS = 6, TAU = Math.PI * 2, SLING = new THREE.Vector3(0, 3.3, 9);
const g = createGame({ id: 'critter-sling', title: 'Critter Sling', drag: true, fov: 39, far: 200, fog: [80, 190], buttons: [{ key: 'swap', icon: '🔄', color: '#ff9f1c', tap: true }], music: { bpm: 108, root: 262 } });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 200, puffs: 90 }), tumbler = makeTumbler();
const cheeky = () => { [520, 430, 520, 430].forEach((f, i) => tone({ f: f * rand(0.95, 1.05), type: 'square', t: i * 0.1, d: 0.08, v: 0.05 })); };

// ---------------------------------------------------------------- somewhere new every time
const land = ground(scene, 0x8fdc6a), world = new THREE.Group(); scene.add(world);
const sand = new THREE.Mesh(new THREE.CircleGeometry(17, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xf3d79a })); sand.position.set(0, 0.03, -13); sand.scale.z = 0.62; scene.add(sand);
const clouds = scatter(scene, GEO.cloud(), 9, (i) => ({ x: i * 20 - 80, y: rand(24, 36), z: -90, s: rand(2.4, 4), ry: 0 })), hillGeo = GEO.hill();
function buildWorld() { clearGroup(world); const P = nextPlace(); g.sky(...P.sky); g.air(P.name); land.material.color.set(P.land); sand.material.color.set(P.dirt).lerp(new THREE.Color(0xffe9c0), 0.45); P.plants.slice(0, 2).forEach((k) => scatter(world, PLANT[k](), 30, () => ({ x: rand(-62, 62), z: -rand(30, 66), s: rand(1.6, 3) }))); P.small.forEach((k) => scatter(world, PLANT[k](), 16, (i) => ({ x: (i % 2 ? 1 : -1) * rand(12.5, 27), z: rand(-24, 3), s: rand(0.9, 1.7) }))); scatter(world, hillGeo, 9, (i) => ({ x: i * 26 - 104, y: -4, z: -100, s: rand(16, 26), sx: 1.5, color: P.hill })); }

// ---------------------------------------------------------------- the sling, and dots that show where the shot will go
const TIP = 1.35;
put(scene, join([cylY(0.34, 0.45, 2.4, 10, 0, 1.2, 0, 0x9a5b34), ...[-1, 1].map((s) => { const c = new THREE.CylinderGeometry(0.24, 0.32, 1.9, 9); c.rotateZ(-s * 0.72); c.translate(s * 0.68, 2.85, 0); return paint(c, 0xb06c3f); }), ...[-1, 1].map((s) => blob(s * TIP, 3.55, 0, 0.32, 0.32, 0.32, 0xff5a4d, 2))]), vcMat, 0, 0, SLING.z);
const bandGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 7).translate(0, 0.5, 0), bandMat = new THREE.MeshLambertMaterial({ color: 0x5b3a6b });
const bands = [-1, 1].map((s) => put(scene, bandGeo, bandMat, s * TIP, 3.5, SLING.z)), dots = makeCrowd(scene, new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 16), dotList = Array.from({ length: 14 }, () => dots.add());
const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), pouch = new THREE.Vector3(), V = new THREE.Vector3(), VEL = new THREE.Vector3();

// ---------------------------------------------------------------- physics (cannon-es): only this game needs real stacking
const physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0), allowSleep: true }); physics.solver.iterations = 9; physics.broadphase = new CANNON.SAPBroadphase(physics);
physics.defaultContactMaterial.friction = 0.45; physics.defaultContactMaterial.restitution = 0.12;
const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() }); floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); physics.addBody(floor);
const COLORS = [0xff5a5f, 0xffb52e, 0x4cd97b, 0x45b8ff, 0xa66bff, 0xff7ad1], TNT = 0xff3b30, ICE = 0xbfeaff;
const boxMats = {}, boxOf = (kind) => (boxMats[kind] ??= new THREE.MeshLambertMaterial({ color: kind }));
const geos = new Map(), boxGeo = (w, h, d) => { const k = `${w},${h},${d}`; if (!geos.has(k)) geos.set(k, join([bx(w * 0.98, h * 0.98, d * 0.98, 0, 0, 0, 0xffffff), bx(w * 0.62, h * 0.62, d * 1.01, 0, 0, 0, 0xffffff)])); return geos.get(k); };
const tntGeo = join([bx(1.45, 1.45, 1.45, 0, 0, 0, 0xff3b30), bx(1.5, 0.5, 1.5, 0, 0, 0, 0xffffff), blob(0, 0.85, 0, 0.18, 0.2, 0.18, 0xffc93d, 0)]);
const goblin = (c) => join([blob(0, 0, 0, 0.85, 0.8, 0.8, c, 2), blob(0, -0.35, 0.3, 0.6, 0.4, 0.55, 0xfff0d8, 1), ...[-1, 1].flatMap((s) => [blob(s * 0.32, 0.22, 0.66, 0.24, 0.27, 0.13, 0xffffff, 1), blob(s * 0.28, 0.2, 0.77, 0.11, 0.14, 0.06, 0x1f1b2e, 0), paint(new THREE.ConeGeometry(0.2, 0.7, 5).rotateZ(-s * 0.9).translate(s * 0.88, 0.5, 0), c), bx(0.4, 0.1, 0.12, 0, 0, 0, 0x2b2540).rotateZ(s * 0.4).translate(s * 0.32, 0.55, 0.68)]), blob(0, -0.14, 0.78, 0.24, 0.1, 0.06, 0x7a2340, 0)]);
const GOB = [0x7dd13f, 0xff8a3d, 0xb06bff, 0x3fc7c0].map((c) => goblin(c).scale(1.25, 1.25, 1.25)), crown = join([cylY(0.42, 0.4, 0.28, 10, 0, 0.12, 0, 0xffd23f), ...Array.from({ length: 6 }, (_, i) => cylY(0, 0.12, 0.32, 5, Math.cos(i * 1.047) * 0.36, 0.38, Math.sin(i * 1.047) * 0.36, 0xffd23f))]);
const pieGeo = join([cylY(0.6, 0.42, 0.3, 11, 0, 0, 0, 0xe0a35c), blob(0, 0.2, 0, 0.55, 0.32, 0.55, 0xffffff, 1), blob(0, 0.52, 0, 0.16, 0.16, 0.16, 0xff3b5c, 0)]), floatGeo = join([blob(0, 2.6, 0, 1.1, 1.3, 1.1, 0xff5f8f, 2), cylY(0.03, 0.03, 1.2, 4, 0, 1.1, 0, 0xffffff)]);
const props = new THREE.Group(); scene.add(props);
let blocks = [], shots = [], line = [], pies = [], level, state, ready, ammo, bad, total, sinceClear, fired, lastKnock = 0, pull, wasOn, fallen, wind, pieT, demoT, ax = 0, ay = 0;

const drop = (b) => { physics.removeBody(b); for (const k of blocks) if (!k.down && k.b.position.distanceTo(b.position) < 5) k.b.wakeUp(); }; // or what rested on it hangs in the air
function add(b, m, o) {
  b.interpolatedPosition.copy(b.position); physics.addBody(b); if (!o.float) b.sleep(); const k = { b, m, from: b.position.clone(), down: false, in: blocks.length * 0.018, ...o }; blocks.push(k); props.add(m);
  b.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 3 && g.t - lastKnock > 0.06) { lastKnock = g.t; sfx.knock(); } if (v > (k.tnt ? 5 : 6.5) && !k.down) { if (k.tnt || k.gob || k.ice) { k.down = true; k.burst = true; } } }); return k;
}
const body = (shape, mass, x, y, z, damping = 0.1) => new CANNON.Body({ mass, shape, position: new CANNON.Vec3(x, y, z), sleepSpeedLimit: 0.35, sleepTimeLimit: 0.3, linearDamping: 0.05, angularDamping: damping });
function box(x, y, z, w = 1.5, h = 1.5, d = 1.5, special) { const color = special === 'tnt' ? TNT : special === 'ice' ? ICE : COLORS[blocks.length % 6], b = body(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), w * h * d * (special === 'ice' ? 0.2 : 0.35), x, y, z); return add(b, special === 'tnt' ? new THREE.Mesh(tntGeo, vcMat) : new THREE.Mesh(boxGeo(w, h, d), boxOf(color)), { color, tnt: special === 'tnt', ice: special === 'ice' }); }
function gob(x, y, z, o = {}) { const m = new THREE.Mesh(pick(GOB), vcMat), b = body(new CANNON.Sphere(0.92), 0.7, x, y + 0.94, z, 0.6); if (o.king) put(m, crown, vcMat, 0, 0.9, 0).scale.setScalar(1.3); if (o.float) { put(m, floatGeo, vcMat); b.type = CANNON.Body.KINEMATIC; b.mass = 0; b.updateMassProperties(); } bad++; return add(b, m, { gob: true, color: 0x7dd13f, p: rand(9), ...o }); }

// a made-up building: floors of pillars, blocks or beams, then somebody on top
function tower(cx, z, width, floors) {
  let y = 0; const n = width > 3 ? 3 : 2, step = width / (n - 1 || 1);
  for (let f = 0; f < floors; f++) {
    const style = pick(['pillars', 'blocks', 'pillars', 'big']), special = () => (Math.random() < 0.16 ? 'tnt' : Math.random() < 0.18 ? 'ice' : undefined);
    if (style === 'pillars') { const h = pick([2.2, 2.6, 3]); for (let i = 0; i < n; i++) box(cx + (i - (n - 1) / 2) * step, y + h / 2, z, 0.8, h, 1.5, Math.random() < 0.2 ? 'ice' : undefined); if (h >= 2 && Math.random() < 0.55 && n === 3 ? true : width > 2.8 && Math.random() < 0.6) gob(cx + step * (n === 3 ? 0.5 : 0), y, z); y += h; box(cx, y + 0.25, z, width + 1.2, 0.5, 1.9); y += 0.5; }
    else if (style === 'blocks') { for (let i = 0; i < n; i++) box(cx + (i - (n - 1) / 2) * step, y + 0.75, z, 1.5, 1.5, 1.5, special()); y += 1.5; if (f < floors - 1) { box(cx, y + 0.25, z, width + 1.6, 0.5, 1.7); y += 0.5; } }
    else { box(cx, y + 0.75, z, width + 1, 1.5, 1.8); y += 1.5; }
  }
  return y;
}
function build(n) {
  for (const k of blocks) { physics.removeBody(k.b); props.remove(k.m); } blocks = []; bad = 0; const plan = pick(n === ROUNDS - 1 ? ['castle'] : ['one', 'two', 'three', 'pyramid', 'wide']), z = -12;
  if (plan === 'one') { const y = tower(0, z, rand(3.2, 4.4), 3); gob(0, y, z); gob(-5.5, 0, z + 1); } else if (plan === 'two') { for (const s of [-1, 1]) { const x = s * rand(3.6, 4.8), y = tower(x, z + s, rand(2, 2.8), 2 + (Math.random() < 0.5 ? 1 : 0)); gob(x, y, z + s); } gob(0, 0, z); }
  else if (plan === 'three') { for (const s of [-1, 0, 1]) { const y = tower(s * 5.2, z + rand(-1.5, 1.5) * 0, 1.9, s ? 1 : 2); gob(s * 5.2, y, z); } } else if (plan === 'pyramid') { const w = 4; for (let r = 0; r < w; r++) for (let i = 0; i < w - r; i++) box((i - (w - 1 - r) / 2) * 1.6, 0.75 + r * 1.5, z, 1.5, 1.5, 1.5, Math.random() < 0.18 ? 'tnt' : undefined); gob(0, 6, z); gob(-5, 0, z + 1); gob(5, 0, z + 1); }
  else if (plan === 'wide') { const y = tower(0, z, 6.4, 2); for (const x of [-2.4, 2.4]) gob(x, y, z); } else { for (const s of [-1, 1]) { const y = tower(s * 5, z, 1.9, 2); gob(s * 5, y, z); } const y = tower(0, z, 3, 2); gob(0, y, z, { king: true }); }
  if (n > 0 && Math.random() < 0.7) gob(rand(-7, 7), rand(5, 8), z + 2, { float: true, bx: rand(-3, 3) }); state = 'play'; fired = 0; sinceClear = 0; pieT = rand(7, 10); wind = Math.random() < 0.35 && n > 0 ? pick([-1, 1]) * rand(2, 3.6) : 0; if (g.playing) { if (wind) g.later(0.6, () => { sfx.whoosh(); g.pop(wind > 0 ? '🌬️➡️' : '⬅️🌬️', null); }); else if (n) g.later(0.5, cheeky); } g.count('🎯', SHOTS);
}

// ---------------------------------------------------------------- critters, and what a tap does while they fly
const POWER = {
  elephant: { icon: '🐘', name: '💪', size: 1.15, mass: 16, use(s) { grow(s, 2.1, 60); s.b.velocity.y -= 6; sfx.grow(); } }, bunny: { icon: '🐰', name: '🦘', size: 0.85, mass: 7, use(s) { s.b.velocity.y = 9; s.b.velocity.z -= 6; s.bounce = 3; sfx.boing(); } },
  monkey: { icon: '🐵', name: '🐵🐵🐵', size: 0.85, mass: 7, use(s) { for (const q of [-1, 1]) { const v = s.b.velocity, a = makeAnimal('monkey', 1), n = launch(a, s.b.position, V.set(v.x + q * 5, v.y + 1.5, v.z), 0.8, 7); n.used = true; } sfx.whee(); } }, pig: { icon: '🐷', name: '💥', size: 0.95, mass: 9, use(s) { s.dead = true; boom(s.b.position, 5.6); } },
  frog: { icon: '🐸', name: '⬇️', size: 0.9, mass: 9, use(s) { s.b.velocity.set(0, -30, s.b.velocity.z * 0.25); grow(s, 1.25, 34); sfx.whoosh(); } }, penguin: { icon: '🐧', name: '🚀', size: 0.85, mass: 9, use(s) { const v = s.b.velocity, k = 1.75; v.set(v.x * k, Math.max(v.y, 0) + 1.5, v.z * k); s.fire = 1; sfx.whoosh(); } },
}, KINDS = Object.keys(POWER), deal = dealer(KINDS);
function grow(s, size, mass) { s.a.size = size; s.b.shapes[0].radius = size; s.b.shapes[0].updateBoundingSphereRadius(); s.b.updateBoundingRadius(); s.b.mass = mass; s.b.updateMassProperties(); s.grow = 1; }
function boom(p, R) { sfx.boom(); g.shake(1.2); bits.puff(p, 0xffb04a, { n: 20, speed: 8, up: 8, size: 1.3 }); bits.puff(p, 0x5a5468, { n: 8, speed: 4, up: 9, size: 1.1, life: 1.1 }); g.pop('💥', V.copy(p)); for (const k of blocks) { const d = k.b.position.distanceTo(p); if (d > R || k.gone) continue; k.b.wakeUp(); const f = (1 - d / R) * 17 + 4; k.b.velocity.set(((k.b.position.x - p.x) / (d || 1)) * f, f * 0.7 + 3, ((k.b.position.z - p.z) / (d || 1)) * f); k.b.angularVelocity.set(rand(-6, 6), rand(-6, 6), rand(-6, 6)); if ((k.gob || k.tnt || k.ice) && !k.down) { k.down = k.burst = true; } } }
function launch(a, from, vel, size, mass) {
  const b = new CANNON.Body({ mass, shape: new CANNON.Sphere(size), position: new CANNON.Vec3(from.x, from.y, from.z), angularDamping: 0.3, linearDamping: 0.04 }); b.velocity.set(vel.x, vel.y, vel.z); b.angularVelocity.set(-9, rand(-2, 2), rand(-2, 2)); b.interpolatedPosition.copy(b.position); physics.addBody(b);
  const pivot = new THREE.Group(); a.size = size; a.root.scale.setScalar(size); a.root.position.set(0, -size, 0); a.root.rotation.set(0, Math.PI, 0); pivot.add(a.root); props.add(pivot); const s = { b, m: pivot, a, t: 0, hit: false, used: false }; shots.push(s); a.mood = 1;
  b.addEventListener('collide', (e) => { if (s.bounce > 0) { s.bounce--; s.b.velocity.y = Math.max(s.b.velocity.y, 9); sfx.boing(); } if (!s.hit && e.body !== floor) { s.hit = true; sfx.crash(1.3); g.shake(0.5); g.slowmo(0.4, 0.3); bits.burst(b.position, COLORS, { n: 16, speed: 8, up: 8, size: 0.35 }); } }); return s;
}
function load() {
  if (state !== 'play') return; const a = line.shift(); ammo = a; a.size = POWER[a.kind].size; const next = makeAnimal(deal(), 1.15); next.root.position.set(-13, 0, 7); props.add(next.root); line.push(next); ready = 0; pull = 0; fallen = 0; if (g.playing) g.pop(POWER[a.kind].name, SLING);
}
g.reset = () => {
  clearGroup(props); tumbler.clear(); for (const k of [...blocks, ...shots]) physics.removeBody(k.b); blocks = []; shots = []; pies = []; level = 0; pull = 0; total = 0; wasOn = false; demoT = 0; buildWorld(); if (ammo) scene.remove(ammo.root);
  line = shuffle(KINDS).slice(0, 4).map((k, i) => { const a = makeAnimal(k, 1.15); a.root.position.set(-3 - i * 2.4, 0, 7); props.add(a.root); return a; }); build(0); load(); g.progress(0, '⭐'); g.look(0, 7.6, 22.5, 0, 3, -5, 5, 0, true);
};
g.press = (key) => {
  if (key === 'swap') { if (ammo && ready >= 1 && !pull) { const old = ammo; line.splice(0, 0, line.splice(0, 1)[0]); ammo = line.shift(); line.push(old); scene.remove(old.root); props.add(old.root); old.root.scale.setScalar(1.15); old.root.position.set(-3, 0, 7); ammo.size = POWER[ammo.kind].size; ready = 0; sfx.whee(); g.pop(POWER[ammo.kind].name, SLING); } return; }
  const s = shots.find((q) => !q.used && q.t < 2.2 && !q.hit); if (s) { s.used = true; s.a.cheer = 1; g.pop(POWER[s.a.kind].name, s.m.position); POWER[s.a.kind].use(s); g.shake(0.3); } // a tap in flight: its power
};
/** Where to and how hard: from the pull of the finger. */
function velocity(out) { const k = clamp(pull, 0.25, 1), up = 6.5 + k * 3.2 + ay * 7; out.set(ax * 11.5, up, -(17 + k * 10));
  let best = null, d0 = 1; for (const q of blocks) { if (!q.gob || q.down) continue; const p = q.b.position, t = (p.z - pouch.z) / out.z, vx = (p.x - pouch.x) / t, vy = (p.y - pouch.y) / t + 0.5 * G * t, d = Math.hypot((vx - out.x) / 5, (vy - out.y) / 6); if (d < d0) { d0 = d; best = best ?? AIM; best.x = vx; best.y = vy; } } // a bit of help: bend towards the nearest gobblin
  if (best) { out.x = lerp(out.x, best.x, 0.65); out.y = lerp(out.y, best.y, 0.65); } return out; }
function fire() { velocity(VEL); fired++; const a = ammo; ammo = null; scene.remove(a.root); launch(a, pouch, VEL, a.size, POWER[a.kind].mass); sfx.whoosh(); sfx.whee(); bits.puff(pouch, 0xffffff, { n: 6 }); pull = 0; g.count('🎯', Math.max(0, SHOTS - fired)); g.later(1.5, load); }
function trip() { // a pie in the face: down it goes
  if (!ammo || fallen > 0) return; fallen = 2.4; pull = 0; bits.puff(ammo.root.position, 0xffffff, { n: 14, speed: 5, up: 6, size: 0.7 }); sfx.squish(); g.oops('🥧😵', SLING, 0.7);
}

g.update = (dt) => {
  const demo = g.state === 'title', f = g.finger, on = f.on && g.playing; fallen = Math.max(0, fallen - dt);
  if (ammo) {
    ready = Math.min(1, ready + dt * 2.4); if (ammo.root.parent !== scene) scene.add(ammo.root);
    if (demo) { demoT += dt; if (demoT > 1) { const k = blocks.find((q) => q.gob && !q.down); ax = clamp((k?.b.position.x ?? 0) / 14, -0.7, 0.7); ay = clamp((k?.b.position.y ?? 2) / 10 - 0.35, -0.4, 0.8); pull = Math.min(1, pull + dt * 1.5); if (demoT > 2.4) { demoT = 0; fire(); } } }
    else if (on && ready >= 1 && fallen <= 0) { // the finger pulls: down = harder, sideways = the other way, like a real sling
      if (!wasOn) { grab.x = f.x; grab.y = f.y; sfx.tap(); } const dx = f.x - grab.x, dy = grab.y - f.y; pull = damp(pull, clamp(Math.hypot(dx * 1.4, dy) * 1.5, 0.12, 1), 18, dt); ax = damp(ax, clamp(-dx * 1.7, -1, 1), 16, dt); ay = damp(ay, clamp(dy * 1.1 - 0.35, -0.5, 1), 16, dt); if (pull > 0.4) ammo.cheer = 0.8;
    } else if (wasOn && pull > 0.2 && ready >= 1 && fallen <= 0) fire(); else if (!on) pull = damp(pull, 0, 12, dt);
  }
  wasOn = on && !!ammo && ready >= 1 && fallen <= 0; const p2 = pull * pull * (3 - 2 * pull); pouch.set(SLING.x - ax * p2 * 1.8, SLING.y - p2 * (0.5 + ay * 0.8), SLING.z + 0.2 + p2 * 2.8);
  if (ammo) { // hop in, then sit in the pouch
    const s = ammo.size, k = ready, r = ammo.root; r.scale.setScalar(damp(r.scale.x, s, 9, dt)); r.scale.y *= 1 - p2 * 0.16;
    if (fallen > 0) { const q = clamp((2.4 - fallen) / 0.5, 0, 1), up = clamp(1 - fallen / 0.5, 0, 1), down = q * (1 - up); r.position.set(pouch.x + down * 1.6, lerp(pouch.y - s * 0.95, 0.5, down) + Math.sin(q * Math.PI) * 1.5, pouch.z + down * 1.4); r.rotation.set(-1.45 * down, Math.PI, Math.sin(g.t * 9) * 0.15 * down); if (Math.random() < dt * 5) bits.burst({ x: r.position.x, y: r.position.y + 1.5, z: r.position.z }, [0xffe14d], { n: 1, speed: 2, up: 4, size: 0.25, g: 5 }); }
    else { r.position.set(pouch.x - 3 * (1 - k), (pouch.y - s * 0.95) * k + Math.sin(k * Math.PI) * 2.5, pouch.z - 0.2 * k); r.rotation.set(-p2 * 0.5, Math.PI - ax * p2 * 0.5, 0); } ammo.update(dt);
  }
  const show = ammo && pull > 0.2 && !demo; if (show) velocity(VEL); dotList.forEach((o, i) => { const t = (i + 1) * 0.085; o.visible = !!show; if (show) { o.position.set(pouch.x + VEL.x * t, pouch.y + VEL.y * t - 0.5 * G * t * t, pouch.z + VEL.z * t); o.scale.setScalar(1.25 - i * 0.05); if (o.position.y < 0.2) o.visible = false; } }); dots.sync(() => true);
  bands.forEach((m, i) => { const s = i ? 1 : -1, end = ammo && ready > 0.9 && fallen <= 0 ? V.set(pouch.x + s * ammo.size * 0.55, pouch.y, pouch.z + 0.2) : V.set(0, SLING.y - 0.1, SLING.z + 0.2); dir.subVectors(end, m.position); const l = dir.length(); m.scale.set(1 - p2 * 0.35, l, 1 - p2 * 0.35); m.quaternion.setFromUnitVectors(UP, dir.divideScalar(l || 1)); });
  line.forEach((a, i) => { const tx = -3.4 - i * 2.3, p = a.root.position, far = Math.abs(p.x - tx) > 0.1; p.x = damp(p.x, tx, 4, dt); p.z = 7; p.y = far ? Math.abs(Math.sin(g.t * 11 + i)) * 0.5 : Math.abs(Math.sin(g.t * 3 + i * 1.3)) * 0.12; a.root.rotation.set(0, 2.4, 0); if (pull > 0.5) a.cheer = 1; a.update(dt); });

  physics.step(1 / 60, dt, 3);
  for (let i = 0; i < blocks.length; i++) {
    const k = blocks[i]; if (k.gone) continue; k.m.position.copy(k.b.interpolatedPosition); k.m.quaternion.copy(k.b.interpolatedQuaternion);
    if (state === 'clear') { k.m.scale.setScalar(Math.max(0.001, k.m.scale.x - dt * 1.8 * (sinceClear > 1.1 ? 1 : 0))); continue; }
    k.in -= dt; k.m.scale.setScalar(k.in > 0 ? 0.001 : damp(k.m.scale.x, 1, 12, dt)); if (k.float && !k.down) { k.b.position.set(k.bx + Math.sin(g.t * 0.8 + k.p) * 4, k.from.y + Math.sin(g.t * 1.7) * 0.8, k.from.z); k.b.velocity.setZero(); k.m.position.copy(k.b.position); k.m.rotation.set(0, 0, Math.sin(g.t * 2) * 0.12); if (shots.some((s) => s.b.position.distanceTo(k.b.position) < s.a.size + 1.6)) k.down = k.burst = true; }
    if (k.gob && !k.down) { if (k.b.sleepState === 2) k.m.scale.y = k.m.scale.x * (1 + Math.sin(g.t * 6 + k.p) * 0.06); if (k.b.position.distanceTo(k.from) > 1.3 && !k.float) { k.down = k.burst = true; } }
    if (k.burst && !k.gone) { k.gone = true; k.m.visible = false; const p = k.b.position; if (k.tnt) { drop(k.b); boom(p, 5); } else if (k.ice) { sfx.zap(); bits.burst(p, [0xbfeaff, 0xffffff], { n: 12, speed: 6, up: 7, size: 0.4 }); drop(k.b); } else { bad--; total++; sfx.pop(total); sfx.giggle(); bits.burst(p, [0x7dd13f, 0xffe14d, 0xffffff], { n: 20, speed: 7, up: 9, size: 0.35 }); bits.puff(p, 0xffffff, { n: 8, speed: 3, size: 0.6 }); if (g.playing) g.pop(pick(['💫', 'BONK!', '😵', 'POOF!']), V.copy(p)); drop(k.b); line.forEach((a) => { a.cheer = 1; }); } }
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.t += dt; s.b.wakeUp(); if (wind && !s.hit) s.b.velocity.x += wind * dt; s.m.position.copy(s.b.interpolatedPosition); s.m.quaternion.copy(s.b.interpolatedQuaternion); if (s.grow) { s.a.root.scale.setScalar(damp(s.a.root.scale.x, s.a.size, 14, dt)); s.a.root.position.y = -s.a.root.scale.x; } s.a.update(dt); if (s.t < 0.9 && Math.random() < 0.3) bits.puff(s.m.position, 0xffffff, { n: 1, size: 0.25 }); if (s.fire && s.t < 2) bits.puff(s.m.position, pick([0xff6a1f, 0xffc93d]), { n: 1, speed: 1, size: 0.5, life: 0.4 });
    if (s.t > 3 || s.dead) { s.m.scale.multiplyScalar(1 - dt * 6); if (s.t > 3.6 || s.dead) { bits.puff(s.b.position, 0xffffff, { n: 8, size: 0.6 }); sfx.pop(); drop(s.b); props.remove(s.m); shots.splice(i, 1); } }
  }
  if (g.playing && state === 'play' && g.idle < 7) { // they throw pies: tap one to stop it
    pieT -= dt; const who = blocks.filter((k) => k.gob && !k.down); if (pieT < 0 && who.length && ammo) { pieT = rand(7, 11); const k = pick(who), m = put(props, pieGeo, vcMat); m.scale.setScalar(1.4); pies.push({ m, t: 0, from: k.b.position.clone() }); cheeky(); g.pop('🥧', V.copy(k.b.position)); }
  }
  for (let i = pies.length - 1; i >= 0; i--) { const q = pies[i]; q.t += dt / 2.1; const k = q.t; q.m.position.set(lerp(q.from.x, SLING.x, k), lerp(q.from.y, SLING.y, k) + Math.sin(k * Math.PI) * 6, lerp(q.from.z, SLING.z + 0.6, k)); q.m.rotation.x += dt * 7; V.copy(q.m.position).project(g.camera); if (shots.some((s) => s.b.position.distanceTo(q.m.position) < 2.4)) { sfx.squish(); bits.puff(q.m.position, 0xffffff, { n: 12, speed: 5, size: 0.6 }); g.pop('👍', q.m.position); props.remove(q.m); pies.splice(i, 1); } else if (k >= 1) { props.remove(q.m); pies.splice(i, 1); trip(); } }

  if (state === 'play' && g.state !== 'won') {
    if (bad <= 0) { state = 'clear'; sinceClear = 0; if (g.playing) { g.progress((level + 1) / ROUNDS); sfx.jingle(); g.confetti(70); g.pop('⭐', V.set(0, 6, -10)); } }
    else if (fired >= SHOTS && !shots.length && !pies.length) { state = 'clear'; sinceClear = 0; blocks.forEach((k) => { if (k.gob && !k.down) { k.b.wakeUp(); if (!k.float) k.b.velocity.y = 7; } }); cheeky(); g.later(0.5, cheeky); g.oops('😝', V.set(0, 5, -10), 0.4); g.progress((level + 1) / ROUNDS); } // out of critters: they laugh and get away
  }
  if (state === 'clear') { sinceClear += dt; if (sinceClear > 1.9 && !shots.length) { if (g.playing && level === ROUNDS - 1) { state = 'done'; g.win(g.stars(1, 4)); line.forEach((a) => { a.mood = 1; }); } else { level = (level + 1) % ROUNDS; build(level); if (!ammo) load(); } } }
  if (g.playing) g.button('swap', '🔄', !!ammo && ready >= 1); tumbler.update(dt); bits.update(dt); clouds.position.x = Math.sin(g.t * 0.05) * 12 + (wind ? wind * 2 : 0); g.look(-ax * p2 * 0.8, 7.6 + p2 * 0.8, 22.5 + p2 * 1.6, ax * p2 * 1.5, 3 - p2 * 0.5, -5, 5, dt);
};
const AIM = { x: 0, y: 0 }, grab = { x: 0, y: 0 };
g.start();
