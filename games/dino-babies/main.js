// Pick an egg, rub it until it cracks, wash the muddy baby, then drag food into its mouth. Every food does something
// else: chilli = fire, ice cream = frozen, beans = lift-off... Three babies grow up and then the volcano throws a party.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { GEO, blob, join, vcMat, scatter, ground, shadow, clearGroup, put } from '../../shared/scenery.js';
import { cylY, bx, paint } from '../../shared/geo.js';
import { tone, noise } from '../../shared/synth.js';
import { clamp, damp, lerp, rand, pick, shuffle } from '../../shared/math.js';

const TAU = Math.PI * 2, MEALS = 3, BABIES = 3, V = new THREE.Vector3(), COLOR = new THREE.Color();
const g = createGame({ id: 'dino-babies', title: 'Dino Babies', drag: true, buttons: [], fov: 36, far: 160, fog: [50, 150], music: { bpm: 100, root: 294 } });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 170, puffs: 130 });
const roar = (f = 1) => { tone({ f: 330 * f, f2: 150 * f, type: 'sawtooth', d: 0.45, v: 0.13, a: 0.04 }); noise({ d: 0.4, v: 0.1, f: 700 * f, f2: 300, q: 1.5 }); };
const squeak = () => { const f = rand(800, 1100); tone({ f, f2: f * 1.5, type: 'triangle', d: 0.1, v: 0.12 }); };

// ---------------------------------------------------------------- the valley
const SKIES = [['#4dbdff', '#fff1cf', 0x8ed95a], ['#ff8a7a', '#ffe7b0', 0xd9c25a], ['#4a4fb8', '#ffb7d5', 0x5fc49a]];
const floor = ground(scene, 0x8ed95a);
scatter(scene, GEO.hill(), 12, (i) => ({ x: i * 13 - 72, y: -2, z: -52 - (i % 3) * 5, s: rand(8, 14), color: pick([0x6fc07a, 0x82cf7e, 0x5fb385]) }));
scatter(scene, GEO.palm(), 22, (i) => ({ x: (i % 2 ? 1 : -1) * rand(11, 34), z: -rand(4, 34), s: rand(1.4, 2.6) }));
scatter(scene, GEO.bush(), 26, (i) => ({ x: (i % 2 ? 1 : -1) * rand(8, 30), z: rand(-28, 0), s: rand(0.9, 1.8) }));
scatter(scene, GEO.rock(), 12, (i) => ({ x: (i % 2 ? 1 : -1) * rand(9, 26), z: rand(-24, 2), s: rand(0.8, 1.7) }));
const clouds = scatter(scene, GEO.cloud(), 9, (i) => ({ x: i * 14 - 58, y: rand(19, 27), z: -60, s: rand(1.4, 2.6), ry: 0 }));
const volcano = put(scene, join([cylY(3.2, 13, 15, 14, 0, 7.5, 0, 0x8a6a78), cylY(3.4, 4.6, 2.2, 14, 0, 14.2, 0, 0xff7a3d), ...[0, 1, 2, 3].map((i) => blob(Math.sin(i * 1.5 - 1.8) * 4, 11.6 - (i % 2) * 1.2, Math.cos(i * 1.5 - 1.8) * 4, 0.8, 2.4, 0.8, 0xffa53d)), ...[-1, 1].flatMap((s) => [blob(s * 2.4, 8.2, 7.4, 1, 1.25, 0.5, 0xffffff), blob(s * 2.3, 8, 7.85, 0.5, 0.65, 0.3, 0x2a1f33)]), blob(0, 5, 9.4, 1.8, 0.7, 0.5, 0x4a2f3f)]), vcMat, 0, 0, -44);
put(scene, join([paint(new THREE.TorusGeometry(2.9, 0.75, 7, 20).rotateX(Math.PI / 2).translate(0, 0.45, 0), 0xc9953f), ...Array.from({ length: 22 }, (_, i) => bx(2.2, 0.16, 0.16, 0, 0, 0, i % 2 ? 0xe8bc5a : 0xa87630).rotateZ(rand(-0.4, 0.4)).rotateY(rand(-0.5, 0.5)).translate(0, rand(0.4, 1.1), 2.95).rotateY(i * 0.285))]), vcMat).scale.y = 0.72;
const log = put(scene, join([paint(new THREE.CylinderGeometry(0.62, 0.62, 13, 10).rotateZ(Math.PI / 2), 0x9a6540), ...[-1, 1].map((s) => paint(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 10).rotateZ(Math.PI / 2).translate(s * 6.5, 0, 0), 0xe8c08a))]), vcMat, 0, -0.1, 6);

// ---------------------------------------------------------------- dinosaurs. They look towards +z.
const B = blob, cone = (r, h, c, seg = 6) => paint(new THREE.ConeGeometry(r, h, seg), c);
const KIND = {
  rex: { c: 0x67c94f, c2: 0xd9f59a, spot: 0x3f9f3a, head: [0, 3.05, 0.75] }, long: { c: 0x4fa8f0, c2: 0xc9ecff, spot: 0x2f7fd0, head: [0, 4.9, 1.25] }, trike: { c: 0xff9440, c2: 0xffe0b0, spot: 0xe06a2a, head: [0, 2.75, 1.15] },
  stego: { c: 0xa877f0, c2: 0xe8d8ff, spot: 0xffcf3d, head: [0, 2.6, 1.3] }, ptero: { c: 0xff6f91, c2: 0xffd5de, spot: 0xffd23f, head: [0, 3.15, 0.7] },
};
const cache = {};
function parts(kind) {
  const { c, c2, spot, head: [, hy, hz] } = KIND[kind], body = [B(0, 1.55, 0, 1.3, 1.35, 1.35, c, 2), B(0, 1.4, 0.42, 1, 1.1, 1.05, c2, 2)];
  for (let i = 0; i < 4; i++) body.push(B(0, 1.05 + i * i * 0.09, -1.2 - i * 0.62, 0.75 - i * 0.16, 0.7 - i * 0.15, 0.7 - i * 0.08, c)); for (const [x, y] of [[1, 2], [-1.05, 1.7], [0.9, 1.2], [-0.85, 2.3]]) body.push(B(x * 1.08, y, -0.35, 0.22, 0.28, 0.28, spot));
  if (kind === 'long') for (let i = 0; i < 4; i++) body.push(B(0, 2.4 + i * 0.55, 0.65 + i * 0.13, 0.62 - i * 0.03, 0.55, 0.62, c));
  if (kind === 'stego') for (let i = 0; i < 6; i++) body.push(cone(0.5 - Math.abs(i - 2) * 0.07, 1.15, i % 2 ? 0xff9f3d : spot, 4).scale(0.35, 1, 1).translate(0, 3.25 - Math.max(0, i - 1) * 0.42, 0.2 - i * 0.55));
  if (kind === 'rex') for (let i = 0; i < 5; i++) body.push(cone(0.22, 0.5, spot, 5).translate(0, 2.95 - i * 0.42, -0.6 - i * 0.42));
  const low = kind === 'trike' || kind === 'stego' || kind === 'long', leg = join([B(0, -0.35, 0, 0.42, 0.62, 0.45, c), B(0, -0.82, 0.16, 0.46, 0.26, 0.56, c), ...[-1, 0, 1].map((i) => B(i * 0.26, -0.9, 0.62, 0.12, 0.11, 0.12, 0xffffff, 0))]);
  const arm = kind === 'ptero' ? join([B(1.15, 0.1, -0.1, 1.45, 0.75, 0.13, c, 2), B(1.9, 0.2, -0.05, 0.9, 0.5, 0.12, c2, 1)]) : join([B(0.2, -0.22, 0.18, 0.2, 0.42, 0.22, c), B(0.22, -0.52, 0.34, 0.2, 0.18, 0.2, c2)]);
  const head = [B(0, 0, 0, 1.2, 1.1, 1.05, c, 2), B(0, -0.2, 0.75, 0.88, 0.55, 0.72, c, 2), ...[-1, 1].flatMap((s) => [B(s * 0.56, 0.38, 0.82, 0.38, 0.45, 0.24, 0xffffff, 2), B(s * 0.52, 0.36, 1.02, 0.2, 0.27, 0.12, 0x1f1b2e, 1), B(s * 0.46, 0.48, 1.13, 0.08, 0.09, 0.05, 0xffffff, 0), B(s * 0.24, 0.02, 1.4, 0.07, 0.07, 0.05, 0x2a2335, 0), B(s * 0.95, -0.15, 0.68, 0.18, 0.14, 0.12, 0xff8fa8)])];
  if (kind === 'trike') { head.push(paint(new THREE.CylinderGeometry(1.95, 1.8, 0.24, 16).rotateX(Math.PI / 2 - 0.2).translate(0, 0.6, -0.55), spot), ...Array.from({ length: 9 }, (_, i) => B(Math.cos(i * 0.4 - 0.05) * 1.9, 0.6 + Math.sin(i * 0.4 - 0.05) * 1.9, -0.6, 0.24, 0.24, 0.2, 0xffe14d)), ...[-1, 1].map((s) => cone(0.18, 0.95, 0xffffff).rotateX(0.5).translate(s * 0.55, 1.2, 0.55)), cone(0.17, 0.6, 0xffffff).rotateX(0.7).translate(0, 0.32, 1.45)); }
  if (kind === 'ptero') head.push(cone(0.42, 1.7, spot).rotateX(-1.1).translate(0, 0.95, -0.95)); if (kind === 'long') head.push(...[-1, 1].map((s) => B(s * 0.45, 1.1, -0.1, 0.13, 0.32, 0.13, spot))); if (kind === 'rex') head.push(...[-2, -1, 1, 2].map((i) => cone(0.1, 0.24, 0xffffff, 4).rotateX(Math.PI).translate(i * 0.24, -0.66, 1.25)));
  return { body: join(body), leg, arm, head: join(head), jaw: join([B(0, -0.12, 0.48, 0.72, 0.22, 0.72, c2, 2), B(0, 0.02, 0.5, 0.58, 0.12, 0.58, 0xc9384f, 1)]), low, at: [hy, hz] };
}
function makeDino(kind) {
  const p = (cache[kind] ??= parts(kind)), mat = new THREE.MeshLambertMaterial({ vertexColors: true }), root = new THREE.Group(), all = new THREE.Group(); root.add(all); const m = (geo, x, y, z, to = all) => put(to, geo, mat, x, y, z);
  m(p.body, 0, 0, 0); const legs = [[-0.72, 0.1], [0.72, 0.1], ...(p.low ? [[-0.62, 1], [0.62, 1]] : [])].map(([x, z]) => m(p.leg, x, 1.05, z)), arms = p.low ? [] : [-1, 1].map((s) => { const a = m(p.arm, s * 1.02, 2.1, 0.45); a.scale.x = s; return a; });
  const head = new THREE.Group(); head.position.set(0, p.at[0], p.at[1]); all.add(head); m(p.head, 0, 0, 0, head); const jaw = m(p.jaw, 0, -0.52, 0.28, head), dark = shadow(5.4); root.add(dark);
  return { kind, root, all, head, jaw, legs, arms, mat, dark, mouth: 0, hop: 0, fly: 0, puffy: 0, walk: 0, size: 1, sq: 0, tint: [1, 1, 1], freeze: 0, p: rand(9), glad: 0, look: 0, tip: 0 };
}
function animate(d, dt) {
  const t = g.t + d.p, still = d.freeze > 0 ? 0 : 1; d.sq = damp(d.sq, 0, 5, dt); d.glad = Math.max(0, d.glad - dt); d.mouthNow = damp(d.mouthNow ?? 0, d.mouth, 16, dt);
  const bounce = d.glad > 0 ? Math.abs(Math.sin(t * 9)) * 0.7 : 0, breathe = Math.sin(t * 3) * 0.025 * still, w = 1 + Math.sin(t * 24) * d.sq * 0.25 + d.puffy * 0.75;
  d.all.position.y = damp(d.all.position.y, d.fly, 7, dt); d.root.scale.setScalar(damp(d.root.scale.x, d.size, 5, dt)); d.all.scale.set(w - breathe, 2 - w + breathe + d.puffy * 1.3, w - breathe); const y = bounce * still; d.all.position.y += (y - (d.y ?? 0)); d.y = y;
  d.all.rotation.z = Math.sin(t * (d.glad > 0 ? 9 : 2)) * (d.glad > 0 ? 0.16 : 0.03) * still; d.all.rotation.x = damp(d.all.rotation.x, d.tip, 7, dt); d.head.rotation.set(Math.sin(t * 2.3) * 0.06 * still - d.mouthNow * 0.22, damp(d.head.rotation.y, d.look, 7, dt), Math.sin(t * 1.7) * 0.07 * still); d.jaw.rotation.x = 0.1 + d.mouthNow * 0.75;
  d.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 13 + (i % 2) * Math.PI) * (d.walk || (d.glad > 0 || d.fly > 1 ? 0.5 : 0)) * still; }); d.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = d.kind === 'ptero' ? s * Math.sin(t * (d.fly > 1 || d.glad > 0 ? 17 : 4)) * (d.glad > 0 || d.fly > 1 ? 0.75 : 0.25) * still : s * (d.glad > 0 ? 1.6 + Math.sin(t * 16) * 0.5 : 0.1); });
  d.mat.color.setRGB(...d.tint); d.dark.position.y = 0.06; d.dark.scale.setScalar(Math.max(2, 5.4 - d.all.position.y * 0.5));
}

// ---------------------------------------------------------------- food
const FOOD = {
  chilli: () => join([B(0, 0, 0, 0.42, 0.75, 0.42, 0xff3b30, 2), cone(0.34, 0.8, 0xff3b30, 8).rotateX(Math.PI).translate(0.12, -0.75, 0), cylY(0.06, 0.1, 0.5, 5, 0, 0.9, 0, 0x3fae49), B(0, 0.62, 0, 0.36, 0.14, 0.36, 0x3fae49)]),
  ice: () => join([cone(0.52, 1.15, 0xe0a35c, 9).rotateX(Math.PI).translate(0, -0.55, 0), B(0, 0.2, 0, 0.62, 0.55, 0.62, 0x9fe6ff, 2), B(0, 0.78, 0, 0.42, 0.38, 0.42, 0xffffff, 1), B(0, 1.2, 0, 0.17, 0.17, 0.17, 0xff4d5e)]),
  gum: () => join([B(0, 0, 0, 0.82, 0.82, 0.82, 0xff7ad1, 2), B(-0.28, 0.35, 0.62, 0.2, 0.14, 0.12, 0xffffff)]),
  beans: () => join([cylY(0.66, 0.66, 1.3, 14, 0, 0, 0, 0xdfe6f2), cylY(0.69, 0.69, 0.8, 14, 0, -0.05, 0, 0x36c26e), ...[[-0.2, 0.1], [0.24, -0.16], [0.06, 0.3]].map(([x, y]) => B(x, y - 0.1, 0.66, 0.17, 0.12, 0.08, 0xb5532a)), ...[[0, 0], [0.3, 0.2], [-0.25, -0.2]].map(([x, z]) => B(x, 0.68, z, 0.24, 0.15, 0.24, 0xb5532a))]),
  melon: () => join([paint(new THREE.CylinderGeometry(1, 1, 0.42, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), 0x3fae49), paint(new THREE.CylinderGeometry(0.84, 0.84, 0.5, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), 0xff5566), ...[[-0.4, 0.25], [0, 0.45], [0.4, 0.25]].map(([x, y]) => B(x, y * -1, 0.27, 0.07, 0.11, 0.04, 0x2a1f33, 0))]).translate(0, 0.35, 0),
  cake: () => join([0xff5a5a, 0xffc93d, 0x6fdc6f, 0x5ab8ff, 0xb57bff].map((c, i) => cylY(0.8, 0.8, 0.27, 16, 0, i * 0.27 - 0.6, 0, c)).concat([B(0, 0.68, 0, 0.82, 0.2, 0.82, 0xffffff, 1), cylY(0.06, 0.06, 0.5, 5, 0, 1, 0, 0xff8ac2), B(0, 1.36, 0, 0.1, 0.17, 0.1, 0xffb52e, 0)])),
  shroom: () => join([cylY(0.34, 0.44, 0.9, 10, 0, -0.35, 0, 0xfff0d8), B(0, 0.25, 0, 0.92, 0.62, 0.92, 0x8a5bff, 2), ...[[0, 0.75, 0.35], [0.55, 0.45, 0.5], [-0.55, 0.45, 0.5], [0, 0.35, 0.86]].map(([x, y, z]) => B(x, y, z, 0.2, 0.17, 0.2, 0xffffff))]),
  soda: () => join([cylY(0.5, 0.42, 1.5, 12, 0, 0, 0, 0x45b8ff), cylY(0.51, 0.47, 0.5, 12, 0, 0, 0, 0xffffff), cylY(0.56, 0.56, 0.14, 12, 0, 0.8, 0, 0xffffff), cylY(0.07, 0.07, 0.9, 5, 0.15, 1.15, 0, 0xff4d5e)]),
}, foodGeo = {};
const foodsG = new THREE.Group(); scene.add(foodsG);

// ---------------------------------------------------------------- eggs, cracks, mud
const eggShape = () => { const e = new THREE.SphereGeometry(1.5, 18, 14), p = e.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - Math.max(0, y) * 0.13; p.setXYZ(i, p.getX(i) * k, y * 1.28 + 1.85, p.getZ(i) * k); } return e; };
const eggGeo = {}; function egg(kind) { return (eggGeo[kind] ??= join([paint(eggShape(), KIND[kind].c2), ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, y = 0.75 + (i / 16) * 2.4, r = Math.sqrt(Math.max(0.1, 1 - ((y - 1.85) / 1.95) ** 2)) * 1.47 * (1 - Math.max(0, y - 1.85) * 0.1); return B(Math.cos(a) * r, y, Math.sin(a) * r, 0.32, 0.3, 0.32, i % 3 ? KIND[kind].c : KIND[kind].spot); })])); }
const crackGeo = join([[0, 0], [1.9, 0.5], [-1.9, 0.4]].flatMap(([a, up]) => Array.from({ length: 7 }, (_, i) => bx(0.62, 0.11, 0.1, 0, 0, 0, 0x3a2b3f).rotateZ(i % 2 ? 0.85 : -0.85).translate((i - 3) * 0.4, 1.85 + up, 0).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, 1.5 - Math.abs(i - 3) ** 2 * 0.05)).rotateY(a * 0.5))));
const eggsG = new THREE.Group(); scene.add(eggsG); const cracks = put(scene, crackGeo, vcMat); cracks.visible = false;
const mudGeo = join([B(0, 0, 0, 1, 0.9, 0.55, 0x7a5230, 2), B(0.7, -0.5, 0, 0.45, 0.4, 0.35, 0x8a6038), B(-0.6, 0.5, 0, 0.4, 0.45, 0.35, 0x6b4626)]);
const sponge = put(scene, join([bx(1.7, 0.9, 1, 0, 0, 0, 0xffe14d), bx(1.72, 0.32, 1.02, 0, -0.36, 0, 0x7ed957), ...[[-0.4, 0.1], [0.3, 0.2], [0.55, -0.05]].map(([x, y]) => B(x, y, 0.5, 0.12, 0.12, 0.05, 0xd9b52e, 0))]), vcMat); sponge.visible = false;

// ---------------------------------------------------------------- the round
let phase, time, baby, family, kinds, eggs, picked, rub, mud, foods, held, meals, fx, menu, ghost, was, done;
const dinos = new THREE.Group(); scene.add(dinos);
function go(p) { phase = p; time = 0; ghost = null; }
g.reset = () => { const [a, b, c] = SKIES[g.level % 3]; g.sky(a, b); floor.material.color.set(c); clearGroup(dinos); clearGroup(foodsG); family = []; kinds = shuffle(Object.keys(KIND)); foods = []; held = null; fx = null; done = false; cracks.visible = sponge.visible = false; was = null; menu = shuffle(Object.keys(FOOD)); g.count('🦕', 0); g.progress(0, '🥚'); newEggs(); g.look(0, 5, 19, 0, 2.5, 0, 5, 0, true); };
function newEggs() { clearGroup(eggsG); baby = null; eggs = kinds.slice(0, 3).map((kind, i) => { const m = put(eggsG, egg(kind), vcMat, (i - 1) * 5.6, 0, 3.4); m.add(shadow(4)); m.children[0].position.y = 0.06; return { kind, m, x: (i - 1) * 5.6 }; }); picked = null; go('eggs'); if (g.playing) sfx.whee(); }
const near = (o, x, y, up = 0) => { V.setFromMatrixPosition(o.matrixWorld); V.y += up; V.project(g.camera); return Math.hypot((V.x - x) * g.camera.aspect, V.y - y); };
const spot = (x, y, z) => { V.set(x, y, 0.5).unproject(g.camera).sub(g.camera.position); const k = (z - g.camera.position.z) / V.z; return [g.camera.position.x + V.x * k, g.camera.position.y + V.y * k]; };
const progress = () => g.progress((family.length + (phase === 'walk' ? 1 : phase === 'feed' ? 0.4 + (meals / MEALS) * 0.6 : phase === 'wash' ? 0.25 : phase === 'rub' ? 0.1 : 0)) / BABIES, phase === 'eggs' || phase === 'rub' ? '🥚' : '🦖');
function layFood() { clearGroup(foodsG); foods = []; for (let i = 0; i < 4; i++) { if (!menu.length) menu = shuffle(Object.keys(FOOD)); let k = menu.pop(); if (foods.some((f) => f.k === k)) k = Object.keys(FOOD).find((n) => !foods.some((f) => f.k === n)); const m = put(foodsG, (foodGeo[k] ??= FOOD[k]()), vcMat, 0, 0, 6); foods.push({ k, m, x: (i - 1.5) * 3.1, y: 0.95, in: -i * 0.12 }); m.scale.setScalar(0.01); } }
function hatch() {
  const at = { x: 0, y: 2.4, z: 1 }; bits.burst(at, [KIND[picked.kind].c2, KIND[picked.kind].c, 0xffffff], { n: 34, speed: 8, up: 12, size: 0.6 }); bits.puff(at, 0xffffff, { n: 12, speed: 5, size: 0.7 }); g.shake(0.7); picked.m.visible = false; cracks.visible = false;
  baby = makeDino(picked.kind); baby.size = 0.85; baby.root.position.y = 0.75; baby.root.scale.setScalar(0.2); baby.root.rotation.y = -0.35; baby.sq = 1; baby.glad = 1.2; baby.mouth = 1; dinos.add(baby.root); kinds.splice(kinds.indexOf(picked.kind), 1); kinds.push(picked.kind);
  if (g.playing) { sfx.crash(1.2); squeak(); g.later(0.3, () => roar(1.9)); g.pop(pick(['🐣', '💛', 'HELLO!']), baby.root.position); }
  // mud, on the side we look at
  mud = [[-0.6, 1.9, 1.35, 0.6], [0.7, 1.35, 1.4, 0.65], [-0.9, 1, 1.05, 0.5], [0.1, 2.3, 1.25, 0.45]].map(([x, y, z, s]) => ({ m: put(baby.all, mudGeo, vcMat, x, y, z), s, left: 1 })); for (const [x, y, z, s] of [[0.75, 0.75, 0.7, 0.42], [-0.8, -0.1, 0.8, 0.42], [0, 1, 0.55, 0.45]]) mud.push({ m: put(baby.head, mudGeo, vcMat, x, y, z), s, left: 1 }); for (const q of mud) q.m.scale.setScalar(q.s); go('wash');
}

/** hx, hy = where the finger is on the screen, moved = how far it went since the last frame. */
function touch(hx, hy, moved, fresh, dt) {
  if (phase === 'eggs') { if (!fresh) return; const e = eggs.reduce((a, b) => (near(a.m, hx, hy, 1.8) < near(b.m, hx, hy, 1.8) ? a : b)); picked = e; e.jump = 0; rub = 0; go('rub'); if (g.playing) { sfx.boing(); squeak(); } }
  else if (phase === 'rub' && time > 0.7) {
    const far = near(picked.m, hx, hy, 1.8) > 0.65 ? 0.4 : 1, before = Math.floor(rub * 8); rub += (Math.min(moved, 0.3) * 0.17 + (fresh ? 0.07 : 0)) * far; picked.wob = 1; if (Math.random() < moved * 7) { const [x, y] = spot(hx, hy, 2); bits.burst({ x, y, z: 2 }, [KIND[picked.kind].c2, KIND[picked.kind].spot], { n: 1, speed: 3, up: 5, size: 0.25 }); }
    if (Math.floor(rub * 8) > before) { if (g.playing) { sfx.knock(); if (Math.random() < 0.5) squeak(); } bits.burst({ x: 0, y: 2.6, z: 1.6 }, [KIND[picked.kind].c2, 0xffffff], { n: 7, speed: 5, up: 8, size: 0.35 }); g.shake(0.15); } if (rub >= 1) hatch();
  } else if (phase === 'wash' && time > 0.6) {
    const [x, y] = spot(hx, hy, 4); sponge.visible = true; sponge.position.set(x, y, 4); sponge.rotation.z = Math.sin(g.t * 20) * Math.min(0.3, moved * 6); if (Math.random() < moved * 26) { bits.puff({ x, y, z: 3.6 }, pick([0xffffff, 0xd9f3ff, 0xffe3f4]), { n: 1, speed: 1.2, up: 1.6, size: 0.42, life: 1, grow: 0.5 }); if (g.playing && Math.random() < 0.25) sfx.pop(Math.floor(rand(10))); }
    const first = mud.find((q) => q.left > 0); for (const q of mud) if (q.left > 0 && (near(q.m, hx, hy) < 0.34 || (q === first && fresh))) { q.left -= moved * 1.7 + (fresh ? 0.35 : 0) + dt * 0.35; baby.glad = 0.25; if (q.left <= 0) { q.m.visible = false; if (g.playing) { sfx.squish(); if (Math.random() < 0.5) sfx.giggle(); } bits.burst({ x, y, z: 3 }, [0x7a5230, 0x6fd3ff, 0xffffff], { n: 9, speed: 5, up: 7, size: 0.25 }); } }
  } else if (phase === 'feed' && !fx) {
    if (fresh || !held) { const f = foods.filter((q) => q.in >= 1).sort((a, b) => near(a.m, hx, hy) - near(b.m, hx, hy))[0]; if (f && near(f.m, hx, hy) < 0.42) { held = f; if (g.playing) sfx.tap(); } }
    if (held && !held.auto) { const [x, y] = spot(hx, hy, 5); held.tx = x; held.ty = y + 0.5; if (near(baby.head, hx, hy) < 0.36) eat(); }
  }
}
function eat() {
  const k = held.k; held.m.visible = false; foods.splice(foods.indexOf(held), 1); held = null; fx = { k, t: 0, n: 0, big: baby.size }; baby.mouth = 0; baby.sq = 0.6; baby.head.getWorldPosition(V); bits.burst({ x: V.x, y: V.y, z: V.z + 1.4 }, [0xffc93d, 0xff5f6d, 0x7ed957], { n: 14, speed: 4, up: 6, size: 0.25 }); if (g.playing) { sfx.squish(); g.later(0.12, () => sfx.knock()); g.later(0.26, () => sfx.knock()); }
}
const FX = { // what the food does. t = seconds since the bite
  chilli(d, t, dt, m) { if (t < 0.9) { d.tint = [1 + t, 1 - t * 0.6, 1 - t * 0.6]; d.sq = 0.5; } else { d.mouth = 1; d.tip = -0.12; if (fire(1)) { roar(0.8); g.pop('🔥🔥🔥', over(m)); sfx.whoosh(); g.shake(0.8); } for (let i = 0; i < 2; i++) bits.puff({ x: m.x, y: m.y, z: m.z + 0.6 }, pick([0xff3b1f, 0xff8a1f, 0xffd23f]), { n: 1, speed: 1.6, up: 1.5, size: 0.5, life: 0.75, vx: Math.sin(d.root.rotation.y + Math.sin(t * 5) * 0.8) * 13, vz: 7, grow: 1.8, floor: -9 }); } },
  ice(d, t, dt, m) { if (t < 0.5) d.mouth = 1; else if (t < 2.3) { d.freeze = 1; d.mouth = 0.5; d.tint = [0.75, 1.15, 1.7]; if (fire(1)) { tone({ f: 1800, f2: 2400, type: 'sine', d: 0.5, v: 0.08 }); g.pop('🥶', over(m)); } d.root.position.x = Math.sin(t * 60) * 0.07; if (Math.random() < dt * 9) bits.puff({ x: rand(-2, 2), y: rand(1, 4), z: 2 }, 0xe6f8ff, { n: 1, speed: 0.4, size: 0.35, up: 0.4 }); } else { d.freeze = 0; d.root.position.x = 0; if (fire(2)) { sfx.crash(1); d.sq = 1.2; d.tint = [1, 1, 1]; bits.burst({ x: 0, y: 2.5, z: 1.5 }, [0xbfeaff, 0xffffff, 0x8fd8ff], { n: 36, speed: 8, up: 10, size: 0.5 }); } } },
  gum(d, t, dt, m) { if (t < 1.7) { d.puffy = Math.min(1, t / 1.5); d.fly = t * 2.1; if (fire(1)) { tone({ f: 200, f2: 900, type: 'sine', d: 1.6, v: 0.12, a: 0.2 }); g.pop('🎈', over(m)); } } else if (t < 2.8) { d.puffy = Math.max(0, 1 - (t - 1.7) / 1); d.fly = 3.2 + Math.sin(t * 9) * 1; d.root.position.x = Math.sin((t - 1.7) * 5.7) * 6; d.root.rotation.y += dt * 14; if (fire(2)) { raspberry(1.1); } bits.puff({ x: d.root.position.x, y: d.fly + 1.5, z: 0 }, 0xffc9ee, { n: 1, speed: 1, size: 0.4 }); } else { d.puffy = 0; d.fly = 0; d.root.position.x = 0; } },
  beans(d, t, dt, m) { if (t < 1) { d.sq = 0.7; if (fire(1)) tone({ f: 60, f2: 130, type: 'sawtooth', d: 0.9, v: 0.12 }); } else if (t < 2.7) { if (fire(2)) { raspberry(1.6); g.pop('💨😂', over(m)); g.shake(0.9); } d.fly = Math.sin(((t - 1) / 1.7) * Math.PI) * 6; d.tip = 0.35; for (let i = 0; i < 2; i++) bits.puff({ x: d.root.position.x + rand(-0.5, 0.5), y: d.all.position.y + 0.6, z: -0.6 }, 0xa8d86a, { n: 1, speed: 1, up: 0, size: 0.6, life: 1, grow: 1.6, floor: -5 }); } else { d.fly = 0; d.tip = 0; if (fire(3)) { d.sq = 1.2; sfx.knock(); } } },
  melon(d, t, dt, m) { d.mouth = Math.sin(t * 34) > 0 ? 1 : 0.25; d.look = Math.sin(t * 4) * 0.6; if (t > 0.4 && fire(Math.floor((t - 0.4) * 11) + 1)) { sfx.pop(fx.n); bits.burst({ x: m.x, y: m.y, z: m.z + 1 }, [0x2a1f33, 0x4a3550], { n: 3, speed: 1.5, up: 7, size: 0.32, vx: Math.sin(d.root.rotation.y + d.look) * 13, vz: 9 }); if (fx.n === 6) g.pop('PTOO PTOO!', over(m)); } },
  cake(d, t, dt, m) { COLOR.setHSL((t * 1.6) % 1, 0.9, 0.62); d.tint = [COLOR.r * 1.7, COLOR.g * 1.7, COLOR.b * 1.7]; d.glad = 0.3; d.root.rotation.y += dt * 9; if (fire(1)) { g.pop('🌈', over(m)); sfx.jingle(); } if (Math.random() < dt * 40) bits.burst({ x: 0, y: 2, z: 0 }, [0xff5a5a, 0xffc93d, 0x6fdc6f, 0x5ab8ff], { n: 2, speed: 5, up: 11, size: 0.3 }); },
  shroom(d, t, dt, m) { const q = t < 1.2 ? 0.45 : t < 2.7 ? 1.55 : 0; d.size = q ? fx.big * q : fx.big; if (fire(t < 1.2 ? 1 : t < 2.7 ? 2 : 3)) { if (fx.n === 1) { sfx.whee(); g.pop('🤏', over(m)); } else if (fx.n === 2) { sfx.grow(); roar(0.45); g.shake(1.3); g.pop('RAAAWR!', over(m)); } d.sq = 1; } d.mouth = t > 1.2 && t < 2.6 ? 1 : 0; },
  soda(d, t, dt, m) { if (t < 1.2) { d.puffy = t * 0.3; if (fire(1)) { [0, 1, 2, 3].forEach((i) => tone({ f: 300 + i * 80, f2: 200, t: i * 0.25, d: 0.12, v: 0.13 })); } } else { d.puffy = 0; d.mouth = 1; if (fire(2)) { for (let i = 0; i < 9; i++) tone({ f: rand(75, 120), f2: 60, type: 'sawtooth', t: i * 0.09, d: 0.11, v: 0.24 }); g.pop('BUUURP!', over(m)); g.shake(0.8); } if (Math.random() < dt * 34) bits.puff({ x: m.x, y: m.y, z: m.z + 1 }, pick([0x9fe6ff, 0xffd0ee, 0xd8ffd0]), { n: 1, speed: 2.4, up: 4, size: 0.5, life: 1.4, grow: 0.4, vz: 3 }); } },
};
const over = (m) => V.copy(m).setY(m.y + 1.6);
const fire = (n) => { if (fx.n >= n) return false; fx.n = n; return true; }; // true once for every new step (sounds are silent behind the title)
function raspberry(sec) { for (let i = 0; i < sec * 13; i++) tone({ f: rand(80, 150) * (1 - (i / (sec * 13)) * 0.4), f2: rand(55, 80), type: 'sawtooth', t: i / 13, d: 0.09, v: 0.2 }); noise({ d: sec, v: 0.1, f: 300, f2: 160, q: 3 }); }

g.update = (dt) => {
  time += dt; const f = g.finger; let hx = 0, hy = 0, on = false, fresh = false;
  if (g.playing && f.on) { hx = f.x; hy = f.y; on = true; ghost = null; }
  else if (!g.playing || g.idle > 4) { // nobody touches: an invisible finger plays
    ghost ??= { t: 0, wait: 0.9 }; ghost.t += dt; const q = ghost.t - ghost.wait, aim = (o, up) => { V.setFromMatrixPosition(o.matrixWorld); V.y += up; V.project(g.camera); return [V.x, V.y]; };
    if (q > 0) { if (phase === 'eggs') { ghost.e ??= pick(eggs); [hx, hy] = aim(ghost.e.m, 1.8); on = true; } else if (phase === 'rub') { [hx, hy] = aim(picked.m, 1.8); hx += Math.sin(q * 7) * 0.13; on = true; } else if (phase === 'wash') { const m = mud.find((x) => x.left > 0); if (m) { [hx, hy] = aim(m.m, 0); hx += Math.sin(q * 11) * 0.07; on = true; } } else if (phase === 'feed' && !fx && baby) { ghost.f ??= foods.length ? pick(foods) : null; if (ghost.f && ghost.f.in >= 1) { const a = clamp(q / 1.1, 0, 1); ghost.from ??= aim(ghost.f.m, 0); const b = aim(baby.head, 0); hx = lerp(ghost.from[0], b[0], a); hy = lerp(ghost.from[1], b[1], a) + Math.sin(a * Math.PI) * 0.15; on = true; } } }
  }
  if (on) { fresh = !was; const moved = was ? Math.hypot((hx - was[0]) * g.camera.aspect, hy - was[1]) : 0; touch(hx, hy, moved, fresh, dt); was = [hx, hy]; } else { was = null; if (held && !fx) held.auto = true; sponge.visible = false; }
  if (phase !== 'wash') sponge.visible = false;

  for (const [i, e] of eggs.entries()) { if (e === picked) continue; e.m.rotation.z = Math.sin(g.t * 3 + i * 2) * 0.07; const h = Math.max(0, Math.sin(g.t * 2.2 - i * 1.1) - 0.75) * 3; e.m.position.y = h; e.m.scale.setScalar(damp(e.m.scale.x, phase === 'eggs' ? 1 : 0.001, 7, dt)); e.m.visible = e.m.scale.x > 0.02; }
  if (picked && phase === 'rub') { const k = Math.min(1, time / 0.65); picked.m.position.set(lerp(picked.x, 0, k), Math.sin(k * Math.PI) * 4 + k * 0.3, lerp(3.4, 0, k)); picked.wob = damp(picked.wob ?? 0, 0, 5, dt); picked.m.rotation.z = Math.sin(g.t * 26) * picked.wob * 0.13; picked.m.scale.setScalar(1 + k * 0.25 + picked.wob * Math.abs(Math.sin(g.t * 20)) * 0.05); cracks.visible = rub > 0.2; cracks.position.copy(picked.m.position); cracks.rotation.copy(picked.m.rotation); cracks.scale.set(picked.m.scale.x * 1.02, picked.m.scale.x, picked.m.scale.x * (0.94 + clamp(rub, 0, 1) * 0.09)); }
  if (baby) {
    const d = baby; d.mouth = 0; d.tint[0] = damp(d.tint[0], 1, 4, dt); d.tint[1] = damp(d.tint[1], 1, 4, dt); d.tint[2] = damp(d.tint[2], 1, 4, dt); d.look = on ? clamp((hx - near0(d)) * 1.2, -0.7, 0.7) : 0;
    if (phase === 'wash') { d.mouth = time < 1 ? 1 : 0; for (const q of mud) if (q.left > 0) q.m.scale.setScalar(q.s * (0.45 + 0.55 * q.left)); if (mud.every((q) => q.left <= 0)) { for (const q of mud) q.m.removeFromParent(); d.glad = 1.4; meals = 0; go('feed'); layFood(); bits.burst({ x: 0, y: 3, z: 1 }, [0xffffff, 0xbfeaff, 0xffe14d], { n: 26, speed: 6, up: 10, size: 0.25 }); if (g.playing) { sfx.coin(5); g.pop('✨', d.root.position); } } }
    if (phase === 'feed') {
      if (held?.auto) { d.head.getWorldPosition(M); held.tx = M.x; held.ty = M.y - 0.2; if (Math.hypot(held.m.position.x - M.x, held.m.position.y - M.y) < 0.9) eat(); }
      if (held) { d.mouth = 1; held.m.position.set(damp(held.m.position.x, held.tx ?? held.x, 22, dt), damp(held.m.position.y, held.ty ?? held.y, 22, dt), 5); held.m.rotation.z = Math.sin(g.t * 9) * 0.15; held.m.scale.setScalar(1.15); }
      if (fx) { fx.t += dt; d.head.getWorldPosition(M); M.y -= 0.3 * d.size; M.z += 0.6; FX[fx.k](d, fx.t, dt, M); if (fx.t > 3.1) { fx = null; Object.assign(d, { freeze: 0, puffy: 0, fly: 0, tip: 0, look: 0, size: 0.85 + (++meals / MEALS) * 0.32, glad: 0.9 }); d.root.position.x = 0; d.root.rotation.y = -0.35; ghost = null; d.sq = 0.8; if (g.playing) { sfx.grow(); g.pop(pick(['😋', '💪', '💛']), d.root.position); } if (meals >= MEALS) { clearGroup(foodsG); foods = []; go('walk'); if (g.playing) { roar(1); sfx.jingle(); } d.from = 0; } else layFood(); } }
    }
    if (phase === 'walk') { const i = family.length, k = clamp((time - 1) / 1.8, 0, 1), to = [-7.6, 7.6, 0][i]; d.walk = k > 0 && k < 1 ? 0.7 : 0; if (i === 2) d.glad = 0.3; else { d.root.position.set(lerp(0, to, k), 0.75 * (1 - k) + Math.abs(Math.sin(k * 14)) * 0.3, lerp(0, -1.5, k)); d.root.rotation.y = k < 1 && k > 0 ? Math.sign(to) * 1.2 : -Math.sign(to) * 0.35; } if (time > 3) { family.push(d); g.count('🦕', family.length); d.glad = 0; baby = null; if (family.length < BABIES) newEggs(); else { baby = null; go('party'); if (g.playing) { sfx.crash(3); g.shake(1.8); g.pop('🌋', null); } } } }
    if (baby) animate(baby, dt);
  }
  for (const d of family) { const j = fx && Math.random() < dt * 0.6; if (j) d.glad = 1; if (phase === 'party') { d.glad = 0.3; d.mouth = Math.sin(g.t * 6 + d.p) > 0.3 ? 1 : 0; d.root.rotation.y = Math.sin(g.t * 3) * 0.5; } else d.mouth = 0; animate(d, dt); }
  for (const q of foods) { q.in = Math.min(1, q.in + dt * 2.6); if (q === held) continue; const k = Math.max(0.01, q.in); q.m.position.set(damp(q.m.position.x || q.x, q.x, 9, dt), damp(q.m.position.y, q.y + Math.abs(Math.sin(g.t * 2.6 + q.x)) * 0.22, 9, dt), 6); if (q.in < 1) q.m.position.x = q.x; q.m.scale.setScalar(k * (fx ? 0.75 : 1.02)); q.m.rotation.z = Math.sin(g.t * 2 + q.x) * 0.1; }
  log.position.y = damp(log.position.y, phase === 'feed' ? -0.4 : -4, 6, dt); volcano.scale.set(1 + Math.sin(g.t * 2) * 0.01, 1 + Math.sin(g.t * 2 + 1) * 0.02, 1);
  if (Math.random() < dt * (phase === 'party' ? 0 : 1.6)) bits.puff({ x: rand(-1, 1), y: 16, z: -44 }, 0xe8dff0, { n: 1, speed: 0.6, up: 3, size: 1.5, life: 3 });
  if (phase === 'party') { if (Math.random() < dt * 30) bits.burst({ x: 0, y: 15.5, z: -40 }, [0xff5f8f, 0xffc93d, 0x45b8ff, 0x7ed957, 0xc78bff], { n: 4, speed: 9, up: 26, size: 1.4, life: 3, vz: 12 }); if (Math.random() < dt * 12) bits.puff({ x: 0, y: 15.5, z: -43 }, pick([0xff6a1f, 0xffc93d]), { n: 2, speed: 3, up: 12, size: 1.6, life: 1.2 }); if (time > 4.5 && !done) { done = true; if (g.playing) g.win(); else g.reset(); } }
  progress(); clouds.position.x = Math.sin(g.t * 0.04) * 9; bits.update(dt); const wide = phase === 'party' ? 3 : 0; g.look(0, 5 + wide * 0.5, 19 + wide, 0, 2.5 + wide * 0.8, 0, 3, dt);
};
const M = new THREE.Vector3(), near0 = (d) => { V.setFromMatrixPosition(d.root.matrixWorld).project(g.camera); return V.x; };
g.start();
