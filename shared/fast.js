// Speed for weak phone GPUs. Import this first in any three.js game.
//
// three.js works out light, colour space and fog again for EVERY PIXEL. On a cheap phone that is nearly all of
// the frame time. These games are soft round shapes in plain colours, so here light and colour are worked out
// per corner instead, and a pixel only has to look up its colour. Same materials, same code in the games:
// MeshLambertMaterial, MeshToonMaterial and MeshBasicMaterial just get cheaper shaders.
//
// Supported: vertex colours, instancing + instance colours, map, emissive(Map), opacity, alphaTest, linear fog,
// hemisphere / ambient / directional light, and spotlights (those stay per pixel). flatShading is ignored:
// use geometry with one normal per face for that look. Text added at "//@glow" can add to `light`.
import * as THREE from 'three';
import { read, write } from './save.js';

const VERT = `
#include <common>
#include <uv_pars_vertex>
#ifdef USE_COLOR
#elif defined( USE_INSTANCING_COLOR )
#endif
uniform vec3 diffuse;
varying mediump vec3 vCol;
#ifdef USE_FOG
  varying highp float vDepth;
#endif
#ifdef LIT
  uniform vec3 emissive;
  uniform vec3 ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
    uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
  #endif
  #if NUM_DIR_LIGHTS > 0
    struct DirectionalLight { vec3 direction; vec3 color; };
    uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
  #endif
  #ifdef TOONY
    varying mediump vec3 vSun;
    varying mediump float vNL;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    varying highp vec3 vPos; varying mediump vec3 vN, vBase;
  #endif
#endif
vec3 toScreen( vec3 c ) { c = max( c, vec3( 0.0 ) ); return mix( pow( c, vec3( 0.41666 ) ) * 1.055 - 0.055, c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) ); }
void main() {
  #include <uv_vertex>
  vec3 base = diffuse;
  #ifdef USE_COLOR
    base *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    base *= instanceColor.rgb;
  #endif
  #include <begin_vertex>
  #include <project_vertex>
  #ifdef USE_FOG
    vDepth = - mvPosition.z;
  #endif
  #ifdef LIT
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    vec3 n = normalize( transformedNormal );
    vec3 light = ambientLightColor;
    #if NUM_HEMI_LIGHTS > 0
      light += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, 0.5 * dot( n, hemisphereLights[ 0 ].direction ) + 0.5 );
    #endif
    //@glow
    #ifndef USE_EMISSIVEMAP
      vec3 own = emissive;
    #else
      vec3 own = vec3( 0.0 );
    #endif
    #ifdef TOONY
      vCol = toScreen( base * light * RECIPROCAL_PI + own ); vSun = vCol; vNL = 0.5;
      #if NUM_DIR_LIGHTS > 0
        vSun = toScreen( base * ( light + directionalLights[ 0 ].color ) * RECIPROCAL_PI + own );
        vNL = dot( n, directionalLights[ 0 ].direction ) * 0.5 + 0.5;
      #endif
    #else
      #if NUM_DIR_LIGHTS > 0
        light += directionalLights[ 0 ].color * max( 0.0, dot( n, directionalLights[ 0 ].direction ) );
      #endif
      vCol = toScreen( base * light * RECIPROCAL_PI + own );
    #endif
    #if NUM_SPOT_LIGHTS > 0
      vPos = mvPosition.xyz; vN = n; vBase = sqrt( base );
    #endif
  #else
    vCol = toScreen( base );
  #endif
}`;

const FRAG = `
uniform mediump float opacity;
varying mediump vec3 vCol;
#ifdef USE_FOG
  uniform mediump vec3 fogColor; uniform highp float fogNear, fogFar; varying highp float vDepth;
#endif
#ifdef USE_MAP
  uniform sampler2D map; varying highp vec2 vMapUv;
#endif
#ifdef USE_ALPHATEST
  uniform mediump float alphaTest;
#endif
#ifdef LIT
  #ifdef USE_EMISSIVEMAP
    uniform sampler2D emissiveMap; uniform mediump vec3 emissive; varying highp vec2 vEmissiveMapUv;
  #endif
  #ifdef TOONY
    uniform sampler2D gradientMap; varying mediump vec3 vSun; varying mediump float vNL;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    struct SpotLight { vec3 position; vec3 direction; vec3 color; float distance; float decay; float coneCos; float penumbraCos; };
    uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
    varying highp vec3 vPos; varying mediump vec3 vN, vBase;
  #endif
#endif
void main() {
  mediump vec4 c = vec4( vCol, opacity );
  #if defined( LIT ) && defined( TOONY )
    c.rgb = mix( vCol, vSun, texture2D( gradientMap, vec2( vNL, 0.0 ) ).r );
  #endif
  #if defined( LIT ) && NUM_SPOT_LIGHTS > 0
    if ( spotLights[ 0 ].color.r > 0.01 ) {
      highp vec3 toLight = spotLights[ 0 ].position - vPos; highp float far = length( toLight ); toLight /= far;
      mediump float cone = smoothstep( spotLights[ 0 ].coneCos, spotLights[ 0 ].penumbraCos, dot( toLight, spotLights[ 0 ].direction ) );
      if ( cone > 0.0 ) {
        mediump float cut = far / spotLights[ 0 ].distance; cut *= cut; cut = clamp( 1.0 - cut * cut, 0.0, 1.0 );
        c.rgb = sqrt( c.rgb * c.rgb + vBase * vBase * spotLights[ 0 ].color * ( cone * cut * cut * max( 0.0, dot( normalize( vN ), toLight ) ) / ( far * 3.14159 ) ) );
      }
    }
  #endif
  #ifdef USE_MAP
    mediump vec4 t = texture2D( map, vMapUv ); c *= vec4( pow( t.rgb, vec3( 0.4545 ) ), t.a );
  #endif
  #if defined( LIT ) && defined( USE_EMISSIVEMAP )
    c.rgb += pow( texture2D( emissiveMap, vEmissiveMapUv ).rgb * emissive, vec3( 0.4545 ) ) * 0.5;
  #endif
  #ifdef USE_ALPHATEST
    if ( c.a < alphaTest ) discard;
  #endif
  #ifdef OPAQUE
    c.a = 1.0;
  #endif
  #ifdef USE_FOG
    mediump float k = clamp( ( vDepth - fogNear ) / ( fogFar - fogNear ), 0.0, 1.0 );
    c.rgb = mix( c.rgb, fogColor, k * k * ( 3.0 - 2.0 * k ) );
  #endif
  gl_FragColor = c;
}`;
for (const [name, defs] of [['basic', ''], ['lambert', '#define LIT\n'], ['toon', '#define LIT\n#define TOONY\n']]) Object.assign(THREE.ShaderLib[name], { vertexShader: defs + VERT, fragmentShader: defs + FRAG });

// ---------------------------------------------------------------- picture quality
// [picture pixels per page unit, smooth edges]. Smooth edges can only be chosen when a game starts.
const LEVELS = [[0.6, false], [0.75, false], [0.9, false], [1, true], [1.25, true], [1.5, true]];
const KEY = 'toybox.quality', touch = matchMedia('(pointer: coarse)').matches;

/** The renderer every game should use: opaque canvas, sharp enough, never sharper than this phone can handle. */
export function makeRenderer(canvas) {
  // every phone starts in the middle; after that it remembers what worked
  let level = read(KEY, touch ? 3 : 5); if (!(level in LEVELS)) level = 3;
  const smooth = LEVELS[level][1];
  const context = canvas.getContext('webgl2', { alpha: false, antialias: smooth, depth: true, stencil: false, powerPreference: 'high-performance' });
  const renderer = new THREE.WebGLRenderer({ canvas, context: context ?? undefined, antialias: smooth });
  renderer.info.autoReset = true;
  const resize = () => { tick = 99; /* changing the size wipes the picture: draw at the very next chance */ renderer.setPixelRatio(Math.min(LEVELS[level][0], Math.max(1, devicePixelRatio || 1))); renderer.setSize(innerWidth, innerHeight, false); };
  let tick = 0; resize();

  let last = 0, screen = 0, every = 1, prev = 0, skip = 0;     // which screen refreshes to draw on
  const gaps = [], seen = []; let settle = 90, before = 0, tries = 0, good = 0, stuck = false;
  const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const stats = read('toybox.fps', false) ? makeStats(renderer) : null;

  function judge() {
    const g = median(gaps), slow = gaps.filter((x) => x > 22).length; gaps.length = 0;
    if (before && g > before * 0.93) { if (++tries >= 2) { stuck = true; level = Math.min(LEVELS.length - 1, level + tries); resize(); return; } } // fewer pixels didn't help: give them back
    else tries = 0;
    before = 0;
    if (slow > 20 && level > 0) { before = g; level--; good = 0; resize(); settle = 20; write(KEY, level); }
    else if (slow < 3 && ++good === 25 && level < LEVELS.length - 1 && LEVELS[level][0] < devicePixelRatio) write(KEY, level + 1); // 25 calm seconds or so: try nicer next time
  }

  return {
    renderer, resize,
    /** Whether this phone keeps up well enough for extras like weather. */
    get rich() { return level >= 3; },
    /** Call with the time given by the animation loop; draw only when it returns true. Aims for a steady 60 a second. */
    due(now) {
      if (prev) { const r = now - prev; if (r > 2 && r < 60 && seen.length < 40) { seen.push(r); if (seen.length === 40) { screen = [...seen].sort((a, b) => a - b)[8]; every = Math.max(1, Math.round(16.6 / screen)); if (screen > 10) every = 1; } } }
      prev = now; if (++tick < every) return false;
      tick = 0;
      const gap = now - last; last = now;
      if (gap > 400) { settle = 45; gaps.length = 0; stats?.skip(); return true; } // came back from another app
      if (settle > 0) settle--; else if (!stuck) { gaps.push(gap); if (gaps.length >= 60) judge(); }
      stats?.frame(gap, LEVELS[level], screen);
      return true;
    },
    stats,
  };
}

// Tap the version text on the grid three times to switch this on or off: a small line with the real speed.
function makeStats(renderer) {
  const e = document.createElement('div'); e.style.cssText = 'position:fixed;z-index:99;left:50%;bottom:0;transform:translateX(-50%);padding:2px 8px;background:#000c;color:#7f7;font:11px/1.3 monospace;white-space:nowrap;pointer-events:none';
  document.body.append(e);
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 48);
  let n = 0, sum = 0, worst = 0, js = 0, from = 0;
  return {
    skip() { n = sum = worst = js = 0; },
    begin() { from = performance.now(); }, end() { js += performance.now() - from; },
    frame(gap, level, screen) {
      n++; sum += gap; worst = Math.max(worst, gap); if (sum < 1000) return;
      e.textContent = `${Math.round((n * 1000) / sum)} fps · worst ${Math.round(worst)} ms · code ${(js / n).toFixed(1)} ms · x${level[0]}${level[1] ? ' smooth' : ''} · ${screen ? Math.round(1000 / screen) : '?'} Hz · ${renderer.info.render.calls} draws · ${gpu}`;
      n = sum = worst = js = 0;
    },
  };
}

/** Sky: a gradient drawn last, so only where nothing else is. Much cheaper than a background picture. */
export function makeSky(scene, top, bottom, at = 0.38) {
  const geo = new THREE.BufferGeometry(), t = new THREE.Color(), b = new THREE.Color(), low = at * 2 - 1, col = new THREE.Float32BufferAttribute(new Float32Array(18), 3);
  const colour = (top, bottom) => { t.set(top).getRGB(t, THREE.SRGBColorSpace); b.set(bottom).getRGB(b, THREE.SRGBColorSpace); for (let i = 0; i < 6; i++) { const c = i < 2 ? t : b; col.setXYZ(i, c.r, c.g, c.b); } col.needsUpdate = true; };
  colour(top, bottom);
  geo.setAttribute('position', new THREE.Float32BufferAttribute([1, low, -1].flatMap((y) => [-1, y, 1, 1, y, 1]), 3));
  geo.setAttribute('color', col);
  geo.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ depthWrite: false, vertexColors: true,
    vertexShader: 'varying mediump vec3 c; void main() { c = color; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader: 'varying mediump vec3 c; void main() { gl_FragColor = vec4( c, 1.0 ); }' }));
  m.frustumCulled = false; m.renderOrder = 90; m.userData.paint = colour; scene.add(m); return m;
}

/** Build every shader now, hidden things included, so nothing stutters the first time it shows up. */
export function warmUp(renderer, scene, camera) {
  const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  renderer.compile(scene, camera); for (const o of hidden) o.visible = false;
}
