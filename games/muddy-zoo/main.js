// A car wash for animals. Every guest has another kind of mess and every mess needs its own tool: 💦 mud and foam, 🧽 goo,
// 🌬️ leaves and wet fur. The wrong tool makes it worse, and a guest who has had enough of it slips and falls in the dirt.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeAnimal, makeHat, ANIMALS } from '../../shared/animals.js';
import { GEO, blob, join, vcMat, scatter, ground, shadow, clearGroup, put } from '../../shared/scenery.js';
import { nextPlace, PLANT } from '../../shared/places.js';
import { bx, cylY, paint, round } from '../../shared/geo.js';
import { noise, tone } from '../../shared/synth.js';
import { clamp, damp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const MANY = 4, SIZE = 2.1, SPOTS = 17, TAU = Math.PI * 2; // blobs on the head, and again on the body
const MESS = { mud: { need: 'hose', c: [0x7a4a28, 0x94602f, 0x6b4020] }, goo: { need: 'sponge', c: [0x5bc236, 0x8fe05c, 0xa6f07a] }, jam: { need: 'sponge', c: [0xff4f9a, 0xff86bd, 0xd93578] }, foam: { need: 'hose', c: [0xffffff, 0xe3f5ff, 0xffeaf6] }, leaf: { need: 'dry', c: [0xff8f2b, 0xffc04a, 0xd9542b] }, soot: { need: 'hose', c: [0x3a3744, 0x55505f] }, glitter: { need: 'dry', c: [0xffe14d, 0xff7ad1, 0x6fd3ff, 0xb48bff] } };
const TOOLS = { hose: '💦', sponge: '🧽', dry: '🌬️' }, HATS = { party: '🥳', crown: '👑', cap: '🧢', top: '🎩', flower: '🌸', helmet: '⛑️' };
const g = createGame({ id: 'muddy-zoo', title: 'Muddy Zoo', drag: true, fov: 40, far: 120, fog: [50, 115], music: { bpm: 104, root: 330 },
  buttons: [{ key: 'hose', icon: '💦', color: '#2f9bff', tap: true, at: 'tool t1' }, { key: 'sponge', icon: '🧽', color: '#ff9f1c', tap: true, at: 'tool t2' }, { key: 'dry', icon: '🌬️', color: '#36c26e', tap: true, at: 'tool t3' }] });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 150, puffs: 60 }), water = makeBits(scene, { chips: 4, puffs: 110 });

// ---------------------------------------------------------------- the wash, somewhere else every time
const land = ground(scene, 0xa6e87a), world = new THREE.Group(), props = new THREE.Group(); scene.add(world, props);
const tileMat = new THREE.MeshLambertMaterial({ color: 0xffd9ec }); put(scene, new THREE.CircleGeometry(8.5, 40).rotateX(-Math.PI / 2), tileMat, 0, 0.03, 0);
const tubMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), hillGeo = GEO.hill();
put(scene, join([(() => { const c = new THREE.CylinderGeometry(3, 2.5, 1.35, 28, 1, true); c.translate(0, 0.85, 0); return paint(c, 0xffffff); })(), paint(new THREE.TorusGeometry(3, 0.17, 8, 32).rotateX(Math.PI / 2).translate(0, 1.52, 0), 0xffd23f), ...[[-1.8, 1.4], [1.8, 1.4], [-1.8, -1.4], [1.8, -1.4]].map(([x, z]) => blob(x, 0.2, z, 0.32, 0.3, 0.32, 0xffd23f, 2)), ...[-1, 0, 1].map((i) => blob(i * 1.3, 0.85, 2.78 - Math.abs(i) * 0.3, 0.26, 0.26, 0.1, 0x6fd3ff, 2))]), tubMat);
const bath = put(scene, new THREE.CircleGeometry(2.88, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6fd3ff }), 0, 1.2, 0);
scatter(scene, blob(0, 0, 0, 1, 1, 1, 0xffffff, 1), 34, (i) => { const a = (i / 34) * 6.28; return { x: Math.cos(a) * 2.6, y: 1.25, z: Math.sin(a) * 2.6, s: rand(0.18, 0.42) }; });
scatter(scene, (() => { const c = new THREE.ConeGeometry(0.42, 0.8, 3); c.rotateX(Math.PI); c.scale(1, 1, 0.2); return paint(c, 0xffffff); })(), 23, (i) => { const k = i / 22; return { x: -11 + k * 22, y: 8.6 - Math.sin(k * Math.PI) * 1.5, z: -6.5, ry: 0, color: [0xff5f8f, 0xffd23f, 0x4cd97b, 0x45b8ff][i % 4] }; });
for (const s of [-1, 1]) put(scene, join([cylY(0.13, 0.16, 9, 8, 0, 4.5, 0, 0xffffff), blob(0, 9.1, 0, 0.3, 0.3, 0.3, 0xffd23f, 2)]), vcMat, s * 11.2, 0, -6.5);
const seat = (i) => [[3.9, 6.2, -3.5, -1.2, 1.2][i], [-3.6, -2.6, -5.2, -5.8, -5.8][i], [0, 0, 0.9, 1.5, 1.5][i]]; // the back row stands on a step
for (let i = 0; i < MANY; i++) { const [sx, sz, sy] = seat(i); if (sy) put(scene, cylY(1.15, 1.25, sy, 14, 0, sy / 2, 0, [0xffd23f, 0x6fd3ff, 0xff7ab8][i % 3]), vcMat, sx, 0, sz); }
function buildWorld() {
  clearGroup(world); const P = nextPlace(); g.sky(...P.sky); g.air(P.name); land.material.color.set(P.land); tileMat.color.set(pick([0xffd9ec, 0xd9f0ff, 0xfff0c9, 0xe3d9ff, 0xd5f7dc])); P.plants.slice(0, 2).forEach((k) => scatter(world, PLANT[k](), 13, () => ({ x: rand(-34, 34), z: -rand(15, 34), s: rand(1.3, 2.3) })));
  P.small.forEach((k) => scatter(world, PLANT[k](), 13, (i) => ({ x: (i % 2 ? 1 : -1) * rand(9, 24), z: -rand(1, 16), s: rand(0.9, 1.6) }))); scatter(world, hillGeo, 7, (i) => ({ x: i * 18 - 54, y: -3, z: -52, s: rand(11, 17), sx: 1.5, color: P.hill }));
}
const clouds = scatter(scene, GEO.cloud(), 7, (i) => ({ x: i * 13 - 40, y: rand(13, 20), z: -46, s: rand(1.4, 2.3), ry: 0 }));
const helper = makeAnimal('elephant', 1.75); helper.root.position.set(-5.4, 0, 2.2); helper.root.rotation.y = 1.15; scene.add(helper.root); const cap = makeHat('cap'); cap.position.y = 0.5; helper.head.add(cap);
for (const [x, z, s] of [[-5.4, 2.2, 5], [0, 0, 8]]) { const d = shadow(s); d.position.set(x, 0.06, z); scene.add(d); }
const sponge = put(scene, join([bx(1.3, 0.8, 0.7, 0, 0, 0, 0xffe14d), bx(1.32, 0.28, 0.72, 0, -0.32, 0, 0xff7ab8), ...[[-0.3, 0.1], [0.25, 0.2], [0.4, -0.05]].map(([x, y]) => blob(x, y, 0.36, 0.1, 0.1, 0.04, 0xd9b52e, 0))]), vcMat);
const dryer = put(scene, join([paint(new THREE.CylinderGeometry(0.45, 0.62, 1.5, 12).rotateX(Math.PI / 2), 0xff5f8f), paint(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12).rotateX(Math.PI / 2).translate(0, 0, -0.85), 0x4a3f6b), blob(0, 0, 0.7, 0.6, 0.6, 0.45, 0xff5f8f), bx(0.35, 1.2, 0.4, 0, -0.85, 0.5, 0x4a3f6b)]), vcMat);
const bird = put(scene, join([blob(0, 0, 0, 0.75, 0.62, 0.95, 0x4a4f78, 2), blob(0, 0.5, 0.75, 0.5, 0.48, 0.48, 0x4a4f78, 2), paint(new THREE.ConeGeometry(0.17, 0.5, 6).rotateX(Math.PI / 2).translate(0, 0.45, 1.35), 0xffa62b), ...[-1, 1].flatMap((s) => [blob(s * 0.24, 0.62, 1.1, 0.15, 0.17, 0.1, 0xffffff, 1), blob(s * 0.22, 0.62, 1.19, 0.07, 0.09, 0.05, 0x1f1b2e, 0), blob(s * 1, 0.15, 0, 0.75, 0.12, 0.45, 0x6a70a8, 1)]), blob(0, -0.85, 0.1, 0.5, 0.42, 0.5, 0x7a4a28)]), vcMat);

// ---------------------------------------------------------------- mess on a guest
const O = new THREE.Object3D(), P = new THREE.Vector3(), A = new THREE.Vector3(0, 4, 1.4), MOUTH = new THREE.Vector3(), RAY = new THREE.Vector3(), C = new THREE.Color();
const mudMeshes = [0, 1].map(() => new THREE.InstancedMesh(round(1), new THREE.MeshLambertMaterial(), SPOTS)); // reused by every guest
let pet, stage, st, done, order, party, sprayT, tickle, tool, fed, tapT, birdT, birdOn, trick, trickT, angry, mixes, act;
function muddy(m, parent, centre, radius) {
  const spots = []; const spin = rand(TAU);
  for (let i = 0; i < SPOTS; i++) { const y = 1 - (i / (SPOTS - 1)) * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4 + spin, x = Math.cos(a) * r, z = Math.abs(Math.sin(a) * r) * 0.95 + 0.05; spots.push({ x: centre[0] + x * radius[0], y: centre[1] + y * radius[1], z: centre[2] + z * radius[2], s: rand(0.2, 0.31), left: 0, kind: 'mud', i }); }
  m.frustumCulled = false; parent.add(m); return { m, spots, parent };
}
const dirty = (d, s, kind) => { s.kind = kind; s.left = 1; d.m.setColorAt(s.i, C.set(pick(MESS[kind].c))); d.m.instanceColor.needsUpdate = true; };
const each = (fn) => { for (const d of pet.mud) for (const s of d.spots) fn(d, s); };
const left = () => { let n = 0; each((d, s) => { if (s.left > 0) n++; }); return n; };
function drawMud() { for (const d of pet.mud) { d.spots.forEach((s, i) => { const f = s.kind === 'foam' ? 1.25 : s.kind === 'leaf' ? 0.85 : 1; O.position.set(s.x, s.y, s.z); O.scale.set(s.s * s.left * f, s.s * s.left * f * (s.kind === 'leaf' ? 0.5 : 1), s.s * s.left * f); if (s.left <= 0) O.scale.setScalar(0.0001); O.updateMatrix(); d.m.setMatrixAt(i, O.matrix); }); d.m.instanceMatrix.needsUpdate = true; } }
/** Fresh dirt on a few clean places. */
function splat(n, kind) { if (pet.age > 20) n = 0; const free = []; each((d, s) => { if (s.left <= 0) free.push([d, s]); }); shuffle(free).slice(0, n).forEach(([d, s]) => dirty(d, s, kind)); }
function nextPet() {
  pet = makeAnimal(order[done % order.length], SIZE); pet.size = SIZE * rand(0.88, 1.1); pet.root.scale.setScalar(pet.size); pet.mud = [muddy(mudMeshes[0], pet.head, [0, 0, 0], [0.7, 0.66, 0.68]), muddy(mudMeshes[1], pet.body, [0, 0.66, 0], [0.54, 0.5, 0.48])];
  const mix = mixes(); if (mix.length === 1) each((d, s) => dirty(d, s, mix[0])); else each((d, s) => dirty(d, s, mix[(d === pet.mud[0] ? 0 : 1) ^ (Math.random() < 0.15 ? 1 : 0)])); drawMud(); pet.root.position.set(12, 0, 0); pet.come = pick(['hop', 'roll', 'drop']); props.add(pet.root); stage = 'enter'; st = tickle = angry = fed = 0; trickT = rand(4, 7); trick = null; pet.wet = 0;
}
g.reset = () => { clearGroup(props); buildWorld(); party = []; done = 0; order = shuffle(ANIMALS.filter((k) => k !== 'elephant')); mixes = dealer([['mud'], ['goo', 'mud'], ['jam', 'leaf'], ['leaf', 'mud'], ['soot', 'goo'], ['glitter', 'jam'], ['goo', 'leaf'], ['soot', 'glitter']]); sprayT = tapT = 0; tool = 'hose'; birdT = rand(9, 14); birdOn = 0; bird.visible = false; act = false; nextPet(); g.count('🛁', 0); g.progress(0, '🫧'); setTool('hose', true); g.look(0, 5.6, 18.5, 0, 3.7, 0, 5, 0, true); };
function setTool(k, quiet) { tool = k; for (const t in TOOLS) g.button(t, TOOLS[t], t === k); if (!quiet) { sfx.tap(); sfx.pop(4); } }
g.press = (key) => { if (TOOLS[key]) setTool(key); else tapT = 0.45; };

// ---------------------------------------------------------------- the tools
function work(dt) { // the tool is at A
  if (tool === 'hose') {
    helper.head.localToWorld(MOUTH.set(0, -0.55, 0.95)); sprayT += dt; while (sprayT > 0.012) { sprayT -= 0.012; const T = 0.3; water.puff(MOUTH, pick([0x7fdcff, 0x4cc3ff, 0xd8f5ff]), { n: 1, speed: 0.5, up: 0.3, size: 0.17, life: 0.34, grow: 0.8, vx: (A.x - MOUTH.x) / T, vz: (A.z - MOUTH.z) / T, g: -2 * ((A.y - MOUTH.y) / (T * T)) }); }
    if (g.t - (work.at || 0) > 0.09) { work.at = g.t; if (g.playing) noise({ d: 0.16, v: 0.09, f: rand(2200, 3200), q: 0.6 }); }
  } else if (tool === 'sponge') { if (Math.random() < dt * 22) bits.puff(A, pick([0xffffff, 0xd9f3ff, 0xffe3f4]), { n: 1, speed: 1, up: 1.8, size: 0.28, life: 1, grow: 0.5 }); if (Math.random() < dt * 5 && g.playing) sfx.pop(Math.floor(rand(10))); }
  else { if (Math.random() < dt * 40) bits.puff({ x: A.x, y: A.y, z: A.z + 2 }, 0xffffff, { n: 1, speed: 0.6, up: 0.4, size: 0.18, life: 0.35, vz: -9, grow: 1.5 }); if (g.t - (work.at || 0) > 0.12) { work.at = g.t; if (g.playing) noise({ d: 0.2, v: 0.06, f: 900, q: 0.8 }); } }
  if (birdOn && A.distanceTo(P.copy(bird.position).setZ(A.z)) < 1.7) { shoo(); return; } if (stage !== 'dirty' || trick === 'dive') return;
  let good = false, bad = null; const late = pet.age > 20; // after a while the dirt gives up: every tool works a bit
  for (const d of pet.mud) { d.parent.updateWorldMatrix(true, false); for (const s of d.spots) {
    if (s.left <= 0) continue; P.set(s.x, s.y, s.z).applyMatrix4(d.parent.matrixWorld); if (Math.hypot(P.x - A.x, P.y - A.y) > (tool === 'dry' ? 1.3 : 1.1) * (late ? 1.45 : 1)) continue;
    const right = MESS[s.kind].need === tool; if (!right && !late) { bad = [d, s]; continue; } good = true; s.left -= dt * (right ? 5 + Math.min(5, (pet.age ?? 0) * 0.2) : 3); if (s.left > 0) continue; s.left = 0; const was = MESS[s.kind];
    if (tool === 'sponge' && !late) { dirty(d, s, 'foam'); if (g.playing) sfx.squish(); } else if (tool === 'dry') { bits.burst(P, was.c, { n: 4, speed: 4, up: 9, size: 0.3, g: 9, vx: rand(-4, 4), vz: -5 }); if (g.playing) sfx.pop(rand(12)); } else { pet.wet = 1; bits.burst(P, was.c, { n: 4, speed: 3.5, up: 5, size: 0.28, vz: 2 }); if (g.playing) sfx.pop(rand(12)); }
  } }
  if (good) { tickle = 1; angry = Math.max(0, angry - dt * 0.5); if (Math.random() < dt * 0.9) { if (g.playing) sfx.giggle(); pet.cheer = 1; } }
  else if (bad) { // wrong tool: it only makes a mess
    angry += dt; fed -= dt; if (fed < 0) { fed = 0.7; const [, s] = bad, m = s.kind; if (tool === 'dry' && m !== 'foam') splat(1, m); bits.burst(A, MESS[m].c, { n: 8, speed: 6, up: 7, size: 0.25, vz: 4 }); if (g.playing) { sfx.squish(); g.pop(`${TOOLS[MESS[m].need]} ❗`, P.set(3, 5, 0)); } } if (angry > 3) { angry = 0; if ((pet.falls = (pet.falls ?? 0) + 1) < 3) tumble('😖'); }
  }
}
/** Splosh! The guest falls over the side of the tub, into the dirt. */
function tumble(text) { stage = 'fall'; st = angry = 0; pet.dir = pick([-1, 1]); trick = null; if (g.playing) { sfx.whee(); g.oops(text, P.set(0, 5.5, 0), 0.5); } }
function shoo() { birdOn = 0; bits.burst(bird.position, [0x6a70a8, 0x4a4f78, 0xffffff], { n: 16, speed: 6, up: 8, size: 0.3 }); bird.away = 1; if (g.playing) { sfx.boing(); g.pop(pick(['👍', '😆', 'SHOO!']), bird.position); } }

g.update = (dt) => {
  st += dt; tapT = Math.max(0, tapT - dt); const r = pet.root, p = r.position, f = g.finger, S = pet.size; let on = false;
  if (g.playing && (f.on || tapT > 0)) { on = true; RAY.set(f.x, f.y, 0.5).unproject(g.camera).sub(g.camera.position); const k = (1.4 - g.camera.position.z) / RAY.z; A.set(damp(A.x, g.camera.position.x + RAY.x * k, 26, dt), damp(A.y, Math.max(0.4, g.camera.position.y + RAY.y * k), 26, dt), 1.4); }
  else if (g.state === 'title' && stage === 'dirty') { let best = null; each((d, s) => { if (s.left > 0 && !best) best = [d, s]; }); if (best) { on = true; if (tool !== MESS[best[1].kind].need) setTool(MESS[best[1].kind].need, true); P.set(best[1].x, best[1].y, best[1].z).applyMatrix4(best[0].parent.matrixWorld); A.set(damp(A.x, P.x, 9, dt), damp(A.y, P.y, 9, dt), 1.4); } }
  if (g.playing && stage === 'dirty' && g.idle < 5) { pet.age = (pet.age ?? 0) + dt; if (pet.age > 35) each((d, s) => { s.left = Math.max(0, s.left - dt * 0.07); }); } // nobody has to sit in the tub for ever
  if (g.playing && on && stage === 'dirty' && !birdOn) { // small fingers miss: the tool leans over to the nearest dirt it can clean
    let best = pet.age > 20 ? 99 : 3.2, bx_ = 0, by_ = 0; each((d, s) => { if (s.left <= 0 || (MESS[s.kind].need !== tool && pet.age < 20)) return; P.set(s.x, s.y, s.z).applyMatrix4(d.parent.matrixWorld); const q = Math.hypot(P.x - A.x, P.y - A.y); if (q < best) { best = q; bx_ = P.x; by_ = P.y; } });
    if (best > 0.9 && best < 99) { A.x = damp(A.x, bx_, 14, dt); A.y = damp(A.y, by_, 14, dt); }
  }
  act = on; if (on) work(dt); sponge.visible = on && tool === 'sponge'; dryer.visible = on && tool === 'dry'; sponge.position.set(A.x, A.y, A.z + 0.7); sponge.rotation.z = Math.sin(g.t * 22) * 0.25; dryer.position.set(A.x + 0.3, A.y - 0.2, A.z + 2.6); dryer.rotation.set(0.1, 0.25, Math.sin(g.t * 30) * 0.04);

  if (stage === 'enter') { // hop, roll, or fall from the sky
    const k = clamp(st / 1.1, 0, 1); if (pet.come === 'drop') { p.set(0, 14 * (1 - k * k) + 0.75, 0); r.rotation.z = (1 - k) * 7; } else { p.set(12 * (1 - k), Math.abs(Math.sin(k * Math.PI * 3)) * 2.4 + 0.75 * clamp((k - 0.62) / 0.2, 0, 1), 0); if (pet.come === 'roll') r.rotation.z = (1 - k) * -13; else r.rotation.y = -0.9 * (1 - k); if (Math.floor(k * 3) !== Math.floor(((st - dt) / 1.1) * 3) && g.playing) sfx.boing(); }
    if (k >= 1) { stage = 'dirty'; st = 0; p.set(0, 0.75, 0); r.rotation.set(0, 0, 0); if (g.playing) sfx.splash(); g.shake(0.3); water.puff({ x: 0, y: 1.4, z: 1 }, 0xbfeeff, { n: 24, speed: 5, up: 9, size: 0.4, g: 20, grow: 0.2, floor: -1 }); }
  } else if (stage === 'dirty') {
    r.rotation.z = Math.sin(g.t * (angry > 0.3 && act ? 34 : 21)) * (0.06 * tickle + Math.min(0.12, angry * 0.06)); r.rotation.y = Math.sin(g.t * 1.3) * 0.16; r.scale.set(S, S * (1 + Math.sin(g.t * 17) * 0.03 * tickle), S); p.x = damp(p.x, trick === 'dance' ? Math.sin(g.t * 5) * 1.4 : 0, 7, dt); p.y = damp(p.y, trick === 'dive' ? -3.6 : 0.75, 8, dt); if (trick === 'dance') p.y = 0.75 + Math.abs(Math.sin(g.t * 9)) * 0.7;
    trickT -= dt * (g.idle < 5 ? 1 : 0); if (trickT < 0) { if (trick) { if (trick === 'dive' && g.playing) { sfx.splash(); water.puff({ x: 0, y: 1.4, z: 1 }, 0xbfeeff, { n: 16, speed: 4, up: 9, size: 0.4, g: 20, grow: 0.2, floor: -1 }); g.pop('🤪', P.set(0, 5.5, 0)); } trick = null; trickT = rand(5, 9); } else { trick = pick(['dance', 'dive', 'sneeze', 'dance']); trickT = trick === 'dive' ? 1.6 : 2.4; if (trick === 'dive' && g.playing) sfx.splash(); if (trick === 'sneeze') { trick = null; trickT = rand(5, 9); pet.cheer = 1; pet.ah = 1; } } }
    if (pet.ah > 0) { pet.ah -= dt * 0.9; pet.head.rotation.x = -Math.sin(Math.min(1, 1 - pet.ah) * 1.6) * 0.5; if (pet.ah <= 0) { pet.head.rotation.x = 0; g.shake(0.6); bits.puff({ x: p.x, y: 4, z: 2 }, 0xffffff, { n: 14, speed: 4, up: 3, size: 0.45, vz: 9 }); splat(2, 'foam'); if (g.playing) { noise({ d: 0.35, v: 0.35, f: 1500, f2: 400 }); g.pop('🤧', P.set(0, 5.5, 0)); } } }
    if (!left()) { stage = pet.wet && Math.random() < 0.6 ? 'shake' : 'hats'; st = 0; r.rotation.set(0, 0, 0); p.x = 0; pet.head.rotation.x = 0; if (stage === 'shake' && g.playing) sfx.whoosh(); }
  } else if (stage === 'fall') { // out of the tub, on its back
    const k = clamp(st / 0.8, 0, 1), up = clamp((st - 2.1) / 0.7, 0, 1), out = up > 0 ? 1 - up : k; p.set(pet.dir * 4.6 * out, 0.75 * (1 - out) + Math.sin((up > 0 ? up : k) * Math.PI) * 2.6 + (out > 0.95 ? 0.35 : 0), 2.4 * out); r.rotation.z = -pet.dir * 1.6 * out + (up > 0 ? 0 : k < 1 ? -pet.dir * TAU * k : 0); if (k >= 1 && !pet.flop) { pet.flop = true; splat(5, 'mud'); g.shake(0.7); bits.burst({ x: p.x, y: 0.4, z: p.z }, MESS.mud.c, { n: 24, speed: 6, up: 9, size: 0.4 }); if (g.playing) { sfx.squish(); sfx.crash(0.8); g.pop('💫', P.set(p.x, 2.6, p.z)); } }
    if (k >= 1 && up <= 0) pet.head.rotation.y = Math.sin(st * 9) * 0.4; if (up >= 1) { stage = 'dirty'; st = 0; pet.flop = false; r.rotation.set(0, 0, 0); pet.head.rotation.y = 0; if (g.playing) sfx.splash(); }
  } else if (stage === 'shake') { // like a wet dog
    r.rotation.y = Math.sin(st * 38) * 0.55; pet.head.rotation.y = -Math.sin(st * 38 + 1) * 0.5; water.puff({ x: rand(-1, 1), y: rand(2.5, 5), z: 0.5 }, 0xbfeeff, { n: 2, speed: 9, up: 5, size: 0.17, g: 18, grow: 0.1, floor: -1 }); if (st > 0.85) { stage = 'hats'; st = 0; r.rotation.y = 0; pet.head.rotation.y = 0; }
  } else if (stage === 'hats') { // you choose the hat
    const give = (k) => { pet.hat = makeHat(k); pet.head.add(pet.hat); stage = 'hat'; st = 0; }, three = shuffle(Object.keys(HATS)).slice(0, 3); pet.mud.forEach((d) => d.parent.remove(d.m)); stage = 'wait'; if (g.playing) { sfx.coin(5); g.choose(three.map((k) => ({ icon: HATS[k] })), (i) => give(three[i]), { low: true }); } else give(three[0]);
  } else if (stage === 'hat') {
    const k = clamp(st / 0.45, 0, 1), y = { bunny: 0.52, frog: 0.62 }[pet.kind] ?? 0.55; pet.hat.position.y = (pet.hat.y ??= y) + (1 - k * k) * 3.2; pet.hat.rotation.y = (1 - k) * 6;
    if (k >= 1 && !pet.hatOn) { pet.hatOn = true; pet.mood = 1; bits.burst({ x: 0, y: 5.6, z: 0.5 }, [0xffd23f, 0xff7ab8, 0x6fd3ff, 0xffffff], { n: 30, speed: 7, up: 8, size: 0.25 }); done++; if (g.playing) { sfx.boing(); sfx.coin(6); g.count('🛁', done); g.progress(done / MANY); g.pop(pick(['✨', '😍', '🥰', '🤩']), P.set(3.4, 5.2, 0)); if (done === MANY) g.slowmo(0.5, 0.5); } }
    r.scale.y = S * (pet.hatOn ? 1 + Math.sin(st * 20) * 0.1 * Math.max(0, 1 - (st - 0.45) * 1.6) : 1); if (st > 1.15) { stage = 'leave'; st = 0; }
  } else if (stage === 'leave') { // hop to the party row
    const k = clamp(st / 0.9, 0, 1), [sx, sz, sy] = seat((done - 1) % MANY); p.set(sx * k, 0.75 * (1 - k) + sy * k + Math.abs(Math.sin(k * Math.PI * 2)) * 2.6, sz * k); r.scale.setScalar(S + (1.35 - S) * k); r.rotation.z = pet.come === 'roll' ? k * TAU : 0;
    if (k >= 1) { r.rotation.z = 0; pet.seat = sy; pet.since = 0; party.push(pet); if (g.playing && done >= MANY) { stage = 'end'; g.win(g.stars(1, 4)); } else { if (party.length >= MANY) { party.forEach((q) => props.remove(q.root)); party = []; } nextPet(); } }
  }

  // ------------------------------------------------ a rude bird with a lump of mud: hit it with any tool
  if (g.playing && stage === 'dirty' && g.idle < 5 && !birdOn && !(pet.age > 20) && !(bird.away > 0)) { birdT -= dt; if (birdT < 0) { birdOn = 0.001; birdT = rand(12, 19); bird.visible = true; bird.side = pick([-1, 1]); bird.away = 0; [900, 1300, 900].forEach((q, i) => tone({ f: q, f2: q * 0.7, type: 'square', t: i * 0.12, d: 0.08, v: 0.05 })); g.pop('🐦', P.set(bird.side * 7, 7, 1)); } }
  if (birdOn) { birdOn += dt; const k = birdOn / 4.2; bird.position.set(bird.side * (9 - Math.min(1, k) * 9), 6.6 + Math.sin(g.t * 5) * 0.35, 1); bird.rotation.set(0, -bird.side * 1.2 * (1 - k * 0.8), Math.sin(g.t * 24) * 0.12); bird.scale.setScalar(1.15); if (k >= 1) { birdOn = 0; bird.away = 1; if (stage === 'dirty') { splat(5, 'mud'); bits.burst({ x: 0, y: 5, z: 1 }, MESS.mud.c, { n: 26, speed: 6, up: 5, size: 0.4 }); sfx.squish(); g.oops('💩', P.set(0, 5.5, 0), 0.4); } } }
  else if (bird.away > 0) { bird.away -= dt; bird.position.y += dt * 12; bird.position.x += bird.side * dt * 14; bird.rotation.z += dt * 9; if (bird.away <= 0) bird.visible = false; }

  drawMud(); party.forEach((q, i) => { q.update(dt); q.since = Math.min(1, q.since + dt); q.root.position.y = q.seat + q.since * Math.abs(Math.sin(g.t * (g.state === 'won' ? 7 : 4) + i * 0.9)) * (g.state === 'won' ? 1.1 : 0.35); if (g.state === 'won') { q.root.rotation.y = Math.sin(g.t * 3 + i) * 0.6; q.cheer = 1; } });
  if (!party.includes(pet)) pet.update(dt); tickle = damp(tickle, 0, 6, dt); const wet = act && tool === 'hose'; helper.mood = g.state === 'won' ? 1 : 0; helper.update(dt); helper.body.rotation.x = damp(helper.body.rotation.x, wet ? 0.12 : 0, 8, dt); helper.root.position.y = wet ? Math.abs(Math.sin(g.t * 22)) * 0.06 : 0;
  bath.position.y = 1.2 + Math.sin(g.t * 3) * 0.03; bits.update(dt); water.update(dt); clouds.position.x = Math.sin(g.t * 0.08) * 6; g.look(Math.sin(g.t * 0.3) * 0.5, 5.6, g.state === 'won' ? 15.5 : 18.5, 0, 3.7, g.state === 'won' ? -4 : 0, 3, dt);
};
g.start();
