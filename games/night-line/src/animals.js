// Animals that wander onto the line. Blow the horn and they run; if you don't, they go flying (and the train gets a bump).
import * as THREE from 'three';
import { STATIONS, BRIDGE, TUNNELS, TOTAL } from './route.js';
import { animalGeo, ANIMALS } from '../../../shared/animals.js';
import { noCull } from './bend.js';

const rnd = (a, b) => a + Math.random() * (b - a), HEARS = 150;
export function makeAnimals(scene) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), herds = [];
  const free = (d) => STATIONS.every((S) => d < S - 190 || d > S + 110) && (d < BRIDGE[0] - 10 || d > BRIDGE[1] + 10) && TUNNELS.every(([a, b]) => d < a - 5 || d > b + 45);
  for (let d = rnd(150, 230); d < TOTAL - 60; d += rnd(190, 330)) {
    if (!free(d)) { d -= 150; continue; }
    const kind = ANIMALS[Math.floor(Math.random() * ANIMALS.length)], n = 1 + Math.floor(Math.random() * 3), geo = animalGeo(kind);
    herds.push({ d, state: 'far', list: Array.from({ length: n }, (_, i) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(rnd(1.2, 1.6)); m.visible = false; scene.add(m); noCull(m); return { m, x: (i - (n - 1) / 2) * 1.5, dz: rnd(-1.5, 1.5), p: rnd(0, 6), side: Math.random() < 0.5 ? -1 : 1, vx: 0, vy: 0, vz: 0, y: 0, spin: 0 }; }) });
  }
  const api = {
    herds,
    reset() { for (const h of herds) { h.state = 'far'; for (const a of h.list) { a.y = a.spin = a.off = a.vx = a.vy = a.vz = a.back = 0; a.m.visible = false; } } },
    /** The next herd in the way, if it is close enough to see. */
    ahead(dist) { return herds.find((h) => h.state === 'wait' && h.d > dist && h.d - dist < HEARS); },
    /** Toot! Everybody close enough runs off. */
    toot(dist) { const h = api.ahead(dist); if (!h) return false; h.state = 'run'; return true; },
    /** Returns 'see' or 'bump' when something happens. */
    update(dt, t, dist, v) {
      let news = null;
      for (const h of herds) {
        const gap = h.d - dist; if (h.state === 'far' && gap < HEARS + 60 && gap > 0) { h.state = 'come'; for (const a of h.list) a.m.visible = true; }
        if (h.state === 'come' && gap < HEARS) { h.state = 'wait'; news = 'see'; }
        if ((h.state === 'wait' || h.state === 'come') && gap < 7.5) { h.state = 'hit'; news = 'bump'; for (const a of h.list) { a.vx = a.side * rnd(5, 10); a.vy = rnd(9, 15); a.vz = -v - rnd(4, 12); a.spin = rnd(6, 13); } }
        if (h.state === 'far' || h.state === 'gone') continue;
        if (gap < -60) { h.state = 'gone'; for (const a of h.list) a.m.visible = false; continue; }
        for (const a of h.list) {
          a.off ??= 0; a.back ??= 0; const m = a.m;
          if (h.state === 'run') { a.off += a.side * 7 * dt; m.position.set(a.x + a.off, 0.55 + Math.abs(Math.sin(t * 13 + a.p)) * 0.6 - Math.min(0.5, Math.abs(a.off) * 0.15), -h.d + a.dz); m.rotation.set(0, a.side * 1.3, 0); if (Math.abs(a.off) > 14) m.visible = false; }
          else if (h.state === 'hit') { a.vy -= 24 * dt; a.off += a.vx * dt; a.y += a.vy * dt; a.back += a.vz * dt; if (a.y < 0) { a.y = 0; a.vy *= -0.45; a.vx *= 0.6; a.vz *= 0.6; a.spin *= 0.6; } m.position.set(a.x + a.off, 0.7 + a.y, -h.d + a.dz + a.back); m.rotation.x += a.spin * dt; m.rotation.z += a.spin * 0.5 * dt; }
          else { m.position.set(a.x, 0.55 + Math.abs(Math.sin(t * 3 + a.p)) * 0.25, -h.d + a.dz); m.rotation.set(0, Math.sin(t * 0.8 + a.p) * 0.6, Math.sin(t * 3 + a.p) * 0.08); }
        }
      }
      return news;
    },
  };
  return api;
}
