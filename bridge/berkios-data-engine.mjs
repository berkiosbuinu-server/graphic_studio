import path from "node:path";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";

const fail = (message, code = "invalid_argument", status = 400) => Object.assign(new Error(message), { code, status });
const identifier = (value, label = "identifiant") => {
  if (typeof value !== "string" || !/^[\p{L}_][\p{L}\p{N}_$]{0,62}$/u.test(value)) throw fail(`${label} invalide.`);
  return `"${value.replace(/"/g, '""')}"`;
};
const safeKey = value => createHash("sha256").update(String(value)).digest("hex").slice(0, 24);
const TYPES = {
  AUTOENTIER: { sqlite: "INTEGER", postgres: "BIGSERIAL" },
  ENTIER: { sqlite: "INTEGER", postgres: "INTEGER" },
  DECIMAL: { sqlite: "NUMERIC", postgres: "NUMERIC" },
  TEXTE: { sqlite: "TEXT", postgres: "TEXT" },
  BOOLEEN: { sqlite: "BOOLEAN", postgres: "BOOLEAN" },
  DATE: { sqlite: "TEXT", postgres: "DATE" },
  HORODATAGE: { sqlite: "TEXT", postgres: "TIMESTAMPTZ" },
};
function normalizeSchema(tables, relations = []) {
  if (!Array.isArray(tables) || !tables.length || tables.length > 200) throw fail("Le schéma doit contenir de 1 à 200 tables.");
  const names = new Set();
  const normalized = tables.map(table => {
    const name = String(table?.name || "");
    identifier(name, "Nom de table");
    if (names.has(name)) throw fail(`La table ${name} est déclarée plusieurs fois.`);
    names.add(name);
    if (!Array.isArray(table.columns) || !table.columns.length || table.columns.length > 300) throw fail(`La table ${name} doit contenir des colonnes.`);
    const columns = table.columns.map(column => {
      const columnName = String(column?.name || "");
      identifier(columnName, "Nom de colonne");
      const type = String(column?.type || "").toUpperCase();
      if (!TYPES[type]) throw fail(`Type de colonne non autorisé : ${type}.`);
      return { name: columnName, type, primary: column.primary === true, required: column.required === true, unique: column.unique === true, defaultValue: column.defaultValue ?? null };
    });
    if (columns.filter(c => c.primary).length > 1) throw fail(`La table ${name} possède plusieurs clés primaires simples.`);
    return { name, columns, foreignKeys: [] };
  });
  const byName = new Map(normalized.map(t => [t.name, t]));
  for (const relation of relations || []) {
    const from = byName.get(String(relation.fromTableName || relation.fromTable || ""));
    const to = byName.get(String(relation.toTableName || relation.toTable || ""));
    const fromColumn = String(relation.fromColumn || "");
    const toColumn = String(relation.toColumn || "");
    if (!from || !to) throw fail("Une relation référence une table absente.");
    if (!from.columns.some(c => c.name === fromColumn) || !to.columns.some(c => c.name === toColumn)) throw fail("Une relation référence une colonne absente.");
    from.foreignKeys.push({ fromColumn, toTable: to.name, toColumn, onDelete: relation.onDelete === "CASCADE" ? "CASCADE" : "RESTRICT" });
  }
  return normalized;
}
function defaultSql(value, dialect) {
  if (value === null || value === undefined || value === "") return "";
  const v = String(value).trim();
  if (/^(VRAI|FAUX|NUL)$/i.test(v)) return ` DEFAULT ${{ VRAI: dialect === "sqlite" ? "1" : "TRUE", FAUX: dialect === "sqlite" ? "0" : "FALSE", NUL: "NULL" }[v.toUpperCase()]}`;
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return ` DEFAULT ${v}`;
  throw fail("Valeur par défaut refusée : utilisez VRAI, FAUX, NUL ou un nombre.");
}
function createTableSql(table, dialect) {
  const parts = table.columns.map(col => {
    const pieces = [identifier(col.name), TYPES[col.type][dialect]];
    if (col.primary) pieces.push("PRIMARY KEY");
    if (col.required && !col.primary) pieces.push("NOT NULL");
    if (col.unique && !col.primary) pieces.push("UNIQUE");
    pieces.push(defaultSql(col.defaultValue, dialect));
    return pieces.filter(Boolean).join(" ");
  });
  for (const fk of table.foreignKeys) parts.push(`FOREIGN KEY (${identifier(fk.fromColumn)}) REFERENCES ${identifier(fk.toTable)} (${identifier(fk.toColumn)}) ON DELETE ${fk.onDelete}`);
  return `CREATE TABLE IF NOT EXISTS ${identifier(table.name)} (${parts.join(", ")})`;
}
function filtersSql(filters, dialect, start = 1) {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) throw fail("Les conditions doivent être un objet.");
  const entries = Object.entries(filters);
  if (!entries.length) throw fail("Une condition est obligatoire pour modifier ou supprimer.");
  const sql = entries.map(([key], i) => `${identifier(key)} = ${dialect === "postgres" ? `$${start + i}` : "?"}`).join(" AND ");
  return { sql, values: entries.map(([, value]) => value) };
}

export function createBerkiosDataEngine({ root, scope, projectId, engine = "sqlite", env = process.env, sqliteFactory } = {}) {
  if (!root) throw fail("Dossier de données manquant.", "configuration_error", 500);
  if (typeof projectId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(projectId)) throw fail("Identifiant de projet invalide.");
  if (!["sqlite", "postgresql"].includes(engine)) throw fail("Moteur de base non pris en charge.");
  const namespace = `${safeKey(scope || "local")}_${safeKey(projectId)}`;
  let adapterPromise;
  const getAdapter = async () => {
    if (adapterPromise) return adapterPromise;
    adapterPromise = (async () => {
      if (engine === "sqlite") {
        await mkdir(path.join(root, "berkios-data", "projets"), { recursive: true });
        let DatabaseSync;
        if (sqliteFactory) DatabaseSync = sqliteFactory;
        else {
          try { ({ DatabaseSync } = await import("node:sqlite")); }
          catch { throw fail("SQLite natif indisponible. Installez Node.js 22.18 ou une version plus récente.", "sql_unavailable", 503); }
        }
        const db = new DatabaseSync(path.join(root, "berkios-data", "projets", `${namespace}.sqlite`));
        db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
        return {
          dialect: "sqlite",
          async run(sql, values = []) { return db.prepare(sql).run(...values); },
          async all(sql, values = []) { return db.prepare(sql).all(...values); },
          async close() { db.close?.(); },
        };
      }
      const connectionString = env.BERKIOS_DATA_PG_URL || env.DATABASE_URL;
      const config = connectionString ? { connectionString } : {
        host: env.BERKIOS_DATA_PG_HOST || env.PGHOST || "127.0.0.1",
        port: Number(env.BERKIOS_DATA_PG_PORT || env.PGPORT || 5432),
        user: env.BERKIOS_DATA_PG_USER || env.PGUSER || "postgres",
        password: env.BERKIOS_DATA_PG_PASSWORD ?? env.PGPASSWORD ?? "",
        database: env.BERKIOS_DATA_PG_DATABASE || env.PGDATABASE || "postgres",
        ssl: env.BERKIOS_DATA_PG_SSL === "true" ? { rejectUnauthorized: true } : undefined,
        connectionTimeoutMillis: 10000,
      };
      if (!config.connectionString && !config.password) throw fail("Configurez BERKIOS_DATA_PG_PASSWORD ou BERKIOS_DATA_PG_URL côté serveur.", "database_not_configured", 503);
      let Pool;
      try { ({ Pool } = await import("pg")); }
      catch { throw fail("Le pilote PostgreSQL 'pg' n'est pas installé dans le Bridge.", "sql_driver_missing", 503); }
      const pool = new Pool({ ...config, max: 5 });
      const client = await pool.connect();
      const schema = `bk_${namespace}`;
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${identifier(schema)}`);
      await client.query(`SET search_path TO ${identifier(schema)}`);
      return {
        dialect: "postgres",
        async run(sql, values = []) { return client.query(sql, values); },
        async all(sql, values = []) { return (await client.query(sql, values)).rows; },
        async close() { client.release(); await pool.end(); },
        schema,
      };
    })();
    return adapterPromise;
  };
  const scoped = async fn => {
    const db = await getAdapter();
    if (db.dialect === "postgres") await db.run(`SET search_path TO ${identifier(db.schema)}`);
    return fn(db);
  };
  return {
    async synchronize(tables, relations = []) {
      const schema = normalizeSchema(tables, relations);
      const byName = new Map(schema.map(table => [table.name, table]));
      const ordered = [], visiting = new Set(), visited = new Set();
      const visit = table => {
        if (visited.has(table.name)) return;
        if (visiting.has(table.name)) throw fail("Les relations circulaires doivent être résolues en deux étapes dans cette version.");
        visiting.add(table.name);
        for (const fk of table.foreignKeys) visit(byName.get(fk.toTable));
        visiting.delete(table.name); visited.add(table.name); ordered.push(table);
      };
      schema.forEach(visit);
      return scoped(async db => {
        const created = [];
        for (const table of ordered) {
          await db.run(createTableSql(table, db.dialect));
          created.push(table.name);
        }
        return { engine, projectId, schema: db.schema || namespace, tables: created, synchronized: true, note: "Les tables existantes ne sont jamais supprimées ni modifiées automatiquement." };
      });
    },
    async read(table, filters = {}, limit = 100) {
      identifier(table, "Nom de table");
      const max = Math.max(1, Math.min(Number(limit) || 100, 500));
      return scoped(async db => {
        const entries = Object.entries(filters || {});
        const clause = entries.length ? ` WHERE ${entries.map(([key], i) => `${identifier(key)} = ${db.dialect === "postgres" ? `$${i+1}` : "?"}`).join(" AND ")}` : "";
        const limitPlaceholder = db.dialect === "postgres" ? `$${entries.length+1}` : "?";
        const rows = await db.all(`SELECT * FROM ${identifier(table)}${clause} LIMIT ${limitPlaceholder}`, [...entries.map(([,v])=>v), max]);
        return { rows, count: rows.length };
      });
    },
    async create(table, data) {
      identifier(table, "Nom de table");
      if (!data || typeof data !== "object" || Array.isArray(data)) throw fail("Les données doivent être un objet.");
      const entries = Object.entries(data);
      if (!entries.length || entries.length > 300) throw fail("Aucune donnée ou trop de colonnes.");
      return scoped(async db => {
        const cols = entries.map(([key]) => identifier(key)).join(", ");
        const marks = entries.map((_, i) => db.dialect === "postgres" ? `$${i+1}` : "?").join(", ");
        const insertSql = `INSERT INTO ${identifier(table)} (${cols}) VALUES (${marks})${db.dialect === "postgres" ? " RETURNING *" : ""}`;
        const result = await db.run(insertSql, entries.map(([,v])=>v));
        const row = db.dialect === "postgres" ? result.rows?.[0] : (await db.all(`SELECT * FROM ${identifier(table)} WHERE rowid = last_insert_rowid()`))[0];
        return { row, changes: 1 };
      });
    },
    async update(table, data, conditions) {
      identifier(table, "Nom de table");
      if (!data || typeof data !== "object" || Array.isArray(data) || !Object.keys(data).length) throw fail("Les données à modifier sont obligatoires.");
      return scoped(async db => {
        const entries = Object.entries(data);
        const where = filtersSql(conditions, db.dialect, entries.length + 1);
        const set = entries.map(([key], i) => `${identifier(key)} = ${db.dialect === "postgres" ? `$${i+1}` : "?"}`).join(", ");
        const result = await db.run(`UPDATE ${identifier(table)} SET ${set} WHERE ${where.sql}`, [...entries.map(([,v])=>v), ...where.values]);
        return { changes: result.rowCount ?? result.changes ?? 0 };
      });
    },
    async delete(table, conditions) {
      identifier(table, "Nom de table");
      return scoped(async db => {
        const where = filtersSql(conditions, db.dialect);
        const result = await db.run(`DELETE FROM ${identifier(table)} WHERE ${where.sql}`, where.values);
        return { changes: result.rowCount ?? result.changes ?? 0 };
      });
    },
    async close() {
      if (adapterPromise) { const db = await adapterPromise; await db.close?.(); }
    },
  };
}
export { normalizeSchema as validateBerkiosDataSchema };
