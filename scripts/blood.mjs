// npm run blood: test, check, lint and build the Blood effects core (blood/spark) and save it where the game loads it.
// Only needed after changing a .blood file. The built module is committed, so playing, testing and deploying never need Blood.
// Blood: https://github.com/anomalyco/blood (Linux and macOS; on Windows run this in WSL).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = 'blood/spark', out = process.argv[2] ?? 'shared/spark.wasm.js', tmp = mkdtempSync(join(tmpdir(), 'spark-'));
const blood = (...args) => execFileSync('blood', args, { cwd: dir, stdio: 'inherit' });
try {
  blood('test'); blood('check'); blood('lint');
  blood('build', 'spark', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', join(tmp, 'spark.wasm'));
  const wasm = readFileSync(join(tmp, 'spark.wasm')), source = createHash('sha256').update(readFileSync(`${dir}/spark.blood`, 'utf8').replaceAll('\r\n', '\n')).digest('hex');
  writeFileSync(out, `// Made by \`npm run blood\` from blood/spark/spark.blood. Don't edit by hand.
/** The fingerprint of the source this was built from (a test checks that they still match). */
export const SOURCE = '${source}';
/** The WebAssembly module, inline so it is there the moment the game is, with no extra download to fail. */
export const WASM = '${wasm.toString('base64')}';
`);
  console.log(`${out}: ${wasm.length} bytes of WebAssembly`);
} finally { rmSync(tmp, { recursive: true }); }
