// The bridge to Spark, the effects core written in Blood (blood/spark/spark.blood, built by `npm run blood`).
// Blood moves the bits and sparkles in WebAssembly, four at a time, and writes straight into the arrays the graphics
// chip reads. If a browser can't run it, spark() is null and the old JavaScript effects are used (bits.js, confetti.js).
// Games don't use this file: they use makeBits (bits.js) and g.confetti / g.air / g.wake / g.sparkle (engine.js).
import * as THREE from 'three';
import { read } from './save.js';
import { WASM } from './spark.wasm.js';

const FIELDS = 22, SPAWN = 44, MOTE = 7, MOVER = 6, OUT = 12, MAX_MOVERS = 6, NO_FLOOR = -1e6;
let core;

/** The effects core, started on first use, or null. */
export function spark() {
  if (core === undefined) {
    try { core = read('toybox.effects', 'blood') === 'classic' ? null : start(); } catch (e) { console.warn('Spark (Blood) could not start: using the plain effects.', e); core = null; }
  }
  return core;
}
function start() {
  const bytes = Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)), e = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports;
  e.__wasm_call_ctors?.();
  return e;
}

// Memory inside the Blood module. It moves when it grows, so read .view fresh each time.
class Floats {
  constructor(e, n) { this.e = e; this.n = n; this.at = e.blood_alloc(n * 4, 16) >>> 0; if (!this.at) throw new Error('Spark: out of memory'); this.v = new Float32Array(e.memory.buffer, this.at, n).fill(0); }
  get view() { return this.v.buffer === this.e.memory.buffer ? this.v : (this.v = new Float32Array(this.e.memory.buffer, this.at, this.n)); }
}
// a GPU buffer that always reads from there
const live = (buffer, from) => Object.defineProperty(buffer.setUsage(THREE.DynamicDrawUsage), 'array', { get: () => from.view });
const send = (b, n) => { b.clearUpdateRanges(); b.addUpdateRange(0, n); b.needsUpdate = true; };

const C = new THREE.Color(), linear = new Map(), screen = new Map();
const rgb = (hex, space, kept) => { let c = kept.get(hex); if (!c) { C.set(hex); if (space) C.getRGB(C, space); kept.set(hex, (c = [C.r, C.g, C.b])); } return c; };

// A pool of particles; the two classes below differ in how they are drawn.
class Pool {
  constructor(e, cap, glows) {
    this.e = e; this.cap = cap; this.st = new Floats(e, cap * FIELDS); this.head = new Floats(e, 4); this.p = new Floats(e, SPAWN); this.live = 0; this.glows = glows;
    e.spark_reset(this.head.at, 4, 1 + Math.floor(Math.random() * 1e9));
  }
  /** n particles. o: x y z, jitter, vx vy vz, sx sy sz (spread), life, lifeVar, size, sizeVar, grow, drag, grav, spin, floor, ball, lift, ring, stretch, swirl, kind, alpha (glow: true = adds light). */
  emit(n, o, colors) {
    n = Math.min(this.cap, Math.round(n)); if (n < 1) return;
    const v = this.p.view; v.fill(0);
    v[0] = o.x; v[1] = o.y; v[2] = o.z ?? 0; v[3] = v[4] = v[5] = o.jitter ?? 0; v[6] = o.vx ?? 0; v[7] = o.vy ?? 0; v[8] = o.vz ?? 0; v[9] = o.sx ?? 0; v[10] = o.sy ?? 0; v[11] = o.sz ?? 0;
    v[12] = o.ring ?? 0; v[14] = o.life; v[15] = o.lifeVar ?? 0; v[16] = o.size; v[17] = o.sizeVar ?? 0; v[18] = o.grow ?? 0; v[19] = o.drag ?? 0; v[20] = o.grav ?? 0; v[21] = o.spin ?? 6;
    v[22] = o.floor ?? NO_FLOOR; v[23] = o.stretch ?? 0; v[24] = o.swirl ?? 0; v[25] = o.kind ?? 0; v[26] = (o.alpha ?? 1) * (o.glow ? -1 : 1); v[40] = o.ball ?? 0; v[41] = o.lift ?? 0;
    const list = Array.isArray(colors), many = list ? Math.min(4, colors.length) : 1, from = list && colors.length > 4 ? Math.floor(Math.random() * colors.length) : 0; // four at a time, a different four each time
    v[27] = many;
    for (let i = 0; i < many; i++) { const c = this.glows ? rgb(list ? colors[(from + i) % colors.length] : colors, THREE.SRGBColorSpace, screen) : rgb(list ? colors[(from + i) % colors.length] : colors, null, linear); v[28 + i * 3] = c[0]; v[29 + i * 3] = c[1]; v[30 + i * 3] = c[2]; }
    this.live = this.e.spark_spawn(this.st.at, this.st.n, this.head.at, 4, this.p.at, SPAWN, n);
  }
  move(dt, time = 0, air = null) { if (this.live) this.live = this.e.spark_step(this.st.at, this.st.n, this.head.at, 4, air ? air.at : 0, air ? air.count * MOVER : 0, dt, time); }
}

/** Solid shapes (chips, puffs): copies of one small mesh, one draw call. */
export class Solids extends Pool {
  constructor(e, scene, geo, mat, cap) {
    super(e, cap, false); this.mats = new Floats(e, cap * 16); this.cols = new Floats(e, cap * 3);
    const m = (this.mesh = new THREE.InstancedMesh(geo, mat, cap));
    m.instanceMatrix = live(new THREE.InstancedBufferAttribute(this.mats.view, 16), this.mats); m.instanceColor = live(new THREE.InstancedBufferAttribute(this.cols.view, 3), this.cols);
    m.frustumCulled = false; m.count = 0; scene.add(m);
  }
  update(dt) {
    this.move(dt); const n = this.live, m = this.mesh; m.count = n; m.visible = n > 0; if (!n) return;
    this.e.spark_solids(this.st.at, this.st.n, this.head.at, 4, this.mats.at, this.mats.n, this.cols.at, this.cols.n); send(m.instanceMatrix, n * 16); send(m.instanceColor, n * 3);
  }
}

// ---------------------------------------------------------------- flat pictures
/** The shapes a sprite can have. */
export const KIND = { soft: 0, star: 1, square: 2, streak: 3, ring: 4, heart: 5, petal: 6, flake: 7 };
const CELL = 64;
function drawAtlas() {
  const c = document.createElement('canvas'); c.width = CELL * 8; c.height = CELL;
  const g = c.getContext('2d'), H = CELL / 2, mid = (i) => (i + 0.5) * CELL;
  const glow = (i, r, stops) => { const s = g.createRadialGradient(mid(i), H, 0, mid(i), H, r); for (const [at, a] of stops) s.addColorStop(at, `rgba(255,255,255,${a})`); g.fillStyle = s; g.beginPath(); g.arc(mid(i), H, r, 0, 7); g.fill(); };
  glow(0, 31, [[0, 1], [0.3, 0.6], [0.65, 0.18], [1, 0]]);
  g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = g.lineCap = 'round'; g.lineWidth = 7;
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 11 : 25; g.lineTo(mid(1) + Math.cos(a) * r, H + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
  g.fillRect(mid(2) - 20, 8, 40, 48);
  { const s = g.createLinearGradient(mid(3) - 29, 0, mid(3) + 29, 0); s.addColorStop(0, '#fff0'); s.addColorStop(0.75, '#fff'); s.addColorStop(1, '#fff0'); g.fillStyle = s; g.beginPath(); g.ellipse(mid(3), H, 29, 6, 0, 0, 7); g.fill(); }
  glow(4, 31, [[0, 0], [0.62, 0], [0.84, 1], [0.92, 0.75], [1, 0]]);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(mid(5), 54); g.bezierCurveTo(mid(5) - 44, 24, mid(5) - 14, 0, mid(5), 19); g.bezierCurveTo(mid(5) + 14, 0, mid(5) + 44, 24, mid(5), 54); g.fill();
  g.beginPath(); g.moveTo(mid(6), 6); g.quadraticCurveTo(mid(6) + 24, 26, mid(6), 58); g.quadraticCurveTo(mid(6) - 24, 26, mid(6), 6); g.fill();
  g.lineWidth = 5; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.moveTo(mid(7) - Math.cos(a) * 24, H - Math.sin(a) * 24); g.lineTo(mid(7) + Math.cos(a) * 24, H + Math.sin(a) * 24); g.stroke(); }
  return new THREE.CanvasTexture(c);
}
let atlas = null;
// Glowing and covering sprites in one draw: a glowing one adds its light, a covering one hides what is behind it.
// Colours are screen colours, like everything fast.js draws. No `discard`: phone chips draw faster without it.
const paint = (vertexShader, fragmentShader, uniforms, depthTest = true) => new THREE.ShaderMaterial({
  vertexShader, fragmentShader, uniforms: { map: { value: (atlas ??= drawAtlas()) }, ...uniforms }, transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, forceSinglePass: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
});
const FRAG = 'uniform sampler2D map; varying mediump vec4 vTint; varying mediump float vCover; varying highp vec2 vAt; void main() { mediump float a = texture2D( map, vAt ).a * vTint.a; gl_FragColor = vec4( vTint.rgb * a, a * vCover ); }';
function quads() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g;
}
const meshOf = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = order; return m; };

/** Flat sparkles, one draw call. On `glass` they live on the screen: x and y in screen heights from the middle. */
export class Sprites extends Pool {
  constructor(e, scene, cap, glass = false) {
    super(e, cap, true); this.out = new Floats(e, cap * OUT);
    const geo = quads(); this.data = live(new THREE.InstancedInterleavedBuffer(this.out.view, OUT), this.out);
    ['ia', 'ib', 'ic'].forEach((name, i) => geo.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    this.mesh = meshOf(geo, paint(`
      attribute vec4 ia, ib, ic; varying mediump vec4 vTint; varying mediump float vCover; varying highp vec2 vAt; uniform vec2 fog;
      void main() {
        float kind = floor( ib.w / 16.0 ), turn = ib.w - kind * 16.0; vec2 q = position.xy * ia.w, p;
        vec4 at = ${glass ? 'vec4( ia.xyz, 1.0 )' : 'viewMatrix * vec4( ia.xyz, 1.0 )'};
        vec2 along = ${glass ? 'ib.xy' : '( mat3( viewMatrix ) * ib.xyz ).xy'}; float len = length( along );
        if ( len > 0.001 ) { vec2 d = along / len; p = d * q.x * ( 1.0 + len / ia.w ) + vec2( - d.y, d.x ) * q.y; }
        else { float c = cos( turn ), s = sin( turn ); if ( kind == 2.0 || kind == 6.0 ) q.y *= cos( turn * 2.0 + ia.w * 90.0 ); p = mat2( c, s, - s, c ) * q; }
        at.xy += p;
        gl_Position = ${glass ? 'vec4( at.x * 2.0 * projectionMatrix[ 0 ][ 0 ] / projectionMatrix[ 1 ][ 1 ], at.y * 2.0, 0.0, 1.0 )' : 'projectionMatrix * at'};
        float clear = ${glass ? '1.0' : 'smoothstep( 0.5, 2.0, - at.z ) * ( 1.0 - smoothstep( fog.x, fog.y, - at.z ) )'};
        vAt = vec2( ( position.x + 0.5 + kind ) / 8.0, position.y + 0.5 ); vTint = vec4( ic.rgb, abs( ic.a ) * clear ); vCover = step( 0.0, ic.a );
      }`, FRAG, { fog: { value: new THREE.Vector2(90, 210) } }, !glass), glass ? 100 : 5);
    if (!glass) this.mesh.onBeforeRender = (r, s) => { if (s.fog) this.mesh.material.uniforms.fog.value.set(s.fog.near, s.fog.far); };
    scene.add(this.mesh);
  }
  update(dt, time, air) {
    this.move(dt, time, air); const n = this.live; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (!n) return;
    this.e.spark_sprites(this.st.at, this.st.n, this.head.at, 4, this.out.at, this.out.n); send(this.data, n * OUT);
  }
}

/** Things that push the air this frame. */
export class Wind {
  constructor(e) { this.f = new Floats(e, MAX_MOVERS * MOVER); this.at = this.f.at; this.count = 0; }
  add(x, y, z, vx, vz, reach) { if (this.count >= MAX_MOVERS) return; const v = this.f.view, o = this.count++ * MOVER; v[o] = x; v[o + 1] = y; v[o + 2] = z; v[o + 3] = vx; v[o + 4] = vz; v[o + 5] = reach; }
}

const WIDE = 44, HIGH = 18;
/** Small things floating everywhere (petals, snow, fireflies): moved once, repeated around the camera. */
export class Motes {
  constructor(e, scene, cap) {
    this.e = e; this.cap = cap; this.st = new Floats(e, cap * MOTE); this.head = new Floats(e, 4); this.air = new Floats(e, 8); this.out = new Floats(e, cap * 4); this.kind = null;
    e.spark_motes_reset(this.st.at, this.st.n, this.head.at, 4, WIDE, HIGH, 7);
    const geo = quads(); this.at = live(new THREE.InstancedBufferAttribute(this.out.view, 4), this.out); geo.setAttribute('ia', this.at);
    this.u = { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, size: { value: 0.2 }, alpha: { value: 1 }, clock: { value: 0 }, kind: { value: 0 }, glow: { value: 0 } };
    this.mesh = meshOf(geo, paint(`
      attribute vec4 ia; varying mediump vec4 vTint; varying mediump float vCover; varying highp vec2 vAt; uniform vec3 c0, c1; uniform float size, alpha, clock, kind, glow;
      void main() {
        vec3 box = vec3( ${WIDE}.0, ${HIGH}.0, ${WIDE}.0 ), d = mod( ia.xyz - cameraPosition + box * 0.5, box ) - box * 0.5; vec4 at = viewMatrix * vec4( cameraPosition + d, 1.0 );
        float turn = clock * ( 0.5 + ia.w ) * 2.0 + ia.w * 40.0, c = cos( turn ), s = sin( turn ); vec2 q = position.xy * size * ( 0.6 + ia.w * 0.8 ); if ( kind == 6.0 ) q.y *= cos( turn * 1.7 );
        at.xy += mat2( c, s, - s, c ) * q; gl_Position = projectionMatrix * at; vAt = vec2( ( position.x + 0.5 + kind ) / 8.0, position.y + 0.5 );
        float seen = smoothstep( 2.0, 5.0, - at.z ) * ( 1.0 - smoothstep( 0.75, 1.0, length( d ) / ${WIDE / 2}.0 ) );
        vTint = vec4( mix( c0, c1, step( 0.5, fract( ia.w * 7.0 ) ) ), alpha * seen * mix( 1.0, 0.55 + 0.45 * sin( clock * 3.0 + ia.w * 60.0 ), glow ) ); vCover = 1.0 - glow;
      }`, FRAG, this.u), 4);
    scene.add(this.mesh);
  }
  set(a) {
    this.kind = a; if (!a) { this.mesh.visible = false; return; }
    this.air.view.set([...a.wind, a.swirl, WIDE, HIGH, 1.3]); const u = this.u;
    C.set(a.colors[0]).getRGB(u.c0.value, THREE.SRGBColorSpace); C.set(a.colors[1]).getRGB(u.c1.value, THREE.SRGBColorSpace); u.size.value = a.size; u.alpha.value = a.alpha ?? 0.9; u.kind.value = a.kind; u.glow.value = a.glow ? 1 : 0;
  }
  update(dt, time, wind, on) {
    if (!(this.mesh.visible = !!this.kind && on)) return;
    const n = this.e.spark_motes(this.st.at, this.st.n, wind.at, wind.count * MOVER, this.air.at, this.air.n, dt, time, this.out.at, this.out.n);
    this.u.clock.value = time % 1000; this.mesh.geometry.instanceCount = n; send(this.at, n * 4);
  }
}
