// The light of a real place from a file: a 360° panorama as Radiance (.hdr), OpenEXR (.exr), PNG or JPG. It is read line by line into 1024 x 512, and the sun is taken out of it, so that it throws a real shadow.
// Plain arrays only: no library, and node can test it.
(root => {
const light = function (root) {
  const W = 1024, H = 512, die = m => { throw Error(m); }, text = b => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; }, broken = () => die('This file is damaged, or it stops too early');
  const inflate = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

  // ---- Any size into 1024 x 512: each small pixel is the average of all it covers, so a sun of three pixels keeps its power
  function sheet(w, h) {
    if (!(w > 0 && h > 0)) broken();
    const sum = new Float32Array(W * H * 3), line = new Float32Array(W * 3), kx = W / w, ky = H / h, safe = v => v > 0 ? Math.min(v, 1e6) : 0;
    return { w, h, sum, odd: w / h < 1.9 || w / h > 2.1, row(y, x0, n, R, G, B, o = 0) {          // n values of line y, from x0 on
      if (y < 0 || y >= h) return; const from = Math.max(0, x0), to = Math.min(w, x0 + n); if (to <= from) return; const c0 = Math.floor(from * kx), c1 = Math.min(W, Math.ceil(to * kx)); line.fill(0, c0 * 3, c1 * 3);
      for (let x = from; x < to; x++) { const i = o + x - x0, r = safe(R[i]), g = safe(G[i]), b = safe(B[i]), z = (x + 1) * kx; for (let a = x * kx, c = Math.floor(a); a < z - 1e-9 && c < W; c++) { const e = Math.min(z, c + 1), k = e - a; a = e; line[c * 3] += r * k; line[c * 3 + 1] += g * k; line[c * 3 + 2] += b * k; } }
      const z = (y + 1) * ky; for (let a = y * ky, r = Math.floor(a); a < z - 1e-9 && r < H; r++) { const e = Math.min(z, r + 1), k = e - a; a = e; for (let i = c0 * 3, j = r * W * 3 + i, l = c1 * 3; i < l; i++, j++) sum[j] += line[i] * k; }
    } };
  }

  // ---- Radiance: three bytes of color and one exponent for all of them
  function hdr(b) {
    let p = 0; const word = () => { const e = b.indexOf(10, p); if (e < 0 || e - p > 4096) broken(); const s = text(b.subarray(p, e)).trim(); p = e + 1; return s; }; for (let l = word(); l; l = word()) if (/^FORMAT=/.test(l) && !/rgbe/.test(l)) die('Relief reads .hdr files in RGBE, and this one is ' + l.slice(7));
    const m = /^([+-])Y (\d+) ([+-])X (\d+)$/.exec(word()) || die('This .hdr file is stored on its side'), h = +m[2], w = +m[4], s = sheet(w, h), px = new Uint8Array(w * 4), V = [0, 1, 2].map(() => new Float32Array(w)), pow = Float32Array.from({ length: 256 }, (_, e) => e ? 2 ** (e - 136) : 0);
    for (let y = 0; y < h; y++) {
      if (p + 4 > b.length) broken();
      if (w > 7 && w < 32768 && b[p] === 2 && b[p + 1] === 2 && b[p + 2] < 128) {      // the four channels one after the other, each packed
        if ((b[p + 2] << 8 | b[p + 3]) !== w) broken(); p += 4;
        for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[p++]; if (n > 128) { n -= 128; const v = b[p++]; if (x + n > w) broken(); while (n--) px[x++ * 4 + c] = v; } else { if (!n || x + n > w || p + n > b.length) broken(); while (n--) px[x++ * 4 + c] = b[p++]; } }
      } else for (let x = 0, k = 0; x < w;) { const q = b.subarray(p, p += 4); if (q.length < 4) broken(); if (q[0] === 1 && q[1] === 1 && q[2] === 1) { if (!x) broken(); for (let n = q[3] << k; n-- && x < w; x++) px.copyWithin(x * 4, x * 4 - 4, x * 4); k += 8; } else { px.set(q, x++ * 4); k = 0; } }
      for (let x = 0; x < w; x++) { const at = m[3] === '-' ? w - 1 - x : x, k = pow[px[x * 4 + 3]]; for (let c = 0; c < 3; c++) V[c][at] = px[x * 4 + c] * k; } s.row(m[1] === '+' ? h - 1 - y : y, 0, w, ...V);
    }
    return s;
  }

  // ---- OpenEXR
  let HALF; const half = () => HALF = HALF || Float32Array.from({ length: 65536 }, (_, i) => { const e = i >> 10 & 31, m = i & 1023; return (i >> 15 ? -1 : 1) * (e === 31 ? (m ? 0 : 65504) : e ? 2 ** (e - 25) * (1024 + m) : m * 2 ** -24); });
  const undo = t => { for (let i = 1; i < t.length; i++) t[i] = t[i - 1] + t[i] - 128; const o = new Uint8Array(t.length), k = t.length + 1 >> 1; for (let i = 0; i < k; i++) o[i * 2] = t[i]; for (let i = k; i < t.length; i++) o[(i - k) * 2 + 1] = t[i]; return o; };      // differences, then the two halves woven together
  function runs(b, size) { const o = new Uint8Array(size); let p = 0, i = 0; while (p < b.length && i < size) { const n = b[p++] << 24 >> 24; if (n < 0) { o.set(b.subarray(p, p - n), i); p -= n; i -= n; } else { o.fill(b[p++], i, i += n + 1); } } if (i < size) broken(); return o; }
  function huffman(b, out) {                                   // codes in canonical order, the longest ones first
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), im = d.getUint32(0, true), iM = d.getUint32(4, true); if (im > 65536 || iM > 65536) broken(); let p = 20, acc = 0, nb = 0; const bits = n => { while (nb < n) { acc = (acc & (1 << nb) - 1) << 8 | b[p++]; nb += 8; } nb -= n; return acc >> nb & (1 << n) - 1; };
    const len = new Uint8Array(65537), count = new Array(60).fill(0); for (let i = im; i <= iM; i++) { const l = bits(6); if (l === 63) i += bits(8) + 5; else if (l > 58) i += l - 58; else { len[i] = l; count[l]++; } if (p > b.length) broken(); }
    const base = new Array(60).fill(0), first = new Array(60).fill(0), list = new Uint32Array(iM - im + 1), T = 14, fast = new Uint32Array(1 << T); for (let l = 58, c = 0; l > 0; l--) { base[l] = c; c = Math.floor((c + count[l]) / 2); } for (let l = 1, k = 0; l < 59; l++) { first[l] = k; k += count[l]; }
    const put = first.slice(); for (let i = im; i <= iM; i++) { const l = len[i]; if (!l) continue; const c = base[l] + put[l] - first[l]; list[put[l]++] = i; if (l <= T) { if (c >= 1 << l) broken(); fast.fill(i * 64 + l, c << T - l, c + 1 << T - l); } }
    acc = nb = 0; const N = out.length, end = b.length + 8; let o = 0;
    while (o < N) {
      while (nb < T) { acc = (acc & (1 << nb) - 1) << 8 | b[p++]; nb += 8; } let e = fast[acc >> nb - T & (1 << T) - 1], v;
      if (e) { nb -= e & 63; v = e >>> 6; } else { let l = T, c = bits(T); do { if (++l > 58) broken(); c = c * 2 + bits(1); } while (!(c >= base[l] && c - base[l] < count[l])); v = list[first[l] + c - base[l]]; }
      if (v !== iM) out[o++] = v; else { if (!o) broken(); const n = bits(8); out.fill(out[o - 1], o, o += n); } if (p > end) broken();
    }
  }
  function wave(a, j, nx, ox, ny, oy, top) {                   // a wavelet over a block of whole numbers, undone from coarse to fine
    const small = top < 16384; let A, B; const two = (l, h) => { if (small) { l = l << 16 >> 16; h = h << 16 >> 16; A = l + (h & 1) + (h >> 1); B = A - h & 65535; A &= 65535; } else { B = l - (h >> 1) & 65535; A = h + B - 32768 & 65535; } };
    let p = 1; const n = Math.min(nx, ny); while (p <= n) p <<= 1; let q = p >> 1; p = q >> 1;
    for (; p >= 1; q = p, p >>= 1) {
      const x1 = ox * p, x2 = ox * q, y1 = oy * p, y2 = oy * q; let y = j; const yE = j + oy * (ny - q);
      for (; y <= yE; y += y2) { let x = y; const xE = y + ox * (nx - q); for (; x <= xE; x += x2) { two(a[x], a[x + y1]); const i = A, k = B; two(a[x + x1], a[x + y1 + x1]); const l = A, m = B; two(i, l); a[x] = A; a[x + x1] = B; two(k, m); a[x + y1] = A; a[x + y1 + x1] = B; } if (nx & p) { two(a[x], a[x + y1]); a[x] = A; a[x + y1] = B; } }
      if (ny & p) { const xE = y + ox * (nx - q); for (let x = y; x <= xE; x += x2) { two(a[x], a[x + x1]); a[x] = A; a[x + x1] = B; } }
    }
  }
  function piz(b, chans, w, rows) {                            // all of one channel, then the next: handed back line by line like the others
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), lo = d.getUint16(0, true), hi = d.getUint16(2, true), lut = new Uint16Array(65536); let p = 4, k = 0; if (hi > 8191) broken(); const map = new Uint8Array(8192); if (lo <= hi) { map.set(b.subarray(p, p + hi - lo + 1), lo); p += hi - lo + 1; } for (let i = 0; i < 65536; i++) if (!i || map[i >> 3] & 1 << (i & 7)) lut[k++] = i;
    const per = chans.reduce((n, c) => n + c.size / 2, 0), t = new Uint16Array(per * w * rows), l = d.getUint32(p, true); huffman(b.subarray(p + 4, p + 4 + l), t); const o = new Uint16Array(t.length); let at = 0, side = 0;
    for (const c of chans) { const s = c.size / 2; for (let j = 0; j < s; j++) wave(t, at + j, w, s, rows, w * s, k - 1); for (let y = 0; y < rows; y++) for (let x = 0, i = at + y * w * s, q = y * per * w + side; x < w * s; x++) o[q++] = lut[t[i++]]; at += w * s * rows; side += w * s; }
    return new Uint8Array(o.buffer);
  }
  async function pxr(b, chans, w, rows) {                      // the bytes of a line apart, highest first, as differences. 32 bits lost their last 8
    const t = await inflate(b), o = new Uint8Array(chans.reduce((n, c) => n + c.size, 0) * w * rows), d = new DataView(o.buffer); let p = 0, q = 0;
    for (let y = 0; y < rows; y++) for (const c of chans) { const n = c.kind === 1 ? 2 : c.kind === 2 ? 3 : 4; let v = 0; for (let x = 0; x < w; x++) { let s = 0; for (let k = 0; k < n; k++) s = s << 8 | t[p + k * w + x]; v = v + (c.kind === 2 ? s << 8 : s) | 0; if (n === 2) d.setUint16(q, v, true); else d.setUint32(q, v >>> 0, true); q += c.size; } p += n * w; }
    return o;
  }
  async function exr(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), flags = d.getUint32(4, true) >> 8, parts = flags & 16; let p = 8; if (flags & 8) die('This EXR holds deep pixels, not a picture'); const word = () => { const e = b.indexOf(0, p); if (e < 0 || e - p > 300) broken(); const s = text(b.subarray(p, e)); p = e + 1; return s; }, heads = [];
    do { const a = {}; let any = 0; for (let n = word(); n; n = word()) { any = 1; const kind = word(), s = d.getUint32(p, true); p += 4; a[n] = { kind, at: p, b: b.subarray(p, p + s) }; p += s; if (p > b.length) broken(); } if (!any) break; heads.push(a); } while (parts); const a = heads[0] || broken(), int = (n, i = 0) => d.getInt32(a[n].at + i * 4, true);
    if (!a.channels || !a.dataWindow || !a.compression) broken(); const x0 = int('dataWindow', 0), y0 = int('dataWindow', 1), w = int('dataWindow', 2) - x0 + 1, h = int('dataWindow', 3) - y0 + 1, how = b[a.compression.at], LINES = [1, 1, 1, 16, 32, 16][how]; if (!LINES) die('This EXR is packed as ' + (how < 8 ? 'B44' : 'DWA') + ', which Relief does not read. Save it again as ZIP or PIZ');
    const full = a.displayWindow && w !== 2 * h ? [int('displayWindow', 0), int('displayWindow', 1), int('displayWindow', 2) - int('displayWindow', 0) + 1, int('displayWindow', 3) - int('displayWindow', 1) + 1] : [x0, y0, w, h], s = sheet(full[2], full[3]);
    const chans = []; for (let q = a.channels.at; b[q];) { const e = b.indexOf(0, q), kind = d.getInt32(e + 1, true); if (d.getInt32(e + 9, true) !== 1 || d.getInt32(e + 13, true) !== 1) die('This EXR stores its colors at half size. Save it as RGB'); chans.push({ name: text(b.subarray(q, e)), kind, size: kind === 1 ? 2 : 4 }); q = e + 17; }
    const find = c => chans.findIndex(q => q.name.toUpperCase() === c), layer = chans.map(c => c.name).filter(n => /\.(r|red)$/i.test(n)).map(n => n.slice(0, n.lastIndexOf('.')))[0], side = (c, long) => { const i = find(c); return i >= 0 || !layer ? i : chans.findIndex(q => [layer + '.' + c, layer + '.' + long].some(n => n.toUpperCase() === q.name.toUpperCase())); };
    let rgb = [side('R', 'red'), side('G', 'green'), side('B', 'blue')]; if (rgb.some(i => i < 0)) { const y = find('Y'); if (y < 0) die('This EXR has no R, G and B'); rgb = [y, y, y]; } let bytes = 0; for (const c of chans) { c.off = bytes; bytes += c.size; }
    const tiles = !!a.tiles, tw = tiles ? int('tiles', 0) : w, th = tiles ? int('tiles', 1) : LINES, count = tiles ? Math.ceil(w / tw) * Math.ceil(h / th) : Math.ceil(h / LINES), V = [0, 1, 2].map(() => new Float32Array(tw)), F = half();
    for (let i = 0; i < count; i++) {                          // the first ones are the full size, when a file of tiles holds smaller copies too
      let q = d.getUint32(p + i * 8, true) + d.getUint32(p + i * 8 + 4, true) * 2 ** 32 + (parts ? 4 : 0); if (!q || q + 8 > b.length) broken(); let X = 0, Y; if (tiles) { X = d.getInt32(q, true) * tw; Y = d.getInt32(q + 4, true) * th; if (d.getInt32(q + 8, true) || d.getInt32(q + 12, true)) broken(); q += 16; } else { Y = d.getInt32(q, true) - y0; q += 4; }
      const n = Math.min(tw, w - X), rows = Math.min(th, h - Y), size = d.getUint32(q, true), raw = bytes * n * rows; if (n < 1 || rows < 1 || Y < 0 || q + 4 + size > b.length) broken(); let u = b.subarray(q + 4, q + 4 + size); if (size < raw) u = how === 1 ? undo(runs(u, raw)) : how === 4 ? piz(u.slice(), chans, n, rows) : how === 5 ? await pxr(u, chans, n, rows) : undo(await inflate(u)); if (u.length < raw) broken();
      const D = new DataView(u.buffer, u.byteOffset, u.byteLength); for (let y = 0; y < rows; y++) { rgb.forEach((c, k) => { const C = chans[c], v = V[k]; let o = y * bytes * n + C.off * n; if (C.kind === 1) for (let x = 0; x < n; x++, o += 2) v[x] = F[u[o] | u[o + 1] << 8]; else for (let x = 0; x < n; x++, o += 4) v[x] = C.kind === 2 ? D.getFloat32(o, true) : D.getUint32(o, true); }); s.row(Y + y + y0 - full[1], X + x0 - full[0], n, ...V); }
    }
    return s;
  }

  // ---- PNG and JPG end at white, where a real sun goes on: small burnt-out spots are taken for lamps, and the smaller they are the stronger
  async function picture(b) {
    let i; try { i = await createImageBitmap(new Blob([b])); } catch { die('This image does not open'); } const { width: w, height: h } = i, s = sheet(w, h), z = sheet(w, h), n = 256, g = new OffscreenCanvas(w, Math.min(n, h)).getContext('2d', { willReadFrequently: true }), V = [0, 1, 2, 3].map(() => new Float32Array(w)), lin = Float32Array.from({ length: 256 }, (_, v) => v < 11 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
    for (let y = 0; y < h; y += n) { const rows = Math.min(n, h - y); g.globalCompositeOperation = 'copy'; g.drawImage(i, 0, -y); const d = g.getImageData(0, 0, w, rows).data; for (let r = 0, o = 0; r < rows; r++) { for (let x = 0; x < w; x++, o += 4) { V[0][x] = lin[d[o]]; V[1][x] = lin[d[o + 1]]; V[2][x] = lin[d[o + 2]]; V[3][x] = d[o] > 251 && d[o + 1] > 251 && d[o + 2] > 251 ? 1 : 0; } s.row(y + r, 0, w, V[0], V[1], V[2]); z.row(y + r, 0, w, V[3], V[3], V[3]); } }
    i.close(); let p = 0, all = 0; for (let r = 0, k = 0; r < H; r++) { const a = Math.cos(((r + .5) / H - .5) * Math.PI); all += a * W; for (let c = 0; c < W; c++, k += 3) p += z.sum[k] * a; } const more = p ? Math.max(0, Math.min(400, .15 * all / p) - 1) : 0; for (let k = 0; k < s.sum.length; k++) s.sum[k] += z.sum[k] * more; return s;
  }

  // ---- The light: the sun apart, the rest at one brightness, whatever the camera had
  function build({ sum, odd, w, h }) {
    if (odd) for (let r = 0; r < H; r++) { const l = sum.slice(r * W * 3, (r + 1) * W * 3); for (let c = 0; c < W; c++) for (let j = 0; j < 3; j++) sum[(r * W + c) * 3 + j] = l[(c < W / 2 ? 2 * c : 2 * (W - 1 - c) + 1) * 3 + j]; }      // a plain photo goes around twice, the second time mirrored: no seam
    const N = W * H, L = new Float32Array(N), area = Float32Array.from({ length: H }, (_, r) => Math.cos(((r + .5) / H - .5) * Math.PI)), all = area.reduce((a, b) => a + b) * W, mean = top => { let m = 0; for (let r = 0, i = 0; r < H; r++) { let q = 0; for (let c = 0; c < W; c++, i++) q += Math.min(L[i], top); m += q * area[r]; } return m / all; };
    for (let i = 0; i < N; i++) L[i] = .2126 * sum[i * 3] + .7152 * sum[i * 3 + 1] + .0722 * sum[i * 3 + 2]; let m = mean(Infinity); if (!(m > 0)) die('This panorama is all black'); for (let i = 0; i < 12; i++) m = mean(25 * m); const top = 25 * m, dir = (r, c) => { const v = (.5 - (r + .5) / H) * Math.PI, u = ((c + .5) / W - .5) * 2 * Math.PI; return [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]; };
    let best = 0, at = null; for (let r = 0; r < H; r += 8) for (let c = 0; c < W; c += 8) { let q = 0; for (let y = r; y < r + 8; y++) for (let x = c; x < c + 8; x++) q += Math.max(0, L[y * W + x] - top) * area[y]; if (q > best) { best = q; at = dir(r + 3.5, c + 3.5); } }
    const sun = [0, 0, 0], col = [0, 0, 0]; if (at) for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) if (L[i] > top) { const q = dir(r, c); if (q[0] * at[0] + q[1] * at[1] + q[2] * at[2] < .94) continue; const k = 1 - top / L[i], e = k * area[r] * L[i]; for (let j = 0; j < 3; j++) { sun[j] += q[j] * e; col[j] += sum[i * 3 + j] * k * area[r]; sum[i * 3 + j] *= 1 - k; } }      // what is brighter than the rest leaves the picture and becomes the sun
    const l = Math.hypot(...sun), k = .42 / m; for (let j = 0; j < 3; j++) col[j] *= 4 / all * k;      // as bright on a surface that looks at it as the bright spot was
    let D = l ? sun.map(v => v / l) : [-.3, .9, .3]; const turn = l ? Math.round((Math.atan2(.56, -.62) - Math.atan2(D[2], D[0])) / 2 / Math.PI * W) : -W / 4, a = Math.atan2(D[2], D[0]) + turn / W * 2 * Math.PI, y = Math.max(.14, D[1]), f = Math.sqrt(1 - y * y); D = l ? [Math.cos(a) * f, y, Math.sin(a) * f] : D;      // the sun comes from the front left like in the other lights. Without one the middle of the picture is behind the object
    const px = new Uint32Array(N); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const i = (r * W + c) * 3, o = (H - 1 - r) * W + ((c + turn) % W + W) % W, v = [0, 1, 2].map(j => Math.min(40, sum[i + j] * k)), t = Math.max(...v); if (t < 1e-5) continue; let e = Math.max(-15, Math.floor(Math.log2(t)) + 1), q = 2 ** (e - 9); if (Math.floor(t / q + .5) === 512) { q *= 2; e++; } px[o] = (Math.floor(v[0] / q + .5) | Math.floor(v[1] / q + .5) << 9 | Math.floor(v[2] / q + .5) << 18 | e + 15 << 27) >>> 0; }      // three times 9 bits and one exponent: what the card reads
    const g = .2126 * col[0] + .7152 * col[1] + .0722 * col[2]; return { px, odd, w, h, sun: !!l, env: { dir: D, col, ex: 1 / (.62 + .3 * g) } };
  }
  const work = async (name, b) => build(await parse(name, b)), parse = async (name, b) => b.length < 60 ? broken() : b[0] === 0x76 && b[1] === 0x2f && b[2] === 0x31 && b[3] === 1 ? exr(b) : b[0] === 35 && b[1] === 63 ? hdr(b) : typeof createImageBitmap === 'function' ? picture(b) : die('This is no HDR or EXR file');
  root.LIGHT = { KNOWN: /\.(hdr|exr)$/i, TYPES: '.hdr,.exr,.png,.jpg,.jpeg', parse, build, work,
    read: async f => { const b = new Uint8Array(await f.arrayBuffer()); return new Promise((ok, no) => {      // in a thread that ends with the job and takes its memory along
      let w; try { w = new Worker(URL.createObjectURL(new Blob(['(' + light + ')(self); onmessage = async e => { try { const v = await LIGHT.work(...e.data); postMessage({ v }, [v.px.buffer]); } catch (x) { postMessage({ bad: x.message }); } }'], { type: 'text/javascript' }))); } catch { return work(f.name, b).then(ok, no); }
      w.onerror = e => { e.preventDefault?.(); w.terminate(); no(Error('This file does not open')); }; w.onmessage = e => { w.terminate(); e.data.bad ? no(Error(e.data.bad)) : ok(e.data.v); }; w.postMessage([f.name, b], [b.buffer]);
    }); } };
};
light(root);
})(typeof self !== 'undefined' ? self : globalThis);
