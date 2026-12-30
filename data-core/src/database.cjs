"use strict";
// Une base BERKIOS = un fichier SQLite. Chaque modèle de données du projet = une table typée.
// Le SQL n'est JAMAIS fourni par l'appelant : seuls des identifiants issus du plan de schéma et des paramètres liés sont utilisés.
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
const { q } = require("./identifiers.cjs");
const { buildSchemaPlan, createTableSql, rebuildTableSql, addColumnSql, indexStatements, fkSignature, TECH } = require("./ddl.cjs");
const { toDb, fromDb, validateValues: validateRaw, isBlank } = require("./types.cjs");
const { BerkiosDataError } = require("./errors.cjs");
const validateValues = (model, values) => { try { validateRaw(model, values); } catch (e) { throw e instanceof BerkiosDataError ? e : new BerkiosDataError("VALIDATION", e.message); } };

const MAX_RECORD_BYTES = 2 * 1024 * 1024;
const FORMAT_VERSION = "1";
const OPS = { eq: "=", ne: "<>", lt: "<", lte: "<=", gt: ">", gte: ">=", like: "LIKE" };
const nowIso = () => new Date().toISOString();

function friendly(error, plan) {
  const msg = error instanceof Error ? error.message : String(error);
  if (/UNIQUE constraint failed/i.test(msg)) {
    const col = /\.([A-Za-z0-9_]+)\s*$/.exec(msg)?.[1];
    const field = plan?.columns.find((c) => c.name === col)?.field.name || col || "";
    return new BerkiosDataError("CONFLICT", `Doublon : la valeur du champ « ${field} » existe déjà.`);
  }
  if (/FOREIGN KEY constraint failed/i.test(msg)) return new BerkiosDataError("CONFLICT", "Intégrité référentielle : l'enregistrement est lié à d'autres données (ou référence un enregistrement parent inexistant).");
  if (/CHECK constraint failed/i.test(msg)) {
    const name = /CHECK constraint failed:\s*([A-Za-z0-9_]+)/i.exec(msg)?.[1];
    const col = plan?.columns.find((c) => c.checkName === name);
    return new BerkiosDataError("VALIDATION", col ? `La valeur du champ « ${col.field.name} » n'est pas autorisée (contrainte CHECK).` : "Une valeur n'est pas autorisée (contrainte CHECK).");
  }
  if (/NOT NULL constraint failed/i.test(msg)) {
    const col = /\.([A-Za-z0-9_]+)\s*$/.exec(msg)?.[1];
    const field = plan?.columns.find((c) => c.name === col)?.field.name || col || "";
    return new BerkiosDataError("VALIDATION", `Le champ « ${field} » est obligatoire.`);
  }
  return error instanceof BerkiosDataError ? error : new BerkiosDataError("INTERNAL", msg);
}

class BerkiosDatabase {
  /** @param {string} file chemin du fichier .sqlite (":memory:" accepté pour les tests) */
  constructor(file) {
    const { DatabaseSync } = require("node:sqlite");
    this.file = file;
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _berkios_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS _berkios_tables (model_id TEXT PRIMARY KEY, model_name TEXT NOT NULL, table_name TEXT NOT NULL, schema_json TEXT NOT NULL, fk_signature TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS form_state (storage_key TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL);
    `);
    const meta = this.db.prepare("INSERT OR IGNORE INTO _berkios_meta(key,value) VALUES(?,?)");
    meta.run("format_version", FORMAT_VERSION); meta.run("created_at", nowIso());
    this.plans = new Map();
  }

  close() { try { this.db.close(); } catch { /* déjà fermée */ } }

  #tx(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const r = fn(); this.db.exec("COMMIT"); return r; }
    catch (e) { try { this.db.exec("ROLLBACK"); } catch { /* ignore */ } throw e; }
  }
  #tableExists(name) { return Boolean(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(name)); }
  #plan(modelId) {
    const p = this.plans.get(String(modelId));
    if (!p) throw new BerkiosDataError("UNSYNCED", `Le modèle « ${modelId} » n'est pas synchronisé avec la base : appelez d'abord syncSchema().`);
    return p;
  }

  /**
   * Crée les tables manquantes, ajoute les colonnes manquantes, importe une fois les anciennes données `berkios_records`.
   * Migration additive uniquement : aucune colonne ni table n'est jamais supprimée (les données de l'utilisateur sont intouchables).
   */
  syncSchema({ models, relations = [], legacyFile }) {
    const { plans, warnings } = buildSchemaPlan(models, relations, { dialect: "sqlite" });
    const report = { created: [], altered: [], renamed: [], renamedColumns: [], rebuilt: [], orphanColumns: [], legacyImported: {}, warnings: [...warnings] };
    const getMeta = this.db.prepare("SELECT table_name, fk_signature FROM _berkios_tables WHERE model_id = ?");
    const putMeta = this.db.prepare("INSERT INTO _berkios_tables(model_id,model_name,table_name,schema_json,fk_signature,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(model_id) DO UPDATE SET model_name=excluded.model_name, table_name=excluded.table_name, schema_json=excluded.schema_json, fk_signature=excluded.fk_signature, updated_at=excluded.updated_at");
    const freshTables = [];
    // Les reconstructions de table exigent les clés étrangères désactivées (impossible dans une transaction) ; contrôle par foreign_key_check.
    const fkWasOn = Number(this.db.prepare("PRAGMA foreign_keys").get()?.foreign_keys) === 1;
    if (fkWasOn) this.db.exec("PRAGMA foreign_keys=OFF");
    try {
    this.#tx(() => {
      for (const [modelId, plan] of plans) {
        const prev = getMeta.get(modelId);
        if (prev && prev.table_name !== plan.table && this.#tableExists(prev.table_name) && !this.#tableExists(plan.table)) {
          this.db.exec(`ALTER TABLE ${q(prev.table_name)} RENAME TO ${q(plan.table)}`);
          report.renamed.push({ from: prev.table_name, to: plan.table });
        }
        const sig = fkSignature(plan);
        if (!this.#tableExists(plan.table)) {
          this.db.exec(createTableSql(plan, "sqlite"));
          report.created.push(plan.table); freshTables.push(modelId);
        } else {
          const info = this.db.prepare(`PRAGMA table_info(${q(plan.table)})`).all();
          let existing = new Set(info.map((c) => c.name));
          const ddl = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name = ?").get(plan.table)?.sql || "";
          // Champs renommés (propriété renamedFrom) : l'ancienne colonne est reprise, pas abandonnée.
          const source = new Map(), claimed = new Set();
          for (const c of plan.columns) {
            if (existing.has(c.name)) { source.set(c.name, c.name); claimed.add(c.name); }
          }
          for (const c of plan.columns) {
            if (source.has(c.name)) continue;
            const old = c.renamedFrom.find((n) => existing.has(n) && !claimed.has(n));
            if (old) { source.set(c.name, old); claimed.add(old); }
          }
          const renamedCols = plan.columns.filter((c) => source.has(c.name) && source.get(c.name) !== c.name);
          const missingChecks = plan.columns.filter((c) => c.checkSql && source.has(c.name) && !ddl.includes(`"${c.checkName}"`));
          const staleChecks = [...ddl.matchAll(/CONSTRAINT "(ck_[^"]+)"/g)].map((m) => m[1]).filter((n) => !plan.columns.some((c) => c.checkSql && c.checkName === n));
          const missingFks = plan.fks.filter((fk) => !ddl.includes(`REFERENCES ${q(fk.parentTable)}(${q(fk.parentColumn)})`));
          const fkChanged = Boolean(prev && prev.fk_signature !== sig);
          let rebuilt = false;
          if (renamedCols.length || missingChecks.length || staleChecks.length || missingFks.length || fkChanged) {
            const reasons = [];
            if (renamedCols.length) reasons.push(`champs renommés : ${renamedCols.map((c) => `${source.get(c.name)} → ${c.name}`).join(", ")}`);
            if (missingChecks.length) reasons.push(`CHECK ajoutés : ${missingChecks.map((c) => c.name).join(", ")}`);
            if (staleChecks.length) reasons.push("CHECK retirés");
            if (missingFks.length || fkChanged) reasons.push("clés étrangères");
            const orphans = info.filter((c) => !c.name.startsWith("_") && !claimed.has(c.name)).map((c) => ({ name: c.name, type: c.type }));
            const r = rebuildTableSql(plan, source, orphans);
            this.db.exec("SAVEPOINT berkios_rebuild");
            try {
              this.db.exec(`DROP TABLE IF EXISTS ${q(r.tmp)}`);
              this.db.exec(r.create); this.db.exec(r.copy); this.db.exec(r.drop); this.db.exec(r.rename);
              const bad = this.db.prepare(`PRAGMA foreign_key_check(${q(plan.table)})`).all();
              if (bad.length) throw new Error(`${bad.length} ligne(s) violeraient une clé étrangère`);
              this.db.exec("RELEASE berkios_rebuild");
              rebuilt = true;
              report.rebuilt.push({ table: plan.table, reasons });
              for (const c of renamedCols) report.renamedColumns.push({ table: plan.table, from: source.get(c.name), to: c.name });
              existing = new Set(this.db.prepare(`PRAGMA table_info(${q(plan.table)})`).all().map((c) => c.name));
              const added = plan.columns.filter((c) => !source.has(c.name)).map((c) => c.name);
              if (added.length) report.altered.push({ table: plan.table, added });
            } catch (e) {
              this.db.exec("ROLLBACK TO berkios_rebuild"); this.db.exec("RELEASE berkios_rebuild");
              report.warnings.push(`Table « ${plan.table} » : reconstruction annulée, données intactes (${e instanceof Error ? e.message : e}). Corrigez les lignes concernées puis relancez ; en attendant la validation applicative reste active.`);
            }
          }
          if (!rebuilt) {
            const added = [];
            for (const c of plan.columns) {
              if (existing.has(c.name)) continue;
              this.db.exec(addColumnSql(plan, c));
              added.push(c.name);
            }
            if (added.length) report.altered.push({ table: plan.table, added });
            for (const c of missingChecks) report.warnings.push(`Table « ${plan.table} » : la contrainte CHECK du champ « ${c.field.name} » n'a pas pu être ajoutée à la colonne existante. La validation applicative reste active.`);
            if (prev && fkChanged) report.warnings.push(`Table « ${plan.table} » : les relations ont changé mais la clé étrangère n'a pas pu être ajoutée. L'intégrité reste contrôlée par l'application, pas par la base.`);
          }
          const known = new Set(plan.columns.map((c) => c.name));
          for (const col of existing) if (!col.startsWith("_") && !known.has(col)) report.orphanColumns.push({ table: plan.table, column: col });
        }
        for (const ix of indexStatements(plan)) {
          try { this.db.exec(ix.sql); } catch (e) { report.warnings.push(`Index « ${ix.name} » non créé : ${e instanceof Error ? e.message : e} (doublons existants ?).`); }
        }
        putMeta.run(modelId, plan.model.name, plan.table, JSON.stringify({ table: plan.table, columns: plan.columns.map((c) => ({ field: c.field.name, name: c.name, type: c.field.type })) }), sig, nowIso());
      }
    });
    } finally { if (fkWasOn) this.db.exec("PRAGMA foreign_keys=ON"); }
    this.plans = plans;
    for (const modelId of freshTables) { const n = this.#importLegacy(modelId, legacyFile); if (n > 0) report.legacyImported[plans.get(modelId).table] = n; }
    return report;
  }

  /**
   * Reprise unique des lignes de l'ancienne table générique `berkios_records` (v ≤ 0.8.0) dans la table typée.
   * Source : cette base elle-même, sinon `legacyFile` (l'ancienne base partagée « berkios-local.sqlite »).
   * Ne supprime et ne modifie jamais la source.
   */
  #importLegacy(modelId, legacyFile) {
    const flag = `legacy_imported:${modelId}`;
    if (this.db.prepare("SELECT 1 FROM _berkios_meta WHERE key = ?").get(flag)) return 0;
    const sql = "SELECT record_id, payload, updated_at FROM berkios_records WHERE model_id = ?";
    let rows = [];
    if (this.#tableExists("berkios_records")) rows = this.db.prepare(sql).all(modelId);
    if (!rows.length && legacyFile && fs.existsSync(legacyFile) && path.resolve(legacyFile) !== path.resolve(this.file)) {
      const { DatabaseSync } = require("node:sqlite");
      let other;
      try {
        other = new DatabaseSync(legacyFile, { readOnly: true });
        if (other.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='berkios_records'").get()) rows = other.prepare(sql).all(modelId);
      } catch { return 0; /* source illisible : on réessaiera à la prochaine synchronisation */ }
      finally { try { other?.close(); } catch { /* ignore */ } }
    }
    let n = 0;
    for (const row of rows) {
      try {
        this.create(modelId, JSON.parse(row.payload), { id: row.record_id, updatedAt: row.updated_at, ignoreUnknown: true, skipValidation: true });
        n++;
      } catch { /* ligne illisible ou déjà présente : ignorée, la source reste intacte */ }
    }
    this.db.prepare("INSERT OR REPLACE INTO _berkios_meta(key,value) VALUES(?,?)").run(flag, String(n));
    return n;
  }

  /** Description des tables actuelles (pour l'interface et la documentation). */
  describe() {
    return [...this.plans.values()].map((p) => ({ modelId: p.model.id, model: p.model.name, table: p.table, columns: p.columns.map((c) => ({ field: c.field.name, column: c.name, sqlType: c.sqlType, required: c.notNull })), foreignKeys: p.fks.map((f) => ({ ...f })) }));
  }

  #rowToRecord(plan, row, includeNulls) {
    const values = {};
    for (const c of plan.columns) {
      const v = fromDb(c.field, row[c.name]);
      if (v === null && !includeNulls) continue;
      values[c.field.name] = v;
    }
    return { id: row[TECH.id], values, updatedAt: row[TECH.updatedAt], createdAt: row[TECH.createdAt] };
  }

  #normalize(plan, values, { ignoreUnknown = false } = {}) {
    if (!values || typeof values !== "object" || Array.isArray(values)) throw new BerkiosDataError("VALIDATION", "Un enregistrement doit être un objet JSON.");
    if (Buffer.byteLength(JSON.stringify(values), "utf8") > MAX_RECORD_BYTES) throw new BerkiosDataError("VALIDATION", "Les données dépassent la limite de 2 Mio.");
    const known = new Set(plan.columns.map((c) => c.field.name));
    const out = {};
    for (const [k, v] of Object.entries(values)) {
      if (!known.has(k)) { if (ignoreUnknown) continue; throw new BerkiosDataError("VALIDATION", `Champ inconnu « ${k} » pour le modèle « ${plan.model.name} ».`); }
      out[k] = v;
    }
    return out;
  }

  create(modelId, values, opts = {}) {
    const plan = this.#plan(modelId);
    const input = this.#normalize(plan, values, opts);
    const id = opts.id ? String(opts.id) : crypto.randomUUID();
    const stamp = opts.updatedAt || nowIso();
    try {
      return this.#tx(() => {
        for (const c of plan.columns) {
          if (isBlank(input[c.field.name]) && c.field.defaultValue !== undefined && c.field.defaultValue !== null && c.field.type !== "AUTONUMBER" && c.field.type !== "FORMULA") input[c.field.name] = c.field.defaultValue;
          if (c.autonumber && isBlank(input[c.field.name])) input[c.field.name] = this.db.prepare(`SELECT COALESCE(MAX(${q(c.name)}),0)+1 AS n FROM ${q(plan.table)}`).get().n;
        }
        if (!opts.skipValidation) validateValues(plan.model, input);
        const cols = [TECH.id, ...plan.columns.map((c) => c.name), TECH.createdAt, TECH.updatedAt];
        const params = [id, ...plan.columns.map((c) => toDb(c.field, input[c.field.name])), stamp, stamp];
        this.db.prepare(`INSERT INTO ${q(plan.table)} (${cols.map(q).join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(...params);
        return this.get(modelId, id);
      });
    } catch (e) { throw friendly(e, plan); }
  }

  get(modelId, id, { includeNulls = false } = {}) {
    const plan = this.#plan(modelId);
    const row = this.db.prepare(`SELECT * FROM ${q(plan.table)} WHERE ${q(TECH.id)} = ?`).get(String(id));
    return row ? this.#rowToRecord(plan, row, includeNulls) : null;
  }

  /** Fusionne `values` dans l'enregistrement (PATCH) ; revalide l'enregistrement complet. */
  update(modelId, id, values, opts = {}) {
    const plan = this.#plan(modelId);
    const patch = this.#normalize(plan, values, opts);
    const current = this.get(modelId, id);
    if (!current) throw new BerkiosDataError("NOT_FOUND", "Enregistrement introuvable.");
    const merged = { ...current.values, ...patch };
    validateValues(plan.model, merged);
    const sets = plan.columns.filter((c) => Object.prototype.hasOwnProperty.call(patch, c.field.name));
    const stamp = nowIso();
    try {
      this.#tx(() => {
        const assignments = [...sets.map((c) => `${q(c.name)} = ?`), `${q(TECH.updatedAt)} = ?`];
        const params = [...sets.map((c) => toDb(c.field, patch[c.field.name])), stamp, String(id)];
        this.db.prepare(`UPDATE ${q(plan.table)} SET ${assignments.join(", ")} WHERE ${q(TECH.id)} = ?`).run(...params);
      });
    } catch (e) { throw friendly(e, plan); }
    return this.get(modelId, id);
  }

  delete(modelId, id) {
    const plan = this.#plan(modelId);
    try {
      const r = this.db.prepare(`DELETE FROM ${q(plan.table)} WHERE ${q(TECH.id)} = ?`).run(String(id));
      if (r.changes === 0) throw new BerkiosDataError("NOT_FOUND", "Enregistrement introuvable.");
      return { id: String(id) };
    } catch (e) { throw friendly(e, plan); }
  }

  #where(plan, where) {
    const items = Array.isArray(where) ? where : Object.entries(where || {}).map(([field, value]) => ({ field, op: value === null ? "isnull" : "eq", value }));
    const clauses = [], params = [];
    for (const it of items) {
      const tech = { $id: TECH.id, $createdAt: TECH.createdAt, $updatedAt: TECH.updatedAt }[it.field];
      const col = tech || plan.columns.find((c) => c.field.name === it.field)?.name;
      if (!col) throw new BerkiosDataError("VALIDATION", `Filtre refusé : champ inconnu « ${it.field} ».`);
      const field = plan.columns.find((c) => c.name === col)?.field;
      const conv = (v) => (field ? toDb(field, v) : v);
      const op = it.op || "eq";
      if (op === "isnull") clauses.push(`${q(col)} IS NULL`);
      else if (op === "notnull") clauses.push(`${q(col)} IS NOT NULL`);
      else if (op === "in") {
        if (!Array.isArray(it.value) || it.value.length === 0 || it.value.length > 500) throw new BerkiosDataError("VALIDATION", "Filtre « in » : liste de 1 à 500 valeurs requise.");
        clauses.push(`${q(col)} IN (${it.value.map(() => "?").join(",")})`); params.push(...it.value.map(conv));
      } else if (OPS[op]) { clauses.push(`${q(col)} ${OPS[op]} ?`); params.push(op === "like" ? String(it.value) : conv(it.value)); }
      else throw new BerkiosDataError("VALIDATION", `Opérateur de filtre refusé : « ${op} ».`);
    }
    return { sql: clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "", params };
  }

  /** Liste filtrée/triée/paginée. Tri par défaut : plus récemment modifié d'abord (comme l'ancienne version). */
  list(modelId, { where, orderBy, limit, offset, includeNulls = false } = {}) {
    const plan = this.#plan(modelId);
    const w = this.#where(plan, where);
    const order = (Array.isArray(orderBy) && orderBy.length ? orderBy : [{ field: "$updatedAt", dir: "desc" }]).map((o) => {
      const tech = { $id: TECH.id, $createdAt: TECH.createdAt, $updatedAt: TECH.updatedAt }[o.field];
      const col = tech || plan.columns.find((c) => c.field.name === o.field)?.name;
      if (!col) throw new BerkiosDataError("VALIDATION", `Tri refusé : champ inconnu « ${o.field} ».`);
      return `${q(col)} ${String(o.dir).toLowerCase() === "asc" ? "ASC" : "DESC"}`;
    }).join(", ");
    let sql = `SELECT * FROM ${q(plan.table)}${w.sql} ORDER BY ${order}`;
    const params = [...w.params];
    if (limit !== undefined) { sql += " LIMIT ?"; params.push(Math.max(0, Math.min(10000, Math.trunc(Number(limit)) || 0))); if (offset) { sql += " OFFSET ?"; params.push(Math.max(0, Math.trunc(Number(offset)) || 0)); } }
    return this.db.prepare(sql).all(...params).map((row) => this.#rowToRecord(plan, row, includeNulls));
  }

  count(modelId, where) {
    const plan = this.#plan(modelId);
    const w = this.#where(plan, where);
    return this.db.prepare(`SELECT COUNT(*) AS n FROM ${q(plan.table)}${w.sql}`).get(...w.params).n;
  }

  /* ── Persistance d'état de formulaire (inchangée : clé → JSON) ── */
  saveForm(storageKey, payload) {
    const key = String(storageKey || "").trim();
    if (!key || key.length > 500) throw new BerkiosDataError("VALIDATION", "Clé de stockage invalide (1 à 500 caractères).");
    const json = JSON.stringify(payload);
    if (Buffer.byteLength(json, "utf8") > MAX_RECORD_BYTES) throw new BerkiosDataError("VALIDATION", "Les données dépassent la limite de 2 Mio.");
    this.db.prepare("INSERT INTO form_state(storage_key,payload,updated_at) VALUES(?,?,?) ON CONFLICT(storage_key) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at").run(key, json, nowIso());
  }
  loadForm(storageKey) {
    const key = String(storageKey || "").trim();
    if (!key || key.length > 500) throw new BerkiosDataError("VALIDATION", "Clé de stockage invalide (1 à 500 caractères).");
    const row = this.db.prepare("SELECT payload, updated_at FROM form_state WHERE storage_key = ?").get(key);
    return row ? { payload: JSON.parse(row.payload), updatedAt: row.updated_at } : null;
  }
}

module.exports = { BerkiosDatabase, MAX_RECORD_BYTES };
