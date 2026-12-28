// The party layer of a game: sparkles in the world, weather that fits the place, confetti, and stars under small fingers.
// Three draw calls at most, none when there is nothing to see. Without Blood (spark.js) only the old confetti is left.
import { burstConfetti } from './confetti.js';
import { KIND, Motes, Sprites, Wind, spark } from './spark.js';

/** What floats in the air of each place (places.js). */
const AIR = {
  meadow: { kind: KIND.petal, size: 0.3, colors: [0xffffff, 0xffd1e8], wind: [1.2, -0.25, 0.4], swirl: 1.3 },
  desert: { kind: KIND.soft, size: 0.2, colors: [0xfff0c4, 0xffdc9a], alpha: 0.7, wind: [2.6, 0.05, 0.3], swirl: 0.9 },
  snow: { kind: KIND.flake, size: 0.26, colors: [0xffffff, 0xe4f2ff], wind: [0.9, -1.2, 0.4], swirl: 1.2 },
  candy: { kind: KIND.star, size: 0.24, colors: [0xffffff, 0xffe14d], alpha: 0.85, wind: [0.4, -0.5, 0.2], swirl: 1 },
  moon: { kind: KIND.soft, size: 0.24, colors: [0xbfe3ff, 0xffd6ff], glow: true, wind: [0.1, 0.12, 0.05], swirl: 0.4 },
  lava: { kind: KIND.soft, size: 0.26, colors: [0xff8a2a, 0xffd23f], glow: true, wind: [0.4, 1.1, 0.2], swirl: 1.4 },
  autumn: { kind: KIND.petal, size: 0.4, colors: [0xff9440, 0xe85a3a], wind: [1.5, -0.9, 0.4], swirl: 1.8 },
  spooky: { kind: KIND.soft, size: 0.3, colors: [0xa8ff7a, 0x7affc8], glow: true, wind: [0.15, 0.1, 0.1], swirl: 1.1 },
  forest: { kind: KIND.soft, size: 0.24, colors: [0xfff6a0, 0xd6ff9a], glow: true, wind: [0.3, 0.15, 0.2], swirl: 1 },
  water: { kind: KIND.ring, size: 0.3, colors: [0xffffff, 0xd4f6ff], alpha: 0.7, wind: [0.1, 0.9, 0.05], swirl: 0.8 },
  stage: { kind: KIND.star, size: 0.26, colors: [0xffe14d, 0xff8ad8], glow: true, wind: [0.1, -0.35, 0.05], swirl: 0.8 },
};
const PAPER = [[0xff5f8f, 0xffd23f, 0x8ee36b, 0x6fd3ff], [0x9b5de5, 0xff9f1c, 0xffffff, 0xff5f8f]], STARS = [0xffffff, 0xffe14d, 0xff8ad8, 0x7fe0ff];
const MOTES = 160, SPARKLES = 220, GLASS = 300;
const none = () => {};
/** Sparkles where something pops, for bits.js. Set by the newest show. */
export let sparkle = none;

export function makeShow(scene, camera) {
  const e = spark();
  if (!e) { sparkle = none; return { confetti: burstConfetti, sparkle: none, air: none, wake: none, touch: none, update: none, frame: none }; }
  const world = new Sprites(e, scene, SPARKLES), glass = new Sprites(e, scene, GLASS, true), motes = new Motes(e, scene, MOTES), wind = new Wind(e);
  glass.mesh.layers.set(2); camera.layers.enable(2); // a second small camera (Night Line) doesn't get the confetti
  let time = 0, place, lastX = 9, lastY = 9;
  const show = {
    /** Glowing bits that fly out of p: stars and streaks in these colours. */
    sparkle: (sparkle = (p, colors, { n = 8, speed = 6, up = 3, size = 0.5, vx = 0, vz = 0, g = 9 } = {}) => {
      const o = { x: p.x, y: p.y, z: p.z, vx, vz, lift: up };
      world.emit(n * 0.5, { ...o, ball: speed, life: 0.6, lifeVar: 0.2, size, sizeVar: size * 0.3, drag: 1.6, grav: g, kind: KIND.star }, colors);
      world.emit(n * 0.5, { ...o, ball: speed * 1.4, life: 0.45, lifeVar: 0.15, size: size * 0.7, sizeVar: size * 0.2, drag: 1.8, grav: g, kind: KIND.streak, stretch: 0.05 }, 0xfff3b0);
    }),
    /** Paper from both sides of the screen. */
    confetti(n = 140) {
      const side = camera.aspect / 2 + 0.03;
      for (const s of [-1, 1]) for (const c of PAPER) glass.emit(n / 4, { x: s * side, y: -0.15, jitter: 0.04, vx: -s * 1.5, vy: 1.7, sx: 1.1, sy: 0.65, life: 3.2, lifeVar: 0.7, size: 0.042, sizeVar: 0.012, drag: 1.5, grav: 1.15, spin: 9, swirl: 0.5, kind: KIND.square }, c);
    },
    /** The air of a place, or none. */
    air(name) { if (name !== place) { place = name; motes.set(AIR[name] ?? null); } },
    /** Something drives or flies here now: it stirs the air. Call it every frame. */
    wake(p, vx, vz, reach = 5) { wind.add(p.x, p.y + 0.8, p.z, vx, vz, reach); },
    /** A finger on the glass, in -1..1: a few stars. moved = only after it slid a bit. */
    touch(x, y, moved) {
      const px = x * camera.aspect * 0.5, py = y * 0.5;
      if (moved && Math.hypot(px - lastX, py - lastY) < 0.045) return;
      lastX = px; lastY = py;
      glass.emit(moved ? 1 : 5, { x: px, y: py, ball: moved ? 0.12 : 0.45, life: 0.5, lifeVar: 0.12, size: 0.05, sizeVar: 0.015, drag: 3, grav: 0.3, spin: 5, kind: KIND.star }, STARS);
      if (!moved) glass.emit(1, { x: px, y: py, life: 0.32, size: 0.06, grow: 2.4, spin: 0, alpha: 0.8, kind: KIND.ring }, 0xffffff);
    },
    /** Game time: the world's sparkles and the weather. calm = this phone has power to spare for weather. */
    update(dt, calm = true) { time += dt; world.update(dt, time, wind); motes.update(dt, time, wind, calm); wind.count = 0; },
    /** Real time: what is on the glass keeps going while the game waits. */
    frame(dt) { glass.update(dt, time, null); },
  };
  return show;
}
