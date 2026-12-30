//! Environnement d'exécution RunApp de l'application native.
//!
//! Si un paquet `app.runapp` accompagne l'exécutable, l'hôte lance le runtime ExcelPro (`excelpro-runner --serve`) en
//! service local lié à 127.0.0.1 : le VBA, les macros et les formules du classeur importé sont exécutés tels quels,
//! sans aucune traduction. L'adresse et le jeton sont injectés dans la page (`window.__BERKIOS_RUNAPP__`).
//! Module std uniquement (testable seul : `rustc --test runapp.rs`).

use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

pub const PACKAGE_NAME: &str = "app.runapp";
const ORIGINS: [&str; 2] = ["http://berkios.localhost", "https://berkios.localhost"];

pub struct RunApp {
    child: Child,
    pub url: String,
    pub token: String,
}

impl Drop for RunApp {
    fn drop(&mut self) {
        // Fermer stdin arrête déjà le runtime (--exit-on-stdin-close) ; kill en dernier recours.
        drop(self.child.stdin.take());
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// Valeur d'une clé chaîne dans la ligne JSON `{"url":"…","token":"…"}` émise par le runtime.
pub fn json_str(line: &str, key: &str) -> Option<String> {
    let pat = format!("\"{key}\":\"");
    let start = line.find(&pat)? + pat.len();
    let mut out = String::new();
    let mut chars = line[start..].chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => return Some(out),
            '\\' => out.push(chars.next()?),
            c => out.push(c),
        }
    }
    None
}

fn runner_name() -> &'static str { if cfg!(windows) { "excelpro-runner.exe" } else { "excelpro-runner" } }

/// Cherche le paquet et le runtime à côté de l'exécutable : `app.runapp` et `runtime/excelpro-runner[.exe]`.
pub fn locate(exe_dir: &Path) -> Option<(PathBuf, PathBuf)> {
    let package = exe_dir.join(PACKAGE_NAME);
    let runner = [exe_dir.join("runtime").join(runner_name()), exe_dir.join(runner_name())].into_iter().find(|p| p.is_file())?;
    if package.is_file() { Some((package, runner)) } else { None }
}

pub fn args_for(package: &Path, state: &Path) -> Vec<String> {
    let mut a = vec![package.display().to_string(), "--serve".into(), "--exit-on-stdin-close".into(), "--state".into(), state.display().to_string()];
    for o in ORIGINS { a.push("--allow-origin".into()); a.push(o.into()); }
    a
}

/// Démarre le runtime. `Ok(None)` : application sans RunApp. `Err` : paquet présent mais runtime inutilisable (à afficher).
pub fn start(exe_dir: &Path, data_dir: &Path) -> Result<Option<RunApp>, String> {
    let Some((package, runner)) = locate(exe_dir) else {
        if exe_dir.join(PACKAGE_NAME).is_file() { return Err("Le runtime RunApp (excelpro-runner) est absent de l'application.".into()); }
        return Ok(None);
    };
    std::fs::create_dir_all(data_dir).map_err(|e| format!("Dossier de données illisible : {e}"))?;
    let mut cmd = Command::new(&runner);
    cmd.args(args_for(&package, &data_dir.join("runapp-state.json"))).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; cmd.creation_flags(0x0800_0000); } // CREATE_NO_WINDOW
    let mut child = cmd.spawn().map_err(|e| format!("Runtime RunApp impossible à lancer : {e}"))?;
    let mut line = String::new();
    let read = child.stdout.take().map(|o| BufReader::new(o).read_line(&mut line));
    let (Some(url), Some(token)) = (json_str(&line, "url"), json_str(&line, "token")) else {
        let _ = child.kill();
        return Err(format!("Le runtime RunApp n'a pas démarré ({:?}).", read.map(|r| r.ok())));
    };
    if !url.starts_with("http://127.0.0.1:") { let _ = child.kill(); return Err("Adresse RunApp inattendue.".into()); }
    Ok(Some(RunApp { child, url, token }))
}

/// Script d'initialisation de la page.
pub fn init_script(app: &RunApp) -> String {
    format!("window.__BERKIOS_RUNAPP__=Object.freeze({{url:{:?},token:{:?}}});", app.url, app.token)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parses_runner_line() {
        let l = r#"{"url":"http://127.0.0.1:5123","port":5123,"token":"ab\"c","title":"T"}"#;
        assert_eq!(json_str(l, "url").unwrap(), "http://127.0.0.1:5123");
        assert_eq!(json_str(l, "token").unwrap(), "ab\"c");
        assert!(json_str(l, "nope").is_none());
    }
    #[test]
    fn no_package_means_no_runapp() {
        let d = std::env::temp_dir().join("berkios-runapp-none");
        std::fs::create_dir_all(&d).unwrap();
        assert!(start(&d, &d).unwrap().is_none());
    }
    #[test]
    fn package_without_runner_is_an_error() {
        let d = std::env::temp_dir().join("berkios-runapp-norunner");
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join(PACKAGE_NAME), b"x").unwrap();
        assert!(start(&d, &d).is_err());
    }
    #[test]
    fn real_runner_roundtrip() {
        // Exécuté seulement si BERKIOS_TEST_RUNNER et BERKIOS_TEST_RUNAPP sont fournis.
        let (Ok(r), Ok(p)) = (std::env::var("BERKIOS_TEST_RUNNER"), std::env::var("BERKIOS_TEST_RUNAPP")) else { return };
        let d = std::env::temp_dir().join("berkios-runapp-real");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("runtime")).unwrap();
        std::fs::copy(r, d.join("runtime").join(runner_name())).unwrap();
        std::fs::copy(p, d.join(PACKAGE_NAME)).unwrap();
        let app = start(&d, &d.join("data")).unwrap().unwrap();
        assert!(app.url.starts_with("http://127.0.0.1:") && app.token.len() >= 16);
        assert!(init_script(&app).contains("__BERKIOS_RUNAPP__"));
    }
}
