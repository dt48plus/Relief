
// ---- The same interface on real files. The list of the library stays in memory and the disk follows it; see src/files.rs for what a folder holds.
const api = async (name, args = {}, body) => { const r = await fetch('/api/' + name + '?' + new URLSearchParams(args), { method: 'POST', body }); if (!r.ok) throw Error(await r.text()); return r; };
const LATER = 7000;                                              // a deleted folder waits this long: "Undo" stays 6 seconds

class Relief extends Component {
  more() {
    super.more(); this.ROOT = 'Documents\\Relief'; this.src = {}; this.disk = new Map(); this.late = new Map(); this.queue = Promise.resolve(); Object.assign(this.state, { lib: [], open: 0, pickd: 0, env: 'studio' });
    const first = PBR.sample; PBR.sample = m => this.src[m] ? this.fetch(m) : first(m);
    const show = path => { const [name, folder] = path.slice(this.ROOT.length + 1).split('\\'); this.queue = this.queue.then(() => api('reveal', { name: name || '', folder: folder && !/\./.test(folder) ? folder : '' })).catch(e => this.say(e.message)); };
    Object.assign(this.go, { shoot: () => this.snapshot(), folder: () => show(this.home()), shelf: () => show(this.ROOT), menuOpen: () => { const m = this.state.menu; this.setState({ menu: null }); if (m) show(m.path); } });
  }
  sky() { const c = document.createElement('canvas'); c.width = 64; c.height = 32; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 32); [[0, '#cfd6dd'], [.5, '#a9adb0'], [1, '#4c4a48']].forEach(s => l.addColorStop(...s)); g.fillStyle = l; g.fillRect(0, 0, 64, 32); return c; }      // the light of "Photo" before there is one
  file(l) { return l.saved ? l.name : '~' + (l.key = l.key || Date.now().toString(36) + '-' + l.id); }      // a changed copy comes without a key

  async start() {
    const s = await (await api('start')).json(); this.ROOT = s.root; const p = { ...this.state.prefs, env: 'studio', ...s.prefs }; this.setState({ prefs: p, size: p.size, better: p.better, form: p.form === 'mine' ? 'ball' : p.form, env: p.env === 'mine' ? 'studio' : p.env, link: s.link, ...this.home3(p.form) }); this.ownStart(p); const lib = s.list.map((v, i) => {
      const own = v.file[0] !== '~', mat = 'on ' + v.photo, src = this.src[mat] = this.src[mat] || { mat, name: v.name, kind: v.kind, set: v.set || {}, real: v.real, quad: v.quad, photo: v.photo, size: v.size, at: new Set() }; src.at.add(v.file); (this.real = this.real || {})[mat] = v.real;
      const l = { id: i + 1, mat, name: own ? v.file : v.name, more: { ...v.more, mat }, saved: own, date: v.date, ...(own ? {} : { key: v.file.slice(1) }), painted: v.paint }; this.disk.set(v.file, l); return l;
    });
    this.setState({ lib, pickd: (lib[0] || {}).id || 0 }); if (s.now) await this.revive(s.now); if (s.photo) this.load(new File([await (await api('photo')).blob()], s.photo));
  }

  // ---- The day the window dies: what is on the screen is written a moment after each change, and comes back at the next start
  async note() {
    const l = this.item(), ed = l && this.src[l.mat] && this.changed() ? PBR.edits(l.mat) || 0 : -1; if (ed < 0) { if (this.noted) { this.noted = ''; await api('delete', { name: '~now' }); } return; }
    const put = (file, body) => api('save', { name: '~now', file }, body), t = JSON.stringify({ file: this.file(l), ed, more: this.now1() }); if (t === this.noted) return;
    if (ed && ed !== this.notedEd) await put('paint.bin', await PBR.strokes(ed)); await put('now.json', t); this.noted = t; this.notedEd = ed;
  }
  async revive({ file, ed, more }) {
    do await new Promise(r => setTimeout(r, 50)); while (!this.ready); const l = this.state.lib.find(l => this.file(l) === file);      // the list is known a moment after it is set
    if (l) try {
      await PBR.sample(l.mat); await this.bring(l.id, 'mat'); const a = ed ? await api('load', { name: '~now', file: 'paint.bin' }).then(r => r.arrayBuffer()) : null; this.take(l.mat, { ...more, mat: l.mat }, a ? PBR.given(new Float32Array(a)) : 0, l.id); this.say('Relief had stopped. Your last changes are back');
    } catch (e) { console.error(e); }
    this.noted = 'old';      // only now: until then a note would take the files away
  }

  // ---- Pixels go through memory shared with the program: four places, a request only says which one
  async pixels(name, args, bytes) {
    const m = await (this.shared = this.shared || new Promise((ok, no) => { chrome.webview.addEventListener('sharedbufferreceived', e => { const all = e.getBuffer(), place = all.byteLength / 4; ok({ all, place, free: [0, 1, 2, 3], line: [] }); }, { once: true }); api('room').catch(e => { this.shared = null; no(e); }); })), k = m.free.length ? m.free.pop() : await new Promise(ok => m.line.push(ok)), at = k * m.place;
    try { if (bytes.length > m.place) throw Error('too many pixels at once'); new Uint8Array(m.all, at, bytes.length).set(bytes); return await (await api(name, { ...args, at, bytes: bytes.length })).text(); } finally { const next = m.line.shift(); next ? next(k) : m.free.push(k); }
  }

  // ---- A picture of the 3D view, 3840 pixels on its long side, without the panels: the object stands in the middle
  async snapshot() {
    if (this.taking || !this.ready) return; this.taking = true; const { all } = this.state, b = this.el.board, v = all ? b : this.el.view, k = 3840 / Math.max(v.clientWidth, v.clientHeight), W = Math.round(v.clientWidth * k), H = Math.round(v.clientHeight * k), l = this.item(), t = new Date(), two = n => String(n).padStart(2, '0');
    const file = `${(l && this.safe(l.name)) || 'Relief'} ${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}.${two(t.getMinutes())}.${two(t.getSeconds())}.png`;
    try {
      const { sheet, at: [[x, y]] } = await PBR.snap(this.sights().map(c => all ? { ...c, x: (c.x - b.offsetLeft) * k, y: (c.y - b.offsetTop) * k, w: c.w * k, h: c.h * k } : { ...c, up: 0, fast: false }), W, H, 'stage'), c = new OffscreenCanvas(W, H); c.getContext('2d').drawImage(sheet, x, y, W, H, 0, 0, W, H); sheet.close();
      await api('screen', { file }, await c.convertToBlob()); this.say('Picture saved in the folder Screenshots');
    } catch (e) { this.say('No picture: ' + e.message); } this.taking = false;
  }

  // ---- One material and its photo
  born(m, had) {                                                 // just made: its pixels go to the disk at once, so that nothing is lost whatever happens next
    const key = Date.now().toString(36), name = '~' + key, photo = 'photo-' + key + '.png', src = this.src[m.mat] = { ...m, photo, at: new Set(), on: true };
    this.after(async () => { const { px, w, h, quad } = await had, id = await (await api('image', { name, file: photo, kind: 'png', w, h, n: 4, bits: 8 })).text(), step = Math.max(1, Math.floor(2e6 / w)); src.quad = quad; for (let y = 0; y < h; y += step) await this.pixels('rows', { id }, px.subarray(y * w * 4, Math.min(h, y + step) * w * 4)); await api('done', { id }); src.at.add(name); }); return key;
  }
  fetch(m) {                                                     // from the disk to the graphics card
    const s = this.src[m]; return s.got = s.got || api('load', { name: [...s.at][0], file: s.photo }).then(r => r.blob()).then(f => CUT.run('again', [f, s.quad, s.kind, s.set.eng || 1])).then(made => { made.up = [s.set.up || 0, s.set.upk ?? 100]; return PBR.add(m, s.name, made, { ...s.set }, 1024); }).then(() => { s.on = true; s.due = s.size > 1024; }).catch(e => { s.got = null; this.say('This material cannot be opened: its photo is gone'); throw e; });
  }
  async bring(id, tab) { const l = this.item(id); if (l && l.painted && !l.ed) { const a = await api('load', { name: this.file(l), file: 'paint.bin' }).then(r => r.arrayBuffer()).catch(() => null); if (a) l.ed = PBR.given(new Float32Array(a)); l.painted = false; } return Promise.resolve(super.bring(id, tab)).catch(() => {}); }
  still(k, l) {                                                  // a card whose material is not on the graphics card shows the picture of its folder
    const c = this.el[k]; if (!c || !c.clientWidth) return; const key = l.id + ' ' + l.date; if (this.held(k) === c && this.seen[k] === key) return; (this.holds = this.holds || {})[k] = c; this.seen[k] = key;
    (l.pic = l.pic || api('load', { name: this.file(l), file: 'preview.png' }).then(r => r.blob()).then(createImageBitmap)).then(b => { if (this.seen[k] !== key || this.el[k] !== c) return; const d = window.devicePixelRatio || 1, g = c.getContext('2d'); c.width = c.clientWidth * d; c.height = c.clientHeight * d; const n = Math.min(c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(b, (c.width - n) / 2, (c.height - n) / 2, n, n); }).catch(() => {});
  }

  // ---- The disk follows the list
  after(work) { return this.queue = this.queue.then(work).catch(e => this.say('Not written on the disk: ' + e.message)); }
  componentDidUpdate(p, was) { super.componentDidUpdate(p, was); if (was.mat !== this.state.mat || was.work !== this.state.work) this.keepSize(); clearTimeout(this.soon); if (!this.ending) this.soon = setTimeout(() => this.after(() => this.note()), 1200); if (was.lib !== this.state.lib) this.after(() => this.sync()); if (was.mat !== this.state.mat) { this.release(); this.after(() => this.sweep()); } }
  async sync() {
    const want = new Map(this.state.lib.map(l => [this.file(l), l])), gone = [...this.disk].filter(([f]) => !want.has(f));
    for (const [f, l] of want) {
      const was = this.disk.get(f); if (was === l) { this.late.delete(f); continue; } if (was && was.id !== l.id && this.late.has(f)) await this.bin(f); this.late.delete(f);      // the name of something just deleted: that goes first
      const old = l.saved && !this.disk.has(f) && gone.find(([, o]) => o.saved && o.id === l.id);
      if (old) { await api('rename', { from: old[0], to: f }); this.disk.delete(old[0]); for (const s of Object.values(this.src)) if (s.at.delete(old[0])) s.at.add(f); }      // its exported images move with it
      await this.write(f, l); this.disk.set(f, l);
    }
    for (const [f] of gone) if (this.disk.has(f) && !this.late.has(f)) { this.late.set(f, Date.now() + LATER); setTimeout(() => this.after(() => this.sweep()), LATER + 50); }
  }
  async sweep(all) {                                             // the material on the screen can still be saved: the last folder with its photo waits until another one is opened
    const s = this.src[this.state.mat], last = f => s && s.at.size === 1 && s.at.has(f); for (const [f, t] of [...this.late]) if (all || t <= Date.now() && !last(f)) await this.bin(f);
  }
  async bin(f) { this.late.delete(f); this.disk.delete(f); for (const s of Object.values(this.src)) s.at.delete(f); await api('delete', { name: f }); }
  async write(name, l) {
    const s = this.src[l.mat], put = (file, body) => api('save', { name, file }, body); if (!s) return; if (!s.at.has(name)) { await api('copy', { from: [...s.at][0], to: name, file: s.photo }); s.at.add(name); }
    if (l.ed) await put('paint.bin', await PBR.strokes(l.ed));
    if (l.mat === this.state.mat) await this.still1();
    if (PBR.has(l.mat) && (PBR.reading(l.mat) === (l.more.read || '') || !this.disk.has(name))) try { const n = 320, { sheet, at: [[x, y]] } = await PBR.snap([{ ...PBR.cook({ ...PBR.start(l.mat), ...l.more }), mat: l.mat, zoom: .84, rep: 1.5, aa: 2, ed: l.ed || 0 }], n), c = new OffscreenCanvas(n, n); c.getContext('2d').drawImage(sheet, x, y, n, n, 0, 0, n, n); sheet.close(); await put('preview.png', await c.convertToBlob()); } catch { }      // no picture when the graphics card stops at that moment: the material itself is written all the same
    await this.words(name, l);      // last: from here on it is a material
  }
  words(name, l) { const s = this.src[l.mat], { mat, open, ...more } = l.more; return api('save', { name, file: 'material.json' }, JSON.stringify({ v: 1, name: l.name, date: l.date, kind: s.kind, photo: s.photo, quad: s.quad, set: s.set, real: s.real, size: s.size, more, paint: !!(l.ed || l.painted) }, null, 1)); }
  keepSize() {                                                   // a material opens again in the size it was left in. The size is written, not its images: they are made again in a moment
    const m = this.state.mat, s = this.src[m]; if (!s || !PBR.has(m) || this.state.work[m]) return; if (s.due) { s.due = false; return this.resize(s.size); } const n = PBR.size(m); if (n === (s.size || 1024)) return; s.size = n;
    this.after(async () => { for (const f of s.at) if (this.disk.has(f)) await this.words(f, this.disk.get(f)); });
  }
  leave() { if (this.src[this.state.mat]) super.leave(); }      // the clay of an empty library is nothing to keep
  async quit(again) { this.ending = true; clearTimeout(this.soon); this.leave(); await new Promise(r => setTimeout(r)); await this.after(() => this.sweep(true)); if (this.noted) await this.after(() => api('delete', { name: '~now' })); api('quit', again ? { again: 1 } : {}); }
  release() {                                                    // materials come back from the disk in a moment: only the last few stay on the graphics card
    super.release(); this.near = [this.state.mat, ...(this.near || []).filter(m => m !== this.state.mat)].slice(0, 5); PBR.forget(this.near); for (const [m, s] of Object.entries(this.src)) if (!PBR.has(m) && s.on) { s.got = null; s.on = false; }
  }

  // ---- Settings
  keepPrefs(p) { this.after(() => api('prefs', {}, JSON.stringify(p))); }
  async ownModel(pick) {                                              // the model Relief opens with. pick: its path, or true to ask for the file
    try {
      const { file, up } = this.state.prefs, path = pick === true || !(pick || file) ? await (await api('model', { do: 'pick' })).text() : pick || file; if (!path) return; if ((this.guest || {}).path !== path) await this.bringOwn(path, path === file ? up : undefined);
      const prefs = { ...this.state.prefs, form: 'mine', file: path, up: this.state.guest.axis }; this.setState({ prefs, lost: '', form: 'mine', ...this.home3('mine') }); this.keepPrefs(prefs);
    } catch (e) { this.say(e.message); }
  }
  async bringOwn(path, up) { const l = [new File([await (await api('model', { path })).blob()], path.split(/[\\/]/).pop())]; l.path = path; const no = await this.model(l, up, true); if (no) throw new Error(no); }
  async ownHdri(pick) {                                                // the light Relief opens with, the same way
    try {
      const { sky } = this.state.prefs, path = pick === true || !(pick || sky) ? await (await api('light', { do: 'pick' })).text() : pick || sky; if (!path) return; if (!this.state.hdri || (this.hdriFile || {}).path !== path) await this.bringHdri(path);
      const prefs = { ...this.state.prefs, env: 'mine', sky: path }; this.setState({ prefs, lostHdri: '', env: 'mine', all: false }); this.keepPrefs(prefs);
    } catch (e) { this.say(e.message); }
  }
  async bringHdri(path) { const f = new File([await (await api('light', { path })).blob()], path.split(/[\\/]/).pop()); f.path = path; const no = await this.hdriIn(f, true); if (no) throw new Error(no); }
  async ownStart({ form, file, up, env, sky }) {                  // the ball and the studio are there until the user's own come, and stay when they do not. The next start tries again
    if (form !== 'mine' && env !== 'mine') return; while (!this.ready) await new Promise(r => setTimeout(r, 50)); const no = [], here = [], miss = (f, e, k, instead) => { this.setState({ [k]: e.message }); here.push(instead); no.push(f.split(/[\\/]/).pop() + ': ' + e.message.toLowerCase()); };
    if (form === 'mine') try { await this.bringOwn(file, up); } catch (e) { miss(file, e, 'lost', 'the shader ball'); } if (env === 'mine') try { await this.bringHdri(sky); } catch (e) { miss(sky, e, 'lostHdri', 'the studio light'); }
    if (no.length) this.say(no.join(', ') + '. ' + here.join(' and ').replace(/^t/, 'T') + (no.length > 1 ? ' are' : ' is') + ' here instead');
  }
  async libMove() { try { const p = await (await api('library')).text(); if (!p || p === this.ROOT) return; this.setState({ gear: false }); this.say('Opening again with ' + p); this.quit(true); } catch (e) { this.say(e.message); } }
  async linkSet(what) { try { const link = await (await api('link', { do: what })).json(); this.setState(s => ({ link: { ...link, last: what === 'new' ? '' : s.link.last } })); if (what === 'new') this.say('The key is new. Copy it again for your other apps. Claude needs nothing'); } catch (e) { this.say('The connection did not start: ' + e.message); } }
  linkCopy(to) {                                                 // what the app asks for, ready to paste
    const l = this.state.link, run = ' -- "' + l.exe + '" --mcp', [text, then] = {
      code: ['claude mcp add --scope user relief' + run, 'Copied. Paste it in a terminal'], codex: ['codex mcp add relief' + run, 'Copied. Paste it in a terminal'],
      app: [JSON.stringify({ mcpServers: { relief: { command: l.exe, args: ['--mcp'] } } }, null, 2), 'Copied. Paste it in claude_desktop_config.json'],
      deep: ["- insert:\n    - id: relief\n      name: '@deepseek-ai/dsh-mcp-client'\n      config:\n        serverName: relief\n        transport: stdio\n        command: '" + l.exe.replace(/'/g, "''") + "'\n        args: ['--mcp']\n        toolCallTimeoutMs: 180000\n", 'Copied. Add it to cordis.patch.yml of DeepSeek Harness'],
      other: ['Address: ' + l.url + '\nHeader: Authorization: Bearer ' + l.key, 'Address and key copied. Keep the key to yourself']
    }[to]; navigator.clipboard.writeText(text).then(() => this.say(then), () => this.say('This window does not allow copying'));
  }

  // ---- Export
  // name, kind of file, images it is made of, values per pixel (2: one of 16 bits), width
  parts(way, S) { return way === 'light' ? [['BaseColor', 'jpg', [1], 3, S], ['Normal', 'jpg', [3], 3, S], ['ARM', 'jpg', [6, 4, 5], 3, S], ['Height', 'png', [2], 2, S / 2]] : [['BaseColor', 'png', [1], 3, S], ['Normal', 'png', [3], 3, S], ['Roughness', 'png', [4], 1, S], ['Metallic', 'png', [5], 1, S], ['AO', 'png', [6], 1, S], ['Height', 'png', [2], 2, S]]; }
  form([, kind, , n, w], h = w) { return { kind, w, h, n: n === 2 ? 1 : n, bits: n === 2 ? 16 : 8 }; }
  async sum(q, S) {                                              // two strips of every image are really packed: what is announced is what is written
    const sum = {}; await PBR.grow(q.mat, S);
    for (const way of ['light', 'full']) sum[way] = (await Promise.all(this.parts(way, S).flatMap(f => [.22, .7].map(async at => { const w = f[4], h = Math.min(w / 2, 2 ** 19 / w); return +await this.pixels('weigh', this.form(f, h), await PBR.strip(q, f[2], S, w, Math.round(at * (w - h)), h, f[3])) * w / h / 2; })))).reduce((a, b) => a + b);
    return sum;
  }
  async outDo() {
    const o = this.state.out, l = this.item(), q = { ...PBR.cook(this.state), mat: this.state.mat }; if (!o || !this.state.weight[o.size] || this.sending) return; this.setState({ out: null }); this.sending = true;
    const S = o.size, name = l ? (!l.saved && this.taken(l.name) ? this.free(l.name) : l.name) : 'Clay', folder = S / 1024 + 'K', files = this.parts(o.way, S), step = f => Math.min(f[4], Math.floor(2 ** 21 / f[4])), all = files.reduce((t, f) => t + f[4] ** 2, 0); let done = 0;
    try {
      const ids = await Promise.all(files.map(async f => (await api('image', { name, folder, file: name + '_' + f[0] + '.' + f[1], ...this.form(f) })).text()));
      for (let y = 0; files.some(f => y * step(f) < f[4]); y++) await Promise.all(files.map(async (f, i) => { const w = f[4], r = step(f); if (y * r >= w) return; await this.pixels('rows', { id: ids[i] }, await PBR.strip(q, f[2], S, w, y * r, r, f[3])); done += r * w; this.setState({ note: 'Exporting, ' + Math.round(done / all * 100) + ' %', undoNote: null }); }));      // all images at once: each has its own thread to be packed
      const bytes = (await Promise.all(ids.map(async id => +await (await api('done', { id })).text()))).reduce((a, b) => a + b); this.say(files.length + ' images, ' + this.mb(bytes) + ', written to ' + name + '\\' + folder);
    } catch (e) { this.say('Not exported: ' + e.message); } this.sending = false;
  }
  componentDidMount() {
    super.componentDidMount(); this.start().catch(e => this.say(e.message)).then(() => requestAnimationFrame(() => api('show')));
    window.addEventListener('keydown', e => { if (!e.ctrlKey || e.altKey || this.state.dlg || this.state.out || this.state.gear) return; const k = e.key.toLowerCase(), three = ['mat', 'stage'].includes(this.state.tab), go = k === 'o' ? this.go.open : k === 's' && three ? this.go.save : k === 'e' && three ? this.go.exportAll : null; if (go) { e.preventDefault(); go(); } });
  }
}
const app = new Relief({}); window.leave = () => app.quit(); app.mount(document.getElementById('page').content, document.getElementById('app'));
