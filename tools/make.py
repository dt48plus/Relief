"""Builds app/ from the mockup: python tools/make.py <folder of the mockup>

Menus and engines are still drawn and tuned in the mockup. This takes them as they are and adds what real files need.
Every change below must find its place exactly once, so a mockup that moved on stops the build instead of breaking the program."""
import pathlib, re, sys
M, A = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / 'app'
def put(s, *pairs):
    for a, b in pairs:
        if s.count(a) != 1: sys.exit(f'{s.count(a)} places instead of 1 for: {a[:90]}')
        s = s.replace(a, b)
    return s
def out(name, s): (A / name).write_text(s, 'utf8', newline='\n'); print(f'{name:12}{len(s.encode()):8}')

# ---- The engine beside the page
cut = put((M / 'cut.js').read_text('utf8'),
    ("  // The samples come as two sheets of 512 pixel squares", """  // For the disk: the pixels of a square leave as they are, and make the same material again when they come back.
  const crop = q => { const [p, quad] = only(mine, q); return { ...p, quad }; };
  async function again(file, q, kind, v) {
    const b = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), x = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); const P = { px: x.getImageData(0, 0, b.width, b.height).data, w: b.width, h: b.height }; b.close();
    const o = now(steps(P, q, kind, v)); if (o.big) o.big.photo = P; return o;
  }
  const plain = () => { const n = 512, f = v => new Float32Array(n * n).fill(v); return now(given({ rgb: new Uint8Array(n * n * 4).fill(150), h: f(.55), r: f(.5), j: f(0), n })); };      // grey clay: what the 3D view shows before the first material
  // The samples come as two sheets of 512 pixel squares"""),
    ("Object.assign(CUT, { run, hand, only, deal, sample, work, photo, study, click, look, take, shut, tone, dye, tune, auto, region, scout, lean, aim, four, PLANE });", "Object.assign(CUT, { run, hand, only, deal, sample, work, photo, study, click, look, take, shut, tone, dye, tune, auto, region, scout, lean, aim, four, PLANE, crop, again, plain });"))
out('cut.js', cut)

pbr = put((M / 'pbr.js').read_text('utf8'),
    ("    draw(jobs) {", """    dump: h => kept[h].slice(), fill(h, a) { kept[h] = a; },
    strip(c, shows, tex, size, y, rows, n) {                     // rows of one image as its file holds them, the top one first. n: values per pixel, 2: one value of 16 bits. shows: one image, or one for each channel. tex: the size it is taken from
      const m = mat(c.mat), had = m.n, gone = gl.isContextLost(), o = new Uint8Array(size * rows * n), t = gl.createTexture(), f = gl.createFramebuffer(), deep = n === 2; m.n = tex; view(m);
      try {
        gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, deep ? gl.RGBA32F : gl.RGBA8, size, rows); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const d = deep ? new Float32Array(size * rows * 4) : new Uint8Array(size * rows * 4);
        shows.forEach((show, k) => {
          gl.useProgram(prog); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST); one({ ...D, ...c, mode: 3, show, rep: rows / size, off: [.5, 1 - (y + rows / 2) / size] }, m, 0, 0, size, rows); gl.readPixels(0, 0, size, rows, gl.RGBA, deep ? gl.FLOAT : gl.UNSIGNED_BYTE, d);
          for (let r = 0; r < rows; r++) for (let i = (rows - 1 - r) * size * 4, e = i + size * 4, j = r * size * n + (shows[1] ? k : 0); i < e; i += 4, j += n) { if (deep) { const v = Math.max(0, Math.min(65535, Math.round(d[i] * 65535))); o[j] = v >> 8; o[j + 1] = v & 255; } else { o[j] = d[i]; if (n === 3 && !shows[1]) { o[j + 1] = d[i + 1]; o[j + 2] = d[i + 2]; } } }
        });
      } finally { m.n = had; rest(); gl.deleteFramebuffer(f); gl.deleteTexture(t); } if (gone || gl.isContextLost()) throw Error('the graphics card stopped'); return o;
    },
    draw(jobs) {"""),
    ("const files = Promise.all([color, data].map(file)).then(f => CUT.run('deal', f)), ball", "const files = Promise.resolve(), ball"),
    ("ready = n => CUT.run('sample', [names.indexOf(n)])", "ready = () => CUT.run('plain', [])"),
    ("(id === 'slate' || !names.includes(id))", "!names.includes(id)"),
    ("    grow: (id, size, tell) => call('grow'", """    strip: (...a) => call('strip', a), strokes: h => call('dump', [h]), given(a) { const h = ++last; send('fill', [h, a]); return h; }, snap: (cells, W, H = W, kind = 'paint') => call('draw', [[{ kind, W, H, fine: 1, once: 1, cells }]]),      // for the disk
    grow: (id, size, tell) => call('grow'"""))
a = pbr.index('  const SURF = ['); b = pbr.index('\n', pbr.index('  ].map(([id, name, poly', a)); pbr = pbr[:a] + "  const SURF = [{ id: 'slate', name: 'Clay', d: '', x: 0, y: 0, set: { amt: 0, big: 100, mid: 100, fine: 100, sat: 100, gain: 100, ao: 100, wet: 0, metal: 0, joint: 0 } }];" + pbr[b:]      # no sample photo, no samples
pbr = put(pbr, ('  // The 12 surfaces of the sample photo (1600 x 900): name, outlines, where its pin sits, starting settings.\n', ''))
out('pbr.js', pbr); out('model.js', (M / 'model.js').read_text('utf8')); out('light.js', (M / 'light.js').read_text('utf8')); out('ball.js', (M / 'ball.js').read_text('utf8'))

# ---- The page
page = (M / 'src/MenuStart.dc.html').read_text('utf8'); js = page[page.index('class Component extends DCLogic'):page.rindex('</script>')]; body = page[page.index('</helmet>') + 9:page.index('</x-dc>')]; css = re.search(r'<style>(.*?)</style>', page, re.S)[1]
js = put(js,
    ("Promise.all([PBR.load('@COLOR@', '@DATA@'), PBR.scene('@SCENE@')])", "Promise.all([PBR.load(), PBR.scene(this.sky())])"),
    ("CUT.run('take', [s.quad, s.kind], at => tell(at * .9)).then(async made => {", "const had = CUT.run('crop', [s.quad]), taken = CUT.run('take', [s.quad, s.kind], at => tell(at * .9)); taken.then(async made => {"),
    ("one = { id, mat, name, more: {},", "one = { id, key: this.born({ mat, name, kind: s.kind, set: { ...kind.set, amt: made.amt, eng: made.v, up: s.better, upk: s.betterK }, real: made.real }, had), mat, name, more: {},"),
    ("    const ball = (k, l) => {", "    const ball = (k, l) => { if (l && !PBR.has(l.mat)) return this.still(k, l);"))
js = js.replace("libPath: 'Documents\\\\Relief'", 'libPath: this.ROOT').replace("'Documents\\\\Relief\\\\'", "this.ROOT + '\\\\'").replace("'Folder: Documents\\\\Relief\\\\'", "'Folder: ' + this.ROOT + '\\\\'").replace("'Folder: Documents\\\\Relief'", "'Folder: ' + this.ROOT").replace("'@SCENE@'", 'null'); left = re.findall(r'.{0,40}(?:Documents|@[A-Z]+@).{0,40}', js)
if left: sys.exit(f'still from the mockup: {left}')
# disk.js adds to the class of the mockup: one object, two files. A name both use is either meant, and listed here, or a clash that breaks something far from it.
disk = (A / 'disk.js').read_text('utf8'); made = lambda s: set(re.findall(r'^  (?:async |get |set )*(\w+)\(', s, re.M)) | set(re.findall(r'this\.(\w+)\s*=(?!=)', s)); clash = made(disk) & (made(js) | set(re.findall(r'this\.(\w+)', js))) - {'bring', 'componentDidMount', 'componentDidUpdate', 'holds', 'leave', 'more', 'outDo', 'real', 'sum', 'release', 'ROOT', 'still', 'born', 'sky', 'keepPrefs', 'libMove', 'linkSet', 'linkCopy', 'ownModel', 'ownHdri'}
if clash: sys.exit(f'names that the mockup already uses: {sorted(clash)}')
body = put(body, ('>Try the sample photo</button>', ' hidden>Try the sample photo</button>'))
out('app.js', '// Made by tools/make.py from the mockup. Do not edit here.\n' + js.rstrip() + '\n' + disk)
out('index.html', f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Relief</title>
<link rel="icon" href="data:,">
<style>{css}
html{{background:#141414;color-scheme:dark}}[hidden]{{display:none !important}}
</style>
</head>
<body>
<div id="app"></div>
<template id="page">{body}</template>
<script src="/view.js"></script>
<script src="/pbr.js"></script>
<script src="/cut.js"></script>
<script src="/ball.js"></script>
<script src="/model.js"></script>
<script src="/light.js"></script>
<script src="/app.js"></script>
<script src="/ai.js"></script>
</body>
</html>
''')
