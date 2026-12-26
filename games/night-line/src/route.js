// Route layout + tuning constants. Everything is measured in "dist": metres along the track.
export const KMH = 0.6; // world units per second, per km/h on the gauge
export const STEPS = [0, 20, 40, 60]; // the four speed steps (km/h)
export const TOTAL = 2300;
export const START_DIST = 14;


// Every visit has its own railway: this file rolls the dice once, when the page loads (the curves end up inside the
// shaders, so "again" loads the page anew). Stations, the bridge and the start stay straight and flat.
const rnd = (a, b) => a + Math.random() * (b - a), any = (l) => l[Math.floor(Math.random() * l.length)];
const mix = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const NAMES = mix([['Sunny Hill', '☀️'], ['Pine Town', '🌲'], ['Moon Bay', '🌙'], ['Cake Corner', '🍰'], ['Frog Pond', '🐸'], ['Star Peak', '⭐'], ['Apple Lane', '🍎'], ['Snow Top', '⛄'], ['Fish Beach', '🐟'], ['Bear Woods', '🐻'], ['Duck Lake', '🦆'], ['Rocket Rock', '🚀']]);
export const STATIONS = [rnd(470, 570), rnd(1270, 1370), 2120].map(Math.round); // where the cab should stop
export const STATION_NAMES = NAMES.slice(0, 3).map((n) => n[0]);
export const STATION_ICONS = NAMES.slice(0, 3).map((n) => n[1]);
export const APPROACH = 170; // auto-slow starts this far before the stop mark
export const PLAT = { from: -48, to: 36 }; // platform extent relative to stop mark

export const SEATS = 24;
export const QUOTA = [8, 8, 8];

// tunnels, a bridge and a village, dealt over the three stretches between the stations
export const TUNNELS = []; export let BRIDGE, VILLAGE;
const FREE = [[62, STATIONS[0] - 175], [STATIONS[0] + 68, STATIONS[1] - 175], [STATIONS[1] + 68, STATIONS[2] - 175]];
{
  const deal = mix(['tunnel', 'tunnel', 'tunnel', 'bridge', 'village']), groups = [deal.slice(0, 1), deal.slice(1, 3), deal.slice(3)];
  FREE.forEach(([a, b], g) => {
    const items = groups[g].map((k) => ({ k, len: Math.round(k === 'tunnel' ? rnd(120, 175) : k === 'bridge' ? 70 : 115) }));
    let spare = b - a - items.reduce((t, i) => t + i.len + 24, 0), d = a;
    items.forEach((it, i) => { const gap = i === items.length - 1 ? rnd(0, spare) : rnd(0, spare * 0.6); spare -= gap; d = Math.round(d + gap); const span = [d, d + it.len]; if (it.k === 'tunnel') TUNNELS.push(span); else if (it.k === 'bridge') BRIDGE = span; else VILLAGE = span; d += it.len + 24; });
  });
}
// bends (they come in pairs, so the line keeps heading the same way) and hills
export const CURVES = [[0, 0]], HILLS = [];
{
  const parts = []; for (const [a, b] of FREE) if (BRIDGE[0] >= a && BRIDGE[1] <= b + 30) parts.push([a, BRIDGE[0] - 10], [BRIDGE[1] + 10, b + 30]); else parts.push([a, b + 30]);
  parts.push([STATIONS[2] + 70, TOTAL + 20]);
  for (const [a, b] of parts) {
    if (b - a < 90) continue;
    for (let d = a; b - d > 90;) { const len = Math.min(b - d, rnd(130, 240)), k = any([-1, 1]) / rnd(410, 560); if (Math.random() < 0.85) CURVES.push([d, k], [d + len / 2, -k], [d + len, 0]); d += len + rnd(0.5, 30); }
    const len = Math.min(b - a, rnd(180, 340)); HILLS.push([a + rnd(0, b - a - len), len, len * any([0.02, 0.026, -0.018])]);
  }
  CURVES.splice(31);
}
export const ZONES = [{ start: 0, limit: 40 }];
{
  let last = 40; const go = (start, limit) => { if (limit !== last) { ZONES.push({ start: Math.round(start), limit }); last = limit; } };
  STATIONS.forEach((S, i) => { for (let d = i ? STATIONS[i - 1] + 190 : 180; d < S - 235; d += rnd(120, 210)) go(d, any([20, 40, 60, 60].filter((l) => l !== last))); go(S - 170, 20); go(S + 40, any([40, 60])); });
}

export const SIGN_ICON = { 20: '🐢', 40: '🐇', 60: '🚀' };

export function zoneIndexAt(d) {
  let i = 0;
  for (let k = 0; k < ZONES.length; k++) if (d >= ZONES[k].start) i = k;
  return i;
}
export const signDist = (k) => (k === 0 ? 30 : ZONES[k].start);

export function tunnelAt(d) {
  for (let i = 0; i < TUNNELS.length; i++) if (d >= TUNNELS[i][0] && d <= TUNNELS[i][1]) return i;
  return -1;
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
// 0 = daylight, 1 = pitch dark. Ramps over a few metres at each mouth.
export function darkness(d) {
  let k = 0;
  for (const [a, b] of TUNNELS) {
    k = Math.max(k, clamp01((d - (a - 6)) / 12) * clamp01((b + 6 - d) / 12));
  }
  return k;
}
