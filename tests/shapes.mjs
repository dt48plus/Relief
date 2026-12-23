// One object written by Houdini, Maya and Blender, in OBJ, FBX and USD, with Y or Z up (tests/models): it has to come out the same everywhere.
// A body, a hat on top, a nose in front (+Z), an arm on the right (+X). Every part sits in a group that is moved, turned, scaled and has its own pivot.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const here = path.dirname(fileURLToPath(import.meta.url)); createRequire(import.meta.url)('vm').runInThisContext(fs.readFileSync(here + '/../app/model.js', 'utf8')); let bad = 0; const dir = process.argv[2] || here + '/models', files = fs.readdirSync(dir).filter(f => MODEL.KNOWN.test(f)).sort();
// seen from the front, the whole is 3.2 wide (-1 to 2.2), 3.6 high and 1.8 deep (-.5 to 1.3); the middle of the box is at .6, 1.8, .4
const S = [3.2, 3.6, 1.8], k = Math.min(2.2 / S[1], 2.9 / Math.hypot(S[0], S[2])), at = (x, y, z) => [(x - .6) * k, y * k - 1, (z - .4) * k], tips = { hat: at(0, 3.6, 0), nose: at(0, 2, 1.3), arm: at(2.2, 2.2, 0), body: at(-1, 1, 0) };
for (const f of files) {
  let say = ''; const t = Date.now(); try {
    const { V, X, info } = await MODEL.work([{ name: f, b: new Uint8Array(fs.readFileSync(dir + '/' + f)) }], {}), P = i => [V[i * 14], V[i * 14 + 1], V[i * 14 + 2]], box = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < V.length / 14; i++) P(i).forEach((v, j) => { box[j] = Math.min(box[j], v); box[j + 3] = Math.max(box[j + 3], v); });
    const wide = [0, 1, 2].map(j => box[j + 3] - box[j]); if (wide.some((w, j) => Math.abs(w - S[j] * k) > .012)) say += ' size ' + wide.map(w => w.toFixed(3)) + ' and not ' + S.map(w => (w * k).toFixed(3)); if (Math.abs(box[1] + 1) > .002) say += ' floor at ' + box[1].toFixed(3);
    for (const [n, q] of Object.entries(tips)) { let d = 9; for (let i = 0; i < V.length / 14; i++) { const p = P(i); d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } if (d > .06) say += ' ' + n + ' is ' + d.toFixed(2) + ' away'; }
    let vol = 0, out = 0; for (let i = 0; i < X.length; i += 3) { const [a, b, c] = [P(X[i]), P(X[i + 1]), P(X[i + 2])], n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], q = X[i] * 14 + 3; vol += a[0] * n[0] + a[1] * n[1] + a[2] * n[2]; if (n[0] * V[q] + n[1] * V[q + 1] + n[2] * V[q + 2] < 0) out++; } if (vol < 0) say += ' inside out'; if (out > X.length / 300) say += ' ' + out + ' normals point in';
  } catch (e) { say = ' ' + e.message; } bad += !!say; console.log((say ? 'FAIL ' : 'ok   ') + f.padEnd(26) + (Date.now() - t) + ' ms' + say);
}
console.log(bad || !files.length ? bad + ' FAILED of ' + files.length : 'ALL OK, ' + files.length + ' files'); process.exit(bad || !files.length ? 1 : 0);
