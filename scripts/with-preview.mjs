// Serve a built directory, run one browser suite against it, then stop the server.
//   node scripts/with-preview.mjs <outDir> <port> <suite.mjs> [extra args...]
// The suite gets the origin as its first argument, which is what every tests/*.mjs expects.
import { spawn } from 'node:child_process';

const [outDir, port, suite, ...rest] = process.argv.slice(2);
if (!outDir || !port || !suite) {
  console.error('usage: node scripts/with-preview.mjs <outDir> <port> <suite.mjs> [extra args...]');
  process.exit(2);
}
const origin = `http://127.0.0.1:${port}`;
const server = spawn('npx', ['vite', 'preview', '--outDir', outDir, '--port', port, '--strictPort'], { stdio: ['ignore', 'ignore', 'inherit'] });
const stop = () => { try { server.kill('SIGTERM'); } catch { /* already gone */ } };
process.on('exit', stop);

let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(origin + '/'); up = r.ok; } catch { /* not listening yet */ }
  if (!up) await new Promise((r) => setTimeout(r, 500));
}
if (!up) { console.error(`the preview server never answered on ${origin}`); process.exit(1); }

const code = await new Promise((resolve) => {
  spawn(process.execPath, [suite, origin, ...rest], { stdio: 'inherit' }).on('exit', (c) => resolve(c ?? 1));
});
process.exit(code);
