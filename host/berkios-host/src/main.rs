//! Hôte natif BERKIOS.
//!
//! Au démarrage : lit le paquet BKSP ajouté à son propre exécutable (lecteur BERKIOS + projet),
//! ouvre une fenêtre avec la WebView du système et sert les ressources depuis la mémoire via un
//! protocole privé. Aucun serveur réseau, aucun fichier extrait sur le disque.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod config;
mod dev;
mod dialog;
mod runapp;

use std::borrow::Cow;
use std::rc::Rc;

use berkios_pack::Pack;
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::window::{Window, WindowBuilder, WindowId};
use wry::WebView;
use wry::{WebContext, WebViewBuilder};

/// Sous Windows (WebView2) les protocoles privés sont servis sous http://<nom>.localhost/ ; ailleurs <nom>://localhost/.
#[cfg(windows)]
const APP_URL: &str = "http://berkios.localhost/index.html";
#[cfg(not(windows))]
const APP_URL: &str = "berkios://localhost/index.html";
#[cfg(windows)]
const APP_PREFIX: &str = "http://berkios.localhost/";
#[cfg(not(windows))]
const APP_PREFIX: &str = "berkios://localhost/";

fn main() {
    if let Err(message) = run() {
        dialog::error("BERKIOS", &message);
        std::process::exit(1);
    }
}

#[derive(Debug)]
enum HostCommand {
    Ipc { source: WindowId, message: String },
}

// WebView doit être détruite avant la fenêtre qui l'héberge.
struct ManagedWindow {
    webview: WebView,
    window: Window,
    is_main: bool,
}

fn run() -> Result<(), String> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let dev = dev::parse(&args)?;
    let pack: Option<Rc<Pack>> = if dev.is_none() {
        let exe = std::env::current_exe().map_err(|e| format!("Exécutable introuvable : {e}"))?;
        Some(Rc::new(Pack::from_file(&exe).map_err(|e| format!("Application invalide : {e}."))?))
    } else { None };
    let mut cfg = config::AppConfig::from_json(pack.as_ref().and_then(|p| p.get("app.json")).unwrap_or(b"{}"));
    if let Some(d) = &dev {
        cfg.app_name = d.title.clone(); cfg.width = d.width; cfg.height = d.height;
        cfg.min_width = d.min_width; cfg.min_height = d.min_height; cfg.max_width = d.max_width; cfg.max_height = d.max_height;
        cfg.resizable = d.resizable; cfg.frameless = d.frameless; cfg.fullscreen = d.fullscreen; cfg.fixed_size = d.fixed_size;
        cfg.position_x = d.position_x; cfg.position_y = d.position_y;
        if d.maximized { cfg.state = "maximized".into(); }
    }

    let event_loop = EventLoopBuilder::<HostCommand>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let mut window_builder = WindowBuilder::new()
        .with_title(&cfg.app_name)
        .with_inner_size(LogicalSize::new(cfg.width.max(cfg.min_width), cfg.height.max(cfg.min_height)))
        .with_min_inner_size(LogicalSize::new(cfg.min_width, cfg.min_height))
        .with_resizable(cfg.resizable && !cfg.fixed_size)
        .with_decorations(!cfg.frameless);
    if cfg.max_width > 0.0 && cfg.max_height > 0.0 {
        window_builder = window_builder.with_max_inner_size(LogicalSize::new(cfg.max_width, cfg.max_height));
    }
    if let (Some(x), Some(y)) = (cfg.position_x, cfg.position_y) {
        window_builder = window_builder.with_position(tao::dpi::LogicalPosition::new(x, y));
    }
    if cfg.state == "maximized" { window_builder = window_builder.with_maximized(true); }
    let window = window_builder.build(&event_loop).map_err(|e| format!("Fenêtre impossible : {e}"))?;
    if cfg.fullscreen {
        if let Some(monitor) = window.current_monitor() { window.set_fullscreen(Some(tao::window::Fullscreen::Borderless(Some(monitor)))); }
    } else if cfg.state == "minimized" { window.set_minimized(true); }

    let mut context = WebContext::new(Some(config::data_dir(&cfg.app_name)));
    let (start_url, prefix) = match &dev {
        Some(d) => (d.url.clone(), dev::origin(&d.url)),
        None => (APP_URL.to_string(), APP_PREFIX.to_string()),
    };
    let source_id = window.id();
    let mut builder = WebViewBuilder::with_web_context(&mut context);
    if let Some(served) = pack.clone() { builder = add_pack_protocol(builder, served); }
    let proxy_for_ipc = proxy.clone();
    // RunApp : runtime VBA/macros/formules lancé à côté de l'exécutable (absent = application sans classeur importé).
    let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf())).unwrap_or_default();
    let runapp = match runapp::start(&exe_dir, &config::data_dir(&cfg.app_name)) {
        Ok(r) => r,
        Err(message) => { eprintln!("{message}"); None }
    };
    let mut init = native_api_script();
    if let Some(r) = &runapp { init.push_str(&runapp::init_script(r)); }
    let allowed_prefix = prefix.clone();
    let builder = builder
        .with_initialization_script(&init)
        .with_ipc_handler(move |request| {
            let message = request.body().to_string();
            if message.len() <= 16_384 {
                let _ = proxy_for_ipc.send_event(HostCommand::Ipc { source: source_id, message });
            }
        })
        .with_navigation_handler(move |url| {
            if url.starts_with(&allowed_prefix) { return true; }
            dialog::open_external(&url);
            false
        })
        .with_new_window_req_handler(|url| { dialog::open_external(&url); false })
        .with_devtools(cfg!(debug_assertions))
        .with_url(start_url.as_str());
    let webview = builder.build(&window).map_err(|e| format!("WebView indisponible : {e}. Sous Windows, installez le runtime Microsoft Edge WebView2."))?;

    let mut windows = vec![ManagedWindow { webview, window, is_main: true }];
    let allowed_origin = prefix;
    let packed = pack.clone();
    let runapp_guard = runapp; // vit autant que la boucle d'événements ; Drop arrête le runtime
    event_loop.run(move |event, target, control_flow| {
        *control_flow = ControlFlow::Wait;
        let _ = &runapp_guard;
        match event {
            Event::UserEvent(HostCommand::Ipc { source, message }) => {
                let Some((action, args)) = parse_native_message(&message) else { return; };
                let Some(index) = windows.iter().position(|item| item.window.id() == source) else { return; };
                match action.as_str() {
                    "resize" => {
                        if let (Some(w), Some(h)) = (
                            args.get(0).and_then(|v| v.parse::<f64>().ok()).filter(|v| v.is_finite()),
                            args.get(1).and_then(|v| v.parse::<f64>().ok()).filter(|v| v.is_finite()),
                        ) {
                            windows[index].window.set_inner_size(LogicalSize::new(w.clamp(200.0, 7680.0), h.clamp(200.0, 7680.0)));
                        }
                    }
                    "move" => {
                        if let (Some(x), Some(y)) = (args.get(0).and_then(|v| v.parse::<i32>().ok()), args.get(1).and_then(|v| v.parse::<i32>().ok())) {
                            windows[index].window.set_outer_position(tao::dpi::PhysicalPosition::new(x.clamp(-32768, 32768), y.clamp(-32768, 32768)));
                        }
                    }
                    "close" => {
                        if windows[index].is_main { *control_flow = ControlFlow::Exit; }
                        else { windows.remove(index); }
                    }
                    "create" => {
                        let title = args.get(0).map(|v| percent_decode(v)).filter(|v| !v.trim().is_empty()).unwrap_or_else(|| "Fenêtre BERKIOS".into());
                        let width = args.get(1).and_then(|v| v.parse::<f64>().ok()).filter(|v| v.is_finite()).unwrap_or(800.0).clamp(200.0, 7680.0);
                        let height = args.get(2).and_then(|v| v.parse::<f64>().ok()).filter(|v| v.is_finite()).unwrap_or(600.0).clamp(200.0, 7680.0);
                        let url = args.get(3).map(|v| percent_decode(v)).unwrap_or_default();
                        if !url.starts_with(&allowed_origin) { return; }
                        let arg_bool = |i: usize, default: bool| args.get(i).and_then(|v| match v.as_str() { "true" => Some(true), "false" => Some(false), _ => None }).unwrap_or(default);
                        let arg_num = |i: usize| args.get(i).and_then(|v| v.parse::<f64>().ok()).filter(|v| v.is_finite());
                        let child_resizable = arg_bool(4, true);
                        let child_frameless = arg_bool(5, false);
                        let child_maximized = arg_bool(6, false);
                        let child_fullscreen = arg_bool(7, false);
                        let mut child_builder = WindowBuilder::new().with_title(title)
                            .with_inner_size(LogicalSize::new(width, height))
                            .with_resizable(child_resizable)
                            .with_decorations(!child_frameless);
                        if let (Some(x), Some(y)) = (arg_num(8), arg_num(9)) {
                            child_builder = child_builder.with_position(tao::dpi::LogicalPosition::new(x, y));
                        }
                        if let (Some(w), Some(h)) = (arg_num(10), arg_num(11)) {
                            child_builder = child_builder.with_min_inner_size(LogicalSize::new(w.clamp(200.0, 7680.0), h.clamp(200.0, 7680.0)));
                        }
                        if let (Some(w), Some(h)) = (arg_num(12), arg_num(13)) {
                            if w > 0.0 && h > 0.0 { child_builder = child_builder.with_max_inner_size(LogicalSize::new(w.clamp(200.0, 7680.0), h.clamp(200.0, 7680.0))); }
                        }
                        if child_maximized { child_builder = child_builder.with_maximized(true); }
                        let child = match child_builder.build(target) { Ok(w) => w, Err(_) => return };
                        if child_fullscreen { if let Some(monitor) = child.current_monitor() { child.set_fullscreen(Some(tao::window::Fullscreen::Borderless(Some(monitor)))); } }
                        let child_id = child.id();
                        let child_proxy: EventLoopProxy<HostCommand> = proxy.clone();
                        let child_init = native_api_script();
                        let mut child_builder = WebViewBuilder::new();
                        if let Some(served) = packed.clone() { child_builder = add_pack_protocol(child_builder, served); }
                        let child_builder = child_builder
                            .with_initialization_script(&child_init)
                            .with_ipc_handler(move |request| {
                                let message = request.body().to_string();
                                if message.len() <= 16_384 { let _ = child_proxy.send_event(HostCommand::Ipc { source: child_id, message }); }
                            })
                            .with_navigation_handler({ let origin = allowed_origin.clone(); move |url| { if url.starts_with(&origin) { true } else { dialog::open_external(&url); false } } })
                            .with_new_window_req_handler(|url| { dialog::open_external(&url); false })
                            .with_url(url.as_str());
                        if let Ok(child_webview) = child_builder.build(&child) {
                            windows.push(ManagedWindow { webview: child_webview, window: child, is_main: false });
                        }
                    }
                    _ => {}
                }
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, window_id, .. } => {
                if let Some(index) = windows.iter().position(|item| item.window.id() == window_id) {
                    if windows[index].is_main { *control_flow = ControlFlow::Exit; }
                    else { windows.remove(index); }
                }
            }
            _ => {}
        }
    });
    Ok(())
}

fn add_pack_protocol(builder: WebViewBuilder, served: Rc<Pack>) -> WebViewBuilder {
    builder.with_custom_protocol("berkios".into(), move |_id, request| {
        let path = request.uri().path().to_string();
        match served.serve(&path) {
            Some((bytes, mime)) => http::Response::builder()
                .status(200).header("Content-Type", mime).header("Cache-Control", "no-store")
                .header("X-Content-Type-Options", "nosniff").body(Cow::Owned(bytes.to_vec())).unwrap(),
            None => http::Response::builder().status(404).body(Cow::Borrowed(&b"Introuvable"[..])).unwrap(),
        }
    })
}

fn native_api_script() -> String {
    r#"(()=>{if(window.berkiosNative)return;const send=(a,...v)=>{if(!window.ipc||typeof window.ipc.postMessage!=='function')return false;window.ipc.postMessage(['BERKIOS_NATIVE',a,...v.map(x=>encodeURIComponent(String(x)))].join('|'));return true};Object.defineProperty(window,'berkiosNative',{configurable:false,enumerable:false,value:Object.freeze({createWindow(o={}){const title=o.title??'Fenêtre BERKIOS',width=Number(o.width??800),height=Number(o.height??600),url=o.url??location.href;return send('create',title,width,height,url,o.resizable??true,o.frameless??false,o.maximized??false,o.fullscreen??false,o.x??'',o.y??'',o.minWidth??320,o.minHeight??280,o.maxWidth??0,o.maxHeight??0)},closeWindow(){return send('close')},resizeWindow(width,height){return send('resize',Number(width),Number(height))},moveWindow(x,y){return send('move',Number(x),Number(y))}})});})();"#.to_string()
}

fn parse_native_message(message: &str) -> Option<(String, Vec<String>)> {
    let mut fields = message.split('|');
    if fields.next()? != "BERKIOS_NATIVE" { return None; }
    let action = fields.next()?.to_string();
    if !["create", "close", "resize", "move"].contains(&action.as_str()) { return None; }
    Some((action, fields.map(str::to_string).collect()))
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(a), Some(b)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) { out.push(a * 16 + b); i += 3; continue; }
        }
        out.push(if bytes[i] == b'+' { b' ' } else { bytes[i] }); i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}
fn hex(c: u8) -> Option<u8> { match c { b'0'..=b'9'=>Some(c-b'0'), b'a'..=b'f'=>Some(c-b'a'+10), b'A'..=b'F'=>Some(c-b'A'+10), _=>None } }

#[cfg(test)]
mod native_window_tests {
    use super::*;
    #[test] fn parse_uniquement_les_messages_berkios() {
        assert_eq!(parse_native_message("BERKIOS_NATIVE|resize|800|600"), Some(("resize".into(), vec!["800".into(), "600".into()])));
        assert!(parse_native_message("autre|resize|800|600").is_none());
        assert!(parse_native_message("BERKIOS_NATIVE|exec|anything").is_none());
    }
    #[test] fn decode_pour_titres_unicode_et_separateurs() {
        assert_eq!(percent_decode("Ma%20fen%C3%AAtre%7Ctest"), "Ma fenêtre|test");
    }
}
