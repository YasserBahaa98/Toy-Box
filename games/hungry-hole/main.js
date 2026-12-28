// A cheeky hole with eyes. Drag it around: whatever fits, falls in. Too big? Spit something at it and it breaks into
// bites. Every time the hole grows, choose a new power. Bombs make it sick, and a bigger purple hole bites: spit at that one
// until it is small, then eat it. The town is laid out anew every round. It ends with a giant dessert and a burp.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { animalGeo, ANIMALS } from '../../shared/animals.js';
import { GEO, blob, join, vcMat, makeCrowd } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { tone, noise } from '../../shared/synth.js';
import { nextPlace, PLANT } from '../../shared/places.js';
import { clamp, damp, rand, pick, shuffle, dealer } from '../../shared/math.js';

const TAU = Math.PI * 2, W = 44, RADII = [1.05, 1.75, 2.8, 4.3, 6.1, 8.4];
const g = createGame({ id: 'hungry-hole', title: 'Hungry Hole', drag: true, buttons: [{ key: 'spit', icon: '💨', color: '#ff5f8f', tap: true }], fov: 44, far: 260, fog: [120, 250], music: { bpm: 120, root: 247 } });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 150, puffs: 60 });
const burp = (k = 1) => { tone({ f: 130 / k, f2: 60 / k, type: 'sawtooth', d: 0.5 * k, v: 0.3 }); tone({ f: 95 / k, f2: 48 / k, type: 'square', d: 0.6 * k, v: 0.12 }); noise({ d: 0.4 * k, v: 0.15, f: 300, f2: 120, q: 2 }); };
const gulp = (size) => { const f = 520 / (0.6 + size * 0.5); tone({ f, f2: f * 0.45, d: 0.13, v: 0.25 }); tone({ f: f * 0.6, f2: f * 1.5, t: 0.09, d: 0.09, v: 0.18 }); };

// ---------------------------------------------------------------- things to eat
const cone = (r, h, seg, x, y, z, hex) => cylY(0, r, h, seg, x, y, z, hex);
const wheels = (w, l, r) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(new THREE.CylinderGeometry(r, r, 0.4, 9).rotateZ(Math.PI / 2).translate(a * w, r, b * l), 0x33313f));
const car = (c) => join([bx(2, 0.8, 3.6, 0, 0.85, 0, c), bx(1.7, 0.75, 1.8, 0, 1.6, -0.2, 0xcdf0ff), bx(1.75, 0.15, 1.85, 0, 2, -0.2, c), bx(0.4, 0.25, 0.1, -0.6, 0.95, 1.82, 0xfff3a0), bx(0.4, 0.25, 0.1, 0.6, 0.95, 1.82, 0xfff3a0), ...wheels(0.95, 1.1, 0.45)]);
const tower = (c, d) => join([bx(6, 13, 6, 0, 6.5, 0, c), bx(6.6, 0.6, 6.6, 0, 13.2, 0, d), bx(2, 2, 2, 1, 14.4, 0, d), ...[0, 1, 2, 3].flatMap((f) => [-1.7, 0, 1.7].flatMap((x) => [bx(1.1, 1.5, 0.12, x, 2.6 + f * 2.9, 3.02, 0xfff0a8), bx(0.12, 1.5, 1.1, 3.02, 2.6 + f * 2.9, x, 0xbfeaff)]))]);
const petal = (c) => join([cylY(0.05, 0.05, 0.5, 4, 0, 0.25, 0, 0x4caf50), ...[0, 1, 2, 3, 4].map((i) => blob(Math.cos(i * 1.257) * 0.22, 0.55, Math.sin(i * 1.257) * 0.22, 0.17, 0.09, 0.17, c, 0)), blob(0, 0.6, 0, 0.14, 0.1, 0.14, 0xffe14d, 0)]);
const T = { // geo, size = how wide a hole it needs, tier = when it can be eaten
  flower: { tier: 0, size: 0.4, geo: () => petal(0xff7ab8) }, daisy: { tier: 0, size: 0.4, geo: () => petal(0xffffff) },
  apple: { tier: 0, size: 0.5, geo: () => join([blob(0, 0.45, 0, 0.45, 0.42, 0.45, 0xff4d4d), cylY(0.04, 0.04, 0.25, 4, 0, 0.95, 0, 0x7a4b2a), blob(0.15, 0.98, 0, 0.16, 0.05, 0.09, 0x5cc95c, 0)]) },
  duck: { tier: 0, size: 0.6, geo: () => join([blob(0, 0.4, 0, 0.5, 0.38, 0.6, 0xffd93d), blob(0, 0.95, 0.3, 0.33, 0.33, 0.33, 0xffd93d), cone(0.13, 0.3, 6, 0, 0, 0, 0xff8c2e).rotateX(Math.PI / 2).translate(0, 0.9, 0.7), ...[-1, 1].map((s) => blob(s * 0.17, 1.05, 0.55, 0.06, 0.07, 0.05, 0x1f1b2e, 0))]) },
  cone: { tier: 0, size: 0.6, geo: () => join([bx(0.9, 0.12, 0.9, 0, 0.06, 0, 0xff7a2e), cone(0.36, 1.1, 8, 0, 0.6, 0, 0xff7a2e), cylY(0.2, 0.26, 0.22, 8, 0, 0.55, 0, 0xffffff)]) },
  shell: { tier: 0, size: 0.5, geo: () => join([0, 1, 2, 3, 4].map((i) => blob(Math.sin((i - 2) * 0.45) * 0.4, 0.2, Math.cos((i - 2) * 0.45) * 0.4, 0.16, 0.16, 0.36, i % 2 ? 0xffb3c7 : 0xffe3ec, 0))) },
  ball: { tier: 0, size: 0.6, geo: () => join([blob(0, 0.55, 0, 0.55, 0.55, 0.55, 0xffffff), blob(0, 0.55, 0, 0.58, 0.2, 0.58, 0xff5f6d), blob(0, 0.95, 0, 0.3, 0.18, 0.3, 0x45b8ff)]) },
  snowball: { tier: 0, size: 0.5, geo: () => blob(0, 0.4, 0, 0.45, 0.42, 0.45, 0xffffff) },
  gift: { tier: 0, size: 0.7, geo: () => join([bx(0.9, 0.8, 0.9, 0, 0.4, 0, 0xff5f6d), bx(0.2, 0.84, 0.94, 0, 0.41, 0, 0xffe14d), bx(0.94, 0.84, 0.2, 0, 0.41, 0, 0xffe14d), blob(-0.2, 0.95, 0, 0.2, 0.12, 0.1, 0xffe14d, 0), blob(0.2, 0.95, 0, 0.2, 0.12, 0.1, 0xffe14d, 0)]) },
  bomb: { tier: 0, size: 0.6, geo: () => join([blob(0, 0.62, 0, 0.62, 0.62, 0.62, 0x2b2a38, 2), cylY(0.2, 0.2, 0.2, 7, 0, 1.25, 0, 0x55536b), cylY(0.05, 0.05, 0.35, 4, 0, 1.45, 0, 0xe8c08a), blob(0, 1.68, 0, 0.19, 0.19, 0.19, 0xffb52e, 0), ...[-1, 1].map((s) => blob(s * 0.22, 0.75, 0.53, 0.13, 0.17, 0.08, 0xff4d5e, 0))]) },
  hydrant: { tier: 1, size: 0.9, geo: () => join([cylY(0.4, 0.45, 1.1, 8, 0, 0.55, 0, 0xff4d4d), blob(0, 1.15, 0, 0.42, 0.35, 0.42, 0xff4d4d), bx(1.2, 0.3, 0.3, 0, 0.75, 0, 0xffd23f)]) },
  crate: { tier: 1, size: 1.2, geo: () => join([bx(1.5, 1.4, 1.5, 0, 0.7, 0, 0xd9a05b), bx(1.6, 0.2, 1.6, 0, 0.2, 0, 0xb87d3d), bx(1.6, 0.2, 1.6, 0, 1.25, 0, 0xb87d3d)]) },
  bush: { tier: 1, size: 1.1, geo: () => GEO.bush().scale(1.35, 1.35, 1.35) },
  castle: { tier: 1, size: 1.3, geo: () => join([bx(1.8, 0.9, 1.8, 0, 0.45, 0, 0xf2cf7e), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [cylY(0.35, 0.42, 1.6, 7, a * 0.85, 0.8, b * 0.85, 0xffe09a), cone(0.42, 0.5, 7, a * 0.85, 1.85, b * 0.85, 0xf2b84b)])]) },
  snowman: { tier: 1, size: 1.2, geo: () => join([blob(0, 0.8, 0, 1, 0.9, 1, 0xffffff), blob(0, 2.1, 0, 0.7, 0.68, 0.7, 0xffffff), cone(0.13, 0.6, 6, 0, 0, 0, 0xff8a1f).rotateX(Math.PI / 2).translate(0, 2.1, 0.9), ...[-1, 1].map((s) => blob(s * 0.25, 2.3, 0.6, 0.09, 0.1, 0.06, 0x1f1b2e, 0)), cylY(0.4, 0.4, 0.6, 9, 0, 2.95, 0, 0x4a3f6b), cylY(0.7, 0.7, 0.1, 9, 0, 2.68, 0, 0x4a3f6b)]) },
  tree: { tier: 2, size: 1.8, geo: () => GEO.tree().scale(1.5, 1.6, 1.5) }, palm: { tier: 2, size: 1.8, geo: () => GEO.palm().scale(1.5, 1.4, 1.5) }, pine: { tier: 2, size: 1.8, geo: () => GEO.pine().scale(1.5, 1.4, 1.5) },
  car: { tier: 2, size: 2.1, geo: () => car(0xff5f6d) }, taxi: { tier: 2, size: 2.1, geo: () => car(0xffc93d) }, van: { tier: 2, size: 2.1, geo: () => car(0x45b8ff) },
  brolly: { tier: 2, size: 2, geo: () => join([cylY(0.08, 0.08, 2.6, 5, 0, 1.3, 0, 0xffffff), ...Array.from({ length: 8 }, (_, i) => paint(new THREE.ConeGeometry(2, 0.9, 1, 1, true, (i * TAU) / 8, TAU / 8).translate(0, 2.7, 0), i % 2 ? 0xffffff : 0xff5f8f))]) },
  house: { tier: 3, size: 3, geo: () => GEO.house().scale(1.35, 1.35, 1.35) },
  bus: { tier: 3, size: 3.2, geo: () => join([bx(2.8, 2.4, 6.8, 0, 1.9, 0, 0xffb52e), bx(2.86, 0.9, 5.8, 0, 2.4, -0.2, 0xcdf0ff), bx(2.4, 1.1, 0.1, 0, 2.3, 3.42, 0xcdf0ff), bx(2.86, 0.2, 6.86, 0, 1.3, 0, 0x33313f), ...wheels(1.3, 2.1, 0.65)]) },
  igloo: { tier: 3, size: 3, geo: () => join([blob(0, 0, 0, 3, 2.6, 3, 0xe8f6ff, 2), blob(0, 0, 2.7, 1.2, 1.4, 1, 0xcfeaff, 1), blob(0, 0, 3.3, 0.8, 1, 0.6, 0x4a5a80, 1)]) },
  boat: { tier: 3, size: 3, geo: () => join([blob(0, 0.9, 0, 1.6, 0.9, 3.2, 0xff5f6d, 2), bx(2.3, 0.2, 4.6, 0, 1.6, 0, 0xffe3b0), cylY(0.1, 0.1, 5, 5, 0, 4, 0, 0xb87d3d), paint(new THREE.ConeGeometry(1.9, 4, 3).scale(1, 1, 0.12).rotateY(Math.PI / 2).translate(0, 4.4, 0), 0xffffff)]) },
  towerA: { tier: 4, size: 4.6, geo: () => tower(0xff9f7a, 0xd96a4a) }, towerB: { tier: 4, size: 4.6, geo: () => tower(0x9b8cff, 0x6a5ad9) },
  wheel: { tier: 4, size: 5, geo: () => join([paint(new THREE.TorusGeometry(5, 0.3, 5, 24).translate(0, 7, 0), 0xffffff), ...[0, 1, 2, 3].map((i) => bx(0.25, 10, 0.25, 0, 0, 0, 0xffd23f).rotateZ((i * Math.PI) / 4).translate(0, 7, 0)), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => blob(Math.cos((i * TAU) / 8) * 5, 7 + Math.sin((i * TAU) / 8) * 5 - 0.6, 0, 0.9, 0.8, 0.9, [0xff5f6d, 0x45b8ff, 0x7ed957, 0xc78bff][i % 4])), ...[-1, 1].map((s) => bx(0.5, 8, 0.5, 0, 0, 0, 0x6a5ad9).rotateZ(s * 0.4).translate(-s * 1.5, 3.5, 0.6))]) },
  cake: { tier: 5, size: 7.4, geo: () => join([cylY(7, 7, 4, 24, 0, 2, 0, 0xffc9dd), cylY(7.2, 7.2, 0.8, 24, 0, 4.2, 0, 0xffffff), cylY(4.8, 4.8, 3.4, 20, 0, 6, 0, 0xffe39a), cylY(5, 5, 0.7, 20, 0, 7.8, 0, 0xff8ab5), cylY(2.7, 2.7, 3, 16, 0, 9.4, 0, 0xc7a0ff), ...Array.from({ length: 14 }, (_, i) => blob(Math.cos((i * TAU) / 14) * 6.2, 4.9, Math.sin((i * TAU) / 14) * 6.2, 0.6, 0.6, 0.6, i % 2 ? 0xff4d6d : 0x7ed957)), ...[-1, 0, 1].flatMap((x) => [cylY(0.2, 0.2, 1.8, 6, x * 1.4, 11.8, 0, 0x45b8ff), blob(x * 1.4, 13, 0, 0.28, 0.5, 0.28, 0xffa62b)])]) },
  sundae: { tier: 5, size: 7.4, geo: () => join([cylY(6.6, 3.2, 6, 18, 0, 3, 0, 0xe0a35c), cylY(7, 7, 0.9, 18, 0, 6.2, 0, 0xf2bf7a), blob(-2.8, 8.4, 1.4, 3.8, 3.6, 3.8, 0xffa9c9, 2), blob(2.8, 8.4, 1.2, 3.8, 3.6, 3.8, 0xb7f0c8, 2), blob(0, 8.8, -2.4, 3.8, 3.6, 3.8, 0x8a5a3a, 2), blob(0, 12, 0, 3.3, 2.6, 3.3, 0xffffff, 2), blob(0, 15, 0, 1.2, 1.2, 1.2, 0xff3b5c)]) },
  donut: { tier: 5, size: 7.4, geo: () => join([paint(new THREE.TorusGeometry(4.6, 2.5, 10, 26).rotateX(Math.PI / 2).translate(0, 2.6, 0), 0xe0a35c), paint(new THREE.TorusGeometry(4.6, 2.55, 7, 26, TAU).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(0, 3.7, 0), 0x7fd6ff), ...Array.from({ length: 26 }, (_, i) => bx(0.3, 0.3, 1, 0, 0, 0, [0xff5f6d, 0xffe14d, 0xffffff, 0xc78bff][i % 4]).rotateY(i * 1.7).translate(Math.cos(i * 0.97) * (3.4 + (i % 3)), 5.45 - Math.abs((i % 3) - 1) * 0.12, Math.sin(i * 0.97) * (3.4 + (i % 3))))]) },
};
for (const k of ['cactus', 'lolly', 'cane', 'shroom', 'crystal', 'autumn', 'spooky', 'vent', 'coral']) T[k] = { tier: 2, size: 1.8, geo: () => PLANT[k]().clone().scale(1.35, 1.35, 1.35) }; T.pumpkin = { tier: 1, size: 1, geo: () => PLANT.pumpkin().clone().scale(1.4, 1.4, 1.4) };
const beasts = shuffle(ANIMALS).slice(0, 5); beasts.forEach((k) => { T[k] = { tier: 1, size: 1.25, beast: true, geo: () => animalGeo(k).clone().scale(1.25, 1.25, 1.25) }; });
for (const t of Object.values(T)) t.crowd = makeCrowd(scene, t.geo(), vcMat, t.tier < 2 ? 90 : 34);
/** What stands in this town: some of everything, in a new mix and with the plants of the place. */
function newTown() {
  const P = nextPlace(), some = (list, n, many) => shuffle(list).slice(0, n).map((k) => [k, many]), trees = [...new Set(P.plants)].map((k) => [k, 11]);
  return { name: P.name, sky: P.sky, land: P.land, path: new THREE.Color(P.dirt).lerp(new THREE.Color(P.land), 0.25), dash: 0xffffff, cars: shuffle(['car', 'taxi', 'van', 'taxi', 'car']).slice(0, 4), bus: Math.random() < 0.6, last: pickLast(),
    mix: [...some(['flower', 'daisy', 'apple', 'cone', 'shell', 'ball', 'snowball', 'gift'], 5, 12), ['duck', 8], ['bomb', 9], ...some(['hydrant', 'crate', 'bush', 'castle', 'snowman', 'pumpkin'], 4, 9), ...trees, ...some(['brolly', 'palm', 'tree', 'pine'], 1, 7), ...some(['house', 'igloo', 'boat', 'house'], 2, 5), ...some(['towerA', 'towerB', 'wheel', 'towerA'], 3, 2)] };
}
const pickLast = dealer(['cake', 'sundae', 'donut']);

// ---------------------------------------------------------------- the ground, and the trick that makes a real hole in it
// Ground and roads are painted first without depth. Then an invisible ring around the hole writes depth, so
// things that sink are cut off by the ground everywhere except inside the hole.
const flat = (geo, m, order) => { const o = new THREE.Mesh(geo, m); o.renderOrder = order; o.frustumCulled = false; scene.add(o); return o; };
const land = flat(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ depthWrite: false, depthTest: false }), -10);
const slab = (w, d, x, z) => paint(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0, z), 0xffffff), BX = [-27, 27], BZ = [-27, 27]; // two streets each way
const roads = flat(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ depthWrite: false, depthTest: false }), -9), dashes = flat(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ depthWrite: false, depthTest: false }), -8);
function pave() {
  for (const B of [BX, BZ]) { B[0] = -rand(17, 34); B[1] = rand(26, 36); } roads.geometry.dispose(); dashes.geometry.dispose();
  roads.geometry = join([...BX.map((x) => slab(6, 200, x, 0)), ...BZ.map((z) => slab(200, 6, 0, z)), paint(new THREE.CircleGeometry(11, 28).rotateX(-Math.PI / 2), 0xffffff)]); dashes.geometry = join(Array.from({ length: 24 }, (_, i) => [...BX.map((x) => slab(0.35, 2, x, -46 + i * 4)), ...BZ.map((z) => slab(2, 0.35, -46 + i * 4, z))]).flat());
}
const dark = makeCrowd(scene, new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2).translate(0.25, 0.04, 0.2), new THREE.MeshBasicMaterial({ color: 0x24304a, transparent: true, opacity: 0.2, depthWrite: false }), 420);
const hole = new THREE.Group(); scene.add(hole);
const layer = (geo, m, order) => { const o = new THREE.Mesh(geo, m); o.renderOrder = order; hole.add(o); return o; };
layer(new THREE.RingGeometry(1, 220, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false }), -7);
const shaft = new THREE.CylinderGeometry(1, 0.9, 2.4, 40, 4, true).translate(0, -1.2, 0), sc = new Float32Array(shaft.attributes.position.count * 3), C1 = new THREE.Color(0xff8fb0), C2 = new THREE.Color(0x3a0f2c), C = new THREE.Color();
for (let i = 0; i < sc.length / 3; i++) C.lerpColors(C1, C2, clamp(-shaft.attributes.position.getY(i) / 1.7, 0, 1)).toArray(sc, i * 3);
shaft.setAttribute('color', new THREE.BufferAttribute(sc, 3));
layer(shaft, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), -6);
layer(new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2).translate(0, -2.35, 0), new THREE.MeshBasicMaterial({ color: 0x2a0a20 }), -6);
layer(new THREE.RingGeometry(0.97, 1.13, 40).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new THREE.MeshBasicMaterial({ color: 0xff5f8f }), -5);
const eyes = [-1, 1].map((s) => {
  const e = new THREE.Group(); e.position.set(s * 0.42, 0.42, -1.02); hole.add(e);
  e.add(new THREE.Mesh(join([blob(0, 0, 0, 0.37, 0.4, 0.34, 0xffffff, 2), blob(0, -0.3, 0, 0.3, 0.2, 0.3, 0xff5f8f)]), vcMat));
  const p = new THREE.Mesh(join([blob(0, 0, 0.27, 0.2, 0.22, 0.12, 0x1f1b2e, 1), blob(0.07, 0.09, 0.37, 0.07, 0.07, 0.04, 0xffffff, 0)]), vcMat); e.add(p); e.p = p; return e;
});
const tongue = new THREE.Mesh(join([blob(0, 0, 0.35, 0.3, 0.09, 0.5, 0xff4d7d, 1), blob(0, 0.03, 0.75, 0.3, 0.09, 0.24, 0xff6f97, 1)]), vcMat); tongue.position.set(0, 0.02, 0.75); hole.add(tongue);

// ---------------------------------------------------------------- powers: chosen at every growth, and lying about as snacks
const PICKS = { magnet: '🧲', chilli: '🌶️', wind: '🌪️', twin: '👶', triple: '💥', eyes: '😍' };
const baby = new THREE.Group(); scene.add(baby); // the twin: a small hole that hops along and eats the small things
baby.add(new THREE.Mesh(join([paint(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).translate(0, 0.05, 0), 0x3a0f2c), paint(new THREE.RingGeometry(0.95, 1.2, 20).rotateX(-Math.PI / 2).translate(0, 0.06, 0), 0x45b8ff), ...[-1, 1].flatMap((s) => [blob(s * 0.42, 0.42, -1, 0.36, 0.4, 0.32, 0xffffff), blob(s * 0.42, 0.45, -0.75, 0.18, 0.2, 0.1, 0x1f1b2e)])]), vcMat));
const rival = new THREE.Mesh(join([paint(new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2).translate(0, 0.05, 0), 0x1d0f33), paint(new THREE.RingGeometry(0.93, 1.16, 22).rotateX(-Math.PI / 2).translate(0, 0.06, 0), 0x9b5de5), ...Array.from({ length: 9 }, (_, i) => paint(new THREE.ConeGeometry(0.13, 0.4, 4).rotateX(-1).translate(0, 0.16, -0.8).rotateY((i / 9) * TAU), 0xffffff)), ...[-1, 1].flatMap((s) => [blob(s * 0.42, 0.45, -1, 0.36, 0.4, 0.32, 0xffffff), blob(s * 0.38, 0.42, -0.73, 0.16, 0.2, 0.1, 0xd92b4b), bx(0.62, 0.14, 0.2, 0, 0, 0, 0x4a2380).rotateZ(s * 0.45).translate(s * 0.42, 0.82, -0.78)])]), vcMat); scene.add(rival);
const swirl = new THREE.Mesh(join([0, 1, 2, 3, 4].map((i) => paint(new THREE.TorusGeometry(0.5 + i * 0.32, 0.12, 4, 14, 5).rotateX(Math.PI / 2).rotateY(i * 1.3).translate(Math.sin(i) * 0.15, 0.4 + i * 0.75, 0), i % 2 ? 0xffffff : 0xbfe6ff))), vcMat); scene.add(swirl);
const POWER = {
  chilli: { icon: '🌶️', geo: join([blob(0, 0.9, 0, 0.45, 0.9, 0.45, 0xff2e2e), blob(0.2, 0.25, 0, 0.25, 0.4, 0.25, 0xff2e2e), blob(0, 1.8, 0, 0.3, 0.16, 0.3, 0x3fae49), cylY(0.07, 0.07, 0.5, 5, 0, 2, 0, 0x3fae49)]) },
  magnet: { icon: '🧲', geo: join([paint(new THREE.TorusGeometry(0.75, 0.27, 7, 14, Math.PI).translate(0, 1.2, 0), 0xff3b4e), ...[-1, 1].flatMap((s) => [bx(0.5, 0.6, 0.5, s * 0.75, 0.9, 0, 0xff3b4e), bx(0.52, 0.4, 0.52, s * 0.75, 0.42, 0, 0xffffff)])]) },
};
const gifts = Object.entries(POWER).flatMap(([kind, p]) => [0, 1].map(() => { const o = new THREE.Mesh(p.geo, vcMat); scene.add(o); return { kind, o, wait: 0 }; }));

function power(kind) {
  sfx.whee(); if (g.playing) g.pop(PICKS[kind], pos);
  if (kind === 'chilli') turbo = 14; else if (kind === 'magnet') magnet = 14; else if (kind === 'twin') { twin = true; baby.position.copy(pos); } else if (kind === 'wind') { wind = true; swirl.position.copy(pos); } else if (kind === 'triple') triple = true;
  else for (const t of things) if (t.state === 'walk') t.love = 14; // everybody comes running to you
}

// ---------------------------------------------------------------- spitting: shoot the last bite at something big
g.press = (key) => { if (key === 'spit') spit(); };
function spit() {
  if (reload > 0 || ending) return;
  const ammo = gone.filter((t) => t !== big && t.size < 2.6); if (!ammo.length) { sfx.squish(); wobble = 1; bits.puff({ x: pos.x, y: 0.5, z: pos.z }, 0xbfeaff, { n: 6, speed: 2, up: 7, size: 0.3 }); return; }
  reload = 0.35; let best = null, bd = 1e9; const evil = foe.wait <= 0 && foe.big && Math.hypot(foe.x - pos.x, foe.z - pos.z) < 24 + r * 4;
  for (const t of things) { if (t.state !== 'still' || fits(t) || t === big) continue; const d = Math.hypot(t.o.position.x - pos.x, t.o.position.z - pos.z) - t.size; if (d < 16 + r * 4 && d < bd) { bd = d; best = t; } }
  if (!best) for (const t of things) { if (t.state !== 'still' || t === big) continue; const d = Math.hypot(t.o.position.x - pos.x, t.o.position.z - pos.z); if (d < 12 + r * 3 && d > r && d < bd) { bd = d; best = t; } }
  if (evil) best = foe;
  for (let i = 0; i < (triple ? 3 : 1) && ammo.length; i++) {
    const t = ammo.splice(ammo.length - 1 - i, 1)[0] ?? ammo.pop(); if (!t) break; gone.splice(gone.indexOf(t), 1); t.state = 'shot'; t.o.visible = true; t.o.position.set(pos.x, 0, pos.z); t.o.scale.setScalar(1);
    const a = rand(TAU), to = best === foe ? foe : best?.o.position; shots.push(t); t.time = 0; t.aim = best; t.from = [pos.x, pos.z]; t.to = to ? [to.x + (i ? rand(-3, 3) : 0), to.z + (i ? rand(-3, 3) : 0)] : [pos.x + Math.sin(a) * 9, pos.z + Math.cos(a) * 9];
  }
  tone({ f: 200, f2: 700, type: 'square', d: 0.12, v: 0.08 }); noise({ d: 0.12, v: 0.25, f: 700, f2: 2200, q: 1.5 }); wobble = 1; bits.puff({ x: pos.x, y: 0.6, z: pos.z }, 0xffffff, { n: 6, speed: 2.5, up: 6, size: 0.2 + r * 0.1 });
}
function smash(t) { // broken into bites: little things that fit
  t.state = 'broken'; t.o.visible = t.d.visible = false; sfx.crash(1.5); g.shake(0.6); const p = t.o.position; bits.puff(p, 0xfff1c9, { n: 12, speed: 5, up: 6, size: 1 }); bits.burst({ x: p.x, y: 2, z: p.z }, [0xff9f7a, 0xffe3b0, 0xffffff, 0x9b8cff], { n: 24, speed: 8, up: 12, size: 0.5 }); if (g.playing) g.pop(pick(['CRASH!', '💥', 'BOOM!']), p);
  const n = Math.min(8, 3 + Math.round(t.size * 1.2)), kinds = ['apple', 'duck', 'gift', 'crate', 'ball'].filter((k) => T[k].size < r);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = add(pick(kinds), p.x, p.z), v = rand(2.5, 6); b.state = 'fly'; b.bit = true; b.val = t.val / n; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = rand(8, 14); b.d.visible = false; }
}

// ---------------------------------------------------------------- a round
let slow, foe, sick, eventT, things, theme, stage, r, showR, eaten, food, need, turbo, magnet, big, shots, twin, wind, triple, reload, wobble, tease, gone, ending, burps, blink, stageT, bite;
const pos = new THREE.Vector3(), vel = new THREE.Vector3(), aim = new THREE.Vector3(), ray = new THREE.Vector3();
const free = (x, z, size) => things.every((t) => (t.o.position.x - x) ** 2 + (t.o.position.z - z) ** 2 > (t.size + size + 0.3) ** 2);
const onRoad = (x, z, size) => BX.some((q) => Math.abs(x - q) < 3 + size) || BZ.some((q) => Math.abs(z - q) < 3 + size);
function add(kind, x, z, ry = rand(TAU)) {
  const k = T[kind], o = k.crowd.add(), d = dark.add(); o.position.set(x, 0, z); o.rotation.set(0, ry, 0); o.scale.setScalar(1); d.position.set(x, 0, z); d.scale.setScalar(k.size * 0.95);
  const t = { kind, o, d, size: k.size, tier: k.tier, beast: k.beast, val: k.size ** 1.3, state: 'still', vx: 0, vy: 0, vz: 0, p: rand(9), home: [x, z] }; things.push(t); return t;
}
g.reset = () => {
  theme = newTown(); pave(); g.sky(...theme.sky); g.air(theme.name); land.material.color.set(theme.land); roads.material.color.set(theme.path); dashes.material.color.set(theme.dash);
  for (const t of Object.values(T)) t.crowd.clear(); dark.clear(); things = []; gone = [];
  pos.set(0, 0, 21); vel.set(0, 0, 0);
  big = add(theme.last, 0, 0, 0);
  for (const [kind, n] of [...theme.mix].reverse()) {
    let left = n;
    for (let tries = 0; left > 0 && tries < 900; tries++) {
      const s = T[kind].size, x = rand(-W, W), z = rand(-W, W); if (onRoad(x, z, s) || !free(x, z, s) || (T[kind].tier > 1 && Math.hypot(x, z - 21) < 9)) continue;
      add(kind, x, z, T[kind].tier > 2 ? (Math.floor(rand(4)) * Math.PI) / 2 : undefined); left--;
      // small things stand in little rows, so there is always a trail to follow
      if (T[kind].tier === 0) { const a = rand(TAU); for (let k = 1; k < 4 && left > 0; k++) { const x2 = x + Math.cos(a) * k * 1.7, z2 = z + Math.sin(a) * k * 1.7; if (Math.abs(x2) < W && Math.abs(z2) < W && free(x2, z2, s)) { add(kind, x2, z2); left--; } } }
    }
  }
  for (let i = 0; i < 8; i++) add('duck', Math.cos(i * 0.785) * 4.5, 21 + Math.sin(i * 0.785) * 4.5); // breakfast
  for (let i = 0; i < 26; i++) for (let k = 0; k < 40; k++) { const x = rand(-W, W), z = rand(-W, W); if (!free(x, z, 1.3)) continue; add(beasts[i % 5], x, z).state = 'walk'; break; }
  theme.cars.forEach((c, i) => { for (let k = 0; k < 2; k++) { const t = add(c, 0, 0); t.state = 'drive'; t.lane = i; t.at = k * 48 + i * 9; } });
  if (theme.bus) { const t = add('bus', 0, 0); t.state = 'drive'; t.lane = 1; t.at = 28; }
  need = RADII.slice(0, 5).map((_, s) => things.filter((t) => t.tier <= s).reduce((a, t) => a + t.val, 0) * [0.4, 0.36, 0.34, 0.36, 0.42][s]);
  gifts.forEach((p, i) => { p.wait = 0; p.o.visible = true; placeGift(p, i); });
  slow = stage = 0; r = showR = RADII[0]; eaten = food = turbo = magnet = wobble = tease = burps = stageT = bite = 0; ending = 0; blink = 2; shots = []; twin = wind = triple = false; reload = sick = 0; eventT = rand(14, 20); foe = { wait: 12, x: 0, z: 0, size: 0, big: true, ate: 0, to: null, daze: 0 }; rival.visible = false; g.button('spit', '💨', false);
  g.count('😋', 0); g.progress(0, '🕳️'); cam(0, true);
};
function placeGift(p) { for (let k = 0; k < 60; k++) { const x = rand(-W * 0.8, W * 0.8), z = rand(-W * 0.8, W * 0.8); if (Math.hypot(x, z) > 13 && Math.hypot(x - pos.x, z - pos.z) > 14 && free(x, z, 1)) { p.o.position.set(x, 0.3, z); return; } } p.o.position.set(-20, 0.3, 14); }
function cam(dt, snap) { const d = 13 + showR * 5.2; g.look(pos.x * 0.94, d * 0.9, pos.z + d * 0.72, pos.x * 0.94, 0, pos.z - showR * 0.3, 5, dt, snap); }

/** Taking long? Then the tummy fills up by itself, slowly, and the last big thing comes sliding over. */
function help(dt) {
  if (g.idle > 5 || (slow += dt) < 15) return;
  if (stage < 5) food += ((need[stage] - (need[stage - 1] ?? 0)) * dt) / 18;
  else if (big.state === 'still') { const p = big.o.position, dx = pos.x - p.x, dz = pos.z - p.z, d = Math.hypot(dx, dz) || 1; p.x += (dx / d) * 6 * dt; p.z += (dz / d) * 6 * dt; big.d.position.set(p.x, big.d.position.y, p.z); p.y = Math.abs(Math.sin(g.t * 9)) * 0.5; }
}
const fits = (t) => t.size < r * 0.97 && (t !== big || stage === 5);
function swallow(t, into = pos) {
  if (t.kind === 'bomb') { if (into === pos && sick <= 0) poison(t); return; }
  t.state = 'fall'; t.into = into; t.vy = 1.5; t.d.visible = false; gulp(t.size); wobble = Math.min(1, wobble + 0.35 + t.size * 0.1);
  if (!g.playing && g.state !== 'title') return;
  eaten++; food += t.val; if (g.playing) g.count('😋', eaten);
  if (t.beast) { sfx.giggle(); if (Math.random() < 0.4) g.pop(pick(['🙈', '😂', '🤪', 'Wheee!']), pos); }
  else if (t.size > 2.5) { g.shake(0.5); sfx.crash(1.3); g.pop(pick(['😋', 'YUM!', 'GULP!', '🤯']), pos); }
  if (t === big) { ending = 0.001; g.shake(1); g.slowmo(0.35, 0.9); g.pop('😱', pos); return; }
  while (stage < 5 && food >= need[stage]) {
    stage++; slow = 0; r = RADII[stage]; stageT = 1; sfx.grow(); g.slowmo(0.45, 0.5); g.shake(0.4); if (stage < 5) burp(0.8);
    g.pop(['', 'BIG!', 'BIGGER!', 'HUGE!', 'MEGA!', '👑 GIANT! 👑'][stage], pos);
    if (g.playing && stage < 5) { const three = shuffle(Object.keys(PICKS).filter((k) => !(k === 'twin' && twin) && !(k === 'wind' && wind) && !(k === 'triple' && triple))).slice(0, 3); g.later(0.7, () => g.choose(three.map((k) => ({ icon: PICKS[k] })), (i) => power(three[i]), { low: true })); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; bits.puff({ x: pos.x + Math.cos(a) * r, y: 0.3, z: pos.z + Math.sin(a) * r }, 0xfff1c9, { n: 1, speed: 3, up: 3, size: 0.3 + r * 0.12 }); }
  }
}

/** Lose what was eaten last: it flies out again. */
function spill(n) { for (let i = 0; i < n; i++) { const at = gone.findLastIndex((t) => t !== big && t.size < 2.6); if (at < 0) return; const t = gone.splice(at, 1)[0], a = rand(TAU), v = rand(5, 9) + r; food = Math.max(need[stage - 1] ?? 0, food - t.val); eaten--; Object.assign(t, { state: 'fly', vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(12, 18) }); t.o.visible = true; t.o.scale.setScalar(1); t.o.position.set(pos.x, 0, pos.z); } g.count('😋', eaten); }
function poison(t) { t.state = 'broken'; t.o.visible = t.d.visible = false; sfx.boom(); g.shake(1); g.slowmo(0.4, 0.4); bits.puff({ x: pos.x, y: 0.6, z: pos.z }, 0x4a4757, { n: 16, speed: 5, up: 10, size: 0.5 + r * 0.2, life: 1.3 }); bits.puff({ x: pos.x, y: 0.6, z: pos.z }, 0xffa62b, { n: 10, speed: 6, up: 8, size: 0.4 + r * 0.2 }); wobble = 1; if (!g.playing) return; sick = 3.4; g.oops('💣🤢', pos, 1); spill(6); }
/** The purple hole: comes for you while it is bigger. Spit makes it small, and then it is food. */
function rivalMove(dt) {
  const f = foe; if (f.wait > 0) { f.wait -= g.idle < 5 ? dt : 0; if (f.wait <= 0) { const a = rand(TAU); f.x = clamp(pos.x + Math.cos(a) * (18 + r * 3), -W, W); f.z = clamp(pos.z + Math.sin(a) * (18 + r * 3), -W, W); f.big = true; f.size = 0.1; f.daze = 0; rival.visible = true; [200, 170, 140].forEach((q, i) => tone({ f: q, type: 'sawtooth', t: i * 0.14, d: 0.13, v: 0.12 })); g.pop('😈', { x: f.x, y: 1, z: f.z }); } return; }
  f.size = damp(f.size, f.big ? Math.min(r * 1.25, r + 1.2) : r * 0.55, 4, dt); f.daze = Math.max(0, f.daze - dt); const dx = pos.x - f.x, dz = pos.z - f.z, d = Math.hypot(dx, dz) || 1; let vx = 0, vz = 0, v = 0;
  if (f.daze > 0) v = 0; else if (!f.big) { v = 5 + r * 1.2; vx = -dx / d + Math.sin(g.t * 2) * 0.7; vz = -dz / d + Math.cos(g.t * 2.6) * 0.7; } else if (sick <= 0 && g.idle < 4 && d < 26 + r * 4) { v = 4.6 + r * 1.25; vx = dx / d; vz = dz / d; } else { v = 4; vx = Math.sin(g.t * 0.6); vz = Math.cos(g.t * 0.8); }
  f.x = clamp(f.x + vx * v * dt, -W, W); f.z = clamp(f.z + vz * v * dt, -W, W);
  if (f.big && f.ate < 22) for (const t of things) if ((t.state === 'still' || t.state === 'walk') && t.tier < 1 && t.kind !== 'bomb' && Math.hypot(t.o.position.x - f.x, t.o.position.z - f.z) < f.size * 0.8) { f.ate++; t.state = 'fall'; t.into = f; t.vy = 1; t.d.visible = false; break; }
  if (f.big && f.daze <= 0 && d < (f.size + r) * 0.75 && sick <= 0) { f.daze = 4; const k = 7 + r; vel.set((dx / d) * k * 3, 0, (dz / d) * k * 3); sick = 1.1; wobble = 1; sfx.crash(1); g.oops('😈🦷', pos, 0.9); spill(7); g.later(0.5, () => sfx.giggle()); }
  else if (!f.big && d < r * 0.95) { f.wait = rand(16, 24); rival.visible = false; burp(1); g.shake(0.6); g.pop('😋👑', pos); food += (need[stage] - (need[stage - 1] ?? 0)) * 0.3 || 0; f.ate = 0; eaten += 5; g.count('😋', eaten); bits.burst(pos, [0x9b5de5, 0xffffff, 0xffe14d], { n: 26, speed: 6 + r, up: 12, size: 0.3 + r * 0.08 }); if (Math.random() < 0.5) magnet = 6; else turbo = 5; }
  rival.position.set(f.x, 0.04 + (f.daze ? 0 : Math.abs(Math.sin(g.t * 8)) * 0.2), f.z); rival.rotation.y = f.daze ? g.t * 9 : Math.sin(g.t * 3) * 0.3; rival.scale.setScalar(Math.max(0.05, f.size));
}
/** Now and then something falls from the sky. */
function surprise() { const k = pick(['duck', 'gift', 'ball', 'bomb', 'apple']); eventT = rand(16, 24); sfx.whee(); g.pop({ duck: '🦆🌧️', gift: '🎁🌧️', ball: '🏐🌧️', bomb: '💣🌧️', apple: '🍎🌧️' }[k], null); for (let i = 0; i < (k === 'bomb' ? 5 : 12); i++) { const a = rand(TAU), q = r + rand(3, 13), t = add(k, clamp(pos.x + Math.cos(a) * q, -W, W), clamp(pos.z + Math.sin(a) * q, -W, W)); t.state = 'fly'; t.vy = 0; t.o.position.y = 22 + i * 2; t.d.visible = false; } }

function hunt(at, size, far) { let best = null, bd = 1e9; for (const t of things) { if ((t.state !== 'still' && t.state !== 'walk') || t.size > size || t.kind === 'bomb') continue; const p = t.o.position, d = Math.hypot(p.x - at.x, p.z - at.z) + Math.hypot(p.x - pos.x, p.z - pos.z) * 0.5; if (far === 2 && Math.hypot(p.x - pos.x, p.z - pos.z) < r + 3) continue; if (d < bd) { bd = d; best = t; } } return best; }
function chase(at, t, v, dt, size) { if (!t) return; const p = t.o.position, d = Math.hypot(p.x - at.x, p.z - at.z); if (d < size * 0.9) { swallow(t, at); return; } at.x += ((p.x - at.x) / d) * v * dt; at.z += ((p.z - at.z) / d) * v * dt; }

g.update = (dt) => {
  const own = g.playing, demo = g.state === 'title';
  // ------------------------------------------------ steering: to the finger, or to the nearest snack
  let speed = (7.5 + r * 2.1) * (turbo > 0 ? 1.75 : 1) * (sick > 0 ? 0.45 : 1); sick = Math.max(0, sick - dt); if (g.playing && !ending) { rivalMove(dt); help(dt); eventT -= g.idle < 5 ? dt : 0; if (eventT < 0) surprise(); } if (sick > 0 && Math.random() < dt * 12) bits.puff({ x: pos.x + rand(-r, r) * 0.6, y: 0.4, z: pos.z }, 0x9be05c, { n: 1, up: 4, size: 0.25 + r * 0.1 }); aim.set(0, 0, 0);
  if (g.finger.on) {
    ray.set(g.finger.x, g.finger.y, 0.5).unproject(g.camera).sub(g.camera.position); const k = -g.camera.position.y / ray.y;
    aim.set(g.camera.position.x + ray.x * k - pos.x, 0, g.camera.position.z + ray.z * k - pos.z); const d = aim.length(); aim.multiplyScalar(d < 0.2 ? 0 : (Math.min(1, d / 3) * speed) / d);
  } else if (demo && !ending) {
    let best = null, bd = 1e9; for (const t of things) { if (t.state === 'fall' || t.state === 'gone' || t.state === 'broken' || t.kind === 'bomb' || !fits(t)) continue; const d = Math.hypot(t.o.position.x - pos.x, t.o.position.z - pos.z) - t.size * 2.5; if (d < bd) { bd = d; best = t; } }
    if (best) { aim.set(best.o.position.x - pos.x, 0, best.o.position.z - pos.z); const d = aim.length() || 1; aim.multiplyScalar((speed * 0.8) / Math.max(d, 1)); }
  }
  if (ending) aim.set(0, 0, 0);
  vel.lerp(aim, 1 - Math.exp(-9 * dt)); pos.addScaledVector(vel, dt); pos.x = clamp(pos.x, -W, W); pos.z = clamp(pos.z, -W, W);
  turbo = Math.max(0, turbo - dt); magnet = Math.max(0, magnet - dt); tease -= dt; stageT = Math.max(0, stageT - dt); wobble = damp(wobble, 0, 5, dt); bite = Math.max(0, bite - dt);
  showR = damp(showR, sick > 0 ? r * 0.8 : r, 5, dt);

  // ------------------------------------------------ everything in town
  const reach = magnet > 0 ? r * 2.6 + 2 : r * 1.12;
  for (const t of things) {
    if (t.state === 'gone' || t.state === 'broken') continue;
    const o = t.o, p = o.position;
    if (t.state === 'fall') {
      t.vy -= 30 * dt; p.y += t.vy * dt; const k = 1 - Math.exp(-7 * dt); p.x += (t.into.x - p.x) * k; p.z += (t.into.z - p.z) * k; o.rotation.x += dt * (2.2 / t.size); o.rotation.z += dt * (1.6 / t.size);
      if (p.y < -r * 2.2 - t.size * 1.2) { t.state = 'gone'; o.visible = false; gone.push(t); bits.puff({ x: pos.x, y: 0.2, z: pos.z }, 0xffe9f0, { n: 3, speed: 1.5 + r * 0.5, up: 2, size: 0.15 + t.size * 0.12 }); bits.burst({ x: pos.x, y: 0.2, z: pos.z }, [0xff5f6d, 0xffe14d, 0x7ed957, 0x45b8ff], { n: 4, speed: 2 + r, up: 7, size: 0.12 + t.size * 0.07 }); }
      continue;
    }
    if (t.state === 'shot') {
      t.time += dt * 1.9; const k = Math.min(1, t.time); p.set(t.from[0] + (t.to[0] - t.from[0]) * k, Math.sin(k * Math.PI) * (4 + r) + k * 1.5, t.from[1] + (t.to[1] - t.from[1]) * k); o.rotation.x += dt * 14;
      if (k >= 1) { shots.splice(shots.indexOf(t), 1); const q = t.aim; if (q === foe) { if (foe.big && foe.wait <= 0 && Math.hypot(foe.x - p.x, foe.z - p.z) < foe.size + 3.5) { foe.big = false; foe.daze = 2.2; sfx.crash(1.2); g.shake(0.6); if (g.playing) g.pop('😵‍💫', p); bits.burst(p, [0x9b5de5, 0xffffff], { n: 18, speed: 7, up: 10, size: 0.4 }); } else sfx.boing(); } else if (q?.state === 'still' && Math.hypot(q.o.position.x - p.x, q.o.position.z - p.z) < q.size + 2) { q.hits = (q.hits ?? 0) + 1; if (q.size < 2.5 || q.hits >= (q.size > 4 ? 3 : 2)) smash(q); else { sfx.crash(0.8); g.shake(0.3); q.shook = 0.8; if (g.playing) g.pop(pick(['BONK!', '🤕', 'POW!']), p); } } else sfx.boing(); t.state = 'fly'; t.vx = rand(-3, 3); t.vz = rand(-3, 3); t.vy = 8; }
      continue;
    }
    if (t.state === 'fly') { t.vy -= 24 * dt; p.x += t.vx * dt; p.y += t.vy * dt; p.z += t.vz * dt; o.rotation.x += dt * 5; if (p.y < 0 && t.vy < 0) { p.y = 0; o.rotation.set(0, rand(TAU), 0); t.state = burps ? 'party' : t.beast ? 'walk' : 'still'; t.d.visible = true; p.x = clamp(p.x, -W, W); p.z = clamp(p.z, -W, W); t.home = [p.x, p.z]; t.d.position.set(p.x, 0, p.z); if (Math.random() < 0.3) sfx.pop(); } continue; }
    if (t.state === 'party') { if (t.beast) p.y = Math.abs(Math.sin(g.t * 6 + t.p)) * 1.2; continue; }
    const dx = pos.x - p.x, dz = pos.z - p.z, d = Math.hypot(dx, dz);
    if (t.state === 'walk') {
      t.p += dt; const scared = d < r + 5 && own && !(t.love > 0); let vx, vz;
      if (t.love > 0) { t.love -= dt; vx = (dx / d) * 5; vz = (dz / d) * 5; if (Math.random() < dt * 0.3) bits.puff({ x: p.x, y: 3, z: p.z }, 0xff7ab8, { n: 1, up: 3, size: 0.4 }); }
      else if (scared) { vx = (-dx / d) * 4.6; vz = (-dz / d) * 4.6; if (!t.scared) { t.scared = true; if (Math.random() < 0.25) { sfx.whee(); g.pop('😱', p); } } } else { t.scared = false; const a = Math.sin(t.p * 0.35 + t.home[0]) * 4 + t.home[1]; vx = Math.sin(a) * 1.3; vz = Math.cos(a) * 1.3; }
      p.x = clamp(p.x + vx * dt, -W, W); p.z = clamp(p.z + vz * dt, -W, W); o.rotation.y = Math.atan2(vx, vz); p.y = Math.abs(Math.sin(t.p * (scared ? 16 : 8))) * (scared ? 0.45 : 0.2); o.rotation.z = Math.sin(t.p * (scared ? 16 : 8)) * 0.12; t.d.position.set(p.x, 0, p.z);
    } else if (t.state === 'drive') {
      t.at += dt * (t.kind === 'bus' ? 6 : 8.5); const s = ((t.at + W) % (2 * W + 12)) - W - 6, f = t.lane % 2 ? 1 : -1;
      if (t.lane < 2) { p.set(BX[t.lane], 0, s * f); p.x += f * -1.5; o.rotation.y = f > 0 ? 0 : Math.PI; } else { p.set(s * f, 0, BZ[t.lane - 2] + f * 1.5); o.rotation.y = f > 0 ? Math.PI / 2 : -Math.PI / 2; }
      p.y = Math.abs(Math.sin(t.at * 2)) * 0.08; t.d.position.set(p.x, 0, p.z);
    }
    if (ending) continue;
    if (sick > 0) continue; if (fits(t)) {
      if (d < r * 0.82) swallow(t);
      else if (d < (t.kind === 'bomb' ? r : reach) && !(demo && t.kind === 'bomb')) { const k = dt * (magnet > 0 ? 16 : 5 + r) / Math.max(d, 0.1); p.x += dx * k; p.z += dz * k; t.d.position.set(p.x, 0, p.z); if (magnet > 0) { o.rotation.y += dt * 9; if (d > r * 1.1) p.y = Math.min(1.2, p.y + dt * 4); } o.rotation.z = Math.sin(g.t * 30) * 0.12; }
    } else if (d < r * 0.6 + t.size * 0.9 && own) { // too big for now: it wobbles and laughs at you
      o.rotation.z = Math.sin(g.t * 26) * 0.07; if (tease < 0) { tease = 2.4; sfx.boing(); g.pop(pick(['😝', '🤭', 'Too big!', '😜']), p); }
    } else if (t.state === 'still' && o.rotation.z) o.rotation.z = 0;
    if (t.tier > 1 && t.state === 'still') { // a house between the hole and the camera ducks, so you can always see
      const front = p.z - pos.z, hide = !fits(t) && front > 0 && front < 9.4 + showR * 3.8 + t.size + 2 && Math.abs(p.x - pos.x) < t.size + r + 2; const y = damp(o.scale.y, hide ? 0.1 : 1, 6, dt); if (y !== o.scale.y) o.scale.y = Math.abs(y - 1) < 0.002 ? 1 : y;
    }
    if (t.shook > 0) { t.shook -= dt; o.rotation.z = Math.sin(g.t * 40) * t.shook * 0.2; }
  }
  for (const s of gifts) {
    if (s.wait > 0) { if ((s.wait -= dt) <= 0) { placeGift(s); s.o.visible = true; } continue; }
    s.o.rotation.y += dt * 2.5; s.o.position.y = 0.5 + Math.sin(g.t * 4) * 0.25; s.o.scale.setScalar(0.9 + showR * 0.22);
    if (!ending && Math.hypot(s.o.position.x - pos.x, s.o.position.z - pos.z) < r + 0.6) {
      s.wait = 9; s.o.visible = false; sfx.coin(6); sfx.whee(); if (g.playing) g.pop(POWER[s.kind].icon, pos); if (s.kind === 'chilli') turbo = 5; else magnet = 6;
      bits.burst(s.o.position, [0xffe14d, 0xffffff, 0xff5f6d], { n: 16, speed: 6, up: 9, size: 0.3 });
    }
  }
  if (turbo > 0 && Math.random() < dt * 30) bits.puff({ x: pos.x - vel.x * 0.05 + rand(-r, r) * 0.7, y: 0.3, z: pos.z - vel.z * 0.05 + rand(-0.4, 1) * r }, pick([0xff6a1f, 0xffc93d, 0xff3b2e]), { n: 1, speed: 1, up: 5, size: 0.25 + r * 0.12, life: 0.5, grow: 0.3 });

  // ------------------------------------------------ helpers you chose
  reload = Math.max(0, reload - dt); if (g.playing) g.button('spit', triple ? '💥' : '💨', gone.length > 0 && !ending);
  baby.visible = twin && !ending; swirl.visible = wind && !ending;
  if (baby.visible) { const b = hunt(baby.position, r * 0.55, 1); chase(baby.position, b, 9 + r * 1.5, dt, r * 0.55); baby.scale.setScalar(r * 0.55); baby.position.y = Math.abs(Math.sin(g.t * 9)) * 0.25; }
  if (swirl.visible) { const b = hunt(swirl.position, r * 0.95, 2); swirl.rotation.y += dt * 12; swirl.scale.setScalar(0.8 + r * 0.45); if (b) { const p = swirl.position, q = b.o.position; p.x += clamp(q.x - p.x, -1, 1) * 10 * dt; p.z += clamp(q.z - p.z, -1, 1) * 10 * dt; if (Math.hypot(q.x - p.x, q.z - p.z) < 1.2) { b.state = 'fly'; b.vx = (pos.x - q.x) * 0.9; b.vz = (pos.z - q.z) * 0.9; b.vy = 13; b.d.visible = false; sfx.whoosh(); } } } // throws things your way

  // ------------------------------------------------ the end: it was a bit too much. BUUURP!
  if (ending) {
    ending += dt; const shaky = ending > 1.3 && ending < 3;
    if (shaky) { wobble = 1; g.shake((ending - 1.3) * 0.5); if (Math.random() < dt * 5) { tone({ f: rand(70, 120), f2: 60, type: 'sine', d: 0.2, v: 0.3 }); g.pop(pick(['🥴', '😵‍💫', '🤢']), pos); } }
    if (ending > 3) {
      if (!burps) { burps = 1; burp(2.2); g.shake(1.6); g.pop('BUUURP!', pos); g.confetti(120); if (g.playing) g.later(3.4, () => g.win(g.stars(1, 4))); }
      const n = Math.min(gone.length, Math.ceil(dt * 75)); for (let i = 0; i < n; i++) { const t = gone.splice(Math.floor(rand(gone.length)), 1)[0], a = rand(TAU), v = t === big ? 0 : rand(4, 17); if (t === big) { gone.push(t); if (gone.length > 1) continue; gone.length = 0; } t.state = 'fly'; t.o.visible = true; t.o.position.set(pos.x, -1, pos.z); t.vx = Math.cos(a) * v; t.vz = Math.sin(a) * v; t.vy = rand(18, 32); if (t === big) { t.vx = -pos.x / 2.2 || 6; t.vz = -pos.z / 2.2 || -6; t.vy = 27; } }
      if (n) bits.puff({ x: pos.x, y: 1, z: pos.z }, 0xc8f0a8, { n: 2, speed: 5, up: 14, size: 1.4 }); if (Math.random() < dt * 12 && gone.length) sfx.pop(rand(12));
      r = damp(r, 2.6, 1.5, dt); if (g.state === 'title' && ending > 9) g.reset();
    }
  }

  // ------------------------------------------------ its face
  hole.position.set(pos.x, 0, pos.z); const sq = 1 + Math.sin(g.t * 22) * wobble * 0.07 + stageT * 0.12 * Math.sin(stageT * 20); hole.scale.set(showR * sq, showR, showR * (2 - sq));
  blink -= dt; if (blink < 0) blink = rand(1.5, 4); const wide = stageT > 0 || ending ? 1.3 : 1;
  for (const e of eyes) { e.scale.set(wide, blink < 0.13 ? 0.15 : wide, wide); e.position.y = 0.42 + Math.abs(Math.sin(g.t * 9)) * Math.min(1, vel.length() / 12) * 0.1; e.p.rotation.y = damp(e.p.rotation.y, clamp(vel.x * 0.07, -0.7, 0.7), 10, dt); e.p.rotation.x = damp(e.p.rotation.x, clamp(vel.z * 0.05, -0.5, 0.6) + (wobble > 0.5 ? 0.4 : 0), 10, dt); }
  tongue.scale.set(1, 1, 0.55 + Math.sin(g.t * 5) * 0.1 + wobble * 0.5); rival.visible = rival.visible && !ending && g.state !== 'won'; tongue.visible = !(ending > 1.3 && ending < 5);

  const w = 20 + showR * 5.5, near = (o) => Math.abs(o.position.x - pos.x) < w * 1.25 && o.position.z - pos.z < w * 0.6 && o.position.z - pos.z > -w * 1.35;
  for (const t of Object.values(T)) t.crowd.sync(near); dark.sync(near);
  bits.update(dt); g.progress(ending ? 1 : stage / 5 + (stage < 5 ? clamp((food - (need[stage - 1] ?? 0)) / (need[stage] - (need[stage - 1] ?? 0)), 0, 1) / 5 : -0.03));
  if (g.playing || g.state === 'title') cam(dt); else g.look(pos.x + Math.sin(g.t * 0.3) * 8, 16, pos.z + 26, pos.x, 2, pos.z, 2, dt);
};
g.start();
