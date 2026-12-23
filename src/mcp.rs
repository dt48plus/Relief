// AI apps on this computer work in the window of Relief through the Model Context Protocol (MCP).
//   http://127.0.0.1:<port>/mcp   while the window is open and the user turned the connection on. Every request needs the key
//   Relief.exe --mcp              for apps that start a program and talk to it line by line. It hands the work to the window, and opens it when it is closed
// Both understand the version without a handshake (2026-07-28) and the older ones that begin with "initialize".
use crate::{files::Store, Ask};
use serde_json::{json, Value};
use std::{collections::HashMap, io::{BufRead, BufReader, Read, Write}, net::{TcpListener, TcpStream}, path::{Path, PathBuf}, process::{Command, Stdio}, sync::{atomic::{AtomicBool, AtomicU64, Ordering::SeqCst}, mpsc, Arc, Mutex, OnceLock}, time::{Duration, Instant}};

const NEW: &str = "2026-07-28";
const ALL: [&str; 5] = [NEW, "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const PORT: u16 = 47815;
const HOW: &str = "Relief turns a photo into a material (PBR maps that repeat without a seam) on the user's computer. The usual way: open_photo, adjust_photo when its light is poor, select_area, make_material, look, then adjust_material, regenerate or paint_height, then save_material and export_maps. The user sees every step in the window.";

type Out = Result<Vec<Value>, String>;
type Act<'a> = &'a (dyn Fn(&str, &Value) -> Out + Sync);

fn tools() -> &'static Vec<Value> { static T: OnceLock<Vec<Value>> = OnceLock::new(); T.get_or_init(|| serde_json::from_str(include_str!("tools.json")).expect("tools.json")) }
fn who() -> Value { json!({ "name": "relief", "title": "Relief", "version": env!("CARGO_PKG_VERSION") }) }
fn no(id: &Value, code: i32, why: &str, data: Value) -> Value { let mut e = json!({ "code": code, "message": why }); if !data.is_null() { e["data"] = data; } json!({ "jsonrpc": "2.0", "id": id, "error": e }) }
fn era(m: &Value) -> Option<&str> { m["params"]["_meta"]["io.modelcontextprotocol/protocolVersion"].as_str() }

/// One message in, at most one out, with the status it has over HTTP.
fn reply(m: &Value, act: Act) -> (u16, Option<Value>) {
    let Some(method) = m["method"].as_str() else { return if m["id"].is_null() || m["jsonrpc"] != "2.0" { (400, Some(no(&Value::Null, -32600, "Not a request", Value::Null))) } else { (202, None) } };
    let id = &m["id"]; if id.is_null() { return (202, None); } let (p, new) = (&m["params"], era(m));
    if let Some(v) = new.filter(|v| *v != NEW) { return (400, Some(no(id, -32022, "Unsupported protocol version", json!({ "supported": ALL, "requested": v })))); }
    let done = |mut r: Value| { if new.is_some() { r["resultType"] = json!("complete"); r["_meta"] = json!({ "io.modelcontextprotocol/serverInfo": who() }); } (200, Some(json!({ "jsonrpc": "2.0", "id": id, "result": r }))) };
    match method {
        "server/discover" => done(json!({ "supportedVersions": ALL, "capabilities": { "tools": {} }, "instructions": HOW, "ttlMs": 3600000, "cacheScope": "private" })),
        "initialize" => { let v = p["protocolVersion"].as_str().filter(|v| ALL[1..].contains(v)).unwrap_or(ALL[1]); done(json!({ "protocolVersion": v, "capabilities": { "tools": {} }, "serverInfo": who(), "instructions": HOW })) }
        "ping" => done(json!({})),
        "tools/list" => done(if new.is_some() { json!({ "tools": tools(), "ttlMs": 3600000, "cacheScope": "private" }) } else { json!({ "tools": tools() }) }),
        "tools/call" => {
            let name = p["name"].as_str().unwrap_or(""); let Some(t) = tools().iter().find(|t| t["name"] == name) else { return (200, Some(no(id, -32602, &format!("Unknown tool: {name}"), Value::Null))) };
            let none = json!({}); let args = if p["arguments"].is_null() { &none } else { &p["arguments"] };
            match fits(&t["inputSchema"], args, "arguments").and_then(|_| act(name, args)) { Ok(c) => done(json!({ "content": c, "isError": false })), Err(e) => done(json!({ "content": [{ "type": "text", "text": e }], "isError": true })) }
        }
        _ => (if new.is_some() { 404 } else { 200 }, Some(no(id, -32601, &format!("Unknown method: {method}"), Value::Null))),
    }
}

/// Does a value have the form that tools.json asks for? Knows the words used there, nothing more.
fn fits(form: &Value, v: &Value, at: &str) -> Result<(), String> {
    let right = match form["type"].as_str() { Some("object") => v.is_object(), Some("array") => v.is_array(), Some("string") => v.is_string(), Some("number") => v.is_number(), Some("integer") => v.as_f64().is_some_and(|n| n.fract() == 0.), Some("boolean") => v.is_boolean(), _ => true };
    if !right { return Err(format!("{at} has to be of the type {}", form["type"].as_str().unwrap_or(""))); }
    if let Some(e) = form["enum"].as_array() { if !e.contains(v) { return Err(format!("{at} has to be one of {}", form["enum"])); } }
    if let Some(n) = v.as_f64() { let (a, b) = (form["minimum"].as_f64().unwrap_or(f64::MIN), form["maximum"].as_f64().unwrap_or(f64::MAX)); if n < a || n > b { return Err(format!("{at} has to be from {a} to {b}")); } }
    if let (Some(t), Some(n)) = (v.as_str(), form["maxLength"].as_u64()) { if t.chars().count() as u64 > n { return Err(format!("{at} is longer than {n} letters")); } }
    if let Some(l) = v.as_array() { let n = l.len() as u64; if n < form["minItems"].as_u64().unwrap_or(0) || n > form["maxItems"].as_u64().unwrap_or(u64::MAX) { return Err(format!("{at} has the wrong number of values")); } for x in l { fits(&form["items"], x, at)?; } }
    if let Some(o) = v.as_object() {
        for r in form["required"].as_array().into_iter().flatten().filter_map(Value::as_str) { if !o.contains_key(r) { return Err(format!("{r} is missing")); } }
        if (o.len() as u64) < form["minProperties"].as_u64().unwrap_or(0) { return Err("Give at least one setting".into()); }
        for (k, x) in o { match form["properties"].get(k) { Some(f) => fits(f, x, k)?, None => return Err(format!("{k} is not known here")) } }
    } Ok(())
}

// ---- In the window
pub struct Link { store: Arc<Store>, ask: Mutex<tao::event_loop::EventLoopProxy<Ask>>, jobs: Mutex<HashMap<u64, mpsc::Sender<Value>>>, count: AtomicU64, turn: Mutex<()>, hand: Mutex<Option<PathBuf>>, live: Mutex<Option<(u16, Arc<AtomicBool>)>>, error: Mutex<String> }

impl Link {
    pub fn new(store: Arc<Store>, ask: tao::event_loop::EventLoopProxy<Ask>) -> Arc<Link> { Arc::new(Link { store, ask: Mutex::new(ask), jobs: Default::default(), count: AtomicU64::new(1), turn: Mutex::new(()), hand: Default::default(), live: Default::default(), error: Default::default() }) }

    pub fn state(&self) -> Value {
        let s = self.store.setting("mcp"); let port = s["port"].as_u64().unwrap_or(PORT as u64);
        json!({ "on": s["on"] == true, "url": format!("http://127.0.0.1:{port}/mcp"), "key": s["key"], "error": *self.error.lock().unwrap(), "exe": std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default() })
    }

    /// The page is there: answer, if the user wants it.
    pub fn wake(self: &Arc<Self>) { if self.store.setting("mcp")["on"] == true && self.live.lock().unwrap().is_none() { let _ = self.listen(false); } }

    /// "on", "off" or "new": another key, so that everything connected before is shut out.
    pub fn set(self: &Arc<Self>, what: &str) -> Result<Value, String> {
        let mut s = self.store.setting("mcp"); if !s.is_object() { s = json!({ "port": PORT }); } s["on"] = json!(what != "off"); if what == "new" || s["key"].as_str().is_none_or(|k| k.len() < 32) { s["key"] = json!(secret()?); }
        self.store.set("mcp", s)?; self.error.lock().unwrap().clear(); if what == "off" { if let Some((port, end)) = self.live.lock().unwrap().take() { end.store(true, SeqCst); let _ = TcpStream::connect(("127.0.0.1", port)); } } else if self.live.lock().unwrap().is_none() { self.listen(true)?; } Ok(self.state())
    }

    /// free: the user just turned it on, so another address may be taken when this one is busy. Later the address stays: apps know it.
    fn listen(self: &Arc<Self>, free: bool) -> Result<(), String> {
        let mut s = self.store.setting("mcp"); let port = s["port"].as_u64().unwrap_or(PORT as u64) as u16;
        let l = match TcpListener::bind(("127.0.0.1", port)) { Ok(l) => l, Err(_) if free => TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?, Err(_) => { *self.error.lock().unwrap() = "Another window of Relief has the connection, or another program uses its address".into(); return Ok(()); } };
        let port = l.local_addr().map_err(|e| e.to_string())?.port(); s["port"] = json!(port); self.store.set("mcp", s)?; let end = Arc::new(AtomicBool::new(false)); *self.live.lock().unwrap() = Some((port, end.clone())); let me = self.clone();
        std::thread::spawn(move || for c in l.incoming() { if end.load(SeqCst) { break; } if let Ok(c) = c { let me = me.clone(); std::thread::spawn(move || { let _ = me.serve(c, port); }); } }); Ok(())
    }

    fn serve(&self, c: TcpStream, port: u16) -> std::io::Result<()> {
        c.set_read_timeout(Some(Duration::from_secs(10)))?; let mut r = BufReader::new(c.try_clone()?); let mut c = c;
        let (status, body) = match read(&mut r, &mut c)? { Ok(q) => self.judge(&q, port), Err(status) => (status, None) };
        let (name, more) = match status { 200 => ("OK", ""), 202 => ("Accepted", ""), 401 => ("Unauthorized", "WWW-Authenticate: Bearer\r\n"), 403 => ("Forbidden", ""), 404 => ("Not Found", ""), 405 => ("Method Not Allowed", "Allow: POST\r\n"), 413 => ("Content Too Large", ""), _ => ("Bad Request", "") }; let body = body.map(|b| b.to_string()).unwrap_or_default();
        write!(c, "HTTP/1.1 {status} {name}\r\n{more}{}Content-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}", if body.is_empty() { "" } else { "Content-Type: application/json\r\n" }, body.len())?; c.flush()?; c.shutdown(std::net::Shutdown::Write)?; let _ = std::io::copy(&mut r.take(1 << 16), &mut std::io::sink()); Ok(())
    }

    fn judge(&self, q: &Asked, port: u16) -> (u16, Option<Value>) {
        let h = |k: &str| q.head.get(k).map(String::as_str); let here = |t: &str| [format!("127.0.0.1:{port}"), format!("localhost:{port}")].contains(&t.to_ascii_lowercase());
        if !h("host").is_some_and(here) || !h("origin").is_none_or(|o| o.split_once("://").is_some_and(|(_, o)| here(o))) { return (403, None); }      // a web page that points a name of its own at this address
        let key = self.store.setting("mcp")["key"].as_str().unwrap_or("").to_owned(); let given = h("authorization").and_then(|a| a.split_once(' ')).filter(|(k, _)| k.eq_ignore_ascii_case("bearer")).map_or("", |(_, k)| k.trim());
        if key.len() < 32 || !same(given.as_bytes(), key.as_bytes()) { return (401, None); } if q.path != "/mcp" { return (404, None); } if q.method != "POST" { return (405, None); }
        let Ok(m) = serde_json::from_slice::<Value>(&q.body) else { return (400, Some(no(&Value::Null, -32700, "Not JSON", Value::Null))) };
        if era(&m).is_some() || h("mcp-protocol-version") == Some(NEW) {      // the new version says in its headers what is inside
            let name = m["params"]["name"].as_str().filter(|_| m["method"] == "tools/call"); if h("mcp-protocol-version") != era(&m) || h("mcp-method") != m["method"].as_str() || name.is_some() && h("mcp-name") != name { return (400, Some(no(&m["id"], -32020, "The headers do not say the same as the message", Value::Null))); }
        }
        reply(&m, &|name, args| self.act(name, args))
    }

    /// One tool after the other: they share one window.
    fn act(&self, name: &str, args: &Value) -> Out {
        let _turn = self.turn.lock().unwrap(); if let Some(p) = args["path"].as_str() { *self.hand.lock().unwrap() = Some(file(p, name)?); }
        let id = self.count.fetch_add(1, SeqCst); let (tx, rx) = mpsc::channel(); self.jobs.lock().unwrap().insert(id, tx);
        let _ = self.ask.lock().unwrap().send_event(Ask::Run(format!("window.tool ? tool({id}, {}, {args}) : fetch('/api/told?id={id}', {{ method: 'POST', body: '{{\"error\":\"Relief is still opening. Try again in a moment\"}}' }})", json!(name))));
        let r = rx.recv_timeout(Duration::from_secs(180)); self.jobs.lock().unwrap().remove(&id); let r = r.map_err(|_| "Relief did not answer in time. Look at its window")?; if let Some(e) = r["error"].as_str() { return Err(e.into()); }
        let mut c = vec![json!({ "type": "text", "text": r["text"] })]; if let Some(i) = r["image"].as_str() { c.push(json!({ "type": "image", "data": i, "mimeType": "image/jpeg" })); } Ok(c)
    }
    pub fn told(&self, id: &str, body: &[u8]) -> Result<String, String> { let v = serde_json::from_slice(body).map_err(|e| e.to_string())?; if let Some(tx) = id.parse().ok().and_then(|id: u64| self.jobs.lock().unwrap().remove(&id)) { let _ = tx.send(v); } Ok(String::new()) }
    /// The file of the tool at work, once.
    pub fn hand(&self) -> Result<(String, Vec<u8>), String> { let p = self.hand.lock().unwrap().take().ok_or("no file")?; Ok((p.file_name().unwrap_or_default().to_string_lossy().into_owned(), std::fs::read(p).map_err(|e| e.to_string())?)) }
}

/// Only photos and models, and only from this computer: a name on the network would send the user's Windows account to it.
fn file(p: &str, tool: &str) -> Result<PathBuf, String> {
    let far = p.replace('/', "\\"); let p = Path::new(p); let end = p.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default(); let known: &[&str] = match tool { "import_model" => &crate::files::MODELS, "import_light" => &crate::files::LIGHTS, _ => &["jpg", "jpeg", "jfif", "png", "webp", "bmp", "gif", "avif"] };
    if far.starts_with("\\\\") || !p.is_absolute() { return Err("Give the whole path of a file on this computer, like C:\\Photos\\wall.jpg".into()); } if !known.contains(&end.as_str()) { return Err(format!("Relief opens {} here", known.join(", "))); } if !p.is_file() { return Err("There is no file at this path".into()); } Ok(p.into())
}

fn same(a: &[u8], b: &[u8]) -> bool { a.len() == b.len() && a.iter().zip(b).fold(0, |d, (x, y)| d | (x ^ y)) == 0 }      // takes as long for a wrong key as for the right one
fn secret() -> Result<String, String> { use windows_sys::Win32::Security::Cryptography::{BCryptGenRandom, BCRYPT_USE_SYSTEM_PREFERRED_RNG}; let mut b = [0u8; 24]; if unsafe { BCryptGenRandom(std::ptr::null_mut(), b.as_mut_ptr(), b.len() as u32, BCRYPT_USE_SYSTEM_PREFERRED_RNG) } != 0 { return Err("Windows gave no key".into()); } Ok(b.iter().map(|b| format!("{b:02x}")).collect()) }

struct Asked { method: String, path: String, head: HashMap<String, String>, body: Vec<u8> }
/// One request of HTTP/1.1. Err: the status to refuse it with.
fn read(r: &mut BufReader<TcpStream>, c: &mut TcpStream) -> std::io::Result<Result<Asked, u16>> {
    let (mut first, mut head, mut left) = (String::new(), HashMap::new(), 32 << 10); let mut line = |to: &mut String| -> std::io::Result<bool> { let n = r.by_ref().take(left).read_line(to)?; left -= n as u64; Ok(n > 0 && to.ends_with('\n')) };
    if !line(&mut first)? { return Ok(Err(400)); } loop { let mut l = String::new(); if !line(&mut l)? { return Ok(Err(400)); } let l = l.trim_end(); if l.is_empty() { break; } let Some((k, v)) = l.split_once(':') else { return Ok(Err(400)) }; if head.insert(k.to_ascii_lowercase(), v.trim().to_owned()).is_some() && ["host", "authorization", "content-length"].contains(&k.to_ascii_lowercase().as_str()) { return Ok(Err(400)); } }
    let mut f = first.split_whitespace(); let (method, path) = (f.next().unwrap_or("").to_owned(), f.next().unwrap_or("").to_owned()); if head.contains_key("transfer-encoding") { return Ok(Err(400)); }
    let n = match head.get("content-length").map(|n| n.parse::<usize>()) { None => 0, Some(Ok(n)) if n <= 1 << 20 => n, Some(Ok(_)) => return Ok(Err(413)), Some(Err(_)) => return Ok(Err(400)) }; if head.get("expect").is_some_and(|e| e.eq_ignore_ascii_case("100-continue")) { c.write_all(b"HTTP/1.1 100 Continue\r\n\r\n")?; }
    let mut body = vec![0; n]; r.read_exact(&mut body)?; Ok(Ok(Asked { method, path, head, body }))
}

// ---- Relief.exe --mcp
pub fn pipe(store: Store) {
    keep_pipes(); let (store, out) = (&store, &Mutex::new(std::io::stdout()));
    std::thread::scope(|s| for line in std::io::stdin().lock().split(b'\n') {
        let Ok(line) = line else { break }; if line.trim_ascii().is_empty() { continue; }
        s.spawn(move || { let a = match serde_json::from_slice(&line) { Ok(m) => reply(&m, &|name, args| far(store, name, args)).1, Err(_) => Some(no(&Value::Null, -32700, "Not JSON", Value::Null)) }; if let Some(a) = a { let mut o = out.lock().unwrap(); let _ = writeln!(o, "{a}").and_then(|_| o.flush()); } });
    });
}

/// The window that opens from here must not hold the pipes of the app that talks to us: it would wait for them for ever.
fn keep_pipes() { use std::os::windows::io::AsRawHandle; use windows_sys::Win32::Foundation::{SetHandleInformation, HANDLE_FLAG_INHERIT}; for h in [std::io::stdin().as_raw_handle(), std::io::stdout().as_raw_handle(), std::io::stderr().as_raw_handle()] { unsafe { SetHandleInformation(h, HANDLE_FLAG_INHERIT, 0); } } }

/// Relief on its own, also when what started it is stopped with everything it started: "--start" opens the window and is gone before that.
pub fn start(step: &str) { if let Ok(p) = std::env::current_exe() { let mut c = Command::new(p); if !step.is_empty() { c.arg(step); } let _ = c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn(); } }

fn far(store: &Store, name: &str, args: &Value) -> Out {
    static OPENED: Mutex<Option<Instant>> = Mutex::new(None); let t = Instant::now();
    let (mut c, key) = loop {
        let s = store.setting("mcp"); let (Some(key), true) = (s["key"].as_str(), s["on"] == true) else { return Err("The connection is off. In Relief, press the gear at the top right and turn on “Connect an AI”".into()) };
        match TcpStream::connect_timeout(&([127, 0, 0, 1], s["port"].as_u64().unwrap_or(PORT as u64) as u16).into(), Duration::from_millis(700)) {
            Ok(c) => break (c, key.to_owned()), Err(_) if t.elapsed().as_secs() > 45 => return Err("Relief did not open its window".into()),
            Err(_) => { let mut o = OPENED.lock().unwrap(); if o.is_none_or(|o| o.elapsed().as_secs() > 45) { *o = Some(Instant::now()); start("--start"); } drop(o); std::thread::sleep(Duration::from_millis(200)); }
        }
    };
    let body = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": name, "arguments": args } }).to_string(); let port = c.peer_addr().map_err(|e| e.to_string())?.port(); let mut all = Vec::new();
    write!(c, "POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {key}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).and_then(|_| c.read_to_end(&mut all)).map_err(|_| "The window of Relief was closed")?;
    let at = all.windows(4).position(|w| w == b"\r\n\r\n").ok_or("Relief gave no answer")? + 4; if !all.starts_with(b"HTTP/1.1 200") { return Err("Relief refused the key: another program may use its address".into()); }
    let v: Value = serde_json::from_slice(&all[at..]).map_err(|_| "Relief gave half an answer")?; let c = v["result"]["content"].as_array().cloned().ok_or("Relief gave no answer")?; if v["result"]["isError"] == true { return Err(c.first().and_then(|t| t["text"].as_str()).unwrap_or("It did not work").into()); } Ok(c)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn say(m: Value) -> (u16, Value) { let (s, a) = reply(&m, &|n, a| if n == "look" { Err("no".into()) } else { Ok(vec![json!({ "type": "text", "text": format!("{n} {a}") })]) }); (s, a.unwrap_or(Value::Null)) }
    fn new(method: &str, mut p: Value) -> Value { p["_meta"] = json!({ "io.modelcontextprotocol/protocolVersion": NEW, "io.modelcontextprotocol/clientCapabilities": {} }); json!({ "jsonrpc": "2.0", "id": "a", "method": method, "params": p }) }

    #[test] fn both_versions() {
        let (_, a) = say(json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-06-18" } })); assert_eq!(a["result"]["protocolVersion"], "2025-06-18"); assert!(a["result"]["resultType"].is_null());
        let (_, a) = say(json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "1999-01-01" } })); assert_eq!(a["result"]["protocolVersion"], ALL[1]);
        let (_, a) = say(new("server/discover", json!({}))); assert_eq!((&a["result"]["resultType"], &a["result"]["supportedVersions"][0], &a["id"]), (&json!("complete"), &json!(NEW), &json!("a")));
        let mut m = new("tools/list", json!({})); assert!(say(m.clone()).1["result"]["ttlMs"].is_u64()); m["params"]["_meta"]["io.modelcontextprotocol/protocolVersion"] = json!("2030-01-01"); let (s, a) = say(m); assert_eq!((s, &a["error"]["code"]), (400, &json!(-32022)));
        assert_eq!(say(new("resources/list", json!({}))).0, 404); assert_eq!(say(json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })), (202, Value::Null)); assert_eq!(say(json!([1])).0, 400);
    }
    #[test] fn arguments_are_checked() {
        let call = |n: &str, a: Value| say(json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": n, "arguments": a } })).1; let bad = |n: &str, a: Value| call(n, a)["result"]["isError"] == true;
        assert_eq!(call("nothing", json!({}))["error"]["code"], -32602); assert_eq!(call("status", Value::Null)["result"]["isError"], false); assert!(bad("look", json!({}))); assert!(bad("open_photo", json!({}))); assert!(bad("open_photo", json!({ "path": 3 })));
        assert!(bad("adjust_material", json!({ "relief": 101 }))); assert!(bad("adjust_material", json!({}))); assert!(bad("adjust_material", json!({ "depth": 1 }))); assert!(!bad("adjust_material", json!({ "relief": 40.5, "upscaler": "clean" }))); assert!(bad("pick_variant", json!({ "number": 1.5 })));
        assert!(!bad("select_area", json!({ "corners": [[0, 0], [1, 0], [1, 1], [0, 1]] }))); assert!(bad("select_area", json!({ "corners": [[0, 0], [1, 0], [1, 1]] }))); assert!(bad("select_area", json!({ "x": -0.1, "y": 0 })));
    }
    #[test] fn only_files_of_this_computer() { for p in ["\\\\server\\a.jpg", "//server/a.jpg", "a.jpg", "C:\\Windows\\win.ini", "C:\\none.jpg"] { assert!(file(p, "open_photo").is_err() && file(p, "import_light").is_err(), "{p}"); } }
    #[test] fn keys_are_random_to_the_last_letter() { let all: Vec<String> = (0..64).map(|_| secret().unwrap()).collect(); for at in 0..48 { let mut seen: Vec<u8> = all.iter().map(|k| k.as_bytes()[at]).collect(); seen.sort(); seen.dedup(); assert!(seen.len() > 8, "place {at}: {} letters", seen.len()); } }
    #[test] fn keys() { let (a, b) = (secret().unwrap(), secret().unwrap()); assert!(a.len() == 48 && a != b); assert!(same(a.as_bytes(), a.as_bytes()) && !same(a.as_bytes(), b.as_bytes()) && !same(b"", a.as_bytes())); }
}
