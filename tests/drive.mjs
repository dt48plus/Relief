// The real program, driven from outside: node drive.mjs <act> ... The window stays off the screen (RELIEF_HOME) and has a library of its own.
import { createRequire } from 'module'; import { spawn, execFileSync } from 'child_process'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
export const flags = () => FLAGS;
const { chromium } = createRequire(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/' : import.meta.url)('playwright');
const S = path.dirname(fileURLToPath(import.meta.url)).replace(/\\/g, '/'), EXE = process.env.RELIEF_EXE || S + '/../target/release/Relief.exe', HOME = process.env.RELIEF_TEST_HOME || S + '/home', PORT = 9300 + process.pid % 600, FLAGS = '--remote-debugging-port=' + PORT + ' --disable-features=CalculateNativeWinOcclusion'; let fails = 0;
export const ok = (n, a) => { if (!a) fails++; console.log((a ? 'ok   ' : 'FAIL ') + n); }, home = HOME, lib = HOME + '/Library', photos = S + '/photos/';
export async function open(...args) {
  const t = Date.now(), child = spawn(EXE, args, { env: { ...process.env, RELIEF_HOME: HOME, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: FLAGS }, stdio: 'inherit' }), gone = new Promise(r => child.on('exit', c => r(c))); kids.push(child); return join(child, gone, t);
}
// after the page or all of WebView2 died: the window that came back. fresh: the program started itself again, under another number
export async function again(p, fresh) {
  const t = Date.now(); let { child, gone } = p; if (fresh) {
    let id; for (let i = 0; i < 100 && !id; i++) { await new Promise(r => setTimeout(r, 200)); id = +execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "Name='${p.child.spawnfile.split(/[\\/]/).pop()}'" | Where-Object { $_.ProcessId -ne ${p.child.pid} -and $_.ParentProcessId -eq ${p.child.pid} }).ProcessId; exit 0`]).toString().trim(); } if (!id) throw Error('the program did not start again');
    const lives = () => { try { process.kill(id, 0); return true; } catch { return false; } }; child = { pid: id, exitCode: null, kill: () => { try { process.kill(id); } catch { } } }; kids.push(child); gone = (async () => { while (lives()) await new Promise(r => setTimeout(r, 50)); return 0; })();
  }
  const parts = () => fetch('http://127.0.0.1:' + PORT + '/json').then(r => r.json()).then(l => l.filter(x => x.type === 'worker').map(x => x.url).sort().join()).catch(() => ''), old = p.parts; await p.context().browser()?.close().catch(() => {});
  for (let i = 0; ; i++) { const l = await parts(); if (l && l !== old) break; if (i > 300) throw Error('the page did not come back'); await new Promise(r => setTimeout(r, 100)); } return join(child, gone, t);      // while the dead page is still listed, a connection finds nothing and never will
}
// a window that something else opened, with the flags of this test: the program above the browser that listens at our port
export async function found() {
  const t = Date.now(), id = +execFileSync('powershell', ['-NoProfile', '-Command', `$b = (Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object -First 1).OwningProcess; (Get-CimInstance Win32_Process -Filter "ProcessId=$b").ParentProcessId`]).toString().trim(); if (!id) throw Error('no window at our port');
  const child = { pid: id, exitCode: null, kill: () => { try { process.kill(id); } catch { } } }; kids.push(child); return join(child, (async () => { for (;;) { try { process.kill(id, 0); } catch { return 0; } await new Promise(r => setTimeout(r, 50)); } })(), t);
}
async function join(child, gone, t) {
  let b; for (let i = 0; i < 300 && !b; i++) { await new Promise(r => setTimeout(r, 150)); b = await chromium.connectOverCDP('http://127.0.0.1:' + PORT).catch(() => null); } if (!b) { child.kill(); throw Error('the window did not open'); }
  let p; for (let i = 0; i < 400 && !p; i++) { p = b.contexts().flatMap(c => c.pages()).find(p => p.url().includes('relief')); if (!p) await new Promise(r => setTimeout(r, 100)); if (!p && i % 50 === 49) { await b.close().catch(() => {}); b = await chromium.connectOverCDP('http://127.0.0.1:' + PORT).catch(() => b); } } if (!p) throw Error('no page of the program: ' + b.contexts().flatMap(c => c.pages()).map(p => p.url())); p.err = []; p.on('pageerror', e => p.err.push(e.message)); p.on('console', m => m.type() === 'error' && p.err.push(m.text())); p.setDefaultTimeout(15000);
  if (process.env.WHY) { await p.waitForTimeout(1500); console.log(await p.evaluate(() => { try { new Relief({}); return "made"; } catch (e) { return e.stack; } })); }
  await p.waitForFunction(() => typeof app !== 'undefined' && app.ready, null, { timeout: 25000 }); console.log('open and ready in', Date.now() - t, 'ms');
  p.shot = n => p.screenshot({ path: (fs.mkdirSync(S + '/shots', { recursive: true }), S + '/shots/' + n + '.png') }); p.still = (t = 250) => p.waitForTimeout(t).then(() => p.waitForFunction(() => !document.querySelector('svg[aria-busy=true]') && !app.state.busy)); p.quiet = () => p.evaluate(() => app.queue.then(() => new Promise(r => setTimeout(r, 30))).then(() => app.queue)).then(() => 1);
  p.go = n => p.getByRole('button', { name: n, exact: true }).first().click(); p.photo = async f => { await p.locator('input[type=file]').setInputFiles(f); await p.waitForFunction(() => app.P && !app.state.busy); await p.still(400); }; p.tap = async (u, v) => { const b = await p.evaluate(([u, v]) => { const s = app.state, t = app.tf(), r = app.el.photo.getBoundingClientRect(), k = app.scale(app.el.photo); return [r.left + (t.x + u * s.pw * t.k) / k, r.top + (t.y + v * s.ph * t.k) / k]; }, [u, v]); await p.mouse.click(...b); await p.still(300); };
  p.make = async () => { const t = Date.now(); await p.go('Make material'); await p.waitForFunction(() => app.state.tab === 'mat' && !app.state.busy); return Date.now() - t; };
  p.shut = async () => { const t = Date.now(); p.evaluate(() => leave()).catch(() => {}); const c = await Promise.race([gone, new Promise(r => setTimeout(() => r('still there'), 8000))]); if (c === 'still there') child.kill(); ok('closes by itself (' + c + ', ' + (Date.now() - t) + ' ms)', c === 0); await b.close().catch(() => {}); };
  p.clean = () => ok('no page errors ' + p.err.slice(0, 4).join(' / ').slice(0, 500), !p.err.length); p.child = child; p.gone = gone; p.parts = p.workers().map(w => w.url()).sort().join(); return p;
}
export const tree = (d = lib) => !fs.existsSync(d) ? [] : fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !f.parentPath.includes('EBWebView')).map(f => path.relative(d, path.join(f.parentPath, f.name)).replace(/\\/g, '/') + ' ' + fs.statSync(path.join(f.parentPath, f.name)).size).sort();
export const clean = () => { for (let i = 0; ; i++) try { return fs.rmSync(home, { recursive: true, force: true }); } catch (e) { if (i > 20 && !fs.readdirSync(home, { recursive: true, withFileTypes: true }).some(f => f.isFile())) return; if (i > 160) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } };      // the browser of the program that just closed may still hold its folder for a few seconds, and an Explorer window an empty one for longer
export const end = () => { console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0); };
const kids = []; for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, x => { console.log('STOPPED', String(x && x.stack || x).slice(0, 700)); kids.forEach(c => c.kill()); process.exit(2); });
setTimeout(() => { console.log('STOPPED, too long'); kids.forEach(c => c.kill()); process.exit(2); }, 240000).unref();
