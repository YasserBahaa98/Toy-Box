// Make a band! Drag monsters onto the stage (or just tap them): each one plays its own part and it always fits. Tap one
// on the stage for a silly solo, drag it off again, change the kind of music, set off the show. Then the big concert.
// The fans ask for somebody: too late, and tomatoes fly. Monsters doze off if you leave them alone. The songs are new every time.
import * as THREE from 'three';
import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeHat } from '../../shared/animals.js';
import { blob as B, join, vcMat, scatter, makeCrowd, put } from '../../shared/scenery.js';
import { bx, cylY, paint } from '../../shared/geo.js';
import { tone, noise } from '../../shared/synth.js';
import { clamp, damp, rand, pick, shuffle } from '../../shared/math.js';

const g = createGame({ id: 'monster-band', title: 'Monster Band', drag: true, music: false, fov: 34, far: 140, fog: [60, 140], sky: ['#2a1f6b', '#b04fc9'],
  buttons: [{ key: 'style', icon: '🏝️', color: '#ff7a3d', tap: true, at: 'tool t1' }, { key: 'show', icon: '🎆', color: '#36c26e', tap: true, at: 'tool t3' }] });
const { scene, sfx } = g, bits = makeBits(scene, { chips: 220, puffs: 120 }), V = new THREE.Vector3();
const SPOTS = [-12.2, -6.8, -1.4, 4, 9.4], SEATS = [-13.4, -10.2, -7, -3.8, -0.6, 2.6, 5.8, 9], FLOOR = -1.2, LOW = -6.3;

// ---------------------------------------------------------------- the music. 16 steps in a bar, 4 chords in a row.
const LOOKS = [['🪩', '#2a1f6b', '#b04fc9', 0x7a4fe0, 0x3a2a86], ['🏝️', '#28b4f0', '#ffe9b0', 0xf2c66d, 0x2f9fd0], ['🛸', '#07122e', '#1f8f96', 0x2fc9b4, 0x123a5a], ['🌋', '#4a1f3f', '#ff8a4a', 0xff7a3d, 0x6a2a3f], ['🍭', '#ff8fc8', '#fff0c9', 0xffa9cf, 0xd95f9f], ['🌙', '#101a4f', '#6a5fc0', 0x5a6fd8, 0x1f2a6a], ['🍀', '#1f8f6a', '#d9ffb0', 0x7ed957, 0x1f6a4a], ['🧊', '#5fb8ff', '#f3f9ff', 0xbfe6ff, 0x4a8fd0]];
let STYLE = [], PAT = {};
/** Three new kinds of music and new things to play for everybody. */
function compose() {
  const some = (list, n) => shuffle(list).slice(0, n).sort((a, b) => a - b), mood = shuffle([[88, 102], [106, 120], [124, 140]]);
  STYLE = shuffle(LOOKS).slice(0, 3).map(([icon, a, b, floor, wall], i) => ({ icon, sky: [a, b], floor, wall, bpm: Math.round(rand(...mood[i])), root: pick([196, 208, 220, 233, 247, 262]), chords: pick([[0, 5, 7, 5], [0, 7, 9, 5], [0, 3, 10, 5], [0, 9, 5, 7], [0, 5, 0, 7], [9, 5, 0, 7]]), w: pick(['square', 'triangle', 'sawtooth']), kick: pick([[0, 4, 8, 12], [0, 6, 8, 14], [0, 3, 8, 11], [0, 7, 10], [0, 3, 6, 10, 12]]), swing: pick([0, 0, 0.12, 0.2]) }));
  PAT = { tuba: [0, ...some([2, 3, 4, 6, 8, 10, 11, 12, 14], 5)], tubaN: [0, ...Array.from({ length: 5 }, () => pick([0, 7, 12, 0, 7]))], burp: some([2, 5, 7, 10, 13, 15], 3), robot: some([0, 1, 2, 3, 5, 6, 8, 9, 10, 11, 13, 14, 15], 8), plink: Array.from({ length: 8 }, () => Math.floor(rand(7))), snap: some([3, 7, 11, 14, 15], 1) };
}
compose();
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21], hz = (n) => S.root * Math.pow(2, n / 12), note = (c, i) => hz(c + (c === 3 || c === 10 ? [0, 2, 4, 7, 9][i % 5] : SCALE[i % 5]) + 12 * Math.floor(i / 5));
let S = STYLE[0], tune = [];
// each part: play(step, bar chord, t = delay) returns how wide the mouth goes (0 = this one rests now)
const PART = {
  drum(s, c, t) { let m = 0; if (S.kick.includes(s)) { tone({ f: 150, f2: 45, type: 'sine', t, d: 0.22, v: 0.42 }); m = 1; } if (s === 4 || s === 12) { noise({ t, d: 0.13, v: 0.22, f: 1700, q: 0.7 }); tone({ f: 210, f2: 130, type: 'triangle', t, d: 0.09, v: 0.16 }); m = 0.8; } return m; },
  tuba(s, c, t) { if (!PAT.tuba.includes(s)) return 0; const f = hz(c + PAT.tubaN[PAT.tuba.indexOf(s)]) / 4; tone({ f: f * 0.96, f2: f, type: 'sawtooth', t, d: 0.21, v: 0.17, a: 0.015 }); tone({ f, type: 'sine', t, d: 0.24, v: 0.2 }); return 1; },
  opera(s, c, t) { if (s % 8) return 0; const f = note(c, (s ? 6 : 7)); for (let i = 0; i < 5; i++) tone({ f: f * (1 + (i % 2 ? 0.014 : -0.008)), f2: f * (i % 2 ? 0.992 : 1.014), type: 'triangle', t: t + i * 0.13, d: 0.21, v: 0.065, a: 0.05 }); tone({ f: f * 1.5, type: 'sine', t, d: 0.65, v: 0.035, a: 0.1 }); return 1.5; },
  plink(s, c, t) { if (s % 2) return 0; const f = note(c, PAT.plink[s / 2]) * 2; tone({ f, type: 'sine', t, d: 0.25, v: 0.11, a: 0.002 }); tone({ f: f * 4, type: 'sine', t, d: 0.05, v: 0.04, a: 0.001 }); return 0.6; },
  burp(s, c, t) { if (!PAT.burp.includes(s)) return 0; const f = hz(c) / 3; for (let i = 0; i < 4; i++) tone({ f: f * rand(0.8, 1.25), f2: f * 0.6, type: 'sawtooth', t: t + i * 0.035, d: 0.05, v: 0.17 }); return 1.3; },
  bird(s, c, t) { const n = tune[s]; if (n < 0) return 0; const f = note(c, n) * 2; tone({ f: f * 0.93, f2: f, type: 'sine', t, d: 0.19, v: 0.1, a: 0.015 }); return 0.9; },
  robot(s, c, t) { if (!PAT.robot.includes(s)) return 0; tone({ f: note(c, (s * 3) % 7), type: S.w, t, d: 0.08, v: 0.042 }); return 0.7; },
  snap(s, c, t) { if (s % 4 === 2) { noise({ t, d: 0.05, v: 0.13, f: 5200, type: 'highpass' }); return 0.5; } if (s === 4 || s === 12 || PAT.snap.includes(s)) { noise({ t, d: 0.07, v: 0.24, f: 1100, q: 1.6 }); noise({ t: t + 0.018, d: 0.07, v: 0.17, f: 1500, q: 1.4 }); return 1; } return 0; },
};
const SOLO = { // a tap on the stage
  drum: () => { for (let i = 0; i < 9; i++) { tone({ f: 260 - i * 20, f2: 60, t: i * 0.07, d: 0.12, v: 0.3 }); } noise({ t: 0.65, d: 0.8, v: 0.2, f: 6000, type: 'highpass' }); }, tuba: () => { [0, 1, 2, 3, 4, 5].forEach((i) => tone({ f: 60 + i * 9, f2: 50, type: 'sawtooth', t: i * 0.11, d: 0.12, v: 0.26 })); }, opera: () => { tone({ f: 520, f2: 1560, type: 'triangle', d: 0.7, v: 0.13, a: 0.05 }); for (let i = 0; i < 7; i++) tone({ f: i % 2 ? 1500 : 1600, type: 'triangle', t: 0.65 + i * 0.09, d: 0.11, v: 0.12 }); },
  plink: () => { for (let i = 0; i < 12; i++) tone({ f: note(0, i % 10) * 2, t: i * 0.05, d: 0.2, v: 0.12 }); }, burp: () => { for (let i = 0; i < 15; i++) tone({ f: rand(70, 125), f2: 55, type: 'sawtooth', t: i * 0.065, d: 0.09, v: 0.25 }); }, bird: () => { for (let i = 0; i < 6; i++) tone({ f: 1400, f2: 2500, t: i * 0.11, d: 0.09, v: 0.13 }); }, robot: () => { for (let i = 0; i < 10; i++) tone({ f: pick([220, 440, 660, 880, 330]), type: 'square', t: i * 0.07, d: 0.06, v: 0.09 }); }, snap: () => { for (let i = 0; i < 8; i++) noise({ t: i * 0.07, d: 0.06, v: 0.22, f: 900 + i * 250, q: 1.6 }); },
};

// ---------------------------------------------------------------- monsters, about 4 high, feet at 0
const eye = (x, y, z, r, s = 0) => [B(x, y, z, r, r * 1.1, r * 0.6, 0xffffff, 2), B(x + s, y - r * 0.05, z + r * 0.48, r * 0.5, r * 0.58, r * 0.3, 0x1f1b2e, 1), B(x + s + r * 0.16, y + r * 0.2, z + r * 0.72, r * 0.16, r * 0.17, r * 0.1, 0xffffff, 0)];
const feet = (c, w = 0.7) => [-1, 1].map((s) => B(s * w, 0.2, 0.3, 0.55, 0.28, 0.7, c)), horn = (x, y, c, a = 0) => paint(new THREE.ConeGeometry(0.24, 0.9, 7), c).rotateZ(a).translate(x, y, 0), T = (r, t, c) => paint(new THREE.TorusGeometry(r, t, 6, 16), c);
const LOOK = { // mouth: [y, z, width]
  drum: { c: 0xff7a3d, mouth: [2.55, 1.5, 0.75], body: () => [B(0, 1.9, 0, 1.85, 1.75, 1.5, 0xff7a3d, 2), ...eye(-0.6, 3.25, 1.05, 0.5, 0.08), ...eye(0.6, 3.25, 1.05, 0.5, -0.08), horn(-1, 3.7, 0xffe14d, 0.4), horn(1, 3.7, 0xffe14d, -0.4), paint(new THREE.CylinderGeometry(1.15, 1.15, 0.8, 16).rotateX(Math.PI / 2).translate(0, 1.15, 1.4), 0xe23b4e), paint(new THREE.CylinderGeometry(1.05, 1.05, 0.86, 16).rotateX(Math.PI / 2).translate(0, 1.15, 1.42), 0xfff2dc), ...feet(0xd95a20, 1)] },
  tuba: { c: 0x3d9bff, mouth: [2.5, 1.02, 0.42], body: () => [B(0, 2.1, 0, 1.15, 2.15, 1, 0x3d9bff, 2), B(0, 1.5, 0.35, 0.8, 1.3, 0.75, 0xbfe0ff, 2), ...eye(0, 3.45, 0.75, 0.72), T(1, 0.22, 0xffc93d).translate(-0.9, 1.5, 0.9), paint(new THREE.CylinderGeometry(1.05, 0.25, 1.6, 14, 1, true).rotateZ(0.5).translate(-1.9, 3.3, 0.6), 0xffd95e), paint(new THREE.CylinderGeometry(0.9, 0.2, 1.4, 14).rotateZ(0.5).translate(-1.88, 3.26, 0.6), 0x9a6a10), ...feet(0x2479d6)] },
  opera: { c: 0xff6fae, mouth: [2, 1.35, 0.8], body: () => [B(0, 1.6, 0, 1.75, 1.6, 1.4, 0xff6fae, 2), ...eye(-0.55, 3, 0.85, 0.42), ...eye(0.55, 3, 0.85, 0.42), ...[0, 1, 2, 3, 4].map((i) => B(Math.cos(0.5 + i * 0.54) * 1.4, 3.1 + Math.sin(0.5 + i * 0.54) * 1.1, -0.2, 0.65, 0.65, 0.6, 0xffc93d)), ...Array.from({ length: 7 }, (_, i) => B(Math.cos(i * 0.45 + 3.6) * 1.35, 1.4 + Math.sin(i * 0.45 + 3.6) * 0.6, 1.2, 0.2, 0.2, 0.2, 0xffffff)), ...feet(0xe04a8c)] },
  plink: { c: 0x8fe04a, mouth: [2.3, 1.02, 0.5], body: () => [B(0, 2, 0, 1.15, 1.3, 1.05, 0x8fe04a, 2), ...[-0.75, 0, 0.75].flatMap((x, i) => [cylY(0.09, 0.09, 0.9, 5, x, 3.35, 0, 0x6fbf33), ...eye(x, 3.95 + (i === 1 ? 0.25 : 0), 0.05, 0.36)]), ...[0xff5a5a, 0xffa53d, 0xffe14d, 0x5ab8ff, 0xb57bff].map((c, i) => bx(0.46, 0.18, 1.5 - i * 0.16, (i - 2) * 0.54, 1.1, 1.35, c)), ...feet(0x6fbf33)] },
  burp: { c: 0xa877f0, mouth: [1.6, 1.62, 1.05], body: () => [B(0, 1.5, 0, 2, 1.5, 1.65, 0xa877f0, 2), ...eye(-0.75, 2.85, 0.75, 0.55, 0.1), ...eye(0.75, 2.85, 0.75, 0.42, -0.08), ...[[-1.2, 1.9], [1.35, 1.6], [1, 2.35], [-1.5, 1.2]].map(([x, y]) => B(x, y, 1, 0.25, 0.25, 0.2, 0xffe14d)), B(0, 3.05, 0, 0.3, 0.55, 0.3, 0x7ed957), ...feet(0x8250d6, 1.1)] },
  bird: { c: 0xffd23f, mouth: [2.75, 1.15, 0.42], body: () => [B(0, 1.75, 0, 1.2, 1.45, 1.1, 0xffd23f, 2), B(0, 1.4, 0.45, 0.85, 1, 0.8, 0xfff5c9, 2), ...eye(-0.5, 3.15, 0.75, 0.5), ...eye(0.5, 3.15, 0.75, 0.5), paint(new THREE.ConeGeometry(0.42, 0.9, 8).rotateX(Math.PI / 2 - 0.15).translate(0, 2.95, 1.35), 0xff8c2e), ...[-1, 1].map((s) => B(s * 1.25, 1.8, 0, 0.3, 0.85, 0.6, 0xffb52e)), ...[-0.3, 0, 0.3].map((x, i) => B(x, 3.85 + (i === 1 ? 0.25 : 0), -0.1, 0.16, 0.45, 0.16, 0xff5f6d)), ...[-1, 1].map((s) => B(s * 0.5, 0.15, 0.4, 0.42, 0.16, 0.6, 0xff8c2e))] },
  robot: { c: 0x9fb4cc, mouth: [2.35, 0.98, 0.6], body: () => [bx(2.1, 1.7, 1.5, 0, 1.15, 0, 0x8aa3c0), bx(2.4, 1.6, 1.7, 0, 2.85, 0, 0xc3d2e4), ...eye(-0.55, 3.15, 0.75, 0.42), ...eye(0.55, 3.15, 0.75, 0.42), cylY(0.07, 0.07, 0.7, 5, 0, 3.95, 0, 0x5a6b80), B(0, 4.4, 0, 0.25, 0.25, 0.25, 0xff4d5e), ...[0xff5a5a, 0xffe14d, 0x5fe08a].map((c, i) => B((i - 1) * 0.55, 1.25, 0.76, 0.18, 0.18, 0.1, c)), ...[-1, 1].map((s) => bx(0.35, 1.2, 0.4, s * 1.3, 1.2, 0.1, 0x5a6b80)), ...feet(0x5a6b80, 0.6)] },
  snap: { c: 0x2fc9b4, mouth: [2.1, 1.25, 1], body: () => [B(0, 1.55, 0, 1.6, 1.5, 1.3, 0x2fc9b4, 2), B(0, 1.2, 0.45, 1.2, 1, 1, 0xd6fff4, 2), ...[-1, 1].flatMap((s) => [B(s * 0.85, 3, 0.1, 0.6, 0.6, 0.6, 0x2fc9b4, 1), ...eye(s * 0.85, 3.1, 0.45, 0.46, -s * 0.08), B(s * 1.75, 1.7, 0.7, 0.5, 0.62, 0.34, 0xffffff)]), ...feet(0x1f9f8e, 0.95)] },
};
const mouthGeo = join([B(0, 0, 0, 1, 0.7, 0.32, 0x4a1530, 2), B(0, -0.3, 0.16, 0.6, 0.3, 0.2, 0xff6f86, 1)]), stick = join([cylY(0.12, 0.12, 1.4, 6, 0, 0.5, 0, 0xf3d9a5), B(0, 1.2, 0, 0.25, 0.25, 0.25, 0xffffff)]);
const monsters = Object.entries(LOOK).map(([k, q], i) => { const root = new THREE.Group(), body = put(root, join(q.body()), vcMat), mouth = put(body, mouthGeo, vcMat, 0, q.mouth[0], q.mouth[1]); if (k === 'drum') for (const s of [-1, 1]) { const st = put(body, stick, vcMat, s * 1.6, 1.8, 1.4); st.name = 'stick'; st.rotation.z = s * 0.7; } scene.add(root); return { k, q, i, root, body, mouth, w: q.mouth[2], open: 0, hit: 0, spot: -1, solo: 0, spin: 0, p: rand(9), at: new THREE.Vector3(), s: 0.72, fly: 1, from: new THREE.Vector3(), order: 0 }; });

// what the fans want, and what they throw
const bubble = new THREE.Group(); bubble.position.set(4, 4.9, 1.5); scene.add(bubble); put(bubble, join([B(0, 0, 0, 2.3, 1.75, 0.3, 0xffffff, 2), B(1.9, -1.6, 0, 0.45, 0.4, 0.2, 0xffffff), B(2.6, -2.2, 0, 0.25, 0.22, 0.15, 0xffffff)]), vcMat); const want3d = put(bubble, monsters[0].body.geometry, vcMat, 0, -1.25, 0.9); want3d.scale.setScalar(0.58); bubble.visible = false;
const tomato = put(scene, join([B(0, 0, 0, 0.75, 0.65, 0.75, 0xff3b30, 2), B(0, 0.62, 0, 0.35, 0.12, 0.35, 0x3fae49)]), vcMat); tomato.visible = false;
const HATS = ['party', 'crown', 'cap', 'top', 'flower'], TOP = { drum: 3.45, tuba: 4.1, opera: 3.95, plink: 4.6, burp: 3.05, bird: 4, robot: 4.55, snap: 2.7 };

// ---------------------------------------------------------------- the stage
const stageTop = put(scene, paint(new THREE.BoxGeometry(34, 1.4, 9), 0xffffff), new THREE.MeshLambertMaterial({ vertexColors: true }), 0, FLOOR - 0.7, -1.5), wall = put(scene, paint(new THREE.BoxGeometry(60, 9, 1), 0xffffff), new THREE.MeshLambertMaterial({ vertexColors: true }), 0, FLOOR - 5.9, 2.4);
put(scene, join([...[-1, 1].flatMap((s) => [bx(2.4, 3, 2, s * 17, FLOOR + 1.5, -3, 0x2a2440), bx(2.4, 3, 2, s * 17, FLOOR + 4.6, -3, 0x352d52), ...[1.5, 4.6].map((y) => paint(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 14).rotateX(Math.PI / 2).translate(s * 17, FLOOR + y, -1.95), 0x8f86b8))]), bx(40, 0.5, 0.5, 0, 7.9, -4, 0x453c66)]), vcMat);
const pads = SPOTS.map((x) => put(scene, join([cylY(2.15, 2.3, 0.5, 20, 0, 0, 0, 0xffffff), cylY(1.85, 1.85, 0.1, 20, 0, 0.28, 0, 0xffe9a8)]), new THREE.MeshLambertMaterial({ vertexColors: true }), x, FLOOR + 0.2, -1));
const lamps = SPOTS.map((x, i) => { const c = put(scene, new THREE.ConeGeometry(2.6, 11, 14, 1, true).translate(0, -5.5, 0), new THREE.MeshBasicMaterial({ color: [0xff5f8f, 0xffd23f, 0x45d0ff, 0x7ed957, 0xc78bff][i], transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), x, 8, -3); c.renderOrder = 20; return c; });
const ball = put(scene, new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshLambertMaterial({ color: 0xe6e9ff, flatShading: true }), -1.4, 7, -7);
scatter(scene, new THREE.IcosahedronGeometry(1, 0), 60, () => ({ x: rand(-46, 46), y: rand(-1, 26), z: -45, s: rand(0.08, 0.24) }), new THREE.MeshBasicMaterial({ color: 0xffffff }));
const FANC = [0xff8a5c, 0x6fd3ff, 0xffe14d], fanGeo = (c) => join([B(0, 0, 0, 0.75, 0.85, 0.7, c, 1), ...[-1, 1].flatMap((s) => [B(s * 0.4, 0.75, 0, 0.22, 0.4, 0.2, c, 0), B(s * 0.95, 0.5, 0, 0.18, 0.45, 0.18, c, 0)])]);
const fans = FANC.map((c) => makeCrowd(scene, fanGeo(c), vcMat, 12)), fanList = []; fans.forEach((f, j) => { for (let i = 0; i < 11; i++) { const o = f.add(); o.position.set((i * 3 + j) * 1.02 - 17, 0, 6.5); o.scale.setScalar(rand(0.55, 0.75)); fanList.push({ o, y: LOW - 0.35 - rand(0.4), p: (i * 7 + j * 3) % 5 }); } });
const birds = makeCrowd(scene, join([B(0, 0, 0, 0.9, 0.7, 0.65, 0xffffff, 1), B(0.75, 0.6, 0, 0.45, 0.45, 0.42, 0xffffff, 1), paint(new THREE.ConeGeometry(0.16, 0.42, 5).rotateZ(-Math.PI / 2).translate(1.3, 0.55, 0), 0xffa62b), B(0.75, 1.08, 0, 0.2, 0.2, 0.1, 0xff4d5e), B(0.95, 0.7, 0.36, 0.08, 0.1, 0.06, 0x1f1b2e, 0), B(-0.2, 0.1, 0.65, 0.5, 0.35, 0.15, 0xe3e6f5)]), vcMat, 14), flock = [];
for (let i = 0; i < 14; i++) { const o = birds.add(); o.visible = false; flock.push({ o, t: 9 }); }

let wish, tom, style, step, clock, bar, joy, held, grab, count, finale, fxI, autoT, beat, lastShow, endT;
const SHOW = ['🎆', '🫧', '🐔', '🌈'];
function setStyle(i, say) { style = i % 3; S = STYLE[style]; g.sky(...S.sky); g.air('stage'); stageTop.material.color.set(S.floor); wall.material.color.set(S.wall); g.button('style', STYLE[(style + 1) % 3].icon); newTune(); if (say) { g.pop(S.icon, null); sfx.whoosh(); joy += 2; } monsters.forEach((m) => { if (m.spot >= 0) m.spin = 1; }); }
function newTune() { let n = 4; tune = Array.from({ length: 16 }, (_, i) => (Math.random() < (i % 4 === 0 ? 0.9 : i % 2 ? 0.2 : 0.6) ? (n = clamp(n + Math.floor(rand(-2, 3)), 0, 8)) : -1)); }
g.reset = () => { compose(); wish = { m: null, t: rand(6, 9) }; tom = null; bubble.visible = tomato.visible = false; monsters.forEach((m) => { m.awake = rand(20, 40); m.nap = m.down = 0; if (m.hat) m.body.remove(m.hat); m.hat = null; if (Math.random() < 0.55) { m.hat = makeHat(pick(HATS)); m.hat.position.y = TOP[m.k]; m.hat.scale.setScalar(1.7); m.body.add(m.hat); } }); held = null; count = 0; step = 0; bar = 0; clock = 0.1; joy = 0; finale = 0; fxI = g.level % 4; autoT = 0.5; beat = 0; lastShow = 0; endT = 0; setStyle(0, false); g.button('show', SHOW[fxI]); const seats = shuffle(monsters.map((_, i) => i)); monsters.forEach((m, i) => { m.seat = seats[i]; m.spot = -1; m.fly = 1; m.solo = m.spin = m.open = 0; m.root.position.set(SEATS[m.seat], LOW + 0.2, 4.5); m.s = 0.72; }); g.count('🎵', 0); g.progress(0, '🎤'); if (!g.playing) [0, 1, 2].forEach((i) => join_(monsters[i], [1, 2, 3][i])); g.look(0, 0.6, 27, 0, 0, 0, 5, 0, true); };
const home = (m) => (m.spot >= 0 ? m.at.set(m.spot === 9 ? [-9.5, 6.7, 1.3][m.extra] : SPOTS[m.spot], FLOOR + (m.spot === 9 ? 0 : 0.45), m.spot === 9 ? 1.2 : -1) : m.at.set(SEATS[m.seat], LOW + 0.2, 4.5));
function leap(m) { m.fly = 0; m.from.copy(m.root.position); if (g.playing) sfx.whee(); }
function join_(m, spot) { const old = monsters.find((q) => q.spot === spot && q !== m); if (old) { if (m.spot >= 0) { old.spot = m.spot; } else old.spot = -1; leap(old); } m.spot = spot; m.nap = m.down = 0; m.awake = rand(16, 34); m.order = ++count; leap(m); newTune(); joy += 2; if (g.playing) { sfx.boing(); g.later(0.4, () => { g.pop(pick(['🎵', '🎶', '🎸', '🤘']), m.root.position); bits.puff({ x: SPOTS[spot] ?? 0, y: FLOOR + 0.5, z: 0 }, 0xffffff, { n: 8, speed: 4, size: 0.4 }); }); } }
/** Fans hold up a picture. Bring that monster on, or tomatoes fly and one of the band goes down. */
function fansWant(dt, on) {
  if (g.idle < 9) wish.t -= dt; if (!wish.m) { if (wish.t < 0) { const rest = monsters.filter((m) => m.spot < 0); if (!rest.length) return; wish.m = pick(rest); wish.t = 10; bubble.visible = true; want3d.geometry = wish.m.body.geometry; sfx.whee(); g.pop('📣', null); } return; }
  bubble.scale.setScalar(1 + Math.sin(g.t * (wish.t < 4 ? 14 : 5)) * 0.05); want3d.rotation.y = Math.sin(g.t * 3) * 0.6;
  if (wish.m.spot >= 0) { joy += 9; bubble.visible = false; wish = { m: null, t: rand(5, 9) }; sfx.jingle(); g.pop(pick(['💖', '🥳', '🤩']), bubble.position); bits.burst(bubble.position, [0xff5f8f, 0xffd23f, 0x45d0ff], { n: 26, speed: 8, up: 8, size: 0.35, floor: LOW }); }
  else if (wish.t < 0) { bubble.visible = false; wish = { m: null, t: rand(7, 11) }; const m = pick(on); if (m) { tom = { m, t: 0, x: rand(-10, 10) }; tomato.visible = true; sfx.whoosh(); } }
}
function throwTomato(dt) {
  tom.t += dt * 1.3; const k = tom.t, p = tom.m.root.position; tomato.position.set(tom.x + (p.x - tom.x) * k, LOW + (p.y + 2.4 - LOW) * k + Math.sin(k * Math.PI) * 4, 6 + (p.z + 1 - 6) * k); tomato.rotation.x += dt * 12; if (k < 1) return;
  tomato.visible = false; const m = tom.m; tom = null; bits.burst({ x: p.x, y: p.y + 2.4, z: p.z + 1.2 }, [0xff3b30, 0xff6a50, 0xffd9a0], { n: 28, speed: 6, up: 7, size: 0.4, floor: LOW }); sfx.squish(); m.down = 2.2; m.nap = 0; joy = Math.max(0, joy - 5); g.oops('🍅😵', V.copy(p).setY(p.y + 3), 0.6);
}
function solo(m) { if (m.down > 0) { m.down = Math.min(m.down, 0.3); sfx.boing(); return; } if (m.nap) { m.nap = 0; g.pop('😳', V.copy(m.root.position).setY(m.root.position.y + 3)); joy += 1; } m.awake = rand(16, 34); m.solo = 1.1; m.spin = 1; joy += 1.5; m.hit = 1; if (g.playing) { SOLO[m.k](); g.pop({ drum: '🥁', tuba: '🎺', opera: 'LAAAA!', plink: '🎶', burp: 'BUUURP!', bird: 'TWEET!', robot: 'BEEP BOOP', snap: '👏👏👏' }[m.k], V.copy(m.root.position).setY(m.root.position.y + 3)); } bits.burst({ x: m.root.position.x, y: m.root.position.y + 3, z: 1 }, [m.q.c, 0xffffff, 0xffe14d], { n: 16, speed: 6, up: 10, size: 0.3, floor: LOW }); }
function show() {
  if (g.t - lastShow < 0.5) return; lastShow = g.t; const k = SHOW[fxI]; fxI = (fxI + 1) % 4; g.button('show', SHOW[fxI]); joy += 2.5; monsters.forEach((m) => { m.hit = 1; });
  if (k === '🎆') for (let i = 0; i < 4; i++) g.later(i * 0.28, () => { const at = { x: rand(-13, 11), y: rand(3, 8), z: -8 }; if (g.playing) { sfx.whoosh(); sfx.crash(0.9); } bits.burst(at, shuffle([0xff5f8f, 0xffd23f, 0x45d0ff, 0x7ed957]).slice(0, 2), { n: 32, speed: 9, up: 9, size: 0.45, life: 1.3, g: 7, floor: -20 }); });
  else if (k === '🫧') { for (let i = 0; i < 40; i++) g.later(i * 0.04, () => { bits.puff({ x: rand(-15, 12), y: LOW, z: rand(1, 4) }, pick([0xbfeaff, 0xffd0ee, 0xd8ffd0, 0xffffff]), { n: 1, speed: 0.8, up: 0.1, size: rand(0.4, 1), life: 2.6, grow: 0.3, g: -5, floor: -20 }); if (g.playing && i % 4 === 0) sfx.pop(i / 2); }); }
  else if (k === '🐔') { flock.forEach((f, i) => { f.t = -i * 0.14; f.y = rand(1, 7); f.z = rand(0, 3); f.v = rand(11, 15); }); if (g.playing) for (let i = 0; i < 7; i++) tone({ f: rand(600, 900), f2: 420, type: 'square', t: 0.2 + i * 0.22, d: 0.09, v: 0.07 }); }
  else { [0xff5a5a, 0xffa53d, 0xffe14d, 0x6fdc6f, 0x5ab8ff, 0xb57bff].forEach((c, i) => { for (let q = 0; q < 14; q++) g.later(q * 0.04, () => { const a = (q / 13) * Math.PI; bits.puff({ x: -1.4 - Math.cos(a) * (13.5 - i * 0.9), y: FLOOR + Math.sin(a) * (9 - i * 0.7), z: -6 }, c, { n: 1, speed: 0.05, up: 0, size: 0.75, life: 2.2, grow: 0.1 }); }); }); if (g.playing) sfx.jingle(); }
}
const point = (z) => { V.set(g.finger.x, g.finger.y, 0.5).unproject(g.camera).sub(g.camera.position); const k = (z - g.camera.position.z) / V.z; return [g.camera.position.x + V.x * k, g.camera.position.y + V.y * k]; };
g.press = (key) => {
  if (finale) { if (key === 'show') show(); else { const m = under(); if (m) solo(m); } return; }
  if (key === 'style') setStyle(style + 1, true); else if (key === 'show') show(); else if (!held) { const m = under(); if (m) { held = m; grab = { x: g.finger.x, y: g.finger.y, far: 0 }; m.hit = 1; if (g.playing) sfx.tap(); } }
};
function under() { let best = null, d0 = 0.42; for (const m of monsters) { V.copy(m.root.position); V.y += 1.9 * m.s; V.project(g.camera); const d = Math.hypot((V.x - g.finger.x) * g.camera.aspect * 0.8, V.y - g.finger.y); if (d < d0) { d0 = d; best = m; } } return best; }
function drop() {
  const m = held; held = null; const [x, y] = point(1);
  if (grab.far < 0.12) { if (m.spot >= 0) solo(m); else { const free = SPOTS.findIndex((_, i) => !monsters.some((q) => q.spot === i)); join_(m, free >= 0 ? free : monsters.filter((q) => q.spot >= 0).sort((a, b) => a.order - b.order)[0].spot); } return; } // just a tap
  if (y > -5) { const s = SPOTS.reduce((a, b, i) => (Math.abs(b - x) < Math.abs(SPOTS[a] - x) ? i : a), 0); if (s === m.spot) leap(m); else join_(m, s); } else { m.spot = -1; leap(m); }
}

g.update = (dt) => {
  const on = monsters.filter((m) => m.spot >= 0), n = on.length;
  if (held) { if (g.finger.on && g.playing && !finale) { grab.far = Math.max(grab.far, Math.hypot(g.finger.x - grab.x, g.finger.y - grab.y)); if (grab.far >= 0.12) { const [x, y] = point(5); held.root.position.set(damp(held.root.position.x, x, 24, dt), damp(held.root.position.y, y - 1.6, 24, dt), 5); held.s = damp(held.s, 0.9, 10, dt); held.root.rotation.z = Math.sin(g.t * 14) * 0.2; held.fly = 1; } } else if (g.playing && !finale) drop(); else held = null; }
  // the beat: notes are sent a little early so they land exactly on time
  const len = 15 / S.bpm; clock -= dt; while (clock < 0.07) {
    const t = Math.max(0, clock) + (step % 2 ? S.swing * len : 0), c = S.chords[bar % 4], loud = g.state !== 'title'; for (const m of on) { if ((m === held && grab.far >= 0.12) || m.nap || m.down > 0) continue; const k = loud ? PART[m.k](step, c, t) : (step + m.i) % 4 === 0 ? 1 : 0; if (k) { m.hit = Math.max(m.hit, k); m.open = Math.max(m.open, k); if (g.state !== 'won' && n > 0 && Math.random() < 0.06) bits.burst({ x: m.root.position.x, y: m.root.position.y + 4, z: 0 }, [m.q.c], { n: 1, speed: 2, up: 7, size: 0.35, g: 9, floor: LOW }); } }
    if (loud && !n && step % 8 === 0) noise({ t, d: 0.03, v: 0.06, f: 2500 }); if (step % 4 === 0) beat = 1; if (++step > 15) { step = 0; bar++; } clock += len;
  }
  beat = damp(beat, 0, 7, dt);
  for (const m of monsters) {
    m.hit = damp(m.hit, 0, 9, dt); m.open = damp(m.open, 0, m.k === 'opera' ? 3 : 9, dt); m.solo = Math.max(0, m.solo - dt); m.spin = Math.max(0, m.spin - dt * 1.5); const stage = m.spot >= 0, wide = m.solo > 0 ? 1.4 + Math.sin(g.t * 30) * 0.3 : m.open, big = stage ? (m.spot === 9 ? 0.85 : 1.12) : 0.72; home(m);
    if (!(m === held && grab.far >= 0.12)) { if (m.fly < 1) { m.fly = Math.min(1, m.fly + dt * 1.9); const k = m.fly; m.root.position.lerpVectors(m.from, m.at, k); m.root.position.y += Math.sin(k * Math.PI) * 5; m.root.rotation.z = -k * Math.PI * 2 * Math.sign(m.at.x - m.from.x || 1); if (k === 1) { m.hit = 1.4; m.root.rotation.z = 0; } } else { m.root.position.lerp(m.at, 1 - Math.exp(-10 * dt)); m.down = Math.max(0, m.down - dt); m.lie = damp(m.lie ?? 0, m.down > 0 ? 1.5 : m.nap ? 0.28 : 0, 10, dt); m.root.rotation.z = m.nap || m.down > 0 ? m.lie : m.lie + Math.sin(g.t * Math.PI * S.bpm / 60 + (stage ? 0 : m.p)) * (stage ? 0.09 : 0.05); }
    if (stage && g.playing && !finale) { m.awake -= dt * (g.idle > 7 ? 5 : 1); if (m.awake < 0 && !m.nap) { m.nap = 1; g.pop('😴', V.copy(m.root.position).setY(m.root.position.y + 3)); } if (m.nap && Math.random() < dt * 1.6) bits.puff({ x: m.root.position.x + 0.8, y: m.root.position.y + 3.6, z: 1 }, 0xd9e6ff, { n: 1, speed: 0.4, up: 2.4, size: 0.3, life: 1.6, floor: -20 }); } else if (finale) m.nap = m.down = 0; m.s = damp(m.s, big, 8, dt); }
    const sq = m.hit * 0.13 + (m.solo > 0 ? 0.12 : 0); m.root.scale.set(m.s * (1 + sq * 0.6), m.s * (1 - sq + (stage ? beat * 0.05 : 0)) * (m.solo > 0 ? 1.25 : 1), m.s); m.body.rotation.y = m.spin * m.spin * Math.PI * 4; m.body.position.y = finale && stage ? Math.abs(Math.sin(g.t * Math.PI * S.bpm / 60)) * 0.9 : 0; m.mouth.scale.set(m.w * (1 + wide * 0.1), m.w * (0.22 + clamp(wide, 0, 1.7) * 0.75), 1); if (m.k === 'drum') { m.body.children[1].rotation.x = 0.3 + m.hit * 1; m.body.children[2].rotation.x = 1.2 - m.hit; }
  }
  if (!finale && g.state !== 'won') {
    if (!g.playing || g.idle < 7) joy += dt * on.filter((m) => !m.nap && !(m.down > 0)).length * 0.24; if (g.playing) { fansWant(dt, on); if (tom) throwTomato(dt); } if (g.playing) { g.count('🎵', n); g.progress(joy / 130); }
    autoT -= dt; if (!g.playing && autoT < 0) { autoT = rand(2.4, 4); const rest = monsters.filter((m) => m.spot < 0); if (n < 5 && Math.random() < 0.8) { const i = SPOTS.findIndex((_, q) => !on.some((m) => m.spot === q)); join_(pick(rest), i); } else { const r = Math.random(); if (r < 0.35 && n) solo(pick(on)); else if (r < 0.65) show(); else if (r < 0.8) setStyle(style + 1, g.playing); else join_(pick(rest), Math.floor(rand(5))); } }
    if (joy > 130) { if (g.playing) { finale = 0.001; held = null; bubble.visible = tomato.visible = false; tom = null; for (const m of monsters) if (m.spot < 0) { const i = SPOTS.findIndex((_, q) => !monsters.some((z) => z.spot === q)); if (i >= 0) join_(m, i); } monsters.filter((m) => m.spot < 0).forEach((m, i) => { m.spot = 9; m.extra = i; leap(m); }); monsters.forEach((m) => { m.spin = 1; }); g.pop('🤘 ENCORE! 🤘', null); sfx.jingle(); g.shake(0.8); endT = 1.2; } else joy = 0; }
  } else if (g.playing) { finale += dt; if ((endT -= dt) < 0) { endT = 2; show(); } if (Math.random() < dt * 5) bits.burst({ x: pick([-16, 13]), y: FLOOR, z: 0 }, [0xff5f8f, 0xffd23f, 0x45d0ff, 0x7ed957], { n: 12, speed: 4, up: 18, size: 0.4, life: 1.6, floor: LOW }); if (finale > 9) { g.progress(1); g.win(g.stars(0, 2)); } }
  pads.forEach((p, i) => { const busy = on.some((m) => m.spot === i); p.position.y = FLOOR + 0.2 + (busy ? beat * 0.14 : 0); p.material.color.setScalar(held && !busy ? 0.85 + Math.sin(g.t * 9) * 0.25 : busy ? 1 : 0.62); lamps[i].visible = busy; lamps[i].rotation.z = Math.sin(g.t * 1.4 + i) * 0.16; lamps[i].material.opacity = 0.1 + beat * 0.16; });
  ball.rotation.y += dt * 1.3; const wild = finale ? 1.5 : 0.25 + n * 0.16; for (const f of fanList) { f.o.position.y = f.y + Math.abs(Math.sin(g.t * Math.PI * S.bpm / 120 + f.p * 0.25)) * wild; f.o.rotation.z = Math.sin(g.t * 5 + f.p) * 0.12; }
  for (const f of flock) { f.t += dt; const k = f.t * (f.v ?? 0) - 21; f.o.visible = f.t > 0 && k < 21; if (f.o.visible) { f.o.position.set(k, f.y + Math.abs(Math.sin(f.t * 8)) * 1.3, f.z); f.o.rotation.z = Math.sin(f.t * 16) * 0.35; f.o.scale.setScalar(1.1); if (Math.random() < dt * 2) bits.puff(f.o.position, 0xffffff, { n: 1, speed: 1, size: 0.2, g: 3, floor: -20 }); } }
  const all = () => true; fans.forEach((f) => f.sync(all)); birds.sync(all); bits.update(dt); g.look(Math.sin(g.t * 0.4) * 0.5, 0.6 + beat * 0.12, finale ? 25.5 : 27, 0, 0, 0, 4, dt);
};
g.start();
