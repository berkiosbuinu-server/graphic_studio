// AutoBackend — couche de données PostgreSQL d'un backend. Mêmes modèles, mêmes règles de validation et mêmes codes d'erreur que data-core (SQLite) :
// une application passe de « locale » à « AutoBackend » sans changer ses modèles. Le SQL n'est JAMAIS fourni par l'appelant : seuls des identifiants
// issus du plan de schéma (cités) et des paramètres liés ($1…) sont utilisés.
// Mode SaaS : chaque ligne porte la colonne « _client » et TOUTES les requêtes sont filtrées dessus (isolation entre clients).
import { createRequire } from "node:module";
import crypto from "node:crypto";
const req = createRequire(import.meta.url);
const { buildSchemaPlan, createTableSql, TECH } = req("./data-core/ddl.cjs");
const { toDb, validateValues: validateRaw, isBlank } = req("./data-core/types.cjs");
const { q } = req("./data-core/identifiers.cjs");
const { BerkiosDataError, HTTP_STATUS } = req("./data-core/errors.cjs");
export { BerkiosDataError, HTTP_STATUS };

const MAX_RECORD_BYTES = 2 * 1048576;
const OPS = { eq: "=", ne: "<>", lt: "<", lte: "<=", gt: ">", gte: ">=", like: "ILIKE" };
const CLIENT = "_client";

export const withClient = async (pool, fn) => { const c = await pool.connect(); try { return await fn(c); } finally { c.release(); } };
const validate = (model, values) => { try { validateRaw(model, values); } catch (e) { throw e instanceof BerkiosDataError ? e : new BerkiosDataError("VALIDATION", e.message); } };

/** Convertit un texte PostgreSQL (timestamptz) en ISO 8601. */
export function isoOf(s) {
  if (s === null || s === undefined) return null;
  const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d(?:\.\d+)?)(Z|[+-]\d\d(?::?\d\d)?)?$/.exec(String(s));
  if (!m) return String(s);
  let tz = m[3] ?? "Z"; if (/^[+-]\d\d$/.test(tz)) tz += ":00"; else if (/^[+-]\d\d\d\d$/.test(tz)) tz = tz.slice(0, 3) + ":" + tz.slice(3);
  const d = new Date(`${m[1]}T${m[2]}${tz}`); return Number.isNaN(d.getTime()) ? String(s) : d.toISOString();
}

/** Erreurs PostgreSQL → erreurs de données (codes SQLSTATE stables). */
export function friendly(error, plan) {
  if (error instanceof BerkiosDataError) return error;
  const code = error?.code, msg = String(error?.message ?? error);
  const fieldOf = (col) => plan?.columns.find((c) => c.name === col)?.field.name || col || "";
  if (code === "23505") { const col = /\((?:"?_client"?, ?)?"?([a-z0-9_]+)"?\)=/i.exec(String(error.detail || ""))?.[1] ?? ""; return new BerkiosDataError("CONFLICT", col ? `Doublon : la valeur du champ « ${fieldOf(col)} » existe déjà.` : "Doublon : cet enregistrement existe déjà."); }
  if (code === "23503") return new BerkiosDataError("CONFLICT", "Intégrité référentielle : l'enregistrement est lié à d'autres données (ou référence un enregistrement parent inexistant).");
  if (code === "23502") return new BerkiosDataError("VALIDATION", `Le champ « ${fieldOf(error.column)} » est obligatoire.`);
  if (code === "22P02" || code === "22007" || code === "22008" || code === "22003" || code === "22001") return new BerkiosDataError("VALIDATION", "Une valeur n'a pas le bon format pour son champ.");
  return new BerkiosDataError("INTERNAL", msg);
}

export class PgData {
  /** @param {{ pool:{connect:Function}, models:object[], relations?:object[], saas?:boolean }} o */
  constructor({ pool, models, relations = [], saas = false }) {
    const { plans, warnings } = buildSchemaPlan(models, relations, { dialect: "postgres" });
    this.pool = pool; this.saas = saas; this.plans = plans; this.warnings = [...warnings];
    this.byTable = new Map([...plans.values()].map((p) => [p.table, p]));
    for (const p of plans.values()) for (const c of p.columns) if (c.field.unique === true) p.uniques.add(c.name); // extension AutoBackend : champ « unique »
    if (saas) for (const p of plans.values()) if (p.fks.length) { this.warnings.push(`Table « ${p.table} » : en mode SaaS les clés étrangères SQL ne sont pas créées (l'isolation par client prime) ; l'intégrité reste contrôlée par l'application.`); p.fks = []; }
  }
  /** Ressource par nom de table, ou par nom de modèle (sans tenir compte de la casse) : l'atelier BERKIOS SQL parle en noms de tables. */
  plan(resource) {
    const r = String(resource);
    const hit = this.byTable.get(r); if (hit) return hit;
    const low = r.toLowerCase();
    for (const p of this.plans.values()) if (p.model.name.toLowerCase() === low || p.table.toLowerCase() === low) return p;
    return null;
  }
  resources() { return [...this.plans.values()].map((p) => ({ id: p.model.id, name: p.model.name, resource: p.table, fields: p.columns.map((c) => ({ name: c.field.name, type: c.field.type, required: c.notNull })) })); }

  // ───────────── Schéma ─────────────
  /** Crée les tables manquantes, ajoute les colonnes manquantes. Additif uniquement : jamais de suppression de table ni de colonne. */
  async sync() {
    const report = { created: [], altered: [], warnings: [...this.warnings] };
    await withClient(this.pool, async (c) => {
      await c.query(`
        CREATE TABLE IF NOT EXISTS "_clients" (id TEXT PRIMARY KEY, name TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS "_users" (id TEXT PRIMARY KEY, client TEXT NOT NULL DEFAULT '', email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL, pass_hash TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE UNIQUE INDEX IF NOT EXISTS "ux__users_email" ON "_users" (lower(email));
        CREATE TABLE IF NOT EXISTS "_tombstones" (resource TEXT NOT NULL, rid TEXT NOT NULL, client TEXT NOT NULL DEFAULT '', deleted_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE INDEX IF NOT EXISTS "ix__tombstones" ON "_tombstones" (deleted_at)`);
      const have = new Set((await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()")).rows.map((r) => r.table_name));
      for (const plan of this.plans.values()) {
        if (!have.has(plan.table)) {
          await c.query(createTableSql({ ...plan, fks: [] }, "postgres"));
          await c.query(`ALTER TABLE ${q(plan.table)} ADD COLUMN IF NOT EXISTS ${q(CLIENT)} TEXT NOT NULL DEFAULT ''`);
          report.created.push(plan.table);
        } else {
          const cols = new Set((await c.query("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1", [plan.table])).rows.map((r) => r.column_name));
          const added = [];
          for (const col of plan.columns) {
            if (cols.has(col.name)) continue;
            const notNull = col.notNull && col.defaultSql !== null;
            await c.query(`ALTER TABLE ${q(plan.table)} ADD COLUMN ${q(col.name)} ${col.autonumber ? "BIGINT GENERATED BY DEFAULT AS IDENTITY" : col.sqlType}${notNull ? " NOT NULL" : ""}${col.defaultSql !== null ? ` DEFAULT ${col.defaultSql}` : ""}`);
            added.push(col.name);
          }
          if (!cols.has(CLIENT)) await c.query(`ALTER TABLE ${q(plan.table)} ADD COLUMN ${q(CLIENT)} TEXT NOT NULL DEFAULT ''`);
          if (added.length) report.altered.push({ table: plan.table, added });
        }
        await c.query(`CREATE INDEX IF NOT EXISTS ${q(`ix_${plan.table}__client`.slice(0, 63))} ON ${q(plan.table)} (${q(CLIENT)})`);
        for (const col of plan.uniques) {
          try { await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS ${q(`ux_${plan.table}_${col}`.slice(0, 63))} ON ${q(plan.table)} (${this.saas ? `${q(CLIENT)}, ` : ""}${q(col)})`); }
          catch { report.warnings.push(`Index unique « ${plan.table}.${col} » non créé (doublons existants ?).`); }
        }
        for (const col of new Set([...plan.indexes, ...plan.fks.map((f) => f.column)])) if (!plan.uniques.has(col)) await c.query(`CREATE INDEX IF NOT EXISTS ${q(`ix_${plan.table}_${col}`.slice(0, 63))} ON ${q(plan.table)} (${q(col)})`);
      }
      // Clés étrangères en dernier (les index uniques des tables parentes existent alors).
      for (const plan of this.plans.values()) for (const fk of plan.fks) {
        const name = `fk_${plan.table}_${fk.column}`.slice(0, 63);
        if ((await c.query("SELECT 1 FROM pg_constraint WHERE conname = $1", [name])).rows.length) continue;
        try { await c.query(`ALTER TABLE ${q(plan.table)} ADD CONSTRAINT ${q(name)} FOREIGN KEY (${q(fk.column)}) REFERENCES ${q(fk.parentTable)}(${q(fk.parentColumn)}) ON UPDATE ${fk.onUpdate} ON DELETE ${fk.onDelete}`); }
        catch (e) { report.warnings.push(`Clé étrangère « ${name} » non créée : ${String(e.message).slice(0, 120)}`); }
      }
    });
    return report;
  }

  // ───────────── Lecture/écriture ─────────────
  #select(plan) {
    const cast = (name, fam) => (fam === "text" || fam === "boolean" ? q(name) : `${q(name)}::text AS ${q(name)}`);
    return [q(TECH.id), ...plan.columns.map((c) => cast(c.name, c.family)), `${q(TECH.createdAt)}::text AS ${q(TECH.createdAt)}`, `${q(TECH.updatedAt)}::text AS ${q(TECH.updatedAt)}`].join(", ");
  }
  #record(plan, row) {
    const values = {};
    for (const c of plan.columns) {
      const v = row[c.name];
      if (v === null || v === undefined) { values[c.field.name] = null; continue; }
      values[c.field.name] = c.family === "integer" || c.family === "real" ? Number(v) : c.family === "datetime" ? isoOf(v) : c.family === "boolean" ? (v === true || v === 1 || v === "t" || v === "1") : v;
    }
    return { id: row[TECH.id], values, updatedAt: isoOf(row[TECH.updatedAt]), createdAt: isoOf(row[TECH.createdAt]) };
  }
  #normalize(plan, values) {
    if (!values || typeof values !== "object" || Array.isArray(values)) throw new BerkiosDataError("VALIDATION", "Un enregistrement doit être un objet JSON.");
    if (Buffer.byteLength(JSON.stringify(values), "utf8") > MAX_RECORD_BYTES) throw new BerkiosDataError("VALIDATION", "Les données dépassent la limite de 2 Mio.");
    const known = new Set(plan.columns.map((c) => c.field.name)), out = {};
    for (const [k, v] of Object.entries(values)) { if (!known.has(k)) throw new BerkiosDataError("VALIDATION", `Champ inconnu « ${k} » pour le modèle « ${plan.model.name} ».`); out[k] = v; }
    return out;
  }
  #need(resource) { const p = this.plan(resource); if (!p) throw new BerkiosDataError("NOT_FOUND", "Ressource inconnue."); return p; }
  #where(plan, where, client, params) {
    const items = Array.isArray(where) ? where : Object.entries(where || {}).map(([field, value]) => ({ field, op: value === null ? "isnull" : "eq", value }));
    const clauses = [`${q(CLIENT)} = $${params.push(client)}`], tech = { $id: TECH.id, $createdAt: TECH.createdAt, $updatedAt: TECH.updatedAt };
    for (const it of items) {
      if (!it || typeof it !== "object") throw new BerkiosDataError("VALIDATION", "Filtre invalide.");
      const col = tech[it.field] || plan.columns.find((c) => c.field.name === it.field)?.name;
      if (!col) throw new BerkiosDataError("VALIDATION", `Filtre refusé : champ inconnu « ${String(it.field).slice(0, 60)} ».`);
      const field = plan.columns.find((c) => c.name === col)?.field, conv = (v) => (field ? toDb(field, v) : v), op = it.op || "eq";
      if (op === "isnull") clauses.push(`${q(col)} IS NULL`);
      else if (op === "notnull") clauses.push(`${q(col)} IS NOT NULL`);
      else if (op === "in") {
        if (!Array.isArray(it.value) || it.value.length === 0 || it.value.length > 500) throw new BerkiosDataError("VALIDATION", "Filtre « in » : liste de 1 à 500 valeurs requise.");
        clauses.push(`${q(col)} IN (${it.value.map((v) => `$${params.push(conv(v))}`).join(",")})`);
      } else if (OPS[op]) clauses.push(`${q(col)} ${OPS[op]} $${params.push(op === "like" ? String(it.value) : conv(it.value))}`);
      else throw new BerkiosDataError("VALIDATION", `Opérateur de filtre refusé : « ${String(op).slice(0, 20)} ».`);
    }
    return ` WHERE ${clauses.join(" AND ")}`;
  }
  async #run(plan, fn) { try { return await withClient(this.pool, fn); } catch (e) { throw friendly(e, plan); } }

  async list(resource, { where, orderBy, limit = 1000, offset = 0, client = "" } = {}) {
    const plan = this.#need(resource), params = [], w = this.#where(plan, where, client, params);
    const tech = { $id: TECH.id, $createdAt: TECH.createdAt, $updatedAt: TECH.updatedAt };
    const order = (Array.isArray(orderBy) && orderBy.length ? orderBy : [{ field: "$updatedAt", dir: "desc" }]).map((o) => {
      const col = tech[o?.field] || plan.columns.find((c) => c.field.name === o?.field)?.name;
      if (!col) throw new BerkiosDataError("VALIDATION", `Tri refusé : champ inconnu « ${String(o?.field).slice(0, 60)} ».`);
      return `${q(col)} ${String(o.dir).toLowerCase() === "asc" ? "ASC" : "DESC"}`;
    }).join(", ");
    const lim = Math.max(0, Math.min(10000, Math.trunc(Number(limit)) || 0)), off = Math.max(0, Math.trunc(Number(offset)) || 0);
    return this.#run(plan, async (c) => {
      const rows = (await c.query(`SELECT ${this.#select(plan)} FROM ${q(plan.table)}${w} ORDER BY ${order} LIMIT ${lim} OFFSET ${off}`, params)).rows.map((r) => this.#record(plan, r));
      const total = Number((await c.query(`SELECT COUNT(*)::text AS n FROM ${q(plan.table)}${w}`, params)).rows[0].n);
      return { data: rows, total };
    });
  }
  async get(resource, id, { client = "" } = {}) {
    const plan = this.#need(resource);
    return this.#run(plan, async (c) => { const r = (await c.query(`SELECT ${this.#select(plan)} FROM ${q(plan.table)} WHERE ${q(TECH.id)} = $1 AND ${q(CLIENT)} = $2`, [String(id), client])).rows[0]; return r ? this.#record(plan, r) : null; });
  }
  async create(resource, values, { client = "", id } = {}) {
    const plan = this.#need(resource), input = this.#normalize(plan, values), rid = id ? String(id) : crypto.randomUUID();
    if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(rid)) throw new BerkiosDataError("VALIDATION", "Identifiant invalide (1 à 80 caractères : lettres, chiffres, _ . : -).");
    for (const c of plan.columns) if (isBlank(input[c.field.name]) && c.field.defaultValue !== undefined && c.field.defaultValue !== null && c.field.type !== "AUTONUMBER" && c.field.type !== "FORMULA") input[c.field.name] = c.field.defaultValue;
    validate(plan.model, input);
    const cols = plan.columns.filter((c) => !(c.autonumber && isBlank(input[c.field.name])));
    const params = [rid, client, ...cols.map((c) => toDb(c.field, input[c.field.name]))];
    const names = [TECH.id, CLIENT, ...cols.map((c) => c.name)];
    return this.#run(plan, async (c) => this.#record(plan, (await c.query(`INSERT INTO ${q(plan.table)} (${names.map(q).join(",")}) VALUES (${params.map((_, i) => `$${i + 1}`).join(",")}) RETURNING ${this.#select(plan)}`, params)).rows[0]));
  }
  async update(resource, id, values, { client = "" } = {}) {
    const plan = this.#need(resource), patch = this.#normalize(plan, values), current = await this.get(resource, id, { client });
    if (!current) throw new BerkiosDataError("NOT_FOUND", "Enregistrement introuvable.");
    validate(plan.model, { ...current.values, ...patch });
    const sets = plan.columns.filter((c) => Object.prototype.hasOwnProperty.call(patch, c.field.name));
    const params = sets.map((c) => toDb(c.field, patch[c.field.name]));
    const assign = [...sets.map((c, i) => `${q(c.name)} = $${i + 1}`), `${q(TECH.updatedAt)} = now()`];
    params.push(String(id), client);
    return this.#run(plan, async (c) => this.#record(plan, (await c.query(`UPDATE ${q(plan.table)} SET ${assign.join(", ")} WHERE ${q(TECH.id)} = $${params.length - 1} AND ${q(CLIENT)} = $${params.length} RETURNING ${this.#select(plan)}`, params)).rows[0]));
  }
  /** Crée avec l'identifiant fourni, ou modifie s'il existe (idempotent : sert à la synchronisation hors ligne). */
  async upsert(resource, id, values, { client = "" } = {}) {
    return (await this.get(resource, id, { client })) ? this.update(resource, id, values, { client }) : this.create(resource, values, { client, id });
  }
  async delete(resource, id, { client = "" } = {}) {
    const plan = this.#need(resource);
    return this.#run(plan, async (c) => {
      await c.query("BEGIN");
      try {
        const r = await c.query(`DELETE FROM ${q(plan.table)} WHERE ${q(TECH.id)} = $1 AND ${q(CLIENT)} = $2`, [String(id), client]);
        if (!r.rowCount) { await c.query("ROLLBACK"); throw new BerkiosDataError("NOT_FOUND", "Enregistrement introuvable."); }
        await c.query(`INSERT INTO "_tombstones" (resource, rid, client) VALUES ($1, $2, $3)`, [plan.table, String(id), client]);
        await c.query(`DELETE FROM "_tombstones" WHERE deleted_at < now() - interval '90 days'`);
        await c.query("COMMIT"); return { id: String(id) };
      } catch (e) { try { await c.query("ROLLBACK"); } catch { /* déjà annulée */ } throw e; }
    });
  }
  /** Changements depuis `since` (ISO) : enregistrements créés/modifiés et identifiants supprimés, par ressource. Sert la synchronisation hors ligne. */
  async changes({ since, client = "", limit = 1000 } = {}) {
    const t0 = since ? new Date(since) : new Date(0);
    if (Number.isNaN(t0.getTime())) throw new BerkiosDataError("VALIDATION", "Paramètre « since » invalide (date ISO 8601).");
    const lim = Math.max(1, Math.min(5000, Math.trunc(Number(limit)) || 1000)), out = {}; let more = false, cursor = null;
    return withClient(this.pool, async (c) => {
      const serverTime = isoOf((await c.query("SELECT now()::text AS t")).rows[0].t);
      for (const plan of this.plans.values()) {
        const rows = (await c.query(`SELECT ${this.#select(plan)} FROM ${q(plan.table)} WHERE ${q(CLIENT)} = $1 AND ${q(TECH.updatedAt)} > $2 ORDER BY ${q(TECH.updatedAt)} ASC LIMIT ${lim + 1}`, [client, t0.toISOString()])).rows;
        const hit = rows.length > lim; const recs = rows.slice(0, lim).map((r) => this.#record(plan, r));
        if (hit) { more = true; const last = recs[recs.length - 1].updatedAt; cursor = cursor === null || last < cursor ? last : cursor; }
        const del = (await c.query(`SELECT rid FROM "_tombstones" WHERE resource = $1 AND client = $2 AND deleted_at > $3 ORDER BY deleted_at ASC LIMIT ${lim}`, [plan.table, client, t0.toISOString()])).rows.map((r) => r.rid);
        out[plan.table] = { upserted: recs, deleted: del };
      }
      return { serverTime, more, cursor: more ? cursor : serverTime, changes: out };
    });
  }
  async dbSize() { return withClient(this.pool, async (c) => Number((await c.query("SELECT pg_database_size(current_database())::text AS n")).rows[0].n)); }
}
