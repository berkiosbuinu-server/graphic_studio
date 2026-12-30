//! Lancement du Bridge local (server.mjs) comme processus Node enfant : port libre, jeton aléatoire par session.
use std::fs::File;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

pub struct Bridge {
    pub port: u16,
    pub token: String,
    child: Mutex<Option<Child>>,
}

fn free_port(preferred: u16) -> u16 {
    if let Ok(l) = TcpListener::bind(("127.0.0.1", preferred)) {
        if let Ok(a) = l.local_addr() { return a.port(); }
    }
    TcpListener::bind(("127.0.0.1", 0)).ok().and_then(|l| l.local_addr().ok()).map(|a| a.port()).unwrap_or(3000)
}

fn new_token() -> String {
    format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple())
}

fn health(port: u16) -> bool {
    let addr: SocketAddr = match format!("127.0.0.1:{}", port).parse() { Ok(a) => a, Err(_) => return false };
    let mut s = match TcpStream::connect_timeout(&addr, Duration::from_millis(800)) { Ok(s) => s, Err(_) => return false };
    let _ = s.set_read_timeout(Some(Duration::from_millis(1000)));
    let _ = s.set_write_timeout(Some(Duration::from_millis(1000)));
    if s.write_all(b"GET /health HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n").is_err() { return false; }
    let mut buf = String::new();
    let _ = s.read_to_string(&mut buf);
    buf.starts_with("HTTP/1.1 200") || buf.starts_with("HTTP/1.0 200")
}

impl Bridge {
    /// Réserve un port et un jeton, lance Node. Ne bloque pas : `wait_ready` vérifie ensuite que le Bridge répond.
    pub fn start(node: &Path, bridge_dir: &Path, origins: &[String], output_dir: &Path, log_file: Option<PathBuf>) -> Result<Bridge, String> {
        let port = free_port(3000);
        let token = new_token();
        let script = bridge_dir.join("server.mjs");
        if !script.is_file() { return Err(format!("Bridge introuvable : {}", script.display())); }
        let _ = std::fs::create_dir_all(output_dir);

        let mut cmd = Command::new(node);
        // Lecteur BERKIOS (Studio compilé) embarqué à côté du Bridge : évite de recompiler le Studio chez l'utilisateur.
        if let Some(player) = bridge_dir.parent().map(|p| p.join("player")).filter(|p| p.join("index.html").is_file()) {
            cmd.env("BERKIOS_PLAYER_DIST", player);
        }
        cmd.arg(&script)
            .current_dir(bridge_dir)
            .env("BERKIOS_BRIDGE_PORT", port.to_string())
            .env("BERKIOS_BRIDGE_TOKEN", &token)
            .env("BERKIOS_ALLOWED_ORIGINS", origins.join(","))
            .env("BERKIOS_OUTPUT_DIR", output_dir);
        // Les builds de production appliquent les droits du compte sur toutes les routes
        // protégées du Bridge. Les builds debug restent pratiques pour le développement local.
        if !cfg!(debug_assertions) {
            cmd.env("BERKIOS_ACCOUNT_ENFORCEMENT", "1")
                .env("BERKIOS_ACCOUNT_API_URL", "https://api.berkios.online");
        }
        cmd.stdin(Stdio::null());
        // Journal du Bridge dans un fichier (jamais de tube non lu : il finirait par bloquer le processus).
        match log_file.and_then(|p| { if let Some(d) = p.parent() { let _ = std::fs::create_dir_all(d); } File::create(p).ok() }) {
            Some(f) => {
                let f2 = f.try_clone().map_err(|e| e.to_string())?;
                cmd.stdout(Stdio::from(f)).stderr(Stdio::from(f2));
            }
            None => { cmd.stdout(Stdio::null()).stderr(Stdio::null()); }
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let child = cmd.spawn().map_err(|e| format!("Impossible de lancer Node ({}) : {}", node.display(), e))?;
        Ok(Bridge { port, token, child: Mutex::new(Some(child)) })
    }

    /// Attend que `/health` réponde (≈10 s max). `false` si le processus s'est arrêté ou ne répond pas.
    pub fn wait_ready(&self) -> bool {
        for _ in 0..40 {
            if let Ok(mut g) = self.child.lock() {
                match g.as_mut() {
                    Some(c) => { if let Ok(Some(_)) = c.try_wait() { return false; } }
                    None => return false,
                }
            }
            if health(self.port) { return true; }
            std::thread::sleep(Duration::from_millis(250));
        }
        false
    }

    pub fn stop(&self) {
        if let Ok(mut g) = self.child.lock() {
            if let Some(mut c) = g.take() { let _ = c.kill(); let _ = c.wait(); }
        }
    }
}

impl Drop for Bridge {
    fn drop(&mut self) { self.stop(); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn token_is_64_hex() {
        let t = new_token();
        assert_eq!(t.len(), 64);
        assert!(t.chars().all(|c| c.is_ascii_hexdigit()));
    }
    #[test]
    fn port_is_usable() { assert!(free_port(3000) > 0); }
}
