use berkios_pack::*;

fn sample() -> Vec<u8> {
    let payload = Pack::build_payload(&[
        ("index.html", b"<html></html>"),
        ("assets/app.js", b"console.log(1)"),
        ("project.json", "{\"name\":\"Éé\"}".as_bytes()),
    ]).unwrap();
    let mut all = b"MZ-fake-exe-bytes".to_vec();
    all.extend_from_slice(&payload);
    all.extend_from_slice(&Pack::footer_for(&payload));
    all
}

#[test]
fn crc32_valeurs_connues() {
    assert_eq!(crc32(b""), 0);
    assert_eq!(crc32(b"123456789"), 0xCBF4_3926);
}

#[test]
fn aller_retour() {
    let p = Pack::from_bytes(&sample()).unwrap();
    assert_eq!(p.len(), 3);
    assert_eq!(p.get("index.html").unwrap(), b"<html></html>");
    assert_eq!(p.get("project.json").unwrap(), "{\"name\":\"Éé\"}".as_bytes());
    assert_eq!(p.names()[1], "assets/app.js");
}

#[test]
fn serve_resout_urls_et_mime() {
    let p = Pack::from_bytes(&sample()).unwrap();
    let (d, m) = p.serve("/").unwrap(); assert_eq!(d, b"<html></html>"); assert!(m.starts_with("text/html"));
    let (_, m) = p.serve("/assets/app.js?v=3#x").unwrap(); assert!(m.starts_with("text/javascript"));
    assert!(p.serve("/absent.css").is_none());
}

#[test]
fn chemins_dangereux_refuses() {
    for bad in ["../x", "/abs", "a/../../b", "a\\b", "", "x\0y", ".."] { assert!(clean_path(bad).is_none(), "{bad:?}"); }
    assert_eq!(clean_path("a//b/./c").as_deref(), Some("a/b/c"));
    let p = Pack::from_bytes(&sample()).unwrap();
    assert!(p.serve("/%2e%2e/secret").is_none());
    assert!(p.serve("/assets/%2e%2e/%2e%2e/x").is_none());
    assert!(p.serve("/a%zz").is_none());
    assert!(Pack::build_payload(&[("../x", b"")]).is_err());
    assert_eq!(Pack::build_payload(&[("a", b""), ("a", b"")]).unwrap_err(), PackError::Duplicate("a".into()));
}

#[test]
fn corruption_et_troncature_detectees() {
    assert_eq!(Pack::from_bytes(b"pas un paquet du tout, rien du tout").unwrap_err(), PackError::NoPack);
    let mut s = sample();
    let i = s.len() - FOOTER_LEN - 3; s[i] ^= 0xFF;
    assert_eq!(Pack::from_bytes(&s).unwrap_err(), PackError::BadChecksum);
    let mut s = sample();
    let n = s.len(); s[n - FOOTER_LEN..n - FOOTER_LEN + 8].copy_from_slice(&u64::MAX.to_le_bytes());
    assert_eq!(Pack::from_bytes(&s).unwrap_err(), PackError::TooLarge);
    let mut s = sample();
    let n = s.len(); s[n - FOOTER_LEN..n - FOOTER_LEN + 8].copy_from_slice(&(1u64 << 20).to_le_bytes());
    assert_eq!(Pack::from_bytes(&s).unwrap_err(), PackError::Truncated);
}

#[test]
fn from_file_lit_la_fin_du_fichier() {
    let dir = std::env::temp_dir().join(format!("bksp-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let f = dir.join("app.exe");
    std::fs::write(&f, sample()).unwrap();
    assert_eq!(Pack::from_file(&f).unwrap().len(), 3);
    std::fs::write(&f, b"MZ sans paquet").unwrap();
    assert_eq!(Pack::from_file(&f).unwrap_err(), PackError::NoPack);
    std::fs::remove_dir_all(&dir).ok();
}

/// Fixture produite par l'empaqueteur Node (`bridge/engines/native/pack.mjs`) : les deux formats doivent concorder.
#[test]
fn compatible_avec_l_empaqueteur_node() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/sample.exe");
    let p = Pack::from_file(&path).expect("fixture Node lisible");
    assert_eq!(p.get("index.html").unwrap(), b"<!doctype html><title>x</title>");
    assert_eq!(p.get("player/a b.js").unwrap(), "é=1".as_bytes());
    assert_eq!(p.get("app.json").unwrap(), b"{\"appName\":\"Demo\"}");
    assert_eq!(p.len(), 3);
}
