// Relief: the window. The page in `app` does the work; this program gives it a place on the screen, files on the disk, and images on their way out.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod images;
mod mcp;

use std::{borrow::Cow, path::PathBuf, sync::{Arc, Mutex}, time::{Duration, Instant}};
use tao::{dpi::{LogicalSize, PhysicalPosition, PhysicalSize}, event::{Event, WindowEvent}, event_loop::{ControlFlow, EventLoopBuilder}, platform::windows::{IconExtWindows, WindowExtWindows}, window::{Icon, Theme, Window, WindowBuilder}};
use wry::{http::{header::CONTENT_TYPE, Request, Response}, RequestAsyncResponder, WebContext, WebViewBuilder, WebViewBuilderExtWindows};

type Reply = Result<(Cow<'static, [u8]>, &'static str), String>;

/// What the page asks of the window itself. These answers have to come from the main thread.
enum Ask { Show, Room(RequestAsyncResponder), Title(String), Run(String), Quit, Fell(i32) }

macro_rules! page { ($($path:literal => $file:literal, $kind:literal;)*) => { fn page(path: &str) -> Option<(&'static [u8], &'static str, &'static str)> { match path { $($path => Some((include_bytes!(concat!("../app/", $file)), $kind, $file)),)* _ => None } } }; }
page! {
    "/" => "index.html", "text/html; charset=utf-8";
    "/view.js" => "view.js", "text/javascript; charset=utf-8";
    "/app.js" => "app.js", "text/javascript; charset=utf-8";
    "/cut.js" => "cut.js", "text/javascript; charset=utf-8";
    "/pbr.js" => "pbr.js", "text/javascript; charset=utf-8";
    "/ball.js" => "ball.js", "text/javascript; charset=utf-8";
    "/model.js" => "model.js", "text/javascript; charset=utf-8";
    "/light.js" => "light.js", "text/javascript; charset=utf-8";
    "/ai.js" => "ai.js", "text/javascript; charset=utf-8";
}

fn send(reply: Reply, to: RequestAsyncResponder) {
    let r = match reply { Ok((body, kind)) => Response::builder().header(CONTENT_TYPE, kind).header("Cache-Control", "no-store").body(body), Err(e) => Response::builder().status(500).header(CONTENT_TYPE, "text/plain; charset=utf-8").body(Cow::from(e.into_bytes())) };
    to.respond(r.expect("an answer"));
}

fn main() {
    match std::env::args().nth(1).as_deref() { Some("--mcp") => { if let Ok(s) = files::Store::open() { mcp::pipe(s); } return; } Some("--start") => return mcp::start(""), _ => {} }      // see src/mcp.rs
    let photo = Arc::new(Mutex::new(std::env::args_os().nth(1).map(PathBuf::from).filter(|p| p.is_file())));
    let store = match files::Store::open() { Ok(s) => Arc::new(s), Err(e) => return stop(&format!("Relief cannot write to its folder.\n\n{e}")) };
    let events = EventLoopBuilder::<Ask>::with_user_event().build();
    let (ask, desk) = (events.create_proxy(), Arc::new(images::Desk::default())); let link = mcp::Link::new(store.clone(), ask.clone());

    let place = store.place(); let icon = Icon::from_resource(1, None).ok();
    let mut w = WindowBuilder::new().with_title("Relief").with_theme(Some(Theme::Dark)).with_background_color((20, 20, 20, 255)).with_visible(false).with_focused(false).with_window_icon(icon).with_min_inner_size(LogicalSize::new(1024., 640.));
    w = match place { Some((x, y, wide, high, _)) => w.with_position(PhysicalPosition::new(x, y)).with_inner_size(PhysicalSize::new(wide, high)), None => w.with_inner_size(LogicalSize::new(1600., 900.)) };
    let window = match w.build(&events) { Ok(w) => w, Err(e) => return stop(&e.to_string()) };
    let test = std::env::var_os("RELIEF_HOME").is_some(); if test { window.set_outer_position(PhysicalPosition::new(-9000, 0)); window.set_inner_size(PhysicalSize::new(1600, 900)); } else { on_screen(&window, place.is_none()); } if place.is_some_and(|p| p.4) { window.set_maximized(true); } files::OWNER.store(window.hwnd() as isize, std::sync::atomic::Ordering::Relaxed);

    let mut context = WebContext::new(Some(store.own.join("view")));
    let (s, a) = (store.clone(), ask.clone());
    let view = WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((20, 20, 20, 255)).with_theme(wry::Theme::Dark).with_hotkeys_zoom(false).with_browser_accelerator_keys(false).with_default_context_menus(false).with_general_autofill_enabled(false)
        .with_additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion --force_high_performance_gpu --autoplay-policy=no-user-gesture-required")
        .with_navigation_handler(|url| url.starts_with("http://relief.localhost/"))
        .with_new_window_req_handler(|url, _| { if url.starts_with("https://") { files::browse(&url); } wry::NewWindowResponse::Deny })
        .with_asynchronous_custom_protocol("relief".into(), move |_, request, to| {
            let (s, a, d, l, p) = (s.clone(), a.clone(), desk.clone(), link.clone(), photo.clone()); std::thread::spawn(move || answer(request, to, &s, &a, &d, &l, p));
        })
        .with_url("relief://localhost/").build(&window);
    let view = match view { Ok(v) => v, Err(e) => return stop(&format!("Relief draws its window with Microsoft Edge WebView2, a part of Windows that did not start here. Install \"WebView2 Runtime\" from Microsoft, then open Relief again.\n\n{e}")) };

    if let Err(e) = watch(&view, ask) { return stop(&e.to_string()); }

    let (born, mut shown, mut leaving, mut room, mut falls) = (Instant::now(), false, None::<Instant>, None, Vec::<Instant>::new());
    events.run(move |event, _, flow| {
        let _keep = &context; *flow = ControlFlow::Wait;
        if !shown { *flow = ControlFlow::WaitUntil(born + Duration::from_secs(3)); if born.elapsed().as_secs() >= 3 { shown = true; window.set_visible(true); } }      // whatever happens the window comes
        if let Some(t) = leaving { *flow = ControlFlow::WaitUntil(t + Duration::from_secs(6)); if t.elapsed().as_secs() >= 6 { *flow = ControlFlow::Exit; } }       // a page that no longer answers does not keep the window open
        match event {
            Event::UserEvent(Ask::Show) => { shown = true; window.set_visible(true); if !test { window.set_focus(); let _ = view.focus(); } }
            Event::UserEvent(Ask::Title(t)) => window.set_title(&t),
            Event::UserEvent(Ask::Run(js)) => { let _ = view.evaluate_script(&js); }
            Event::UserEvent(Ask::Room(to)) => send(share(&view, &mut room).map(|n| (Cow::from(n.to_string().into_bytes()), "text/plain; charset=utf-8")), to),
            Event::UserEvent(Ask::Quit) => *flow = ControlFlow::Exit,
            Event::UserEvent(Ask::Fell(what)) if leaving.is_none() => {      // the page finds its work again in "~now"
                falls.retain(|t| t.elapsed().as_secs() < 60); falls.push(Instant::now());
                if falls.len() > 3 { files::tell("The window of Relief stops again and again on this computer. Your work is kept: it comes back when you open Relief."); *flow = ControlFlow::Exit; }
                else if what == 0 { let _ = std::env::current_exe().and_then(|p| std::process::Command::new(p).spawn()); *flow = ControlFlow::Exit; }      // all of WebView2 is gone: only a new start brings it back
                else { let _ = view.reload(); }
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                if !window.is_minimized() { let m = window.is_maximized(); if m { window.set_maximized(false); } if let Ok(p) = window.outer_position() { let z = window.inner_size(); store.keep_place(p.x, p.y, z.width, z.height, m); } }
                window.set_visible(false); if leaving.is_some() || view.evaluate_script("window.leave ? leave() : fetch('/api/quit', { method: 'POST' })").is_err() { *flow = ControlFlow::Exit; } leaving = Some(Instant::now());
            }
            _ => {}
        }
    });
}

/// One request of the page, on its own thread.
fn answer(mut q: Request<Vec<u8>>, to: RequestAsyncResponder, s: &files::Store, ask: &tao::event_loop::EventLoopProxy<Ask>, desk: &images::Desk, link: &Arc<mcp::Link>, photo: Arc<Mutex<Option<PathBuf>>>) {
    let body = std::mem::take(q.body_mut()); let path = q.uri().path().to_owned(); let get = |k: &str| files::field(q.uri().query().unwrap_or(""), k);
    if let Some((bytes, kind, _file)) = page(&path) {
        #[cfg(debug_assertions)] if let Ok(b) = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/app/").to_owned() + _file) { return send(Ok((b.into(), kind)), to); }      // while working on it: the file as it is now
        return send(Ok((bytes.into(), kind)), to);
    }
    let text = |t: String| Ok((Cow::from(t.into_bytes()), "text/plain; charset=utf-8")); let json = |v: serde_json::Value| Ok((Cow::from(v.to_string().into_bytes()), "application/json")); let raw = |b: Vec<u8>| Ok((Cow::from(b), "application/octet-stream")); 
    let shape = || images::Shape::read(&get("kind"), &get("w"), &get("h"), &get("n"), &get("bits"));
    let r: Reply = match path.strip_prefix("/api/").unwrap_or("") {
        "start" => { desk.clear(); json(serde_json::json!({ "photo": photo.lock().unwrap().as_ref().and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())), "now": s.now(), "prefs": s.setting("prefs"), "link": link.state(), "root": s.root.to_string_lossy(), "version": env!("CARGO_PKG_VERSION"), "list": s.list() })) }
        "photo" => photo.lock().unwrap().take().ok_or("no photo".to_string()).and_then(|p| std::fs::read(p).map_err(|e| e.to_string())).and_then(raw),
        "show" => { let _ = ask.send_event(Ask::Show); link.wake(); text(String::new()) }
        "title" => { let _ = ask.send_event(Ask::Title(get("text"))); text(String::new()) }
        "quit" => { if get("again") == "1" { mcp::start(""); } let _ = ask.send_event(Ask::Quit); text(String::new()) }
        "room" => { let _ = ask.send_event(Ask::Room(to)); return; }
        "prefs" => serde_json::from_slice(&body).map_err(|e| e.to_string()).and_then(|v| s.set("prefs", v)).and_then(|_| text(String::new())),
        "library" => s.library(&get("to")).and_then(text),
        k @ ("model" | "light") => files::own(k, &get("do"), &get("path")).and_then(raw),
        "link" => link.set(&get("do")).and_then(json),
        "told" => link.told(&get("id"), &body).and_then(text),
        "hand" => match link.hand() { Ok((name, b)) => return to.respond(Response::builder().header(CONTENT_TYPE, "application/octet-stream").header("X-Name", files::coded(&name)).body(Cow::from(b)).expect("an answer")), Err(e) => Err(e) },
        "load" => s.load(&get("name"), &get("file")).and_then(raw),
        "save" => s.save(&get("name"), &get("file"), &body).and_then(text),
        "copy" => s.copy(&get("from"), &get("to"), &get("file")).and_then(text),
        "rename" => s.rename(&get("from"), &get("to")).and_then(text),
        "delete" => s.delete(&get("name")).and_then(text),
        "reveal" => s.reveal(&get("name"), &get("folder")).and_then(text),
        "screen" => s.screen(&get("file"), &body).and_then(text),
        "image" => s.target(&get("name"), &get("folder"), &get("file")).and_then(|p| desk.begin(p, shape()?)).and_then(text),
        "rows" => images::piece(&get("at"), &get("bytes")).and_then(|b| desk.rows(&get("id"), b)).and_then(text),
        "done" => desk.done(&get("id")).and_then(text),
        "weigh" => images::piece(&get("at"), &get("bytes")).and_then(|b| shape()?.weigh(b)).and_then(text),
        _ => { let r = Response::builder().status(404).body(Cow::from(&b""[..])).expect("an answer"); return to.respond(r); }
    };
    send(r, to);
}

/// The page lives in a process of WebView2, which can die alone and leave an empty window. 0: all of WebView2, 1: the page.
fn watch(view: &wry::WebView, ask: tao::event_loop::EventLoopProxy<Ask>) -> windows::core::Result<()> {
    use wry::WebViewExtWindows; let told = webview2_com::ProcessFailedEventHandler::create(Box::new(move |_, args| {
        let mut kind = Default::default(); if let Some(a) = args { unsafe { a.ProcessFailedKind(&mut kind)? }; if kind.0 < 2 { let _ = ask.send_event(Ask::Fell(kind.0)); } } Ok(())
    })); let mut token = Default::default(); unsafe { view.webview().add_ProcessFailed(&told, &mut token) }
}

/// 32 MB seen by the program and by the page. Made at the first export, kept, and handed again to a page that started over.
fn share(view: &wry::WebView, room: &mut Option<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2SharedBuffer>) -> Result<usize, String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment12, ICoreWebView2_17, COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE}; use windows::core::{w, Interface}; use wry::WebViewExtWindows;
    const SIZE: usize = 32 << 20; let mut make = || unsafe {
        if room.is_none() { let b = view.environment().cast::<ICoreWebView2Environment12>()?.CreateSharedBuffer(SIZE as u64)?; let mut at = std::ptr::null_mut(); b.Buffer(&mut at)?; let _ = images::ROOM.set(images::Room { at, size: SIZE }); *room = Some(b); }
        view.webview().cast::<ICoreWebView2_17>()?.PostSharedBufferToScript(room.as_ref(), COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE, w!("{}"))
    };
    make().map(|_| SIZE).map_err(|e| format!("Microsoft Edge WebView2 is too old for exports: {e}"))
}

/// The last place may be on a screen that is gone; the first one may be larger than the screen.
fn on_screen(w: &Window, first: bool) {
    let (p, z) = (w.outer_position().unwrap_or_default(), w.outer_size()); let seen = w.available_monitors().any(|m| { let (a, b) = (m.position(), m.size()); p.x + z.width as i32 > a.x + 80 && p.x < a.x + b.width as i32 - 80 && p.y >= a.y - 20 && p.y < a.y + b.height as i32 - 60 });
    if let (true, Some(m)) = (first || !seen, w.primary_monitor()) {
        let (a, b, k) = (m.position(), m.size(), m.scale_factor()); let (wide, high) = ((1600. * k).min(b.width as f64 * 0.94), (900. * k).min(b.height as f64 * 0.88));
        w.set_inner_size(PhysicalSize::new(wide, high)); let z = w.outer_size(); w.set_outer_position(PhysicalPosition::new(a.x + (b.width as i32 - z.width as i32) / 2, a.y + ((b.height as i32 - z.height as i32) / 2 - (18. * k) as i32).max(0)));
        if b.width as f64 <= 1640. * k || b.height as f64 <= 980. * k { w.set_maximized(true); }
    }
}

fn stop(why: &str) { files::tell(why); }
