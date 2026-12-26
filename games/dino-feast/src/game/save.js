import { read, write } from '../../../../shared/save.js';

const KEY = 'lucky-dino-feast-v1';

const fresh = () => ({ snacks: 0, crest: 'yellow', crests: ['yellow'], stunts: ['roll', 'flip'], muted: false, eggs: [] });

/** Progress lives on the device only (no accounts). */
export const loadSave = () => ({ ...fresh(), ...read(KEY, {}) });
export const storeSave = (s) => write(KEY, s);
