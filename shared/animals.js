// Round, big-headed animals built from painted spheres. One merged mesh per moving part, so a whole animal is
// about six draw calls. They face +z and stand on y = 0, about 2 units tall.
import * as THREE from 'three';
import { paint, merge, cylY } from './geo.js';
import { damp, pick, rand } from './math.js';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const ball = (x, y, z, sx, sy, sz, hex, rz = 0, rx = 0) => {
  const g = new THREE.SphereGeometry(1, Math.max(sx, sy, sz) > 0.35 ? 13 : 7, Math.max(sx, sy, sz) > 0.35 ? 9 : 5); g.scale(sx, sy, sz); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return paint(g, hex);
};
const cone = (x, y, z, r, h, hex, rz = 0, rx = 0) => { const g = new THREE.ConeGeometry(r, h, 10); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return paint(g, hex); };
const both = (fn) => [fn(-1), fn(1)];
const roundEars = (c, inner, r = 0.23) => both((s) => [ball(s * 0.48, 0.5, 0, r, r, 0.12, c), ball(s * 0.48, 0.49, 0.08, r * 0.6, r * 0.6, 0.08, inner)]).flat();
const NOSE = 0x3a2a2a;
const muzzle = (c, nose = NOSE) => [ball(0, -0.17, 0.56, 0.28, 0.2, 0.18, c), ball(0, -0.07, 0.74, 0.09, 0.065, 0.06, nose)];

// fur, belly, and the parts that make each head recognisable (head centre = 0,0,0, radius about 0.68)
const KINDS = {
  bear: { fur: 0xa9713f, belly: 0xe7c08e, head: () => [...roundEars(0xa9713f, 0xe7c08e), ...muzzle(0xf0d3a6)] },
  panda: { fur: 0xffffff, belly: 0xffffff, limb: 0x33333d, head: () => [...roundEars(0x33333d, 0x33333d), ...both((s) => ball(s * 0.26, 0.07, 0.52, 0.18, 0.22, 0.12, 0x33333d, s * 0.5)), ...muzzle(0xffffff)] },
  cat: { fur: 0xff9f43, belly: 0xffe3bd, head: () => [...both((s) => [cone(s * 0.4, 0.62, 0, 0.23, 0.44, 0xff9f43, -s * 0.3), cone(s * 0.4, 0.6, 0.07, 0.13, 0.3, 0xffb9c6, -s * 0.3)]).flat(), ...muzzle(0xffe9cc, 0xff7a8f), ...[-0.2, 0, 0.2].map((x) => ball(x, 0.6, 0.18, 0.05, 0.13, 0.2, 0xd9731c))] },
  dog: { fur: 0xf1d3a4, belly: 0xffffff, head: () => [...both((s) => ball(s * 0.66, 0.08, 0, 0.16, 0.42, 0.22, 0x8a5a34, s * 0.25)), ball(0.27, 0.12, 0.46, 0.22, 0.25, 0.16, 0x8a5a34), ...muzzle(0xffffff)] },
  bunny: { fur: 0xf4f1f8, belly: 0xffffff, head: () => [...both((s) => [ball(s * 0.24, 0.98, -0.05, 0.15, 0.5, 0.1, 0xf4f1f8, -s * 0.16), ball(s * 0.24, 0.96, 0.02, 0.085, 0.38, 0.08, 0xffb3c7, -s * 0.16)]).flat(), ...muzzle(0xffffff, 0xff7a8f), ball(0, -0.36, 0.62, 0.09, 0.09, 0.03, 0xffffff)] },
  pig: { fur: 0xffa9bd, belly: 0xffc9d5, head: () => [...both((s) => cone(s * 0.42, 0.56, 0.08, 0.2, 0.34, 0xff8aa5, -s * 0.5, 0.3)), ball(0, -0.1, 0.64, 0.25, 0.19, 0.14, 0xff8aa5), ...both((s) => ball(s * 0.09, -0.1, 0.77, 0.045, 0.07, 0.03, 0xb8496a))] },
  frog: { fur: 0x6fd057, belly: 0xe6f8b8, eyeY: 0.5, eyeZ: 0.36, eyeS: 1.35, head: () => [...both((s) => ball(s * 0.28, 0.48, 0.2, 0.27, 0.27, 0.25, 0x6fd057)), ball(0, -0.2, 0.42, 0.5, 0.24, 0.28, 0x8fe070), ...both((s) => ball(s * 0.44, -0.08, 0.5, 0.1, 0.07, 0.05, 0xff9bb0))] },
  lion: { fur: 0xffc44d, belly: 0xffe6a8, head: () => [...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return ball(Math.cos(a) * 0.68, Math.sin(a) * 0.68, -0.14, 0.27, 0.27, 0.24, i % 2 ? 0xd9732a : 0xe88a3a); }), ...roundEars(0xffc44d, 0xffe6a8, 0.18), ...muzzle(0xfff0cf)] },
  elephant: { fur: 0x9db4cf, belly: 0xc6d5e6, head: () => [...both((s) => [ball(s * 0.82, 0.08, -0.05, 0.42, 0.48, 0.09, 0x9db4cf), ball(s * 0.82, 0.06, 0.02, 0.3, 0.36, 0.07, 0xf3b9c9)]).flat(), ...[0, 1, 2, 3, 4].map((i) => ball(0, -0.14 - i * 0.12, 0.62 + Math.sin(i * 0.8) * 0.18, 0.17 - i * 0.015, 0.13, 0.16 - i * 0.012, 0x9db4cf)), ...both((s) => cone(s * 0.24, -0.34, 0.6, 0.06, 0.26, 0xffffff, 0, 2.6))] },
  monkey: { fur: 0x9a6238, belly: 0xf2cfa0, head: () => [...both((s) => [ball(s * 0.7, 0, 0, 0.23, 0.25, 0.1, 0x9a6238), ball(s * 0.7, 0, 0.06, 0.15, 0.17, 0.07, 0xf2cfa0)]).flat(), ...both((s) => ball(s * 0.2, 0.08, 0.42, 0.27, 0.28, 0.24, 0xf2cfa0)), ball(0, -0.22, 0.48, 0.36, 0.24, 0.24, 0xf2cfa0), ball(0, -0.1, 0.73, 0.06, 0.04, 0.04, NOSE)] },
  penguin: { fur: 0x3c4a6b, belly: 0xffffff, head: () => [...both((s) => ball(s * 0.2, -0.02, 0.4, 0.27, 0.34, 0.28, 0xffffff)), cone(0, -0.12, 0.82, 0.13, 0.3, 0xffa62b, 0, Math.PI / 2)] },
  cow: { fur: 0xffffff, belly: 0xffffff, head: () => [...both((s) => [ball(s * 0.74, 0.18, 0, 0.24, 0.12, 0.08, 0xffffff, -s * 0.2), cone(s * 0.34, 0.68, 0, 0.09, 0.26, 0xe9d3a3, -s * 0.3)]).flat(), ball(-0.32, 0.26, 0.4, 0.26, 0.28, 0.2, 0x3a3340), ball(0, -0.24, 0.52, 0.36, 0.23, 0.2, 0xffb3c0), ...both((s) => ball(s * 0.12, -0.2, 0.72, 0.045, 0.06, 0.03, 0xb8596a))] },
};
export const ANIMALS = Object.keys(KINDS);

const cache = new Map();
function parts(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const k = KINDS[kind], limb = k.limb ?? k.fur;
  const eyes = both((s) => {
    const x = s * 0.26, y = k.eyeY ?? 0.09, z = k.eyeZ ?? 0.6, r = 0.115 * (k.eyeS ?? 1);
    return [ball(x, 0, z, r * 1.12, r * 1.25, 0.05, 0xffffff), ball(x, 0, z + 0.035, r * 0.8, r * 0.95, 0.045, 0x1f1b2e), ball(x + r * 0.3, r * 0.4, z + 0.08, r * 0.3, r * 0.3, 0.02, 0xffffff)].map((g) => ({ g, y }));
  }).flat();
  const p = {
    eyeY: k.eyeY ?? 0.09,
    head: merge([ball(0, 0, 0, 0.68, 0.62, 0.62, k.fur), ...k.head()]),
    eyes: merge(eyes.map((e) => e.g)),
    body: merge([ball(0, 0.62, 0, 0.5, 0.52, 0.42, k.fur), ball(0, 0.58, 0.12, 0.36, 0.4, 0.34, k.belly), ball(0, 0.4, -0.42, 0.13, 0.13, 0.13, limb), ...both((s) => ball(s * 0.25, 0.14, 0.08, 0.19, 0.15, 0.26, limb))]),
    arm: merge([ball(0, -0.2, 0, 0.14, 0.28, 0.14, limb)]),
  };
  cache.set(kind, p); return p;
}

const whole = new Map();
/** The same animal as ONE still model, for crowds, passengers and rivals (one draw call for many). */
export function animalGeo(kind) {
  if (!whole.has(kind)) {
    const p = parts(kind), at = (g, x, y, z, rz = 0) => { const c = g.clone(); if (rz) c.rotateZ(rz); c.translate(x, y, z); return c; };
    whole.set(kind, merge([p.body.clone(), at(p.head, 0, 1.42, 0.05), at(p.eyes, 0, 1.42 + p.eyeY, 0.05), at(p.arm, -0.46, 0.9, 0.05, -1.9), at(p.arm, 0.46, 0.9, 0.05, 1.9)]));
  }
  return whole.get(kind);
}

/** a.update(dt) keeps it alive (blink, sway). a.cheer = 1 throws the arms up; it eases back to a.mood. */
export function makeAnimal(kind = pick(ANIMALS), scale = 1) {
  const p = parts(kind), root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  root.add(body); body.add(new THREE.Mesh(p.body, mat));
  head.position.set(0, 1.42, 0.05); body.add(head); head.add(new THREE.Mesh(p.head, mat));
  const eyes = new THREE.Mesh(p.eyes, mat); eyes.position.y = p.eyeY; head.add(eyes);
  const arms = both((s) => { const a = new THREE.Mesh(p.arm, mat); a.position.set(s * 0.46, 0.9, 0.05); a.rotation.z = s * 0.5; body.add(a); return a; });
  root.scale.setScalar(scale);
  let blink = rand(1, 4), t = rand(10), lift = 0;
  return {
    kind, root, body, head, arms, cheer: 0, mood: 0, tilt: 0,
    update(dt) {
      t += dt; blink -= dt; if (blink < 0) blink = rand(1.5, 4.5);
      eyes.scale.y = blink < 0.12 ? 0.12 : 1;
      this.cheer = damp(this.cheer, this.mood, 1.6, dt); lift = damp(lift, this.cheer, 14, dt);
      arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = s * (0.5 + lift * 2.1 + Math.sin(t * (3 + lift * 14)) * (0.06 + lift * 0.25)); });
      head.rotation.z = Math.sin(t * 1.7) * 0.05 + this.tilt; body.scale.set(1 - Math.sin(t * 3) * 0.012, 1 + Math.sin(t * 3) * 0.018, 1);
    },
  };
}

const hats = new Map();
export function makeHat(kind) {
  const HATS = {
    party: () => [cone(0, 0.42, 0, 0.32, 0.85, 0xff5f8f), ball(0, 0.86, 0, 0.12, 0.12, 0.12, 0xffe14d), ball(0, 0.18, 0.27, 0.07, 0.07, 0.04, 0xffffff), ball(0.18, 0.4, 0.14, 0.06, 0.06, 0.04, 0xffffff)],
    crown: () => [cylY(0.42, 0.4, 0.28, 12, 0, 0.12, 0, 0xffd23f), ...Array.from({ length: 6 }, (_, i) => cone(Math.cos(i * 1.047) * 0.36, 0.38, Math.sin(i * 1.047) * 0.36, 0.12, 0.32, 0xffd23f)), ball(0, 0.12, 0.41, 0.08, 0.08, 0.04, 0xff4d6d)],
    cap: () => [ball(0, 0.02, 0, 0.45, 0.36, 0.45, 0x3d8bfd), ball(0, 0.02, 0.46, 0.3, 0.05, 0.28, 0x2b62c4)],
    top: () => [cylY(0.6, 0.6, 0.07, 18, 0, 0.02, 0, 0x4a3f6b), cylY(0.4, 0.36, 0.6, 18, 0, 0.33, 0, 0x4a3f6b), cylY(0.39, 0.38, 0.12, 18, 0, 0.13, 0, 0xff5f8f)],
    flower: () => [...Array.from({ length: 6 }, (_, i) => ball(Math.cos(i * 1.047) * 0.2, 0.12, Math.sin(i * 1.047) * 0.2, 0.15, 0.08, 0.15, 0xff8ad8)), ball(0, 0.16, 0, 0.13, 0.1, 0.13, 0xffe14d)],
    helmet: () => [ball(0, -0.1, -0.05, 0.76, 0.66, 0.72, 0xff4d4d), ball(0, 0.32, -0.02, 0.14, 0.26, 0.6, 0xffffff)],
  };
  if (!hats.has(kind)) hats.set(kind, merge(HATS[kind]()));
  return new THREE.Mesh(hats.get(kind), mat);
}
