// Somewhere new every round: nine kinds of land, each a little different every time (time of day, colours).
//   const at = nextPlace();   // { name, sky: [top, bottom], land, side, dirt, hill, plants: ['tree', ...], small: ['rock', ...] }
//   PLANT[at.plants[0]]()     // the shape, made once and kept
import * as THREE from 'three';
import { GEO, blob, join } from './scenery.js';
import { bx, cylY, paint } from './geo.js';
import { dealer, pick, rand } from './math.js';

const cone = (r, h, seg, x, y, z, hex) => cylY(0, r, h, seg, x, y, z, hex);
const MAKE = {
  ...GEO,
  cactus: () => join([cylY(0.42, 0.45, 2.6, 8, 0, 1.3, 0, 0x4fae5a), blob(0, 2.6, 0, 0.42, 0.42, 0.42, 0x4fae5a), ...[-1, 1].flatMap((s) => [blob(s * 0.7, 1.3 + s * 0.25, 0, 0.45, 0.22, 0.24, 0x4fae5a), blob(s * 1, 1.75 + s * 0.25, 0, 0.24, 0.6, 0.24, 0x5fc46a)]), blob(0, 3.05, 0, 0.2, 0.16, 0.2, 0xff7ab8, 0)]),
  lolly: () => join([cylY(0.1, 0.1, 2.4, 5, 0, 1.2, 0, 0xffffff), paint(new THREE.CylinderGeometry(1, 1, 0.34, 14).rotateX(Math.PI / 2).translate(0, 3, 0), 0xff5f8f), paint(new THREE.TorusGeometry(0.58, 0.13, 5, 14).translate(0, 3, 0.16), 0xffffff), blob(0, 3, 0.16, 0.22, 0.22, 0.12, 0xffffff)]),
  cane: () => join([...[0, 1, 2, 3, 4, 5].map((i) => cylY(0.2, 0.2, 0.42, 7, 0, 0.21 + i * 0.42, 0, i % 2 ? 0xffffff : 0xff4d5e)), ...[0, 1, 2, 3].map((i) => blob(0.55 - Math.cos(i * 0.9) * 0.55, 2.55 + Math.sin(i * 0.9) * 0.55, 0, 0.25, 0.25, 0.22, i % 2 ? 0xffffff : 0xff4d5e))]),
  gum: () => join([blob(0, 0.4, 0, 0.6, 0.5, 0.6, 0x7ee0c0), blob(0.6, 0.25, 0.25, 0.35, 0.3, 0.35, 0xffe14d), blob(-0.5, 0.25, 0.3, 0.35, 0.3, 0.35, 0x9b8cff)]),
  shroom: () => join([cylY(0.24, 0.34, 1.5, 8, 0, 0.75, 0, 0xfff0d8), blob(0, 1.65, 0, 1.15, 0.7, 1.15, 0xff5a5f, 2), ...[[0, 2.25, 0.4], [0.7, 1.9, 0.55], [-0.7, 1.95, 0.5], [0.1, 1.75, 1.02]].map(([x, y, z]) => blob(x, y, z, 0.2, 0.15, 0.2, 0xffffff, 0))]),
  crystal: () => join([[0, 0, 2.6, 0x9be8ff], [0.55, 0.35, 1.6, 0xc9b3ff], [-0.5, 0.3, 1.9, 0x7fd0ff]].map(([x, z, h, c]) => paint(new THREE.OctahedronGeometry(0.42, 0).scale(1, h, 1).rotateZ(-x * 0.4).translate(x, h * 0.38, z), c))),
  autumn: () => join([cylY(0.16, 0.24, 1.4, 6, 0, 0.7, 0, 0x7a5236), blob(0, 2.1, 0, 1.05, 1.1, 1.05, 0xff9440), blob(0.5, 1.7, 0.3, 0.6, 0.55, 0.6, 0xffc04a), blob(-0.4, 2.7, 0, 0.6, 0.55, 0.6, 0xf0603a)]),
  spooky: () => join([cylY(0.14, 0.28, 2, 6, 0, 1, 0, 0x4a3b5c), ...[-1, 1].flatMap((s) => [bx(0.14, 1.1, 0.14, 0, 0, 0, 0x4a3b5c).rotateZ(-s * 0.8).translate(s * 0.4, 2.1, 0), bx(0.1, 0.7, 0.1, 0, 0, 0, 0x4a3b5c).rotateZ(-s * 0.2).translate(s * 0.8, 2.7, 0)])]),
  coral: () => join([cylY(0.18, 0.26, 1.2, 6, 0, 0.6, 0, 0xff7a9c), ...[-1, 0, 1].flatMap((s) => [bx(0.24, 1.2, 0.24, 0, 0, 0, 0xff7a9c).rotateZ(-s * 0.6).translate(s * 0.42, 1.5, 0), blob(s * 0.78, 2.05 + (s ? 0 : 0.35), 0, 0.3, 0.3, 0.3, 0xffb3c7, 0)])]),
  vent: () => join([cylY(0.4, 1, 1.5, 8, 0, 0.75, 0, 0x5a4650), cylY(0.42, 0.42, 0.12, 8, 0, 1.5, 0, 0xff7a2e), blob(0.6, 0.5, 0.6, 0.18, 0.4, 0.18, 0xffa53d, 0)]),
  flower: () => join([cylY(0.05, 0.05, 0.7, 4, 0, 0.35, 0, 0x4caf50), ...[0, 1, 2, 3, 4].map((i) => blob(Math.cos(i * 1.257) * 0.26, 0.75, Math.sin(i * 1.257) * 0.26, 0.2, 0.1, 0.2, 0xff8ad8, 0)), blob(0, 0.8, 0, 0.17, 0.12, 0.17, 0xffe14d, 0)]),
  pumpkin: () => join([...[0, 1, 2, 3, 4].map((i) => blob(Math.cos(i * 1.257) * 0.28, 0.48, Math.sin(i * 1.257) * 0.28, 0.38, 0.46, 0.38, 0xff8f2b)), cylY(0.06, 0.09, 0.3, 5, 0, 1, 0, 0x3f8f3a)]),
};
const kept = {};
export const PLANT = Object.fromEntries(Object.keys(MAKE).map((k) => [k, () => (kept[k] ??= MAKE[k]())]));

const PLACES = [
  { name: 'meadow', skies: [['#41b0ff', '#e2f8ff'], ['#ff9f7a', '#ffeccb'], ['#7a8cff', '#ffd9ec']], land: 0x82da5a, side: 0x9be87a, dirt: 0xc08a52, hill: 0x8fd6a0, plants: ['tree', 'tree', 'pine'], small: ['bush', 'flower', 'rock'] },
  { name: 'desert', skies: [['#38a8ff', '#ffe9c4'], ['#ff7a5a', '#ffd9a0'], ['#5a4fb8', '#ffb08a']], land: 0xf2c66d, side: 0xf7d99a, dirt: 0xd9824a, hill: 0xe8a06a, plants: ['cactus', 'palm', 'cactus'], small: ['rock', 'cactus'] },
  { name: 'snow', skies: [['#7db8ff', '#f3f9ff'], ['#2b2f77', '#7fe0c8'], ['#ff9fb8', '#fff0f4']], land: 0xf1f7ff, side: 0xdcebfb, dirt: 0x9fb4e0, hill: 0xbccbf0, plants: ['pine', 'pine', 'crystal'], small: ['rock', 'crystal'] },
  { name: 'candy', skies: [['#ff8fc8', '#fff0c9'], ['#7fd6ff', '#ffe0f2'], ['#b08cff', '#ffe3c9']], land: 0xffc4e0, side: 0xffd9ec, dirt: 0xb0703f, hill: 0xffa9cf, plants: ['lolly', 'cane', 'lolly'], small: ['gum', 'cane'] },
  { name: 'moon', skies: [['#0a0d2b', '#3f3f8f'], ['#1a0d3f', '#b04fc9'], ['#07122e', '#1f8f96']], land: 0xb9bdd6, side: 0xa3a8c6, dirt: 0x7d81a6, hill: 0x8f94c2, plants: ['crystal', 'crystal'], small: ['rock', 'crystal'] },
  { name: 'lava', skies: [['#4a1f3f', '#ff8a4a'], ['#7a2338', '#ffc06a']], land: 0x7a5f6c, side: 0x6c525f, dirt: 0xff7a3d, hill: 0x8a5563, plants: ['vent', 'spooky'], small: ['rock', 'vent'] },
  { name: 'autumn', skies: [['#6fb8e8', '#ffedd0'], ['#e8785a', '#ffe0b0']], land: 0xe0b04a, side: 0xeac46a, dirt: 0x9a6540, hill: 0xd98f4a, plants: ['autumn', 'autumn', 'pine'], small: ['pumpkin', 'bush'] },
  { name: 'spooky', skies: [['#241a4f', '#8a5fc0'], ['#12233f', '#5fa08a']], land: 0x5f8f6a, side: 0x54805f, dirt: 0x5a4668, hill: 0x4f5a86, plants: ['spooky', 'shroom', 'spooky'], small: ['pumpkin', 'rock'] },
  { name: 'forest', skies: [['#38c0c0', '#e6ffe0'], ['#3f5fc0', '#c9f0ff']], land: 0x4fbf7a, side: 0x5fcf8a, dirt: 0x8a5a3f, hill: 0x3f9f86, plants: ['shroom', 'tree', 'shroom'], small: ['flower', 'shroom'] },
];
const deal = dealer(PLACES), C = new THREE.Color();
const near = (hex) => C.set(hex).offsetHSL(rand(-0.025, 0.025), 0, rand(-0.025, 0.02)).getHex();
export function nextPlace(only) {
  let p; do p = deal(); while (only && !only.includes(p.name));
  return { ...p, sky: pick(p.skies), land: near(p.land), side: near(p.side), dirt: near(p.dirt), hill: near(p.hill) };
}
