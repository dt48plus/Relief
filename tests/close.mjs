// The cross of the window, as Windows sends it: the work of the last second is on the disk, the place of the window too.
import fs from 'fs'; import { execFileSync } from 'child_process'; import { clean, open, ok, home, end, photos } from './drive.mjs';
const P = photos; clean();
let p = await open(); await p.photo(P + 'p0.png'); await p.tap(.11, .25); await p.make(); await p.still(300); await p.evaluate(() => app.setState({ amt: 77, rough: 12 })); const gone = new Promise(r => p.child.on('exit', c => r(c)));
console.log('   main window closed by Windows:', execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${p.child.pid}).CloseMainWindow()`]).toString().trim()); const c = await Promise.race([gone, new Promise(r => setTimeout(() => r('still there'), 9000))]); ok('it closes (' + c + ')', c === 0);
const w = home + '/own/window.txt'; ok('its place is kept: ' + (fs.existsSync(w) ? fs.readFileSync(w, 'utf8') : 'no file'), fs.existsSync(w) && /^-?\d+ -?\d+ 1600 900 0$/.test(fs.readFileSync(w, 'utf8')));
p = await open(); const l = await p.evaluate(() => app.state.lib.map(l => [l.name, l.saved, l.more.amt, l.more.rough])); ok('the last change was written: ' + JSON.stringify(l), l.some(l => l[2] === 77 && l[3] === 12)); p.clean(); await p.shut(); end();
