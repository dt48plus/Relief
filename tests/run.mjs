// All tests of the real program: node tests/run.mjs [names]. Two rows at the same time, each with a library of its own (tests/home, tests/home2), never the library of the user.
// Seen on the screen for a moment: "reveal" opens two Explorer windows, "fell" a message box. "gone" leaves small folders in the Recycle Bin.
import { spawn } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), names = process.argv.slice(2); let bad = 0;
const rows = names.length ? [names] : [['first', 'second', 'keep', 'export', 'big', 'better', 'gone', 'quit', 'mcp', 'model'], ['start', 'close', 'away', 'many', 'reveal', 'way', 'tone', 'synth', 'joints', 'own', 'light', 'fell']];      // in this order: "second", "export", "quit" and "reveal" use what the one before left
const one = (n, home) => new Promise(done => {
  const t = Date.now(), c = spawn(process.execPath, [n + '.mjs'], { cwd: here, env: { ...process.env, RELIEF_TEST_HOME: home }, timeout: 260000 }); let out = '', err = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
  c.on('close', code => { const good = code === 0 && /ALL OK\s*$/.test(out); bad += !good; console.log(`${good ? 'ok  ' : 'FAIL'} ${n.padEnd(8)} ${((Date.now() - t) / 1000).toFixed(1)} s, ${(out.match(/^ok /gm) || []).length} checks`); if (!good || names.length) console.log(out + err); done(); });
});
await Promise.all(rows.map(async (row, i) => { for (const n of row) await one(n, here.replace(/\\/g, '/') + '/home' + (i ? 2 : '')); }));
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
