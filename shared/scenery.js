import * as THREE from 'three';
import './fast.js';
import { paint, merge, mergeVertices, cylY, bx } from './geo.js';
import { rand, pick } from './math.js';

export const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** A painted ellipsoid; the basic brick for soft shapes. */
export const blob = (x, y, z, sx, sy, sz, hex, detail = 1) => { const g = new THREE.IcosahedronGeometry(1, detail); g.scale(sx, sy, sz); g.translate(x, y, z); g.deleteAttribute('uv'); return paint(g, hex); };
const strip = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
/** Merge any mix of painted geometries. Corners that are the same are stored once, so there is less to work out. */
export const join = (list) => mergeVertices(merge(list.map(strip)), 1e-3);

export const GEO = {
  tree: () => join([cylY(0.16, 0.24, 1.4, 6, 0, 0.7, 0, 0x9a6b42), blob(0, 2.1, 0, 1.05, 1.1, 1.05, 0x4fbf5b), blob(0.5, 1.7, 0.3, 0.6, 0.55, 0.6, 0x66d36c), blob(-0.4, 2.7, 0, 0.6, 0.55, 0.6, 0x7be07a)]),
  pine: () => join([cylY(0.14, 0.2, 0.9, 6, 0, 0.45, 0, 0x8a5a3a), cylY(0, 1.1, 1.5, 7, 0, 1.4, 0, 0x2fa36b), cylY(0, 0.85, 1.3, 7, 0, 2.2, 0, 0x3bb87a), cylY(0, 0.55, 1.1, 7, 0, 3, 0, 0x55cf8f)]),
  palm: () => join([cylY(0.14, 0.24, 3, 6, 0, 1.5, 0, 0xb98652), ...[0, 1, 2, 3, 4, 5].map((i) => { const g = new THREE.ConeGeometry(0.3, 1.9, 4); g.scale(1, 1, 0.3); g.rotateX(Math.PI / 2 + 0.45); g.translate(0, 2.8, 0.85); g.rotateY(i * 1.047); return paint(g, i % 2 ? 0x46b85a : 0x5fd06e); }), blob(0, 2.85, 0.15, 0.18, 0.18, 0.18, 0x7a4a2a)]),
  bush: () => join([blob(0, 0.35, 0, 0.7, 0.5, 0.6, 0x58c763), blob(0.5, 0.25, 0.1, 0.45, 0.35, 0.4, 0x74db78), blob(-0.3, 0.55, 0.25, 0.12, 0.12, 0.12, 0xff7aa8), blob(0.3, 0.6, 0.3, 0.12, 0.12, 0.12, 0xffe14d)]),
  rock: () => join([blob(0, 0.3, 0, 0.7, 0.5, 0.6, 0xb7b9c9, 0), blob(0.5, 0.2, 0.2, 0.4, 0.3, 0.35, 0xa3a6ba, 0)]),
  cloud: () => join([blob(0, 0, 0, 2, 1, 1.1, 0xffffff, 1), blob(1.7, -0.2, 0, 1.3, 0.75, 0.9, 0xffffff, 1), blob(-1.7, -0.25, 0, 1.2, 0.7, 0.9, 0xffffff, 1), blob(0.6, 0.6, 0, 1.1, 0.8, 0.9, 0xffffff, 1)]),
  house: () => join([bx(3, 2.4, 3, 0, 1.2, 0, 0xffe3b0), (() => { const g = new THREE.ConeGeometry(2.7, 1.7, 4); g.rotateY(Math.PI / 4); g.translate(0, 3.25, 0); return paint(g, pick([0xff6b5e, 0x4d8df0, 0x9b5de5])); })(), bx(0.8, 1.3, 0.1, 0, 0.65, 1.52, 0x9a5b34), bx(0.7, 0.7, 0.1, -0.95, 1.4, 1.52, 0x9fe0ff), bx(0.7, 0.7, 0.1, 0.95, 1.4, 1.52, 0x9fe0ff)]),
  hill: () => join([blob(0, 0, 0, 1, 1, 1, 0xffffff, 2)]),
};

/** Many copies of one shape in one draw call. place(i) returns { x, y, z, s, ry?, color?, sx?, sy?, sz? }.
 *  split: { axis: 'x' | 'z', n } cuts a long track into n pieces, so the ones out of view are skipped. */
export function scatter(scene, geo, n, place, material = vcMat, split = null) {
  const o = new THREE.Object3D(), c = new THREE.Color(), group = new THREE.Group();
  let spots = Array.from({ length: n }, (_, i) => place(i));
  if (split) spots.sort((a, b) => a[split.axis] - b[split.axis]);
  const size = split ? Math.ceil(n / split.n) : n;
  for (let at = 0; at < n; at += size) {
    const part = spots.slice(at, at + size), m = new THREE.InstancedMesh(geo, material, part.length);
    part.forEach((p, i) => {
      const s = p.s ?? 1; o.position.set(p.x, p.y ?? 0, p.z); o.rotation.y = p.ry ?? rand(6.28); o.scale.set(s * (p.sx ?? 1), s * (p.sy ?? 1), s * (p.sz ?? 1)); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); if (p.color !== undefined) m.setColorAt(i, c.set(p.color));
    });
    m.frustumCulled = !!split; group.add(m);
  }
  scene.add(group); return group;
}

export function ground(scene, color, w = 600, d = 600) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color }));
  m.renderOrder = 10; scene.add(m); // after the things standing on it, so the hidden part of the ground is never painted
  return m;
}

let shadowTex = null; const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Soft round shadow; keep it at floor height under whatever casts it. */
export function shadow(size = 2) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(20,30,50,.5)'); r.addColorStop(1, 'rgba(20,30,50,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.scale.set(size, 1, size); m.renderOrder = 1; return m;
}

/** Mark a shape that is only used in this round: clearGroup then frees its memory. */
export const once = (geo) => { geo.userData.once = true; return geo; };
/** Remove everything a round built. Shapes stay in memory for the next round, unless they are marked with once(). */
export function clearGroup(group) { group.traverse((o) => { if (o.geometry?.userData.once) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); while (group.children.length) group.remove(group.children[0]); }

/** Add a mesh at a position, in one line. */
export function put(parent, geo, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); parent.add(m); return m; }

// Lots of loose things that each move on their own, still one draw call per shape. add() gives back a plain
// Object3D to move, turn, scale or hide; call sync(keep) once a frame, where keep(o) says if it can be seen.
export function makeCrowd(scene, geo, material, max) {
  const mesh = new THREE.InstancedMesh(geo, material, max), list = [], at = mesh.instanceMatrix; mesh.frustumCulled = false; at.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
  return {
    add() { const o = new THREE.Object3D(); if (list.length < max) list.push(o); return o; },
    clear() { list.length = 0; },
    sync(keep) {
      let n = 0;
      for (const o of list) if (o.visible && keep(o)) { o.updateMatrix(); mesh.setMatrixAt(n++, o.matrix); }
      mesh.count = n; mesh.visible = n > 0; if (n) { at.clearUpdateRanges(); at.addUpdateRange(0, n * 16); at.needsUpdate = true; } // send only what is used
    },
  };
}
