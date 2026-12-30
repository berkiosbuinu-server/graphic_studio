//! Lecture minimale de `app.json` (sans dépendance JSON : trois champs simples).
use std::path::PathBuf;

pub struct AppConfig {
    pub app_name: String, pub width: f64, pub height: f64,
    pub min_width: f64, pub min_height: f64, pub max_width: f64, pub max_height: f64,
    pub resizable: bool, pub frameless: bool, pub fullscreen: bool, pub fixed_size: bool,
    pub position_x: Option<f64>, pub position_y: Option<f64>, pub state: String,
}

impl AppConfig {
    pub fn from_json(bytes: &[u8]) -> AppConfig {
        let text = String::from_utf8_lossy(bytes);
        let name = string_field(&text, "appName").filter(|s| !s.trim().is_empty()).unwrap_or_else(|| "Application BERKIOS".into());
        AppConfig {
            app_name: name,
            width: number_field(&text, "width").unwrap_or(1024.0).clamp(1.0, 7680.0),
            height: number_field(&text, "height").unwrap_or(720.0).clamp(1.0, 4320.0),
            min_width: number_field(&text, "minWidth").unwrap_or(320.0).clamp(1.0, 7680.0),
            min_height: number_field(&text, "minHeight").unwrap_or(280.0).clamp(1.0, 4320.0),
            max_width: number_field(&text, "maxWidth").unwrap_or(0.0).clamp(0.0, 7680.0),
            max_height: number_field(&text, "maxHeight").unwrap_or(0.0).clamp(0.0, 4320.0),
            resizable: bool_field(&text, "resizable").unwrap_or(true),
            frameless: bool_field(&text, "frameless").unwrap_or(false),
            fullscreen: bool_field(&text, "fullscreen").unwrap_or(false),
            fixed_size: bool_field(&text, "fixedSize").unwrap_or(false),
            position_x: number_field(&text, "positionX"), position_y: number_field(&text, "positionY"),
            state: string_field(&text, "state").unwrap_or_else(|| "normal".into()),
        }
    }
}

fn after_key<'a>(text: &'a str, key: &str) -> Option<&'a str> {
    let pat = format!("\"{key}\"");
    let i = text.find(&pat)? + pat.len();
    let rest = text[i..].trim_start().strip_prefix(':')?;
    Some(rest.trim_start())
}
pub fn number_field(text: &str, key: &str) -> Option<f64> {
    let rest = after_key(text, key)?;
    let end = rest.find(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-')).unwrap_or(rest.len());
    rest[..end].parse().ok()
}

pub fn bool_field(text: &str, key: &str) -> Option<bool> {
    let rest = after_key(text, key)?;
    if rest.starts_with("true") { Some(true) } else if rest.starts_with("false") { Some(false) } else { None }
}
pub fn string_field(text: &str, key: &str) -> Option<String> {
    let rest = after_key(text, key)?.strip_prefix('"')?;
    let mut out = String::new();
    let mut chars = rest.chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => return Some(out),
            '\\' => match chars.next()? {
                'n' => out.push('\n'), 't' => out.push('\t'), '"' => out.push('"'), '\\' => out.push('\\'), '/' => out.push('/'),
                'u' => { let h: String = chars.by_ref().take(4).collect(); out.push(u32::from_str_radix(&h, 16).ok().and_then(char::from_u32).unwrap_or('?')); }
                other => out.push(other),
            },
            c => out.push(c),
        }
    }
    None
}

/// Dossier de données du navigateur intégré : %LOCALAPPDATA%\<nom> (Windows) ou ~/.local/share/<nom>.
pub fn data_dir(app_name: &str) -> PathBuf {
    let safe: String = app_name.chars().map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' }).collect();
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
        .or_else(|| std::env::var_os("XDG_DATA_HOME").map(PathBuf::from))
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local").join("share")))
        .unwrap_or_else(std::env::temp_dir);
    base.join("BERKIOS Apps").join(safe)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn lit_les_champs() {
        let c = AppConfig::from_json(r#"{"appName":"Gestion \"Stock\" é","width": 1280,"height":800.5}"#.as_bytes());
        assert_eq!(c.app_name, "Gestion \"Stock\" é"); assert_eq!(c.width, 1280.0); assert_eq!(c.height, 800.5);
    }
    #[test] fn valeurs_par_defaut_et_bornes() {
        let c = AppConfig::from_json(b"{}"); assert_eq!(c.app_name, "Application BERKIOS"); assert_eq!(c.width, 1024.0); assert!(c.resizable);
        assert_eq!(AppConfig::from_json(br#"{"width":99999,"height":1}"#).width, 7680.0);
        assert_eq!(AppConfig::from_json(br#"{"height":1}"#).height, 280.0);
    }
    #[test] fn nom_de_dossier_sans_caracteres_dangereux() {
        let d = data_dir("a/b\\..:x"); assert!(!d.to_string_lossy().contains("a/b"));
    }
}
