// From a photo and a click to a tile that repeats: select, flatten, remove the light, close the edges, make the height.
// Plain arrays only: no model, no library, and node can test it.
(function relief(root) {
  const N = 512, LAP = .25, W = 800, FLAT = .9, STEEP = 2;               // tile; overlap that closes the edges, as a part of it; width the selection works at; least contrast that fills the height
  const LIN = Float32Array.from({ length: 256 }, (_, i) => (i /= 255) <= .04045 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4);
  const LOG = Float32Array.from({ length: 4097 }, (_, i) => (i /= 4096, Math.log((i <= .04045 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4) + .02)));
  const ENC = Float32Array.from({ length: 4098 }, (_, i) => { const v = (i / 4096) ** 2; return v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055; }), fast = v => { if (v >= 1) return 1; const t = Math.sqrt(v) * 4096, i = t | 0; return ENC[i] + (ENC[i + 1] - ENC[i]) * (t - i); };      // linear to encoded, from a table
  const enc = c => c <= 0 ? 0 : c >= 1 ? 1 : c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
  function blur(a, w, h, r, wrap) {                            // three box blurs, close to a gaussian; edges are clamped or wrapped
    r = Math.max(1, Math.round(r)); let s = a; const n = 2 * r + 1, ends = len => { const t = new Int32Array(len + 2 * r + 2); for (let i = 0; i < t.length; i++) { const v = i - r - 1; t[i] = wrap ? ((v % len) + len) % len : v < 0 ? 0 : v >= len ? len - 1 : v; } return t; }, X = ends(w), Y = ends(h), sum = new Float64Array(w);
    for (let k = 0; k < 3; k++) {
      const d = new Float32Array(w * h), e = new Float32Array(w * h);
      for (let y = 0; y < h; y++) { const o = y * w; let q = 0; for (let i = 0; i < n; i++) q += s[o + X[i + 1]]; for (let x = 0; x < w; x++) { d[o + x] = q / n; q += s[o + X[x + n + 1]] - s[o + X[x + 1]]; } }
      sum.fill(0); for (let i = 0; i < n; i++) { const o = Y[i + 1] * w; for (let x = 0; x < w; x++) sum[x] += d[o + x]; }
      for (let y = 0; y < h; y++) { const o = y * w, a = Y[y + n + 1] * w, b = Y[y + 1] * w; for (let x = 0; x < w; x++) { e[o + x] = sum[x] / n; sum[x] += d[a + x] - d[b + x]; } }
      s = e;
    }
    return s;
  }
  // ---- Selection: small patches that follow the edges, then a tree of regions. A click walks up the tree from its patch.
  function wide(a, w, h, r, wrap) {                            // a wide blur does not need every pixel
    const k = Math.min(r / 10, Math.sqrt(w * h) / 700) | 0; if (k < 2) return blur(a, w, h, r, wrap);
    const W2 = Math.max(4, Math.round(w / k)), H2 = Math.max(4, Math.round(h / k)), s = new Float32Array(W2 * H2), o = new Float32Array(w * h);
    for (let y = 0; y < H2; y++) { const y0 = y * h / H2 | 0, y1 = Math.max(y0 + 1, (y + 1) * h / H2 | 0); for (let x = 0; x < W2; x++) { const x0 = x * w / W2 | 0, x1 = Math.max(x0 + 1, (x + 1) * w / W2 | 0); let q = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) q += a[j * w + i]; s[y * W2 + x] = q / (y1 - y0) / (x1 - x0); } }
    const b = blur(s, W2, H2, r * W2 / w, wrap), at = (t, n) => wrap ? (t + n) % n : Math.max(0, Math.min(n - 1, t)), X = new Int32Array(w * 2), T = new Float32Array(w); for (let x = 0; x < w; x++) { const u = (x + .5) * W2 / w - .5, i = Math.floor(u); X[x * 2] = at(i, W2); X[x * 2 + 1] = at(i + 1, W2); T[x] = u - i; }
    for (let y = 0; y < h; y++) { const v = (y + .5) * H2 / h - .5, j = Math.floor(v), g = v - j, p = at(j, H2) * W2, q = at(j + 1, H2) * W2; for (let x = 0; x < w; x++) { const i = X[x * 2], l = X[x * 2 + 1], f = T[x]; o[y * w + x] = (b[p + i] * (1 - f) + b[p + l] * f) * (1 - g) + (b[q + i] * (1 - f) + b[q + l] * f) * g; } }
    return o;
  }
  // ---- Which way a surface faces.
  const PLANE = (() => {
  // A flat rectangle seen by a camera. Four points give its place, and the way its sides run together gives its true proportions.
  const NEXT = [1, 2, 3, 0], len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function order(p) {                                          // four points in any order: around the middle, the one at the top left first
    const x = p.reduce((s, a) => s + a[0], 0) / 4, y = p.reduce((s, a) => s + a[1], 0) / 4, r = p.slice().sort((a, b) => Math.atan2(a[1] - y, a[0] - x) - Math.atan2(b[1] - y, b[0] - x)); let k = 0; for (let i = 1; i < 4; i++) if (r[i][0] + r[i][1] < r[k][0] + r[k][1]) k = i; return [0, 1, 2, 3].map(i => r[(i + k) % 4]);
  }
  const flat = q => { const t = q.map((p, i) => { const a = q[NEXT[i]], b = q[NEXT[NEXT[i]]]; return ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / (len(a, p) * len(b, a) + 1e-9); }); return t.every(t => t > .05) || t.every(t => t < -.05); };      // not crossed, dented or folded: a rectangle can look like this
  function lay([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {     // from the unit square to these corners
    const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, z = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / z, h = (dx1 * sy - sx * dy1) / z; return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
  }
  const onto = ([a, b, c, d, e, f, g, h], u, v) => { const t = g * u + h * v + 1; return [(a * u + b * v + c) / t, (d * u + e * v + f) / t]; };
  function off([a, b, c, d, e, f, g, h], x, y) { const A = a - g * x, B = b - h * x, C = x - c, D = d - g * y, E = e - h * y, F = y - f, z = A * E - B * D; return [(C * E - B * F) / z, (A * F - C * D) / z]; }      // the way back
  function shape(q, w, h, lens) {                              // width over height of the real rectangle. lens: focal length in photo pixels, when the file tells it
    const [a, b, , d, e, , g, i] = lay(q), x = w / 2, y = h / 2, p = [a - x * g, d - y * g, g], r = [b - x * i, e - y * i, i], far = Math.max(w, h), f0 = .72 * far, f2 = -(p[0] * r[0] + p[1] * r[1]) / (p[2] * r[2]), t = Math.min(Math.abs(g), Math.abs(i)) * Math.sqrt(f2 > 0 ? f2 : 0) / f0, k = t * t / (t * t + .06), f = lens || (f2 > (.45 * far) ** 2 && f2 < (4 * far) ** 2 ? f0 * (Math.sqrt(f2) / f0) ** k : f0);      // corners of 90 degrees are only seen in one way for each lens: the more both sides lean, the more this counts against the usual lens of a phone
    const l = v => Math.sqrt((v[0] ** 2 + v[1] ** 2) / f / f + v[2] ** 2); return Math.max(.1, Math.min(10, l(p) / l(r)));
  }
  const within = (q, asp, [x, y, s]) => { const m = lay(q); return [[x, y], [x + s, y], [x + s, y + s], [x, y + s]].map(([u, v]) => onto(m, u / asp, v)); };      // a true square of side s on it, the height of the rectangle is 1
  function lens(b) {                                           // focal length for a 35 mm film out of the notes a camera leaves in a jpeg; 0 when there is none
    try {
      const d = new DataView(b); let p = 2; if (d.getUint16(0) !== 0xffd8) return 0; while (p < d.byteLength - 12 && !(d.getUint16(p) === 0xffe1 && d.getUint32(p + 4) === 0x45786966)) { if (d.getUint8(p) !== 0xff || d.getUint16(p) === 0xffda) return 0; p += 2 + d.getUint16(p + 2); }
      const t = p + 10, le = d.getUint16(t) === 0x4949, u2 = o => d.getUint16(t + o, le), u4 = o => d.getUint32(t + o, le), find = (o, k) => { for (let i = 0, n = u2(o); i < n; i++) if (u2(o + 2 + i * 12) === k) return o + 2 + i * 12; return 0; }, x = find(u4(4), 0x8769), a = x && find(u4(x + 8), 0xa405); return a ? u2(a + 8) : 0;
    } catch { return 0; }
  }
  function snug(P, q) {                                        // hands are not exact: every side moves onto the straight edge next to it, if there is one
    const { px, w, h } = P, R = Math.max(4, Math.round(Math.max(w, h) * .008)), L = (x, y) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const i = x | 0, j = y | 0, f = x - i, g = y - j, at = (i, j) => { const p = (j * w + i) * 4; return .3 * px[p] + .59 * px[p + 1] + .11 * px[p + 2]; }; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
    const sides = q.map((a, i) => {
      const b = q[NEXT[i]], l = len(a, b), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = -uy, ny = ux, n = 72, W = 2 * R + 1, T = 9, r = Math.max(1, R / 12), E = new Float32Array(n * W); let all = 0;
      for (let k = 0; k < n; k++) { const s = l * (.06 + .88 * k / (n - 1)); for (let o = -R; o <= R; o++) { let e = 0; for (let j = -1; j <= 1; j++) { const x = a[0] + ux * (s + j * r) + nx * o, y = a[1] + uy * (s + j * r) + ny * o; e += L(x + nx * r, y + ny * r) - L(x - nx * r, y - ny * r); } all += E[k * W + o + R] = Math.min(60, Math.abs(e) / 3); } } all /= n * W;
      let top = 0, at = null; for (let c = -R; c <= R; c++) for (let t = -T; t <= T; t++) { const d = t / T * R * .8; if (Math.abs(c) + Math.abs(d) > R) continue; let s = 0; for (let k = 0; k < n; k++) s += E[k * W + Math.round(c + d * (2 * k / (n - 1) - 1)) + R]; s *= 1 - .25 * (Math.abs(c) + Math.abs(d)) / R; if (s > top) { top = s; at = [c, d]; } }      // the straight line with the most edge under it, a near one first
      if (!at || top / n < all * 1.7 + 2) return { a, b, on: false }; const [c, d] = at, [e, f] = [c - d * 1.136, c + d * 1.136]; return { a: [a[0] + nx * e, a[1] + ny * e], b: [b[0] + nx * f, b[1] + ny * f], on: true };
    });
    const cross = (s, t) => { const x1 = s.b[0] - s.a[0], y1 = s.b[1] - s.a[1], x2 = t.b[0] - t.a[0], y2 = t.b[1] - t.a[1], z = x1 * y2 - y1 * x2, k = ((t.a[0] - s.a[0]) * y2 - (t.a[1] - s.a[1]) * x2) / z; return [s.a[0] + x1 * k, s.a[1] + y1 * k]; };
    const o = q.map((p, i) => cross(sides[(i + 3) % 4], sides[i])); return flat(o) && o.every((p, i) => len(p, q[i]) < R * 3 && p[0] >= 0 && p[1] >= 0 && p[0] <= w && p[1] <= h) ? { q: o, on: sides.filter(s => s.on).length } : { q, on: 0 };
  }
  function lines(L, w, h, least = 14) {                          // straight pieces of edges: neighbors that point the same way grow together, then one line through them. [x, y, dx, dy, length]
  const n = w * h, A = new Float32Array(n), G = new Float32Array(n), used = new Uint8Array(n), hist = new Int32Array(1024); let top = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = L[i + 1] - L[i - 1] + .5 * (L[i + 1 + w] - L[i - 1 + w] + L[i + 1 - w] - L[i - 1 - w]), b = L[i + w] - L[i - w] + .5 * (L[i + w + 1] - L[i - w + 1] + L[i + w - 1] - L[i - w - 1]); G[i] = Math.hypot(a, b); A[i] = Math.atan2(b, a); if (G[i] > top) top = G[i]; }
  for (let i = 0; i < n; i++) hist[G[i] / top * 1023 | 0]++; let low = 0; for (let s = 0; low < 1023 && s < n * .6; low++) s += hist[low]; const least1 = Math.max(low / 1023 * top, top * .012), bins = Array.from({ length: 64 }, () => []); for (let i = 0; i < n; i++) if (G[i] > least1) bins[Math.min(63, Math.sqrt(G[i] / top) * 64 | 0)].push(i);
  const out = [], q = new Int32Array(n), turn = d => { d = Math.abs(d) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
  for (let b = 63; b >= 0; b--) for (const s of bins[b]) {
    if (used[s]) continue; let m = 1, cx = Math.cos(A[s]), cy = Math.sin(A[s]), a = A[s]; q[0] = s; used[s] = 1;
    for (let k = 0; k < m; k++) { const i = q[k]; for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (!used[j] && G[j] > least1 && turn(A[j] - a) < .38) { used[j] = 1; q[m++] = j; cx += Math.cos(A[j]); cy += Math.sin(A[j]); a = Math.atan2(cy, cx); } }
    if (m < least) continue; let sw = 0, sx = 0, sy = 0; for (let k = 0; k < m; k++) { const i = q[k], g = G[i]; sw += g; sx += g * (i % w); sy += g * (i / w | 0); } sx /= sw; sy /= sw; let xx = 0, yy = 0, xy = 0; for (let k = 0; k < m; k++) { const i = q[k], g = G[i], x = i % w - sx, y = (i / w | 0) - sy; xx += g * x * x; yy += g * y * y; xy += g * x * y; }
    const t = .5 * Math.atan2(2 * xy, xx - yy), dx = Math.cos(t), dy = Math.sin(t); let lo = 0, hi = 0, wd = 0; for (let k = 0; k < m; k++) { const x = q[k] % w - sx, y = (q[k] / w | 0) - sy, l = x * dx + y * dy, e = Math.abs(x * dy - y * dx); lo = Math.min(lo, l); hi = Math.max(hi, l); wd += e * G[q[k]]; } const l = hi - lo; wd /= sw; if (l < least || wd > l * .09 + .6) continue; out.push([sx + dx * (lo + hi) / 2, sy + dy * (lo + hi) / 2, dx, dy, l]);
  }
  return out;
  }

  const V3 = { unit: v => { const s = Math.hypot(...v) || 1e-12; return v.map(a => a / s); }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };

  function rays(l, w, h, f) { const X = w / 2, Y = h / 2; return l.map(([x, y, dx, dy, len]) => ({ x: x - X, y: y - Y, dx, dy, len: Math.min(len, .12 * w), n: V3.unit(V3.cross([(x - X) / f, (y - Y) / f, 1], [dx, dy, 0])) })); }
  function fits(f, tol) { return (s, v) => { const px = v[0] * f - s.x * v[2], py = v[1] * f - s.y * v[2], e = Math.abs(px * s.dy - py * s.dx) / (Math.hypot(px, py) + 1e-9) / tol; return e < 1 ? (1 - e * e) ** 2 : 0; }; }      // does this line run to the point where all lines of direction v meet
  function dice(seed) { let z = seed; return n => { z = Math.imul(z, 1664525) + 1013904223 | 0; return (z >>> 8) % n; }; }
  function mixed(S, most, each) { const c = new Int32Array(12), o = []; for (const s of S.slice().sort((a, b) => b.len - a.len)) { const k = Math.min(11, (Math.atan2(s.dy, s.dx) / Math.PI + 1) % 1 * 12 | 0); if (c[k]++ < each) o.push(s); if (o.length >= most) break; } return o; }      // the longest lines, but not all of one direction
  function settle(F, score, rnd) { let [a, b] = F, top = score(a, b); for (let step = .06; step > .0008; step *= .6) for (let k = 0; k < 20; k++) { const r = [0, 0, 0].map(() => (rnd(2001) / 1000 - 1) * step), spin = v => { const c = V3.cross(r, v); return v.map((x, i) => x + c[i]); }, p = V3.unit(spin(a)), t = spin(b), d = V3.dot(p, t), q = V3.unit(t.map((x, i) => x - d * p[i])), s = score(p, q); if (s > top) { top = s; a = p; b = q; } } return [a, b, top]; }
  // Walls and floors of one place stand at right angles: the three directions of the whole photo, once for each photo
  function axes(l, w, h, f) {
  const S = mixed(rays(l, w, h, f), 300, 60); if (S.length < 20) return null; const sum = S.reduce((t, s) => t + s.len, 0), fit = fits(f, .03), rnd = dice(7), score = (a, b) => { const n = V3.cross(a, b), t = [0, 0, 0]; for (const s of S) { const p = [fit(s, a), fit(s, b), fit(s, n)], k = p[0] > p[1] ? p[0] > p[2] ? 0 : 2 : p[1] > p[2] ? 1 : 2; t[k] += p[k] * s.len; } t.sort((a, b) => b - a); return (t[0] + 1.3 * t[1] + 1.6 * t[2]) / sum * (.6 + .4 * Math.min(1, Math.max(0, (Math.max(Math.abs(a[1]), Math.abs(b[1]), Math.abs(n[1])) - .8) / .17))); };
  let best = 0, F = [[1, 0, 0], [0, 1, 0]]; for (let i = 0; i < 1500; i++) { const [p, q, r] = [0, 0, 0].map(() => S[rnd(Math.min(160, S.length))]); let a = V3.cross(p.n, q.n); if (Math.hypot(...a) < 1e-3) continue; a = V3.unit(a); let b = V3.cross(a, r.n); if (Math.hypot(...b) < .05) continue; b = V3.unit(b); const s = score(a, b); if (s > best) { best = s; F = [a, b]; } }
  const [a, b, sure] = settle(F, score, rnd); return { sure, all: [a, b, V3.cross(a, b)] };
  }

  // Lays the surface flat for a supposed way N and looks at its grain there: if the way is right, the grain does not grow from one side to the other
  function pyramid(L, w, h) {
  const pyr = [{ a: null, w, h }]; { const a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = Math.log(L[i] + 12); pyr[0].a = a; } for (let l = 0; l < 5; l++) { const p = pyr[l], W = p.w >> 1, H = p.h >> 1, a = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * p.w + 2 * x; a[y * W + x] = (p.a[i] + p.a[i + 1] + p.a[i + p.w] + p.a[i + p.w + 1]) / 4; } pyr.push({ a, w: W, h: H }); } return pyr;
  }
  function flatter({ pyr, w, h, f }, inside) {
  const X = w / 2, Y = h / 2, at = []; for (let s = 32; s >= 4 && at.length < 400; s /= 2) { at.length = 0; for (let y = s >> 1; y < h; y += s) for (let x = s >> 1; x < w; x += s) if (inside(x, y)) at.push([(x - X) / f, (y - Y) / f]); }
  const tap = (l, x, y) => { const p = pyr[l], k = 1 / (1 << l); x = Math.max(0, Math.min(p.w - 1.001, x * k - .5)); y = Math.max(0, Math.min(p.h - 1.001, y * k - .5)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * p.w + i, a = p.a; return (a[o] * (1 - u) + a[o + 1] * u) * (1 - v) + (a[o + p.w] * (1 - u) + a[o + p.w + 1] * u) * v; };
  const pct = (a, q) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, a.length * q | 0)];
  function test(N, size = 200) {
    let s = 0; for (const [x, y] of at) s += Math.sign(N[0] * x + N[1] * y + N[2]); if (s < 0) N = N.map(x => -x);
    let A = [N[2], 0, -N[0]], m = Math.hypot(...A); if (m < .2) { A = [1, 0, 0]; const d = N[0]; A = A.map((x, i) => x - d * N[i]); m = Math.hypot(...A); } A = A.map(x => x / m); const B = [N[1] * A[2] - N[2] * A[1], N[2] * A[0] - N[0] * A[2], N[0] * A[1] - N[1] * A[0]];
    const U = [], V = [], R = [];
    for (const [x, y] of at) { const d = N[0] * x + N[1] * y + N[2]; if (d < .06) continue; const u = (A[0] * x + A[1] * y + A[2]) / d, v = (B[0] * x + B[1] * y + B[2]) / d, a = (A[0] - u * N[0]) / d, b = (A[1] - u * N[1]) / d, c = (B[0] - v * N[0]) / d, e = (B[1] - v * N[1]) / d, t = (a * a + b * b + c * c + e * e) / 2, z = Math.sqrt(Math.max(0, t * t - (a * e - b * c) ** 2)); U.push(u); V.push(v); R.push(Math.sqrt(t + z) / f); }      // R: how wide one photo pixel is there, at its widest
    if (R.length < at.length * .9 || at.length < 30) return null; const lim = pct(R, .7), iu = U.filter((_, i) => R[i] <= lim * 1.15), iv = V.filter((_, i) => R[i] <= lim * 1.15), u0 = pct(iu, .02), u1 = pct(iu, .98), v0 = pct(iv, .02), v1 = pct(iv, .98), r = Math.max(lim, Math.sqrt((u1 - u0) * (v1 - v0)) / size), W = Math.min(900, Math.ceil((u1 - u0) / r)), H = Math.min(900, Math.ceil((v1 - v0) / r)); if (W < 24 || H < 24) return null;
    let T = new Float32Array(W * H); const on = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = u0 + (x + .5) * r, v = v0 + (y + .5) * r, z = A[2] * u + B[2] * v + N[2], o = y * W + x; if (z <= 0) continue; const p = (A[0] * u + B[0] * v + N[0]) / z, q = (A[1] * u + B[1] * v + N[1]) / z, X1 = p * f + X, Y1 = q * f + Y; if (X1 < 0 || Y1 < 0 || X1 >= w || Y1 >= h || !inside(X1, Y1)) continue;
      const a = (A[0] - p * A[2]) / z * f * r, b = (A[1] - q * A[2]) / z * f * r, c = (B[0] - p * B[2]) / z * f * r, d = (B[1] - q * B[2]) / z * f * r, t = (a * a + b * b + c * c + d * d) / 2, e = Math.sqrt(Math.max(0, t * t - (a * d - b * c) ** 2)), big = Math.sqrt(t + e), small = Math.sqrt(Math.max(1e-6, t - e)); if (small < .8) continue; on[o] = 1;      // pixels of the photo in one of these
      const l = Math.max(0, Math.min(5, Math.round(Math.log2(Math.max(small, big / 4))))); let n = Math.min(4, Math.ceil(big / (1 << l) - .2)), g = 0; if (n < 1) n = 1; const la = Math.hypot(a, b), lc = Math.hypot(c, d), ex = la > lc ? a : c, ey = la > lc ? b : d; for (let i = 0; i < n; i++) { const k = (i + .5) / n - .5; g += tap(l, X1 + ex * k, Y1 + ey * k); } T[o] = g / n; }
    // blur that knows the border, then how strong the grain is and which way it runs, in patches
    const share = [1, 2, 4].map(r => { const a = blur(T, W, H, r), b = blur(on, W, H, r); for (let i = 0; i < a.length; i++) a[i] = on[i] ? a[i] / b[i] : 0; return a; });
    const K = Math.max(12, Math.round(Math.sqrt(W * H) / 9)), nx = Math.floor(W / K), ny = Math.floor(H / K), pos = [], E = [[], [], []];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let c = 0; for (let y = j * K; y < j * K + K; y++) for (let x = i * K; x < i * K + K; x++) c += on[y * W + x]; if (c < K * K * .7) continue; const e = share.map(s => { let a = 1e-9, b = 0, d = 1e-9, n = 0; for (let y = Math.max(1, j * K); y < Math.min(H - 1, j * K + K); y++) for (let x = Math.max(1, i * K); x < Math.min(W - 1, i * K + K); x++) { const o = y * W + x; if (!(on[o - 1] && on[o + 1] && on[o - W] && on[o + W])) continue; const p = s[o + 1] - s[o - 1], q = s[o + W] - s[o - W]; a += p * p; b += p * q; d += q * q; n++; } return n < K * K / 3 ? null : [a / n, b / n, d / n]; }); if (e.some(x => !x)) continue; pos.push([i * K + K / 2, j * K + K / 2]); e.forEach((x, l) => E[l].push(x)); }
    const n = pos.length; if (n < 12) return null; const mx = pos.reduce((s, p) => s + p[0], 0) / n, my = pos.reduce((s, p) => s + p[1], 0) / n; let xx = 0, xy = 0, yy = 0; for (const p of pos) { xx += (p[0] - mx) ** 2; xy += (p[0] - mx) * (p[1] - my); yy += (p[1] - my) ** 2; } const dt = xx * yy - xy * xy; if (dt < 1e-6 * xx * yy) return null;
    let slope = 0, an = 0; const parts = [];
    const trend = (z, wt) => { const m = z.reduce((s, v) => s + v, 0) / n; let a = 0, b = 0, t = 0; z.forEach((v, i) => { a += (v - m) * (pos[i][0] - mx); b += (v - m) * (pos[i][1] - my); t += (v - m) ** 2; }); const p = (a * yy - b * xy) / dt, q = (b * xx - a * xy) / dt, fitted = p * a + q * b, F = fitted / 2 / Math.max(1e-9, (t - fitted) / (n - 3)); slope += wt * Math.log(1 + 2 * F / (n - 3)) * (n - 3) / 2; };      // how much a slope over the surface explains, against chance
    E.forEach((e, l) => { trend(e.map(([a, , d]) => Math.log(a + d)), 1); trend(e.map(([a, b, d]) => (a - d) / (a + d)), .5); trend(e.map(([a, b, d]) => 2 * b / (a + d)), .5); const a = e.reduce((s, x) => s + x[0] / (x[0] + x[2]), 0) / n, d = 1 - a, b = e.reduce((s, x) => s + x[1] / (x[0] + x[2]), 0) / n, k = Math.hypot(a - d, 2 * b); an += Math.log((1 + k) / Math.max(1e-3, 1 - k)) / 2 / 3; });
    trend(E[0].map((e, i) => Math.log((e[0] + e[2]) / (E[1][i][0] + E[1][i][2]))), 1); trend(E[1].map((e, i) => Math.log((e[0] + e[2]) / (E[2][i][0] + E[2][i][2]))), 1);      // the share of fine against coarse grain: does not mind light or contrast
    return { slope, an };
  }
  return { test };
  }

  const from = (x, y) => { const t = Math.hypot(x, y), s = t ? Math.sin(t) / t : 1; return [x * s, y * s, Math.cos(t)]; }, back = N => { const t = Math.acos(Math.min(1, N[2])), s = t > 1e-6 ? t / Math.sin(t) : 1; return [N[0] * s, N[1] * s]; };      // a way to face, by its angle from the eye, and again
  const level = n => { let a = V3.cross([0, 1, 0], n); if (Math.hypot(...a) < .2) a = [1, 0, 0]; a = V3.unit(a); const d = V3.dot(a, n); a = V3.unit(a.map((x, i) => x - d * n[i])); return [a, V3.unit(V3.cross(n, a))]; };
  function scout(L, w, h, f) { const l = lines(L, w, h); return { pyr: pyramid(L, w, h), w, h, f, l, A: axes(l, w, h, f) }; }      // what is the same for every click on a photo
  // The way of one surface. First its grain, laid flat for many supposed ways; then the straight lines on it and the directions of the whole place make it exact and give its turn. at: the click. Gives u to the right, v down, n away from the eye, or null: as good as straight on
  function face(S, inside, at) {
  const { w, h, f, l, A } = S, D = Math.PI / 180, g = flatter(S, inside), front = [0, 0, 1], sure = A ? A.sure : 0, ax = A ? A.all.map(N => N[2] < 0 ? N.map(x => -x) : N) : [], tall = sure > .2 && ax.find(v => Math.abs(v[1]) > .85), trust = tall ? Math.min(.8, (sure - .2) * 2.5) : 0;
  const upright = (N, up, sd) => { const e = 90 - Math.acos(Math.min(1, Math.abs(V3.dot(N, up)))) / D; return Math.exp(-((e / sd) ** 2) / 2) + .6 * Math.exp(-(((90 - e) / (sd * 1.3)) ** 2) / 2); }, stand = N => -2 * Math.log((trust && trust * upright(N, tall, 6)) + (1 - trust) * upright(N, [0, 1, 0], 12) + .004);      // things stand upright or lie on the ground, seldom between
  const cost = (N, size) => { const r = g.test(N, size); return r ? r.slope + 3 * Math.log(1 + (r.an / .25) ** 2) + 7 * (1 - Math.exp(-(((1 - N[2]) / .012) ** 2))) + stand(N) : 1e3; };      // straight on is the most likely: another way must be clearly better
  let T = []; for (let r = 0; r <= 78; r += 13) { const n = r ? Math.max(6, Math.round(2 * Math.PI * Math.sin(r * D) / (13 * D))) : 1; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, p = [r * D * Math.cos(a), r * D * Math.sin(a)], N = from(...p); if (stand(N) < 8) T.push([p, cost(N, 80)]); } }
  T.sort((a, b) => a[1] - b[1]); T = [...T.slice(0, 5), ...ax.filter(N => N[2] > .17).map(N => [back(N)])]; for (const s of T) s[1] = cost(from(...s[0]), 120); T.sort((a, b) => a[1] - b[1]); let best = [[0, 0], 1e9]; if (!T.length) return null;
  for (const s of T.slice(0, 2)) { let [p, c] = s; for (let st = 8 * D; st > 1.2 * D; st *= .5) for (let go = 1, k = 0; go && k < 4; k++) { go = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = [p[0] + i * st, p[1] + j * st]; if (Math.hypot(...q) > 80 * D) continue; const e = cost(from(...q), 120); if (e < c - .05) { c = e; p = q; go = 1; } } } if (c < best[1]) best = [p, c]; }
  if (sure > .18) { let z = best[1]; for (const N of ax) { const c = cost(N, 120), v = c - Math.min(16, 40 * (sure - .12)); if (v < z) { z = v; best = [back(N), c]; } } }      // walls and floors of the place, when one of them fits
  const N0 = from(...best[0]), c0 = best[1]; if (c0 > 50) return null;      // nothing fits: better straight on than wrong
  const R = rays(l, w, h, f), own = R.filter((_, i) => inside(l[i][0], l[i][1])).sort((a, b) => b.len - a.len).slice(0, 260), sum = own.reduce((t, s) => t + s.len, 0) + .3 * w, fit = fits(f, .035), run = (a, b) => { let s = 0, t = 0; for (const k of own) { const p = fit(k, a), q = fit(k, b); p > q ? s += p * k.len : t += q * k.len; } return [s / sum, t / sum]; }, tilt = n => Math.acos(Math.min(1, Math.abs(V3.dot(n, N0)))) / D;
  const score = (a, b) => { const [s, t] = run(a, b), n = V3.cross(a, b); let x = 0; if (sure > .3) for (const e of ax) x = Math.max(x, 1 - (1 - Math.abs(V3.dot(e, n))) / .002); return s + t + .8 * Math.min(s, t) + .12 * x - (tilt(n) / 14) ** 2 * .3; }, base = level(N0), C = [];
  for (let t = -44; t <= 45; t += 3) { const c = Math.cos(t * D), s = Math.sin(t * D), a = base[0].map((x, i) => x * c + base[1][i] * s), b = base[1].map((x, i) => x * c - base[0][i] * s); C.push([a, b, score(a, b)]); }
  if (sure > .3) for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (tilt(V3.cross(ax[i], ax[j])) < 25) C.push([ax[i], ax[j], score(ax[i], ax[j])]);
  C.sort((a, b) => b[2] - a[2]); let F = null; const rnd = dice(5); for (const c of C.slice(0, 3)) { const r = settle(c, score, rnd); if (!F || r[2] > F[2]) F = r; }
  let [a, b] = F, n = V3.cross(a, b); if (n[2] < 0) n = n.map(x => -x); const [s, t] = run(a, b), lined = s + t > .16 && cost(n, 120) < c0 + 12; if (!lined) [a, b] = base;      // no lines worth the name, or they say what the grain cannot be: level with the ground
  const X = at[0] - w / 2, Y = at[1] - h / 2, go = v => { const x = v[0] * f - X * v[2], y = v[1] * f - Y * v[2], d = Math.hypot(x, y) || 1; return [x / d, y / d]; }, no = v => v.map(x => -x); n = V3.cross(a, b); if (n[0] * X + n[1] * Y + n[2] * f < 0) { b = no(b); n = no(n); }      // never a mirror picture
  [a, b] = [[a, b], [b, no(a)], [no(a), no(b)], [no(b), a]].map(q => [q, go(q[0])[0] + go(q[1])[1]]).sort((p, q) => q[1] - p[1])[0][0]; const straight = Math.acos(Math.min(1, n[2])) < 4 * D && Math.abs(go(a)[1]) < .06; return { a, b, n, lined, straight, cost: c0 };
  }
  return { V3, scout, face, order, flat, lay, onto, off, shape, within, lens, snug };
  })();
  function open(px, w, h) {
    const k = Math.min(1, W / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k), n = sw * sh, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
    const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const x0 = Math.floor(x / k), x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) / k))), y0 = Math.floor(y / k), y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) / k))); let r = 0, g = 0, b = 0, c = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = (j * w + i) * 4; r += LIN[px[p]]; g += LIN[px[p + 1]]; b += LIN[px[p + 2]]; c++; }
      r /= c; g /= c; b /= c; const X = f((.4124 * r + .3576 * g + .1805 * b) / .9505), Y = f(.2126 * r + .7152 * g + .0722 * b), Z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089), i = y * sw + x; L[i] = 116 * Y - 16; A[i] = 500 * (X - Y); B[i] = 200 * (Y - Z);
    }
    const l1 = blur(L, sw, sh, 1), l4 = blur(L, sw, sh, 4), dev = (a, b, r) => blur(a.map((v, i) => Math.abs(v - b[i])), sw, sh, r);
    const F = [blur(L, sw, sh, 2).map(v => v * .55), blur(A, sw, sh, 2).map(v => v * 1.25), blur(B, sw, sh, 2).map(v => v * 1.1), dev(L, l1, 4).map(v => v * 1.6), dev(l1, l4, 6).map(v => v * 1.3)];      // light counts less than color: a surface goes on in its own shadow
    const S = Math.max(6, Math.round(Math.sqrt(n / 1500))), C = []; for (let y = Math.min(S, sh) >> 1; y < sh; y += S) for (let x = Math.min(S, sw) >> 1; x < sw; x += S) { const i = y * sw + x; C.push(x, y, ...F.map(a => a[i])); }
    const lab = new Int32Array(n), D = new Float32Array(n), m = (9 / S) ** 2, count = C.length / 7, c = Float64Array.from(C), G = new Float32Array(n * 5); for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) G[i * 5 + j] = F[j][i];
    for (let it = 0; it < 7; it++) {                           // every pixel goes to the closest patch in place and look, then every patch moves to the middle of its pixels
      D.fill(1e9); for (let id = 0; id < count; id++) {
        const o = id * 7, cx = c[o], cy = c[o + 1], a = c[o + 2], b = c[o + 3], e = c[o + 4], f = c[o + 5], g = c[o + 6], x0 = Math.max(0, cx - S | 0), x1 = Math.min(sw, cx + S + 1), y1 = Math.min(sh, cy + S + 1);
        for (let y = Math.max(0, cy - S | 0); y < y1; y++) for (let x = x0, i = y * sw + x, p = i * 5; x < x1; x++, i++, p += 5) { const d = ((x - cx) ** 2 + (y - cy) ** 2) * m + (G[p] - a) ** 2 + (G[p + 1] - b) ** 2 + (G[p + 2] - e) ** 2 + (G[p + 3] - f) ** 2 + (G[p + 4] - g) ** 2; if (d < D[i]) { D[i] = d; lab[i] = id; } }
      }
      const q = new Float64Array(count * 7), z = new Float64Array(count); for (let y = 0, i = 0; y < sh; y++) for (let x = 0; x < sw; x++, i++) { const t = lab[i] * 7, p = i * 5; q[t] += x; q[t + 1] += y; for (let j = 0; j < 5; j++) q[t + 2 + j] += G[p + j]; z[lab[i]]++; }
      for (let id = 0; id < count; id++) if (z[id]) for (let j = 0; j < 7; j++) c[id * 7 + j] = q[id * 7 + j] / z[id];
    }
    return { px, w, h, k, sw, sh, L, F, lab, low: F.slice(0, 3).map(f => { const q = half(f, sw, sh); return [q, local(q, sw, sh)]; }), count, ...tree(lab, count, sw, sh, L, A, B, l1, l4) };
  }
  // The tree of regions. Neighbours merge from the weakest border to the strongest, patches first, the whole photo last. up: the region that swallows this one. tall: how strong the last border inside it was, on the scale of the slider. num: its pixels. near: the patches that touch each patch.
  function tree(lab, count, sw, sh, L, A, B, l1, l4) {
    const n = sw * sh, M = 2 * count - 1, K = 6, num = new Float64Array(M), sum = new Float64Array(M * K), sq = new Float64Array(M * K), v = new Float64Array(K), l10 = blur(L, sw, sh, 10), hue = [0, 0, 0]; let rough = 0;
    for (let i = 0; i < n; i++) {                              // light, two colors, and contrast in three sizes. All but the light as they would be in even light, so a shadow changes them little
      const g = 81 / (L[i] + 31), p = lab[i]; v[0] = L[i] * .17; v[1] = A[i] * g * 1.5; v[2] = B[i] * g * 1.2; v[3] = Math.abs(L[i] - l1[i]) * g * 2.4; v[4] = Math.abs(l1[i] - l4[i]) * g * 1.95; v[5] = Math.abs(l4[i] - l10[i]) * g * .8; rough += v[4] / n; hue[0] += v[1] / n; hue[1] += v[2] / n; hue[2] += (v[1] * v[1] + v[2] * v[2]) / n; num[p]++; for (let j = 0; j < K; j++) { sum[p * K + j] += v[j]; sq[p * K + j] += v[j] * v[j]; }
    }
    const gain = Math.max(.07, rough / 5.95) ** -.25 * (1 + Math.exp(-Math.sqrt(Math.max(0, hue[2] - hue[0] ** 2 - hue[1] ** 2)))); for (let i = 0; i < count * K; i++) { sum[i] *= gain; sq[i] *= gain * gain; }      // a flat, foggy or colorless photo gets finer steps
    const D = new Float64Array(K), S = new Float64Array(K), V = new Float64Array(K), compare = (a, b) => { for (let j = 0; j < K; j++) { const p = a * K + j, q = b * K + j, x = sum[p] / num[a], y = sum[q] / num[b], s = Math.max(0, sq[p] / num[a] - x * x), t = Math.max(0, sq[q] / num[b] - y * y); D[j] = x - y; S[j] = 2.5 * (Math.sqrt(s) - Math.sqrt(t)) ** 2; V[j] = (s + t) / 2; } };      // two regions: difference of the means, of the spreads, and the spread they have themselves
    const near = Array.from({ length: count }, () => new Map()), touch = (i, j) => { const a = lab[i], b = lab[j]; if (a === b) return; let e = near[a].get(b); if (!e) { e = [0, 0]; near[a].set(b, e); near[b].set(a, e); } e[0]++; };      // a border: its length, and the difference of the patches along it times that length
    for (let y = 0; y < sh - 2; y++) for (let x = 0; x < sw - 2; x++) { const i = y * sw + x; touch(i, i + 2); touch(i, i + 2 * sw); }
    const gap = (a, b, e) => {
      compare(a, b); const u = V[0] + V[1] + V[2], s = num[a] * num[b] / (num[a] + num[b]), own = j => 1 + V[j] / 40; let d = S[2] / own(2), c = Math.abs(D[2]); for (const j of [1, 3, 4, 5]) d += (D[j] ** 2 + S[j]) / own(j);
      if (D[2] * D[0] > 0) c = Math.max(0, c - 3.4 * Math.abs(D[0]) / (1 + d / 15) * s / (s + 1e4));      // darker and bluer, the rest the same: a shadow. Only a big region can tell
      d += (D[0] ** 2 + S[0]) / own(0) + c * c / own(2); return (Math.sqrt(d) + .001) ** .8 * (Math.max((e[1] / e[0]) ** 2 - u, .5) / (1 + u / 120)) ** .1 * Math.sqrt(2 * s / e[0]);      // the regions, then the border itself less the texture on both sides, then size: small ones and those with a long common border go first
    };
    const heap = [], up = new Int32Array(M).fill(-1), tall = new Float64Array(M), gone = new Uint8Array(M);
    const push = e => { heap.push(e); for (let c = heap.length - 1; c;) { const p = c - 1 >> 1; if (heap[p][0] <= heap[c][0]) break;[heap[c], heap[p]] = [heap[p], heap[c]]; c = p; } };
    const pop = () => { const t = heap[0], z = heap.pop(); if (heap.length) { heap[0] = z; for (let p = 0; ;) { let c = 2 * p + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[p][0]) break;[heap[c], heap[p]] = [heap[p], heap[c]]; p = c; } } return t; };
    near.forEach((l, a) => l.forEach((e, b) => { if (a < b) { compare(a, b); e[1] = Math.sqrt(D.reduce((t, d, j) => t + d * d + S[j], 0)) * e[0]; push([gap(a, b, e), a, b]); } }));
    const kin = near.map(l => [...l.keys()]); let top = count; while (heap.length) {
      const [d, a, b] = pop(); if (gone[a] || gone[b]) continue; const z = top++; gone[a] = gone[b] = 1; up[a] = up[b] = z; tall[z] = Math.max(d, tall[a], tall[b]); num[z] = num[a] + num[b]; for (let j = 0; j < K; j++) { sum[z * K + j] = sum[a * K + j] + sum[b * K + j]; sq[z * K + j] = sq[a * K + j] + sq[b * K + j]; }
      const [p, q] = near[a].size < near[b].size ? [near[b], near[a]] : [near[a], near[b]]; p.delete(a); p.delete(b); q.delete(a); q.delete(b); q.forEach((e, r) => { const o = p.get(r); if (o) { o[0] += e[0]; o[1] += e[1]; } else p.set(r, e); }); near[a] = near[b] = null; near[z] = p;
      p.forEach((e, r) => { const o = near[r]; o.delete(a); o.delete(b); o.set(z, e); push([gap(z, r, e), z, r]); });
    }
    return { up, tall: tall.map(v => .71 * v ** .69), num, top, near: kin };
  }
  function path({ up, tall, num, sw, sh }, s) {                // the regions around patch s, small to large: [pixels, height, height of the next one, from, to]. The last two are for the slider: there a region comes in patch by patch, slower when it adds much, and the next one waits for the last patch
    const o = []; let t = -1e-6, n = num[s]; for (let z = s; z >= 0; z = up[z]) { const hi = up[z] < 0 ? 1e3 : tall[up[z]], a = Math.max(tall[z], t + 1e-6); t = a + Math.min(3, Math.max((hi - a) / 2, 8 * (num[z] - n) / sw / sh)); n = num[z]; o.push([n, tall[z], hi, a, t]); } return o;
  }
  function cost(P, x, y) {                                     // for every patch, the limit at which it joins the clicked one: when the first region that holds both comes in, from the border on
    const { up, num, near, count, top } = P, cx = Math.max(0, Math.min(P.sw - 1, x * P.k | 0)), cy = Math.max(0, Math.min(P.sh - 1, y * P.k | 0)), s = P.lab[cy * P.sw + cx], R = path(P, s), wait = R.map(() => []), at = new Int32Array(top).fill(-1), seen = new Uint8Array(count), c = new Float64Array(count).fill(1e3);
    for (let z = s, l = 0; z >= 0; z = up[z]) at[z] = l++; for (let i = top - 1; i >= 0; i--) if (at[i] < 0 && up[i] >= 0) at[i] = at[up[i]]; wait[0].push(s); seen[s] = 1;
    R.forEach(([all, , , from, to], l) => { const q = wait[l].sort((a, b) => a - b), old = l ? R[l - 1][0] : 0; let n = 0; for (let i = 0; i < q.length; i++) { c[q[i]] = from + (to - from) * n / (all - old); n += num[q[i]]; for (const b of near[q[i]]) if (!seen[b]) { seen[b] = 1; wait[Math.max(l, at[b])].push(b); } } }); return c;
  }
  const joined = (P, c, z = 1) => { const R = path(P, c.indexOf(0)); return i => R.find(a => c[i] <= a[4] * z) || [0, 1e3, 1e3, 1e3, 1e3]; };      // the region in which patch i joined the clicked one. z: the scale of c
  const around = (P, c) => path(P, c.indexOf(0)).filter(a => a[2] > a[1]), rest = ([, , hi, , to]) => Math.max(to, Math.min(hi - Math.min(.5, (hi - to) / 2), 10));      // the limit that stands for a region: complete, not right at its end, and 10 if it can be
  const late = (v, at = 10.6) => 1 / (1 + (at / Math.max(v, .001)) ** 12);      // how likely the real border is lower than v. Nobody knows its height, but it is around 10.6 most of the time
  function levels(P, c) {                                      // every natural border around the click, small to large: a region that stays the same over a wide range of limits
    const n = P.sw * P.sh, out = []; for (const a of around(P, c).filter(a => a[0] > .002 * n && a[0] < .85 * n).map(a => [rest(a), a[0] / n, Math.min(9, a[2] / Math.max(a[1], .5))]).sort((a, b) => b[2] - a[2])) if (a[0] >= 3 && a[0] <= 32 && a[2] > 1.06 && out.every(o => Math.max(o[1], a[1]) / Math.min(o[1], a[1]) > 1.35)) out.push(a); return out.sort((a, b) => a[0] - b[0]);
  }
  function reach(P, c) {                                       // the border to start with: the region that is worth most on average, when the real one may be any of them
    const R = around(P, c), p = R.map(([, lo, hi]) => late(hi) - late(lo)); let best = R[0], top = -1;
    for (const a of R) { let v = 0; R.forEach(([t], i) => { const r = Math.min(1, a[0] / t), k = Math.min(1, t / a[0]); v += p[i] * k * (.3 + .3 * Math.min(1, r / .6) + .1 * r + .4 * k * k * Math.min(1, Math.sqrt(r) / .6)); }); if (v > top) { top = v; best = a; } }      // k: the part of it that is right, r: the part of the real one that it takes. Last, how big a clean square it gives
    return rest(best);
  }
  const half = (f, sw, sh) => { const w = sw + 1 >> 1, h = sh + 1 >> 1, o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = f[y * 2 * sw + x * 2]; return o; };
  const local = (f, sw, sh) => blur(f, sw + 1 >> 1, sh + 1 >> 1, Math.max(2, Math.round(Math.sqrt(sw * sh / 1500) * .3)));      // the mean around every pixel of a half size copy
  function fit({ sw, sh, low }, m) {                           // move the border onto the real edge: near it, every pixel joins the side whose local color it has. Then blurred, so that no tooth or spike stays
    const w = sw + 1 >> 1, h = sh + 1 >> 1, a = half(m, sw, sh), wa = local(a, sw, sh), ia = low.map(([f]) => { const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = f[i] * a[i]; return local(g, sw, sh); }), o = new Float32Array(w * h), u = new Uint8Array(sw * sh);
    for (let i = 0; i < o.length; i++) { const p = wa[i], q = 1 - p; if (p < .03 || q < .03) { o[i] = p > .5 ? 1 : -1; continue; } let d = 0; for (let c = 0; c < 3; c++) { const f = low[c][0][i], s = ia[c][i]; d += (f - (low[c][1][i] - s) / q) ** 2 - (f - s / p) ** 2; } o[i] = Math.max(-1, Math.min(1, d / 30 + (p - .5) * 1.1)); }
    const s = blur(o, w, h, Math.sqrt(sw * sh / 1500) * .13); for (let y = 0; y < sh; y++) { const t = (y >> 1) * w, b = Math.min(h - 1, y + 1 >> 1) * w; for (let x = 0; x < sw; x++) { const l = x >> 1, r = Math.min(w - 1, x + 1 >> 1); u[y * sw + x] = s[t + l] + s[t + r] + s[b + l] + s[b + r] > 0 ? 1 : 0; } } return u;
  }
  function tidy(m, sw, sh, may, keep) {                        // no crumbs, no pinholes. may: pixels that may fill a bigger hole; keep: pixels whose part stays, however small
    const n = m.length, id = new Int32Array(n), st = new Int32Array(n), part = [[1, 0, 0, 1]]; let big = 1;
    for (let i = 0; i < n; i++) if (!id[i]) { const v = m[i], k = part.length; let z = 1, c = 0, s = 0, f = 0; const go = q => { if (!id[q] && m[q] === v) { id[q] = k; st[z++] = q; } }; st[0] = i; id[i] = k; while (z) { const p = st[--z], x = p % sw; c++; s += may[p]; f |= keep[p]; if (x) go(p - 1); if (x < sw - 1) go(p + 1); if (p >= sw) go(p - sw); if (p < n - sw) go(p + sw); } part.push([v, c, s, f]); if (v && c > big) big = c; }
    const flip = part.map(([v, c, s, f]) => !f && (v ? c < big * .04 : c < n * .0012 || (c < big * .04 && s > .7 * c))); for (let i = 0; i < n; i++) if (flip[id[i]]) m[i] ^= 1; return m;
  }
  // seeds: [x, y, +1 or -1, cost] in photo pixels. A patch is in when a plus reaches it. A minus takes away what a click there would select, but stops before the first region that also holds a plus.
  function select(P, seeds, limit, drawn) {
    const { sw, sh, k, lab, count } = P, n = lab.length, spot = seeds.map(s => Math.max(0, Math.min(sh - 1, s[1] * k | 0)) * sw + Math.max(0, Math.min(sw - 1, s[0] * k | 0))), on = seeds.filter(s => s[2] > 0), id = new Uint8Array(count), out = new Uint8Array(count), may = new Uint8Array(n), keep = new Uint8Array(n);
    for (let i = 0; i < count; i++) { const a = Math.min(...on.map(s => s[3][i])); id[i] = a <= limit ? 1 : a <= limit * 1.25 ? 2 : 0; }      // 1 in, 2 nearly in
    for (const [, , v, c] of seeds) if (v < 0) { const at = joined(P, c), r = Math.min(reach(P, c), ...on.map(s => at(s[3].indexOf(0))[3] - 1e-7)); for (let i = 0; i < count; i++) if (c[i] <= r) out[i] = 1; }
    seeds.forEach((s, j) => { out[lab[spot[j]]] = s[2] < 0 ? 1 : 0; keep[spot[j]] = 1; });      // the patch under a click always goes with it, and with the last one if there are two
    const area = t => { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = t[lab[i]] & 1; return fit(P, m); }, m = on.length ? area(id) : new Uint8Array(n), cut = on.length < seeds.length ? area(out) : null;
    for (let i = 0; i < n; i++) { const q = lab[i]; may[i] = id[q] && !out[q] ? 1 : 0; if (drawn && drawn[i]) m[i] = keep[i] = 1; if (cut && cut[i]) { m[i] = 0; keep[i] = 1; } }
    seeds.forEach((s, j) => { const v = s[2] > 0 ? 1 : 0, q = lab[spot[j]]; if (m[spot[j]] !== v && out[q] !== v) for (let i = 0; i < n; i++) if (lab[i] === q) m[i] = v; }); return tidy(m, sw, sh, may, keep);
  }
  function lasso(P, pts) {                                     // exactly what was drawn
    const m = new Uint8Array(P.sw * P.sh), q = pts.map(p => [p[0] * P.k, p[1] * P.k]);
    for (let y = 0; y < P.sh; y++) { const xs = []; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if ((a[1] > y + .5) !== (b[1] > y + .5)) xs.push([a[0] + (y + .5 - a[1]) / (b[1] - a[1]) * (b[0] - a[0]), a[1] < b[1] ? 1 : -1]); } xs.sort((a, b) => a[0] - b[0]); for (let i = 0, t = 0; i + 1 < xs.length; i++) if (t += xs[i][1]) for (let x = Math.max(0, Math.ceil(xs[i][0] - .5)); x <= Math.min(P.sw - 1, xs[i + 1][0] - .5); x++) m[y * P.sw + x] = 1; }
    return m;
  }
  function trust(P, seeds, limit) {                            // for every patch: how surely it is this surface. One that joined late may be another
    const sure = new Float64Array(P.count).fill(1), R = seeds.map(([, , , c, z = 1]) => { const f = joined(P, c, z); return i => f(i)[1] * z; }); if (R.length) for (let i = 0; i < sure.length; i++) sure[i] = 1 - late(Math.min(...R.map(f => f(i))), Math.max(10.6, limit || 0)); return sure;
  }
  function facing(P) {                                         // the photo as a grid, for a surface looked at straight on
    const { sw, sh, k } = P, g = Math.max(1, Math.round(Math.max(sw, sh) / 400)), w = Math.min(sw, P.w * k) / g | 0, h = Math.min(sh, P.h * k) / g | 0; return { w, h, g, cell: (x, y) => (y * g + (g >> 1)) * sw + x * g + (g >> 1), into: (x, y) => [x * k / g, y * k / g], out: (x, y) => [x * g / k, y * g / k] };
  }
  function sheet(P, m, { a, b, n, f }) {                       // the same grid laid on a surface that is turned away: every cell is as big as the others there
    const X = P.w / 2, Y = P.h / 2, dot = PLANE.V3.dot, spot = (x, y) => { const p = [(x - X) / f, (y - Y) / f, 1], d = dot(n, p); return d < .05 ? null : [dot(a, p) / d, dot(b, p) / d, d]; }, S = []; for (let y = 3; y < P.sh; y += 5) for (let x = 3; x < P.sw; x += 5) if (m[y * P.sw + x]) { const s = spot(x / P.k, y / P.k); if (s) S.push(s); } if (S.length < 20) return null;
    const far = S.map(s => s[2]).sort((p, q) => p - q)[S.length * .25 | 0] * .85, near = S.filter(s => s[2] >= far), ends = i => { const v = near.map(s => s[i]).sort((p, q) => p - q); return [v[v.length * .005 | 0], v[v.length * .995 | 0]]; }, [u0, u1] = ends(0), [v0, v1] = ends(1), g = Math.max(u1 - u0, v1 - v0) / 220; if (!(g > 0)) return null;      // the far end has few pixels: the square stays away from it
    const out = (x, y) => { const u = u0 + x * g, v = v0 + y * g, z = a[2] * u + b[2] * v + n[2]; return z < .02 ? [-1e6, -1e6] : [(a[0] * u + b[0] * v + n[0]) / z * f + X, (a[1] * u + b[1] * v + n[1]) / z * f + Y]; };
    return { w: Math.ceil((u1 - u0) / g), h: Math.ceil((v1 - v0) / g), g: 1, out, into: (x, y) => { const s = spot(x, y) || [1e6, 1e6]; return [(s[0] - u0) / g, (s[1] - v0) / g]; }, cell: (x, y) => { const [i, j] = out(x + .5, y + .5); return i < 0 || j < 0 || i >= P.w || j >= P.h ? -1 : Math.min(P.sh - 1, j * P.k | 0) * P.sw + Math.min(P.sw - 1, i * P.k | 0); } };
  }
  function square(P, m, seeds, limit, G = facing(P)) {         // where to take the tile: a big square that is surely this surface, near the click. More of the photo is more real detail
    const { w, h, g } = G, w1 = w + 1, T = new Float64Array(w1 * (h + 1)), U = new Float64Array(w1 * (h + 1)), on = (seeds || []).filter(s => s[2] > 0), at = on.map(s => G.into(s[0], s[1])), sure = trust(P, on, limit);
    for (let y = 0; y < h; y++) for (let x = 0, r = 0, u = 0; x < w; x++) { const i = G.cell(x, y), v = i < 0 ? 0 : m[i]; if (v) { r += v * sure[P.lab[i]]; u += v; } T[(y + 1) * w1 + x + 1] = T[y * w1 + x + 1] + r; U[(y + 1) * w1 + x + 1] = U[y * w1 + x + 1] + u; }
    const mean = (T, x, y, e) => (T[(y + e) * w1 + x + e] - T[y * w1 + x + e] - T[(y + e) * w1 + x] + T[y * w1 + x]) / e / e; let top = 0, q = null, big = 0;
    for (let e = Math.min(w, h); e * g >= 6; e = Math.min(e - 1, Math.round(e * .94))) {
      if (big && e / big / .6 < top) break; const st = Math.max(1, e >> 4);
      for (let y = 0; y + e <= h; y += st) for (let x = 0; x + e <= w; x += st) { if (mean(U, x, y, e) < .96) continue; if (!big) big = e; let d = at.length ? 1e9 : 0; for (const [a, b] of at) d = Math.min(d, Math.hypot(Math.max(0, x - a, a - x - e), Math.max(0, y - b, b - y - e))); const z = e / big / .6, v = (z < 1 ? z : z ** .3) * mean(T, x, y, e) ** 3 * mean(U, x, y, e) ** 10 / (1 + d / w + .3 * d / e); if (v > top) { top = v; q = [x, y, e]; } }      // from .6 of the biggest on, more size counts little; every foreign pixel counts a lot, it would come back in each repeat
    }
    if (!q) return null; let [x, y, e] = q; const corners = () => [[x, y], [x + e, y], [x + e, y + e], [x, y + e]].map(p => G.out(...p)); let c = corners(); for (let i = 0; i < 40 && c.some(p => p[0] < 0 || p[1] < 0 || p[0] > P.w || p[1] > P.h); i++) { x += e * .02; y += e * .02; e *= .96; c = corners(); } return c;
  }
  // ---- Tile.
  function outline(P, m) {                                     // border of the selection as an svg path in photo pixels
    const { sw, sh } = P, on = (x, y) => x >= 0 && y >= 0 && x < sw && y < sh && m[y * sw + x], W1 = sw + 1, next = new Map(), add = (a, b, c, d) => { const k = b * W1 + a; if (!next.has(k)) next.set(k, []); next.get(k).push(d * W1 + c); };
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (m[y * sw + x]) { if (!on(x, y - 1)) add(x, y, x + 1, y); if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!on(x - 1, y)) add(x, y + 1, x, y); }
    let d = ''; for (const [k0, l] of next) while (l.length) {
      const pts = []; let k = k0; do { pts.push([k % W1, k / W1 | 0]); const n = next.get(k); k = n && n.pop(); } while (k !== undefined && k !== k0);
      const n = pts.length, edge = p => p[0] === 0 || p[1] === 0 || p[0] === sw || p[1] === sh, out = []; for (let i = 0; i < n; i += 2) { let x = 0, y = 0; if (edge(pts[i])) [x, y] = pts[i]; else { for (let j = -3; j <= 3; j++) { const p = pts[(i + j + 7 * n) % n]; x += p[0] / 7; y += p[1] / 7; } } out.push((x / P.k).toFixed(1) + ' ' + (y / P.k).toFixed(1)); } d += 'M' + out.join('L') + 'Z';
    }
    return d;
  }
  function* flatten(P, q, M, st = 1) {                         // the four corners become a square. st: reads one photo pixel out of st, for a quick look
    const side = Math.max(...q.map((p, i) => Math.hypot(p[0] - q[(i + 1) % 4][0], p[1] - q[(i + 1) % 4][1]))), S = Math.max(1, Math.floor(side / M)), near = (i, n) => { const v = q.map(p => p[i] / S); return [Math.max(0, Math.floor(Math.min(...v)) - 2), Math.min(Math.ceil(n / S), Math.ceil(Math.max(...v)) + 2)]; }, [bx, ex] = near(0, P.w), [by, ey] = near(1, P.h), w = ex - bx, H = ey - by, T = new Float32Array(w * H * 3), { px } = P; st = st > 1 ? Math.max(1, S >> 2) : 1;                   // S x S photo pixels become one first: no moire, and far less to read. Only around the square
    for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, c = 0; for (let j = (y + by) * S, y1 = Math.min(P.h, j + S); j < y1; j += st) for (let i = (x + bx) * S, x1 = Math.min(P.w, i + S); i < x1; i += st) { const p = (j * P.w + i) * 4; r += LIN[px[p]]; g += LIN[px[p + 1]]; b += LIN[px[p + 2]]; c++; } const o = (y * w + x) * 3; T[o] = r / c; T[o + 1] = g / c; T[o + 2] = b / c; } yield .4;
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, z = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / z, h = (dx1 * sy - sx * dy1) / z, a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    const K = side / S / M > 1.2 ? 2 : 1, c = [0, 1, 2].map(() => new Float32Array(M * M)), wx = new Float32Array(4), wy = new Float32Array(4), cub = (t, w) => { w[0] = ((-.5 * t + 1) * t - .5) * t; w[1] = (1.5 * t - 2.5) * t * t + 1; w[2] = ((-1.5 * t + 2) * t + .5) * t; w[3] = (.5 * t - .5) * t * t; }, n = K * K, [c0, c1, c2] = c;
    for (let y = 0; y < M; y++) { if (y % 128 === 127) yield .4 + y / M * .6; for (let x = 0; x < M; x++) { let R = 0, G = 0, B = 0;
      if (K > 1) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const u = (x + i * .5 + .25) / M, v = (y + j * .5 + .25) / M, t = g * u + h * v + 1, X = Math.max(0, Math.min(w - 1.001, (a * u + b * v + x0) / t / S - .5 - bx)), Y = Math.max(0, Math.min(H - 1.001, (d * u + e * v + y0) / t / S - .5 - by)), X0 = X | 0, Y0 = Y | 0, f = X - X0, q = Y - Y0, p = (Y0 * w + X0) * 3, r = p + w * 3, k0 = (1 - f) * (1 - q), k1 = f * (1 - q), k2 = (1 - f) * q, k3 = f * q; R += T[p] * k0 + T[p + 3] * k1 + T[r] * k2 + T[r + 3] * k3; G += T[p + 1] * k0 + T[p + 4] * k1 + T[r + 1] * k2 + T[r + 4] * k3; B += T[p + 2] * k0 + T[p + 5] * k1 + T[r + 2] * k2 + T[r + 5] * k3; }
      else for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const u = (x + (i + .5) / K) / M, v = (y + (j + .5) / K) / M, t = g * u + h * v + 1, X = (a * u + b * v + x0) / t / S - .5 - bx, Y = (d * u + e * v + y0) / t / S - .5 - by, X0 = Math.floor(X), Y0 = Math.floor(Y); cub(X - X0, wx); cub(Y - Y0, wy);
        for (let n = 0; n < 4; n++) { const yy = Math.max(0, Math.min(H - 1, Y0 - 1 + n)) * w; for (let l = 0; l < 4; l++) { const p = (yy + Math.max(0, Math.min(w - 1, X0 - 1 + l))) * 3, k = wx[l] * wy[n]; R += T[p] * k; G += T[p + 1] * k; B += T[p + 2] * k; } } }
      const i = y * M + x; c0[i] = Math.max(0, R / n); c1[i] = Math.max(0, G / n); c2[i] = Math.max(0, B / n); } }
    return { c, side, map: [a, b, x0, d, e, y0, g, h] };
  }
  const lum = c => c[0].map((v, i) => .2126 * v + .7152 * c[1][i] + .0722 * c[2][i]);
  const pct = (a, p) => { const k = Math.ceil(a.length / 4e4) | 1, s = new Float32Array(Math.ceil(a.length / k)); for (let i = 0; i < s.length; i++) s[i] = a[i * k]; s.sort(); return s[Math.max(0, Math.min(s.length - 1, Math.round(p * (s.length - 1))))]; };
  const TINY = 192, tiny = (a, w, h, k = TINY) => { const o = new Float32Array(k * k); for (let y = 0; y < k; y++) { const y0 = y * h / k | 0, y1 = Math.max(y0 + 1, (y + 1) * h / k | 0); for (let x = 0; x < k; x++) { const x0 = x * w / k | 0, x1 = Math.max(x0 + 1, (x + 1) * w / k | 0); let q = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) q += a[j * w + i]; o[y * k + x] = q / (y1 - y0) / (x1 - x0); } } return o; };      // a small copy: smooth maps do not need more
  const blur2 = (a, k, rx, ry) => { const o = blur(a, k, k, rx); if (Math.abs(rx - ry) < .5) return o; return turn([blur(turn([a], k, k)[0], k, k, ry)], k, k)[0]; };
  const lerp = (a, k, w, h) => { const X = new Int32Array(w), T = new Float32Array(w); for (let x = 0; x < w; x++) { const u = Math.max(0, Math.min(k - 1.001, (x + .5) * k / w - .5)); X[x] = u | 0; T[x] = u - X[x]; } return (y, x0, x1, to) => { const v = Math.max(0, Math.min(k - 1.001, (y + .5) * k / h - .5)), j = v | 0, g = v - j, p = j * k, q = p + k; for (let x = x0; x < x1; x++) { const i = X[x], f = T[x]; to[x - x0] = (a[p + i] * (1 - f) + a[p + i + 1] * f) * (1 - g) + (a[q + i] * (1 - f) + a[q + i + 1] * f) * g; } }; };      // one row of it at full width
  const rgba = l => { const n = l[0].length, o = new Float32Array(n * 4); l.forEach((a, c) => { for (let i = 0; i < n; i++) o[i * 4 + c] = a[i]; }); return o; };
  function delight(c, M, big) {                                // even out the light: brightness almost fully, tint by half, then pull burnt spots back
    const k = TINY, S = c.map(a => tiny(a, M, M)), mean3 = S.map(a => a.reduce((x, y) => x + y) / a.length), l = blur(lum(S), k, k, k * .08), mean = .2126 * mean3[0] + .7152 * mean3[1] + .0722 * mean3[2], row = new Float32Array(M);
    const gain = S.map((a, j) => blur(a, k, k, k * .08).map((v, i) => ((mean + .004) / (l[i] + .004)) ** .4 * ((mean3[j] + .004) / (v + .004)) ** .5)); c.forEach((a, j) => { const at = lerp(gain[j], k, M, M); for (let y = 0, i = 0; y < M; y++) { at(y, 0, M, row); for (let x = 0; x < M; x++, i++) a[i] *= row[x]; } });
    const T = lum(c), hot = pct(T, .97), mid = c.map(a => a.reduce((x, y) => x + y) / a.length / mean); if (big) Object.assign(big, { gain: rgba(gain), hot, mid }); for (let i = 0; i < T.length; i++) if (T[i] > hot) { const t = hot + (T[i] - hot) * .25, k = Math.min(1, (T[i] / hot - 1) * .6); for (let j = 0; j < 3; j++) c[j][i] = c[j][i] / T[i] * t * (1 - k) + mid[j] * t * k; }
  }
  function close(c, w, h, O, big) {                                 // c is w wide with O too many columns: fold them back along the least visible cut
    const n = w - O, g = Math.max(2, Math.round(O * .05)), e = new Float32Array(O * h), out = c.map(() => new Float32Array(n * h)); for (const a of c) for (let y = 0; y < h; y++) for (let x = 0; x < O; x++) e[y * O + x] += (Math.sqrt(a[y * w + x]) - Math.sqrt(a[y * w + n + x])) ** 2;
    const loop = h === n, run = s => { const d = new Float32Array(O * h).fill(1e9), f = new Int8Array(O * h); if (s < 0) for (let x = g; x < O - g; x++) d[x] = e[x]; else d[s] = e[s]; for (let y = 1; y < h; y++) for (let x = g; x < O - g; x++) { let b = 0, v = d[(y - 1) * O + x]; for (const k of [-1, 1]) if (d[(y - 1) * O + x + k] < v) { v = d[(y - 1) * O + x + k]; b = k; } d[y * O + x] = v + e[y * O + x]; f[y * O + x] = b; } let x = g, L = (h - 1) * O; if (s < 0) { for (let i = g + 1; i < O - g; i++) if (d[L + i] < d[L + x]) x = i; } else x = s; const v = d[L + x], p = new Int16Array(h); for (let y = h - 1; y >= 0; y--) { p[y] = x; x += f[y * O + x]; } return [v, p]; };
    let best = loop ? null : run(-1); if (loop) for (let s = g + 1; s < O - g - 1; s += Math.max(1, Math.round(O / 24))) { const r = run(s); if (!best || r[0] < best[0]) best = r; } if (big) (big.cuts = big.cuts || []).push({ path: Float32Array.from(best[1]) });
    const cut = new Float32Array(O * h); for (let y = 0; y < h; y++) for (let x = 0; x < O; x++) cut[y * O + x] = x >= best[1][y] ? 1 : 0; const soft = O > 60 ? blur(cut, O, h, 1) : cut;
    const k = TINY, lows = c.map(a => blur2(tiny(a, w, h), k, O * .07 * k / w, O * .07 * k / h)), at = lows.map(a => lerp(a, k, w, h)), l = lows.map(() => new Float32Array(O)), m = lows.map(() => new Float32Array(O)), fade = Float32Array.from({ length: O }, (_, x) => .5 - .5 * Math.cos(Math.PI * (x + .5) / O)); if (big) big.cuts.at(-1).lo = rgba(lows);
    for (let y = 0; y < h; y++) {
      at.forEach((f, j) => { f(y, 0, O, l[j]); f(y, n, w, m[j]); out[j].set(c[j].subarray(y * w + O, y * w + n), y * n + O); });
      for (let x = 0; x < O; x++) { const t = Math.max(0, Math.min(1, (Math.abs(fast(.2126 * l[0][x] + .7152 * l[1][x] + .0722 * l[2][x]) - fast(.2126 * m[0][x] + .7152 * m[1][x] + .0722 * m[2][x])) - .03) / .09)), u = t * t * (3 - 2 * t), s = soft[y * O + x], f = fade[x] * (1 - u) + s * u, i = y * w + x;      // light fades across the overlap, but a shape stops at the cut: faded, it would leave a smudge
        for (let j = 0; j < 3; j++) { const v = l[j][x] * f + m[j][x] * (1 - f) + (c[j][i] - l[j][x]) * s + (c[j][i + n] - m[j][x]) * (1 - s); out[j][y * n + x] = v < 0 ? 0 : v; } }
    }
    return out;
  }
  const turn = (c, w, h) => c.map(a => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + y] = a[y * w + x]; return o; });
  // ---- Detail the photo is too small to hold.
  function rs(a, n, m) {                                       // resize a square that repeats, cubic, without aliasing on the way down
    const k = n / m, s = Math.max(1, k), r = Math.ceil(2 * s), T = 2 * r, wt = new Float32Array(m * T), ix = new Int32Array(m * T), cub = t => (t = Math.abs(t)) < 1 ? (1.5 * t - 2.5) * t * t + 1 : t < 2 ? ((-.5 * t + 2.5) * t - 4) * t + 2 : 0;
    for (let i = 0; i < m; i++) { const c = (i + .5) * k - .5, f = Math.floor(c); let q = 0; for (let j = 0; j < T; j++) { const x = f - r + 1 + j; q += wt[i * T + j] = cub((x - c) / s); ix[i * T + j] = ((x % n) + n) % n; } for (let j = 0; j < T; j++) wt[i * T + j] /= q; }
    const t = new Float32Array(m * n), o = new Float32Array(m * m); for (let y = 0; y < n; y++) for (let i = 0; i < m; i++) { let v = 0; for (let j = i * T; j < i * T + T; j++) v += a[y * n + ix[j]] * wt[j]; t[y * m + i] = v; }
    for (let i = 0; i < m; i++) for (let j = i * T; j < i * T + T; j++) { const w = wt[j], b = ix[j] * m; if (w) for (let x = 0; x < m; x++) o[i * m + x] += t[b + x] * w; } return o;
  }
  const dev = a => { let s = 0, q = 0; for (const v of a) { s += v; q += v * v; } return Math.sqrt(Math.max(0, q / a.length - (s / a.length) ** 2)); }, luma = c => c[0].map((v, i) => .3 * v + .59 * c[1][i] + .11 * c[2][i]);
  // Everything the graphics card needs to make the material at any size, worked out once on at most 512 pixels. A natural surface looks alike at every scale: what the photo
  // cannot hold is the surface's own structure again, 4, 16 and 64 times smaller, as strong as the photo says it should be. c: encoded color, n wide (a multiple of 8), repeating.
  const Z = 512, half2 = (a, n) => { const h = n >> 1, o = new Float32Array(h * h); for (let y = 0; y < h; y++) for (let x = 0, p = y * 2 * n, i = y * h; x < h; x++, p += 2, i++) o[i] = (a[p] + a[p + 1] + a[p + n] + a[p + n + 1]) / 4; return o; };
  const octave = (L, n) => { const a = half2(L, n), b = half2(a, n >> 1), up = rs(b, n >> 2, n >> 1), lo = rs(a, n >> 1, n), s1 = dev(L.map((v, i) => v - lo[i])), s2 = dev(a.map((v, i) => v - up[i])); return s2 / (s1 + 1e-5); }, soft = (L, n) => Math.max(0, Math.min(1.1, .8 * octave(L, n) - 1));      // lens and jpeg weaken the last octave: how much to bring it back
  // ---- Height: brightness is paint and shading, and shading is read as slope.
  const COS = Float64Array.from({ length: Z / 2 }, (_, i) => Math.cos(2 * Math.PI * i / Z)), SIN = COS.map((_, i) => Math.sin(2 * Math.PI * i / Z)), ramp = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  function waves(a, b) {                                       // Fourier transform of a + ib, Z wide: a sum of waves always repeats. Backwards: swap a and b going in and coming out, divide by Z * Z
    const x = new Float64Array(Z), y = new Float64Array(Z), at = Uint16Array.from({ length: Z }, (_, i) => { let r = 0; for (let k = 1; k < Z; k *= 2, i >>= 1) r = r * 2 + (i & 1); return r; });
    for (let k = 0; k < 2; k++) {                              // the rows, written as columns, twice
      const A = new Float32Array(Z * Z), B = new Float32Array(Z * Z);
      for (let r = 0; r < Z; r++) {
        for (let i = 0, o = r * Z; i < Z; i++) { x[i] = a[o + at[i]]; y[i] = b[o + at[i]]; }
        for (let s = 1, t = Z / 2; s < Z; s *= 2, t /= 2) for (let j = 0; j < s; j++) { const c = COS[j * t], d = SIN[j * t]; for (let i = j; i < Z; i += 2 * s) { const p = i + s, u = x[p] * c + y[p] * d, v = y[p] * c - x[p] * d; x[p] = x[i] - u; y[p] = y[i] - v; x[i] += u; y[i] += v; } }
        for (let i = 0; i < Z; i++) { A[i * Z + r] = x[i]; B[i * Z + r] = y[i]; }
      }
      a = A; b = B;
    }
    return [a, b];
  }
  // Two questions to the log brightness q, h wide. Where is the light? Behind a deep shadow, away from the light, comes a lit side; before a bright side, toward the light, comes the dark. x and y point to the light, sure says how well 64 squares agree.
  // Is the bright part a thin net around dark pieces, like mortar? Then bright is low. net: count the pieces and the holes above four levels, against what noise of the same grain gives.
  const LEVEL = [-1, -.5, .5, 1], WORTH = Float64Array.from({ length: 16 }, (_, k) => LEVEL.reduce((s, t, j) => s + (k >> j & 1) / (Math.abs(t) * Math.exp(-t * t / 2)), 0));
  function light(q, h) {
    const even = (a, l) => { const z = a.map((v, i) => v - l[i]), s = dev(z) + 1e-6; for (let i = 0; i < z.length; i++) z[i] /= s; return z; };
    const n = h * h, z = even(q, blur(q, h, h, 18, true)), D = blur(z.map(v => v < -1.5 ? -v - 1.5 : 0), h, h, 4, true), F = blur(z.map(v => v > 1 ? v - 1 : 0), h, h, 4, true), B = new Float64Array(128); let x = 0, y = 0, e = 1e-12, net = 0, all = 1e-12, fx = 0, fy = 0;
    for (let j = 0; j < h; j++) { const o = j * h, u = (j + h - 1) % h * h, d = (j + 1) % h * h; for (let i = 0; i < h; i++) { const k = (j * 8 / h | 0) * 16 + (i * 8 / h | 0) * 2, l = o + (i ? i - 1 : h - 1), r = o + (i + 1 < h ? i + 1 : 0), a = D[r] - D[l], b = D[d + i] - D[u + i], v = z[o + i]; B[k] += v * a; B[k + 1] += v * b; all += a * a + b * b; fx += v * (F[r] - F[l]); fy += v * (F[d + i] - F[u + i]); } }
    for (let k = 0; k < 128; k += 2) { x += B[k]; y += B[k + 1]; e += B[k] ** 2 + B[k + 1] ** 2; } const l = Math.hypot(x, y) + 1e-12;
    for (let s = 0; s < 3; s++) {                              // three sizes of pieces
      const n = h * h, z = even(blur(q, h, h, 1, true), blur(q, h, h, 9, true)), T = new Uint8Array(n); let g = 1e-9, m = 0, c = 0; for (let i = 0; i < n; i++) { const v = z[i]; T[i] = (v > -1) + 2 * (v > -.5) + 4 * (v > .5) + 8 * (v > 1); m += v * v * v; }
      for (let j = 0; j < h; j++) { const o = j * h, d = (j + 1) % h * h; for (let i = 0; i < h; i++) { const r = i + 1 < h ? i + 1 : 0, v = z[o + i], t = T[o + i], a = t & T[o + r], b = t & T[d + i]; g += (z[o + r] - v) ** 2 + (z[d + i] - v) ** 2; c += WORTH[t] - WORTH[a] - WORTH[b] + WORTH[a & b & T[d + r]]; } }      // corners - sides + squares = pieces - holes
      net -= Math.max(0, m / n) * c / g * 2 * (2 * Math.PI) ** 1.5; q = half2(q, h); h /= 2;
    }
    return { x: x / l, y: y / l, sure: l / Math.sqrt(e) * ramp(l / Math.sqrt(n * all), .01, .03) * ramp((x * fx + y * fy) / l / (Math.hypot(fx, fy) + 1e-12), 0, .7), net };     // in a regular pattern all squares agree about nothing: the light must also be strong. And shadows (D) and bright sides (F) must tell the same: they do not when a pale thing throws its shadow on a dark ground
  }
  // ---- Joints. A wall, a floor of slabs or boards is pieces with thin lines between them, light or dark. Nothing in one place says which: every color, side and width is tried, and the lines that cut the whole tile into many pieces are the joints.
  const least = (a, h, r) => {                                  // the lowest value of the square around every place, repeating
    const q = 2 * r + 1, L = Math.ceil((h + 2 * r) / q) * q, at = Int32Array.from({ length: L }, (_, i) => (i - r + h) % h), b = new Float32Array(L), p = new Float32Array(L), s = new Float32Array(L + 1); let o;
    for (let k = 0; k < 2; k++, a = o) { o = new Float32Array(h * h); for (let y = 0; y < h; y++) { const e = y * h; for (let i = 0; i < L; i++) { b[i] = a[e + at[i]]; p[i] = i % q ? Math.min(p[i - 1], b[i]) : b[i]; } for (let i = L; i--;) s[i] = (i + 1) % q ? Math.min(s[i + 1], b[i]) : b[i]; for (let x = 0; x < h; x++) o[x * h + y] = Math.min(s[x], p[x + 2 * r]); } } return a;
  };
  const thin = (a, h, r, way) => { const s = way > 0 ? a : a.map(v => -v), l = least(least(s, h, r).map(v => -v), h, r); return s.map((v, i) => v + l[i]); };      // what stands out and is less than 2 r + 1 wide
  const wider = (M, h, k = 1) => { while (k--) { const o = M.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const i = y * h + x; if (M[i]) o[y * h + (x + 1) % h] = o[y * h + (x + h - 1) % h] = o[(y + 1) % h * h + x] = o[(y + h - 1) % h * h + x] = 1; } M = o; } return M; };
  function parts(M, h, on = 0) {                                // the places where M is on, in pieces that go on across the edges: at says which one, area how big
    const n = h * h, at = new Int32Array(n), area = new Int32Array(n), root = i => { while (at[i] !== i) i = at[i] = at[at[i]]; return i; }, join = (a, b) => { a = root(a); b = root(b); if (a < b) at[b] = a; else at[a] = b; }; for (let i = 0; i < n; i++) at[i] = M[i] === on ? i : -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const i = y * h + x, r = y * h + (x + 1) % h, d = (y + 1) % h * h + x; if (at[i] < 0) continue; if (at[r] >= 0) join(i, r); if (at[d] >= 0) join(i, d); } for (let i = 0; i < n; i++) if (at[i] >= 0) area[at[i] = root(i)]++; return { at, area };
  }
  const ENOUGH = 2.6, SURE = 6;                                         // of 208 scans of ground, rock, sand and leaves, two reach it, both gravel. Walls start at 2.7
  function cuts(W, h, th, fat) {                               // how many pieces of like size these lines make, and how much of the tile is pieces
    const n = h * h; let M = new Uint8Array(n), m = 0, all = 0, sq = 0; for (let i = 0; i < n; i++) if (W[i] > th) M[i] = 1; if (fat) M = wider(M, h); for (let i = 0; i < n; i++) m += M[i]; if (m < .03 * n || m > .55 * n) return 0;
    const { area } = parts(M, h), few = n * 2e-4; for (let i = 0; i < n; i++) if (area[i] > few) { all += area[i]; sq += area[i] ** 2; } return all * all / (sq + 1) * all / n * Math.max(0, Math.min(1, (all / n - .48) / .1)) * Math.min(1, (1.35 - 1.35 * m / n) ** 3);
  }
  const both = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / a.length; };
  const mild = a => { for (let k = 0; k < 2; k++) { const o = new Float32Array(Z * Z); for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) o[x * Z + y] = (a[y * Z + (x + Z - 1) % Z] + 2 * a[y * Z + x] + a[y * Z + (x + 1) % Z]) / 4; a = o; } return a; };
  const along = (D, w, far) => { const t = D[0].map((v, i) => v * w[0] + D[1][i] * w[1] + D[2][i] * w[2]), l = wide(t.map(v => v * v), Z, Z, far, true); return t.map((v, i) => v / (Math.sqrt(Math.max(0, l[i])) + .03)); };      // one mix of the three colors, as strong everywhere
  function axes(C) {                                            // the three ways in which its colors differ most: the axes of a symmetric 3 by 3 table
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let k = 0; k < 9; k++) {
      const p = k % 3 === 2 ? 1 : 0, q = k % 3 ? 2 : 1, t = Math.atan2(2 * C[p][q], C[q][q] - C[p][p]) / 2, u = Math.cos(t), v = Math.sin(t); for (const c of C) [c[p], c[q]] = [u * c[p] - v * c[q], v * c[p] + u * c[q]];
      for (const T of [C, V]) for (let i = 0; i < 3; i++) [T[p][i], T[q][i]] = [u * T[p][i] - v * T[q][i], v * T[p][i] + u * T[q][i]];
    } return V;
  }
  function joints(c, g) {                                       // c: the logarithm of the three colors, g: of the brightness, 512 wide. null, or S: what is left for the shape of the pieces, J: how much of a joint every place is
    const n = Z * Z; let best = { score: 0, r: 0 }; for (const [far, sizes, k0] of [[24, [3, 6, 12], 2], [70, [16, 28], 4]]) {      // thin joints first, then the wide ones of big stones. The narrowest that do: wider ones take the stains with them
      const D = c.map(a => { const l = wide(a, Z, Z, far, true); return mild(a).map((v, i) => v - l[i]); });
      for (const w of axes(D.map(a => D.map(b => both(a, b))))) { const t = along(D, w, far * 1.5), small = k0 < 4 ? half2(t, Z) : half2(half2(t, Z), Z / 2);
        for (const r of sizes) for (const way of [1, -1]) { const k = r < 5 ? 1 : k0, h = Z / k, W = thin(k < 2 ? t : small, h, r / k, way); for (const th of [.8, 1.2, 1.7]) { const score = cuts(W, h, th, k < 2); if (score > best.score * 1.25 ** Math.sign(r - best.r)) best = { score, t, r, way, th }; } } }
      if (best.score > 12) break;
    }
    if (best.score < ENOUGH) return null; const { t, r, way, th } = best; let M = thin(t, Z, r, way).map(v => ramp(v, th * .7, th * 1.3)); const { at: a1, area: b1 } = parts(Uint8Array.from(M, v => v > .5 ? 1 : 0), Z, 1), keep = blur(M.map((v, i) => a1[i] >= 0 && b1[a1[i]] > 14 * r ? 1 : 0), Z, Z, 1, true); M = M.map((v, i) => v * Math.min(1, keep[i] * 1.6));      // a speck on a piece is no joint
    let on = 1e-9, a = 0, b = 0; for (let i = 0; i < n; i++) { on += M[i]; a += M[i] * g[i]; b += (1 - M[i]) * g[i]; } if (on > n / 2 || a / on < b / (n - on) - .1 && best.score < SURE) return null;      // more joint than piece is no wall. And dark joints are already low without this: it must be very sure to do better
    const { at, area } = parts(wider(Uint8Array.from(M, v => v > .3 ? 1 : 0), Z, Math.max(1, Math.round(r / 4))), Z), sum = new Float64Array(n); for (let i = 0; i < n; i++) if (at[i] >= 0) sum[at[i]] += g[i]; let w = Float32Array.from(at, i => i >= 0 && area[i] > 40 ? 1 : 0), T = w.map((v, i) => v ? sum[at[i]] / area[at[i]] : 0);
    for (const k of [1, 2, 4, 8, 16]) { const q = blur(w, Z, Z, k, true), u = blur(T.map((v, i) => v * w[i]), Z, Z, k, true); for (let i = 0; i < n; i++) if (!w[i] && q[i] > .02) { T[i] = u[i] / q[i]; w[i] = 1; } }      // every piece has its own color: it goes, up to the middle of the joints
    const m = T.reduce((a, b) => a + b) / n, soft = blur(M, Z, Z, Math.max(1, r * .3), true), near = blur(g, Z, Z, 5, true); return { S: g.map((v, i) => .35 * Math.tanh((v - T[i]) / .35) * (1 - M[i]) + .12 * (T[i] - m)), J: M.map((v, i) => Math.max(0, Math.min(1, .6 * v + .4 * soft[i] - .35 * v * Math.max(-.6, Math.min(.6, g[i] - near[i]))))) };      // mortar has a grain of its own
  }
  const lay = (H, J) => J ? H.map((v, i) => (.38 + .62 * v) * (1 - J[i]) + J[i] * (.12 + .12 * v)) : H;      // the height as the graphics card makes it with Joints at 100
  const NOW = 2;                                               // the engine. 1, before 28 December 2026: no joints, one strength for a kind. A material keeps the one that it was made with
  function* pack(c, n, kind, given, v = NOW) {                 // given: height, roughness and joints that are already there, 512 wide
    const K = KIND[kind] || KIND.stone, h = n >> 1, q8 = n >> 3, L = luma(c), a1 = c.map(a => half2(a, n)), a3 = a1.map(a => half2(half2(a, h), h >> 1)), B = a1.map((a, j) => { const u = rs(a3[j], q8, h); return a.map((v, i) => v - u[i]); }), crisp = soft(L, n); yield .1;       // B: the two octaves a photo holds well
    const L1 = luma(a1), a2 = half2(L1, h), a4 = half2(a2, h >> 1), u2 = rs(a2, h >> 1, h), u4 = rs(a4, q8, h >> 1), fall = Math.max(.72, Math.min(.92, dev(L1.map((v, i) => v - u2[i])) / (dev(a2.map((v, i) => v - u4[i])) + 1e-6)));      // how much weaker every next octave is
    const LB = luma(B), e = blur(LB.map(v => v * v), h, h, 2, true), med = pct(e, .5) + 1e-9, Q = blur(e.map(v => { const t = Math.max(0, Math.min(1, (v / med - 1.2) / 2)); return t * t * (3 - 2 * t); }), h, h, 1.6, true), at = dev(LB.map((v, i) => v * (1 - Q[i]))) + 1e-6, more = Math.sqrt(Math.max(0, (given ? 0 : K.grain) ** 2 - at * at)); let z = 7 + n; const rnd = () => (z = Math.imul(z, 1664525) + 1013904223 | 0, (z >>> 8) / 16777216);
    for (let i = 0; i < LB.length; i++) { const v = LB[i] / at / 1.7, k = (1 - .97 * Q[i]) * (Math.abs(v) < .05 ? 1 : Math.tanh(v) / v); for (const a of B) a[i] *= k; }                                                       // joints and outlines are not grain
    if (more) { const w = Float32Array.from(LB, () => rnd() + rnd() - 1), l = blur(w, h, h, 2, true), g = w.map((v, i) => v - l[i]), k = more / dev(g); for (const a of B) for (let i = 0; i < a.length; i++) a[i] += g[i] * k; }     // a very calm surface, sand or cloth, still has a grain
    const wd = blur(LB.map((v, i) => (v * (1 - .85 * Q[i])) ** 2), h, h, Math.max(3, h * .03), true), mid = wd.reduce((x, y) => x + y) / wd.length + 1e-9, LM = blur(L1, h, h, 2, true), av = L1.reduce((x, y) => x + y) / L1.length, D = new Float32Array(h * h * 4);
    for (let i = 0; i < wd.length; i++) { const o = i * 4; D[o] = B[0][i]; D[o + 1] = B[1][i]; D[o + 2] = B[2][i]; D[o + 3] = Math.max(.4, Math.min(1.5, Math.sqrt(wd[i] / mid))) * Math.max(.35, Math.min(1.25, Math.sqrt((LM[i] + .02) / (av + .02)))); } yield .4;      // calm places stay calm, dark places too
    // Color to height and roughness. Light shows the slope, not the height: a shape half as wide is about half as high.
    const n2 = Z * Z, logs = a => rs(a.map(v => LOG[v < 0 ? 0 : v > 1 ? 4096 : v * 4096 | 0]), n, Z), g = logs(L); let H, R, kh, kr, net = null, J = given && given.j, amt = 0, cav = new Float32Array(n2); yield .5;
    if (given) { const l = blur(g, Z, Z, 1, true), d = g.map((v, i) => v - l[i]), s = Math.max(.35, pct(d, .99) - pct(d, .01)); H = given.h.slice(); R = given.r.slice(); kh = .05 / s; kr = .06 / s; }
    else {
      const sun = /wood|plant|fabric|metal/.test(kind) ? { x: 0, y: 0, sure: 0, net: 0 } : light(half2(g, Z), Z / 2); net = v > 1 && !NONET.test(kind) ? joints(c.map(logs), g) : null; yield .6;      // slats, leaves, threads and wires lie on top of each other: bright is high there, and their shadows would fool the light
      ({ H, R, cav, kh, kr, J } = shape(g, net ? net.S : g, K, sun.net > .8 && !net ? -1 : 1, -.875, .65 * ramp(sun.sure, 2.4, 3.4), sun, net && net.J)); yield .8;
    }
    const rgb = new Float32Array(n * n * 4); for (let i = 0; i < n * n; i++) { rgb[i * 4] = c[0][i]; rgb[i * 4 + 1] = c[1][i]; rgb[i * 4 + 2] = c[2][i]; } if (!given) amt = steep(H, K, J, v > 1 && g);
    return { n, kind, v, rgb, D, ...maps(H, R, cav, g, J), crisp, fall, kh, kr, amt, net: J ? 1 : 0 };
  }
  const RISE = 0.883, GRAIN = 1.8, NONET = /plant|fabric|metal/, clip = a => a.map(v => v < 0 ? 0 : v > 1 ? 1 : v), fine = g => { const a = blur(g, Z, Z, 1, true), b = blur(g, Z, Z, 2, true); return dev(a.map((v, i) => v - b[i])); }, steep = (H, K, J, g) => Math.round(Math.max(g ? 2 : 5, Math.min(K.set.amt, Math.tan(K.steep / 57.3) * (g ? Math.max(J ? .45 : 0, Math.min(1.5, K.rise * fine(g) ** RISE)) : 1) / (slope(lay(clip(H), J && blur(J, Z, Z, 1, true))) + 1e-6) / .14 * 100)));      // relief from the slope a real surface of this kind has. g: the finest contrast of the photo says how rough this one is (118 scans: half as many came out twice too strong)
  function shape(g, S, K, P, E, ro, sun, J) {                       // height and roughness from a signal S, as strong as the brightness g. P: 1 dark is low, -1 bright is low. E: how much weaker a finer shape is. ro: how much of the shading is sun. J: the joints
    const n2 = Z * Z, m = Z / 2, cav = new Float32Array(n2), [near, far] = [1, 11].map(r => wide(g, Z, Z, r, true)), [r0, r1] = K.rough, own = E === -.875, U = .0625 ** (-.875 - E), [A, B] = waves(S, new Float32Array(n2));
    for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) {
      const i = y * Z + x, a = (x < m ? x : x - Z) / Z, b = (y < m ? y : y - Z) / Z, u = a * a + b * b, v = u * u, w = Math.sqrt(u); if (!i || x === m || y === m) { A[i] = B[i] = 0; continue; }
      const e = Math.sqrt(w), f = Math.sqrt(Math.sqrt(e)), s = ro ? ro * (a * sun.x + b * sun.y) / w : 0, k = .019 / n2 * v / (v + 7e-10) * (own ? f / w : w ** E * U) / (1 + s * s), p = A[i], t = B[i], c = k * (P * p - s * t), d = k * (P * t + s * p), z = 22.3 * v / (v + 8e-8) * e * Math.sqrt(e); A[i] = c - d * z; B[i] = d + c * z;      // the best guess when brightness = P * height * w + sun * slope. z: a second, sharper copy for the roughness
    }
    const [R, H] = waves(B, A); for (let i = 0; i < n2; i++) { R[i] *= R[i] < 0 ? -2 : -1; cav[i] = Math.max(0, far[i] - near[i] - .05); }      // hollows are rough, tops are worn
    const norm = (a, k) => { const q = new Float32Array(n2 / 7 + 1 | 0).map((_, i) => a[i * 7]).sort(), lo = q[374], hi = q[q.length - 375], s = k * Math.max(hi - lo, FLAT), m = (lo + hi) / 2; for (let i = 0; i < n2; i++) a[i] = (a[i] - m) / s; return s; }, sh = J ? 1 / ((x => { for (let i = 0; i < n2; i++) H[i] *= x; return x; })(GRAIN * dev(S) / (dev(H) + 1e-9))) : norm(H, 1.153), sr = norm(R, 1);      // from the lowest to the highest hundredth. A flat surface stays flat: its noise is not stretched into relief
    for (let i = 0; i < n2; i++) { const v = H[i], a = Math.abs(v); H[i] = .5 + (a < .35 ? v : Math.sign(v) * (.5 - .15 * Math.exp((.35 - a) / .15))); R[i] = r0 + (r1 - r0) * (.5 + R[i]); }      // soft ends: no flat patches where the height stops
    let q = P; if (S !== g) { const l = blur(g, Z, Z, 2, true), k = blur(S, Z, Z, 2, true); let x = 0, y = 1e-9; for (let i = 0; i < n2; i++) { const d = g[i] - l[i]; x += d * (S[i] - k[i]); y += d * d; } q *= Math.max(-1.5, Math.min(1.5, x / y * Math.min(2.5, 8 ** (E + .875)))); }      // the finest shapes come from the brightness of the photo, as far as this signal goes along with it
    return { H, R, cav, J, kh: .026 * q / sh, kr: -0.644 * q * (r1 - r0) / sr };      // kh, kr: what the filter does to shapes too small for this tile
  }
  function maps(H, R, cav, g, joints) {                          // as the graphics card wants them. data: height and its wide shapes, rows going up
    const n2 = Z * Z, flip = a => { const o = new Float32Array(n2); for (let y = 0; y < Z; y++) o.set(a.subarray((Z - 1 - y) * Z, (Z - y) * Z), y * Z); return o; }, f = flip(H), g4 = blur(clip(f), Z, Z, 4, true), g24 = wide(clip(f), Z, Z, 24, true), j = joints ? blur(flip(joints), Z, Z, 1, true) : null, data = new Float32Array(n2 * 4), low = new Float32Array(n2 * 4); let mean = 0;
    for (let i = 0; i < n2; i++) { const o = i * 4; data[o] = f[i]; data[o + 1] = g4[i]; data[o + 2] = g24[i]; data[o + 3] = j ? j[i] : 0; const r = R[i] < 0 ? 0 : R[i] > 1 ? 1 : R[i]; low[o] = g[i]; low[o + 1] = r; low[o + 2] = cav[i]; mean += r; }
    return { data, low, mean: mean / n2 };
  }
  // ---- One photo, several heights. A photo does not say how deep a thing is: it can be read in more than one way, and no figure of the photo tells which one is right (tried on 90 scanned surfaces: a choice made by the
  // program is no better than always the same reading). A look tells at once. So Regenerate shows other readings: in this order each one is most often right where those before it are wrong.
  const READS = { joints: ['joints', 1, -.875], dark: ['light', 1, -.875], color: ['color', 1, -.7], tint: ['tint', 1, -.7], fine: ['fine', 1, 0], clean: ['clean', 1, -.7], stones: ['round', -1, -.7], bright: ['light', -1, -.875], cracks: ['cracks', 1, -.7], bumps: ['round', 1, -.7], broad: ['light', 1, -1.4] };
  function signal(of, c, g) {                                  // c: the logarithm of the three colors, 512 wide
    const n = Z * Z, w = (a, r) => (r > 6 ? wide : blur)(a, Z, Z, r, true), make = f => Float32Array.from({ length: n }, (_, i) => f(i)); if (of === 'light') return g;
    if (of === 'color') return make(i => Math.max(c[0][i], c[1][i], c[2][i]) - Math.min(c[0][i], c[1][i], c[2][i])); if (of === 'tint') return make(i => c[1][i] - c[0][i]);
    if (of === 'fine') { const l = w(g, 24), s = w(make(i => (g[i] - l[i]) ** 2), 24); return make(i => (g[i] - l[i]) / (Math.sqrt(Math.max(0, s[i])) + .1)); }
    if (of === 'cracks') { const o = new Float32Array(n); for (const r of [3, 6, 12]) { const a = w(g, r / 3), b = w(g, r * 2); for (let i = 0; i < n; i++) o[i] += Math.min(0, a[i] - b[i]); } return o; }
    if (of === 'round') { const a = w(g, 1), b = w(g, 24), s = dev(make(i => a[i] - b[i])) + 1e-6, m = make(i => 1 / (1 + Math.exp((b[i] - a[i]) / s * 3))), o = new Float32Array(n); for (const r of [4, 8, 15]) { const q = w(m, r); for (let i = 0; i < n; i++) o[i] += q[i] * m[i]; } return o; }
    const x = make(i => c[0][i] - c[1][i]), y = make(i => c[2][i] - (c[0][i] + c[1][i]) / 2), [mx, my, mz] = [x, y, g].map(a => w(a, 60)), [xx, yy, xy, xz, yz] = [[x, x, mx, mx], [y, y, my, my], [x, y, mx, my], [x, g, mx, mz], [y, g, my, mz]].map(([a, b, p, q]) => w(make(i => (a[i] - p[i]) * (b[i] - q[i])), 60));      // clean: what color says about brightness around every place is paint or a stain, and goes
    return make(i => { const p = xx[i] + 1e-4, q = yy[i] + 1e-4, d = p * q - xy[i] ** 2; return g[i] - ((xz[i] * q - yz[i] * xy[i]) * (x[i] - mx[i]) + (yz[i] * p - xz[i] * xy[i]) * (y[i] - my[i])) / d; });
  }
  const print = H => { const l = wide(H, Z, Z, 24, true); let a = H.map((v, i) => v - l[i]); a = half2(half2(a, Z), Z / 2); const s = dev(a) + 1e-9, m = a.reduce((x, y) => x + y) / a.length; return a.map(v => (v - m) / s); }, alike = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / a.length; };
  // rgb, n wide: the tile of a material. now: the reading on the screen, '' for the first one. seen: those that were shown. want: exactly these. 'color+fine': the wide shapes of one and the fine ones of the other
  function* others({ rgb, n, kind, v = 1, now = '', seen = [], want, count = 3 }) {
    const K = KIND[kind] || KIND.stone, n2 = Z * Z, enc3 = [0, 1, 2].map(j => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rgb[i * 4 + j]; return a; }), at512 = a => rs(a.map(v => LOG[v < 0 ? 0 : v > 1 ? 4096 : v * 4096 | 0]), n, Z), g = at512(luma(enc3)), c = enc3.map(at512), all = Object.keys(READS), size = dev(g), out = [], had = []; let web; const lines = () => web === undefined ? web = NONET.test(kind) ? null : joints(c, g) : web; yield .15;
    const read = key => {
      const [a, b] = key.split('+'), [of, way, E] = READS[a], net = of === 'joints' ? lines() : null; if (of === 'joints' && !net || b === 'joints') return null; const goal = net ? dev(net.S) : size, raw = net ? net.S : signal(of, c, g); if (!want && of !== 'light' && !net && dev(blur(raw, Z, Z, 2, true)) < .05) return null; const fit = s => { if (s === g) return g; const k = goal / (dev(s) + 1e-9), m = s.reduce((x, y) => x + y) / n2; return s.map(v => (v - m) * k); }; let S = fit(raw), P = way, e = E;      // a grey surface says nothing with its colors
      if (b) { const [of2, way2, E2] = READS[b], T = fit(signal(of2, c, g)), l = blur(S, Z, Z, 6, true), t = blur(T, Z, Z, 6, true); S = S.map((v, i) => way * l[i] + way2 * (T[i] - t[i])); P = 1; e = (E + E2) / 2; } const J = net && net.J, r = shape(g, S, K, P, e, 0, null, J); return { key, ...r, print: print(lay(r.H, J)) };
    }, give = ({ key, H, R, cav, J, kh, kr }) => ({ key, ...maps(H, R, cav, g, J), kh, kr, amt: steep(H, K, J, v > 1 && g), net: J ? 1 : 0 });
    if (want) { for (const k of want) out.push(give(read(k))); return out; }
    const net = /wood|plant|fabric|metal/.test(kind) ? 0 : light(half2(g, Z), Z / 2).net, first = v > 1 && lines() ? 'joints' : net > .8 ? 'bright' : 'dark'; if (net > .3) all.splice(1, 0, all.splice(all.indexOf(first === 'dark' ? 'bright' : 'dark'), 1)[0]); had.push(read(now || first)); yield .3;
    const fresh = k => k !== now && k !== first && !seen.includes(k), base = now.split('+')[0] || first, list = [...all.filter(fresh), ...all.filter(k => k !== base).map(k => base + '+' + k).filter(fresh)];
    for (const key of list) { if (out.length === count) break; const r = read(key); if (!r || had.some(h => alike(h.print, r.print) > .92)) { seen.push(key); continue; } had.push(r); out.push(give(r)); yield .3 + .7 * out.length / count; }      // two that say the same are one
    return { list: out, seen, over: out.length < count };
  }
  const bytes = (c, m) => { const o = new Uint8ClampedArray(m * m * 4); for (let i = 0; i < m * m; i++) { o[i * 4] = c[0][i] * 255; o[i * 4 + 1] = c[1][i] * 255; o[i * 4 + 2] = c[2][i] * 255; o[i * 4 + 3] = 255; } return o; };      // clamped array: it rounds by itself
  const KIND = {                                               // starting settings; the user can change the kind before making the material
    stone: { name: 'Stone', grain: .014, rough: [.62, .9], rise: 8.35, steep: 28, set: { amt: 45, syn: 1, moss: 22, dust: 30, worn: 40, run: 25 } }, wood: { name: 'Wood', grain: .012, rough: [.45, .75], rise: 11.4, steep: 11, set: { amt: 20, syn: 1, moss: 0, dust: 25, worn: 30, run: 15 } }, plant: { name: 'Plants', grain: .012, rough: [.65, .92], rise: 7.54, steep: 28, set: { amt: 55, syn: 1, moss: 0, dust: 12, worn: 0, run: 0 } }, ground: { name: 'Ground', grain: .02, rough: [.8, .97], rise: 19, steep: 15, set: { amt: 30, syn: 1, moss: 12, dust: 25, worn: 20, run: 0 } },
    fabric: { name: 'Fabric', grain: .016, rough: [.8, .98], rise: 11.6, steep: 14, set: { amt: 18, syn: 1, moss: 0, dust: 15, worn: 15, run: 0 } }, metal: { name: 'Metal', grain: .004, rough: [.18, .45], rise: 33.9, steep: 4, set: { amt: 8, metal: 100, syn: 1, moss: 0, dust: 15, worn: 35, run: 20 } }, paint: { name: 'Paint', grain: .005, rough: [.35, .6], rise: 38.1, steep: 5, set: { amt: 8, syn: 1, moss: 0, dust: 25, worn: 30, run: 25 } }, wet: { name: 'Wet', grain: .004, rough: [.12, .45], rise: 21, steep: 9, set: { amt: 20, wet: 40, syn: 1, moss: 12, dust: 0, worn: 20, run: 0 } }
  };
  // A first idea of the kind. Smooth: paint, or water when it is blue and not light. The rest: thirteen numbers against a table learned on 90 labeled pictures (kind/table.py). On photos left out it is right 59 times in 100, simple rules 42: the user has the last word.
  const WHO = {      // mean, spread, then the weight of each number for every kind; the last weight stands alone
    mid: [49, .896, 6.37, 16.3, .912, .77, 1.84, .914, .283, .256, -.103, 1.99, .303],
    dev: [22.1, 13.1, 19.8, 18.5, .901, .854, .713, .962, .256, .256, 3.05, .79, .202],
    stone: [.205, .296, .0781, -.243, .00612, .194, .452, -.382, -.17, -.377, .124, -.0101, .0587, .903],
    wood: [-.114, .123, .176, .114, .486, .274, -.243, .0215, .655, .046, -.22, -.163, .0442, -.281],
    plant: [-.384, -.339, .584, -.116, .358, .0375, -.221, .655, -.364, .673, .0129, -.278, -.248, .0513],
    ground: [.167, .152, .0927, -.306, .0187, .0735, .182, -.088, -.144, .15, .00209, .243, .279, .118],
    fabric: [-.0875, -.00487, -.188, .451, -.13, .136, -.803, -.166, -.312, -.406, -.101, -.0422, .017, -.0517],
    metal: [-.0251, -.295, .0344, -.169, .0977, -.174, .0546, -.559, .508, -.0948, -.0696, -.0567, -.0443, -.136],
    paint: [.14, .274, -.0604, -.0961, -.338, -.0058, .232, .0729, .0903, -.185, -.0173, .0197, .0697, -.322],
    wet: [.0975, -.206, -.717, .364, -.5, -.535, .346, .445, -.264, .194, .269, .287, -.177, -.281]
  };
  const blurred = r => { const R = [.935, .73, .586, .488, .427, .388, .365, .352]; if (r >= R[0]) return .5; for (let i = 1; i < R.length; i++) if (r >= R[i]) return (i + (R[i - 1] - r) / (R[i - 1] - R[i])) / 2; return 4; };      // how blurred a photo is, in half pixels, from its finest octave against the next: measured on photos blurred on purpose
  function guess(P, m) {
    const { sw, sh, L, F } = P; let n = 0, l = 0, a = 0, b = 0, t = 0, u = 0, ab = 0, ll = 0, tt = 0, xx = 0, yy = 0, xy = 0, X = 0, Y = 0, Z = 0, h2 = 0, h3 = 0, h4 = 0;
    for (let y = 4; y < sh - 4; y++) for (let x = 4 + (y & 1); x < sw - 4; x += 2) {
      const i = y * sw + x; if (!m[i]) continue; const Q = F[0][i] / .55, A = F[1][i] / 1.25, B = F[2][i] / 1.1, T = F[3][i] / 1.6, p = L[i + 1] - L[i - 1], q = L[i + sw] - L[i - sw], r = L[i + 4] - L[i - 4], s = L[i + 4 * sw] - L[i - 4 * sw], H = L[i] - (L[i - 2] + L[i + 2] + L[i - 2 * sw] + L[i + 2 * sw]) / 4;
      n++; l += Q; ll += Q * Q; a += A; b += B; ab += A * A + B * B; t += T; tt += T * T; u += F[4][i] / 1.3; xx += p * p; yy += q * q; xy += p * q; X += r * r; Y += s * s; Z += r * s; h2 += H * H; h3 += H ** 3; h4 += H ** 4;
    }
    if (n < 30) return 'stone'; l /= n; a /= n; b /= n; t /= n; h2 /= n; if (t < .5) { const hue = Math.atan2(b, a) * 180 / Math.PI; return Math.hypot(a, b) > 7 && l < 65 && (hue < -75 || hue > 160) ? 'wet' : 'paint'; } const e = 1e-6, dev = (s, m) => Math.sqrt(Math.max(0, s / n - m));
    // lightness, color, how strong; fine and medium contrast; how uneven lightness and color are; one direction, near and far; glints or cracks; how rare they are; how patchy the grain is
    const v = [l, a, b, Math.hypot(a, b), Math.log(t + .1), Math.log(u / n + .1), Math.log(dev(ll, l * l) + .5), Math.log(dev(ab, a * a + b * b) + .3), Math.hypot(xx - yy, 2 * xy) / (xx + yy + e), Math.hypot(X - Y, 2 * Z) / (X + Y + e), h3 / n / (h2 ** 1.5 + e), Math.log(h4 / n / (h2 * h2 + e) + 1), dev(tt, t * t) / (t + .1)].map((x, i) => Math.max(-3, Math.min(3, (x - WHO.mid[i]) / WHO.dev[i])));
    const say = Object.keys(KIND).map(k => [k, Math.exp(v.reduce((s, x, i) => s + x * WHO[k][i], WHO[k][13]))]), all = say.reduce((s, k) => s + k[1], 0); return say.filter(([k, p]) => k !== 'metal' || p > all / 2).sort((a, b) => b[1] - a[1])[0][0];      // metal looks wrong on anything else: only when it is likely
  }
  const slope = h => { let s = 0; for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) { const i = y * Z + x; s += (h[y * Z + (x + 1) % Z] - h[i]) ** 2 + (h[(y + 1) % Z * Z + x] - h[i]) ** 2; } return Math.sqrt(s / Z / Z) * Z * STEEP; };      // average rise over one tile, as a 1024 image would show it
  function* steps(P, q, kind, v) {                                // photo and square to a pack. More than 512 real pixels: the pack also says how to cut the photo itself, so the graphics card can do it again in full
    const turns = q.map((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / (Math.hypot(a[0] - p[0], a[1] - p[1]) * Math.hypot(b[0] - a[0], b[1] - a[1])); }); if (!(turns.every(t => t > .05) || turns.every(t => t < -.05))) throw Error('corners');      // crossed, dented or flat: no square can be made of it
    const side = Math.max(...q.map((p, i) => Math.hypot(p[0] - q[(i + 1) % 4][0], p[1] - q[(i + 1) % 4][1]))), real = Math.round(side / (1 + LAP)), n = Math.max(64, Math.min(N, real) & ~7), M = Math.round(n * (1 + LAP)), O = M - n, big = { M, n, O, side, small: real <= N * 1.1 };
    const a = flatten(P, q, M); let r; while (!(r = a.next()).done) yield r.value * .3; let { c } = r.value; if (big) big.map = r.value.map; delight(c, M, big); yield .4; c = close(c, M, M, O, big); c = turn(c, n, M); yield .5; c = close(c, M, n, O, big); c = turn(c, n, n); yield .6;
    const mean = lum(c).reduce((a, b) => a + b) / n / n, lift = Math.max(1, Math.min(3, .035 / (mean + 1e-4))); c = c.map(a => a.map(v => fast(v * lift))); if (big) big.lift = lift;                                        // a surface in the dark is not a black surface
    const g = pack(c, n, kind, null, v); while (!(r = g.next()).done) yield .6 + r.value * .4; const o = r.value; o.calm = lift > 1.2 ? .012 * Math.min(3, lift) : 0;                                                                        // and its color noise goes
    if (big) { const k = Math.min(512, P.w & ~7, P.h & ~7), cx = q.reduce((t, p) => t + p[0], 0) / 4, cy = q.reduce((t, p) => t + p[1], 0) / 4, x0 = Math.max(0, Math.min(P.w - k, cx - k / 2 | 0)), y0 = Math.max(0, Math.min(P.h - k, cy - k / 2 | 0)), t = new Float32Array(k * k); for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const p = ((y + y0) * P.w + x + x0) * 4; t[y * k + x] = (.3 * P.px[p] + .59 * P.px[p + 1] + .11 * P.px[p + 2]) / 255; } big.crisp = soft(t, k); big.blur = blurred(1 / octave(t, k)); o.big = big; }
    return Object.assign(o, { side: Math.round(side), real: Math.min(real, Math.round(side)) });
  }
  function* given(m) { let r; const g = pack([0, 1, 2].map(j => { const a = new Float32Array(m.n * m.n); for (let i = 0; i < a.length; i++) a[i] = m.rgb[i * 4 + j] / 255; return a; }), m.n, '', m); while (!(r = g.next()).done) yield r.value; return r.value; }      // a sample that has its maps
  const now = g => { let r; do r = g.next(); while (!r.done); return r.value; }, make = (...a) => now(steps(...a));      // all at once, for the tests
  function peek(P, q, M, t) { const W = Math.round(M * (1 + LAP)), O = W - M; let { c, side } = now(flatten(P, q, W, 2)); if (t) { const p = bytes(c.map(a => a.map(enc)), W); dye(p, t); c = [0, 1, 2].map(j => Float32Array.from({ length: W * W }, (_, i) => LIN[p[i * 4 + j]])); } delight(c, W); c = turn(close(c, W, W, O), M, W); c = turn(close(c, W, M, O), M, M); return { rgb: bytes(c.map(a => a.map(enc)), M), side: Math.round(side) }; }
  function seam(a, w, h) {                                     // test figure: jump across the edges against the usual jump inside; 1 is perfect
    let e = 0, i = 0; for (let y = 0; y < h; y++) { e += Math.abs(a[y * w] - a[y * w + w - 1]); for (let x = 1; x < w; x++) i += Math.abs(a[y * w + x] - a[y * w + x - 1]) / (w - 1); } let f = 0, j = 0; for (let x = 0; x < w; x++) { f += Math.abs(a[x] - a[(h - 1) * w + x]); for (let y = 1; y < h; y++) j += Math.abs(a[y * w + x] - a[(y - 1) * w + x]) / (h - 1); } return [e / i, f / j];
  }
  const CUT = { N, rs, KIND, steps, given, now, others, READS, outline, peek, open, cost, levels, reach, select, lasso, square, guess, make, seam };
  // Settings of the photo itself, each from -100 to 100: one curve for each channel, then the saturation. The page shows them with the same curves in a filter, so what is seen is what is used.
  function tone(t) {
    if (!t || !Object.values(t).some(v => v)) return null; const v = k => (t[k] || 0) / 100, a = v('temp') / 2, g = [2 ** a, 2 ** (-v('tint') / 2), 2 ** -a], all = 2 ** (2 * v('ex')) / (.2126 * g[0] + .7152 * g[1] + .0722 * g[2]), lo = v('lo') * (v('lo') > 0 ? 2.2 : .9), hi = v('hi') * (v('hi') < 0 ? 2.2 : .9);
    return { sat: 1 + v('sat'), curves: g.map(k => Float32Array.from(LIN, x => { x = enc(x * k * all); x -= v('con') * .9 * Math.sin(2 * Math.PI * x) / 2 / Math.PI; return x + lo * x * (1 - x) ** 3 + hi * (1 - x) * x ** 3; })) };      // all of them only rise: no color ever turns around
  }
  function dye(px, { sat, curves: [R, G, B] }) { for (let i = 0; i < px.length; i += 4) { const r = R[px[i]], g = G[px[i + 1]], b = B[px[i + 2]], l = (.213 * r + .715 * g + .072 * b) * (1 - sat); px[i] = (l + r * sat) * 255; px[i + 1] = (l + g * sat) * 255; px[i + 2] = (l + b * sat) * 255; } }
  let fix = null; const tune = t => { fix = tone(t); };
  function auto() {                                            // the light of the whole photo becomes white, and its middle tone gets a usual brightness
    const { px } = mine, n = px.length / 4, s = Math.max(1, n / 6e4 | 0) | 1, m = [0, 0, 0], l = []; for (let i = 0; i < n; i += s) { const p = i * 4; if (Math.max(px[p], px[p + 1], px[p + 2]) > 250) continue; for (let j = 0; j < 3; j++) m[j] += LIN[px[p + j]] ** 5; l.push(.2126 * LIN[px[p]] + .7152 * LIN[px[p + 1]] + .0722 * LIN[px[p + 2]]); } if (l.length < 50) return {};
    const [r, g, b] = m.map(v => Math.log2(v + 1e-12) / 5), c = v => Math.max(-100, Math.min(100, Math.round(v * 100))) || 0; l.sort((a, b) => a - b); const at = p => Math.log2(l[p * (l.length - 1) | 0] + 1e-4); return { temp: c((b - r) * .8), tint: c((g - (r + b) / 2) * 1.6), ex: c(Math.max(-1.5, Math.min(1.5, Math.log2(.18) - at(.5), at(.98) < 0 ? -at(.98) + .1 : 0)) * .5 * .7) };
  }
  const only = (P, q) => {                                     // the part of the photo a square needs, and the square inside it
    const at = i => q.map(p => p[i]), x0 = Math.max(0, Math.floor(Math.min(...at(0))) - 3), y0 = Math.max(0, Math.floor(Math.min(...at(1))) - 3), x1 = Math.min(P.w, Math.ceil(Math.max(...at(0))) + 3), y1 = Math.min(P.h, Math.ceil(Math.max(...at(1))) + 3), w = x1 - x0, h = y1 - y0, px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) px.set(P.px.subarray(((y + y0) * P.w + x0) * 4, ((y + y0) * P.w + x1) * 4), y * w * 4); if (fix) dye(px, fix); return [{ px, w, h }, q.map(p => [p[0] - x0, p[1] - y0])];
  };
  // ---- The open photo stays here, beside the page: a click sends a point; a square, an outline and a small tile come back.
  let mine = null, held = null; const far = new Map(), from = (x, y, P = mine) => { const k = x + ' ' + y; if (!far.has(k)) far.set(k, cost(P, x, y)); return far.get(k); };
  async function photo(src) {                                  // a file or an image already read. First what the screen needs: its size and a copy
    const b = src instanceof ImageBitmap ? src : await createImageBitmap(src, { imageOrientation: 'from-image' }), k = Math.min(1, 6000 / Math.max(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k), f = Math.min(1, 6000 / Math.max(w, h)); if (Math.min(w, h) < 64) throw Error('small');
    const mm = src instanceof Blob ? PLANE.lens(await src.slice(0, 262144).arrayBuffer()) : 0; held = { b, w, h, lens: mm >= 10 && mm <= 200 ? mm / 36 * Math.max(w, h) : 0 }; fix = null; return { w, h, view: await createImageBitmap(b, { resizeWidth: Math.round(w * f), resizeHeight: Math.round(h * f), resizeQuality: 'medium' }) };
  }
  function study() {                                           // then what a click needs. All its pixels stay: they go into the material
    if (!held) return; const { b, w, h, lens } = held, x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, w, h); b.close(); held = null; far.clear(); const px = x.getImageData(0, 0, w, h).data; x.canvas.width = x.canvas.height = 1; mine = open(px, w, h); mine.lens = lens;
  }
  function region(P, { seeds, drawn, limit, way }) {           // the area for these clicks. No limit: the best one. way: the next natural border, inwards or outwards
    const s = seeds.map(([x, y, d]) => [x, y, d, from(x, y, P)]), one = s.find(q => q[2] > 0); if (one) for (const q of s) if (q[2] > 0 && q !== one) { const z = reach(P, one[3]) / reach(P, q[3]); q[3] = q[3].map(v => v * z); q.push(z); }      // every added click starts at its own best border
    if (way) { const l = one ? levels(P, one[3]).map(q => q[0]).filter(t => way > 0 ? t > limit + .2 : t < limit - .2) : []; if (!l.length) return { stop: way }; limit = way > 0 ? Math.min(...l) : Math.max(...l); } else if (limit == null) limit = one ? reach(P, one[3]) : 10;
    const m = select(P, s, limit, drawn && lasso(P, drawn)), area = m.reduce((t, v) => t + v, 0) / m.length; return area ? { m, area, limit, s: drawn || !one ? null : s } : { empty: true };
  }
  function scout(P = mine) {                                   // looks at the lines of the whole photo, once
    if (!P || P.eye) return; const q = Math.max(1, Math.round(Math.max(P.w, P.h) / 1600)), w = P.w / q | 0, h = P.h / q | 0, L = new Float32Array(w * h), { px } = P; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let j = 0; j < q; j++) for (let i = 0, p = ((y * q + j) * P.w + x * q) * 4; i < q; i++, p += 4) v += .3 * px[p] + .59 * px[p + 1] + .11 * px[p + 2]; L[y * w + x] = v / q / q; }
    P.eye = { ...PLANE.scout(L, w, h, (P.lens || .8 * Math.max(P.w, P.h)) / q), q };
  }
  function lean(P, w) {                                        // the square again, laid flat on the surface: where it faces is found from its grain and its lines. null: straight on is as good
    const { m, s, limit } = region(P, w); if (!m) return null; scout(P); const { eye } = P, { q } = eye, sure = trust(P, (s || []).filter(p => p[2] > 0), limit), inside = (x, y) => { const i = Math.min(P.sh - 1, y * q * P.k | 0) * P.sw + Math.min(P.sw - 1, x * q * P.k | 0); return m[i] && sure[P.lab[i]] > .5; };
    let at = s && [s[0][0] / q, s[0][1] / q]; if (!at) { let x = 0, y = 0, n = 0; for (let j = 0; j < P.sh; j += 4) for (let i = 0; i < P.sw; i += 4) if (m[j * P.sw + i]) { x += i; y += j; n++; } at = [x / n / P.k / q, y / n / P.k / q]; }
    const r = PLANE.face(eye, inside, at); if (!r || r.straight) return null; const G = sheet(P, m, { ...r, f: eye.f * q }), quad = G && square(P, m, s, limit, G); return quad && PLANE.flat(quad) ? { quad, way: r } : null;
  }
  function four(P, pts) {                                      // four corners of something flat with right angles, set by hand: the biggest true square in the middle of it
    const q = PLANE.order(pts); if (!PLANE.flat(q)) return null; const c = PLANE.snug(P, q).q, r = PLANE.shape(c, P.w, P.h, P.lens); return { drawn: c, quad: Math.abs(r - 1) < .06 ? c : PLANE.within(c, r, r > 1 ? [(r - 1) / 2, 0, 1] : [0, (1 - r) / 2, r]), shape: r };
  }
  function click(w) {
    const P = mine, by = w.four && four(P, w.four); if (w.four && !by) return { bent: true }; const r = region(P, by ? { ...w, drawn: by.drawn } : w); if (!r.m) return r; const { m, area, limit, s } = r, quad = by ? by.quad : square(P, m, s, limit); return { ...(by && { drawn: by.drawn }), limit, area, quad, edge: outline(P, m), kind: guess(P, m), tile: quad && peek(P, quad, 136, fix).rgb };
  }
  function aim(w) { const r = lean(mine, w); return r && { quad: r.quad, tile: peek(mine, r.quad, 136, fix).rgb }; }
  const look = (q, M) => peek(mine, q, M, fix).rgb, shut = () => { mine = held = null; far.clear(); };
  function* take(q, kind) { const [P, c] = only(mine, q), g = steps(P, c, kind); let r; while (!(r = g.next()).done) yield r.value; if (r.value.big) r.value.big.photo = P; return r.value; }      // the material; with the pixels of its square when the graphics card needs them
  // For the disk: the pixels of a square leave as they are, and make the same material again when they come back.
  const crop = q => { const [p, quad] = only(mine, q); return { ...p, quad }; };
  async function again(file, q, kind, v) {
    const b = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), x = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); const P = { px: x.getImageData(0, 0, b.width, b.height).data, w: b.width, h: b.height }; b.close();
    const o = now(steps(P, q, kind, v)); if (o.big) o.big.photo = P; return o;
  }
  const plain = () => { const n = 512, f = v => new Float32Array(n * n).fill(v); return now(given({ rgb: new Uint8Array(n * n * 4).fill(150), h: f(.55), r: f(.5), j: f(0), n })); };      // grey clay: what the 3D view shows before the first material
  // The samples come as two sheets of 512 pixel squares, four in a row: color, then height, roughness and joints.
  let deck = null; async function deal(...files) { deck = await Promise.all(files.map(f => f instanceof ImageBitmap ? f : createImageBitmap(f))); }
  function* sample(k) {
    const n = 512, [c, d] = deck.map(b => { const x = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true }); x.drawImage(b, -(k % 4) * n, -(k >> 2) * n); return x.getImageData(0, 0, n, n).data; }), of = o => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + o] / 255; return a; }; return yield* given({ rgb: c, h: of(0), r: of(1), j: of(2), n });
  }
  let side = null, count = 0; const jobs = new Map(), hand = v => { const s = new Set(), go = o => { if (!o || typeof o !== 'object') return; if (ArrayBuffer.isView(o)) s.add(o.buffer); else if (o instanceof ImageBitmap) s.add(o); else Object.values(o).forEach(go); }; go(v); return [...s]; };      // handed over instead of copied
  async function work({ id, name, args }) {                    // in the worker, one job after the other
    try { let v = CUT[name](...args); if (v && v.next) { let r, t = performance.now(); while (!(r = v.next()).done) if (performance.now() - t > 90) { t = performance.now(); postMessage({ id, at: r.value }); } v = r.value; } v = await v; postMessage({ id, v }, hand(v)); } catch (e) { postMessage({ id, bad: String(e) }); }
  }
  function run(name, args, tell = () => {}) {                  // any of these without freezing the page; on the page itself, in small steps, where a worker is not allowed
    const here = async () => { const v = CUT[name](...args); if (!v || !v.next) return v; let r, t = performance.now(); while (!(r = v.next()).done) if (performance.now() - t > 40) { tell(r.value); await new Promise(f => setTimeout(f)); t = performance.now(); } return r.value; };
    const lost = () => { side = 0; for (const [id, j] of jobs) { jobs.delete(id); j.here().then(j.ok, j.no); } };
    if (side === null) try { side = new Worker(URL.createObjectURL(new Blob(['(' + relief + ')(self); let turn; onmessage = e => { turn = Promise.resolve(turn).then(() => CUT.work(e.data)); }'], { type: 'text/javascript' }))); side.onerror = e => { e.preventDefault?.(); lost(); }; side.onmessage = e => { const { id, at, v, bad } = e.data, j = jobs.get(id); if (!j) return; if (at !== undefined) return j.tell(at); jobs.delete(id); bad ? j.no(Error(bad)) : j.ok(v); }; } catch { side = 0; }
    if (!side) return here(); return new Promise((ok, no) => { const id = ++count; jobs.set(id, { ok, no, tell, here }); side.postMessage({ id, name, args }); });
  }
  Object.assign(CUT, { run, hand, only, deal, sample, work, photo, study, click, look, take, shut, tone, dye, tune, auto, region, scout, lean, aim, four, PLANE, crop, again, plain });
  if (typeof module !== 'undefined' && module.exports) module.exports = CUT; else root.CUT = CUT;
})(typeof window !== 'undefined' ? window : globalThis);
