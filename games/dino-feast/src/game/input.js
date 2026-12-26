/**
 * On-screen buttons (multi-touch) plus keyboard for testing on a computer.
 * held.* is true while a button is down; taps queue up for consume().
 */
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'fly', KeyW: 'fly', Space: 'fly',
  ArrowDown: 'down', KeyS: 'down',
  KeyE: 'feed', Enter: 'feed',
  KeyC: 'catch', KeyQ: 'catch',
  KeyX: 'stunt', ShiftLeft: 'stunt',
};

const SLIDES = ['left', 'right', 'fly', 'down'];

export class Input {
  constructor(root) {
    this.held = { left: false, right: false, fly: false, down: false, feed: false, catch: false, stunt: false };
    this.taps = new Set();
    this.pointers = new Map(); // pointerId -> button name
    this.listeners = [];
    this.enabled = false;
    this.idle = 0; // seconds since anyone touched a button
    window.addEventListener('resize', () => { this.rects = null; });

    root.querySelectorAll('[data-btn]').forEach((el) => {
      const name = el.dataset.btn;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        this.pointers.set(e.pointerId, { name, el });
        this.press(name);
        el.classList.add('down');
      });
      // a thumb that slides from one arrow to the other presses the other one
      el.addEventListener('pointermove', (e) => {
        const p = this.pointers.get(e.pointerId);
        if (!p || !SLIDES.includes(p.name)) return;
        const to = this.boxes().find((b) => e.clientX > b.l && e.clientX < b.r && e.clientY > b.t && e.clientY < b.b);
        if (!to || to.name === p.name) return;
        p.el.classList.remove('down');
        const old = p.name;
        p.name = to.name;
        p.el = to.el;
        if (![...this.pointers.values()].some((q) => q.name === old)) this.held[old] = false;
        this.press(p.name);
        p.el.classList.add('down');
      });
      const up = (e) => {
        const p = this.pointers.get(e.pointerId);
        if (!p) return;
        this.pointers.delete(e.pointerId);
        p.el.classList.remove('down');
        // still held by another finger?
        for (const q of this.pointers.values()) if (q.name === p.name) return;
        this.held[p.name] = false;
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    window.addEventListener('keydown', (e) => {
      const name = KEYS[e.code];
      if (!name || !this.enabled) return;
      e.preventDefault();
      if (!e.repeat) this.press(name);
    });
    window.addEventListener('keyup', (e) => {
      const name = KEYS[e.code];
      if (name) this.held[name] = false;
    });
    window.addEventListener('blur', () => this.releaseAll());
  }

  boxes() {
    return (this.rects ??= [...document.querySelectorAll('#controls [data-btn]')].filter((el) => SLIDES.includes(el.dataset.btn)).map((el) => {
      const r = el.getBoundingClientRect();
      return { el, name: el.dataset.btn, l: r.left, r: r.right, t: r.top, b: r.bottom };
    }));
  }

  press(name) {
    this.idle = 0;
    this.held[name] = true;
    this.taps.add(name);
    for (const fn of this.listeners) fn(name);
  }

  onPress(fn) {
    this.listeners.push(fn);
  }

  consume(name) {
    const had = this.taps.has(name);
    this.taps.delete(name);
    return had;
  }

  clearTaps() {
    this.taps.clear();
  }

  releaseAll() {
    for (const k in this.held) this.held[k] = false;
    this.pointers.clear();
    document.querySelectorAll('.ctl.down').forEach((el) => el.classList.remove('down'));
  }
}
