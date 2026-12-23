// The library on the disk. One folder for each material, named like the material:
//   material.json   settings, written last: a folder without it is not a material
//   photo-*.png     the pixels of the photo it was made from
//   paint.bin       strokes painted by hand, if any
//   preview.png     the ball on its card
//   1K, 2K, ...     exported images. They belong to the user: nothing here ever touches them
//   now.json        only in the draft "~now": what was on the screen, for the day the window dies
// Beside them the folder Screenshots, with pictures of the 3D view.
// A material that is not saved yet has the same files in a folder of its own, away from the library. Its name starts with "~".
use serde_json::{json, Value};
use std::{fs, io, path::{Path, PathBuf}, time::UNIX_EPOCH};
use windows_sys::Win32::UI::{Shell::*, WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_SETFOREGROUND, SW_SHOWNORMAL}};

const OURS: [&str; 4] = ["material.json", "paint.bin", "preview.png", "now.json"];

pub struct Store { pub root: PathBuf, pub own: PathBuf }
pub static OWNER: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);      // the window that a dialog of Windows belongs to

impl Store {
    pub fn open() -> io::Result<Store> {
        let (root, own) = match std::env::var_os("RELIEF_HOME").map(PathBuf::from) {      // a place of its own for tests
            Some(h) => (h.join("Library"), h.join("own")),
            None => (documents().join("Relief"), PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or(io::ErrorKind::NotFound)?).join("Relief")),
        };
        fs::create_dir_all(own.join("drafts"))?; let mut s = Store { root, own }; if let Some(p) = s.setting("library").as_str().map(PathBuf::from).filter(|p| p.is_dir()) { s.root = p; } Ok(s)      // a disk that is not there today: the usual folder
    }

    /// What the user chose for the program: settings.json in its own folder.
    pub fn setting(&self, key: &str) -> Value { fs::read(self.own.join("settings.json")).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).map_or(Value::Null, |v| v[key].clone()) }
    pub fn set(&self, key: &str, to: Value) -> Result<(), String> {
        static ONE: std::sync::Mutex<()> = std::sync::Mutex::new(()); let _one = ONE.lock().unwrap(); let p = self.own.join("settings.json"); let mut v = fs::read(&p).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).filter(Value::is_object).unwrap_or(json!({})); v[key] = to; put(&p, format!("{v:#}").as_bytes())
    }
    /// Another folder for the library, from the next start on. Nothing is moved. Empty: the user closed the dialog.
    pub fn library(&self, to: &str) -> Result<String, String> {
        let Some(p) = (if to.is_empty() { choose("library") } else { Some(to.into()) }) else { return Ok(String::new()) }; if !p.is_dir() { return Err("This is not a folder".into()); } let t = p.join("relief.part"); fs::write(&t, b"").and_then(|_| fs::remove_file(&t)).map_err(|_| "Relief cannot write in this folder")?;
        let p = p.to_string_lossy().into_owned(); self.set("library", json!(p))?; Ok(p)
    }

    /// The folder of a material or of a draft. Names come from the page: they stay names, never paths.
    fn home(&self, name: &str) -> Result<PathBuf, String> {
        if let Some(d) = name.strip_prefix('~') { return Ok(self.own.join("drafts").join(plain(d)?)); }
        Ok(self.root.join(plain(name)?))
    }

    pub fn list(&self) -> Value {
        let mut all = Vec::new();
        for (from, mark) in [(&self.root, ""), (&self.own.join("drafts"), "~")] {
            for e in fs::read_dir(from).into_iter().flatten().flatten() {
                let at = e.path().join("material.json"); let Some(mut v) = fs::read(&at).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).filter(Value::is_object) else { continue };
                if v["date"].as_f64().is_none() { v["date"] = json!(fs::metadata(&at).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |t| t.as_millis() as u64)); }
                for p in fs::read_dir(e.path()).into_iter().flatten().flatten() { let n = p.file_name(); let n = n.to_string_lossy(); if v["photo"].is_string() && photo(&n) && v["photo"] != *n { let _ = fs::remove_file(p.path()); } }      // of a version that was replaced: "Undo" is over
                v["file"] = json!(format!("{mark}{}", e.file_name().to_string_lossy())); all.push(v);
            }
        }
        all.sort_by(|a, b| b["date"].as_f64().unwrap_or(0.).total_cmp(&a["date"].as_f64().unwrap_or(0.))); Value::Array(all)
    }

    pub fn now(&self) -> Value { self.load("~now", "now.json").ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null) }
    pub fn load(&self, name: &str, file: &str) -> Result<Vec<u8>, String> { fs::read(self.home(name)?.join(ours(file)?)).map_err(|e| e.to_string()) }
    pub fn save(&self, name: &str, file: &str, body: &[u8]) -> Result<String, String> { put(&self.home(name)?.join(ours(file)?), body)?; Ok(String::new()) }

    /// The photo of a material goes along when it gets another name or a second version.
    pub fn copy(&self, from: &str, to: &str, file: &str) -> Result<String, String> { let (a, b) = (self.home(from)?, self.home(to)?); fs::create_dir_all(&b).map_err(why)?; let t = b.join(ours(file)?); fs::copy(a.join(file), part(&t)).and_then(|_| fs::rename(part(&t), t)).map_err(why)?; Ok(String::new()) }

    pub fn rename(&self, from: &str, to: &str) -> Result<String, String> {
        let (a, b) = (self.home(from)?, self.home(to)?); if b.exists() && from.to_lowercase() != to.to_lowercase() { return Err("This name is taken".into()); } fs::rename(a, &b).map_err(why)?;
        let old = format!("{from}_"); for d in fs::read_dir(&b).into_iter().flatten().flatten().filter(|d| d.path().is_dir()) {      // exported images carry the name of the material: one that a program holds open keeps the old one
            for f in fs::read_dir(d.path()).into_iter().flatten().flatten() { if let Some(end) = f.file_name().to_str().and_then(|n| n.strip_prefix(&old)) { let _ = fs::rename(f.path(), d.path().join(format!("{to}_{end}"))); } }
        } Ok(String::new())
    }

    /// To the Recycle Bin of Windows, with everything in it. A draft was never saved: it just goes.
    pub fn delete(&self, name: &str) -> Result<String, String> {
        let a = self.home(name)?; if !a.exists() { return Ok(String::new()); } if name.starts_with('~') { fs::remove_dir_all(a).map_err(why)?; return Ok(String::new()); }
        let mut path = wide(a.as_os_str()); path.push(0); let mut op: SHFILEOPSTRUCTW = unsafe { std::mem::zeroed() };
        op.wFunc = FO_DELETE; op.pFrom = path.as_ptr(); op.fFlags = (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI | FOF_WANTNUKEWARNING) as u16;
        match unsafe { SHFileOperationW(&mut op) } { 0 if op.fAnyOperationsAborted == 0 => Ok(String::new()), n => Err(format!("Windows kept the folder (code {n})")) }
    }

    pub fn reveal(&self, name: &str, folder: &str) -> Result<String, String> {
        let mut p = if name.is_empty() { self.root.clone() } else { self.home(name)? }; if !folder.is_empty() { p = p.join(plain(folder)?); } while !p.is_dir() { if !p.pop() { return Err("This folder is gone".into()); } } shell(p.as_os_str()); Ok(String::new())
    }

    /// A picture of the 3D view, in one folder for all of them. Explorer opens there with the picture selected.
    pub fn screen(&self, file: &str, body: &[u8]) -> Result<String, String> { let p = self.root.join("Screenshots").join(plain(file)?); put(&p, body)?; if !point(&p) { shell(p.parent().unwrap_or(&self.root).as_os_str()); } Ok(String::new()) }

    /// Where an exported image goes: in the folder of its material.
    pub fn target(&self, name: &str, folder: &str, file: &str) -> Result<PathBuf, String> {
        let base = self.home(name)?;
        Ok(if folder.is_empty() { base } else { base.join(plain(folder)?) }.join(plain(file)?))
    }

    pub fn place(&self) -> Option<(i32, i32, u32, u32, bool)> { let t = fs::read_to_string(self.own.join("window.txt")).ok()?; let v: Vec<i32> = t.split_whitespace().filter_map(|n| n.parse().ok()).collect(); (v.len() == 5 && v[2] > 300 && v[3] > 200).then(|| (v[0], v[1], v[2] as u32, v[3] as u32, v[4] == 1)) }
    pub fn keep_place(&self, x: i32, y: i32, w: u32, h: u32, max: bool) { let _ = put(&self.own.join("window.txt"), format!("{x} {y} {w} {h} {}", max as u8).as_bytes()); }
}

pub const MODELS: [&str; 6] = ["obj", "fbx", "usd", "usda", "usdc", "usdz"];
pub const LIGHTS: [&str; 5] = ["hdr", "exr", "png", "jpg", "jpeg"];
/// The model or the light Relief opens with. "pick": the user chooses a file, and its path comes back. Empty: the dialog was closed.
pub fn own(kind: &str, what: &str, path: &str) -> Result<Vec<u8>, String> {
    let (known, no): (&[&str], _) = if kind == "light" { (&LIGHTS, "This is no HDR, EXR, PNG or JPG file") } else { (&MODELS, "This is no OBJ, FBX or USD file") }; if what == "pick" { return Ok(choose(kind).map_or(Vec::new(), |p| p.to_string_lossy().into_owned().into_bytes())); }
    let p = Path::new(path); if !p.extension().is_some_and(|e| known.contains(&e.to_string_lossy().to_ascii_lowercase().as_str())) { return Err(no.into()); } if !p.is_file() { return Err("Not found".into()); } fs::read(p).map_err(why)
}
/// The dialog of Windows, for the folder of the library, a model or a light.
fn choose(kind: &str) -> Option<PathBuf> {
    use windows::{core::w, Win32::{Foundation::HWND, System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_APARTMENTTHREADED}, UI::Shell::{FileOpenDialog, IFileOpenDialog, FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS, SIGDN_FILESYSPATH, Common::COMDLG_FILTERSPEC}}};
    let (title, types) = match kind { "model" => (w!("The model Relief opens with"), Some((w!("3D models"), w!("*.obj;*.fbx;*.usd;*.usda;*.usdc;*.usdz")))), "light" => (w!("The light Relief opens with"), Some((w!("Panoramas"), w!("*.hdr;*.exr;*.png;*.jpg;*.jpeg")))), _ => (w!("Folder of the library"), None) };
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED); let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_ALL).ok()?; d.SetOptions(d.GetOptions().ok()? | FOS_FORCEFILESYSTEM | if types.is_some() { Default::default() } else { FOS_PICKFOLDERS }).ok()?; d.SetTitle(title).ok()?;
        if let Some((name, spec)) = types { d.SetFileTypes(&[COMDLG_FILTERSPEC { pszName: name, pszSpec: spec }]).ok()?; }
        d.Show(Some(HWND(OWNER.load(std::sync::atomic::Ordering::Relaxed) as _))).ok()?; let p = d.GetResult().ok()?.GetDisplayName(SIGDN_FILESYSPATH).ok()?; let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as _)); s.map(PathBuf::from)
    }
}
/// A name for a header: letters outside ASCII as %xx.
pub fn coded(n: &str) -> String { n.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn why(e: io::Error) -> String { e.to_string() }
fn photo(f: &str) -> bool { f.starts_with("photo-") && f.ends_with(".png") && plain(f).is_ok() }
fn ours(f: &str) -> Result<&str, String> { if OURS.contains(&f) || photo(f) { Ok(f) } else { Err("not one of our files".into()) } }
fn wide(s: &std::ffi::OsStr) -> Vec<u16> { use std::os::windows::ffi::OsStrExt; s.encode_wide().chain([0]).collect() }
fn shell(what: &std::ffi::OsStr) { let (w, o) = (wide(what), wide("open".as_ref())); unsafe { ShellExecuteW(std::ptr::null_mut(), o.as_ptr(), w.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL); } }
fn point(file: &Path) -> bool {
    use windows::{core::HSTRING, Win32::{System::Com::{CoInitializeEx, CoTaskMemFree, COINIT_APARTMENTTHREADED}, UI::Shell::{SHOpenFolderAndSelectItems, SHParseDisplayName}}};
    unsafe { let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED); let mut id = std::ptr::null_mut(); if SHParseDisplayName(&HSTRING::from(file.as_os_str()), None, &mut id, 0, None).is_err() { return false; } let r = SHOpenFolderAndSelectItems(id, None, 0); CoTaskMemFree(Some(id as _)); r.is_ok() }
}
pub fn browse(url: &str) { shell(url.as_ref()); }
pub fn tell(why: &str) { let (t, n) = (wide(why.as_ref()), wide("Relief".as_ref())); unsafe { MessageBoxW(std::ptr::null_mut(), t.as_ptr(), n.as_ptr(), MB_ICONERROR | MB_SETFOREGROUND); } }

/// One name, good for a folder or a file of Windows.
fn plain(n: &str) -> Result<&str, String> {
    let stem = n.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase(); let held = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL") || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.as_bytes()[3].is_ascii_digit());
    if n.is_empty() || n.len() > 200 || held || n.starts_with([' ', '~']) || n.ends_with(['.', ' ']) || n.chars().any(|c| c < ' ' || "\\/:*?\"<>|".contains(c)) { return Err(format!("Windows does not take the name “{n}”")); } Ok(n)
}

/// A file is either the old one or the new one, never half of it.
pub fn put(to: &Path, bytes: &[u8]) -> Result<(), String> { if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(why)?; } let t = part(to); fs::write(&t, bytes).and_then(|_| fs::rename(&t, to)).map_err(why) }
pub fn part(to: &Path) -> PathBuf { let mut n = to.file_name().unwrap_or_default().to_owned(); n.push(".part"); to.with_file_name(n) }

/// One field of a query: "a=1&b=two%20words".
pub fn field(q: &str, key: &str) -> String {
    let Some(v) = q.split('&').find_map(|p| p.strip_prefix(key)?.strip_prefix('=')) else { return String::new() }; let (b, mut o, mut i) = (v.as_bytes(), Vec::new(), 0);
    while i < b.len() { if let (b'%', Some(n)) = (b[i], v.get(i + 1..i + 3).and_then(|h| u8::from_str_radix(h, 16).ok())) { o.push(n); i += 3; } else { o.push(if b[i] == b'+' { b' ' } else { b[i] }); i += 1; } } String::from_utf8_lossy(&o).into_owned()
}

fn documents() -> PathBuf {
    use std::os::windows::ffi::OsStringExt; let mut p = std::ptr::null_mut();
    unsafe { if SHGetKnownFolderPath(&FOLDERID_Documents, 0, std::ptr::null_mut(), &mut p) == 0 { let n = (0..).take_while(|&i| *p.add(i) != 0).count(); let s = std::ffi::OsString::from_wide(std::slice::from_raw_parts(p, n)); windows_sys::Win32::System::Com::CoTaskMemFree(p as _); return s.into(); } }
    PathBuf::from(std::env::var_os("USERPROFILE").unwrap_or_default()).join("Documents")
}

#[cfg(test)]
mod tests {
    use super::*;
    fn store(n: &str) -> Store { let h = std::env::temp_dir().join(format!("relief-test-{}-{n}", std::process::id())); let _ = fs::remove_dir_all(&h); fs::create_dir_all(h.join("own/drafts")).unwrap(); Store { root: h.join("Library"), own: h.join("own") } }

    #[test] fn names_never_leave_the_library() {
        for n in ["", ".", "..", "a/b", "a\\b", "C:", "x.", "x ", " x", "NUL", "com1.txt", "a\"b", "~x"] { assert!(plain(n).is_err(), "{n:?}"); } for n in ["Cliff 2", "Pierre bleue é", "a.b", "Console"] { assert!(plain(n).is_ok(), "{n:?}"); }
        assert!(store("n").load("Cliff", "../x").is_err()); assert!(store("n").target("Cliff", "..", "a.png").is_err());
    }
    #[test] fn fields() { let q = "name=Cl%C3%A9ff%202&to=a+b&x=%zz&y=%"; assert_eq!(field(q, "name"), "Cléff 2"); assert_eq!(field(q, "to"), "a b"); assert_eq!(field(q, "x"), "%zz"); assert_eq!(field(q, "y"), "%"); assert_eq!(field(q, "ame"), ""); }
    #[test] fn settings_and_another_library() {
        let s = store("s"); assert!(s.setting("prefs").is_null()); s.set("prefs", json!({ "size": 2048 })).unwrap(); s.set("mcp", json!({ "on": true })).unwrap(); assert_eq!(s.setting("prefs")["size"], 2048); assert!(s.library("Z:\\nothing").is_err()); let p = s.own.join("drafts"); assert_eq!(s.library(&p.to_string_lossy()).unwrap(), p.to_string_lossy()); assert_eq!(s.setting("library"), json!(p.to_string_lossy()));
        fs::write(s.own.join("settings.json"), "half").unwrap(); assert!(s.setting("mcp").is_null()); s.set("mcp", json!(1)).unwrap(); assert_eq!(s.setting("mcp"), 1); assert_eq!(coded("Clé 1.png"), "Cl%C3%A9%201.png"); let _ = fs::remove_dir_all(s.own.parent().unwrap());
    }
    #[test] fn the_model_and_the_light_to_open_with() {
        let s = store("m"); let p = s.own.join("Chair é.FBX"); fs::write(&p, b"mesh").unwrap(); let own = |k: &str, p: &str| super::own(k, "", p); assert_eq!(own("model", &p.to_string_lossy()).unwrap(), b"mesh"); assert_eq!(own("model", "Z:\\gone\\chair.obj").unwrap_err(), "Not found");
        let l = s.own.join("sky.HDR"); fs::write(&l, b"light").unwrap(); assert_eq!(own("light", &l.to_string_lossy()).unwrap(), b"light"); assert!(own("model", &l.to_string_lossy()).is_err() && own("light", &p.to_string_lossy()).is_err());
        for n in ["settings.json", "", "C:\\"] { assert!(own("model", n).is_err() && own("light", n).is_err(), "{n:?}"); } let _ = fs::remove_dir_all(s.own.parent().unwrap());
    }
    #[test] fn a_draft_is_saved_replaced_and_renamed() {
        let s = store("d"); s.save("~1", "photo-1.png", b"one").unwrap(); s.save("~1", "material.json", br#"{"photo":"photo-1.png","date":5}"#).unwrap(); assert_eq!(s.list()[0]["file"], "~1");
        s.copy("~1", "Cliff", "photo-1.png").unwrap(); s.save("Cliff", "material.json", br#"{"photo":"photo-1.png","date":6}"#).unwrap(); s.delete("~1").unwrap(); let l = s.list(); assert_eq!((l.as_array().unwrap().len(), &l[0]["file"]), (1, &json!("Cliff"))); assert_eq!(s.load("Cliff", "photo-1.png").unwrap(), b"one");
        put(&s.target("Cliff", "4K", "color.png").unwrap(), b"pixels").unwrap(); put(&s.target("Cliff", "4K", "Cliff_Normal.png").unwrap(), b"pixels").unwrap(); s.save("Cliff", "photo-2.png", b"two").unwrap(); s.save("Cliff", "material.json", br#"{"photo":"photo-2.png","date":7}"#).unwrap(); s.list(); assert!(s.load("Cliff", "photo-1.png").is_err(), "the replaced photo goes at the next start"); assert_eq!(s.load("Cliff", "photo-2.png").unwrap(), b"two");
        s.save("Other", "material.json", b"{}").unwrap(); assert!(s.rename("Cliff", "Other").is_err()); s.rename("Cliff", "cliff").unwrap(); s.rename("cliff", "Rock").unwrap(); assert!(s.root.join("Rock/4K/color.png").exists(), "exported images move along"); assert!(s.root.join("Rock/4K/Rock_Normal.png").exists(), "and take the new name"); assert_eq!(s.list().as_array().unwrap().len(), 2);
        s.save("Rock", "material.json", b"not json").unwrap(); assert_eq!(s.list().as_array().unwrap().len(), 1); assert!(s.save("Rock", "photo-..\\x.png", b"").is_err()); assert!(s.save("Rock", "color.png", b"").is_err()); let _ = fs::remove_dir_all(s.own.parent().unwrap());
    }
}
