// A 3D model from a file: OBJ, FBX (binary or text), USD (text, binary or zip). It is turned upright, sized, set on the floor, and cut fine enough for the relief to move its points.
// Plain arrays only: no library, and node can test it.
(function model(root) {
  const die = t => { throw Error(t); }, text = b => new TextDecoder().decode(b), D = Math.PI / 180;
  // ---- 4 x 4 matrices, written row after row; a point stands on the right.
  const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], mul = (...l) => l.reduce((a, b) => { const o = new Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + a[r * 4 + 3] * b[12 + c]; return o; });
  const move = ([x, y, z]) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1], scale = ([x, y, z]) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1], back = v => v.map(x => -x), flip = m => m.map((_, i) => m[(i % 4) * 4 + (i >> 2)]);
  const spin = (axis, a) => { const c = Math.cos(a * D), s = Math.sin(a * D); return axis === 0 ? [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1] : axis === 1 ? [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1] : [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
  const euler = (v, order = 'XYZ') => mul(...[...order].reverse().map(k => spin('XYZ'.indexOf(k), v['XYZ'.indexOf(k)])));      // the first letter turns first
  const quat = ([x, y, z, w]) => { const l = Math.hypot(x, y, z, w) || 1; x /= l; y /= l; z /= l; w /= l; return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0, 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0, 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1]; };
  const det = m => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
  function invert(m) { const a = m.slice(), o = I4.slice(); for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[r * 4 + c]) > Math.abs(a[p * 4 + c])) p = r; const v = a[p * 4 + c]; if (Math.abs(v) < 1e-30) return I4.slice(); for (let k = 0; k < 4; k++) { [a[c * 4 + k], a[p * 4 + k]] = [a[p * 4 + k], a[c * 4 + k]]; [o[c * 4 + k], o[p * 4 + k]] = [o[p * 4 + k], o[c * 4 + k]]; } for (let k = 0; k < 4; k++) { a[c * 4 + k] /= v; o[c * 4 + k] /= v; } for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r * 4 + c]; for (let k = 0; k < 4; k++) { a[r * 4 + k] -= f * a[c * 4 + k]; o[r * 4 + k] -= f * o[c * 4 + k]; } } } return o; }
  // ---- Numbers straight out of bytes: a big file as one string would cost twice its size.
  class List { constructor(T = Float64Array, n = 1024) { this.a = new T(n); this.n = 0; } push(v) { if (this.n === this.a.length) { const b = new this.a.constructor(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } get all() { return this.a.subarray(0, this.n); } }
  const TEN = Float64Array.from({ length: 23 }, (_, i) => 10 ** i);
  function number(b, i) {                                      // the number at i: [value, where it ends]; it ends where it starts when there is none
    const from = i; let s = 1, v = 0, e = 0, any = false; if (b[i] === 45) { s = -1; i++; } else if (b[i] === 43) i++;
    for (; b[i] >= 48 && b[i] <= 57; i++) { v = v * 10 + b[i] - 48; any = true; } if (b[i] === 46) for (i++; b[i] >= 48 && b[i] <= 57; i++) { v = v * 10 + b[i] - 48; e--; any = true; }
    if (!any) { const w = String.fromCharCode(b[i] | 32, b[i + 1] | 32, b[i + 2] | 32); number.end = w === 'inf' || w === 'nan' ? i + 3 : from; return 0; }
    if ((b[i] | 32) === 101) { let j = i + 1, t = 1, x = 0; if (b[j] === 45) { t = -1; j++; } else if (b[j] === 43) j++; if (b[j] >= 48 && b[j] <= 57) { for (; b[j] >= 48 && b[j] <= 57; j++) x = x * 10 + b[j] - 48; e += t * x; i = j; } }
    number.end = i; return s * (e < 0 ? e >= -22 ? v / TEN[-e] : v * 10 ** e : e ? v * 10 ** e : v);
  }
  // ---- OBJ
  function obj(b) {
    const P = new List(), T = new List(), N = new List(), Q = [], n = b.length; let part = null, name = '', i = 0; const open = () => part || (Q.push(part = { name, count: new List(Int32Array), p: new List(Int32Array), t: new List(Int32Array), n: new List(Int32Array) }), part);
    const blank = () => { while (i < n) if (b[i] === 32 || b[i] === 9 || b[i] === 13) i++; else if (b[i] === 92 && (b[i + 1] === 10 || b[i + 1] === 13)) i += b[i + 1] === 13 ? 3 : 2; else break; }, line = () => { while (i < n && b[i] !== 10) i++; i++; }, some = (l, k) => { let j = 0; for (; j < k; j++) { blank(); const v = number(b, i); if (number.end === i) break; i = number.end; l.push(v); } for (; j < k; j++) l.push(0); };
    while (i < n) {
      blank(); const c = b[i], d = b[i + 1], gap = d === 32 || d === 9;
      if (c === 118 && gap) { i++; some(P, 3); } else if (c === 118 && d === 116) { i += 2; some(T, 2); } else if (c === 118 && d === 110) { i += 2; some(N, 3); }
      else if ((c === 111 || c === 103) && gap) { const s = i + 2; while (i < n && b[i] !== 10 && b[i] !== 13) i++; name = text(b.subarray(s, i)).trim(); part = null; }
      else if (c === 102 && gap) {
        const q = open(); let k = 0; i++; for (;;) { blank(); const v = number(b, i); if (number.end === i) break; i = number.end; q.p.push(v < 0 ? P.n / 3 + v : v - 1); let t = 0, m = 0; if (b[i] === 47) { t = number(b, ++i); i = number.end; if (b[i] === 47) { m = number(b, ++i); i = number.end; } } q.t.push(t < 0 ? T.n / 2 + t : t - 1); q.n.push(m < 0 ? N.n / 3 + m : m - 1); k++; } q.count.push(k);
      }
      line();
    }
    return { up: 'y', parts: Q.map(q => ({ name: q.name, P: P.all, count: q.count.all, index: q.p.all, uv: q.t.all.every(v => v >= 0) ? { a: T.all, of: q.t.all } : null, normal: q.n.all.every(v => v >= 0) ? { a: N.all, of: q.n.all } : null, M: I4 })) };
  }
  // ---- FBX: a tree of nodes, the same in both ways of writing it: { n: name, p: values, c: children }.
  const inflate = async (b, how) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream(how))).arrayBuffer());
  function fbxBinary(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), v = d.getUint32(23, true), wide = v >= 7500, W = wide ? 25 : 13, big = o => Number(d.getBigUint64(o, true)), KIND = { f: Float32Array, d: Float64Array, l: BigInt64Array, i: Int32Array, b: Uint8Array };
    function list(at, end) {
      const o = []; while (at < end - W + 1) {
        const stop = wide ? big(at) : d.getUint32(at, true), props = wide ? big(at + 8) : d.getUint32(at + 4, true), size = wide ? big(at + 16) : d.getUint32(at + 8, true), k = b[at + W - 1]; if (!stop || stop > b.length) break; const n = text(b.subarray(at + W, at + W + k)), p = []; let i = at + W + k; const after = i + size;
        for (let j = 0; j < props; j++) {
          const t = String.fromCharCode(b[i++]); if (t === 'Y') { p.push(d.getInt16(i, true)); i += 2; } else if (t === 'C' || t === 'B') p.push(b[i++]); else if (t === 'I') { p.push(d.getInt32(i, true)); i += 4; } else if (t === 'F') { p.push(d.getFloat32(i, true)); i += 4; } else if (t === 'D') { p.push(d.getFloat64(i, true)); i += 8; } else if (t === 'L') { p.push(d.getBigInt64(i, true)); i += 8; }
          else if (t === 'S' || t === 'R') { const l = d.getUint32(i, true); p.push(t === 'S' ? text(b.subarray(i + 4, i + 4 + l)) : null); i += 4 + l; }
          else if (KIND[t]) { const m = d.getUint32(i, true), z = d.getUint32(i + 4, true), l = d.getUint32(i + 8, true), raw = b.subarray(i + 12, i + 12 + l), T = KIND[t]; p.push({ get: async () => { const u = z ? await inflate(raw, 'deflate') : raw.slice(); return new T(u.buffer, 0, Math.min(m, u.byteLength / T.BYTES_PER_ELEMENT | 0)); } }); i += 12 + l; } else die('This FBX file is damaged');
        }
        o.push({ n, p, c: after < stop ? list(after, stop) : [] }); at = stop;
      }
      return o;
    }
    return { version: v, tree: list(27, b.length) };
  }
  function fbxText(b) {
    let i = 0; const n = b.length, skip = lines => { for (; i < n; i++) { const c = b[i]; if (c === 59) while (i < n && b[i] !== 10) i++; else if (c !== 32 && c !== 9 && c !== 13 && !(lines && c === 10)) break; } };
    function list() {
      const o = []; for (;;) {
        skip(true); if (i >= n || b[i] === 125) { i++; return o; } const s = i; while (i < n && b[i] !== 58 && b[i] !== 10) i++; const q = { n: text(b.subarray(s, i++)).trim(), p: [], c: [] };
        for (;;) {
          skip(); const c = b[i]; if (c === 34) { const s = ++i; while (i < n && b[i] !== 34) i++; q.p.push(text(b.subarray(s, i++)).replace(/&quot;/g, '"')); }
          else if (c === 42) { i++; number(b, i); i = number.end; skip(); if (b[i] === 123) { i++; const l = new List(); while (i < n && b[i] !== 58) i++; i++; for (;;) { skip(true); const v = number(b, i); if (number.end === i) { if (b[i] === 44) { i++; continue; } break; } i = number.end; l.push(v); } while (i < n && b[i] !== 125) i++; i++; const a = l.all; q.p.push({ get: async () => a }); } }
          else if (c === 123) { i++; q.c = list(); break; } else { const s = i, v = number(b, i); if (number.end > i && ![95, 58].includes(b[number.end])) { i = number.end; const w = text(b.subarray(s, i)); q.p.push(/^-?\d{16,}$/.test(w) ? BigInt(w) : v); } else { while (i < n && b[i] !== 44 && b[i] !== 10 && b[i] !== 13 && b[i] !== 123) i++; if (i > s) q.p.push(text(b.subarray(s, i)).trim()); } }
          skip(); if (b[i] === 44) { i++; skip(true); continue; } if (b[i] === 123) continue; break;
        }
        o.push(q);
      }
    }
    const tree = list(), head = tree.find(q => q.n === 'FBXHeaderExtension'), v = head && head.c.find(q => q.n === 'FBXVersion'); return { version: v ? v.p[0] : 0, tree };
  }
  async function fbx(b) {
    const { version, tree } = text(b.subarray(0, 18)) === 'Kaydara FBX Binary' ? fbxBinary(b) : fbxText(b), one = (l, n) => l.find(q => q.n === n); if (!(version >= 7000)) die(version >= 5000 ? 'This FBX file is too old: save it again as FBX 2011 or newer' : 'This file is damaged, or it is no FBX file');
    const set = q => Object.fromEntries(((q && one(q.c, 'Properties70') || {}).c || []).map(p => [p.p[0], p.p.slice(4).map(v => typeof v === 'bigint' ? Number(v) : v)])), G = set(one(tree, 'GlobalSettings')), num = (o, k, d) => o[k] ? o[k][0] : d, vec = (o, k, d) => o[k] && o[k].length > 2 ? o[k] : d;
    const O = (one(tree, 'Objects') || { c: [] }).c, id = v => String(v), geo = new Map(), node = new Map(), up = new Map(), of = new Map(), kids = new Map(), hollow = new Set();
    for (const q of O) if (q.n === 'Geometry' && q.p[2] === 'Mesh') geo.set(id(q.p[0]), q); else if (q.n === 'Model') node.set(id(q.p[0]), { q, s: set(q), name: String(q.p[1]).split(/\0|::/).find(v => v && v !== 'Model') || '', kind: q.p[2] }); else if (q.n === 'NodeAttribute' && /LodGroup/i.test(q.p[2] + ((one(q.c, 'TypeFlags') || { p: [] }).p[0] || ''))) hollow.add(id(q.p[0]));
    for (const c of (one(tree, 'Connections') || { c: [] }).c) if (c.n === 'C' && c.p[0] === 'OO') { const [a, z] = [id(c.p[1]), id(c.p[2])]; if (geo.has(a) && node.has(z)) (of.get(a) || of.set(a, []).get(a)).push(z); if (node.has(a) && node.has(z)) { up.set(a, z); (kids.get(z) || kids.set(z, []).get(z)).push(a); } if (hollow.has(a) && node.has(z)) node.get(z).kind = 'LodGroup'; }
    const ORDER = ['XYZ', 'XZY', 'YZX', 'YXZ', 'ZXY', 'ZYX', 'XYZ'], Z = [0, 0, 0], E = [1, 1, 1], world = new Map();
    const place = k => { if (!k) return I4; if (world.has(k)) return world.get(k); world.set(k, I4); const s = node.get(k).s, rp = vec(s, 'RotationPivot', Z), sp = vec(s, 'ScalingPivot', Z), m = mul(place(up.get(k)), move(vec(s, 'Lcl Translation', Z)), move(vec(s, 'RotationOffset', Z)), move(rp), euler(vec(s, 'PreRotation', Z)), euler(vec(s, 'Lcl Rotation', Z), ORDER[num(s, 'RotationOrder', 0)]), invert(euler(vec(s, 'PostRotation', Z))), move(back(rp)), move(vec(s, 'ScalingOffset', Z)), move(sp), scale(vec(s, 'Lcl Scaling', E)), move(back(sp))); world.set(k, m); return m; };
    const hidden = k => { for (; k; k = up.get(k)) { const { s } = node.get(k), z = up.get(k); if (num(s, 'Visibility', 1) === 0 || num(s, 'Show', 1) === 0) return true; if (z && node.get(z).kind === 'LodGroup' && kids.get(z)[0] !== k) return true; } return false; };
    const at = async (l, n) => { const q = one(l, n); if (!q || !q.p.length) return null; const v = q.p[0] && q.p[0].get ? await q.p[0].get() : Float64Array.from(q.p, Number); return v; }, parts = [];
    for (const [k, g] of geo) {
      const P = await at(g.c, 'Vertices'), poly = await at(g.c, 'PolygonVertexIndex'); if (!P || !poly) continue; const index = new Int32Array(poly.length), count = new List(Int32Array); let c = 0; for (let i = 0; i < poly.length; i++) { c++; if (poly[i] < 0) { index[i] = ~poly[i]; count.push(c); c = 0; } else index[i] = poly[i]; }
      const layer = async (n, a, w) => { const q = one(g.c, n); if (!q) return null; const v = await at(q.c, a), ref = String((one(q.c, 'ReferenceInformationType') || { p: [''] }).p[0]), ix = /^Index/.test(ref) ? await at(q.c, w) : null, how = String((one(q.c, 'MappingInformationType') || { p: [''] }).p[0]); if (!v) return null; return { a: v, ix, per: how === 'ByPolygonVertex' ? 'corner' : how === 'ByPolygon' ? 'face' : how === 'AllSame' ? 'all' : 'point' }; };
      const normal = await layer('LayerElementNormal', 'Normals', 'NormalsIndex'), uv = await layer('LayerElementUV', 'UV', 'UVIndex'); for (const m of of.get(k) || []) { const { s, name } = node.get(m); parts.push({ name, hidden: hidden(m), P, count: count.all, index, normal, uv, M: mul(place(m), move(vec(s, 'GeometricTranslation', Z)), euler(vec(s, 'GeometricRotation', Z)), scale(vec(s, 'GeometricScaling', E))) }); }
    }
    const row = (a, s) => [0, 1, 2, 3].map(i => i === a ? s : 0); return { parts, up: [...row(num(G, 'CoordAxis', 0), num(G, 'CoordAxisSign', 1)), ...row(num(G, 'UpAxis', 1), num(G, 'UpAxisSign', 1)), ...row(num(G, 'FrontAxis', 2), num(G, 'FrontAxisSign', 1)), 0, 0, 0, 1] };
  }
  // ---- USD. A layer is a map from a path to its fields, whether the file is text or binary.
  const ARC = v => v ? (Array.isArray(v) ? v : [v]) : [], join = (a, b) => b[0] === '{' || /\}$/.test(a) ? a + b : a === '/' ? '/' + b : a + '/' + b;
  function usda(b) {
    let i = 0; const n = b.length, L = new Map([['/', { primChildren: [] }]]), at = p => L.get(p) || (L.set(p, {}), L.get(p)), bad = () => die('This USD file is damaged near byte ' + i);
    const skip = () => { for (; i < n; i++) { const c = b[i]; if (c === 35) while (i < n && b[i] !== 10) i++; else if (c !== 32 && c !== 9 && c !== 13 && c !== 10 && c !== 59) break; } }, is = c => (skip(), b[i] === c.charCodeAt(0)), eat = c => is(c) && !!++i, want = c => eat(c) || bad();
    const word = () => { skip(); const s = i; while (i < n && (b[i] > 47 && b[i] < 59 || b[i] > 64 && b[i] < 91 || b[i] > 96 && b[i] < 123 || b[i] === 95 || b[i] === 46 || b[i] === 45 || b[i] > 127)) i++; return text(b.subarray(s, i)); };
    const quoted = () => { const c = b[i], long = b[i + 1] === c && b[i + 2] === c, k = long ? 3 : 1, s = i += k; for (; i < n; i++) { if (b[i] === 92) i++; else if (b[i] === c && (!long || b[i + 1] === c && b[i + 2] === c)) break; } const t = text(b.subarray(s, i)); i += k; return t; };
    const asset = () => { const k = b[i + 1] === 64 && b[i + 2] === 64 ? 3 : 1, s = i += k; while (i < n && !(b[i] === 64 && (k === 1 || b[i + 1] === 64 && b[i + 2] === 64))) i++; const t = text(b.subarray(s, i)); i += k; return t; }, path = () => { const s = ++i; while (i < n && b[i] !== 62) i++; return text(b.subarray(s, i++)); };
    const numbers = (l, end) => { for (;;) { for (; i < n; i++) { const c = b[i]; if (c === 35) while (i < n && b[i] !== 10) i++; else if (c !== 32 && c !== 9 && c !== 13 && c !== 10 && c !== 44 && c !== 40 && c !== 41) break; } if (b[i] === end) { i++; return l.all; } const v = number(b, i); if (number.end === i) return null; i = number.end; l.push(v); } };      // a long list of numbers or of points, flat
    function value() {
      skip(); const c = b[i]; if (c === 34 || c === 39) return quoted(); if (c === 60) return { path: path() }; if (c === 64) { const a = asset(); skip(); const r = { asset: a, path: b[i] === 60 ? path() : '' }; if (is('(')) { i++; meta({}); } return r; }
      if (c === 91) { const s = i++, l = numbers(new List(), 93); if (l) return l; i = s + 1; const o = []; while (!eat(']')) { o.push(value()); eat(','); } return o; } if (c === 40) { const s = i++; let l = numbers(new List(Float64Array, 16), -1); i = s; let d = 0; if (l === null) { i = s + 1; l = new List(Float64Array, 16); for (d = 1; d;) { skip(); const c = b[i]; if (c === 40) { d++; i++; } else if (c === 41) { d--; i++; } else if (c === 44) i++; else { const v = number(b, i); if (number.end === i) bad(); i = number.end; l.push(v); } } } return Array.from(l.all); }
      if (c === 123) { i++; const o = {}; while (!eat('}')) { skip(); const s = i, v = number(b, i); if (number.end > i && (i = number.end, is(':'))) { i++; o[v] = value(); } else { i = s; let w = word(); if (is('[')) { i++; want(']'); } skip(); const k = b[i] === 34 || b[i] === 39 ? quoted() : word(); want('='); o[k] = value(); } eat(','); } return o; }
      const v = number(b, i); if (number.end > i) { i = number.end; return v; } const w = word(); return w === 'None' ? null : w === 'true' ? 1 : w === 'false' ? 0 : w || bad();
    }
    function meta(o) { while (!eat(')')) { skip(); if (b[i] === 34 || b[i] === 39) { quoted(); continue; } let w = word(); if (!w) bad(); if (/^(prepend|append|add|delete|reorder)$/.test(w)) { const how = w; w = word(); want('='); const v = value(); if (how !== 'delete' && how !== 'reorder' && v !== null) o[w] = [...ARC(o[w]), ...ARC(v)]; continue; } if (is('=')) { i++; o[w] = value(); } else if (!is(')')) { word(); if (eat('=')) value(); } } return o; }      // ends with the closing bracket
    function body(p) {
      while (!eat('}')) {
        if (i >= n) return; let w = word(); if (/^(def|over|class)$/.test(w)) { prim(p, w); continue; } if (w === 'variantSet') { skip(); const set = quoted(); want('='); want('{'); while (!eat('}')) { skip(); const v = quoted(), q = join(p, '{' + set + '=' + v + '}'); at(q); if (eat('(')) meta(at(q)); want('{'); body(q); } continue; }
        if (w === 'reorder') { word(); want('='); value(); continue; } const op = /^(prepend|append|add|delete)$/.test(w) ? w : ''; if (op) w = word(); while (/^(custom|uniform|varying|config)$/.test(w)) w = word(); if (!w) bad(); if (eat('[')) { want(']'); w += '[]'; } let name = word(); const q = name.replace(/\.(timeSamples|connect|spline)$/, ''), f = at(p + '.' + q); f.typeName = w; let v; if (eat('=')) { v = value(); if (/\.timeSamples$/.test(name)) f.timeSamples = v; else if (w === 'rel') f.targetPaths = ARC(v).map(t => t.path); else if (name === q && op !== 'delete') f.default = v; } if (eat('(')) meta(f);
      }
    }
    function prim(p, how) { skip(); let type = ''; if (b[i] !== 34 && b[i] !== 39) type = word(); skip(); const name = quoted(), q = join(p, name), f = at(q); (at(p).primChildren = at(p).primChildren || []).push(name); f.specifier = how; if (type) f.typeName = type; if (eat('(')) meta(f); want('{'); body(q); }
    skip(); if (eat('(')) meta(at('/')); for (;;) { skip(); if (i >= n) break; const w = word(); if (/^(def|over|class)$/.test(w)) prim('/', w); else if (w === 'reorder') { word(); want('='); value(); } else bad(); }
    return L;
  }
  function lz4(b, size) {                                      // one block, or several when it is very large
    const o = new Uint8Array(size); let k = 0; const block = (i, end) => { while (i < end) { const t = b[i++]; let l = t >> 4, c; if (l === 15) do l += c = b[i++]; while (c === 255); o.set(b.subarray(i, i + l), k); i += l; k += l; if (i >= end) break; const off = b[i] | b[i + 1] << 8; i += 2; let m = (t & 15) + 4; if (m === 19) do m += c = b[i++]; while (c === 255); if (off >= m) { o.copyWithin(k, k - off, k - off + m); k += m; } else for (; m--; k++) o[k] = o[k - off]; } };
    if (!b[0]) block(1, b.length); else { const d = new DataView(b.buffer, b.byteOffset, b.byteLength); for (let i = 1, c = 0; c < b[0]; c++) { const l = d.getInt32(i, true); block(i + 4, i + 4 + l); i += 4 + l; } } return o.subarray(0, k);
  }
  function usdc(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), ver = b[8] * 100 + b[9], u8 = o => Number(d.getBigUint64(o, true)), S = {}; if (ver < 4) die('This USD file is too old: save it again');
    for (let o = u8(16), n = u8(o), i = 0; i < n; i++) { const p = o + 8 + i * 32; S[text(b.subarray(p, p + 16)).replace(/\0.*$/s, '')] = u8(p + 16); }
    const ints = (o, n, wide) => {                             // [values, where they end]: differences, each in no more bytes than it needs
      const l = u8(o), z = wide ? 8 : 4, q = lz4(b.subarray(o + 8, o + 8 + l), z + (n * 2 + 7 >> 3) + n * z), v = new DataView(q.buffer, q.byteOffset, q.byteLength), get = (o, k) => k === 1 ? v.getInt8(o) : k === 2 ? v.getInt16(o, true) : k === 4 ? v.getInt32(o, true) : Number(v.getBigInt64(o, true)), common = get(0, z), out = wide ? new Float64Array(n) : new Int32Array(n), W = wide ? [0, 2, 4, 8] : [0, 1, 2, 4]; let p = z + (n * 2 + 7 >> 3), last = 0; for (let i = 0; i < n; i++) { const c = q[z + (i >> 2)] >> (i & 3) * 2 & 3; last += c ? get(p, W[c]) : common; p += W[c]; if (!wide) last |= 0; out[i] = last; } ints.end = o + 8 + l; return out;
    };
    const token = (o => { const n = u8(o), size = u8(o + 8), l = u8(o + 16); return text(lz4(b.subarray(o + 24, o + 24 + l), size)).split('\0').slice(0, n); })(S.TOKENS), strings = (o => { const n = u8(o); return Array.from({ length: n }, (_, i) => token[d.getUint32(o + 8 + i * 4, true)]); })(S.STRINGS);
    const nf = u8(S.FIELDS), names = ints(S.FIELDS + 8, nf), reps = (o => { const l = u8(o), q = lz4(b.subarray(o + 8, o + 8 + l), nf * 8); return new DataView(q.buffer, q.byteOffset, q.byteLength); })(ints.end), sets = ints(S.FIELDSETS + 8, u8(S.FIELDSETS));
    const np = u8(S.PATHS), paths = new Array(np), ne = u8(S.PATHS + 8), pi = ints(S.PATHS + 16, ne), pt = ints(ints.end, ne), pj = ints(ints.end, ne), todo = [[0, '']];
    while (todo.length) { let [i, up] = todo.pop(); for (;;) { const me = i++; if (me >= ne) break; let p; if (!up) p = up = '/'; else { const t = token[Math.abs(pt[me])]; p = pt[me] < 0 ? up + '.' + t : join(up, t); } paths[pi[me]] = p; const child = pj[me] > 0 || pj[me] === -1, next = pj[me] >= 0; if (child) { if (next) todo.push([me + pj[me], up]); up = p; } if (!child && !next) break; } }
    const half = h => { const s = h & 32768 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return s * (e ? e === 31 ? 0 : 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24); }, raw = { B: [1, o => b[o]], i: [4, o => d.getInt32(o, true)], u: [4, o => d.getUint32(o, true)], l: [8, o => Number(d.getBigInt64(o, true))], h: [2, o => half(d.getUint16(o, true))], f: [4, o => d.getFloat32(o, true)], d: [8, o => d.getFloat64(o, true)] };
    const SHAPE = { 1: 'B1', 2: 'B1', 3: 'i1', 4: 'u1', 5: 'l1', 6: 'l1', 7: 'h1', 8: 'f1', 9: 'd1', 13: 'd4', 14: 'd9', 15: 'd16', 16: 'd4', 17: 'f4', 18: 'h4', 19: 'd2', 20: 'f2', 21: 'h2', 22: 'i2', 23: 'd3', 24: 'f3', 25: 'h3', 26: 'i3', 27: 'd4', 28: 'f4', 29: 'h4', 30: 'i4', 56: 'd1' }, word = (t, k) => t === 10 ? strings[k] : t === 12 ? { asset: token[k], path: '' } : token[k];
    const from = o => value(d.getUint32(o, true), d.getUint32(o + 4, true)), jump = o => o + Number(d.getBigInt64(o, true));      // a value somewhere else
    const item = (kind, o) => kind === 'path' ? [paths[d.getUint32(o, true)], o + 4] : kind === 'token' ? [token[d.getUint32(o, true)], o + 4] : kind === 'string' ? [strings[d.getUint32(o, true)], o + 4] : (() => { const r = { asset: strings[d.getUint32(o, true)] || '', path: paths[d.getUint32(o + 4, true)] || '' }; o += 8; if (kind === 'ref' || ver >= 8) o += 16; if (kind === 'ref') { const n = u8(o); o += 8; for (let i = 0; i < n; i++) o = jump(o + 4) + 8; } return [r.path === '/' ? { ...r, path: '' } : r, o]; })();
    const list = (kind, o) => { const n = u8(o), l = []; o += 8; for (let i = 0; i < n; i++) { const [v, e] = item(kind, o); l.push(v); o = e; } return [l, o]; }, op = (kind, o) => { const h = b[o++]; let all = []; for (const bit of [2, 4, 32, 64, 8, 16]) if (h & bit) { const [l, e] = list(kind, o); if (bit !== 8 && bit !== 16) all = all.concat(l); o = e; } return all; };
    function value(lo, hi) {
      const t = hi >>> 16 & 255, array = hi >>> 31, inline = hi >>> 30 & 1, packed = hi >>> 29 & 1, at = (hi & 65535) * 2 ** 32 + lo, s = SHAPE[t];
      if (array) {
        if (!at) return []; let o = at; if (ver < 5) o += 4; const n = ver < 7 ? d.getUint32(o, true) : u8(o); o += ver < 7 ? 4 : 8; if (t >= 10 && t <= 12) return Array.from({ length: n }, (_, i) => word(t, d.getUint32(o + i * 4, true))); if (!s) return null; const [z, get] = raw[s[0]], w = +s.slice(1), A = new (s[0] === 'f' || s[0] === 'h' ? Float32Array : s[0] === 'i' || s[0] === 'u' ? Int32Array : Float64Array)(n * w);
        if (!packed || n < 16) { for (let i = 0; i < A.length; i++) A[i] = get(o + i * z); return A; } if ('iul'.includes(s[0])) return ints(o, n, s[0] === 'l'); const how = b[o++]; if (how === 105) return A.map(((v) => (_, i) => v[i])(ints(o, n))); if (how === 116) { const m = d.getUint32(o, true), T = Array.from({ length: m }, (_, i) => get(o + 4 + i * z)), v = ints(o + 4 + m * z, n); return A.map((_, i) => T[v[i]]); } return null;
      }
      if (t >= 10 && t <= 12) return word(t, lo); if (t === 42) return ['def', 'over', 'class'][lo];
      if (inline) { if (!s) return null; const w = +s.slice(1), c = [lo << 24 >> 24, lo << 16 >> 24, lo << 8 >> 24, lo >> 24]; if (t === 15 || t === 14 || t === 13) { const k = Math.sqrt(w), o = new Array(w).fill(0); for (let i = 0; i < k; i++) o[i * k + i] = c[i]; return o; } if (w > 1) return c.slice(0, w); if (s[0] === 'f' || s[0] === 'd') return new Float32Array(Uint32Array.of(lo).buffer)[0]; return s[0] === 'h' ? half(lo & 65535) : s[0] === 'u' ? lo : lo | 0; }
      if (s) { const [z, get] = raw[s[0]], w = +s.slice(1), l = Array.from({ length: w }, (_, i) => get(at + i * z)); return w > 1 ? l : l[0]; }
      if (t === 41) return list('token', at)[0]; if (t === 50) return list('string', at)[0]; if (t === 40) return list('path', at)[0]; if (t === 48) { const n = u8(at); return Array.from({ length: n }, (_, i) => d.getFloat64(at + 8 + i * 8, true)); } if (t === 32) return op('token', at); if (t === 33) return op('string', at); if (t === 34) return op('path', at); if (t === 35) return op('ref', at); if (t === 55) return op('payload', at); if (t === 47) return [item('payload', at)[0]];
      if (t === 45) { const o = {}, n = u8(at); for (let i = 0; i < n; i++) o[strings[d.getUint32(at + 8 + i * 8, true)]] = strings[d.getUint32(at + 12 + i * 8, true)]; return o; }
      if (t === 46) { const o = jump(at), T = from(o), v = jump(o + 8), n = u8(v), r = {}; if (n) r[T ? T[0] : 0] = from(v + 8); return r; }      // the first of its moments is enough
      return null;
    }
    const L = new Map(), ns = u8(S.SPECS), a = ints(S.SPECS + 8, ns), f = ints(ints.end, ns); for (let i = 0; i < ns; i++) { const o = {}; for (let k = f[i]; k < sets.length && sets[k] >= 0; k++) { const j = sets[k], n = token[names[j]]; if (n === 'customData' || n === 'documentation' || n === 'assetInfo') continue; const lo = reps.getUint32(j * 8, true), hi = reps.getUint32(j * 8 + 4, true); let v, done = false; Object.defineProperty(o, n, { enumerable: true, configurable: true, get: () => done ? v : (done = true, v = value(lo, hi)) }); } L.set(paths[a[i]], o); } return L;      // read when somebody asks: most of a file is never needed
  }
  async function unzip(b) {                                    // name -> bytes
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), o = new Map(); let e = b.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) die('This USDZ file is damaged');
    for (let i = 0, n = d.getUint16(e + 10, true), p = d.getUint32(e + 16, true); i < n; i++) { const how = d.getUint16(p + 10, true), l = d.getUint32(p + 20, true), k = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true), name = text(b.subarray(p + 46, p + 46 + k)), s = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true); p += 46 + k + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); if (!/\.usd[ac]?$/i.test(name)) continue; const raw = b.subarray(s, s + l); o.set(name, how ? await inflate(raw, 'deflate-raw') : raw); } return o;
  }
  function solid(type, f) {                                    // the simple shapes USD knows by name
    const P = [], count = [], index = [], n = 48, ring = l => { l.forEach(([r, h]) => { for (let i = 0; i < n; i++) P.push(r * Math.cos(i / n * 2 * Math.PI), r * Math.sin(i / n * 2 * Math.PI), h); }); for (let j = 0; j + 1 < l.length; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; count.push(4); index.push(j * n + i, j * n + k, j * n + n + k, j * n + n + i); } }, half = (r, a, z, up) => Array.from({ length: a + 1 }, (_, i) => { const t = (up ? i / a : 1 - i / a) * Math.PI / 2; return [r * Math.cos(t), z + (up ? 1 : -1) * r * Math.sin(t)]; }), r = f('radius', type === 'Capsule' ? .5 : 1), h = f('height', type === 'Capsule' ? 1 : 2) / 2;
    if (type === 'Cube') { const s = f('size', 2) / 2; for (const z of [-s, s]) P.push(-s, -s, z, s, -s, z, s, s, z, -s, s, z); for (const q of [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) { count.push(4); index.push(...q); } }
    else if (type === 'Plane') { const w = f('width', 2) / 2, l = f('length', 2) / 2; P.push(-w, -l, 0, w, -l, 0, w, l, 0, -w, l, 0); count.push(4); index.push(0, 1, 2, 3); }
    else if (type === 'Sphere') ring([...half(r, 16, 0, false), ...half(r, 16, 0, true).slice(1)]); else if (type === 'Capsule') ring([...half(r, 12, -h, false), ...half(r, 12, h, true)]); else ring([[0, -h], [r, -h], ...(type === 'Cone' ? [[0, h]] : [[r, h], [0, h]])]);
    const a = f('axis', type === 'Cube' || type === 'Sphere' ? 'Z' : 'Z'); return { P: Float64Array.from(P), count, index, M: a === 'X' ? spin(1, 90) : a === 'Y' ? spin(0, -90) : I4 };
  }
  async function usd(b, name, near) {
    const open = b => text(b.subarray(0, 8)) === 'PXR-USDC' ? usdc(b) : text(b.subarray(0, 5)) === '#usda' ? usda(b) : die('This USD file is written in a way Relief does not know'), files = new Map(near), base = s => s.split(/[\\/]/).pop().toLowerCase(), layers = new Map(), lost = new Set(); let first = b;
    if (b[0] === 80 && b[1] === 75) { const z = await unzip(b); if (!z.size) die('There is no model in this USDZ file'); for (const [k, v] of z) files.set(base(k), v); [name, first] = z.entries().next().value; }
    const layer = (n, bytes) => { const k = base(n); if (!layers.has(k)) { const f = bytes || files.get(k); if (!f) { lost.add(n.split(/[\\/]/).pop()); return null; } layers.set(k, open(f)); } return layers.get(k); }, main = layer(name, first);
    const stack = (L, deep = 0) => !L ? [] : [L, ...(deep > 8 ? [] : ARC((L.get('/') || {}).subLayers).flatMap(s => stack(layer(s.asset || s), deep + 1)))], stacks = new Map(), of = L => stacks.get(L) || (stacks.set(L, stack(L)), stacks.get(L)), home = L => (L.get('/') || {}).defaultPrim;
    function sites(S, p, deep = 0) {                           // every place that says something about a prim, the strongest first
      const own = S.filter(L => L.has(p)).map(L => ({ S, L, p })), out = [...own]; if (deep > 24) return out; const all = k => own.flatMap(s => ARC(s.L.get(p)[k])), pick = Object.assign({}, ...own.map(s => s.L.get(p).variantSelection || s.L.get(p).variants).filter(Boolean).reverse());
      for (const q of [...all('inheritPaths'), ...all('inherits')]) out.push(...sites(S, q.path || q, deep + 1)); for (const k in pick) out.push(...sites(S, p + '{' + k + '=' + pick[k] + '}', deep + 1));
      for (const r of [...all('references'), ...all('payload')]) { if (!r || typeof r !== 'object') continue; const L = r.asset ? layer(r.asset) : null, T = r.asset ? L && of(L) : S; if (!T) continue; const q = r.path || (home(T[0]) ? '/' + home(T[0]) : ''); if (q) out.push(...sites(T, q, deep + 1)); } for (const q of all('specializes')) out.push(...sites(S, q.path || q, deep + 1)); return out;
    }
    const parts = [], first1 = o => o && typeof o === 'object' ? o[Object.keys(o).sort((a, b) => a - b)[0]] : o; let budget = 0;
    function walk(Q, m, hidden, deep = 0) {
      if (deep > 64 || !Q.some(s => s.L.get(s.p).specifier === 'def') || Q.map(s => s.L.get(s.p).active).find(v => v !== undefined && v !== null) === 0) return; const field = k => { for (const s of Q) { const v = s.L.get(s.p)[k]; if (v !== undefined && v !== null && v !== '') return v; } }, attr = (n, k = 'default') => { for (const s of Q) { const f = s.L.get(s.p + '.' + n); if (!f) continue; let v = f[k]; if (k === 'default' && (v === undefined || v === null)) v = first1(f.timeSamples); if (v !== undefined && v !== null) return v; } };
      const type = field('typeName'), order = attr('xformOpOrder') || []; let M = m;
      for (let n of order) { if (n === '!resetXformStack!') { M = TOP; continue; } const inv = n.startsWith('!invert!'); if (inv) n = n.slice(8); const v = attr(n), k = n.split(':')[1]; if (v === undefined) continue; let o = k === 'translate' ? move(v) : k === 'scale' ? scale(v) : k === 'orient' ? quat(typed(Q, n) ? [v[1], v[2], v[3], v[0]] : v) : k === 'transform' ? flip(Array.from(v)) : /^rotate[XYZ]$/.test(k) ? spin('XYZ'.indexOf(k[6]), v) : /^rotate[XYZ]{3}$/.test(k) ? euler(v, k.slice(6)) : k === 'translateX' ? move([v, 0, 0]) : k === 'translateY' ? move([0, v, 0]) : k === 'translateZ' ? move([0, 0, v]) : I4; if (inv) o = invert(o); M = mul(M, o); }
      hidden = hidden || attr('visibility') === 'invisible' || /^(guide|proxy)$/.test(attr('purpose') || ''); const name = Q[0].p.split('/').pop();
      if (type === 'Mesh') {
        const P = attr('points'), count = attr('faceVertexCounts'), index = attr('faceVertexIndices'); if (P && count && index && index.length) {
          const kind = v => ({ constant: 'all', uniform: 'face', faceVarying: 'corner' })[v] || 'point', layerOf = (n, d) => { const a = attr(n); return a && a.length ? { a, ix: attr(n + ':indices') || null, per: kind(attr(n, 'interpolation') || d) } : null; }, named = () => { for (const s of Q) for (const [k, f] of s.L) if (k.startsWith(s.p + '.primvars:') && /^(texCoord2|float2)[fhd]?\[\]$/.test(f.typeName) && !k.endsWith(':indices')) return k.slice(s.p.length + 1); }, st = attr('primvars:st') ? 'primvars:st' : named();
          parts.push({ name, hidden, P, count, index, normal: layerOf('primvars:normals') || layerOf('normals'), uv: st ? layerOf(st) : null, M, left: attr('orientation') === 'leftHanded' });
        }
      } else if (/^(Cube|Sphere|Cylinder|Cone|Capsule|Plane)$/.test(type)) { const s = solid(type, (n, d) => { const v = attr(n); return v === undefined ? d : v; }); parts.push({ ...s, name, hidden, M: mul(M, s.M), normal: null, uv: null }); }
      else if (type === 'PointInstancer') {                    // the same few things many times
        const at = attr('positions') || [], which = attr('protoIndices') || [], turn = attr('orientations'), size = attr('scales'), text = typed(Q, 'orientations'), rel = attr('prototypes', 'targetPaths') || [], root = Q[0], proto = rel.map(r => { const s = Q.find(s => r === s.p || r.startsWith(s.p + '/')) || root; return r.startsWith(s.p + '/') ? r.slice(s.p.length + 1).split('/').reduce((l, n) => child(l, n), Q) : sites(s.S, r); });
        for (let i = 0; i < which.length && budget < 4e6; i++) { const p = proto[which[i]]; if (!p || !p.length) continue; const n = parts.length, q = turn && [0, 1, 2, 3].map(k => turn[i * 4 + k]); walk(p, mul(M, move([at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]), q ? quat(text ? [q[1], q[2], q[3], q[0]] : q) : I4, size ? scale([size[i * 3], size[i * 3 + 1], size[i * 3 + 2]]) : I4), hidden, deep + 1); for (let j = n; j < parts.length; j++) budget += parts[j].index.length; } return;
      }
      const names = [...new Set(Q.flatMap(s => s.L.get(s.p).primChildren || []))]; for (const n of names) walk(child(Q, n), M, hidden, deep + 1);
    }
    const child = (Q, n) => Q.flatMap(s => sites([s.L], join(s.p, n))), typed = (Q, n) => { for (const s of Q) { const f = s.L.get(s.p + '.' + n); if (f && (f.default !== undefined || f.timeSamples)) return s.L.words; } return false; };      // text writes the real part of a turn first, binary last
    for (const L of layers.values()) L.words = undefined; const TOP = I4, base0 = of(main); const mark = () => { for (const [k, L] of layers) if (L.words === undefined) { const f = k === base(name) ? first : files.get(k); L.words = f && f[0] === 35; } }; mark();
    const names = [...new Set(base0.flatMap(L => (L.get('/') || {}).primChildren || []))], head = k => { for (const L of base0) { const v = (L.get('/') || {})[k]; if (v !== undefined && v !== null) return v; } }; for (const n of names) { const Q = sites(base0, '/' + n); mark(); walk(Q, TOP, false); }
    if (!parts.length && lost.size) die('This file points at other files. Choose them all together: ' + [name.split(/[\\/]/).pop(), ...lost].slice(0, 5).join(', ')); return { parts, up: String(head('upAxis') || 'Y').toLowerCase(), lost: [...lost] };
  }
  // ---- From polygons to what the graphics card draws.
  const UP = { x: [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], y: I4, z: [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1] };      // which way is up in the file
  class Table {                                                // numbers in, a number out: the place of a key of k numbers, or a new one
    constructor(k, n) { this.k = k; this.size = 1 << Math.max(10, Math.ceil(Math.log2(n * 2 + 2))); this.slot = new Int32Array(this.size).fill(-1); this.key = new Int32Array(k * Math.max(1024, n)); this.n = 0; }
    at(...v) {
      const { k } = this; let h = 0; for (let i = 0; i < k; i++) h = Math.imul(h ^ v[i], 0x9E3779B1) ^ (h >>> 15); h ^= h >>> 13; let s = h & this.size - 1; for (;; s = s + 1 & this.size - 1) { const e = this.slot[s]; if (e < 0) break; let i = 0; while (i < k && this.key[e * k + i] === v[i]) i++; if (i === k) { this.fresh = false; return e; } }
      if ((this.n + 1) * k > this.key.length) { const a = new Int32Array(this.key.length * 2); a.set(this.key); this.key = a; } for (let i = 0; i < k; i++) this.key[this.n * k + i] = v[i]; this.slot[s] = this.n; this.fresh = true; if (this.n * 1.6 > this.size) { this.n++; this.larger(); return this.n - 1; } return this.n++;
    }
    larger() { const { k, key, n } = this; this.size *= 2; this.slot = new Int32Array(this.size).fill(-1); for (let e = 0; e < n; e++) { let h = 0; for (let i = 0; i < k; i++) h = Math.imul(h ^ key[e * k + i], 0x9E3779B1) ^ (h >>> 15); h ^= h >>> 13; let s = h & this.size - 1; while (this.slot[s] >= 0) s = s + 1 & this.size - 1; this.slot[s] = e; } }
  }
  const F1 = new Float32Array(1), B1 = new Int32Array(F1.buffer), bits = v => { F1[0] = v; return B1[0]; };
  function build({ parts, up }, { most = 3e5, axis } = {}) {
    let Q = parts.filter(p => !p.hidden); if (!Q.length) Q = parts; const lod = Q.some(p => /lod_?0/i.test(p.name)); Q = Q.filter(p => !/^(UCX|UBX|USP|UCP)_/.test(p.name) && !(lod && /lod_?[1-9]/i.test(p.name))); const turn = axis ? UP[axis] : typeof up === 'string' ? UP[up] || I4 : up;
    let tris = 0; for (const p of Q) for (const c of p.count) if (c > 2) tris += c - 2; if (!tris) die('There is no surface in this file'); if (tris > 4e6) die('This model is too heavy: ' + (tris / 1e6).toFixed(1) + ' million triangles, 4 at most');
    // corners: place, normal, uv
    const C = new Float32Array(tris * 9), CN = new Float32Array(tris * 9), CU = new Float32Array(tris * 6), W = new Int32Array(tris * 3), has = new Uint8Array(tris), weld = new Table(3, tris / 2 + 1000 | 0); let t = 0, anyUv = 0; const box = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30], out = [0, 0, 0];
    for (const p of Q) {
      const M = mul(turn, p.M), N = flip(invert(M)), mirror = det(M) < 0 !== !!p.left, { P, count, index } = p, np = P.length / 3, get = (l, w) => l && l.a.length >= w ? (corner, face, point) => { let i = l.of ? l.of[corner] : l.per === 'corner' ? corner : l.per === 'face' ? face : l.per === 'all' ? 0 : point; if (l.ix) i = l.ix[i]; return i >= 0 && (i + 1) * w <= l.a.length ? i * w : -1; } : null, nAt = get(p.normal, 3), uAt = get(p.uv, 2), from = t, Pw = new Float32Array(P.length);
      for (let i = 0; i < np; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let k = 0; k < 3; k++) Pw[i * 3 + k] = M[k * 4] * x + M[k * 4 + 1] * y + M[k * 4 + 2] * z + M[k * 4 + 3]; } let at = 0;
      for (let f = 0; f < count.length; f++) {
        const c = count[f]; if (c < 3) { at += c; continue; } let good = true; for (let j = 0; j < c; j++) if (!(index[at + j] >= 0 && index[at + j] < np)) good = false; if (!good) { at += c; continue; }
        const ear = c === 3 ? [0, 1, 2] : cut(Pw, index, at, c); for (let e = 0; e < ear.length; e += 3) {
          for (let j = 0; j < 3; j++) { const q = at + ear[e + (mirror ? 2 - j : j)], v = index[q], o = t * 9 + j * 3; for (let k = 0; k < 3; k++) { const s = C[o + k] = Pw[v * 3 + k]; if (s < box[k]) box[k] = s; if (s > box[k + 3]) box[k + 3] = s; } if (nAt) { const a = nAt(q, f, v); if (a >= 0) { const { a: n } = p.normal; for (let k = 0; k < 3; k++) out[k] = N[k * 4] * n[a] + N[k * 4 + 1] * n[a + 1] + N[k * 4 + 2] * n[a + 2]; const l = Math.hypot(...out); if (l > 0) for (let k = 0; k < 3; k++) CN[o + k] = out[k] / l; } } if (uAt) { const a = uAt(q, f, v); if (a >= 0) { CU[t * 6 + j * 2] = p.uv.a[a]; CU[t * 6 + j * 2 + 1] = p.uv.a[a + 1]; } } }
          t++;
        } at += c;
      }
      // a closed piece whose volume is negative was written inside out
      let vol = 0, whole = 0; const sum = [0, 0, 0], o0 = from * 9; for (let i = from; i < t; i++) { const n = side(C, i), o = i * 9; vol += n[0] * (C[o] - C[o0]) + n[1] * (C[o + 1] - C[o0 + 1]) + n[2] * (C[o + 2] - C[o0 + 2]); whole += Math.hypot(...n); for (let k = 0; k < 3; k++) sum[k] += n[k]; }
      if (vol < 0 && Math.hypot(...sum) < whole * 1e-3) for (let i = from; i < t; i++) for (const [A, w] of [[C, 3], [CN, 3], [CU, 2]]) for (let k = 0; k < w; k++) { const p = i * w * 3 + w + k, v = A[p]; A[p] = A[p + w]; A[p + w] = v; }
      // normals that point the other way than the corners turn: the corners are right
      if (nAt) { let s = 0; for (let i = from; i < t; i++) { const n = side(C, i); const d = n[0] * (CN[i * 9] + CN[i * 9 + 3] + CN[i * 9 + 6]) + n[1] * (CN[i * 9 + 1] + CN[i * 9 + 4] + CN[i * 9 + 7]) + n[2] * (CN[i * 9 + 2] + CN[i * 9 + 5] + CN[i * 9 + 8]); s += d; } if (s < 0) for (let i = from * 9; i < t * 9; i++) CN[i] = -CN[i]; for (let i = from; i < t; i++) { const n = side(C, i); for (let o = i * 9; o < i * 9 + 9; o += 3) if (n[0] * CN[o] + n[1] * CN[o + 1] + n[2] * CN[o + 2] < 0) CN[o] = CN[o + 1] = CN[o + 2] = 0; } }      // one that still looks behind its own triangle is made again below
      if (uAt) { let a = 0; for (let i = from; i < t; i++) a += Math.abs(area(CU, i)); if (a > 1e-9) { has.fill(1, from, t); anyUv += t - from; } }
    }
    tris = t; if (!tris) die('There is no surface in this file'); const [x0, y0, z0, x1, y1, z1] = box, S = [x1 - x0, y1 - y0, z1 - z0], s = Math.min(2.2 / (S[1] || 1e-9), 2.9 / (Math.hypot(S[0], S[2]) || 1e-9)); if (!(s > 0 && s < 1e12)) die('This model has no size');
    for (let i = 0; i < tris * 9; i += 3) { C[i] = (C[i] - (x0 + x1) / 2) * s; C[i + 1] = (C[i + 1] - y0) * s - 1; C[i + 2] = (C[i + 2] - (z0 + z1) / 2) * s; } const sunk = stand(C, tris, S[1] * s); if (sunk) for (let i = 1; i < tris * 9; i += 3) C[i] -= sunk; for (let i = 0; i < tris * 3; i++) W[i] = weld.at(bits(C[i * 3] + 0), bits(C[i * 3 + 1] + 0), bits(C[i * 3 + 2] + 0));
    shade(C, CN, W, weld.n, tris);
    { let w = 0, u = 0; for (let i = 0; i < tris; i++) if (has[i]) { w += Math.hypot(...side(C, i)) / 2; u += Math.abs(area(CU, i)); } for (let i = 0; i < tris; i++) if (has[i] && Math.abs(area(CU, i)) * w < Math.hypot(...side(C, i)) / 2 * u * 1e-4) has[i] = 0; }      // a face whose uv are one point or one line would show a smear
    // no usable uv: straight through the box, the way the cube has them
    const TAU = 2 * Math.PI; for (let i = 0; i < tris; i++) if (!has[i]) { const n = side(C, i), a = Math.abs(n[0]) > Math.abs(n[1]) ? Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2, d = n[a] < 0 ? -1 : 1; for (let j = 0; j < 3; j++) { const o = i * 9 + j * 3, x = C[o], y = C[o + 1], z = C[o + 2]; CU[i * 6 + j * 2] = (a === 0 ? -z * d : a === 1 ? x : x * d) / TAU; CU[i * 6 + j * 2 + 1] = (a === 1 ? -z * d : y) / TAU; } }
    // a tile of the material keeps a sensible size whatever the uv of the file are worth: only whole steps, so that what repeats still does
    let aw = 0, au = 0; for (let i = 0; i < tris; i++) if (has[i]) { aw += Math.hypot(...side(C, i)) / 2; au += Math.abs(area(CU, i)); } if (au > 0) { const R = Math.sqrt(aw / au) / TAU, k = R < .22 ? 1 / Math.round(.45 / R) : R > .9 ? Math.round(R / .5) : 1; if (k !== 1) for (let i = 0; i < tris; i++) if (has[i]) for (let j = 0; j < 6; j++) CU[i * 6 + j] *= k; }
    // points that are the same in every way are one
    const same = new Table(7, tris * 1.2 | 0), X = new Int32Array(tris * 3), V = new List(Float32Array, 9 * 4096), Vw = new List(Int32Array, 4096); for (let i = 0; i < tris; i++) { const h = area(CU, i) < 0 ? 1 : 0; for (let j = 0; j < 3; j++) { const c = i * 3 + j, o = c * 3, u = CU[c * 2], v = CU[c * 2 + 1], e = same.at(W[c], Math.round(CN[o] * 400), Math.round(CN[o + 1] * 400), Math.round(CN[o + 2] * 400), bits(u + 0), bits(v + 0), h); X[c] = e; if (same.fresh) { V.push(C[o]); V.push(C[o + 1]); V.push(C[o + 2]); V.push(CN[o]); V.push(CN[o + 1]); V.push(CN[o + 2]); V.push(u); V.push(v); V.push(h); Vw.push(W[c]); } } }
    const fine = split(V, Vw, X, weld.n, Math.max(tris, most)), made = finish(fine), h = (y1 - y0) * s - sunk, r = Math.hypot(S[0], S[2]) * s / 2;
    return { ...made, info: { triangles: tris, drawn: made.X.length / 3, uv: anyUv > tris / 2, height: h, radius: r, middle: [0, h / 2 - 1, 0], size: S.map(v => v * s), spots: spots(C, tris) } };
  }
  const side = (C, i) => { const o = i * 9, ax = C[o + 3] - C[o], ay = C[o + 4] - C[o + 1], az = C[o + 5] - C[o + 2], bx = C[o + 6] - C[o], by = C[o + 7] - C[o + 1], bz = C[o + 8] - C[o + 2]; return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; }, area = (U, i) => { const o = i * 6; return ((U[o + 2] - U[o]) * (U[o + 5] - U[o + 1]) - (U[o + 4] - U[o]) * (U[o + 3] - U[o + 1])) / 2; };
  function cut(P, index, at, c) {                              // a polygon into triangles, dents included
    let nx = 0, ny = 0, nz = 0; for (let i = 0; i < c; i++) { const a = index[at + i] * 3, b = index[at + (i + 1) % c] * 3; nx += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); ny += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); nz += (P[a] - P[b]) * (P[a + 1] + P[b + 1]); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), [u, v, g] = ax > ay && ax > az ? [1, 2, nx] : ay > az ? [2, 0, ny] : [0, 1, nz], X = [], Y = [], o = [], d = g < 0 ? -1 : 1; for (let i = 0; i < c; i++) { const p = index[at + i] * 3; X.push(P[p + u] * d); Y.push(P[p + v]); }
    const L = Array.from({ length: c }, (_, i) => i), turn = (a, b, e) => (X[b] - X[a]) * (Y[e] - Y[a]) - (X[e] - X[a]) * (Y[b] - Y[a]); if (c === 4) return turn(0, 1, 2) > 0 && turn(0, 2, 3) > 0 ? [0, 1, 2, 0, 2, 3] : turn(1, 2, 3) > 0 && turn(1, 3, 0) > 0 ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
    let round = true; for (let i = 0; i < c && round; i++) if (turn(i, (i + 1) % c, (i + 2) % c) < 0) round = false; if (round || c > 2000) { for (let i = 1; i + 1 < c; i++) o.push(0, i, i + 1); return o; }
    while (L.length > 3) { let best = -1, top = -1e30; for (let i = 0; i < L.length; i++) { const a = L[(i + L.length - 1) % L.length], b = L[i], e = L[(i + 1) % L.length], s = turn(a, b, e); if (s <= 0) continue; let free = true; for (const q of L) if (q !== a && q !== b && q !== e && !(X[q] === X[a] && Y[q] === Y[a]) && !(X[q] === X[b] && Y[q] === Y[b]) && !(X[q] === X[e] && Y[q] === Y[e]) && turn(a, b, q) >= 0 && turn(b, e, q) >= 0 && turn(e, a, q) >= 0) { free = false; break; } if (!free) continue; const long = (X[e] - X[a]) ** 2 + (Y[e] - Y[a]) ** 2; if (-long > top) { top = -long; best = i; } } if (best < 0) best = 0; o.push(L[(best + L.length - 1) % L.length], L[best], L[(best + 1) % L.length]); L.splice(best, 1); }
    o.push(...L); return o;
  }
  function shade(C, CN, W, nw, tris) {                         // normals where the file has none: smooth, but not over an edge of more than 40 degrees
    const need = new Uint8Array(tris * 3); let any = 0; for (let i = 0; i < tris * 3; i++) if (!CN[i * 3] && !CN[i * 3 + 1] && !CN[i * 3 + 2]) { need[i] = 1; any++; } if (!any) return; const N = new Float32Array(tris * 3), U = new Float32Array(tris * 3), start = new Int32Array(nw + 1), list = new Int32Array(tris * 3), lim = Math.cos(40 * D);
    for (let i = 0; i < tris; i++) { const n = side(C, i), l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) { N[i * 3 + k] = n[k]; U[i * 3 + k] = n[k] / l; } } for (let i = 0; i < tris * 3; i++) start[W[i] + 1]++; for (let i = 0; i < nw; i++) start[i + 1] += start[i]; const fill = start.slice(); for (let i = 0; i < tris * 3; i++) list[fill[W[i]]++] = i / 3 | 0;
    for (let i = 0; i < tris * 3; i++) if (need[i]) { const f = (i / 3 | 0) * 3, w = W[i]; let x = 0, y = 0, z = 0; for (let e = start[w], end = Math.min(start[w + 1], e + 400); e < end; e++) { const g = list[e] * 3; if (U[f] * U[g] + U[f + 1] * U[g + 1] + U[f + 2] * U[g + 2] >= lim || g === f) { x += N[g]; y += N[g + 1]; z += N[g + 2]; } } const l = Math.hypot(x, y, z); CN[i * 3] = l ? x / l : 0; CN[i * 3 + 1] = l ? y / l : 1; CN[i * 3 + 2] = l ? z / l : 0; }
  }
  function split(V, Vw, X, nw, most) {                         // long edges in two, until the points are close enough. Both sides of an edge do the same, so nothing tears
    const len = (a, b) => { const v = V.a; return Math.hypot(v[a * 9] - v[b * 9], v[a * 9 + 1] - v[b * 9 + 1], v[a * 9 + 2] - v[b * 9 + 2]); }; let sum = 0; for (let i = 0; i < X.length; i += 3) { const a = len(X[i], X[i + 1]), b = len(X[i + 1], X[i + 2]), c = len(X[i + 2], X[i]), p = (a + b + c) / 2; sum += Math.sqrt(Math.max(0, p * (p - a) * (p - b) * (p - c))); } let L = Math.max(.006, Math.sqrt(sum / most / .433) * 1.35);
    for (let pass = 0; pass < 14; pass++) {
      const mid = new Table(2, X.length), wm = new Table(2, X.length), mv = new List(Int32Array, 4096), ww = new List(Int32Array, 4096), half = (a, b) => { if (len(a, b) <= L) return -1; const e = mid.at(Math.min(a, b), Math.max(a, b)); if (!mid.fresh) return mv.a[e]; const wa = Vw.a[a], wb = Vw.a[b], w = wm.at(Math.min(wa, wb), Math.max(wa, wb)); if (wm.fresh) ww.push(nw++); const n = Vw.n; Vw.push(ww.a[w]); for (let k = 0; k < 9; k++) V.push(k === 8 ? V.a[a * 9 + 8] : (V.a[a * 9 + k] + V.a[b * 9 + k]) / 2); const o = n * 9, l = Math.hypot(V.a[o + 3], V.a[o + 4], V.a[o + 5]) || 1; for (let k = 3; k < 6; k++) V.a[o + k] /= l; mv.push(n); return n; }, Y = new List(Int32Array, X.length * 2);
      const put = (a, b, c) => { Y.push(a); Y.push(b); Y.push(c); }; for (let i = 0; i < X.length; i += 3) { const a = X[i], b = X[i + 1], c = X[i + 2], p = half(a, b), q = half(b, c), r = half(c, a), n = (p >= 0) + (q >= 0) + (r >= 0); if (!n) put(a, b, c); else if (n === 3) { put(a, p, r); put(p, b, q); put(r, q, c); put(p, q, r); } else if (n === 1) { if (p >= 0) { put(a, p, c); put(p, b, c); } else if (q >= 0) { put(a, b, q); put(a, q, c); } else { put(a, b, r); put(r, b, c); } } else { const [e, f, g, s, u] = p < 0 ? [a, b, c, q, r] : q < 0 ? [b, c, a, r, p] : [c, a, b, p, q]; put(s, g, u); if (len(e, s) < len(f, u)) { put(e, f, s); put(e, s, u); } else { put(e, f, u); put(f, s, u); } } }
      const before = X.length; X = Y.all.slice(); if (X.length === before || X.length / 3 > most * 1.5) break;
    }
    return { V, Vw, X, nw };
  }
  function finish({ V, Vw, X, nw }) {                          // which way u runs, how wide a turn is, and how far the relief may push: not at all where two pieces meet
    const n = Vw.n, v = V.a, T = new Float32Array(n * 3), sw = new Float32Array(n), su = new Float32Array(n), O = new Float32Array(n * 14), TAU = 2 * Math.PI;
    for (let i = 0; i < X.length; i += 3) { const a = X[i] * 9, b = X[i + 1] * 9, c = X[i + 2] * 9, u1 = v[b + 6] - v[a + 6], v1 = v[b + 7] - v[a + 7], u2 = v[c + 6] - v[a + 6], v2 = v[c + 7] - v[a + 7], d = u1 * v2 - u2 * v1, g = Math.sign(d) || 1, e = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) { e[k] = v[b + k] - v[a + k]; e[k + 3] = v[c + k] - v[a + k]; } const w = Math.hypot(e[1] * e[5] - e[2] * e[4], e[2] * e[3] - e[0] * e[5], e[0] * e[4] - e[1] * e[3]); for (let j = 0; j < 3; j++) { const p = X[i + j]; for (let k = 0; k < 3; k++) T[p * 3 + k] += (e[k] * v2 - e[k + 3] * v1) * g; sw[p] += w; su[p] += Math.abs(d); } }
    const seen = new Int32Array(nw).fill(-1), far = new Float32Array(n).fill(9), seam = new Uint8Array(nw); for (let i = 0; i < n; i++) { const w = Vw.a[i]; if (seen[w] >= 0) seam[w] = 1; else seen[w] = i; } const wide = .07; let list = []; for (let i = 0; i < n; i++) if (seam[Vw.a[i]]) far[i] = 0;
    for (let pass = 0, go = true, last = X.length - 3; go && pass < 8; pass++) { go = false; for (let q = 0; q <= last; q += 3) for (let i = pass & 1 ? last - q : q, j = 0; j < 3; j++) { const a = X[i + j], b = X[i + (j + 1) % 3]; if (far[a] >= wide && far[b] >= wide) continue; const l = Math.hypot(v[a * 9] - v[b * 9], v[a * 9 + 1] - v[b * 9 + 1], v[a * 9 + 2] - v[b * 9 + 2]); if (far[a] + l < far[b] - 1e-5) { far[b] = far[a] + l; go = true; } else if (far[b] + l < far[a] - 1e-5) { far[a] = far[b] + l; go = true; } } }
    let aw = 0, au = 0; for (let i = 0; i < n; i++) { aw += sw[i]; au += su[i]; } const mean = Math.sqrt(aw / (au || 1)) / TAU;
    for (let i = 0; i < n; i++) {
      const o = i * 14, p = i * 9, nx = v[p + 3], ny = v[p + 4], nz = v[p + 5]; for (let k = 0; k < 6; k++) O[o + k] = v[p + k]; let x = T[i * 3], y = T[i * 3 + 1], z = T[i * 3 + 2]; const d = x * nx + y * ny + z * nz; x -= d * nx; y -= d * ny; z -= d * nz; let l = Math.hypot(x, y, z); if (!(l > 1e-20)) { [x, y, z] = Math.abs(ny) < .9 ? [nz, 0, -nx] : [1, 0, 0]; l = Math.hypot(x, y, z) || 1; } const m = (v[p + 8] ? 2 : 1) / l;      // twice as long: the uv are a mirror picture here
      O[o + 6] = x * m; O[o + 7] = y * m; O[o + 8] = z * m; O[o + 9] = v[p + 6]; O[o + 10] = v[p + 7]; const f = Math.min(1, far[i] / wide); O[o + 11] = 1 + f * f * (3 - 2 * f); O[o + 12] = Math.max(mean / 4, Math.min(mean * 4, su[i] > 1e-20 ? Math.sqrt(sw[i] / su[i]) / TAU : mean)); O[o + 13] = 1;
    }
    return { V: O, X: Uint32Array.from(X) };
  }
  function stand(C, tris, h) {                                 // how far a tool or a corner hangs below what carries the object: the lowest level that has something on every side of its middle. That level goes on the floor, the rest goes in
    let x = 0, z = 0, w = 1e-12; for (let i = 0; i < tris; i++) { const o = i * 9, a = Math.hypot(...side(C, i)) / 3; x += a * (C[o] + C[o + 3] + C[o + 6]); z += a * (C[o + 2] + C[o + 5] + C[o + 8]); w += 3 * a; } x /= w; z /= w;
    const N = 72, low = new Float32Array(N).fill(1e9); let mid = 1e9; for (let o = 0; o < tris * 9; o += 3) { const y = C[o + 1] + 1; if (y > .15 * h) continue; const a = C[o] - x, b = C[o + 2] - z; if (a * a + b * b < 4e-4) mid = Math.min(mid, y); else { const k = Math.min(N - 1, (Math.atan2(b, a) / Math.PI + 1) / 2 * N | 0); if (y < low[k]) low[k] = y; } }
    for (const y of [...low].filter(y => y < 1e9).sort((a, b) => a - b)) { if (mid <= y) return mid; let gap = 0, run = 0; for (let i = 0; i < 2 * N; i++) { run = low[i % N] <= y ? 0 : run + 1; gap = Math.max(gap, run); } if (gap < N / 2) return y < .004 * h ? 0 : y; } return mid < 1e9 ? mid : 0;      // nothing carries it: its lowest point stays on the floor
  }
  function spots(C, tris) {                                    // four balls that fill about the same room: what shades the floor
    const n = Math.min(3000, tris), P = Array.from({ length: n }, (_, i) => { const o = (i * tris / n | 0) * 9; return [0, 1, 2].map(k => (C[o + k] + C[o + 3 + k] + C[o + 6 + k]) / 3); }); let M = [0, .33, .66, .99].map(f => P[f * (n - 1) | 0].slice()), R = [];
    for (let k = 0; k < 12; k++) { const s = M.map(() => [0, 0, 0, 0, 0]); for (const p of P) { let b = 0, d = 1e9; M.forEach((m, i) => { const e = (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2; if (e < d) { d = e; b = i; } }); s[b][3]++; s[b][4] += d; for (let j = 0; j < 3; j++) s[b][j] += p[j]; } R = s.map(q => q[3] ? Math.sqrt(q[4] / q[3]) : 0); M = M.map((m, i) => s[i][3] ? [0, 1, 2].map(j => s[i][j] / s[i][3]) : m); } return M.map((m, i) => [...m, Math.max(.05, R[i])]);
  }
  // ---- What the page asks for.
  const KNOWN = /\.(obj|fbx|usd|usda|usdc|usdz)$/i;
  async function parse(files) {                                // [{ name, b }]: the first one that is a model; the others are what a USD file may point at
    const f = files.find(f => KNOWN.test(f.name)) || die('Relief opens OBJ, FBX, USD, USDA, USDC and USDZ'), ext = f.name.split('.').pop().toLowerCase(), near = files.map(q => [q.name.split(/[\\/]/).pop().toLowerCase(), q.b]); if (!f.b.length) die('This file is empty');
    if (ext === 'obj') return obj(f.b); if (ext === 'fbx') return fbx(f.b); if (files.filter(q => KNOWN.test(q.name)).length < 2) return usd(f.b, f.name, near); let last; for (const q of files.filter(q => /usd/i.test(q.name.split('.').pop())).sort((a, b) => a.b.length - b.b.length)) try { const r = await usd(q.b, q.name, near); if (r.parts.length && !r.lost.length) return r; last = r; } catch (e) { last = last || e; } if (last instanceof Error) throw last; return last;      // several files: the smallest one that finds all the others is the one that gathers them
  }
  async function work(files, how) { return build(await parse(files), how); }
  function read(files, how) {                                  // beside the page, in a thread that ends with the job and takes its memory along
    return Promise.all(files.map(async f => ({ name: f.name, b: new Uint8Array(await f.arrayBuffer()) }))).then(l => new Promise((ok, no) => {
      let w; const here = () => work(l, how).then(ok, no); try { w = new Worker(URL.createObjectURL(new Blob(['(' + model + ')(self); onmessage = async e => { try { const v = await MODEL.work(...e.data); postMessage({ v }, [v.V.buffer, v.X.buffer]); } catch (x) { postMessage({ bad: x.message }); } }'], { type: 'text/javascript' }))); } catch { return here(); }
      w.onerror = e => { e.preventDefault?.(); w.terminate(); here(); }; w.onmessage = e => { w.terminate(); e.data.bad ? no(Error(e.data.bad)) : ok(e.data.v); }; w.postMessage([l, how]);
    }));
  }
  root.MODEL = { read, work, parse, build, KNOWN };
})(typeof self !== 'undefined' ? self : globalThis);
