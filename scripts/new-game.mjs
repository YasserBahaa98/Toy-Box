// npm run new-game -- my-game "My Game"            a small game on the shared engine
// npm run new-game -- my-game "My Game" --blank    an empty page: bring your own look, controls and libraries
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const blank = process.argv.includes('--blank'), [id, title] = process.argv.slice(2).filter((a) => a !== '--blank');
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id ?? '') || !title) { console.error('Use: npm run new-game -- my-game "My Game" [--blank]'); process.exit(1); }
const dir = `games/${id}`; if (existsSync(dir)) { console.error(`${dir} already exists`); process.exit(1); }
const order = 1 + Math.max(0, ...readdirSync('games').filter((g) => existsSync(`games/${g}/game.json`)).map((g) => JSON.parse(readFileSync(`games/${g}/game.json`)).order ?? 0));
mkdirSync(dir);
writeFileSync(`${dir}/game.json`, `${JSON.stringify({ title, color: '#ff8a5c', order, ...(blank && { play: '#play' }) })}\n`);
writeFileSync(`${dir}/index.html`, `<!doctype html>
<html lang="en">
<head>
  <title>${title}</title>
</head>
<body>
${blank ? '  <button id="play">Play</button>\n' : ''}  <script type="module" src="./main.js"></script>
</body>
</html>
`);
writeFileSync(`${dir}/main.js`, blank ? '// Nothing in shared/ is required. The home button and offline support are added to the page for you.\n' : `import { createGame } from '../../shared/engine.js';
import { makeBits } from '../../shared/bits.js';
import { makeAnimal } from '../../shared/animals.js';
import { ground, shadow, put, GEO, vcMat } from '../../shared/scenery.js';
import { nextPlace } from '../../shared/places.js';
import { rand } from '../../shared/math.js';

const g = createGame({ id: '${id}', title: ${JSON.stringify(title)}, buttons: [{ key: 'flip', icon: '🤸', color: '#a66bff', tap: true }, { key: 'jump', icon: '⬆️', color: '#36c26e' }] });
const bits = makeBits(g.scene), land = ground(g.scene, 0x8fdc6a); g.scene.add(shadow(3));
const hero = makeAnimal('bear', 1.5); g.scene.add(hero.root);
const rock = put(g.scene, GEO.rock(), vcMat); rock.scale.setScalar(1.4);

let y, vy, jumps, speed, flip, down; // jump the rocks, flip in the air for an extra star; hit a rock and you fall over
const again = () => { rock.position.x = rand(12, 22); speed = rand(6, 11); }; // every rock comes differently
g.reset = () => { const P = nextPlace(); g.sky(...P.sky); land.material.color.set(P.land); y = vy = jumps = flip = down = 0; again(); g.count('⭐', 0); g.progress(0, '🐻'); g.look(0, 4, 12, 0, 2, 0, 5, 0, true); };
g.press = (key) => {
  if (down > 0) return; if (key === 'jump' && y === 0) { vy = 11; g.sfx.boing(); hero.cheer = 1; }
  if (key === 'flip' && y > 0 && flip <= 0) { flip = 1; g.sfx.whee(); g.count('⭐', ++jumps); }
};
g.update = (dt) => {
  if (!g.playing && y === 0 && rock.position.x < 3.5 && rock.position.x > 0) vy = 11; // it only plays by itself behind the title
  vy -= 24 * dt; y = Math.max(0, y + vy * dt); if (y === 0) vy = 0; flip = Math.max(0, flip - dt * 1.6); down = Math.max(0, down - dt);
  if (down === 0 && !(g.playing && g.idle > 6)) rock.position.x -= speed * dt; // nobody there? wait for them
  if (Math.abs(rock.position.x) < 1.2 && y < 1 && down === 0) { down = 1.2; bits.burst(hero.root.position, [0xffe14d, 0xffffff]); g.oops('BONK!', hero.root.position); again(); }
  if (rock.position.x < -9) { again(); if (g.playing) { g.count('⭐', ++jumps); g.progress(jumps / 8); if (jumps >= 8) g.win(g.stars(1, 4)); } }
  hero.root.position.y = y; hero.root.rotation.z = Math.sin(Math.min(1, down * 2) * Math.PI / 2) * 1.5 + flip * Math.PI * 2; hero.update(dt); bits.update(dt);
};
g.start();
`);
console.log(`Made ${dir}. Next: npm run dev, then npm run thumbs -- ${id}, then npm run check -- (or: node scripts/check.mjs ${id})`);
