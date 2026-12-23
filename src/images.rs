// Images on their way out. The page draws them on the graphics card and sends them in strips, top row first; every image has a thread that packs its strips as they come.
use std::{collections::HashMap, fs::File, io::{self, BufWriter, Write}, path::PathBuf, sync::{mpsc::{sync_channel, SyncSender}, Mutex}, thread::{spawn, JoinHandle}};

#[derive(Clone, Copy)]
pub struct Shape { w: u32, h: u32, n: u8, deep: bool, jpg: bool }      // n: values per pixel. deep: 16 bits, high byte first

/// Memory that the page sees too. The body of a request goes to the program a thousand bytes at a time, far too slow for images: only their place in here is sent.
pub static ROOM: std::sync::OnceLock<Room> = std::sync::OnceLock::new();
pub struct Room { pub at: *mut u8, pub size: usize }
unsafe impl Send for Room {} unsafe impl Sync for Room {}      // the page writes a place, then says so, and leaves it alone until the answer
pub fn piece(at: &str, n: &str) -> Result<Vec<u8>, String> {
    let (Some(r), Ok(at), Ok(n)) = (ROOM.get(), at.parse::<usize>(), n.parse::<usize>()) else { return Err("no shared memory".into()) }; if at.checked_add(n).is_none_or(|e| e > r.size) { return Err("outside of the shared memory".into()); } Ok(unsafe { std::slice::from_raw_parts(r.at.add(at), n) }.to_vec())
}

struct Job { strips: SyncSender<Vec<u8>>, end: JoinHandle<Result<u64, String>> }
#[derive(Default)]
pub struct Desk { jobs: Mutex<(u64, HashMap<u64, Job>)> }

impl Shape {
    pub fn read(kind: &str, w: &str, h: &str, n: &str, bits: &str) -> Result<Shape, String> {
        let num = |s: &str| s.parse::<u32>().ok().filter(|v| (1..=16384).contains(v)); let (Some(w), Some(h), Some(n)) = (num(w), num(h), num(n).filter(|n| matches!(n, 1 | 3 | 4))) else { return Err("wrong image size".into()) };
        let s = Shape { w, h, n: n as u8, deep: bits == "16", jpg: kind == "jpg" }; if s.jpg && (s.deep || n == 4) { return Err("a JPEG has 8 bits and no alpha".into()); } Ok(s)
    }
    fn size(&self) -> usize { self.w as usize * self.h as usize * self.n as usize * if self.deep { 2 } else { 1 } }

    /// A JPEG in bands, packed side by side: each is made as an image of its own, then their data follow each other with a restart marker in between.
    /// The writer of the image crate wants all rows at once, 200 MB at 8K, and works on one core.
    fn jpeg(self, mut to: impl Write, mut strips: impl Iterator<Item = Vec<u8>>) -> Result<(), String> {
        let line = self.w as usize * self.n as usize; let rows = ((1 << 19) / self.w).max(8) & !7; let cut = line * rows as usize; let every = (self.w.div_ceil(8) * rows / 8) as u16; let (mut wait, mut left, mut k) = (Vec::new(), self.size(), 0u8);
        loop {
            let s = strips.next(); let n = match &s { Some(s) => { left = left.checked_sub(s.len()).ok_or("too many rows")?; wait.extend_from_slice(s); wait.len() / cut * cut } None if left > 0 => return Err("rows are missing".into()), None => wait.len() };
            let color = if self.n == 1 { image::ExtendedColorType::L8 } else { image::ExtendedColorType::Rgb8 }; let one = |b: &[u8]| { let mut o = Vec::with_capacity(b.len() / 4); image::codecs::jpeg::JpegEncoder::new_with_quality(&mut o, 92).encode(b, self.w, (b.len() / line) as u32, color).map_err(|e| e.to_string())?; Ok::<_, String>(o) };
            for b in std::thread::scope(|t| wait[..n].chunks(cut).map(|b| t.spawn(move || one(b))).collect::<Vec<_>>().into_iter().map(|j| j.join().unwrap_or_else(|_| Err("the image was not packed".into()))).collect::<Vec<_>>()) {
                let mut b = b?; let (mut at, mut size) = (2, 0); while b[at + 1] != 0xDA { if b[at + 1] == 0xC0 { size = at + 5; } at += 2 + u16::from_be_bytes([b[at + 2], b[at + 3]]) as usize; } let data = at + 2 + u16::from_be_bytes([b[at + 2], b[at + 3]]) as usize; let end = b.len() - 2;
                let e = every.to_be_bytes(); if k == 0 { b[size..size + 2].copy_from_slice(&(self.h as u16).to_be_bytes()); to.write_all(&[&b[..at], &[0xFF, 0xDD, 0, 4, e[0], e[1]], &b[at..data]].concat()) } else { to.write_all(&[0xFF, 0xD0 + (k - 1) % 8]) }.and_then(|_| to.write_all(&b[data..end])).map_err(|e| e.to_string())?;
                k = if k == 8 { 1 } else { k + 1 };
            }
            wait.drain(..n); if s.is_none() { return to.write_all(&[0xFF, 0xD9]).map_err(|e| e.to_string()); }
        }
    }

    /// Packs strips until they are all there.
    fn pack(self, to: impl Write, strips: impl Iterator<Item = Vec<u8>>) -> Result<(), String> {
        if self.jpg { return self.jpeg(to, strips); }
        let mut left = self.size(); let mut take = |s: &[u8]| { left = left.checked_sub(s.len()).ok_or("too many rows")?; Ok::<_, String>(()) };
        let mut e = png::Encoder::new(to, self.w, self.h); e.set_color([png::ColorType::Grayscale, png::ColorType::Rgb, png::ColorType::Rgba][self.n as usize / 2]); e.set_depth(if self.deep { png::BitDepth::Sixteen } else { png::BitDepth::Eight }); e.set_compression(png::Compression::Balanced);
        let mut w = e.write_header().map_err(|e| e.to_string())?; let mut s = w.stream_writer_with_size(1 << 20).map_err(|e| e.to_string())?; for r in strips { take(&r)?; s.write_all(&r).map_err(|e| e.to_string())?; } if left > 0 { return Err("rows are missing".into()); }
        s.finish().map_err(|e| e.to_string())?; w.finish().map_err(|e| e.to_string())
    }

    /// What one piece would weigh as a file.
    pub fn weigh(self, body: Vec<u8>) -> Result<String, String> { let mut n = Count(0); self.pack(&mut n, std::iter::once(body))?; Ok(n.0.to_string()) }
}

struct Count(u64);
impl Write for Count { fn write(&mut self, b: &[u8]) -> io::Result<usize> { self.0 += b.len() as u64; Ok(b.len()) } fn flush(&mut self) -> io::Result<()> { Ok(()) } }

impl Desk {
    pub fn begin(&self, to: PathBuf, shape: Shape) -> Result<String, String> {
        if let Some(d) = to.parent() { std::fs::create_dir_all(d).map_err(|e| e.to_string())?; } let tmp = crate::files::part(&to); let f = File::create(&tmp).map_err(|e| e.to_string())?; let (strips, come) = sync_channel::<Vec<u8>>(2);
        let end = spawn(move || { let r = { let mut f = BufWriter::with_capacity(1 << 20, f); shape.pack(&mut f, come.into_iter()).and_then(|_| f.flush().map_err(|e| e.to_string())) }.and_then(|_| std::fs::rename(&tmp, &to).map_err(|e| e.to_string())).and_then(|_| std::fs::metadata(&to).map(|m| m.len()).map_err(|e| e.to_string())); if r.is_err() { let _ = std::fs::remove_file(&tmp); } r });
        let mut j = self.jobs.lock().unwrap(); j.0 += 1; let id = j.0; j.1.insert(id, Job { strips, end }); Ok(id.to_string())
    }
    /// What a page that is gone had begun: the unfinished files go with it.
    pub fn clear(&self) { self.jobs.lock().unwrap().1.clear(); }
    /// Waits when the packing is behind: the page then draws no faster than the disk writes.
    pub fn rows(&self, id: &str, body: Vec<u8>) -> Result<String, String> { let s = self.jobs.lock().unwrap().1.get(&id.parse().unwrap_or(0)).map(|j| j.strips.clone()).ok_or("no such image")?; if s.send(body).is_err() { return self.done(id); } Ok(String::new()) }
    pub fn done(&self, id: &str) -> Result<String, String> { let j = self.jobs.lock().unwrap().1.remove(&id.parse().unwrap_or(0)).ok_or("no such image")?; drop(j.strips); j.end.join().map_err(|_| "the image was not written".to_string())?.map(|n| n.to_string()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn out(kind: &str, w: u32, h: u32, n: u32, bits: &str, d: &[u8]) -> Vec<u8> {
        let p = std::env::temp_dir().join(format!("relief-image-{}-{kind}{n}{bits}/a.{kind}", std::process::id())); let desk = Desk::default(); let id = desk.begin(p.clone(), Shape::read(kind, &w.to_string(), &h.to_string(), &n.to_string(), bits).unwrap()).unwrap();
        for s in d.chunks(d.len() / 3 + 1) { desk.rows(&id, s.to_vec()).unwrap(); } let size: u64 = desk.done(&id).unwrap().parse().unwrap(); let b = std::fs::read(&p).unwrap(); assert_eq!(b.len() as u64, size); std::fs::remove_dir_all(p.parent().unwrap()).unwrap(); b
    }
    #[test] fn png_comes_back_the_same() {
        for (n, bits) in [(1, "8"), (3, "8"), (4, "8"), (1, "16")] {
            let (w, h) = (300, 200); let d: Vec<u8> = (0..w * h * n * if bits == "16" { 2 } else { 1 }).map(|i| (i * 7 ^ i / 91) as u8).collect(); let b = out("png", w, h, n, bits, &d); let mut r = png::Decoder::new(std::io::Cursor::new(b)).read_info().unwrap(); let mut o = vec![0; r.output_buffer_size().unwrap()]; r.next_frame(&mut o).unwrap(); assert!(o == d, "{n} {bits}");
        }
    }
    #[test] fn jpg_in_bands_is_the_same_image() {
        for (w, h, n) in [(2048u32, 3000u32, 3u32), (2048, 600, 1), (300, 200, 3)] {
            let d: Vec<u8> = (0..h).flat_map(|y| (0..w).flat_map(move |x| (0..n).map(move |k| (x * (k + 1) / 9 + y / 5 * k + (x * y) % 7) as u8))).collect(); let mut whole = Vec::new(); image::codecs::jpeg::JpegEncoder::new_with_quality(&mut whole, 92).encode(&d, w, h, if n == 1 { image::ExtendedColorType::L8 } else { image::ExtendedColorType::Rgb8 }).unwrap();
            let (a, b) = (image::load_from_memory(&out("jpg", w, h, n, "8", &d)).unwrap(), image::load_from_memory(&whole).unwrap()); assert!(a.as_bytes() == b.as_bytes(), "{w} {h} {n}");
        }
    }
    #[test] fn missing_or_extra_rows_leave_no_file() {
        let p = std::env::temp_dir().join(format!("relief-bad-{}/a.png", std::process::id())); let desk = Desk::default(); let s = || Shape::read("png", "10", "10", "3", "8").unwrap(); let id = desk.begin(p.clone(), s()).unwrap(); desk.rows(&id, vec![0; 100]).unwrap(); assert!(desk.done(&id).is_err()); assert_eq!(std::fs::read_dir(p.parent().unwrap()).unwrap().count(), 0);
        let id = desk.begin(p.clone(), s()).unwrap(); let _ = desk.rows(&id, vec![0; 400]); assert!(desk.done(&id).is_err()); assert!(!p.exists()); std::fs::remove_dir_all(p.parent().unwrap()).unwrap(); assert!(Shape::read("jpg", "10", "10", "1", "16").is_err()); assert!(Shape::read("png", "0", "10", "3", "8").is_err());
    }
}
