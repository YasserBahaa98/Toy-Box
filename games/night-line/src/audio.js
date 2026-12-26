import { ctx, master, sfxBus, noiseBuf, tone, noise, initSynth, resume, suspend, isMuted, setMuted } from '../../../shared/synth.js';

export { resume, suspend, isMuted, setMuted };

// Train sounds, built on the shared synth. Must be init()'d from a user gesture (iOS).
let musicBus, rumbleGain, rumbleFilter, hissGain, squealGain;
let chuffAcc = 0, clackAcc = 0, musicAcc = 0, musicStep = 0, dark = 0;
let lastOver = 0;

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
const PENTA_DARK = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25]; // lower, softer in tunnels

export function init() {
  if (!initSynth()) return;

  // music bus with a little echo
  musicBus = ctx.createGain(); musicBus.gain.value = 0.5; musicBus.connect(master);
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.34;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  musicBus.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);

  // constant rolling rumble, volume follows speed
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  rumbleFilter = ctx.createBiquadFilter(); rumbleFilter.type = 'lowpass'; rumbleFilter.frequency.value = 160;
  rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
  src.connect(rumbleFilter); rumbleFilter.connect(rumbleGain); rumbleGain.connect(master);
  src.start();

  // brakes: air hiss while the brake is held + wheel squeal under hard braking (gains driven by setBrake)
  const hiss = ctx.createBufferSource(); hiss.buffer = noiseBuf; hiss.loop = true;
  const hissF = ctx.createBiquadFilter(); hissF.type = 'bandpass'; hissF.frequency.value = 4200; hissF.Q.value = 0.6;
  hissGain = ctx.createGain(); hissGain.gain.value = 0;
  hiss.connect(hissF); hissF.connect(hissGain); hissGain.connect(sfxBus);
  hiss.start(0, 0.7);
  squealGain = ctx.createGain(); squealGain.gain.value = 0; squealGain.connect(sfxBus);
  const wobble = ctx.createOscillator(); wobble.frequency.value = 7; const wobbleAmt = ctx.createGain(); wobbleAmt.gain.value = 45;
  wobble.connect(wobbleAmt);
  for (const [f, v] of [[2350, 1], [3130, 0.55]]) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.value = v;
    wobbleAmt.connect(o.frequency); o.connect(g); g.connect(squealGain); o.start();
  }
  wobble.start();
}

export const sfx = {
  click(on = true) { tone({ f: on ? 620 : 420, f2: on ? 900 : 300, type: 'triangle', d: 0.09, v: 0.18 }); },
  tap() { tone({ f: 520, f2: 640, type: 'triangle', d: 0.07, v: 0.14 }); },
  horn() {
    tone({ f: 233, type: 'sawtooth', d: 0.75, v: 0.11, a: 0.04 });
    tone({ f: 294, type: 'sawtooth', d: 0.75, v: 0.1, a: 0.04 });
    tone({ f: 466, type: 'triangle', d: 0.75, v: 0.06, a: 0.05 });
  },
  hornShort() {
    tone({ f: 233, type: 'sawtooth', d: 0.25, v: 0.1, a: 0.02 });
    tone({ f: 294, type: 'sawtooth', d: 0.25, v: 0.09, a: 0.02 });
    tone({ f: 233, type: 'sawtooth', t: 0.3, d: 0.4, v: 0.1, a: 0.02 });
    tone({ f: 294, type: 'sawtooth', t: 0.3, d: 0.4, v: 0.09, a: 0.02 });
  },
  chime() { // ding-dong
    tone({ f: 784, d: 1.2, v: 0.2 }); tone({ f: 1568, d: 0.7, v: 0.05 });
    tone({ f: 659, t: 0.45, d: 1.4, v: 0.2 }); tone({ f: 1318, t: 0.45, d: 0.8, v: 0.05 });
  },
  bonk() { tone({ f: 420, f2: 190, type: 'sine', d: 0.28, v: 0.28 }); tone({ f: 210, f2: 120, type: 'triangle', d: 0.28, v: 0.12 }); },
  pop() { tone({ f: 500 + Math.random() * 120, f2: 1000, type: 'sine', d: 0.11, v: 0.2 }); },
  coin() { tone({ f: 988, type: 'square', d: 0.07, v: 0.05 }); tone({ f: 1319, type: 'square', t: 0.07, d: 0.22, v: 0.05 }); },
  whoosh() { noise({ d: 0.5, v: 0.16, f: 400, f2: 2400, q: 0.7 }); },
  ding() { tone({ f: 1046, d: 0.5, v: 0.15 }); },
  star(i = 0) {
    const base = [523.25, 659.25, 783.99][i] || 784;
    tone({ f: base, type: 'triangle', d: 0.9, v: 0.22 }); tone({ f: base * 2, type: 'sine', d: 0.7, v: 0.08 });
    tone({ f: base * 1.5, type: 'triangle', t: 0.12, d: 0.9, v: 0.12 });
  },
  jingle() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      tone({ f, type: 'triangle', t: i * 0.12, d: i === 6 ? 1.2 : 0.35, v: 0.2 }));
  },
  sad() { [392, 330, 262].forEach((f, i) => tone({ f, type: 'sine', t: i * 0.2, d: 0.5, v: 0.18 })); },
  scare() { tone({ f: 300, f2: 150, type: 'triangle', d: 0.4, v: 0.06 }); },
  // cab controls
  lever(push = true) { // metal "clunk" of a lever moving into its notch
    tone({ f: push ? 190 : 150, f2: push ? 95 : 80, type: 'square', d: 0.09, v: push ? 0.07 : 0.05 });
    noise({ d: 0.05, v: push ? 0.16 : 0.1, f: 1800, q: 3 });
    noise({ t: 0.06, d: 0.03, v: push ? 0.08 : 0.05, f: 3200, q: 4 });
  },
  toggle(on = true) { // switch snapping over + a little lamp blip
    noise({ d: 0.025, v: 0.22, f: 3800, q: 2 });
    tone({ f: on ? 880 : 520, f2: on ? 1320 : 360, type: 'triangle', t: 0.02, d: 0.09, v: 0.1 });
  },
  brakeRelease() { noise({ d: 0.45, v: 0.13, f: 3600, f2: 1600, q: 0.7 }); }, // "pssshh"
};

// only tell the sound engine when something really changed
const sent = new Map();
function glide(param, value, time, step) { const was = sent.get(param); if (was !== undefined && (value === was || (value !== 0 && Math.abs(value - was) < step))) return; sent.set(param, value); param.setTargetAtTime(value, ctx.currentTime, time); }

// called every frame: hiss = brake held (0..1), squeal = how hard the wheels are biting (0..1)
export function setBrake(hiss, squeal) {
  if (!ctx) return;
  glide(hissGain.gain, hiss * 0.07, hiss > 0 ? 0.04 : 0.12, 0.002); glide(squealGain.gain, squeal * 0.03, 0.08, 0.002);
}

function chuff(strength) {
  noise({ d: 0.11, v: 0.17 * strength, f: 520, q: 0.8, f2: 260 });
  tone({ f: 85, f2: 50, type: 'sine', d: 0.12, v: 0.14 * strength });
}
function clack() {
  noise({ d: 0.03, v: 0.07, f: 2600, q: 2, type: 'highpass' });
  noise({ t: 0.07, d: 0.03, v: 0.05, f: 2200, q: 2, type: 'highpass' });
}

// Called every frame. v = world units/sec. Returns how many steam chuffs fired (so visuals can match).
export function tick(dt, v, darkness) {
  if (!ctx || ctx.state !== 'running') return -1;
  dark = darkness;
  const sp = Math.min(1, v / 36);
  glide(rumbleGain.gain, 0.04 + sp * 0.26, 0.15, 0.004); glide(rumbleFilter.frequency, 110 + sp * 260 + dark * -30, 0.2, 4);

  let chuffs = 0;
  if (v > 0.4) {
    chuffAcc += dt * (1.1 + v * 0.13);
    if (chuffAcc >= 1) { chuffAcc -= 1; chuff(0.55 + sp * 0.5); chuffs = 1; }
    clackAcc += dt * (v / 12);
    if (clackAcc >= 1) { clackAcc -= 1; clack(); }
  } else { chuffAcc = 0.8; }

  // soft music-box melody: random walk on a pentatonic scale
  musicAcc += dt;
  if (musicAcc > 0.46) {
    musicAcc = 0;
    musicStep++;
    const scale = dark > 0.5 ? PENTA_DARK : PENTA;
    if (Math.random() < 0.72) {
      const f = scale[(musicStep * 2 + Math.floor(Math.random() * 3)) % scale.length];
      tone({ f, type: 'triangle', d: 1.1, v: 0.045, dest: musicBus });
      tone({ f: f * 2, type: 'sine', d: 0.6, v: 0.012, dest: musicBus });
    }
    if (musicStep % 8 === 0) tone({ f: scale[0] / 2, type: 'sine', d: 1.8, v: 0.05, dest: musicBus });
  }
  return chuffs;
}

export function overspeedBonk(now) {
  if (now - lastOver > 2.2) { lastOver = now; sfx.bonk(); return true; }
  return false;
}
