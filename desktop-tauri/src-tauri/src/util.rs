//! Fonctions pures (sans Tauri) : validation, noms de fichiers, arguments. Testables avec `cargo test`.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

pub const MAX_PROJECT_BYTES: u64 = 64 * 1024 * 1024;
pub const MAX_DATA_BYTES: usize = 10 * 1024 * 1024;

/// Remplace les caractères interdits dans un nom de fichier Windows.
pub fn sanitize_name(name: &str, fallback: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| if "\\/:*?\"<>|".contains(c) || c.is_control() { '_' } else { c })
        .collect();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() { fallback.to_string() } else { cleaned }
}

/// Premier argument qui désigne un projet BERKIOS (.berkios / .berkios.json / dossier .zip), en chemin absolu.
pub fn find_project_arg<I: IntoIterator<Item = String>>(args: I) -> Option<PathBuf> {
    for raw in args {
        if raw.starts_with('-') { continue; }
        let lower = raw.to_lowercase();
        if lower.ends_with(".berkios") || lower.ends_with(".berkios.json") || lower.ends_with(".zip") {
            let p = PathBuf::from(&raw);
            if p.is_absolute() { return Some(p); }
            return std::env::current_dir().ok().map(|d| d.join(p)).or(Some(PathBuf::from(raw)));
        }
    }
    None
}

/// Retire le préfixe `\\?\` que Windows ajoute parfois aux chemins de ressources (Node s'en accommode mal).
pub fn clean_path(p: PathBuf) -> PathBuf {
    let s = p.to_string_lossy().to_string();
    if let Some(rest) = s.strip_prefix(r"\\?\") {
        if !rest.starts_with("UNC") { return PathBuf::from(rest); }
    }
    p
}

/// Encode des octets en base64 standard (sans dépendance externe).
pub fn base64_encode(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

/// Lit un projet → { name, path, content } ; un dossier de projet .zip est binaire : { name, path, content: "", base64 }.
pub fn read_project_file(path: &Path) -> Result<Value, String> {
    let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
    if !meta.is_file() { return Err("Ce chemin n'est pas un fichier.".into()); }
    if meta.len() > MAX_PROJECT_BYTES { return Err("Fichier trop volumineux pour un projet BERKIOS.".into()); }
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let is_zip = path.extension().map(|e| e.to_string_lossy().eq_ignore_ascii_case("zip")).unwrap_or(false);
    if is_zip {
        let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
        return Ok(json!({ "name": name, "path": path.to_string_lossy(), "content": "", "base64": base64_encode(&bytes) }));
    }
    let content = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    Ok(json!({ "name": name, "path": path.to_string_lossy(), "content": content }))
}

/// Ajoute `.ext` si le chemin n'a pas déjà l'extension (certaines boîtes de dialogue ne l'ajoutent pas).
pub fn with_extension_if_missing(path: PathBuf, allowed: &[&str], default_ext: &str) -> PathBuf {
    let has = path
        .extension()
        .map(|e| allowed.iter().any(|a| e.to_string_lossy().eq_ignore_ascii_case(a)))
        .unwrap_or(false);
    if has { path } else { PathBuf::from(format!("{}.{}", path.to_string_lossy(), default_ext)) }
}

pub fn data_format(format: &str) -> &'static str {
    match format.to_lowercase().as_str() { "json" => "json", "csv" => "csv", _ => "txt" }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize() {
        assert_eq!(sanitize_name("a/b:c*?.txt", "x"), "a_b_c__.txt");
        assert_eq!(sanitize_name("   ", "projet.berkios"), "projet.berkios");
    }
    #[test]
    fn project_arg() {
        let a = vec!["--x".to_string(), "C:\\p\\Mon.BERKIOS".to_string()];
        assert!(find_project_arg(a).is_some());
        assert!(find_project_arg(vec!["a.txt".to_string()]).is_none());
        assert!(find_project_arg(vec!["x.berkios.json".to_string()]).is_some());
    }
    #[test]
    fn zip_arg() {
        assert!(find_project_arg(vec!["C:\\p\\Projet.ZIP".to_string()]).is_some());
    }
    #[test]
    fn base64() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"PK\x03\x04\xff"), "UEsDBP8=");
    }
    #[test]
    fn clean() {
        assert_eq!(clean_path(PathBuf::from(r"\\?\C:\a\b")), PathBuf::from(r"C:\a\b"));
        assert_eq!(clean_path(PathBuf::from("/a/b")), PathBuf::from("/a/b"));
    }
    #[test]
    fn ext() {
        assert_eq!(with_extension_if_missing(PathBuf::from("a"), &["json", "csv"], "json"), PathBuf::from("a.json"));
        assert_eq!(with_extension_if_missing(PathBuf::from("a.CSV"), &["json", "csv"], "json"), PathBuf::from("a.CSV"));
    }
    #[test]
    fn formats() {
        assert_eq!(data_format("JSON"), "json");
        assert_eq!(data_format("xml"), "txt");
    }
}
