import * as THREE from 'three';
import { mesh, group, fuse } from '../util/shapes.js';
import { rand, damp, wrapAngle } from '../util/math.js';

const BODY = 0x7a5cc9, WING = 0x9d82e6, BEAK = 0xffa53d;
const v = new THREE.Vector3();

/** A grumpy little pterosaur who comes to bump Lucky. A stunt at the right moment makes him so dizzy that he falls down. */
export class Grump {
  constructor(scene, world) {
    this.world = world; this.state = 'away'; this.wait = rand(16, 26); this.t = 0; this.yaw = 0; this.vy = 0;
    const r = (this.root = group(scene, [0, 0, 0])); r.visible = false; r.scale.setScalar(1.15);
    mesh('low', BODY, { s: [0.5, 0.48, 0.85], parent: r });
    mesh('low', 0xd9ccff, { s: [0.38, 0.36, 0.66], p: [0, -0.14, 0.08], parent: r });
    const h = (this.head = group(r, [0, 0.42, 0.82]));
    mesh('low', BODY, { s: 0.42, parent: h });
    mesh('cone', BEAK, { s: [0.2, 0.95, 0.17], p: [0, -0.06, 0.78], r: [Math.PI / 2, 0, 0], parent: h });
    mesh('cone', 0xff6f91, { s: [0.14, 0.75, 0.12], p: [0, 0.3, -0.48], r: [-Math.PI / 2 + 0.5, 0, 0], parent: h });
    for (const s of [-1, 1]) {
      mesh('low', 0xffffff, { s: [0.16, 0.17, 0.12], p: [s * 0.2, 0.14, 0.3], parent: h });
      mesh('low', 0x2a2140, { s: [0.08, 0.09, 0.06], p: [s * 0.18, 0.12, 0.4], parent: h });
      mesh('low', 0x4a3590, { s: [0.2, 0.05, 0.09], p: [s * 0.2, 0.3, 0.32], r: [0, 0, s * 0.45], parent: h }); // cross eyebrows
    }
    this.wings = [-1, 1].map((s) => {
      const w = group(r, [s * 0.38, 0.12, 0.1]);
      mesh('low', WING, { s: [1.15, 0.07, 0.5], p: [s * 1.05, 0, -0.1], parent: w });
      mesh('cone', WING, { s: [0.32, 1.1, 0.06], p: [s * 2.1, 0, -0.3], r: [Math.PI / 2, 0, s * -1.0], parent: w });
      return w;
    });
    fuse(r);
  }

  get pos() { return this.root.position; }

  come(player) {
    const a = player.yaw + rand(-1, 1); // from the front, so you see him coming
    this.pos.set(player.pos.x + Math.sin(a) * 38, player.pos.y + 7, player.pos.z + Math.cos(a) * 38);
    this.yaw = a + Math.PI; this.state = 'chase'; this.t = 0; this.root.visible = true; this.root.rotation.set(0, this.yaw, 0);
  }

  leave() { if (this.state === 'chase') { this.state = 'off'; this.t = 0; } }
  gone() { this.state = 'away'; this.root.visible = false; this.wait = rand(24, 42); }
  dizzy() { this.state = 'fall'; this.t = 0; this.vy = 4; }

  /** Returns 'near' (about to bump), 'hit', 'missed' (a stunt fooled him) or 'splash'. */
  update(dt, t, player, calm) {
    if (this.state === 'away') return null;
    const p = this.pos, q = player.pos; this.t += dt; let news = null;
    const flap = Math.sin(t * (this.state === 'chase' ? 15 : 10)) * 0.55; this.wings[0].rotation.z = -flap; this.wings[1].rotation.z = flap;
    if (this.state === 'fall') {
      this.vy -= 14 * dt; p.y += this.vy * dt; this.root.rotation.x += dt * 8; this.root.rotation.y += dt * 5;
      if (p.y < Math.max(this.world.heightAt(p.x, p.z), 0) + 0.3) { this.gone(); news = 'splash'; }
      return news;
    }
    const d = v.copy(q).sub(p).length(), off = this.state === 'off' || calm;
    const want = this.state === 'off' ? this.yaw : calm ? Math.atan2(v.x, v.z) + 1.35 : Math.atan2(v.x, v.z); // he circles while Lucky is watching somebody
    this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-(d < 9 ? 2 : 3.4) * dt));
    const speed = this.state === 'off' ? 15 : calm ? 8 : d > 14 ? 14 : 11;
    p.x += Math.sin(this.yaw) * speed * dt; p.z += Math.cos(this.yaw) * speed * dt; p.y = damp(p.y, this.state === 'off' ? p.y + 6 : q.y + (off ? 3 : 0.1), 2.2, dt);
    this.root.rotation.set(d < 10 && !off ? 0.35 : 0, this.yaw, Math.sin(t * 3) * 0.12);
    if (this.state === 'off') { if (this.t > 3.5) this.gone(); return null; }
    if (calm) return null;
    if (d < 2.5) { if (player.stunting) { this.dizzy(); return 'missed'; } this.leave(); return 'hit'; }
    if (this.t > 13) this.leave();
    return d < 11 ? 'near' : null;
  }
}
