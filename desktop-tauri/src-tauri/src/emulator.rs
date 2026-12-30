//! Service d'émulation Desktop Tauri : le processus Node embarqué gère les sessions,
//! la passerelle LAN et les tunnels HTTPS. Rust contrôle son cycle de vie.
use std::fs::File;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

pub struct Emulator {
    pub port: u16,
    pub token: String,
    child: Mutex<Option<Child>>,
}

fn free_port() -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| format!("Réservation du port émulateur impossible : {e}"))?;
    listener.local_addr().map(|a| a.port()).map_err(|e| e.to_string())
}

fn new_token() -> String {
    format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple())
}

fn health(port: u16, token: &str) -> bool {
    let mut stream = match TcpStream::connect_timeout(
        &format!("127.0.0.1:{port}").parse().unwrap(),
        Duration::from_millis(500),
    ) { Ok(s) => s, Err(_) => return false };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(700)));
    let request = format!(
        "GET /__berkios/emulator/health HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Berkios-Emulator-Token: {token}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() { return false; }
    let mut response = String::new();
    let _ = stream.read_to_string(&mut response);
    response.starts_with("HTTP/1.1 200") || response.starts_with("HTTP/1.0 200")
}

impl Emulator {
    pub fn start(node: &Path, emulator_dir: &Path, studio_dir: &Path, log_file: Option<PathBuf>) -> Result<Self, String> {
        let script = emulator_dir.join("emulator-host.cjs");
        if !script.is_file() { return Err(format!("Hôte de l'émulateur introuvable : {}", script.display())); }
        if !studio_dir.join("index.html").is_file() { return Err(format!("Lecteur mobile introuvable : {}", studio_dir.display())); }
        let port = free_port()?;
        let token = new_token();
        let mut cmd = Command::new(node);
        cmd.arg(&script)
            .current_dir(emulator_dir)
            .env("BERKIOS_EMULATOR_API_PORT", port.to_string())
            .env("BERKIOS_EMULATOR_API_TOKEN", &token)
            .env("BERKIOS_EMULATOR_STUDIO_DIR", studio_dir)
            .stdin(Stdio::piped());
        match log_file.and_then(|p| {
            if let Some(parent) = p.parent() { let _ = std::fs::create_dir_all(parent); }
            File::create(p).ok()
        }) {
            Some(file) => {
                let stderr = file.try_clone().map_err(|e| e.to_string())?;
                cmd.stdout(Stdio::from(file)).stderr(Stdio::from(stderr));
            }
            None => { cmd.stdout(Stdio::null()).stderr(Stdio::null()); }
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000);
        }
        let child = cmd.spawn().map_err(|e| format!("Impossible de lancer le service d'émulation Node : {e}"))?;
        Ok(Self { port, token, child: Mutex::new(Some(child)) })
    }

    pub fn wait_ready(&self) -> bool {
        for _ in 0..60 {
            if let Ok(mut guard) = self.child.lock() {
                match guard.as_mut() {
                    Some(child) => if let Ok(Some(_)) = child.try_wait() { return false; },
                    None => return false,
                }
            }
            if health(self.port, &self.token) { return true; }
            thread::sleep(Duration::from_millis(250));
        }
        false
    }

    pub fn stop(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                if let Some(mut input) = child.stdin.take() {
                    let _ = input.write_all(b"stop\n");
                }
                for _ in 0..20 {
                    if let Ok(Some(_)) = child.try_wait() { return; }
                    thread::sleep(Duration::from_millis(100));
                }
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

impl Drop for Emulator {
    fn drop(&mut self) { self.stop(); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn token_is_64_hex() {
        let token = new_token();
        assert_eq!(token.len(), 64);
        assert!(token.chars().all(|c| c.is_ascii_hexdigit()));
    }
    #[test]
    fn free_port_is_available() {
        let port = free_port().expect("port libre");
        assert!(port > 0);
    }
}
