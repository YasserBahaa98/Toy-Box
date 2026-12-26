// Ready-made sounds + a light background tune + a motor hum, for games built on engine.js.
import { ctx, master, sfxBus, tone, noise } from './synth.js';
import { rand } from './math.js';

export const sfx = {
  tap() { tone({ f: 520, f2: 760, type: 'triangle', d: 0.08, v: 0.15 }); },
  pop(k = 0) { const f = 480 * Math.pow(1.06, k % 14); tone({ f, f2: f * 2, d: 0.11, v: 0.22 }); noise({ d: 0.04, v: 0.1, f: 2500 }); },
  coin(k = 0) { const f = 880 * Math.pow(1.06, k % 12); tone({ f, type: 'square', d: 0.07, v: 0.04 }); tone({ f: f * 1.335, type: 'square', t: 0.07, d: 0.2, v: 0.04 }); },
  boing() { tone({ f: 180, f2: 520, type: 'triangle', d: 0.16, v: 0.25 }); tone({ f: 520, f2: 200, type: 'triangle', t: 0.15, d: 0.25, v: 0.18 }); },
  whoosh() { noise({ d: 0.45, v: 0.2, f: 400, f2: 2600, q: 0.8 }); },
  whee() { tone({ f: 500, f2: 1300, type: 'sine', d: 0.35, v: 0.12 }); tone({ f: 1300, f2: 700, type: 'sine', t: 0.33, d: 0.4, v: 0.1 }); },
  crash(k = 1) { noise({ d: 0.28 * k, v: 0.32, f: 900, f2: 200, q: 0.5, type: 'lowpass' }); tone({ f: rand(110, 150), f2: 50, type: 'triangle', d: 0.2 * k, v: 0.25 }); },
  knock() { tone({ f: rand(200, 420), f2: 120, type: 'triangle', d: 0.07, v: 0.16 }); noise({ d: 0.04, v: 0.12, f: rand(900, 2000), q: 2 }); },
  squish() { noise({ d: 0.18, v: 0.25, f: 500, f2: 1400, q: 3 }); tone({ f: 300, f2: 120, d: 0.15, v: 0.15 }); },
  splash() { noise({ d: 0.5, v: 0.25, f: 1800, f2: 500, q: 0.7 }); },
  grow() { [330, 440, 554, 659, 880].forEach((f, i) => tone({ f, type: 'square', t: i * 0.06, d: 0.14, v: 0.05 })); },
  giggle() { [700, 820, 700, 880].forEach((f, i) => tone({ f: f * rand(0.95, 1.05), f2: f * 1.25, type: 'triangle', t: i * 0.09, d: 0.08, v: 0.12 })); },
  oops() { [392, 370, 349].forEach((f, i) => tone({ f, f2: f * 0.97, type: 'sawtooth', t: i * 0.17, d: 0.16, v: 0.06 })); tone({ f: 330, f2: 247, type: 'sawtooth', t: 0.51, d: 0.5, v: 0.07 }); },
  boom() { noise({ d: 0.9, v: 0.42, f: 700, f2: 60, q: 0.5, type: 'lowpass' }); tone({ f: 110, f2: 30, type: 'sine', d: 0.6, v: 0.4 }); },
  zap() { for (let i = 0; i < 6; i++) tone({ f: rand(700, 2200), f2: rand(200, 900), type: 'square', t: i * 0.04, d: 0.04, v: 0.07 }); },
  skid() { tone({ f: 1100, f2: 700, type: 'sawtooth', d: 0.35, v: 0.05 }); noise({ d: 0.35, v: 0.12, f: 2600, f2: 1500, q: 4 }); },
  jingle() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone({ f, type: 'triangle', t: i * 0.12, d: i === 6 ? 1.2 : 0.35, v: 0.2 })); },
};

/** Motor hum. set(level 0..1, pitch in Hz); level 0 = silent. */
export function makeMotor(type = 'sawtooth') {
  let o, o2, g;
  return {
    set(level, pitch) {
      if (!ctx) return;
      if (!g) {
        g = ctx.createGain(); g.gain.value = 0;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
        o = ctx.createOscillator(); o.type = type; o2 = ctx.createOscillator(); o2.type = 'square';
        o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(sfxBus); o.start(); o2.start();
      }
      const t = ctx.currentTime;
      g.gain.setTargetAtTime(level * 0.13, t, 0.08); o.frequency.setTargetAtTime(pitch, t, 0.06); o2.frequency.setTargetAtTime(pitch * 0.502, t, 0.06);
    },
  };
}

// Bouncy made-up tune: bass on the beat, random walk over a happy five-note scale.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export function makeMusic({ bpm = 116, root = 262 } = {}) {
  let acc = 0, step = 0, at = 3, bus = null;
  return (dt) => {
    if (!ctx || ctx.state !== 'running') return;
    if (!bus) { bus = ctx.createGain(); bus.gain.value = 0.55; bus.connect(master); }
    acc += dt; const len = 30 / bpm;
    if (acc < len) return;
    acc %= len;
    const chord = [0, 0, 5, 7][(step >> 3) % 4], hz = (n) => root * Math.pow(2, n / 12);
    if (step % 4 === 0) tone({ f: hz(chord) / 2, type: 'triangle', d: 0.3, v: 0.1, dest: bus });
    if (step % 4 === 2) noise({ d: 0.04, v: 0.05, f: 6000, type: 'highpass', dest: bus });
    if (Math.random() < (step % 2 ? 0.4 : 0.8)) {
      at = Math.max(0, Math.min(SCALE.length - 1, at + Math.floor(Math.random() * 5) - 2));
      tone({ f: hz(SCALE[at]), type: 'triangle', d: 0.24, v: 0.07, dest: bus });
    }
    step++;
  };
}
