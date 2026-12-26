import * as THREE from 'three';
import { bend, headingAt, noBend } from './bend.js';

// Everything that stands still beside the track is bent ONCE, here, while loading, and welded into chunks along the
// line. The phone then draws a handful of plain models, and leaves out what is behind the camera or far away.
//   userData.kind: 'lit' (default), 'near' (small things, only close by), 'far' (hills), 'ground'
//   userData.flat: one normal per face (crisp low-poly look). userData.keepVis: left alone.
const KIND = { // length of a chunk, seen from .. to (metres from the train)
  lit: [90, -160, 480], glow: [150, -160, 480], near: [60, -60, 170], far: [450, -400, 900], ground: [200, -300, 640],
};
const v = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), c = new THREE.Color(), im = new THREE.Matrix4();

function bendInto(pos, nor, i, out, outN) { // vertex i, already moved by m
  v.fromBufferAttribute(pos, i).applyMatrix4(m);
  if (nor) {
    n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
    const h = headingAt(-v.z), s = Math.sin(h), k = Math.cos(h); outN.push(n.x * k - n.z * s, n.y, n.x * s + n.z * k);
  }
  const d = -v.z; bend(v); out.push(v.x, v.y, v.z); return d;
}

export function bakeScenery(scene, from) {
  const buckets = new Map(), singles = [], pieces = [];
  const bucket = (kind, d) => {
    const at = Math.floor(d / KIND[kind][0]), key = `${kind}${at}`; let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { kind, d0: Infinity, d1: -Infinity, p: [], n: [], c: [], i: [] })); return b;
  };
  for (const o of scene.children.slice(from)) {
    if (o.userData.keepVis || !o.geometry) continue;
    o.updateMatrix(); const mat = o.material;
    if (o.isLine || mat.map || mat.emissive?.getHex()) { // has its own look: keep it, just bent
      m.copy(o.matrix); nm.getNormalMatrix(m); const g = o.geometry.clone(), { position: p, normal: nr } = g.attributes, P = [], N = []; let d0 = Infinity, d1 = -Infinity;
      for (let i = 0; i < p.count; i++) { const d = bendInto(p, nr, i, P, N); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (nr) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.computeBoundingSphere(); o.geometry = g; o.material = noBend(mat.clone()); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
      singles.push({ o, d0, d1, kind: 'lit' }); continue;
    }
    scene.remove(o);
    let g = o.geometry; if (o.userData.flat) { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); }
    const { position: p, normal: nr, color: vc } = g.attributes, idx = g.index, tris = (idx ? idx.count : p.count) / 3, back = mat.side === THREE.BackSide;
    const kind = o.userData.kind || (mat.isMeshBasicMaterial ? 'glow' : 'lit');
    for (let copy = 0; copy < (o.isInstancedMesh ? o.count : 1); copy++) {
      m.copy(o.matrix); if (o.isInstancedMesh) { o.getMatrixAt(copy, im); m.multiply(im); } nm.getNormalMatrix(m);
      const maps = new Map();
      for (let t = 0; t < tris; t++) {
        const ids = [0, 1, 2].map((k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k)); if (back) ids.reverse();
        let mid = 0; for (const i of ids) mid -= v.fromBufferAttribute(p, i).applyMatrix4(m).z / 3;
        const b = bucket(kind, mid); let map = maps.get(b); if (!map) maps.set(b, (map = new Map()));
        for (const i of ids) {
          let j = map.get(i);
          if (j === undefined) {
            map.set(i, (j = b.p.length / 3)); const d = bendInto(p, nr, i, b.p, b.n); b.d0 = Math.min(b.d0, d); b.d1 = Math.max(b.d1, d);
            if (back) for (let k = b.n.length - 3; k < b.n.length; k++) b.n[k] *= -1;
            c.copy(mat.color); if (o.isInstancedMesh && o.instanceColor) c.multiply(im2(o, copy)); if (vc) { c.r *= vc.getX(i); c.g *= vc.getY(i); c.b *= vc.getZ(i); }
            b.c.push(c.r, c.g, c.b);
          }
          b.i.push(j);
        }
      }
    }
  }
  const lit = noBend(new THREE.MeshLambertMaterial({ vertexColors: true })), glow = noBend(new THREE.MeshBasicMaterial({ vertexColors: true }));
  for (const b of buckets.values()) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
    if (b.kind !== 'glow') g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    const o = new THREE.Mesh(g, b.kind === 'glow' ? glow : lit); o.matrixAutoUpdate = false; if (b.kind === 'ground') o.renderOrder = 10; // big flat things last: most of it is hidden by then
    scene.add(o); pieces.push({ o, d0: b.d0, d1: b.d1, kind: b.kind });
  }
  const list = [...pieces, ...singles];
  return {
    list,
    show(dist, sight) { for (const r of list) { const k = KIND[r.kind]; r.o.visible = r.d1 > dist + k[1] && r.d0 < dist + Math.min(k[2], sight); } },
  };
}
const ic = new THREE.Color(), im2 = (o, i) => { o.getColorAt(i, ic); return ic; };
