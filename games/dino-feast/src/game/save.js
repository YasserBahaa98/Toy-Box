import { read, write } from '../../../../shared/save.js';

const KEY = 'dino-feast.save';

/** Progress lives on the device only (no accounts). Anything damaged falls back to a fresh value. */
export function loadSave() {
  const s = read(KEY, null) ?? read('lucky-dino-feast-v1', {}) ?? {}, list = (v, or) => (Array.isArray(v) && v.length ? [...new Set(v)] : or);
  const crests = list(s.crests, ['yellow']).filter((c) => typeof c === 'string');
  return {
    snacks: Number.isFinite(s.snacks) ? s.snacks : 0, crests, crest: crests.includes(s.crest) ? s.crest : 'yellow',
    stunts: list(s.stunts, ['roll', 'flip']), eggs: list(s.eggs, []).filter((e) => Number.isInteger(e) && e >= 0 && e < 6), muted: false, hinted: s.hinted === true,
  };
}
export const storeSave = (s) => write(KEY, s);
