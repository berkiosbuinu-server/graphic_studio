//! Éditions de liens Windows : le chargeur statique de WebView2 (webview2-com-sys) utilise
//! des fonctions de advapi32 (registre : RegOpenKeyExW, RegGetValueW… ; ETW : EventRegister…)
//! que ni user32 ni kernel32 ne fournissent. On déclare explicitement la bibliothèque.
fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rustc-link-lib=advapi32");
    }
}