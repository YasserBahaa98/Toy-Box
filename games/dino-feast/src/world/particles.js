import * as THREE from 'three';
import { round } from '../../../../shared/geo.js';
import { sparkle } from '../../../../shared/show.js';
import { Solids, spark } from '../../../../shared/spark.js';

const ZERO = new THREE.Vector3();

/** Pooled puffs for sneezes, pop-ins, sparkles and crumbs: all of them in one draw. */
export class Particles {
  constructor(scene, size = 80) {
    const e = spark();
    if (e) { this.solids = new Solids(e, scene, round(1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 }), size); return; }
    this.pool = Array.from({ length: size }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color(), life: 0, max: 1, size: 1, grav: 0 }));
    this.mesh = new THREE.InstancedMesh(round(1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 }), size);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.m = new THREE.Matrix4();
    this.next = 0;
  }

  /**
   * opts: count, color, speed, size, life, gravity, dir (bias direction)
   */
  puff(pos, { count = 8, color = 0xffffff, speed = 3, size = 0.5, life = 0.8, gravity = 0, dir = null } = {}) {
    if (this.solids) {
      const d = dir ?? ZERO;
      this.solids.emit(count, { x: pos.x, y: pos.y, z: pos.z, vx: d.x * speed, vy: d.y * speed, vz: d.z * speed, ball: speed * 1.1, lift: speed * 0.2, life: life, lifeVar: life * 0.3, size: size * 0.57, sizeVar: size * 0.2, grow: 1.3, drag: 2.5, grav: gravity }, color);
      if (Array.isArray(color)) sparkle(pos, color, { n: Math.min(14, count), speed: speed * 1.3, up: speed * 0.5, size: size * 1.6 }); // something good happened
      return;
    }
    for (let i = 0; i < count; i++) {
      const p = this.pool[this.next];
      this.next = (this.next + 1) % this.pool.length;
      p.pos.copy(pos);
      p.color.setHex(Array.isArray(color) ? color[i % color.length] : color);
      p.vel.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.6));
      if (dir) p.vel.addScaledVector(dir, speed);
      p.life = p.max = life * (0.7 + Math.random() * 0.6);
      p.size = size * (0.6 + Math.random() * 0.7);
      p.grav = gravity;
    }
  }

  update(dt) {
    if (this.solids) { this.solids.update(dt); return; }
    const mesh = this.mesh;
    let n = 0;
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = 1 - p.life / p.max;
      p.vel.multiplyScalar(Math.exp(-2.5 * dt));
      p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.size * (0.6 + k * 0.8) * (k < 0.15 ? k / 0.15 : Math.min(1, (1 - k) * 2.5)); // swell, then shrink away
      mesh.setColorAt(n, p.color);
      mesh.setMatrixAt(n++, this.m.makeScale(s, s, s).setPosition(p.pos));
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
}
