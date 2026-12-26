// WebAudio core shared by all games: no sound files. initSynth() must be called from a tap (iOS / Android rule).
import { read, write } from './save.js';

export let ctx = null, master = null, sfxBus = null, noiseBuf = null;
let muted = read('toybox.muted', false);

/** Returns true the first time, when the caller may add its own buses and loops. */
export function initSynth() {
  if (ctx) { resume(); return false; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(comp);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  // 2 s of white noise, reused by every whoosh / crash / splash
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  unlockIOS();
  resume();
  return true;
}

// iOS plays WebAudio through the "ringer" channel; a looping silent <audio> flips it to media playback.
function unlockIOS() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ignore */ }
  if (!/iP(hone|ad|od)|Mac/.test(navigator.platform || '') || !navigator.maxTouchPoints) return;
  try {
    const rate = 8000, n = 800;
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    const a = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
    a.loop = true; a.volume = 0.01; a.setAttribute('playsinline', '');
    a.play().catch(() => {});
  } catch { /* ignore */ }
}

export function resume() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
export function suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m; write('toybox.muted', m);
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05);
}

/** One note. f2 = slide to this pitch, t = delay, d = length, v = volume, a = attack. */
export function tone({ f = 440, f2 = null, type = 'sine', t = 0, d = 0.2, v = 0.2, a = 0.006, dest = null }) {
  if (!ctx || (ctx.state !== 'running' && ctx.currentTime > 0.1)) return; // (still waking up right after the first tap is fine)
  const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g); g.connect(dest || sfxBus);
  o.start(t0); o.stop(t0 + d + 0.05);
}

/** Filtered noise burst: crashes, splashes, whooshes. */
export function noise({ t = 0, d = 0.1, v = 0.2, f = 800, q = 1, type = 'bandpass', f2 = null, dest = null }) {
  if (!ctx || (ctx.state !== 'running' && ctx.currentTime > 0.1)) return; // (still waking up right after the first tap is fine)
  const t0 = ctx.currentTime + t;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t0); flt.Q.value = q;
  if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.012, d / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  s.connect(flt); flt.connect(g); g.connect(dest || sfxBus);
  s.start(t0, Math.random() * 1.5, d + 0.05);
}
