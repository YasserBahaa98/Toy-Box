import * as THREE from 'three';
import { round } from './geo.js';
import { rand, pick } from './math.js';
import { Solids, spark } from './spark.js';
import { sparkle } from './show.js';

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color();

// Flying bits: one draw call for all crumbs / splinters, one for all soft puffs. Fixed-size pools, nothing is
// allocated while playing; when a pool is full the oldest bit is reused. Blood moves them (spark.js); this Pool does the
// same in JavaScript for browsers that can't run it.
class Pool {
  constructor(scene, geo, mat, n) {
    this.n = n; this.at = 0; this.p = Array.from({ length: n }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, vr: 0, s: 1, max: 1, g: 0, grow: 0, floor: 0, c: new THREE.Color() }));
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, C.set(0xffffff)); this.mesh.count = 0; for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }
  add(o, color) {
    const i = this.at; this.at = (i + 1) % this.n;
    Object.assign(this.p[i], o); this.p[i].max = o.life; this.p[i].c.set(color);
  }
  update(dt) {
    let n = 0; // only the live ones are drawn
    for (let i = 0; i < this.n; i++) {
      const b = this.p[i]; if (b.life <= 0) continue;
      b.life -= dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.vr * dt;
      if (b.g > 0 && b.y < b.floor) { b.y = b.floor; b.vy *= -0.45; b.vx *= 0.7; b.vz *= 0.7; b.vr *= 0.6; }
      const k = Math.max(0, b.life / b.max), s = b.grow ? b.s * (1 + (1 - k) * b.grow) * Math.min(1, k * 2.5) : b.s * Math.min(1, k * 3);
      this.mesh.setColorAt(n, b.c); this.mesh.setMatrixAt(n++, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.r, b.r * 0.7, 0)), S.setScalar(s)));
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (!n) return;
    const m = this.mesh.instanceMatrix, c = this.mesh.instanceColor; m.clearUpdateRanges(); m.addUpdateRange(0, n * 16); m.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, n * 3); c.needsUpdate = true;
  }
}

export function makeBits(scene, { chips = 170, puffs = 70 } = {}) {
  const chipGeo = new THREE.BoxGeometry(1, 1, 1), chipMat = new THREE.MeshLambertMaterial(), puffGeo = round(1), puffMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.85 });
  const e = spark();
  if (e) {
    const chip = new Solids(e, scene, chipGeo, chipMat, chips), puff = new Solids(e, scene, puffGeo, puffMat, puffs);
    return {
      burst(p, colors, { n = 12, speed = 7, up = 6, size = 0.3, life = 1.1, vx = 0, vz = 0, floor = 0.1, g = 20 } = {}) {
        chip.emit(n, { x: p.x, y: p.y, z: p.z, vx, vy: up * 0.8, vz, sx: speed, sy: up * 0.5, sz: speed, life: life * 0.9, lifeVar: life * 0.3, size: size * 0.9, sizeVar: size * 0.4, grav: g, spin: 12, floor }, colors);
        if (n >= 5) sparkle(p, colors, { n: Math.min(16, n), speed: speed * 0.9, up: up * 0.6, size: size * 1.8, vx: vx * 0.6, vz: vz * 0.6 });
      },
      puff(p, color = 0xffffff, { n = 5, speed = 2, up = 1.5, size = 0.5, life = 0.7, grow = 1.4, vx = 0, vz = 0, g = 0, floor = 0 } = {}) {
        puff.emit(n, { x: p.x, y: p.y, z: p.z, vx, vy: up * 0.5, vz, sx: speed, sy: up * 0.5, sz: speed, life: life * 0.95, lifeVar: life * 0.25, size: size * 0.9, sizeVar: size * 0.3, grow, grav: g, spin: 0, floor: g > 0 ? floor : undefined }, color);
      },
      update(dt) { chip.update(dt); puff.update(dt); },
    };
  }
  const chip = new Pool(scene, chipGeo, chipMat, chips), puff = new Pool(scene, puffGeo, puffMat, puffs);
  return {
    /** Chips that fly out, bounce and vanish. */
    burst(p, colors, { n = 12, speed = 7, up = 6, size = 0.3, life = 1.1, vx = 0, vz = 0, floor = 0.1, g = 20 } = {}) {
      for (let i = 0; i < n; i++) chip.add({ x: p.x, y: p.y, z: p.z, vx: vx + rand(-speed, speed), vy: rand(up * 0.3, up * 1.3), vz: vz + rand(-speed, speed), r: rand(6), vr: rand(-12, 12), s: size * rand(0.5, 1.3), life: life * rand(0.6, 1.2), g, grow: 0, floor }, pick(colors));
    },
    /** Soft balls of smoke, dust or water that swell and fade. */
    puff(p, color = 0xffffff, { n = 5, speed = 2, up = 1.5, size = 0.5, life = 0.7, grow = 1.4, vx = 0, vz = 0, g = 0, floor = 0 } = {}) {
      for (let i = 0; i < n; i++) puff.add({ x: p.x, y: p.y, z: p.z, vx: vx + rand(-speed, speed), vy: rand(0, up), vz: vz + rand(-speed, speed), r: rand(6), vr: 0, s: size * rand(0.6, 1.2), life: life * rand(0.7, 1.2), g, grow, floor }, color);
    },
    update(dt) { chip.update(dt); puff.update(dt); },
  };
}

// Things that got hit: they fly, spin, bounce, then shrink away. Works on any Object3D.
export function makeTumbler({ gravity = 26 } = {}) {
  const list = [];
  return {
    list,
    hit(o, vx, vy, vz, { floor = 0.4, life = 2.2, spin = 9 } = {}) { list.push({ o, vx, vy, vz, rx: rand(-spin, spin), rz: rand(-spin, spin), floor, life, s: o.scale.x }); },
    clear() { list.length = 0; },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i], p = b.o.position; b.life -= dt; b.vy -= gravity * dt;
        p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; b.o.rotation.x += b.rx * dt; b.o.rotation.z += b.rz * dt;
        if (p.y < b.floor && b.vy < 0) { p.y = b.floor; b.vy *= -0.5; b.vx *= 0.75; b.vz *= 0.75; b.rx *= 0.7; b.rz *= 0.7; }
        if (b.life < 0.4) b.o.scale.setScalar(Math.max(0.001, b.s * (b.life / 0.4)));
        if (b.life <= 0) { b.o.visible = false; list.splice(i, 1); }
      }
    },
  };
}
