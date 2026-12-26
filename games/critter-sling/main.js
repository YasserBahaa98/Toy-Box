// Hold to pull the sling back, let go to fling an animal at the towers. It always aims at something still standing.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeAnimal, ANIMALS } from '../../shared/animals.js';
import { GEO, blob, join, vcMat, scatter, ground, clearGroup, put } from '../../shared/scenery.js';
import { cylY, paint, bx } from '../../shared/geo.js';
import { clamp, damp, rand, pick, shuffle } from '../../shared/math.js';

const G = 16, ROUNDS = 7, SLING = new THREE.Vector3(0, 3.3, 9);
const g = createGame({ id: 'critter-sling', title: 'Critter Sling', sky: ['#48b4ff', '#fff3cf'], fov: 46, far: 200, fog: [80, 190], buttons: [{ key: 'pull', icon: '🎯', color: '#ff9f1c' }], music: { bpm: 108, root: 262 } });
const { scene, sfx } = g, bits = makeBits(scene);

ground(scene, 0x8fdc6a);
const sand = new THREE.Mesh(new THREE.CircleGeometry(17, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xf3d79a })); sand.position.set(0, 0.03, -13); sand.scale.z = 0.62; scene.add(sand);
scatter(scene, GEO.tree(), 34, (i) => ({ x: rand(-55, 55), z: -rand(30, 60), s: rand(1.6, 2.8) })); scatter(scene, GEO.pine(), 30, () => ({ x: rand(-70, 70), z: -rand(38, 75), s: rand(2, 3.6) }));
scatter(scene, GEO.bush(), 26, (i) => ({ x: (i % 2 ? 1 : -1) * rand(11, 26), z: rand(-24, 4), s: rand(0.9, 1.7) })); scatter(scene, GEO.rock(), 12, (i) => ({ x: (i % 2 ? 1 : -1) * rand(13, 28), z: rand(-24, 2), s: rand(0.8, 1.6) }));
scatter(scene, GEO.hill(), 9, (i) => ({ x: i * 26 - 104, y: -4, z: -100, s: rand(16, 26), sx: 1.5, color: pick([0x74cfa0, 0x8adbb0, 0x68c4b4]) }));
const clouds = scatter(scene, GEO.cloud(), 9, (i) => ({ x: i * 20 - 80, y: rand(24, 36), z: -90, s: rand(2.4, 4), ry: 0 }));

// ---------------------------------------------------------------- the sling
const TIP = 1.35;
put(scene, join([cylY(0.34, 0.45, 2.4, 10, 0, 1.2, 0, 0x9a5b34), ...[-1, 1].map((s) => { const c = new THREE.CylinderGeometry(0.24, 0.32, 1.9, 9); c.rotateZ(-s * 0.72); c.translate(s * 0.68, 2.85, 0); return paint(c, 0xb06c3f); }), ...[-1, 1].map((s) => blob(s * TIP, 3.55, 0, 0.32, 0.32, 0.32, 0xff5a4d, 2))]), vcMat, 0, 0, SLING.z);
const bandGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 7).translate(0, 0.5, 0), bandMat = new THREE.MeshLambertMaterial({ color: 0x5b3a6b });
const bands = [-1, 1].map((s) => { const m = new THREE.Mesh(bandGeo, bandMat); m.position.set(s * TIP, 3.5, SLING.z); scene.add(m); return m; });
const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), pouch = new THREE.Vector3(), V = new THREE.Vector3();

// ---------------------------------------------------------------- physics (cannon-es): only this game needs real stacking
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0), allowSleep: true }); world.solver.iterations = 9; world.broadphase = new CANNON.SAPBroadphase(world);
world.defaultContactMaterial.friction = 0.45; world.defaultContactMaterial.restitution = 0.12;
const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() }); floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); world.addBody(floor);
const COLORS = [0xff5a5f, 0xffb52e, 0x4cd97b, 0x45b8ff, 0xa66bff, 0xff7ad1], mats = COLORS.map((color) => new THREE.MeshLambertMaterial({ color }));
const geos = new Map(); const boxGeo = (w, h, d) => { const k = `${w},${h},${d}`; if (!geos.has(k)) geos.set(k, join([bx(w * 0.98, h * 0.98, d * 0.98, 0, 0, 0, 0xffffff), bx(w * 0.62, h * 0.62, d * 1.01, 0, 0, 0, 0xffffff)])); return geos.get(k); };
const melonGeo = join([blob(0, 0, 0, 0.72, 0.72, 0.72, 0x2fa84f, 3), ...[0, 1, 2].map((i) => paint(new THREE.TorusGeometry(0.7, 0.06, 5, 18).rotateY(i * 1.047), 0x9be36b))]);
const props = new THREE.Group(); scene.add(props);
let blocks = [], shots = [], line = [], level, state, power, ready, ammo, count, knocked, sinceClear, tries, lastKnock = 0;

function box(x, y, z, w = 1.5, h = 1.5, d = 1.5) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mats[blocks.length % 6]); props.add(m);
  const b = new CANNON.Body({ mass: w * h * d * 0.35, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), position: new CANNON.Vec3(x, y, z), sleepSpeedLimit: 0.35, sleepTimeLimit: 0.3, linearDamping: 0.05, angularDamping: 0.1 });
  add(b, m, COLORS[blocks.length % 6]);
}
function melon(x, y, z) {
  const b = new CANNON.Body({ mass: 0.7, shape: new CANNON.Sphere(0.72), position: new CANNON.Vec3(x, y + 0.72, z), sleepSpeedLimit: 0.35, sleepTimeLimit: 0.3, angularDamping: 0.6, linearDamping: 0.1 }), m = new THREE.Mesh(melonGeo, vcMat); props.add(m); add(b, m, 0xff4d5e); blocks.at(-1).melon = true;
}
const drop = (b) => { world.removeBody(b); for (const k of blocks) if (!k.down && k.b.position.distanceTo(b.position) < 5) k.b.wakeUp(); }; // or what rested on it hangs in the air
function add(b, m, color) { b.interpolatedPosition.copy(b.position); world.addBody(b); b.sleep(); blocks.push({ b, m, color, from: b.position.clone(), down: false, in: blocks.length * 0.018 }); b.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 3 && g.t - lastKnock > 0.06) { lastKnock = g.t; sfx.knock(); } }); }
const LEVELS = [
  () => { for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) box((i - (3 - r) / 2) * 1.55, 0.75 + r * 1.5, -12); melon(0, 6, -12); },
  () => { for (const s of [-1, 1]) { for (let r = 0; r < 5; r++) box(s * 3.4, 0.75 + r * 1.5, -12); melon(s * 3.4, 7.5, -12); } box(0, 0.75, -12); box(0, 2.25, -12); melon(0, 3, -12); },
  () => { for (const z of [-11, -13.5]) for (const x of [-4, -1.35, 1.35, 4]) box(x, 1.5, z, 1, 3, 1); for (const x of [-2.7, 2.7]) box(x, 3.25, -12.25, 4.6, 0.5, 3.8); for (const x of [-3.6, -1.9, 1.9, 3.6]) box(x, 4.25, -12.25); melon(0, 0, -12.25); melon(-3.6, 5, -12.25); melon(3.6, 5, -12.25); },
  () => { for (let k = 0; k < 3; k++) for (let r = 0; r < 3; r++) { const x = (k - 1) * 4.6; box(x - 1.1, 1.0 + r * 2.5, -12, 0.7, 2, 1.7); box(x + 1.1, 1.0 + r * 2.5, -12, 0.7, 2, 1.7); box(x, 2.25 + r * 2.5, -12, 3.3, 0.5, 1.9); if (r === 2) melon(x, 7.5, -12); } },
  () => { for (let r = 0; r < 7; r++) { const w = r % 2 ? 1 : 3; for (let i = 0; i < w; i++) box((i - (w - 1) / 2) * 2, 0.5 + r, -12, w === 1 ? 5.6 : 1.4, 1, 2); } melon(0, 7, -12); melon(-2, 7, -12); melon(2, 7, -12); },
  () => { for (const s of [-1, 0, 1]) { box(s * 5, 1, -12 + s, 2, 2, 2); box(s * 5, 3, -12 + s, 2, 2, 2); box(s * 5, 4.25, -12 + s, 3.4, 0.5, 3); melon(s * 5 - 0.8, 4.5, -12 + s); melon(s * 5 + 0.8, 4.5, -12 + s); } },
  () => { for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) box((i - 2.5) * 1.55 + (r % 2 ? 0.2 : -0.2), 0.75 + r * 1.5, -12); },
];
const GONE = [];
function build(n) {
  for (const k of blocks) { world.removeBody(k.b); props.remove(k.m); } blocks = [];
  LEVELS[n](); state = 'play'; count = blocks.length; knocked = 0; sinceClear = 0; tries = 0;
}

// ---------------------------------------------------------------- animals waiting their turn
function load() {
  const a = line.shift(); ammo = a; tries++; const big = tries % 3 === 0; ammo.big = big; ammo.size = big ? 1.5 : 0.8;
  if (big && g.playing) { sfx.grow(); g.pop('💪', SLING); }
  const next = makeAnimal(pick(ANIMALS.filter((k) => !line.some((l) => l.kind === k))), 1.15); next.root.position.set(-13, 0, 7); props.add(next.root); line.push(next); ready = 0; power = 0; full = 0;
}
g.reset = () => {
  clearGroup(props); for (const k of [...blocks, ...shots]) world.removeBody(k.b); blocks = []; shots = []; level = 0; power = 0;
  line = shuffle(ANIMALS).slice(0, 4).map((k, i) => { const a = makeAnimal(k, 1.15); a.root.position.set(-3 - i * 2.4, 0, 7); props.add(a.root); return a; });
  if (ammo) scene.remove(ammo.root);
  build(0); load(); g.count('💥', (total = 0)); g.progress(0, '⭐'); g.look(0, 7.6, 22.5, 0, 3, -5, 5, 0, true);
};
let total = 0, full = 0;

g.release = () => { if (ammo && ready >= 1 && power > 0.03) fire(); };
function fire() {
  const p = clamp(power, 0.25, 1), up = blocks.filter((k) => !k.down), t = up.length ? pick(up.sort((a, b) => b.b.position.y - a.b.position.y).slice(0, 5)).b.position : { x: 0, y: 3, z: -12 };
  const ty = t.y * rand(0.45, 0.8), speed = 20 + p * 15, dx = t.x - pouch.x, dz = t.z - pouch.z, time = Math.hypot(dx, dz) / speed, r = ammo.size;
  const b = new CANNON.Body({ mass: ammo.big ? 26 : 7, shape: new CANNON.Sphere(r), position: new CANNON.Vec3(pouch.x, pouch.y, pouch.z), angularDamping: 0.3, linearDamping: 0.05 });
  b.velocity.set(dx / time, (ty - pouch.y) / time + 0.5 * G * time, dz / time); b.angularVelocity.set(-9, rand(-2, 2), rand(-2, 2)); b.interpolatedPosition.copy(b.position); world.addBody(b);
  const pivot = new THREE.Group(); ammo.root.position.set(0, -ammo.size, 0); ammo.root.rotation.set(0, Math.PI, 0); pivot.add(ammo.root); props.add(pivot);
  shots.push({ b, m: pivot, a: ammo, t: 0, hit: false }); ammo.mood = 1; ammo.root.scale.setScalar(ammo.size); sfx.whoosh(); sfx.whee(); bits.puff(pouch, 0xffffff, { n: 6 });
  b.addEventListener('collide', (e) => { const s = shots.find((k) => k.b === b); if (s && !s.hit && e.body !== floor) { s.hit = true; sfx.crash(1.4); g.shake(s.a.big ? 0.9 : 0.5); g.slowmo(0.35, 0.35); bits.burst(b.position, COLORS, { n: 20, speed: 8, up: 8, size: 0.35 }); g.pop(pick(['💥', 'BONK!', '😆', 'WHEE!']), V.copy(b.position)); } });
  ammo = null; power = 0; g.later(0.9, load);
}

g.update = (dt) => {
  const demo = g.state === 'title', auto = demo || g.idle > 8;
  if (ammo) {
    ready = Math.min(1, ready + dt * 2.4); ammo.root.parent !== scene && scene.add(ammo.root);
    const pull = g.held.pull || (auto && g.state !== 'won'); if (ready >= 1 && pull) { if (!power) sfx.tap(); power = Math.min(1, power + dt / 0.9); } 
    if (power >= 1 && (full += dt) > (auto && !g.held.pull ? 0 : 0.7)) fire(); // held too long: off it goes, so a resting thumb never stops the game
  }
  const pull = power * power * (3 - 2 * power);
  pouch.set(SLING.x + (power >= 1 ? rand(-0.05, 0.05) : 0), SLING.y - pull * 0.5, SLING.z + 0.2 + pull * 2.8);
  if (ammo) { // hop in, then sit in the pouch
    const s = ammo.size, k = ready, hop = Math.sin(k * Math.PI) * 2.5, sx = -3 * (1 - k); ammo.root.scale.setScalar(damp(ammo.root.scale.x, s, 9, dt)); ammo.root.scale.y *= 1 - pull * 0.16;
    ammo.root.position.set(pouch.x + sx, (pouch.y - s * 0.95) * k + hop, pouch.z - 0.2 * k); ammo.root.rotation.set(-pull * 0.5, Math.PI, 0); if (pull > 0.4) ammo.cheer = 0.8; ammo.update(dt);
  }
  bands.forEach((m, i) => { const s = i ? 1 : -1, end = ammo && ready > 0.9 ? V.set(pouch.x + s * ammo.size * 0.55, pouch.y, pouch.z + 0.2) : V.set(0, SLING.y - 0.1, SLING.z + 0.2); dir.subVectors(end, m.position); const l = dir.length(); m.scale.set(1 - pull * 0.35, l, 1 - pull * 0.35); m.quaternion.setFromUnitVectors(UP, dir.divideScalar(l || 1)); });
  line.forEach((a, i) => { const tx = -3.4 - i * 2.3, p = a.root.position, far = Math.abs(p.x - tx) > 0.1; p.x = damp(p.x, tx, 4, dt); p.y = far ? Math.abs(Math.sin(g.t * 11 + i)) * 0.5 : Math.abs(Math.sin(g.t * 3 + i * 1.3)) * 0.12; a.root.rotation.y = 2.4; if (pull > 0.5) a.cheer = 1; a.update(dt); });

  world.step(1 / 60, dt, 3);
  let fresh = 0; const gone = GONE;
  for (const k of blocks) {
    k.m.position.copy(k.b.interpolatedPosition); k.m.quaternion.copy(k.b.interpolatedQuaternion);
    if (state === 'clear') { k.m.scale.setScalar(Math.max(0.001, k.m.scale.x - dt * 1.8 * (sinceClear > 1.1 ? 1 : 0))); continue; }
    k.in -= dt; k.m.scale.setScalar(k.in > 0 ? 0.001 : damp(k.m.scale.x, 1, 12, dt));
    if (!k.down && k.b.position.distanceTo(k.from) > 0.8) { k.down = true; knocked++; fresh++; if (k.melon) { sfx.squish(); bits.burst(k.b.position, [0xff4d5e, 0xff8088, 0x2fa84f], { n: 16, speed: 6, up: 8, size: 0.35 }); k.m.visible = false; gone.push(k.b); } }
  }
  while (gone.length) drop(gone.pop());
  if (fresh && g.playing) { total += fresh; g.count('💥', total); line.forEach((a) => { a.cheer = 1; }); }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.t += dt; s.m.position.copy(s.b.interpolatedPosition); s.m.quaternion.copy(s.b.interpolatedQuaternion); s.a.update(dt); if (Math.random() < 0.3 && s.t < 0.8) bits.puff(s.m.position, 0xffffff, { n: 1, size: 0.25 });
    if (s.t > 3.2) { s.m.scale.multiplyScalar(1 - dt * 6); if (s.t > 3.8) { bits.puff(s.b.position, 0xffffff, { n: 8, size: 0.6 }); sfx.pop(); drop(s.b); props.remove(s.m); shots.splice(i, 1); } }
  }
  if (state === 'play' && g.state !== 'won' && (knocked >= count * 0.8 || (tries > 6 && shots.length === 0))) {
    state = 'clear'; sinceClear = 0; if (g.playing) { g.progress((level + 1) / ROUNDS); sfx.jingle(); g.confetti(70); g.pop('⭐', V.set(0, 6, -10)); }
  }
  if (state === 'clear') {
    sinceClear += dt;
    if (sinceClear > 1.9) { if (g.playing && level === ROUNDS - 1) { state = 'done'; g.win(); line.forEach((a) => { a.mood = 1; }); } else { level = (level + 1) % ROUNDS; build(level); } }
  }
  bits.update(dt); clouds.position.x = Math.sin(g.t * 0.05) * 12;
  g.look(pull * 0.8, 7.6 + pull * 0.8, 22.5 + pull * 1.6, 0, 3 - pull * 0.5, -5, 5, dt);
};
g.start();
