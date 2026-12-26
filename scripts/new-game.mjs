// npm run new-game -- my-game "My Game"            a one-button game on the shared engine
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
import { ground, shadow } from '../../shared/scenery.js';

const g = createGame({ id: '${id}', title: ${JSON.stringify(title)}, buttons: [{ key: 'jump', icon: '⬆️', color: '#36c26e' }] });
const bits = makeBits(g.scene);
ground(g.scene, 0x8fdc6a); g.scene.add(shadow(3));
const hero = makeAnimal('bear', 1.5); g.scene.add(hero.root);

let y, vy, jumps;
g.reset = () => { y = vy = jumps = 0; g.count('⭐', 0); g.progress(0, '🐻'); g.look(0, 4, 12, 0, 2, 0, 5, 0, true); };
g.press = () => { if (y > 0) return; vy = 11; g.sfx.boing(); hero.cheer = 1; };
g.update = (dt) => {
  if (y === 0 && vy === 0 && (!g.playing || g.idle > 5)) vy = 6; // plays by itself when nobody touches it
  vy -= 24 * dt; y += vy * dt;
  if (y <= 0) { if (vy < -8 && g.playing) { g.count('⭐', ++jumps); g.progress(jumps / 10); bits.puff(hero.root.position); if (jumps === 10) g.win(); } y = vy = 0; }
  hero.root.position.y = y; hero.update(dt); bits.update(dt);
};
g.start();
`);
console.log(`Made ${dir}. Next: npm run dev, then npm run thumbs -- ${id}, then npm run check -- (or: node scripts/check.mjs ${id})`);
