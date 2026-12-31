//! Programme d'installation BERKIOS SETUP (précompilé). Le paquet BKSP est lu à la fin de l'EXE.
#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(not(windows))]
fn main() {
    eprintln!("bksp-setup ne fonctionne que sous Windows.");
}

#[cfg(windows)]
fn main() {
    // Sans console (sous-système Windows) : une erreur au démarrage doit rester visible.
    if let Err(error) = app::run() {
        show_error(&format!("{error:#}"));
        std::process::exit(1);
    }
}

#[cfg(windows)]
fn show_error(message: &str) {
    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(window: *mut std::ffi::c_void, text: *const u16, caption: *const u16, kind: u32) -> i32;
    }
    let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (text, caption) = (wide(message), wide("BERKIOS SETUP"));
    // 0x10 = icône d'erreur.
    unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), caption.as_ptr(), 0x10); }
}

#[cfg(windows)]
#[path = "../sfx.rs"]
mod sfx;

#[cfg(windows)]
mod app {
use super::sfx;
use anyhow::{bail, Context, Result};
use eframe::egui;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{env, fs::{self, File}, io::Read, path::{Component, Path, PathBuf}, process::Command, sync::OnceLock, sync::mpsc::{self, Receiver, Sender}, thread};
use winreg::{enums::*, RegKey};

static PACKAGE_BYTES: OnceLock<Vec<u8>> = OnceLock::new();

fn package() -> Result<&'static [u8]> {
    if let Some(bytes) = PACKAGE_BYTES.get() { return Ok(bytes); }
    let exe = fs::read(env::current_exe()?).context("Lecture de l'installateur impossible.")?;
    let found = sfx::find(&exe).context("Aucun paquet BKSP dans cet installateur.")?.to_vec();
    Ok(PACKAGE_BYTES.get_or_init(|| found))
}

/// Nom utilisable pour un dossier ou un raccourci Windows.
fn file_name(name: &str) -> String {
    let clean: String = name.chars().map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { '_' } else { c }).collect();
    let clean = clean.trim().trim_end_matches('.').trim().to_string();
    if clean.is_empty() { "Application".into() } else { clean }
}
const HEADER: usize = 52;

#[derive(Deserialize)]
struct Manifest {
    format: String, app_id: String, name: String, version: String,
    publisher: String, entrypoint: String, target: String, files: Vec<FileRecord>,
    #[serde(default)] installer: InstallerOptions,
    #[serde(default)] file_associations: Vec<FileAssociation>,
    #[serde(default)] prerequisites: Vec<Prerequisite>,
    #[serde(default)] services: Vec<WindowsService>,
}
#[derive(Deserialize)]
#[serde(default)]
struct InstallerOptions { desktop_shortcut: bool, start_menu_shortcut: bool, create_uninstaller: bool, #[serde(default = "default_scope")] scope: String }
fn default_scope() -> String { "user".into() }
impl Default for InstallerOptions { fn default() -> Self { Self { desktop_shortcut: true, start_menu_shortcut: true, create_uninstaller: true, scope: default_scope() } } }
#[derive(Deserialize)]
struct FileAssociation { extension: String, description: String }
#[derive(Deserialize)]
struct Prerequisite { name: String, check: String, value: String, #[serde(default)] installer: String, #[serde(default)] args: Vec<String> }
#[derive(Deserialize)]
struct WindowsService { name: String, display_name: String, executable: String, #[serde(default)] arguments: Vec<String>, #[serde(default = "default_service_start")] start: String, #[serde(default)] description: String }
fn default_service_start() -> String { "auto".into() }

#[derive(Deserialize)]
struct FileRecord { path: String, size: u64, sha256: String }

enum Event { Progress(f32, String), Finished(Result<(), String>) }

fn safe_path(p: &Path) -> Result<String> {
    for c in p.components() {
        if !matches!(c, Component::Normal(_)) { bail!("Chemin non autorisé dans le package."); }
    }
    let s = p.to_str().context("Chemin UTF-8 invalide.")?.replace('\\', "/");
    if s.is_empty() || s.starts_with('/') || s.contains(':') ||
       s.split('/').any(|x| x == ".." || x.is_empty()) {
        bail!("Chemin non sécurisé dans le package.");
    }
    Ok(s)
}
fn app_key(id: &str) -> String {
    id.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' }).collect()
}
fn load_manifest() -> Result<(&'static [u8], Manifest)> {
    #[allow(non_snake_case)]
    let PACKAGE: &'static [u8] = package()?;
    if PACKAGE.len() < HEADER || &PACKAGE[0..4] != b"BKSP" { bail!("Package BKSP invalide."); }
    let ver = u16::from_le_bytes([PACKAGE[4], PACKAGE[5]]);
    if ver != 1 { bail!("Version BKSP non prise en charge."); }
    let ml = u32::from_le_bytes(PACKAGE[8..12].try_into()?) as usize;
    let pl = u64::from_le_bytes(PACKAGE[12..20].try_into()?) as usize;
    if ml == 0 || HEADER.checked_add(ml).and_then(|x| x.checked_add(pl)) != Some(PACKAGE.len()) {
        bail!("Longueurs du package invalides.");
    }
    let manifest_bytes = &PACKAGE[HEADER..HEADER+ml];
    let compressed = &PACKAGE[HEADER+ml..];
    let mut h = Sha256::new(); h.update(manifest_bytes); h.update(compressed);
    if h.finalize().as_slice() != &PACKAGE[20..52] { bail!("Contrôle d'intégrité SHA-256 échoué."); }
    let manifest: Manifest = serde_json::from_slice(manifest_bytes)?;
    if manifest.format != "BKSP/1" { bail!("Format de manifeste non pris en charge."); }
    let runtime_arch = if cfg!(target_arch = "x86_64") { "windows-x64" }
        else if cfg!(target_arch = "x86") { "windows-x86" }
        else if cfg!(target_arch = "aarch64") { "windows-arm64" }
        else { "unknown" };
    if manifest.target != runtime_arch { bail!("Cet installateur cible {}, mais cet exécutable est {}.", manifest.target, runtime_arch); }
    for item in &manifest.files { safe_path(Path::new(&item.path))?; }
    safe_path(Path::new(&manifest.entrypoint))?;
    Ok((compressed, manifest))
}
fn create_shortcut(link: &Path, target: &Path, workdir: &Path) -> Result<()> {
    if let Some(parent) = link.parent() { fs::create_dir_all(parent)?; }
    let script = format!(
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('{}');$s.TargetPath='{}';$s.WorkingDirectory='{}';$s.Save()",
        link.to_string_lossy().replace('\'', "''"),
        target.to_string_lossy().replace('\'', "''"),
        workdir.to_string_lossy().replace('\'', "''")
    );
    let status = Command::new("powershell.exe")
        .args(["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-Command",&script])
        .status().context("Impossible de créer le raccourci Windows.")?;
    if !status.success() { bail!("La création d'un raccourci a échoué."); }
    Ok(())
}
fn registry_root(m: &Manifest) -> RegKey {
    if m.installer.scope == "machine" { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) }
}
fn register_associations(m: &Manifest, entry: &Path) -> Result<()> {
    let root = registry_root(m);
    for assoc in &m.file_associations {
        let ext = assoc.extension.trim_start_matches('.');
        let prog_id = format!("BERKIOS.{}.{}", app_key(&m.app_id), ext);
        let (ext_key, _) = root.create_subkey(format!("Software\\Classes\\{}", assoc.extension))?;
        let existing: String = ext_key.get_value("").unwrap_or_default();
        // Do not replace another application's existing extension handler.
        if existing.is_empty() || existing == prog_id { ext_key.set_value("", &prog_id)?; }
        let (type_key, _) = root.create_subkey(format!("Software\\Classes\\{}", prog_id))?;
        type_key.set_value("", &assoc.description)?;
        let (icon, _) = root.create_subkey(format!("Software\\Classes\\{}\\DefaultIcon", prog_id))?;
        icon.set_value("", &format!("{}", entry.display()))?;
        let (cmd, _) = root.create_subkey(format!("Software\\Classes\\{}\\shell\\open\\command", prog_id))?;
        cmd.set_value("", &format!("\"{}\" \"%1\"", entry.display()))?;
    }
    Ok(())
}
fn register_uninstall(m: &Manifest, destination: &Path, uninstaller: &Path) -> Result<()> {
    let hkcu = if m.installer.scope == "machine" { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) };
    let path = format!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{}", app_key(&m.app_id));
    let (key, _) = hkcu.create_subkey(path)?;
    key.set_value("DisplayName", &m.name)?;
    key.set_value("DisplayVersion", &m.version)?;
    key.set_value("Publisher", &m.publisher)?;
    key.set_value("InstallLocation", &destination.to_string_lossy().to_string())?;
    key.set_value("UninstallString", &format!("\"{}\" --uninstall \"{}\" \"{}\"", uninstaller.display(), m.app_id, m.name))?;
    key.set_value("NoModify", &1u32)?;
    key.set_value("NoRepair", &1u32)?;
    Ok(())
}
fn prerequisite_ok(p: &Prerequisite) -> bool {
    match p.check.as_str() {
        "file" => Path::new(&p.value).exists(),
        "command" => Command::new("where.exe").arg(&p.value).output().map(|o| o.status.success()).unwrap_or(false),
        _ => false,
    }
}
fn install_prerequisites(m: &Manifest, destination: &Path, tx: &Sender<Event>) -> Result<()> {
    for p in &m.prerequisites {
        if prerequisite_ok(p) { continue; }
        if p.installer.is_empty() {
            bail!("Prérequis manquant : {}. Installez-le puis relancez l'installation.", p.name);
        }
        let rel = safe_path(Path::new(&p.installer))?;
        let installer = destination.join(rel);
        if !installer.is_file() { bail!("Installateur du prérequis introuvable : {}", p.name); }
        let _ = tx.send(Event::Progress(0.91, format!("Installation du prérequis : {}", p.name)));
        let status = Command::new(&installer).args(&p.args).status()
            .with_context(|| format!("Impossible de lancer le prérequis {}", p.name))?;
        if !status.success() {
            bail!("L'installation du prérequis {} a échoué (code {:?}).", p.name, status.code());
        }
        if !prerequisite_ok(p) {
            bail!("Le prérequis {} reste introuvable après son installation.", p.name);
        }
    }
    Ok(())
}
fn run_sc(args: &[String]) -> Result<()> {
    let status = Command::new("sc.exe").args(args).status().context("Impossible de lancer sc.exe")?;
    if !status.success() { bail!("Commande Service Control Manager échouée : {:?}", args); }
    Ok(())
}
fn configure_services(m: &Manifest, destination: &Path) -> Result<()> {
    for svc in &m.services {
        let executable = destination.join(safe_path(Path::new(&svc.executable))?);
        if !executable.is_file() { bail!("Exécutable du service absent : {}", svc.name); }
        let bin = format!("\"{}\" {}", executable.display(), svc.arguments.join(" "));
        let _ = run_sc(&["stop".into(), svc.name.clone()]);
        let create = vec!["create".into(), svc.name.clone(), "binPath=".into(), bin,
            "start=".into(), svc.start.clone(), "DisplayName=".into(), svc.display_name.clone()];
        // Existing services are reconfigured instead of silently creating a duplicate.
        if run_sc(&create).is_err() {
            run_sc(&["config".into(), svc.name.clone(), "binPath=".into(),
                format!("\"{}\" {}", executable.display(), svc.arguments.join(" ")),
                "start=".into(), svc.start.clone(), "DisplayName=".into(), svc.display_name.clone()])?;
        }
        if !svc.description.is_empty() {
            run_sc(&["description".into(), svc.name.clone(), svc.description.clone()])?;
        }
        if svc.start != "disabled" { run_sc(&["start".into(), svc.name.clone()])?; }
    }
    Ok(())
}
fn remove_services(m: &Manifest) {
    for svc in &m.services {
        let _ = Command::new("sc.exe").args(["stop", &svc.name]).status();
        let _ = Command::new("sc.exe").args(["delete", &svc.name]).status();
    }
}
fn install_inner(destination: PathBuf, tx: Sender<Event>) -> Result<()> {
    let (compressed, manifest) = load_manifest()?;
    fs::create_dir_all(&destination)?;
    let tar_data = zstd::stream::decode_all(compressed)?;
    let mut archive = tar::Archive::new(tar_data.as_slice());
    let total = manifest.files.len().max(1);
    let marker = destination.join(".berkios-install.json");
    let previous: Vec<String> = if marker.is_file() {
        serde_json::from_slice(&fs::read(&marker)?).unwrap_or_default()
    } else { Vec::new() };
    let current: std::collections::HashSet<String> = manifest.files.iter().map(|f| f.path.clone()).collect();
    let mut done = 0usize;
    let mut seen = std::collections::HashSet::new();
    for item in archive.entries()? {
        let mut entry = item?;
        if !entry.header().entry_type().is_file() { bail!("Le package contient une entrée non autorisée."); }
        let rel = safe_path(&entry.path()?.into_owned())?;
        if !seen.insert(rel.clone()) { bail!("Fichier dupliqué : {rel}"); }
        let expected = manifest.files.iter().find(|f| f.path == rel)
            .with_context(|| format!("Fichier absent du manifeste : {rel}"))?;
        let mut bytes = Vec::new(); entry.read_to_end(&mut bytes)?;
        let digest = Sha256::digest(&bytes);
        let hash = digest.iter().map(|b| format!("{:02x}", b)).collect::<String>();
        if bytes.len() as u64 != expected.size || hash != expected.sha256 {
            bail!("Vérification du fichier échouée : {rel}");
        }
        let target = destination.join(&rel);
        if let Some(parent) = target.parent() { fs::create_dir_all(parent)?; }
        fs::write(&target, &bytes)?;
        done += 1;
        let _ = tx.send(Event::Progress(done as f32 / total as f32 * 0.88,
            format!("Installation : {rel}")));
    }
    if done != manifest.files.len() { bail!("Le nombre de fichiers ne correspond pas au manifeste."); }
    // Remove only files listed by the previous BERKIOS manifest; never recursively clean user data.
    for old in previous {
        let rel = safe_path(Path::new(&old))?;
        if !current.contains(&rel) {
            let old_file = destination.join(&rel);
            if old_file.is_file() { let _ = fs::remove_file(old_file); }
        }
    }
    let owned: Vec<String> = manifest.files.iter().map(|f| f.path.clone()).collect();
    fs::write(&marker, serde_json::to_vec_pretty(&owned)?)?;
    let entry = destination.join(&manifest.entrypoint);
    if !entry.is_file() { bail!("Le point d'entrée déclaré est introuvable : {}", entry.display()); }
    install_prerequisites(&manifest, &destination, &tx)?;
    configure_services(&manifest, &destination)?;
    let uninstaller = destination.join("Uninstall.exe");
    if manifest.installer.create_uninstaller {
        let current_exe = env::current_exe()?;
        fs::copy(&current_exe, &uninstaller)?;
    }
    let start_base = if manifest.installer.scope == "machine" {
        env::var_os("PROGRAMDATA").map(PathBuf::from).context("PROGRAMDATA indisponible")?
    } else { env::var_os("APPDATA").map(PathBuf::from).context("APPDATA indisponible")? };
    let start = start_base.join("Microsoft").join("Windows").join("Start Menu").join("Programs").join(file_name(&manifest.name));
    if manifest.installer.start_menu_shortcut { create_shortcut(&start.join(format!("{}.lnk", file_name(&manifest.name))), &entry, &destination)?; }
    let desktop_base = if manifest.installer.scope == "machine" {
        env::var_os("PUBLIC").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("C:\\Users\\Public"))
    } else { env::var_os("USERPROFILE").map(PathBuf::from).context("USERPROFILE indisponible")? };
    let desktop = desktop_base.join("Desktop").join(format!("{}.lnk", file_name(&manifest.name)));
    if manifest.installer.desktop_shortcut { create_shortcut(&desktop, &entry, &destination)?; }
    register_associations(&manifest, &entry)?;
    if manifest.installer.create_uninstaller { register_uninstall(&manifest, &destination, &uninstaller)?; }
    let _ = tx.send(Event::Progress(1.0, "Installation terminée.".into()));
    Ok(())
}
fn service_exists(name: &str) -> bool {
    Command::new("sc.exe").args(["query", name]).output().map(|o| o.status.success()).unwrap_or(false)
}
fn rollback_services(m: &Manifest, existed: &[bool]) {
    for (index, svc) in m.services.iter().enumerate() {
        if existed.get(index).copied().unwrap_or(false) {
            let _ = Command::new("sc.exe").args(["start", &svc.name]).status();
        } else {
            let _ = Command::new("sc.exe").args(["stop", &svc.name]).status();
            let _ = Command::new("sc.exe").args(["delete", &svc.name]).status();
        }
    }
}
fn install(destination: PathBuf, tx: Sender<Event>) -> Result<()> {
    let (_, manifest) = load_manifest()?;
    let service_existed: Vec<bool> = manifest.services.iter().map(|svc| service_exists(&svc.name)).collect();
    fs::create_dir_all(&destination)?;
    let mut snapshot: Vec<(PathBuf, Option<Vec<u8>>)> = Vec::new();
    for item in &manifest.files {
        let rel = safe_path(Path::new(&item.path))?;
        let path = destination.join(rel);
        let old = if path.is_file() { Some(fs::read(&path)?) } else { None };
        snapshot.push((path, old));
    }
    let marker = destination.join(".berkios-install.json");
    let previous: Vec<String> = if marker.is_file() { serde_json::from_slice(&fs::read(&marker)?).unwrap_or_default() } else { Vec::new() };
    for old in previous {
        let rel = safe_path(Path::new(&old))?;
        let path = destination.join(rel);
        if !snapshot.iter().any(|(existing, _)| existing == &path) {
            let bytes = if path.is_file() { Some(fs::read(&path)?) } else { None };
            snapshot.push((path, bytes));
        }
    }
    snapshot.push((marker.clone(), if marker.is_file() { Some(fs::read(&marker)?) } else { None }));
    let uninstaller = destination.join("Uninstall.exe");
    snapshot.push((uninstaller.clone(), if uninstaller.is_file() { Some(fs::read(&uninstaller)?) } else { None }));
    match install_inner(destination.clone(), tx.clone()) {
        Ok(()) => Ok(()),
        Err(error) => {
            rollback_services(&manifest, &service_existed);
            for (path, old) in snapshot.into_iter().rev() {
                match old {
                    Some(bytes) => {
                        if let Some(parent) = path.parent() { let _ = fs::create_dir_all(parent); }
                        let _ = fs::write(path, bytes);
                    }
                    None => { let _ = fs::remove_file(path); }
                }
            }
            Err(error.context("Installation annulée : restauration des fichiers précédents effectuée."))
        }
    }
}
fn uninstall() -> Result<()> {
    let id = env::args().nth(2).unwrap_or_default();
    let (_, manifest) = load_manifest()?;
    let name = manifest.name.clone();
    let hkcu = if manifest.installer.scope == "machine" { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) };
    remove_services(&manifest);
    for assoc in &manifest.file_associations {
        let ext_path = format!("Software\\Classes\\{}", assoc.extension);
        if let Ok(ext_key) = hkcu.open_subkey_with_flags(&ext_path, KEY_READ | KEY_WRITE) {
            let current: String = ext_key.get_value("").unwrap_or_default();
            let expected = format!("BERKIOS.{}.{}", app_key(&id), assoc.extension.trim_start_matches('.'));
            if current == expected { let _ = hkcu.delete_subkey_all(&ext_path); }
        }
        let prog_id = format!("Software\\Classes\\BERKIOS.{}.{}", app_key(&id), assoc.extension.trim_start_matches('.'));
        let _ = hkcu.delete_subkey_all(prog_id);
    }
    let exe = env::current_exe()?;
    let install_dir = exe.parent().context("Dossier d'installation introuvable.")?.to_path_buf();
    let start_base = if manifest.installer.scope == "machine" { env::var_os("PROGRAMDATA").map(PathBuf::from).context("PROGRAMDATA indisponible")? } else { env::var_os("APPDATA").map(PathBuf::from).context("APPDATA indisponible")? };
    let start = start_base.join("Microsoft").join("Windows").join("Start Menu").join("Programs").join(file_name(&name));
    if manifest.installer.start_menu_shortcut { let _ = fs::remove_dir_all(start); }
    let desktop_base = if manifest.installer.scope == "machine" { env::var_os("PUBLIC").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("C:\\Users\\Public")) } else { env::var_os("USERPROFILE").map(PathBuf::from).context("USERPROFILE indisponible")? };
    let desktop = desktop_base.join("Desktop").join(format!("{}.lnk", file_name(&name)));
    if manifest.installer.desktop_shortcut { let _ = fs::remove_file(desktop); }
    let hkcu = if manifest.installer.scope == "machine" { RegKey::predef(HKEY_LOCAL_MACHINE) } else { RegKey::predef(HKEY_CURRENT_USER) };
    let key = format!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{}", app_key(&id));
    let _ = hkcu.delete_subkey_all(key);
    remove_owned_files(&install_dir, &manifest)?;
    // Uninstall.exe est en cours d'exécution : supprimé après sa fermeture, puis le dossier s'il est vide.
    let quote = |p: &Path| p.to_string_lossy().replace('\'', "''");
    let script = format!(
        "Start-Sleep -Seconds 2; Remove-Item -LiteralPath '{}' -Force; if (-not (Get-ChildItem -LiteralPath '{}' -Force)) {{ Remove-Item -LiteralPath '{}' -Force }}",
        quote(&exe), quote(&install_dir), quote(&install_dir));
    Command::new("powershell.exe").args(["-NoProfile","-WindowStyle","Hidden","-Command",&script])
        .current_dir(env::temp_dir()).spawn()
        .context("Impossible de planifier la suppression du désinstalleur.")?;
    Ok(())
}
/// Supprime les fichiers inscrits par l'installation, puis les dossiers devenus vides.
/// Tout autre fichier (données de l'utilisateur, dossier choisi déjà occupé) est conservé.
fn remove_owned_files(install_dir: &Path, m: &Manifest) -> Result<()> {
    let marker = install_dir.join(".berkios-install.json");
    let mut owned: Vec<String> = m.files.iter().map(|f| f.path.clone()).collect();
    if marker.is_file() {
        owned.extend(serde_json::from_slice::<Vec<String>>(&fs::read(&marker)?).unwrap_or_default());
    }
    let mut folders = std::collections::BTreeSet::new();
    for item in owned {
        let rel = safe_path(Path::new(&item))?;
        let path = install_dir.join(&rel);
        if path.is_file() { let _ = fs::remove_file(&path); }
        let mut parent = Path::new(&rel).parent();
        while let Some(dir) = parent {
            if dir.as_os_str().is_empty() { break; }
            folders.insert(dir.to_path_buf());
            parent = dir.parent();
        }
    }
    let _ = fs::remove_file(marker);
    // Ordre inverse : les sous-dossiers d'abord. remove_dir échoue (sans dégât) sur un dossier non vide.
    for dir in folders.iter().rev() { let _ = fs::remove_dir(install_dir.join(dir)); }
    Ok(())
}
struct SetupApp {
    manifest: Manifest,
    destination: String,
    accepted: bool,
    page: usize,
    progress: f32,
    status: String,
    receiver: Option<Receiver<Event>>,
    finished: bool,
    error: Option<String>,
}
impl SetupApp {
    fn new() -> Self {
        let (_, manifest) = load_manifest().expect("Invalid embedded BKSP package");
        let base = if manifest.installer.scope == "machine" {
            env::var_os("ProgramFiles").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("C:\\Program Files"))
        } else { env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(env::temp_dir).join("Programs") };
        let destination = base.join("BERKIOS").join(app_key(&manifest.app_id)).to_string_lossy().to_string();
        Self { manifest, destination, accepted: false, page: 0, progress: 0.0,
            status: "Prêt à installer.".into(), receiver: None, finished: false, error: None }
    }
    fn start_install(&mut self) {
        let (tx, rx) = mpsc::channel();
        self.receiver = Some(rx); self.page = 2; self.status = "Préparation de l'installation…".into();
        let path = PathBuf::from(self.destination.clone());
        thread::spawn(move || {
            let result = install(path, tx.clone()).map_err(|e| format!("{e:#}"));
            let _ = tx.send(Event::Finished(result));
        });
    }
}
impl eframe::App for SetupApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        if let Some(rx) = &self.receiver {
            while let Ok(event) = rx.try_recv() {
                match event {
                    Event::Progress(p, s) => { self.progress = p; self.status = s; }
                    Event::Finished(result) => {
                        self.finished = result.is_ok();
                        if let Err(e) = result { self.error = Some(e); }
                        self.page = 3;
                    }
                }
            }
        }
        egui::CentralPanel::default().show(ctx, |ui| {
            ui.vertical_centered(|ui| {
                ui.add_space(10.0);
                ui.heading(egui::RichText::new("BERKIOS SETUP").size(28.0).strong().color(egui::Color32::from_rgb(70,140,255)));
                ui.label("Assistant d'installation");
                ui.add_space(18.0);
            });
            ui.separator();
            match self.page {
                0 => {
                    ui.add_space(20.0);
                    ui.heading(format!("Bienvenue dans l'installation de {}", self.manifest.name));
                    ui.label(format!("Version {} • Éditeur {}", self.manifest.version, self.manifest.publisher));
                    ui.add_space(16.0);
                    ui.label("Cet assistant va installer l'application sur votre ordinateur.");
                    ui.label("Les fichiers du package sont vérifiés avant leur écriture.");
                    if !self.manifest.prerequisites.is_empty() {
                        ui.add_space(8.0);
                        ui.heading("Prérequis");
                        for p in &self.manifest.prerequisites {
                            let status = if prerequisite_ok(p) { "déjà présent" } else if p.installer.is_empty() { "à installer manuellement" } else { "installateur inclus" };
                            ui.label(format!("• {} — {}", p.name, status));
                        }
                        ui.label("Les installateurs inclus seront exécutés après votre accord.");
                    }
                    ui.add_space(20.0);
                    ui.checkbox(&mut self.accepted, "J'accepte de continuer l'installation.");
                    ui.with_layout(egui::Layout::bottom_up(egui::Align::RIGHT), |ui| {
                        if ui.add_enabled(self.accepted, egui::Button::new("Suivant  ›")).clicked() { self.page = 1; }
                    });
                }
                1 => {
                    ui.add_space(14.0); ui.heading("Choisir le dossier d'installation");
                    ui.label("Dossier de destination :");
                    ui.add(egui::TextEdit::singleline(&mut self.destination).desired_width(f32::INFINITY));
                    ui.add_space(8.0);
                    let marker = PathBuf::from(self.destination.clone()).join(".berkios-install.json");
                    if marker.is_file() {
                        ui.colored_label(egui::Color32::from_rgb(70,190,130), "Une installation existante a été détectée : mise à jour / réparation.");
                    } else {
                        ui.label("Nouvelle installation pour votre compte Windows, sans privilèges administrateur.");
                    }
                    ui.with_layout(egui::Layout::bottom_up(egui::Align::RIGHT), |ui| {
                        let action = if PathBuf::from(self.destination.clone()).join(".berkios-install.json").is_file() { "Mettre à jour / réparer" } else { "Installer" };
                        if ui.button(action).clicked() { self.start_install(); }
                        if ui.button("‹ Retour").clicked() { self.page = 0; }
                    });
                }
                2 => {
                    ui.add_space(18.0); ui.heading("Installation en cours");
                    ui.label(&self.status);
                    ui.add_space(12.0); ui.add(egui::ProgressBar::new(self.progress).show_percentage());
                    ui.label(&self.destination);
                    ctx.request_repaint_after(std::time::Duration::from_millis(100));
                }
                _ => {
                    ui.add_space(20.0);
                    if self.finished {
                        ui.heading("Installation terminée !");
                        ui.label(format!("{} a été installé avec succès.", self.manifest.name));
                        ui.label("Les options configurées ont été appliquées à l’installation.");
                    } else {
                        ui.heading("L'installation a échoué.");
                        ui.colored_label(egui::Color32::LIGHT_RED, self.error.as_deref().unwrap_or("Erreur inconnue."));
                    }
                    ui.add_space(20.0);
                    ui.with_layout(egui::Layout::bottom_up(egui::Align::RIGHT), |ui| {
                        if ui.button("Terminer").clicked() { ctx.send_viewport_cmd(egui::ViewportCommand::Close); }
                    });
                }
            }
        });
    }
}
pub fn run() -> Result<()> {
    let (_, manifest) = load_manifest()?;
    let args: Vec<String> = env::args().skip(1).collect();
    let elevated = args.iter().any(|a| a == "--elevated");
    if manifest.installer.scope == "machine" && !elevated {
        let exe = env::current_exe()?;
        let escaped = exe.to_string_lossy().replace('\'', "''");
        let forwarded = args.iter().filter(|a| a.as_str() != "--elevated")
            .map(|a| format!("'{}'", a.replace('\'', "''"))).collect::<Vec<_>>().join(",");
        let elevated_args = if forwarded.is_empty() { "'--elevated'".to_string() }
            else { format!("{forwarded},'--elevated'") };
        let script = format!("Start-Process -FilePath '{}' -ArgumentList @({}) -Verb RunAs", escaped, elevated_args);
        let status = Command::new("powershell.exe").args(["-NoProfile","-Command",&script]).status()
            .context("Impossible de demander l'élévation UAC")?;
        if !status.success() { bail!("L'élévation administrateur a été refusée ou a échoué."); }
        return Ok(());
    }
    if args.first().map(String::as_str) == Some("--uninstall") { return uninstall(); }
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default().with_inner_size([640.0, 440.0])
            .with_min_inner_size([560.0, 380.0]),
        ..Default::default()
    };
    eframe::run_native("BERKIOS SETUP", options, Box::new(|_cc| Box::new(SetupApp::new())))
        .map_err(|e| anyhow::anyhow!("Erreur de l'interface d'installation : {e}"))?;
    Ok(())
}
}
