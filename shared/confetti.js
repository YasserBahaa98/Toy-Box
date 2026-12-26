const COLORS = ['#ff5f8f', '#ffd23f', '#8ee36b', '#6fd3ff', '#9b5de5', '#ff9f1c'];
let canvas = null, g = null, pieces = [], running = false, last = 0;

/** Paper confetti from both sides, on its own 2D canvas that only runs while pieces are falling. */
export function burstConfetti(count = 140) {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
    document.body.append(canvas); g = canvas.getContext('2d');
  }
  const w = (canvas.width = innerWidth), h = (canvas.height = innerHeight), k = Math.sqrt(h / 768);
  for (let i = 0; i < count && pieces.length < 260; i++) {
    const left = i % 2 === 0;
    pieces.push({
      x: left ? -10 : w + 10, y: h * (0.55 + Math.random() * 0.3), vx: (left ? 1 : -1) * (250 + Math.random() * 500), vy: -(500 + Math.random() * 600) * k,
      r: Math.random() * 3, vr: (Math.random() - 0.5) * 12, w: 8 + Math.random() * 8, h: 12 + Math.random() * 10, c: COLORS[i % COLORS.length], life: 3 + Math.random(),
    });
  }
  if (!running) { running = true; canvas.style.display = ''; last = performance.now(); requestAnimationFrame(frame); }
}

function frame(now) {
  const dt = Math.min(Math.max(0, now - last) / 1000, 0.05); last = now;
  g.clearRect(0, 0, canvas.width, canvas.height);
  pieces = pieces.filter((p) => (p.life -= dt) > 0 && p.y < canvas.height + 40);
  for (const p of pieces) {
    p.vy = Math.min(p.vy + 900 * dt, 260); p.vx *= Math.exp(-1.5 * dt);
    p.x += p.vx * dt + Math.sin(p.life * 6) * 0.8; p.y += p.vy * dt; p.r += p.vr * dt;
    g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.life * 8));
    g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
  }
  if (pieces.length) requestAnimationFrame(frame); else { running = false; canvas.style.display = 'none'; } // an empty layer over the game still costs drawing time
}
