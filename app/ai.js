// What an AI app may do in this window. src/mcp.rs checks every request and hands it over, src/tools.json says what a tool takes.
// Every tool uses the same functions as the buttons: the window shows what happens, and Undo takes it back. Nothing here deletes.
(() => {
  const s = () => app.state, wait = ms => new Promise(r => setTimeout(r, ms)), stop = t => { throw Error(t); }, px = t => parseInt(t) * 1024, K = n => n / 1024 + 'K';
  const KEYS = { relief: 'amt', large_shapes: 'big', medium_shapes: 'mid', fine_grain: 'fine', joints: 'joint', low_point: 'lo', high_point: 'hi', flip_relief: 'inv', height_reading: 'read', roughness: 'rough', roughness_variation: 'vary', flip_roughness: 'rinv', wetness: 'wet', metal: 'metal', normal_strength: 'nstr', normal_softness: 'nsoft', normal_format: 'ngl', ao: 'ao', ao_width: 'aow', brightness: 'gain', contrast: 'con', saturation: 'sat', hue: 'hue', warmth: 'temp', tint: 'tint', even_light: 'even', upscaler: 'up', upscaler_strength: 'upk', matsynth: 'syn', moss: 'moss', dust: 'dust', worn_edges: 'worn', streaks: 'run', matsynth_pattern: 'wseed' };
  const TONE = { exposure: 'ex', contrast: 'con', highlights: 'hi', shadows: 'lo', warmth: 'temp', tint: 'tint', saturation: 'sat' }, LOCK = { color: 'gC', height: 'gH', roughness: 'gR' };
  const WORDS = { flip_relief: [false, true], flip_roughness: [false, true], matsynth: [false, true], normal_format: ['DirectX', 'OpenGL'], upscaler: ['off', 'clean', 'detail'] };
  const into = (n, v) => n === 'height_reading' ? (v === 'first' ? '' : v) : WORDS[n] ? WORDS[n].indexOf(v) : v, back = (n, v) => n === 'height_reading' ? v || 'first' : WORDS[n] ? WORDS[n][v] : v;

  async function calm() {                                        // until the window has nothing left to do
    await wait(80); for (const t = Date.now(); Date.now() - t < 17e4; await wait(40)) { const q = s(), m = q.mat; if (app.ready && !q.busy && !q.opening && !app.asking && !app.laying && !q.finding && !app.raising && !app.offering && !q.work[m] && (!PBR.has(m) || PBR.reading(m) === (q.read || '') && (!(app.real || {})[m] || PBR.upped(m) === (q.up ? q.up + ',' + q.upk : '0')))) return; } stop('Relief is still working on it. Ask for the status in a moment');
  }
  const base64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(b); }), jpg = async c => base64(await c.convertToBlob({ type: 'image/jpeg', quality: .9 }));
  const shoot = async (kind, W, H, cells) => { const { sheet, at: [[x, y]] } = await PBR.snap(cells, W, H, kind), c = new OffscreenCanvas(W, H); c.getContext('2d').drawImage(sheet, x, y, W, H, 0, 0, W, H); sheet.close(); return jpg(c); };
  const object = () => { const q = s(), W = 960, H = 720; return shoot('stage', W, H, [{ ...PBR.cook(q), mat: q.mat, form: q.form, env: q.env, yaw: q.yaw, pitch: q.pitch, rot: q.turn * Math.PI / 180, ex: q.ex / 100, blur: q.blur / 100, tile: q.tile, dist: (q.form === 'mine' ? app.far(.86, .86, W / H) : 7.4) * (1.3 - q.near * .006), up: 0, pos: [0, 0, 0], of: app.guestN, refs: q.refs, x: 0, y: 0, w: W, h: H }]); };
  const flat = show => shoot('paint', 768, 768, [{ ...PBR.cook(s()), mat: s().mat, mode: 3, show, rep: 1, off: [.5, .5], x: 0, y: 0, w: 768, h: 768 }]);
  const four = () => { const q = s(), n = 256; return shoot('paint', n * 4, n * 2, q.vars.flatMap((v, i) => { const mat = app.face(v) || q.mat, one = { ...PBR.cook({ ...q, ...app.loose(v.set) }), mat, mode: 3, rep: 1, off: [.5, .5], light: [-1.3, 1], w: n, h: n, x: i * n }; return [{ ...one, y: 0 }, { ...one, y: n, show: 2 }]; })); };
  function photo() {
    const q = s(), a = app.el.pic, k = Math.min(1, 1024 / Math.max(a.width, a.height)), c = new OffscreenCanvas(Math.round(a.width * k), Math.round(a.height * k)), g = c.getContext('2d'); g.drawImage(a, 0, 0, c.width, c.height); const t = CUT.tone(q.tone); if (t) { const d = g.getImageData(0, 0, c.width, c.height); CUT.dye(d.data, t); g.putImageData(d, 0, 0); } const z = c.width / q.pw; g.setTransform(z, 0, 0, z, 0, 0);
    if (q.edge) { const p = new Path2D(q.edge); g.fillStyle = 'rgba(217, 59, 50, .34)'; g.fill(p, 'evenodd'); g.strokeStyle = '#ff8a80'; g.lineWidth = 2 / z; g.stroke(p); } if (q.quad) { const p = new Path2D('M' + q.quad.map(p => p.join(' ')).join('L') + 'Z'); g.strokeStyle = '#000'; g.lineWidth = 6 / z; g.stroke(p); g.strokeStyle = '#fff'; g.lineWidth = 3 / z; g.stroke(p); } return jpg(c);
  }
  const chosen = () => { const q = s(), round = v => Math.round(v * 1000) / 1000; return q.quad && app.P ? { area: q.area, kind: q.kind, square: q.quad.map(p => [round(p[0] / q.pw), round(p[1] / q.ph)]), square_in_photo_pixels: Math.round(Math.max(...q.quad.map((p, i) => Math.hypot(p[0] - q.quad[(i + 1) % 4][0], p[1] - q.quad[(i + 1) % 4][1])))) } : null; };
  const made = () => { const q = s(), l = app.item(); return l && PBR.has(q.mat) ? { name: l.name, saved: l.saved, changed_since: app.changed(), size: K(PBR.size(q.mat)), settings: Object.fromEntries(Object.entries(KEYS).filter(([n]) => n !== 'joints' || PBR.joints(q.mat)).map(([n, k]) => [n, back(n, q[k])])) } : null; };
  const light = () => Object.fromEntries(Object.entries(TONE).map(([n, k]) => [n, s().tone[k] || 0]));
  const kinds = () => s().vars.map((v, i) => ({ number: i, name: v.name, what: v.tip, on_the_object: s().picked === i })), open = () => made() || stop('No material is open. Use make_material or open_material first'), mat = async (more, picture = object) => ({ data: { ...more, material: made() }, image: await picture() });
  const hand = async () => { const r = await api('hand'); return new File([await r.blob()], decodeURIComponent(r.headers.get('X-Name'))); }, clear = () => app.setState({ dlg: null, out: null, gear: false, about: false, menu: null });

  const DO = {
    status: async () => ({ data: { photo: app.P ? { width: app.P.w, height: app.P.h, ...light() } : null, selection: chosen(), material: made(), variants: made() ? kinds() : [], library: s().lib.length } }),
    async open_photo() { const was = app.P; await app.load(await hand()); if (!app.P || app.P === was) stop(s().note || 'This photo did not open'); await calm(); return { data: { photo: { width: app.P.w, height: app.P.h } }, image: await photo() }; },
    async adjust_photo({ auto, ...set }) {
      if (!app.P) stop('No photo is open. Use open_photo first'); app.go2('photo'); let t = s().tone; if (auto) t = { ...t, ...await CUT.run('auto', []) }; for (const [n, v] of Object.entries(set)) t = { ...t, [TONE[n]]: v }; app.dye(t); await calm();
      return { data: { photo: light(), ...(made() ? { note: 'The open material keeps its colors. Use make_material to make one with these' } : {}) }, image: await photo() };
    },
    async select_area({ x, y, mode = 'new', corners, size, lay_flat }) {
      if (!app.P) stop('No photo is open. Use open_photo first'); const { w, h } = app.P; app.go2('photo');
      if (corners) { const p = corners.map(([a, b]) => [a * w, b * h]); app.setState({ way: 'four', pins: [] }); app.pick({ seeds: [], drawn: p, four: p }, true); }
      else if (size) { if (!s().seeds.length) stop('Select a point first'); app.pick({ way: size === 'larger' ? 1 : -1 }); }
      else if (lay_flat != null && x == null) { if (!s().quad) stop('Select a point first'); }
      else { if (x == null || y == null) stop('Give x and y, or four corners'); app.setState({ way: 'click', pins: [] }); await wait(20); app.touch([Math.min(w - 1, x * w), Math.min(h - 1, y * h)], { new: 'new', add: 'add', remove: 'cut' }[mode]); }
      await calm(); if (!s().quad) stop(s().note || 'Nothing to select there'); if (lay_flat != null && !corners && s().auto !== lay_flat) { app.angle(lay_flat); await calm(); } return { data: { selection: chosen() }, image: await photo() };
    },
    async make_material({ kind, size, name }) {
      if (!app.P) stop('No photo is open. Use open_photo first'); if (!s().quad) stop('Nothing is selected. Use select_area first'); const was = s().open, first = s().lib[0]; app.go2('photo'); app.setState({ ...(kind ? { kind } : {}), ...(size ? { size: px(size) } : {}) }); await wait(30);
      app.make(); await calm(); const l = s().lib[0]; if (!l || l === first || l.saved) stop(s().note || 'This square did not work'); if (s().open === was) stop('“' + l.name + '” is made, but something else is open. Use open_material');
      if (name) { let n = app.safe(app.clean(name)); if (n) { if (app.taken(n, l.id)) n = app.free(n); app.setState(q => ({ lib: q.lib.map(o => o.id === l.id ? { ...o, name: n } : o) })); await wait(30); } } return mat({});
    },
    async adjust_material({ size, ...set }) {
      open(); app.go2('mat'); app.keep(); app.setState(Object.fromEntries(Object.entries(set).map(([n, v]) => [KEYS[n], into(n, v)]))); await calm(); if (size) { app.resize(px(size)); await calm(); } const m = made(), no = Object.keys(set).filter(n => m.settings[n] !== set[n]);
      return mat(no.length || size && m.size !== size ? { note: 'Not possible here: ' + [...no, ...(size && m.size !== size ? ['size'] : [])].join(', ') } : {});
    },
    async regenerate({ keep }) { open(); app.go2('mat'); await calm(); if (keep) { app.setState({ lock: Object.fromEntries(Object.entries(LOCK).map(([n, g]) => [g, keep.includes(n)])) }); await wait(30); } app.regen(); await calm(); return mat({ variants: kinds() }, four); },
    async pick_variant({ number }) { open(); const v = s().vars[number]; if (!v) stop('There are no variants yet. Use regenerate first'); app.go2('mat'); app.keep(); app.setState({ ...app.loose(v.set), picked: number }); await calm(); return mat({ variant: v.name }); },
    async paint_height({ action, points, size = 40, times = 2 }) {
      open(); app.go2('mat'); await calm(); if (action === 'clear') app.go.clear(); else {
        if (!points) stop('Give the points of the stroke'); const { tool, brush } = s(); app.keep(); app.setState({ tool: { raise: 'up', lower: 'down', flatten: 'flat' }[action], brush: size }); await wait(30); app.hold = { brush: 1 };
        for (let i = 0; i < times; i++) for (const [x, y] of i % 2 ? points.slice().reverse() : points) app.dab([x, 1 - y]); app.hold = null; await wait(30); app.setState({ tool, brush, pin: null });
      } await calm(); return mat({}, () => flat(2));
    },
    async undo({ steps = 1, redo }) { open(); app.go2('mat'); let n = 0; for (; n < steps && (redo ? app.next : app.past).length; n++) { redo ? app.go.redoLast() : app.go.undo(); await calm(); } if (!n) stop(redo ? 'Nothing to bring again' : 'Nothing to undo'); return mat({ steps: n }); },
    async look({ at = 'object', object: form, light, turn, tilt, repeat, zoom, exposure }) {
      if (at === 'photo') return app.P ? { data: { selection: chosen() }, image: await photo() } : stop('No photo is open'); open(); const i = ['color', 'height', 'normal', 'roughness', 'metal', 'ao'].indexOf(at) + 1; if (i) return { data: { map: at }, image: await flat(i) };
      if (form === 'model' && !s().guest) stop('No model was imported. Use import_model first'); if (light === 'imported' && !s().hdri) stop('No light was imported. Use import_light first'); const f = form && { model: 'mine' }[form] || form; if (!['mat', 'stage'].includes(s().tab)) app.go2('mat');
      app.setState({ all: false, ...(f ? { form: f, ...app.home3(f) } : {}), ...(light ? { env: light === 'imported' ? 'mine' : light } : {}), ...(turn == null ? {} : { yaw: turn * Math.PI / 180 }), ...(tilt == null ? {} : { pitch: Math.max((form ? f : s().form) === 'floor' ? .14 : -1.5, tilt * Math.PI / 180) }), ...(repeat ? { tile: repeat } : {}), ...(zoom == null ? {} : { near: zoom }), ...(exposure ? { ex: exposure } : {}) }); await calm(); const q = s();
      return { data: { object: q.form === 'mine' ? 'model' : q.form, light: q.env === 'mine' ? 'imported' : q.env, turn: Math.round(q.yaw * 180 / Math.PI), tilt: Math.round(q.pitch * 180 / Math.PI), repeat: q.tile }, image: await object() };
    },
    async import_model({ up }) { const was = app.guest, f = await hand(); await app.model([f], up); await calm(); if (!app.guest || app.guest === was) stop(s().note || 'This model does not open'); return { data: { model: s().guest.name, note: s().note }, image: await object() }; },
    async import_light() { const was = app.hdriFile; await app.hdriIn(await hand()); await calm(); if (!app.hdriFile || app.hdriFile === was) stop(s().note || 'This file does not open'); if (!['mat', 'stage'].includes(s().tab)) app.go2('stage'); return { data: { light: s().hdri, note: s().note }, image: await object() }; },
    list_library: async () => ({ data: { folder: app.ROOT, materials: s().lib.map(l => ({ name: l.name, saved: l.saved, date: new Date(l.date).toISOString(), open: l.id === s().open })) } }),
    async open_material({ name }) { const n = name.trim().toLowerCase(), all = s().lib.filter(l => l.name.toLowerCase() === n), l = all.find(l => l.saved) || all[0] || stop('No material has the name “' + name + '”. Use list_library'); await app.bring(l.id, 'mat'); await calm(); if (s().open !== l.id) stop(s().note || 'This material did not open'); return mat({}); },
    async save_material({ name, replace }) {
      open(); await calm(); const l = app.item(), n = app.safe(app.clean(name || l.name)); if (!n) stop('This name does not work for a folder'); if (app.taken(n, l.saved ? 0 : l.id) && !replace) stop('“' + n + '” already exists. Give another name, or replace: true if the user wants to replace it');
      app.setState({ dlg: { way: 'new', name: n, over: null } }); await wait(30); app.commit(); await wait(60); await app.queue; return { data: { saved: n, folder: app.ROOT + '\\' + n } };
    },
    async rename_material({ name, to }) {
      const n = app.safe(app.clean(to)), l = name ? s().lib.filter(l => l.name.toLowerCase() === name.trim().toLowerCase()).sort((a, b) => b.saved - a.saved)[0] : app.item(); if (!l) stop(name ? 'No material has the name “' + name + '”. Use list_library' : 'No material is open'); if (!n) stop('This name does not work for a folder'); if (n !== l.name && app.taken(n, l.id)) stop('“' + n + '” already exists');
      app.setState(q => ({ lib: q.lib.map(o => o.id === l.id ? { ...o, name: n } : o) })); await wait(60); await app.queue; return { data: { name: n, before: l.name, ...(l.saved ? { folder: app.ROOT + '\\' + n } : {}) } };
    },
    async export_maps({ size, files = s().prefs.way === 'full' ? 'lossless' : 'light' }) {
      open(); await calm(); const S = size ? px(size) : PBR.size(s().mat), way = files === 'light' ? 'light' : 'full', l = app.item(), name = !l.saved && app.taken(l.name) ? app.free(l.name) : l.name; app.setState({ out: { size: S, way }, weight: {}, dlg: null }); await wait(30); await app.weigh(S, true); await wait(30);
      if (!s().out || s().out.size !== S || !s().weight[S]) { const why = s().note; app.setState({ out: null }); stop(why || 'Relief could not prepare the images'); } await app.outDo(); await wait(30); const note = s().note || ''; if (/^Not /.test(note)) stop(note);
      return { data: { folder: app.ROOT + '\\' + name + '\\' + K(S), files: app.parts(way, S).map(f => name + '_' + f[0] + '.' + f[1]), note } };
    }
  };
  window.tool = async (id, name, args) => {
    let out; try { if (!app.ready) await calm(); if (name !== 'status' && name !== 'list_library') { clear(); await wait(20); } const { data, image } = await DO[name](args); out = { text: JSON.stringify(data), image }; } catch (e) { out = { error: e.message || String(e) }; }
    app.setState(q => ({ link: { ...q.link, last: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ': ' + name.replace(/_/g, ' ') } })); api('told', { id }, JSON.stringify(out)).catch(() => {});
  };
})();
