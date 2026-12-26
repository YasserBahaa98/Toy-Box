export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
/** Frame-rate independent smoothing: move a towards b, higher rate = snappier. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
/** Deals from a shuffled pile, again and again: everything comes by, never the same one twice in a row. */
export const dealer = (list) => { let pile = [], last; return () => { if (!pile.length) { pile = shuffle(list); if (pile.length > 1 && pile.at(-1) === last) pile.unshift(pile.pop()); } return (last = pile.pop()); }; };
