// Messy animals hop into the tub. Hold the button and the elephant hoses them clean; then they shake,
// get a silly hat and join the party at the back.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeAnimal, makeHat, ANIMALS } from '../../shared/animals.js';
import { GEO, blob, join, vcMat, scatter, ground, shadow, clearGroup, put } from '../../shared/scenery.js';
import { cylY, paint, round } from '../../shared/geo.js';
import { noise } from '../../shared/synth.js';
import { clamp, damp, rand, pick, shuffle } from '../../shared/math.js';

const MANY = 6, SIZE = 2.1, MUD = 26; // blobs on the head, and again on the body
const GOO = [[0x7a4a28, 0x94602f], [0xff4f9a, 0xff86bd], [0x5bc236, 0x8fe05c], [0x7b4dff, 0xa585ff], [0xffa51f, 0xffc95c], [0x2f9bff, 0x7cc4ff]];
const HATS = ['party', 'crown', 'cap', 'top', 'flower'];
const g = createGame({ id: 'muddy-zoo', title: 'Muddy Zoo', sky: ['#8f7bff', '#ffe1f3'], fov: 40, far: 120, fog: [50, 115], buttons: [{ key: 'wash', icon: '💦', color: '#2f9bff' }], music: { bpm: 104, root: 330 } });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 150, puffs: 60 }), water = makeBits(scene, { chips: 4, puffs: 110 });

ground(scene, 0xa6e87a);
const tiles = new THREE.Mesh(new THREE.CircleGeometry(8.5, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffd9ec })); tiles.position.y = 0.03; scene.add(tiles);
scatter(scene, GEO.tree(), 22, () => ({ x: rand(-34, 34), z: -rand(16, 34), s: rand(1.4, 2.4) })); scatter(scene, GEO.bush(), 26, (i) => ({ x: (i % 2 ? 1 : -1) * rand(9, 24), z: -rand(1, 16), s: rand(1, 1.6) }));
scatter(scene, GEO.hill(), 7, (i) => ({ x: i * 18 - 54, y: -3, z: -52, s: rand(11, 17), sx: 1.5, color: pick([0x8fdba0, 0xa3e5ae, 0x7fd0b0]) })); const clouds = scatter(scene, GEO.cloud(), 7, (i) => ({ x: i * 13 - 40, y: rand(13, 20), z: -46, s: rand(1.4, 2.3), ry: 0 }));
// tub with feet, and a string of flags
put(scene, join([(() => { const c = new THREE.CylinderGeometry(3, 2.5, 1.35, 28, 1, true); c.translate(0, 0.85, 0); return paint(c, 0xffffff); })(), paint(new THREE.TorusGeometry(3, 0.17, 8, 32).rotateX(Math.PI / 2).translate(0, 1.52, 0), 0xff7ab8), ...[[-1.8, 1.4], [1.8, 1.4], [-1.8, -1.4], [1.8, -1.4]].map(([x, z]) => blob(x, 0.2, z, 0.32, 0.3, 0.32, 0xffd23f, 2)), ...[-1, 0, 1].map((i) => blob(i * 1.3, 0.85, 2.78 - Math.abs(i) * 0.3, 0.26, 0.26, 0.1, 0x6fd3ff, 2))]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
const bath = new THREE.Mesh(new THREE.CircleGeometry(2.88, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6fd3ff })); bath.position.y = 1.2; scene.add(bath);
scatter(scene, join([blob(0, 0, 0, 1, 1, 1, 0xffffff, 1)]), 34, (i) => { const a = (i / 34) * 6.28; return { x: Math.cos(a) * 2.6, y: 1.25, z: Math.sin(a) * 2.6, s: rand(0.18, 0.42) }; });
scatter(scene, (() => { const c = new THREE.ConeGeometry(0.42, 0.8, 3); c.rotateX(Math.PI); c.scale(1, 1, 0.2); return paint(c, 0xffffff); })(), 23, (i) => { const k = i / 22; return { x: -11 + k * 22, y: 8.6 - Math.sin(k * Math.PI) * 1.5, z: -6.5, ry: 0, color: [0xff5f8f, 0xffd23f, 0x4cd97b, 0x45b8ff][i % 4] }; });
for (const s of [-1, 1]) put(scene, join([cylY(0.13, 0.16, 9, 8, 0, 4.5, 0, 0xffffff), blob(0, 9.1, 0, 0.3, 0.3, 0.3, 0xffd23f, 2)]), vcMat, s * 11.2, 0, -6.5);

const seat = (i) => [[3.9, 6.2, 8.4, -3.5, -1.2, 1.2][i], [-3.6, -2.6, -3.8, -5.2, -5.8, -5.8][i], [0, 0, 0, 0.9, 1.5, 1.5][i]]; // the back row stands on a step, so nobody hides behind the elephant or the tub

// the helper with the hose-trunk
for (let i = 0; i < 6; i++) { const [sx, sz, sy] = seat(i); if (sy) put(scene, join([cylY(1.15, 1.25, sy, 14, 0, sy / 2, 0, [0xffd23f, 0x6fd3ff, 0xff7ab8][i % 3])]), vcMat, sx, 0, sz); }
const helper = makeAnimal('elephant', 1.75); helper.root.position.set(-5.4, 0, 2.2); helper.root.rotation.y = 1.15; scene.add(helper.root); const cap = makeHat('cap'); cap.position.y = 0.5; helper.head.add(cap);
for (const [x, z, s] of [[-5.4, 2.2, 5], [0, 0, 8]]) { const d = shadow(s); d.position.set(x, 0.06, z); scene.add(d); }

const props = new THREE.Group(); scene.add(props);
const mudGeo = round(1), O = new THREE.Object3D(), P = new THREE.Vector3(), A = new THREE.Vector3(0, 4, 1), MOUTH = new THREE.Vector3(), BEST = new THREE.Vector3(), C = new THREE.Color();
let pet, stage, st, done, order, party, sprayT, tickle;

const mudMeshes = [0, 1].map(() => new THREE.InstancedMesh(mudGeo, new THREE.MeshLambertMaterial(), MUD)); // reused by every animal
function muddy(m, parent, centre, radius, colors) {
  const spots = [];
  for (let i = 0; i < MUD; i++) { // even spiral over the side we can see
    const y = 1 - (i / (MUD - 1)) * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, x = Math.cos(a) * r, z = Math.abs(Math.sin(a) * r) * 0.95 + 0.05;
    spots.push({ x: centre[0] + x * radius[0], y: centre[1] + y * radius[1], z: centre[2] + z * radius[2], s: rand(0.17, 0.27), left: 1 }); m.setColorAt(i, C.set(pick(colors)));
  }
  m.instanceColor.needsUpdate = true; m.frustumCulled = false; parent.add(m); return { m, spots, parent };
}
function drawMud(d) { d.spots.forEach((s, i) => { O.position.set(s.x, s.y, s.z); O.scale.setScalar(Math.max(0.0001, s.s * s.left)); O.updateMatrix(); d.m.setMatrixAt(i, O.matrix); }); d.m.instanceMatrix.needsUpdate = true; }
function nextPet() {
  const kind = order[done % order.length], colors = GOO[done % GOO.length]; pet = makeAnimal(kind, SIZE); pet.colors = colors;
  pet.mud = [muddy(mudMeshes[0], pet.head, [0, 0, 0], [0.7, 0.66, 0.68], colors), muddy(mudMeshes[1], pet.body, [0, 0.66, 0], [0.54, 0.5, 0.48], colors)]; pet.mud.forEach(drawMud);
  pet.total = MUD * 2; pet.root.position.set(12, 0, 0); props.add(pet.root); stage = 'enter'; st = 0; tickle = 0;
}
g.reset = () => { clearGroup(props); party = []; done = 0; order = shuffle(ANIMALS.filter((k) => k !== 'elephant')); sprayT = 0; nextPet(); g.count('🛁', 0); g.progress(0, '🫧'); g.look(0, 5.6, 18.5, 0, 3.7, 0, 5, 0, true); };

function spray(dt) {
  // aim at the nearest mess, so every squirt does something; between animals just splash the tub
  const washing = stage === 'dirty'; let bd = 1e9; if (washing) BEST.copy(pet.root.position).setY(3); else BEST.set(Math.sin(g.t * 4) * 1.6, clamp(pet.root.position.y + 2, 2.2, 5), 0.6);
  if (washing) for (const d of pet.mud) { d.parent.updateWorldMatrix(true, false); for (const s of d.spots) { if (s.left <= 0) continue; P.set(s.x, s.y, s.z).applyMatrix4(d.parent.matrixWorld); const q = P.distanceToSquared(A) + s.y * 0.5; if (q < bd) { bd = q; BEST.copy(P); } } }
  A.set(damp(A.x, BEST.x, 11, dt), damp(A.y, BEST.y, 11, dt), damp(A.z, BEST.z, 11, dt)); helper.head.localToWorld(MOUTH.set(0, -0.55, 0.95));
  sprayT += dt;
  while (sprayT > 0.012) { sprayT -= 0.012; const T = 0.3; water.puff(MOUTH, pick([0x7fdcff, 0x4cc3ff, 0xd8f5ff]), { n: 1, speed: 0.5, up: 0.3, size: 0.17, life: 0.34, grow: 0.8, vx: (A.x - MOUTH.x) / T, vz: (A.z - MOUTH.z) / T, g: -2 * ((A.y - MOUTH.y) / (T * T)) }); }
  if (g.t - (spray.at || 0) > 0.09) { spray.at = g.t; noise({ d: 0.16, v: 0.09, f: rand(2200, 3200), q: 0.6 }); }
  if (!washing) { if (Math.random() < dt * 8) bits.puff(A, 0xffffff, { n: 1, size: 0.25, up: 3, life: 1.2, grow: 0.5 }); return; }
  for (const d of pet.mud) for (const s of d.spots) {
    if (s.left <= 0) continue; P.set(s.x, s.y, s.z).applyMatrix4(d.parent.matrixWorld); if (P.distanceTo(A) > 0.75) continue;
    s.left -= dt * 5; if (s.left <= 0) { s.left = 0; pet.total--; bits.burst(P, pet.colors, { n: 4, speed: 3.5, up: 5, size: 0.28, vz: 2 }); if (pet.total % 3 === 0) sfx.squish(); else sfx.pop(MUD * 2 - pet.total); if (Math.random() < 0.3) bits.puff(P, 0xffffff, { n: 2, size: 0.22, up: 3, life: 1.2, grow: 0.5 }); }
  }
  pet.mud.forEach(drawMud); tickle = 1; if (Math.random() < dt * 0.9) { sfx.giggle(); pet.cheer = 1; }
}

g.update = (dt) => {
  st += dt; const r = pet.root, p = r.position, on = g.held.wash || ((g.state === 'title' || g.idle > 6) && stage === 'dirty'); let spraying = false;
  if (stage !== 'dirty' && g.held.wash) { spraying = true; spray(dt); } // the button always does something
  if (stage === 'enter') { // hop, hop, splash
    const k = clamp(st / 1.1, 0, 1); p.set(12 * (1 - k), Math.abs(Math.sin(k * Math.PI * 3)) * 2.4 + 0.75 * clamp((k - 0.62) / 0.2, 0, 1), 0); r.rotation.y = -0.9 * (1 - k); if (Math.floor(k * 3) !== Math.floor(((st - dt) / 1.1) * 3) && g.playing) sfx.boing();
    if (k >= 1) { stage = 'dirty'; st = 0; p.y = 0.75; sfx.splash(); g.shake(0.3); water.puff({ x: 0, y: 1.4, z: 1 }, 0xbfeeff, { n: 24, speed: 5, up: 9, size: 0.4, g: 20, grow: 0.2, floor: -1 }); }
  } else if (stage === 'dirty') {
    if (on) { spraying = true; spray(dt); }
    r.rotation.z = Math.sin(g.t * 21) * 0.06 * tickle; r.rotation.y = Math.sin(g.t * 1.3) * 0.16; r.scale.y = SIZE * (1 + Math.sin(g.t * 17) * 0.03 * tickle);
    if (pet.total <= 0) { stage = 'shake'; st = 0; pet.mud.forEach((d) => { d.parent.remove(d.m); }); sfx.whoosh(); }
  } else if (stage === 'shake') { // like a wet dog
    r.rotation.y = Math.sin(st * 38) * 0.55; pet.head.rotation.y = -Math.sin(st * 38 + 1) * 0.5; water.puff({ x: rand(-1, 1), y: rand(2.5, 5), z: 0.5 }, 0xbfeeff, { n: 2, speed: 9, up: 5, size: 0.17, g: 18, grow: 0.1, floor: -1 });
    if (st > 0.85) { stage = 'hat'; st = 0; r.rotation.y = 0; pet.head.rotation.y = 0; pet.hat = makeHat(HATS[done % HATS.length]); pet.head.add(pet.hat); }
  } else if (stage === 'hat') {
    const k = clamp(st / 0.45, 0, 1), y = { bunny: 0.52, frog: 0.62 }[pet.kind] ?? 0.55; pet.hat.position.y = y + (1 - k * k) * 3.2; pet.hat.rotation.y = (1 - k) * 6;
    if (k >= 1 && !pet.hatOn) { pet.hatOn = true; pet.mood = 1; sfx.boing(); sfx.coin(6); bits.burst({ x: 0, y: 5.6, z: 0.5 }, [0xffd23f, 0xff7ab8, 0x6fd3ff, 0xffffff], { n: 30, speed: 7, up: 8, size: 0.25 }); done++; if (g.playing) { g.count('🛁', done); g.progress(done / MANY); g.pop(pick(['✨', '😍', '🥰', '🤩']), { x: 3.4, y: 5.2, z: 0 }); if (done === MANY) g.slowmo(0.5, 0.5); } }
    r.scale.y = SIZE * (pet.hatOn ? 1 + Math.sin(st * 20) * 0.1 * Math.max(0, 1 - (st - 0.45) * 1.6) : 1); if (st > 1.15) { stage = 'leave'; st = 0; }
  } else if (stage === 'leave') { // hop to the party row
    const k = clamp(st / 0.9, 0, 1), [sx, sz, sy] = seat((done - 1) % MANY); p.set(sx * k, 0.75 * (1 - k) + sy * k + Math.abs(Math.sin(k * Math.PI * 2)) * 2.6, sz * k); r.scale.setScalar(SIZE + (1.35 - SIZE) * k); r.rotation.y = 0;
    if (k >= 1) { pet.seat = sy; pet.since = 0; party.push(pet); sfx.tap(); if (g.playing && done >= MANY) { stage = 'end'; g.win(); } else { if (party.length >= MANY) { party.forEach((q) => props.remove(q.root)); party = []; } nextPet(); } }
  }
  party.forEach((q, i) => { q.update(dt); q.since = Math.min(1, q.since + dt); q.root.position.y = q.seat + q.since * Math.abs(Math.sin(g.t * (g.state === 'won' ? 7 : 4) + i * 0.9)) * (g.state === 'won' ? 1.1 : 0.35); if (g.state === 'won') { q.root.rotation.y = Math.sin(g.t * 3 + i) * 0.6; q.cheer = 1; } });
  if (!party.includes(pet)) pet.update(dt);
  tickle = damp(tickle, 0, 6, dt); helper.mood = g.state === 'won' ? 1 : 0; helper.update(dt); helper.body.rotation.x = damp(helper.body.rotation.x, spraying ? 0.12 : 0, 8, dt); helper.root.position.y = spraying ? Math.abs(Math.sin(g.t * 22)) * 0.06 : 0;
  bath.position.y = 1.2 + Math.sin(g.t * 3) * 0.03; bits.update(dt); water.update(dt); clouds.position.x = Math.sin(g.t * 0.08) * 6;
  g.look(Math.sin(g.t * 0.3) * 0.5, 5.6, g.state === 'won' ? 15.5 : 18.5, 0, 3.7, g.state === 'won' ? -4 : 0, 3, dt);
};
g.start();
