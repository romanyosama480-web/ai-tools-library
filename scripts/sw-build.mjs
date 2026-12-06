// Writes dist/sw.js after a build: the exact list of built files goes into the precache,
// and the list's own hash becomes the cache version, so a new deploy never serves the old
// shell to someone who already has it.
//
//   node scripts/sw-build.mjs dist-prod3
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const outDir = process.argv[2] || 'dist';

const walk = (dir) => {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
};

const files = walk(outDir).filter((f) => !f.endsWith('sw.js') && !f.endsWith('.map'));
const urls = files
  .map((f) => '/' + relative(outDir, f).split('\\').join('/'))
  // index.html is cached under its own name and also answers every route
  .sort();

const hash = createHash('sha256');
for (const f of files.sort()) {
  hash.update(relative(outDir, f));
  hash.update(String(statSync(f).size));
}
const version = hash.digest('hex').slice(0, 12);

const template = readFileSync('public/sw.js', 'utf8');
const sw = template
  .replace("'__VERSION__'", JSON.stringify(version))
  .replace('__PRECACHE__', JSON.stringify(['/', ...urls], null, 0));

writeFileSync(join(outDir, 'sw.js'), sw);
console.log(`sw.js written for ${outDir}: ${urls.length} files, version ${version}`);
