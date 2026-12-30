//! Persistance SQLite locale (formulaires + enregistrements métier). Schéma de persistance Desktop commun :
//! une base existante est donc reprise telle quelle. Jamais de SQL fourni par l'interface : requêtes préparées uniquement.
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

const MAX_RECORD_BYTES: usize = 2 * 1024 * 1024;

const SCHEMA: &str = "PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS form_state (storage_key TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS berkios_records (model_id TEXT NOT NULL, record_id TEXT NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(model_id, record_id));
CREATE INDEX IF NOT EXISTS idx_berkios_records_model_updated ON berkios_records(model_id, updated_at DESC);";

pub struct Record { pub id: String, pub values: Value, pub updated_at: String }

pub struct Db { path: PathBuf, conn: Mutex<Option<Connection>> }

fn e<T: std::fmt::Display>(x: T) -> String { x.to_string() }
fn now() -> String { chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true) }

pub fn valid_key(value: &str) -> Result<String, String> {
    let key = value.trim();
    let n = key.chars().count();
    if n == 0 || n > 500 { return Err("Clé de stockage invalide (1 à 500 caractères).".into()); }
    Ok(key.to_string())
}
pub fn valid_model(value: &str) -> Result<String, String> {
    let id = value.trim();
    let n = id.chars().count();
    if n == 0 || n > 120 { return Err("Identifiant de modèle invalide.".into()); }
    Ok(id.to_string())
}
fn json_limited(v: &Value) -> Result<String, String> {
    let s = serde_json::to_string(v).map_err(e)?;
    if s.len() > MAX_RECORD_BYTES { return Err("Les données dépassent la limite de 2 Mio.".into()); }
    Ok(s)
}
pub fn valid_record(v: &Value) -> Result<String, String> {
    if !v.is_object() { return Err("Un enregistrement doit être un objet JSON.".into()); }
    json_limited(v)
}

impl Db {
    pub fn new(path: PathBuf) -> Self { Db { path, conn: Mutex::new(None) } }

    fn with<T>(&self, f: impl FnOnce(&Connection) -> Result<T, String>) -> Result<T, String> {
        let mut guard = self.conn.lock().map_err(|_| "Base de données verrouillée.".to_string())?;
        if guard.is_none() { *guard = Some(open(&self.path)?); }
        match guard.as_ref() { Some(c) => f(c), None => Err("Base de données indisponible.".into()) }
    }

    pub fn save_form(&self, key: &str, payload: &Value) -> Result<(), String> {
        let key = valid_key(key)?;
        let json = json_limited(payload)?;
        self.with(|c| {
            c.execute(
                "INSERT INTO form_state(storage_key,payload,updated_at) VALUES(?1,?2,?3) ON CONFLICT(storage_key) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
                params![key, json, now()],
            ).map_err(e)?;
            Ok(())
        })
    }

    pub fn load_form(&self, key: &str) -> Result<Option<(Value, String)>, String> {
        let key = valid_key(key)?;
        self.with(|c| {
            let row: Option<(String, String)> = c
                .query_row("SELECT payload, updated_at FROM form_state WHERE storage_key = ?1", params![key], |r| Ok((r.get(0)?, r.get(1)?)))
                .optional().map_err(e)?;
            match row {
                Some((p, u)) => Ok(Some((serde_json::from_str(&p).map_err(e)?, u))),
                None => Ok(None),
            }
        })
    }

    pub fn create(&self, model: &str, values: &Value) -> Result<Record, String> {
        let model = valid_model(model)?;
        let payload = valid_record(values)?;
        let id = uuid::Uuid::new_v4().to_string();
        let updated = now();
        self.with(|c| {
            c.execute("INSERT INTO berkios_records(model_id,record_id,payload,updated_at) VALUES(?1,?2,?3,?4)", params![model, id, payload, updated]).map_err(e)?;
            Ok(())
        })?;
        Ok(Record { id, values: values.clone(), updated_at: updated })
    }

    pub fn list(&self, model: &str) -> Result<Vec<Record>, String> {
        let model = valid_model(model)?;
        self.with(|c| {
            let mut st = c.prepare("SELECT record_id, payload, updated_at FROM berkios_records WHERE model_id = ?1 ORDER BY updated_at DESC").map_err(e)?;
            let rows = st.query_map(params![model], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))).map_err(e)?;
            let mut out = Vec::new();
            for row in rows {
                let (id, p, u) = row.map_err(e)?;
                out.push(Record { id, values: serde_json::from_str(&p).map_err(e)?, updated_at: u });
            }
            Ok(out)
        })
    }

    /// Fusionne `values` dans l'enregistrement existant (comme le pont Desktop).
    pub fn update(&self, model: &str, record: &str, values: &Value) -> Result<Record, String> {
        let model = valid_model(model)?;
        let id = valid_key(record)?;
        valid_record(values)?;
        self.with(|c| {
            let current: Option<String> = c
                .query_row("SELECT payload FROM berkios_records WHERE model_id = ?1 AND record_id = ?2", params![model, id], |r| r.get(0))
                .optional().map_err(e)?;
            let current = current.ok_or_else(|| "Enregistrement introuvable.".to_string())?;
            let mut merged: Map<String, Value> = match serde_json::from_str::<Value>(&current).map_err(e)? { Value::Object(m) => m, _ => Map::new() };
            if let Value::Object(inc) = values { for (k, v) in inc { merged.insert(k.clone(), v.clone()); } }
            let merged = Value::Object(merged);
            let payload = valid_record(&merged)?;
            let updated = now();
            c.execute("UPDATE berkios_records SET payload = ?1, updated_at = ?2 WHERE model_id = ?3 AND record_id = ?4", params![payload, updated, model, id]).map_err(e)?;
            Ok(Record { id: id.clone(), values: merged, updated_at: updated })
        })
    }

    pub fn delete(&self, model: &str, record: &str) -> Result<String, String> {
        let model = valid_model(model)?;
        let id = valid_key(record)?;
        self.with(|c| {
            let n = c.execute("DELETE FROM berkios_records WHERE model_id = ?1 AND record_id = ?2", params![model, id]).map_err(e)?;
            if n == 0 { return Err("Enregistrement introuvable.".into()); }
            Ok(id.clone())
        })
    }

    pub fn close(&self) {
        if let Ok(mut g) = self.conn.lock() { *g = None; }
    }
}

fn open(path: &Path) -> Result<Connection, String> {
    if let Some(dir) = path.parent() { std::fs::create_dir_all(dir).map_err(e)?; }
    let c = Connection::open(path).map_err(e)?;
    c.busy_timeout(Duration::from_millis(3000)).map_err(e)?;
    c.execute_batch(SCHEMA).map_err(e)?;
    Ok(c)
}

/// Reprise unique de la base de l'ancienne version Desktop (même schéma), si la nouvelle n'existe pas encore.
pub fn migrate_legacy(target: &Path, candidates: &[PathBuf]) {
    if target.exists() { return; }
    for src in candidates {
        if src.is_file() {
            if let Some(dir) = target.parent() { let _ = std::fs::create_dir_all(dir); }
            if std::fs::copy(src, target).is_ok() {
                for suffix in ["-wal", "-shm"] {
                    let from = PathBuf::from(format!("{}{}", src.to_string_lossy(), suffix));
                    let to = PathBuf::from(format!("{}{}", target.to_string_lossy(), suffix));
                    if from.is_file() { let _ = std::fs::copy(from, to); }
                }
                return;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn tmp(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("berkios-test-{}-{}.sqlite", name, uuid::Uuid::new_v4()));
        p
    }

    #[test]
    fn crud_roundtrip() {
        let db = Db::new(tmp("crud"));
        let r = db.create("clients", &json!({"nom": "A", "age": 3})).unwrap();
        assert_eq!(db.list("clients").unwrap().len(), 1);
        let u = db.update("clients", &r.id, &json!({"age": 4})).unwrap();
        assert_eq!(u.values["nom"], "A");
        assert_eq!(u.values["age"], 4);
        assert_eq!(db.delete("clients", &r.id).unwrap(), r.id);
        assert!(db.delete("clients", &r.id).is_err());
        assert!(db.update("clients", "nope", &json!({})).is_err());
    }
    #[test]
    fn form_state() {
        let db = Db::new(tmp("form"));
        assert!(db.load_form("k").unwrap().is_none());
        db.save_form("k", &json!({"a": 1})).unwrap();
        assert_eq!(db.load_form("k").unwrap().unwrap().0["a"], 1);
        assert!(db.save_form("  ", &json!({})).is_err());
    }
    #[test]
    fn validation() {
        assert!(valid_record(&json!([1])).is_err());
        assert!(valid_model("").is_err());
    }
}
