import { ICONS, hydrateIcons, setIcon } from './icons.js';

const $ = (id) => document.getElementById(id);

/**
 * Everything on screen that isn't 3D: title, buttons, counters, hints.
 */
export class Hud {
  constructor(game) {
    this.game = game;
    hydrateIcons();
    this.title = $('title');
    this.hud = $('hud');
    this.controls = $('controls');
    this.snackCount = $('snack-count');
    this.snacks = $('snacks');
    this.progress = $('progress');
    this.feedBtn = document.querySelector('[data-btn="feed"]');
    this.catchBtn = document.querySelector('[data-btn="catch"]');
    this.stuntBtn = document.querySelector('[data-btn="stunt"]');
    this.feedIcon = $('feed-icon');
    this.hint = $('hint');
    this.muteBtn = $('mute-btn');
    this.crestBtn = $('crest-btn');

    $('play-btn').addEventListener('click', () => game.play());
    this.muteBtn.addEventListener('click', () => game.toggleMute());
    this.crestBtn.addEventListener('click', () => game.cycleCrest());

    this.hintStage = null;
    this.hintTimer = 0;
  }

  // ---------- screens ----------

  showGame() {
    this.title.classList.add('leaving');
    setTimeout(() => this.title.classList.add('hidden'), 500);
    this.hud.classList.remove('hidden');
    this.controls.classList.remove('hidden');
  }

  setMuted(m) {
    setIcon(this.muteBtn.querySelector('.ico'), m ? 'mute' : 'sound');
  }

  setCrest(hex, canCycle) {
    this.crestBtn.classList.toggle('hidden', !canCycle);
    this.crestBtn.style.setProperty('--crest', '#' + hex.toString(16).padStart(6, '0'));
  }

  setSnacks(n, bump) {
    this.snackCount.textContent = n;
    if (bump) {
      this.snacks.classList.remove('bump');
      void this.snacks.offsetWidth;
      this.snacks.classList.add('bump');
    }
  }

  setProgress(dinos) {
    this.progress.innerHTML = '';
    this.progress.classList.toggle('many', dinos.length > 5);
    dinos.forEach((d) => {
      const s = document.createElement('span');
      s.className = 'ico' + (d.full ? ' full' : '');
      s.innerHTML = d.full ? ICONS.heart : ICONS.heartEmpty;
      this.progress.appendChild(s);
    });
  }

  setFeed(dino) {
    const now = dino ? dino.wants : null;
    if (now === this.feedNow) return;
    this.feedNow = now;
    this.feedBtn.classList.toggle('show', !!dino);
    if (dino) setIcon(this.feedIcon, dino.wants);
  }

  /** kind: null (hidden), 'bug', or 'baby' (pick up the lost babies) */
  setCatch(kind) {
    if (kind === this.catchNow) return;
    this.catchNow = kind;
    this.catchBtn.classList.toggle('show', !!kind);
    if (!kind) return;
    this.catchBtn.classList.toggle('baby', kind === 'baby');
    setIcon($('catch-icon'), kind);
  }

  setEggs(n, bump) {
    const el = $('eggs');
    el.classList.toggle('hidden', n === 0);
    $('egg-count').textContent = n;
    if (bump) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    }
  }

  /** Now! A stunt would fool him. */
  stuntHint(on) { if (on !== this.stuntOn) { this.stuntOn = on; this.stuntBtn.classList.toggle('now', on); } }

  stuntCooling(sec) {
    this.stuntBtn.classList.add('cooling');
    clearTimeout(this.stuntTimer);
    this.stuntTimer = setTimeout(() => this.stuntBtn.classList.remove('cooling'), sec * 1000);
  }

  showUnlock(svg) {
    const el = $('unlock');
    $('unlock-art').innerHTML = svg;
    el.classList.remove('hidden');
    const card = el.querySelector('.unlock-card');
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';
    clearTimeout(this.unlockTimer);
    this.unlockTimer = setTimeout(() => el.classList.add('hidden'), 2700);
  }

  // ---------- hints: a little pointing hand, no reading needed ----------

  startHints() {
    if (this.game.save.hinted) return;
    this.hintStage = 'fly';
    this.hintTimer = this.hintAge = 0;
  }

  hintDone(stage) {
    (this.hintSeen ??= new Set()).add(stage);
    if (this.hintStage === stage) this.advanceHint();
  }

  advanceHint() {
    const order = ['fly', 'down', 'turn', 'wait-feed', 'feed', 'wait-catch', 'catch'];
    let i = order.indexOf(this.hintStage) + 1;
    while (order[i] && this.hintSeen?.has(order[i].replace('wait-', ''))) i++;
    this.hintStage = order[i] ?? null;
    this.hintTimer = this.hintAge = 0;
    if (!this.hintStage) this.game.hintsDone();
  }

  updateHints(dt, held, feedShown, catchShown) {
    const st = this.hintStage;
    let btn = null;
    if (st) {
      this.hintAge += dt;
      const using = { fly: held.fly, down: held.down, turn: held.left || held.right }[st];
      if (using) this.hintTimer += dt;
      if (st === 'fly' || st === 'down' || st === 'turn') {
        btn = st !== 'turn' ? st : Math.floor(this.hintAge / 1.5) % 2 ? 'right' : 'left';
        if (this.hintTimer > 0.5 || this.hintAge > 6) this.advanceHint(); // shown long enough: get out of the way
      } else if (st === 'wait-feed' ? feedShown : st === 'wait-catch' ? catchShown : false) this.advanceHint();
      else if (st === 'feed' && feedShown) btn = 'feed';
      else if (st === 'catch' && catchShown) btn = 'catch';
    }
    if (btn === this.hintOn) return;
    this.hintOn = btn;
    this.hint.classList.toggle('hidden', !btn);
    if (!btn) return;
    const r = document.querySelector(`[data-btn="${btn}"]`).getBoundingClientRect();
    this.hint.style.translate = `${r.left + r.width * 0.55}px ${r.top + r.height * 0.45}px`;
  }
}
