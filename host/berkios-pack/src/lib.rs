//! Format de paquet BERKIOS « BKSP v1 » — voir `docs/NATIVE_HOST.md`.
//!
//! ```text
//! [ exécutable hôte ][ payload ][ pied de page 24 octets ]
//! payload : "BKSP" | version u8 (=1) | nombre d'entrées u32 LE
//!           puis par entrée : longueur du chemin u16 LE | chemin UTF-8 | longueur des données u64 LE | données
//! pied    : longueur du payload u64 LE | CRC-32 du payload u32 LE | réservé u32 (=0) | "BKSPEND1"
//! ```
//! Les chemins sont relatifs, séparés par `/`, sans `..` ni caractère nul.

use std::collections::HashMap;
use std::fmt;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

pub const PAYLOAD_MAGIC: &[u8; 4] = b"BKSP";
pub const FOOTER_MAGIC: &[u8; 8] = b"BKSPEND1";
pub const FOOTER_LEN: usize = 24;
pub const VERSION: u8 = 1;
/// Garde-fou : un paquet de plus de 1 Gio est refusé avant toute allocation.
pub const MAX_PAYLOAD: u64 = 1 << 30;

#[derive(Debug, PartialEq, Eq)]
pub enum PackError {
    NoPack,
    Truncated,
    BadMagic,
    BadVersion(u8),
    BadChecksum,
    TooLarge,
    BadPath(String),
    Duplicate(String),
    Io(String),
}
impl fmt::Display for PackError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PackError::NoPack => write!(f, "aucun paquet BERKIOS dans cet exécutable"),
            PackError::Truncated => write!(f, "paquet BERKIOS tronqué"),
            PackError::BadMagic => write!(f, "signature de paquet invalide"),
            PackError::BadVersion(v) => write!(f, "version de paquet non prise en charge : {v}"),
            PackError::BadChecksum => write!(f, "paquet corrompu (somme de contrôle)"),
            PackError::TooLarge => write!(f, "paquet trop volumineux"),
            PackError::BadPath(p) => write!(f, "chemin de ressource invalide : {p:?}"),
            PackError::Duplicate(p) => write!(f, "ressource en double : {p:?}"),
            PackError::Io(e) => write!(f, "erreur de lecture : {e}"),
        }
    }
}
impl std::error::Error for PackError {}

/// CRC-32 (IEEE 802.3, polynôme réfléchi 0xEDB88320) — identique à `zlib.crc32` de Node.
pub fn crc32(data: &[u8]) -> u32 {
    let mut table = [0u32; 256];
    for i in 0..256u32 {
        let mut c = i;
        for _ in 0..8 {
            c = if c & 1 != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
        }
        table[i as usize] = c;
    }
    let mut crc = 0xFFFF_FFFFu32;
    for &b in data {
        crc = table[((crc ^ b as u32) & 0xFF) as usize] ^ (crc >> 8);
    }
    !crc
}

/// Valide et normalise un chemin de ressource. `None` si invalide (absolu, `..`, nul, `\`, vide).
pub fn clean_path(raw: &str) -> Option<String> {
    if raw.is_empty() || raw.contains('\0') || raw.contains('\\') || raw.starts_with('/') {
        return None;
    }
    let mut parts: Vec<&str> = Vec::new();
    for seg in raw.split('/') {
        match seg {
            "" | "." => {}
            ".." => return None,
            s => parts.push(s),
        }
    }
    if parts.is_empty() { None } else { Some(parts.join("/")) }
}

/// Transforme le chemin d'une URL `berkios://app/<chemin>?x#y` en chemin de ressource.
/// `/` devient `index.html` ; les `%2e%2e` encodés sont décodés avant validation.
pub fn url_path_to_entry(url_path: &str) -> Option<String> {
    let no_query = url_path.split(['?', '#']).next().unwrap_or("");
    let decoded = percent_decode(no_query)?;
    let trimmed = decoded.trim_start_matches('/');
    if trimmed.is_empty() { return Some("index.html".to_string()); }
    clean_path(trimmed)
}

fn percent_decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let h = u8::from_str_radix(s.get(i + 1..i + 3)?, 16).ok()?;
            out.push(h);
            i += 3;
        } else { out.push(b[i]); i += 1; }
    }
    String::from_utf8(out).ok()
}

pub fn mime_for(path: &str) -> &'static str {
    let ext = path.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

/// Paquet lu en mémoire : les données restent dans un seul tampon, les entrées en sont des tranches.
#[derive(Debug)]
pub struct Pack {
    buf: Vec<u8>,
    index: HashMap<String, (usize, usize)>,
    order: Vec<String>,
}

impl Pack {
    /// Construit un payload (sans pied de page) à partir d'entrées `(chemin, données)`.
    pub fn build_payload(entries: &[(&str, &[u8])]) -> Result<Vec<u8>, PackError> {
        let mut seen = std::collections::HashSet::new();
        let mut out = Vec::new();
        out.extend_from_slice(PAYLOAD_MAGIC);
        out.push(VERSION);
        out.extend_from_slice(&(entries.len() as u32).to_le_bytes());
        for (p, d) in entries {
            let c = clean_path(p).ok_or_else(|| PackError::BadPath((*p).to_string()))?;
            if c != *p || c.len() > u16::MAX as usize { return Err(PackError::BadPath((*p).to_string())); }
            if !seen.insert(c.clone()) { return Err(PackError::Duplicate(c)); }
            out.extend_from_slice(&(c.len() as u16).to_le_bytes());
            out.extend_from_slice(c.as_bytes());
            out.extend_from_slice(&(d.len() as u64).to_le_bytes());
            out.extend_from_slice(d);
        }
        Ok(out)
    }

    pub fn footer_for(payload: &[u8]) -> [u8; FOOTER_LEN] {
        let mut f = [0u8; FOOTER_LEN];
        f[0..8].copy_from_slice(&(payload.len() as u64).to_le_bytes());
        f[8..12].copy_from_slice(&crc32(payload).to_le_bytes());
        f[12..16].copy_from_slice(&0u32.to_le_bytes());
        f[16..24].copy_from_slice(FOOTER_MAGIC);
        f
    }

    /// Analyse un payload (déjà vérifié ou non).
    pub fn parse_payload(payload: Vec<u8>) -> Result<Pack, PackError> {
        if payload.len() < 9 { return Err(PackError::Truncated); }
        if &payload[0..4] != PAYLOAD_MAGIC { return Err(PackError::BadMagic); }
        if payload[4] != VERSION { return Err(PackError::BadVersion(payload[4])); }
        let count = u32::from_le_bytes(payload[5..9].try_into().unwrap()) as usize;
        let mut pos = 9usize;
        let mut index = HashMap::new();
        let mut order = Vec::new();
        for _ in 0..count {
            let plen = u16::from_le_bytes(payload.get(pos..pos + 2).ok_or(PackError::Truncated)?.try_into().unwrap()) as usize;
            pos += 2;
            let raw = payload.get(pos..pos + plen).ok_or(PackError::Truncated)?;
            pos += plen;
            let name = std::str::from_utf8(raw).map_err(|_| PackError::BadPath("<utf8>".into()))?;
            let name = clean_path(name).filter(|c| c == name).ok_or_else(|| PackError::BadPath(name.to_string()))?;
            let dlen = u64::from_le_bytes(payload.get(pos..pos + 8).ok_or(PackError::Truncated)?.try_into().unwrap());
            pos += 8;
            let dlen = usize::try_from(dlen).map_err(|_| PackError::TooLarge)?;
            let end = pos.checked_add(dlen).ok_or(PackError::TooLarge)?;
            if end > payload.len() { return Err(PackError::Truncated); }
            if index.insert(name.clone(), (pos, end)).is_some() { return Err(PackError::Duplicate(name)); }
            order.push(name);
            pos = end;
        }
        if pos != payload.len() { return Err(PackError::Truncated); }
        Ok(Pack { buf: payload, index, order })
    }

    /// Lit le paquet à la fin d'un tampon `[ … ][ payload ][ pied ]`.
    pub fn from_bytes(all: &[u8]) -> Result<Pack, PackError> {
        if all.len() < FOOTER_LEN { return Err(PackError::NoPack); }
        let footer = &all[all.len() - FOOTER_LEN..];
        if &footer[16..24] != FOOTER_MAGIC { return Err(PackError::NoPack); }
        let plen = u64::from_le_bytes(footer[0..8].try_into().unwrap());
        if plen > MAX_PAYLOAD { return Err(PackError::TooLarge); }
        let plen = plen as usize;
        if plen > all.len() - FOOTER_LEN { return Err(PackError::Truncated); }
        let start = all.len() - FOOTER_LEN - plen;
        let payload = &all[start..start + plen];
        let want = u32::from_le_bytes(footer[8..12].try_into().unwrap());
        if crc32(payload) != want { return Err(PackError::BadChecksum); }
        Pack::parse_payload(payload.to_vec())
    }

    /// Lit le paquet à la fin d'un fichier sans charger l'exécutable entier.
    pub fn from_file(path: &Path) -> Result<Pack, PackError> {
        let io = |e: std::io::Error| PackError::Io(e.to_string());
        let mut f = File::open(path).map_err(io)?;
        let size = f.metadata().map_err(io)?.len();
        if size < FOOTER_LEN as u64 { return Err(PackError::NoPack); }
        f.seek(SeekFrom::Start(size - FOOTER_LEN as u64)).map_err(io)?;
        let mut footer = [0u8; FOOTER_LEN];
        f.read_exact(&mut footer).map_err(io)?;
        if &footer[16..24] != FOOTER_MAGIC { return Err(PackError::NoPack); }
        let plen = u64::from_le_bytes(footer[0..8].try_into().unwrap());
        if plen > MAX_PAYLOAD { return Err(PackError::TooLarge); }
        if plen > size - FOOTER_LEN as u64 { return Err(PackError::Truncated); }
        f.seek(SeekFrom::Start(size - FOOTER_LEN as u64 - plen)).map_err(io)?;
        let mut payload = vec![0u8; plen as usize];
        f.read_exact(&mut payload).map_err(io)?;
        if crc32(&payload) != u32::from_le_bytes(footer[8..12].try_into().unwrap()) { return Err(PackError::BadChecksum); }
        Pack::parse_payload(payload)
    }

    pub fn get(&self, path: &str) -> Option<&[u8]> {
        self.index.get(path).map(|&(s, e)| &self.buf[s..e])
    }
    /// Résout un chemin d'URL (`/assets/x.js?y`) vers les octets et le type MIME.
    pub fn serve(&self, url_path: &str) -> Option<(&[u8], &'static str)> {
        let key = url_path_to_entry(url_path)?;
        self.get(&key).map(|d| (d, mime_for(&key)))
    }
    pub fn names(&self) -> &[String] { &self.order }
    pub fn len(&self) -> usize { self.order.len() }
    pub fn is_empty(&self) -> bool { self.order.is_empty() }
}
