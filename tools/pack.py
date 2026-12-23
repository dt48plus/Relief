# python tools/pack.py   builds the program and writes Relief-v<version>.zip in the target folder: the program, how to start it, the licence and what is not ours
import hashlib, os, pathlib, re, subprocess, sys, zipfile
here = pathlib.Path(__file__).resolve().parents[1]; home = pathlib.Path.home()
version = re.search(r'^version = "(.+?)"', (here / 'Cargo.toml').read_text('utf8'), re.M)[1]
target = pathlib.Path(os.environ.get('CARGO_TARGET_DIR') or here / 'target'); cargo = os.environ.get('CARGO_HOME') or home / '.cargo'
# the libraries write the path of their source in the program: without this it holds the name of the Windows account
env = {**os.environ, 'CARGO_ENCODED_RUSTFLAGS': f'--remap-path-prefix={cargo}=cargo\x1f--remap-path-prefix={here}=relief'}
subprocess.run(['cargo', 'build', '--release', '--offline', '-j', '4'], cwd=here, env=env, check=True)
exe = target / 'release' / 'Relief.exe'; b = exe.read_bytes()
for p in (str(home), home.as_posix()):
    if p.encode() in b or p.encode('utf-16-le') in b: sys.exit('A path of this computer is in the program: ' + p)
out = target / f'Relief-v{version}.zip'
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in (exe, here / 'tools/README.txt', here / 'LICENSE.md', here / 'THIRD_PARTY_NOTICES.md'): z.write(f, f.name)
print(out, round(out.stat().st_size / 1e6, 2), 'MB'); print('Relief.exe', len(b), 'bytes, SHA-256', hashlib.sha256(b).hexdigest())
