//! Boîtes de message et ouverture de liens, sans dépendance supplémentaire.

/// Affiche une erreur à l'utilisateur (Windows : MessageBoxW ; ailleurs : stderr).
pub fn error(title: &str, message: &str) {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let w = |s: &str| -> Vec<u16> { std::ffi::OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect() };
        #[link(name = "user32")]
        extern "system" { fn MessageBoxW(hwnd: *mut core::ffi::c_void, text: *const u16, caption: *const u16, flags: u32) -> i32; }
        // 0x10 = MB_ICONERROR
        unsafe { MessageBoxW(core::ptr::null_mut(), w(message).as_ptr(), w(title).as_ptr(), 0x10); }
    }
    #[cfg(not(windows))]
    eprintln!("{title} : {message}");
}

/// Ouvre une URL http(s) dans le navigateur du système. Toute autre forme est ignorée.
pub fn open_external(url: &str) {
    let ok = url.starts_with("https://") || url.starts_with("http://");
    if !ok || url.contains(['\0', '\r', '\n']) { return; }
    #[cfg(windows)]
    { let _ = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn(); }
    #[cfg(target_os = "macos")]
    { let _ = std::process::Command::new("open").arg(url).spawn(); }
    #[cfg(all(unix, not(target_os = "macos")))]
    { let _ = std::process::Command::new("xdg-open").arg(url).spawn(); }
}
