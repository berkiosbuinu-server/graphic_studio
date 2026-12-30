// BERKIOS GRAPHIC Studio — coque desktop Tauri v2.
//  - sert le Studio compilé (dist-studio) depuis le protocole interne de Tauri (aucun port réseau) ;
//  - lance le Bridge local (Node en sidecar) avec un jeton aléatoire propre à la session ;
//  - fournit les dialogues natifs Ouvrir / Enregistrer, SQLite local, association .berkios, confirmation à la fermeture.
// L'interface web reste identique : le script shim.js recrée `window.berkiosDesktop` (API Desktop commune).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bridge;
mod emulator;
mod db;
mod util;

use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Manager, RunEvent, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

const SHIM: &str = include_str!("shim.js");
const APP_TITLE: &str = "BERKIOS GRAPHIC STUDIO 2027";
const EDITOR_LABEL: &str = "editor";
const EDITOR_TITLE: &str = "BERKIOS Editor";

struct AppState {
    bridge: Option<Arc<bridge::Bridge>>,
    emulator: Option<Arc<emulator::Emulator>>,
    db: db::Db,
    pending_project: Mutex<Option<PathBuf>>,
    force_close: AtomicBool,
    close_pending: AtomicBool,
    editor_force_close: AtomicBool,
    editor_close_pending: AtomicBool,
    authorized_roots: Mutex<Vec<PathBuf>>,
}

fn reply(r: Result<Value, String>) -> Result<Value, String> {
    Ok(match r { Ok(v) => v, Err(e) => json!({ "ok": false, "error": e }) })
}

fn error_box(app: &AppHandle, title: &str, message: &str) {
    app.dialog().message(message).title(title).kind(MessageDialogKind::Error).show(|_| {});
}

fn documents_dir(app: &AppHandle) -> PathBuf {
    app.path().document_dir().or_else(|_| app.path().home_dir()).unwrap_or_else(|_| PathBuf::from("."))
}

fn file_path(f: tauri_plugin_dialog::FilePath) -> Option<PathBuf> { f.into_path().ok() }

// ───────────────────────── Commandes appelées par l'interface (via shim.js) ─────────────────────────

#[tauri::command]
async fn save_project(app: AppHandle, suggested_name: String, content: String) -> Result<Value, String> {
    let name = util::sanitize_name(&suggested_name, "projet.berkios");
    let picked = app.dialog().file()
        .set_title("Enregistrer le projet BERKIOS")
        .set_directory(documents_dir(&app))
        .set_file_name(&name)
        .add_filter("Projet BERKIOS", &["berkios"])
        .blocking_save_file();
    let Some(path) = picked.and_then(file_path) else { return Ok(json!({ "ok": false, "canceled": true })); };
    let path = util::with_extension_if_missing(path, &["berkios"], "berkios");
    reply(std::fs::write(&path, content).map(|_| json!({ "ok": true, "path": path.to_string_lossy() })).map_err(|e| e.to_string()))
}

#[tauri::command]
async fn open_project(app: AppHandle) -> Result<Value, String> {
    let picked = app.dialog().file()
        .set_title("Ouvrir un projet BERKIOS")
        .add_filter("Projet BERKIOS (.berkios, .json) ou dossier de projet (.zip)", &["berkios", "json", "zip"])
        .blocking_pick_file();
    let Some(path) = picked.and_then(file_path) else { return Ok(Value::Null); };
    match util::read_project_file(&path) {
        Ok(v) => Ok(v),
        Err(e) => { error_box(&app, "Ouverture impossible", &e); Ok(Value::Null) }
    }
}

#[tauri::command]
async fn read_image_file(path: String, base: Option<String>) -> Result<Value, String> {
    let clean = path.replace('\\', "/");
    let file = match (clean.strip_prefix("assets/"), base.filter(|b| !b.is_empty())) {
        (Some(rest), Some(dir)) if !rest.split('/').any(|p| p == "..") => std::path::PathBuf::from(dir).join(rest),
        _ => std::path::PathBuf::from(&clean),
    };
    if !file.is_absolute() { return Err("Chemin d'image invalide.".into()); }
    let size = std::fs::metadata(&file).map_err(|_| "Image introuvable.")?.len();
    if size > 5 * 1024 * 1024 { return Err("Image trop lourde (5 Mo maximum).".into()); }
    let data = std::fs::read(&file).map_err(|e| e.to_string())?;
    let kind = if data.starts_with(&[0x89, b'P', b'N', b'G']) { "png" }
        else if data.starts_with(&[0xFF, 0xD8, 0xFF]) { "jpeg" }
        else if data.starts_with(b"GIF8") { "gif" }
        else if data.len() > 12 && &data[8..12] == b"WEBP" { "webp" }
        else if data.starts_with(b"BM") { "bmp" }
        else { return Err("Ce fichier n'est pas une image.".into()); };
    Ok(serde_json::json!({ "ok": true, "data": format!("data:image/{};base64,{}", kind, util::base64_encode(&data)) }))
}

#[tauri::command]
async fn pick_assets_folder(app: AppHandle) -> Result<Value, String> {
    let picked = app.dialog().file().set_title("Dossier des images (assets)").blocking_pick_folder();
    Ok(serde_json::json!({ "ok": picked.is_some(), "path": picked.map(|p| p.to_string()) }))
}

#[tauri::command]
async fn take_launch_project(state: State<'_, AppState>) -> Result<Value, String> {
    let file = state.pending_project.lock().ok().and_then(|mut g| g.take());
    Ok(file.and_then(|f| util::read_project_file(&f).ok()).unwrap_or(Value::Null))
}

#[tauri::command]
async fn read_data_file(app: AppHandle) -> Result<Value, String> {
    let picked = app.dialog().file()
        .set_title("Lire un fichier de données")
        .add_filter("Fichiers de données", &["txt", "json", "csv"])
        .blocking_pick_file();
    let Some(path) = picked.and_then(file_path) else { return Ok(json!({ "ok": false, "canceled": true })); };
    reply((|| {
        let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
        if !meta.is_file() { return Err("Le chemin sélectionné n'est pas un fichier.".to_string()); }
        if meta.len() as usize > util::MAX_DATA_BYTES { return Err("Le fichier dépasse la limite de 10 Mio.".to_string()); }
        let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        Ok(json!({ "ok": true, "name": name, "path": path.to_string_lossy(), "content": content }))
    })())
}

#[tauri::command]
async fn write_data_file(app: AppHandle, suggested_name: String, content: String, format: String) -> Result<Value, String> {
    let ext = util::data_format(&format);
    if content.len() > util::MAX_DATA_BYTES { return Ok(json!({ "ok": false, "error": "Les données dépassent la limite de 10 Mio." })); }
    let mut base = util::sanitize_name(&suggested_name, "donnees");
    for e in [".json", ".csv", ".txt"] { if base.to_lowercase().ends_with(e) { base.truncate(base.len() - e.len()); break; } }
    if base.is_empty() { base = "donnees".into(); }
    let picked = app.dialog().file()
        .set_title("Enregistrer les données")
        .set_directory(documents_dir(&app))
        .set_file_name(format!("{}.{}", base, ext))
        .add_filter(format!("{} ({})", ext.to_uppercase(), ext), &[ext])
        .blocking_save_file();
    let Some(path) = picked.and_then(file_path) else { return Ok(json!({ "ok": false, "canceled": true })); };
    let target = util::with_extension_if_missing(path, &["json", "csv", "txt"], ext);
    let bytes = content.len();
    reply(std::fs::write(&target, content).map(|_| json!({ "ok": true, "path": target.to_string_lossy(), "bytes": bytes })).map_err(|e| e.to_string()))
}



// ───────────────────────── Espace de travail fichiers (chemins relatifs et confinés) ─────────────────────────
fn workspace_root(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?.join("workspace");
    std::fs::create_dir_all(&root).map_err(|e| format!("Impossible de préparer le répertoire de travail : {e}"))?;
    root.canonicalize().map_err(|e| e.to_string())
}

fn workspace_path(app: &AppHandle, relative: &str, allow_missing: bool) -> Result<(PathBuf, PathBuf), String> {
    let root = workspace_root(app)?;
    let raw = Path::new(relative.trim());
    if relative.trim().is_empty() || raw.is_absolute() || raw.components().any(|c| !matches!(c, std::path::Component::Normal(_))) {
        return Err("Chemin refusé : utilisez un chemin relatif au répertoire de travail, sans .. ni chemin absolu.".into());
    }
    let candidate = root.join(raw);
    match std::fs::symlink_metadata(&candidate) {
        Ok(_) => {
            // canonicalize échoue sur un lien symbolique cassé : on le refuse plutôt que de le traiter comme absent.
            let resolved = candidate.canonicalize().map_err(|e| format!("Chemin existant non résolvable ou lien symbolique cassé : {e}"))?;
            if !resolved.starts_with(&root) { return Err("Chemin refusé : il sort du répertoire de travail.".into()); }
            Ok((root, resolved))
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound && allow_missing => {
            let parent = candidate.parent().ok_or("Chemin invalide.")?;
            std::fs::create_dir_all(parent).map_err(|e| format!("Création du dossier parent impossible : {e}"))?;
            let resolved_parent = parent.canonicalize().map_err(|e| e.to_string())?;
            if !resolved_parent.starts_with(&root) { return Err("Chemin refusé : il sort du répertoire de travail.".into()); }
            Ok((root, resolved_parent.join(candidate.file_name().ok_or("Nom de fichier manquant.")?)))
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Err(format!("Chemin introuvable dans le répertoire de travail : {}", relative)),
        Err(error) => Err(format!("Vérification du chemin impossible : {error}")),
    }
}

fn resolve_user_path(app: &AppHandle, state: &State<'_, AppState>, path: &str, allow_missing: bool) -> Result<(PathBuf, PathBuf), String> {
    let raw = Path::new(path.trim());
    if !raw.is_absolute() { return workspace_path(app, path, allow_missing); }
    let roots = state.authorized_roots.lock().map_err(|_| "Registre des autorisations indisponible.")?;
    let canonical_roots: Vec<PathBuf> = roots.iter().filter_map(|r| r.canonicalize().ok()).collect();
    let resolved = if raw.exists() {
        raw.canonicalize().map_err(|e| format!("Chemin externe introuvable ou non résolvable : {e}"))?
    } else if allow_missing {
        // Remonter jusqu'au premier parent existant pour autoriser la création de sous-dossiers.
        let mut ancestor = raw.parent().ok_or("Chemin externe invalide.")?.to_path_buf();
        while !ancestor.exists() {
            let next = ancestor.parent().ok_or("Chemin externe invalide.")?.to_path_buf();
            if next == ancestor { return Err("Aucun dossier parent existant pour ce chemin externe.".into()); }
            ancestor = next;
        }
        let real_ancestor = ancestor.canonicalize().map_err(|e| e.to_string())?;
        let root = canonical_roots.iter().find(|r| real_ancestor.starts_with(r.as_path())).ok_or(
            "Accès refusé : ce chemin externe n'est pas dans un dossier autorisé. Exécutez d'abord autoriser-dossier-externe.")?;
        let _ = root;
        let parent = raw.parent().ok_or("Chemin externe invalide.")?;
        std::fs::create_dir_all(parent).map_err(|e| format!("Création des dossiers parents impossible : {e}"))?;
        let real_parent = parent.canonicalize().map_err(|e| e.to_string())?;
        if !canonical_roots.iter().any(|r| real_parent.starts_with(r)) { return Err("Accès refusé : le chemin externe sort du dossier autorisé.".into()); }
        real_parent.join(raw.file_name().ok_or("Nom de fichier manquant.")?)
    } else {
        return Err(format!("Chemin externe introuvable : {}", path));
    };
    let root = canonical_roots.iter().find(|r| resolved.starts_with(r.as_path())).cloned()
        .ok_or("Accès refusé : ce chemin externe n'est pas dans un dossier autorisé. Exécutez d'abord autoriser-dossier-externe.")?;
    Ok((root, resolved))
}

#[tauri::command]
async fn authorize_external_folder(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let picked = app.dialog().file().set_title("Autoriser un dossier pour BERKIOS").blocking_pick_folder();
    let Some(path) = picked.and_then(file_path) else { return Ok(json!({ "ok": false, "canceled": true })); };
    let root = path.canonicalize().map_err(|e| format!("Dossier non accessible : {e}"))?;
    if !root.is_dir() { return Err("Le chemin choisi n'est pas un dossier.".into()); }
    let mut roots = state.authorized_roots.lock().map_err(|_| "Registre des autorisations indisponible.")?;
    if !roots.contains(&root) { roots.push(root.clone()); }
    Ok(json!({ "ok": true, "path": root.to_string_lossy(), "message": "Dossier autorisé jusqu'à la fermeture de l'application." }))
}

#[tauri::command]
async fn revoke_external_folders(state: State<'_, AppState>) -> Result<Value, String> {
    state.authorized_roots.lock().map_err(|_| "Registre des autorisations indisponible.")?.clear();
    Ok(json!({ "ok": true }))
}

#[tauri::command]
async fn workspace_read_file(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<Value, String> {
    let (_root, target) = resolve_user_path(&app, &state, &path, false)?;
    let meta = std::fs::metadata(&target).map_err(|e| e.to_string())?;
    if !meta.is_file() { return Err("Le chemin demandé n'est pas un fichier.".into()); }
    if meta.len() > util::MAX_DATA_BYTES as u64 { return Err("Le fichier dépasse la limite de 10 Mio.".into()); }
    let content = std::fs::read_to_string(&target).map_err(|e| format!("Lecture UTF-8 impossible : {e}"))?;
    Ok(json!({ "ok": true, "content": content, "path": path }))
}

#[tauri::command]
async fn workspace_write_file(app: AppHandle, state: State<'_, AppState>, path: String, content: String) -> Result<Value, String> {
    if content.len() > util::MAX_DATA_BYTES { return Err("Le contenu dépasse la limite de 10 Mio.".into()); }
    let (_root, target) = resolve_user_path(&app, &state, &path, true)?;
    std::fs::write(&target, content.as_bytes()).map_err(|e| format!("Écriture impossible : {e}"))?;
    Ok(json!({ "ok": true, "bytes": content.len(), "path": path }))
}

#[tauri::command]
async fn workspace_list_folder(app: AppHandle, state: State<'_, AppState>, path: Option<String>) -> Result<Value, String> {
    let root = workspace_root(&app)?;
    let folder = match path.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != ".") {
        Some(relative) => resolve_user_path(&app, &state, relative, false)?.1,
        None => root.clone(),
    };
    if !folder.is_dir() { return Err("Le chemin demandé n'est pas un dossier.".into()); }
    let mut entries = Vec::new();
    for entry in std::fs::read_dir(&folder).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let kind = entry.file_type().map_err(|e| e.to_string())?;
        if kind.is_symlink() { continue; }
        entries.push(json!({ "name": entry.file_name().to_string_lossy(), "type": if kind.is_dir() { "directory" } else if kind.is_file() { "file" } else { "other" } }));
    }
    entries.sort_by(|a, b| a["name"].as_str().unwrap_or("").to_lowercase().cmp(&b["name"].as_str().unwrap_or("").to_lowercase()));
    Ok(json!({ "ok": true, "entries": entries, "path": path.unwrap_or_default() }))
}

#[tauri::command]
async fn workspace_create_folder(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<Value, String> {
    let (root, target) = resolve_user_path(&app, &state, &path, true)?;
    std::fs::create_dir_all(&target).map_err(|e| format!("Création du dossier impossible : {e}"))?;
    let resolved = target.canonicalize().map_err(|e| e.to_string())?;
    if !resolved.starts_with(&root) { return Err("Chemin refusé : il sort du répertoire de travail.".into()); }
    Ok(json!({ "ok": true, "path": path }))
}

#[tauri::command]
async fn workspace_delete_folder(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<Value, String> {
    let (root, target) = resolve_user_path(&app, &state, &path, false)?;
    if target == root { return Err("Refus de supprimer le répertoire de travail racine.".into()); }
    if !target.is_dir() { return Err("Le chemin demandé n'est pas un dossier.".into()); }
    std::fs::remove_dir_all(&target).map_err(|e| format!("Suppression récursive impossible : {e}"))?;
    Ok(json!({ "ok": true, "path": path }))
}

#[tauri::command]
async fn sqlite_save_form(state: State<'_, AppState>, storage_key: String, payload: Value) -> Result<Value, String> {
    reply(state.db.save_form(&storage_key, &payload).map(|_| json!({ "ok": true })))
}

#[tauri::command]
async fn sqlite_load_form(state: State<'_, AppState>, storage_key: String) -> Result<Value, String> {
    reply(state.db.load_form(&storage_key).map(|r| match r {
        Some((payload, updated)) => json!({ "ok": true, "payload": payload, "updatedAt": updated }),
        None => json!({ "ok": true, "found": false }),
    }))
}

#[tauri::command]
async fn data_create(state: State<'_, AppState>, model_id: String, values: Value) -> Result<Value, String> {
    reply(state.db.create(&model_id, &values).map(|r| json!({ "ok": true, "id": r.id, "values": r.values, "updatedAt": r.updated_at })))
}

#[tauri::command]
async fn data_list(state: State<'_, AppState>, model_id: String) -> Result<Value, String> {
    reply(state.db.list(&model_id).map(|rows| {
        let records: Vec<Value> = rows.into_iter().map(|r| json!({ "id": r.id, "values": r.values, "updatedAt": r.updated_at })).collect();
        json!({ "ok": true, "records": records })
    }))
}

#[tauri::command]
async fn data_update(state: State<'_, AppState>, model_id: String, record_id: String, values: Value) -> Result<Value, String> {
    reply(state.db.update(&model_id, &record_id, &values).map(|r| json!({ "ok": true, "id": r.id, "values": r.values, "updatedAt": r.updated_at })))
}

#[tauri::command]
async fn data_delete(state: State<'_, AppState>, model_id: String, record_id: String) -> Result<Value, String> {
    reply(state.db.delete(&model_id, &record_id).map(|id| json!({ "ok": true, "id": id })))
}

#[tauri::command]
async fn set_title(window: WebviewWindow, title: String) -> Result<(), String> {
    let app_title = if window.label() == EDITOR_LABEL { EDITOR_TITLE } else { APP_TITLE };
    let t = if title.trim().is_empty() { app_title.to_string() } else { format!("{} — {}", title, app_title) };
    window.set_title(&t).map_err(|e| e.to_string())
}

#[tauri::command]
async fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    let lower = url.to_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://")) { return Err("Lien refusé.".into()); }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

/// Réponse de l'interface à « des modifications ne sont-elles pas exportées ? » avant fermeture.
#[tauri::command]
async fn dirty_reply(window: WebviewWindow, state: State<'_, AppState>, dirty: bool) -> Result<(), String> {
    if !state.close_pending.swap(false, Ordering::SeqCst) { return Ok(()); }
    if !dirty {
        state.force_close.store(true, Ordering::SeqCst);
        let _ = window.close();
        return Ok(());
    }
    let quit = window.app_handle().dialog()
        .message("Des modifications n'ont pas été exportées en .berkios.\n\nElles restent toutefois récupérables à la prochaine ouverture (sauvegarde automatique).")
        .title(APP_TITLE)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom("Quitter sans exporter".to_string(), "Annuler".to_string()))
        .blocking_show();
    if quit {
        state.force_close.store(true, Ordering::SeqCst);
        let _ = window.close();
    }
    Ok(())
}

/// Ouvre BERKIOS Editor (éditeur des applications en ligne de commande) ou ramène sa fenêtre au premier plan.
#[tauri::command]
async fn open_editor(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(EDITOR_LABEL) {
        let _ = w.unminimize();
        return w.set_focus().map_err(|e| e.to_string());
    }
    create_editor_window(&app, state.bridge.as_deref()).map(|_| ()).map_err(|e| e.to_string())
}

/// Réponse de l'éditeur à « des fichiers ne sont-ils pas enregistrés ? » avant fermeture de sa fenêtre.
#[tauri::command]
async fn editor_dirty_reply(window: WebviewWindow, state: State<'_, AppState>, dirty: bool) -> Result<(), String> {
    if !state.editor_close_pending.swap(false, Ordering::SeqCst) { return Ok(()); }
    if !dirty {
        state.editor_force_close.store(true, Ordering::SeqCst);
        let _ = window.close();
        return Ok(());
    }
    let quit = window.app_handle().dialog()
        .message("Des fichiers n'ont pas été enregistrés.\n\nSi vous fermez maintenant, ces modifications seront perdues.")
        .title(EDITOR_TITLE)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom("Fermer sans enregistrer".to_string(), "Annuler".to_string()))
        .blocking_show();
    if quit {
        state.editor_force_close.store(true, Ordering::SeqCst);
        let _ = window.close();
    }
    Ok(())
}

// ───────────────────────── Ouverture de fichiers / fenêtre ─────────────────────────

fn send_open(app: &AppHandle, path: &Path) {
    match util::read_project_file(path) {
        Ok(v) => {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.eval(&format!("window.__berkiosOpen && window.__berkiosOpen({});", v));
                let _ = w.unminimize();
                let _ = w.set_focus();
            } else if let Some(st) = app.try_state::<AppState>() {
                if let Ok(mut g) = st.pending_project.lock() { *g = Some(path.to_path_buf()); }
            }
        }
        Err(e) => error_box(app, "Ouverture impossible", &e),
    }
}

fn find_resource(app: &AppHandle, name: &str) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(r) = app.path().resource_dir() {
        let r = util::clean_path(r);
        candidates.push(r.join("resources").join(name));
        candidates.push(r.join(name));
    }
    if cfg!(debug_assertions) { candidates.push(Path::new(env!("CARGO_MANIFEST_DIR")).join("resources").join(name)); }
    candidates.into_iter().find(|p| p.exists())
}

fn find_node() -> PathBuf {
    let exe_name = if cfg!(windows) { "node.exe" } else { "node" };
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let p = dir.join(exe_name);
            if p.is_file() { return p; }
        }
    }
    PathBuf::from("node") // développement : Node du PATH
}

fn allowed_origins() -> Vec<String> {
    let mut v: Vec<String> = ["http://tauri.localhost", "https://tauri.localhost", "tauri://localhost"].iter().map(|s| s.to_string()).collect();
    if cfg!(debug_assertions) {
        v.push("http://127.0.0.1:5173".into());
        v.push("http://localhost:5173".into());
    }
    v
}

/// Script injecté dans chaque fenêtre : crée `window.berkiosDesktop` (version, plateforme, URL et jeton du Bridge, de l'émulateur).
fn shim_script(app: &AppHandle, bridge: Option<&bridge::Bridge>, emulator: Option<&emulator::Emulator>) -> String {
    let platform = if cfg!(windows) { "win32" } else if cfg!(target_os = "macos") { "darwin" } else { "linux" };
    let config = json!({
        "version": app.package_info().version.to_string(),
        "platform": platform,
        "bridgeUrl": bridge.map(|b| format!("http://127.0.0.1:{}", b.port)).unwrap_or_default(),
        "bridgeToken": bridge.map(|b| b.token.clone()).unwrap_or_default(),
        "emulatorUrl": emulator.map(|e| format!("http://127.0.0.1:{}", e.port)).unwrap_or_default(),
        "emulatorToken": emulator.map(|e| e.token.clone()).unwrap_or_default(),
    });
    SHIM.replace("__BERKIOS_CONFIG__", &config.to_string())
}

fn create_window(app: &AppHandle, bridge: Option<&bridge::Bridge>, emulator: Option<&emulator::Emulator>) -> tauri::Result<WebviewWindow> {
    let script = shim_script(app, bridge, emulator);
    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title(APP_TITLE)
        .inner_size(1440.0, 900.0)
        .min_inner_size(1024.0, 640.0)
        .center()
        .initialization_script(&script)
        .build()?;

    // Fermeture : on demande d'abord à l'interface si des modifications ne sont pas exportées.
    let w = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            let st = w.state::<AppState>();
            if st.force_close.load(Ordering::SeqCst) { return; }
            api.prevent_close();
            if st.close_pending.swap(true, Ordering::SeqCst) { return; }
            let _ = w.eval("window.__berkiosQueryDirty && window.__berkiosQueryDirty();");
            let w2 = w.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(1500)); // interface bloquée ou absente : ne pas empêcher la fermeture
                let st = w2.state::<AppState>();
                if st.close_pending.swap(false, Ordering::SeqCst) {
                    st.force_close.store(true, Ordering::SeqCst);
                    let _ = w2.close();
                }
            });
        }
    });
    Ok(window)
}

/// Fenêtre de BERKIOS Editor : même pont `berkiosDesktop` (URL + jeton du Bridge) que le Studio, page `editor/index.html`.
fn create_editor_window(app: &AppHandle, bridge: Option<&bridge::Bridge>) -> tauri::Result<WebviewWindow> {
    let script = shim_script(app, bridge, None); // l'éditeur n'utilise pas l'émulateur mobile
    let window = WebviewWindowBuilder::new(app, EDITOR_LABEL, WebviewUrl::App("editor/index.html".into()))
        .title(EDITOR_TITLE)
        .inner_size(1280.0, 820.0)
        .min_inner_size(900.0, 560.0)
        .center()
        .initialization_script(&script)
        .build()?;

    // Fermeture : l'éditeur indique lui-même s'il reste des fichiers non enregistrés (même mécanique que la fenêtre principale).
    let w = window.clone();
    window.on_window_event(move |event| {
        match event {
            WindowEvent::CloseRequested { api, .. } => {
                let st = w.state::<AppState>();
                if st.editor_force_close.load(Ordering::SeqCst) { return; }
                api.prevent_close();
                if st.editor_close_pending.swap(true, Ordering::SeqCst) { return; }
                let _ = w.eval("window.__berkiosEditorQueryDirty && window.__berkiosEditorQueryDirty();");
                let w2 = w.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(1500)); // interface bloquée ou absente : ne pas empêcher la fermeture
                    let st = w2.state::<AppState>();
                    if st.editor_close_pending.swap(false, Ordering::SeqCst) {
                        st.editor_force_close.store(true, Ordering::SeqCst);
                        let _ = w2.close();
                    }
                });
            }
            WindowEvent::Destroyed => {
                // La prochaine fenêtre de l'éditeur doit redemander la confirmation.
                let st = w.state::<AppState>();
                st.editor_force_close.store(false, Ordering::SeqCst);
                st.editor_close_pending.store(false, Ordering::SeqCst);
            }
            _ => {}
        }
    });
    Ok(window)
}


#[tauri::command]
async fn open_application_window(
    app: AppHandle,
    caller: WebviewWindow,
    state: State<'_, AppState>,
    url: String,
    title: String,
    width: f64,
    height: f64,
) -> Result<Value, String> {
    if caller.label() != "main" {
        return Err("Seule la fenêtre du Studio peut ouvrir le mode Application.".into());
    }
    let parsed = url::Url::parse(&url).map_err(|_| "URL de prévisualisation invalide.".to_string())?;
    if parsed.scheme() != "http" || parsed.host_str() != Some("127.0.0.1") || parsed.port().is_none()
        || parsed.path() != "/" || parsed.query().is_some() || parsed.fragment().is_some()
        || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("La fenêtre Application accepte uniquement une URL racine locale 127.0.0.1.".into());
    }
    if let Some(existing) = app.get_webview_window("application") {
        existing.navigate(parsed).map_err(|e| e.to_string())?;
        existing.set_title(&title).map_err(|e| e.to_string())?;
        existing.set_focus().map_err(|e| e.to_string())?;
        return Ok(json!({ "ok": true, "reused": true }));
    }
    let script = shim_script(&app, state.bridge.as_deref(), state.emulator.as_deref());
    let w = width.clamp(320.0, 1920.0);
    let h = height.clamp(280.0, 1200.0);
    let window = WebviewWindowBuilder::new(&app, "application", WebviewUrl::External(parsed))
        .title(if title.trim().is_empty() { "Application BERKIOS" } else { &title })
        .inner_size(w, h)
        .min_inner_size(320.0, 280.0)
        .center()
        .initialization_script(&script)
        .build()
        .map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    Ok(json!({ "ok": true, "reused": false }))
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(f) = util::find_project_arg(argv.into_iter().skip(1)) { send_open(app, &f); }
            else if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.set_focus(); }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            save_project, open_project, take_launch_project, read_image_file, pick_assets_folder, read_data_file, write_data_file, open_application_window,
            sqlite_save_form, sqlite_load_form, data_create, data_list, data_update, data_delete,
            workspace_read_file, workspace_write_file, workspace_list_folder, workspace_create_folder, workspace_delete_folder,
            authorize_external_folder, revoke_external_folders,
            set_title, open_external, dirty_reply, open_editor, editor_dirty_reply
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let paths = handle.path();

            // Base SQLite locale (reprise de l'ancienne base Desktop si elle existe).
            let data_dir = paths.app_data_dir()?.join("data");
            let db_path = data_dir.join("berkios-local.sqlite");
            if let Ok(roaming) = paths.data_dir() {
                let legacy: Vec<PathBuf> = ["BERKIOS GRAPHIC Studio", "berkios-graphic-desktop"].iter()
                    .map(|n| roaming.join(n).join("data").join("berkios-local.sqlite")).collect();
                db::migrate_legacy(&db_path, &legacy);
            }

            // Bridge local.
            let mut bridge: Option<Arc<bridge::Bridge>> = None;
            let mut bridge_error: Option<String> = None;
            match find_resource(&handle, "bridge") {
                None => bridge_error = Some("Le dossier du Bridge est introuvable dans l'application.".into()),
                Some(dir) => {
                    let out = documents_dir(&handle).join("BERKIOS").join("Generations");
                    let log = paths.app_log_dir().ok().map(|d| d.join("bridge.log"));
                    match bridge::Bridge::start(&find_node(), &dir, &allowed_origins(), &out, log) {
                        Ok(b) => bridge = Some(Arc::new(b)),
                        Err(e) => bridge_error = Some(e),
                    }
                }
            }

            // Service d'émulation : le lecteur compilé est partagé avec les moteurs du Bridge.
            let mut emulator_service: Option<Arc<emulator::Emulator>> = None;
            let mut emulator_error: Option<String> = None;
            match (find_resource(&handle, "emulator"), find_resource(&handle, "player")) {
                (Some(emulator_dir), Some(player_dir)) => {
                    let log = paths.app_log_dir().ok().map(|d| d.join("emulator.log"));
                    match emulator::Emulator::start(&find_node(), &emulator_dir, &player_dir, log) {
                        Ok(service) => emulator_service = Some(Arc::new(service)),
                        Err(error) => emulator_error = Some(error),
                    }
                }
                _ => emulator_error = Some("Les ressources de l'émulateur ou du lecteur mobile sont absentes.".into()),
            }

            let pending = util::find_project_arg(std::env::args().skip(1));
            app.manage(AppState {
                bridge: bridge.clone(),
                emulator: emulator_service.clone(),
                db: db::Db::new(db_path),
                pending_project: Mutex::new(pending),
                force_close: AtomicBool::new(false),
                close_pending: AtomicBool::new(false),
                editor_force_close: AtomicBool::new(false),
                editor_close_pending: AtomicBool::new(false),
                authorized_roots: Mutex::new(Vec::new()),
            });

            create_window(&handle, bridge.as_deref(), emulator_service.as_deref())?;

            if let Some(error) = emulator_error {
                error_box(&handle, "Émulateur Desktop indisponible", &format!("{}\nLe Studio reste utilisable, mais l'émulation mobile Desktop sera désactivée. Consultez emulator.log dans les journaux de l'application.", error));
            } else if let Some(service) = emulator_service {
                let h = handle.clone();
                std::thread::spawn(move || {
                    if !service.wait_ready() {
                        error_box(&h, "Émulateur Desktop indisponible", "Le service d'émulation mobile n'a pas démarré. Consultez emulator.log dans les journaux de l'application.");
                    }
                });
            }

            // Le Bridge démarre en arrière-plan : on avertit seulement s'il n'a pas pu démarrer.
            if let Some(e) = bridge_error {
                error_box(&handle, "Bridge indisponible", &format!("{}\nLa génération d'applications sera indisponible ; l'édition reste possible.", e));
            } else if let Some(b) = bridge {
                let h = handle.clone();
                std::thread::spawn(move || {
                    if !b.wait_ready() {
                        error_box(&h, "Bridge indisponible", "Le Bridge local n'a pas démarré (Node.js 22.18 ou plus est requis). Consultez bridge.log dans le dossier des journaux de l'application.\nLa génération d'applications sera indisponible ; l'édition reste possible.");
                    }
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("erreur au lancement de BERKIOS GRAPHIC Studio");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        {
            if let RunEvent::Opened { urls } = &event {
                for u in urls { if let Ok(p) = u.to_file_path() { send_open(app_handle, &p); } }
            }
        }
        if let RunEvent::Exit = event {
            if let Some(st) = app_handle.try_state::<AppState>() {
                if let Some(e) = &st.emulator { e.stop(); }
                if let Some(b) = &st.bridge { b.stop(); }
                st.db.close();
            }
        }
    });
}
