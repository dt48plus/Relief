# python tools/notices.py   writes THIRD_PARTY_NOTICES.md: everything in the program that is not ours, with its licence. Run it again when Cargo.lock changes
import json, pathlib, re, subprocess
here = pathlib.Path(__file__).resolve().parents[1]; T = 'x86_64-pc-windows-msvc'
used = {tuple(l.split()[:2]) for l in subprocess.run(['cargo', 'tree', '--offline', '--target', T, '--prefix', 'none', '-e', 'normal'], cwd=here, capture_output=True, text=True, check=True).stdout.splitlines() if l.strip()}
meta = json.loads(subprocess.run(['cargo', 'metadata', '--offline', '--format-version', '1', '--filter-platform', T], cwd=here, capture_output=True, encoding='utf8', check=True).stdout)
rows, texts, none = [], {}, []
for p in sorted(meta['packages'], key=lambda p: p['name']):
    if (p['name'], 'v' + p['version']) not in used or p['name'].lower() == 'relief': continue
    d = pathlib.Path(p['manifest_path']).parent; files = sorted(f for f in d.iterdir() if f.is_file() and re.match(r'(licen[sc]e|copying|unlicense)', f.name, re.I)); lic = p['license'] or 'see its files'
    pick = [f for f in files if 'mit' in f.name.lower()] if 'MIT' in lic else []; pick = pick or files[:1]
    if pick: texts.setdefault(re.sub(r'\s+', ' ', pick[0].read_text('utf8', 'replace')).strip(), [pick[0].read_text('utf8', 'replace').strip(), []])[1].append(p['name'])
    else: none.append(p['name'])
    rows.append(f"| {p['name']} {p['version']} | {lic} | {p.get('repository') or ''} |")
apache = next((here / 'tools').glob('apache-2.0.txt'), None)
o = ['# Third-party notices', '', 'Relief contains the parts below. Each keeps its own licence.', '', '## Shader ball', '', 'The object of the 3D view is the shader ball of MaterialX, https://github.com/AcademySoftwareFoundation/MaterialX (`resources/Geometry`), under the Apache License 2.0. Packed in another format for Relief.', '', '## Photos', '', 'The photos in `tests/real` come from three scenes of Poly Haven, CC0, by Greg Zaal, backplates by Rico Cilliers. The pictures and maps of `docs` were made with Relief from them and from a photo of a fourth scene, White Cliff Top (https://polyhaven.com/a/white_cliff_top), CC0, by the same authors. The photos are not in the program.', '', '- Red Wall, https://polyhaven.com/a/red_wall', '- Roofless Ruins, https://polyhaven.com/a/roofless_ruins', '- Rhodes Memorial, https://polyhaven.com/a/rhodes_memorial', '', '## Rust libraries', '', '| Library | Licence | Source |', '|---|---|---|', *rows, '']
if none: o += ['No licence file in the package, the licence named above applies: ' + ', '.join(none) + '.', '']
o += ['## Licence texts', '']
for t, who in texts.values(): o += ['### ' + ', '.join(who), '', '```', t, '```', '']
if apache: o += ['### Apache License 2.0 (shader ball)', '', '```', apache.read_text('utf8').strip(), '```', '']
(here / 'THIRD_PARTY_NOTICES.md').write_text('\n'.join(o), 'utf8', newline='\n'); print(len(rows), 'libraries', len(texts), 'texts', 'without a file:', none, round(sum(map(len, o)) / 1024), 'KB')
