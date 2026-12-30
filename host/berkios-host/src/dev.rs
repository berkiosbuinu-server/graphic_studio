//! Mode développement : `berkios-host --dev-url http://127.0.0.1:PORT/ [--title T] [--width W] [--height H]`.
//! La fenêtre affiche une application servie par `berkios run` (serveur d'aperçu local) au lieu d'un paquet BKSP.
//! Seules les adresses de la machine locale (127.0.0.1 ou localhost, avec un port) sont acceptées.

pub struct DevOptions { pub url: String, pub title: String, pub width: f64, pub height: f64, pub min_width: f64, pub min_height: f64, pub max_width: f64, pub max_height: f64, pub resizable: bool, pub maximized: bool, pub frameless: bool, pub fullscreen: bool, pub fixed_size: bool, pub position_x: Option<f64>, pub position_y: Option<f64> }

/// `Ok(None)` : pas de mode développement (lancement normal depuis un paquet).
pub fn parse(args: &[String]) -> Result<Option<DevOptions>, String> {
    let (mut url, mut title, mut width, mut height, mut min_width, mut min_height, mut max_width, mut max_height, mut resizable, mut maximized, mut frameless, mut fullscreen, mut fixed_size, mut position_x, mut position_y) = (None, None, None, None, None, None, None, None, None, None, None, None, None, None, None);
    let mut i = 0;
    while i < args.len() {
        let flag = args[i].as_str();
        if matches!(flag, "--dev-url" | "--title" | "--width" | "--height" | "--min-width" | "--min-height" | "--max-width" | "--max-height" | "--resizable" | "--maximized" | "--frameless" | "--fullscreen" | "--fixed-size" | "--position-x" | "--position-y") {
            let value = args.get(i + 1).ok_or_else(|| format!("L'option {flag} attend une valeur."))?;
            match flag {
                "--dev-url" => url = Some(value.clone()),
                "--title" => title = Some(value.clone()),
                "--width" => width = Some(dimension(value, flag)?),
                "--height" => height = Some(dimension(value, flag)?),
                "--min-width" => min_width = Some(dimension(value, flag)?),
                "--min-height" => min_height = Some(dimension(value, flag)?),
                "--max-width" => max_width = Some(optional_dimension(value, flag)?),
                "--max-height" => max_height = Some(optional_dimension(value, flag)?),
                "--resizable" => resizable = Some(boolean(value, flag)?),
                "--maximized" => maximized = Some(boolean(value, flag)?),
                "--frameless" => frameless = Some(boolean(value, flag)?),
                "--fullscreen" => fullscreen = Some(boolean(value, flag)?),
                "--fixed-size" => fixed_size = Some(boolean(value, flag)?),
                "--position-x" => position_x = Some(position(value, flag)?),
                "--position-y" => position_y = Some(position(value, flag)?),
                _ => unreachable!(),
            }
            i += 2;
        } else {
            i += 1;
        }
    }
    let Some(url) = url else { return Ok(None) };
    if !is_local_url(&url) {
        return Err(format!("Adresse refusée : {url}. Seules http://127.0.0.1:<port>/ et http://localhost:<port>/ sont acceptées."));
    }
    let title = title.filter(|t| !t.trim().is_empty()).unwrap_or_else(|| "Application BERKIOS".to_string());
    Ok(Some(DevOptions { url, title, width: width.unwrap_or(1024.0), height: height.unwrap_or(720.0),
        min_width: min_width.unwrap_or(320.0), min_height: min_height.unwrap_or(280.0), max_width: max_width.unwrap_or(0.0), max_height: max_height.unwrap_or(0.0),
        resizable: resizable.unwrap_or(true), maximized: maximized.unwrap_or(false), frameless: frameless.unwrap_or(false), fullscreen: fullscreen.unwrap_or(false), fixed_size: fixed_size.unwrap_or(false), position_x, position_y }))
}

fn boolean(value: &str, flag: &str) -> Result<bool, String> {
    match value { "true" => Ok(true), "false" => Ok(false), _ => Err(format!("Valeur invalide pour {flag} : {value}. Valeurs admises : true ou false.")) }
}


fn optional_dimension(value: &str, flag: &str) -> Result<f64, String> {
    if value == "0" { return Ok(0.0); }
    dimension(value, flag)
}
fn position(value: &str, flag: &str) -> Result<f64, String> {
    value.parse::<f64>().ok().filter(|n| n.is_finite() && (-32768.0..=32768.0).contains(n))
        .ok_or_else(|| format!("Valeur invalide pour {flag} : {value}"))
}

fn dimension(value: &str, flag: &str) -> Result<f64, String> {
    value.parse::<f64>().ok().filter(|n| n.is_finite())
        .map(|n| n.clamp(200.0, 7680.0))
        .ok_or_else(|| format!("Valeur invalide pour {flag} : {value}"))
}

pub fn is_local_url(url: &str) -> bool {
    for prefix in ["http://127.0.0.1:", "http://localhost:"] {
        if let Some(rest) = url.strip_prefix(prefix) {
            let port: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
            let tail = &rest[port.len()..];
            return !port.is_empty() && (tail.is_empty() || tail.starts_with('/'));
        }
    }
    false
}

/// « http://127.0.0.1:4599/page » → « http://127.0.0.1:4599/ » (la navigation reste dans cette origine).
pub fn origin(url: &str) -> String {
    let start = "http://".len();
    let end = url[start..].find('/').map(|i| i + start).unwrap_or(url.len());
    format!("{}/", &url[..end])
}

#[cfg(test)]
mod tests {
    use super::*;
    fn v(items: &[&str]) -> Vec<String> { items.iter().map(|s| s.to_string()).collect() }

    #[test] fn sans_option_pas_de_mode_dev() { assert!(parse(&v(&[])).unwrap().is_none()); }
    #[test] fn lit_url_titre_taille() {
        let d = parse(&v(&["--dev-url", "http://127.0.0.1:4599/", "--title", "Ma app", "--width", "800", "--height", "600"])).unwrap().unwrap();
        assert_eq!(d.url, "http://127.0.0.1:4599/"); assert_eq!(d.title, "Ma app"); assert_eq!(d.width, 800.0); assert_eq!(d.height, 600.0); assert!(d.resizable); assert!(!d.maximized); assert_eq!(d.min_width, 320.0); assert!(!d.frameless);
    }
    #[test] fn valeurs_par_defaut_et_bornes() {
        let d = parse(&v(&["--dev-url", "http://localhost:3000/", "--width", "99999"])).unwrap().unwrap();
        assert_eq!(d.title, "Application BERKIOS"); assert_eq!(d.width, 7680.0); assert_eq!(d.height, 720.0);
    }
    #[test] fn refuse_les_adresses_non_locales() {
        for bad in ["http://example.com:80/", "https://127.0.0.1:4599/", "http://127.0.0.1/", "http://127.0.0.1:80@evil.com/", "http://localhost:3000.evil.com/", "file:///c:/x"] {
            assert!(parse(&v(&["--dev-url", bad])).is_err(), "{bad} aurait dû être refusée");
        }
    }
    #[test] fn option_sans_valeur() { assert!(parse(&v(&["--dev-url"])).is_err()); }
    #[test] fn origine() { assert_eq!(origin("http://127.0.0.1:4599/a/b"), "http://127.0.0.1:4599/"); assert_eq!(origin("http://localhost:1"), "http://localhost:1/"); }
}
