import { SENSITIVE_MODES } from './secrets.mjs';
import crypto from 'node:crypto';

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;
const RESERVED = new Set(['user', 'order', 'group', 'select', 'table', 'where', 'primary', 'references', 'constraint', 'public', 'information_schema', 'pg_catalog']);

function identifier(value, label = 'identifiant') {
  const name = String(value ?? '');
  if (!IDENTIFIER.test(name) || RESERVED.has(name) || (label === 'Schéma' && name.startsWith('pg_'))) throw new Error(`${label} PostgreSQL invalide : ${name}`);
  return `"${name}"`;
}
function normalized(value, fallback) {
  let result = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 63);
  // PostgreSQL identifiers must begin with a letter or underscore. Excel headers
  // are often numeric ("5", "2026", "01 - Janvier"): preserve the value while
  // converting it into a stable, valid SQL identifier.
  if (result && /^[0-9]/.test(result)) result = `col_${result}`.slice(0, 63);
  return result || fallback;
}
function pgType(field) {
  if (field.recommendedPostgresType) return field.recommendedPostgresType;
  const types = field.inferredTypes || [];
  if (types.length === 1 && types[0] === 'boolean') return 'BOOLEAN';
  if (types.length === 1 && types[0] === 'date') return 'TIMESTAMPTZ';
  if (types.length === 1 && types[0] === 'number') return 'NUMERIC';
  return 'TEXT';
}

/** Build a reviewable PostgreSQL provisioning plan; it performs no network or DB operation. */
export function buildCloudSchemaPlan(report, options = {}) {
  if (!report || report.format !== 'berkios-excel-cloud-analysis') throw new Error('Rapport d’analyse BERKIOS Excel invalide.');
  if (!Array.isArray(report.tables) || !report.tables.length) throw new Error('Aucune table détectée dans le rapport Excel.');
  if (options.schema === undefined && !options.tenantId) throw new Error('Identifiant d’entreprise requis : fournissez tenantId ou un schéma explicitement validé.');
  const tenantSeed = String(options.tenantId || '');
  const tenantSuffix = tenantSeed ? crypto.createHash('sha256').update(tenantSeed).digest('hex').slice(0, 10) : '';
  const schema = options.schema !== undefined ? String(options.schema) : `bk_${normalized(tenantSeed, 'tenant').slice(0, 42)}_${tenantSuffix}`;
  identifier(schema, 'Schéma');
  const mapping = options.mapping || {};
  const usedTables = new Set();
  const tables = report.tables.map((source, index) => {
    const tableName = normalized(mapping[source.id]?.table || source.name, `table_${index + 1}`);
    identifier(tableName, 'Table');
    if (usedTables.has(tableName)) throw new Error(`Deux feuilles produisent la même table PostgreSQL : ${tableName}`);
    usedTables.add(tableName);
    const overrides = mapping[source.id]?.fields || {};
    const fields = source.fields.map((field, fieldIndex) => {
      const name = normalized(overrides[field.field]?.name || field.field, `colonne_${fieldIndex + 1}`);
      identifier(name, 'Colonne');
      const mode = overrides[field.field]?.sensitiveMode;
      if (mode !== undefined && !SENSITIVE_MODES.includes(mode)) throw new Error(`Traitement sensible inconnu « ${mode} » (reject, hash ou discard) pour ${field.sourceHeader}.`);
      const protectedField = mode === 'hash' || mode === 'discard';
      // Une valeur hachée est du texte ; une valeur ignorée n'est jamais écrite, la colonne doit donc accepter NULL.
      const type = mode === 'hash' ? 'TEXT' : overrides[field.field]?.type || pgType(field);
      if (mode === 'hash' && overrides[field.field]?.type && overrides[field.field].type !== 'TEXT') throw new Error(`${field.sourceHeader} : une colonne hachée est de type TEXT.`);
      const nullable = mode === 'discard' ? true : overrides[field.field]?.nullable ?? field.nullable;
      return { sourceHeader: field.sourceHeader, excelColumn: field.excelColumn, name, type, nullable, primaryKeyCandidate: Boolean(field.primaryKeyCandidate), sensitive: Boolean(field.sensitive) || protectedField, ...(protectedField ? { sensitiveMode: mode } : {}), recommendedPostgresType: field.recommendedPostgresType || null };
    });
    const names = fields.map(field => field.name);
    if (new Set(names).size !== names.length) throw new Error(`Noms de colonnes en doublon dans la feuille ${source.name}. Corrigez le mapping avant publication.`);
    for (const field of fields) if (!['TEXT', 'NUMERIC', 'BOOLEAN', 'TIMESTAMPTZ', 'INTEGER', 'BIGINT', 'DATE', 'JSONB'].includes(field.type)) throw new Error(`Type PostgreSQL non autorisé : ${field.type}`);
    const requestedPk = mapping[source.id]?.primaryKeyField;
    const pk = requestedPk ? fields.find(f => f.name === requestedPk || f.sourceHeader === requestedPk) : fields.find(f => f.primaryKeyCandidate);
    if (requestedPk && !pk) throw new Error(`Clé primaire inconnue (${requestedPk}) dans ${source.name}.`);
    if (pk?.sensitiveMode) throw new Error(`${pk.sourceHeader} : un champ ${pk.sensitiveMode === 'hash' ? 'haché' : 'ignoré'} ne peut pas servir de clé primaire.`);
    const primaryKey = pk?.name || 'id';
    if (!pk && names.includes('id')) throw new Error(`La feuille ${source.name} contient déjà une colonne id : choisissez explicitement sa clé primaire.`);
    return { sourceId: source.id, sourceSheet: source.name, table: tableName, primaryKey, generatedPrimaryKey: !pk, fields };
  });
  const qSchema = identifier(schema, 'Schéma');
  const statements = [`CREATE SCHEMA IF NOT EXISTS ${qSchema};`];
  for (const table of tables) {
    const qTable = `${qSchema}.${identifier(table.table, 'Table')}`;
    const columns = [];
    if (table.generatedPrimaryKey) columns.push('"id" UUID PRIMARY KEY DEFAULT gen_random_uuid()');
    for (const field of table.fields) {
      const pk = field.name === table.primaryKey && !table.generatedPrimaryKey;
      columns.push(`${identifier(field.name, 'Colonne')} ${field.type}${pk ? ' PRIMARY KEY' : field.nullable ? '' : ' NOT NULL'}`);
    }
    columns.push('"_berkios_version" BIGINT NOT NULL DEFAULT 1');
    columns.push('"_berkios_created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()');
    columns.push('"_berkios_updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()');
    statements.push(`CREATE TABLE IF NOT EXISTS ${qTable} (\n  ${columns.join(',\n  ')}\n);`);
    statements.push(`CREATE INDEX IF NOT EXISTS ${identifier(`${table.table}_updated_idx`.slice(0, 63))} ON ${qTable} ("_berkios_updated_at");`);
  }
  const sensitiveFields = tables.flatMap(table => table.fields.filter(field => field.sensitive).map(field => `${table.table}.${field.name}`));
  const warnings = ['Le mapping des colonnes et des clés doit être validé avant application.', 'Le provisionnement crée des tables ; il ne copie pas encore les lignes Excel.', 'L’isolation par schéma doit être complétée par des rôles PostgreSQL et des politiques d’accès côté serveur.'];
  const unresolved = tables.flatMap(table => table.fields.filter(field => field.sensitive && !field.sensitiveMode).map(field => `${table.table}.${field.name}`));
  const protectedList = tables.flatMap(table => table.fields.filter(field => field.sensitiveMode).map(field => `${table.table}.${field.name} (${field.sensitiveMode === 'hash' ? 'haché scrypt' : 'ignoré'})`));
  if (unresolved.length) warnings.push(`Champs sensibles détectés (${unresolved.join(', ')}) : les valeurs brutes sont bloquées à l’importation tant qu’un traitement sécurisé n’est pas choisi : « hacher » ou « ignorer » pour chacun.`);
  if (protectedList.length) warnings.push(`Champs sensibles protégés : ${protectedList.join(', ')}. Les valeurs en clair ne sont jamais écrites en base ni dans les rapports.`);
  return { format: 'berkios-excel-cloud-schema-plan', version: 1, schema, tables, statements, generatedAt: new Date().toISOString(), warnings };
}

/** Apply a reviewed plan using a pg-compatible Pool. The pool is injected; pg is not bundled. */
export async function provisionCloudSchema(pool, plan) {
  if (!pool || typeof pool.connect !== 'function') throw new Error('Un pool PostgreSQL compatible est requis.');
  if (plan?.format !== 'berkios-excel-cloud-schema-plan') throw new Error('Plan Cloud Engine invalide.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const statement of plan.statements) await client.query(statement);
    await client.query('COMMIT');
    return { schema: plan.schema, tablesCreated: plan.tables.length, statementsExecuted: plan.statements.length };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

/** Version-aware record operations; all identifiers come from a reviewed plan. */
export function createCloudRepository(pool, plan) {
  if (!pool || typeof pool.connect !== 'function') throw new Error('Un pool PostgreSQL compatible est requis.');
  if (plan?.format !== 'berkios-excel-cloud-schema-plan') throw new Error('Plan Cloud Engine invalide.');
  const tables = new Map(plan.tables.map(table => [table.sourceId, table]));
  const target = sourceId => {
    const table = tables.get(sourceId);
    if (!table) throw new Error(`Table source inconnue : ${sourceId}`);
    return { table, sql: `${identifier(plan.schema)}.${identifier(table.table)}` };
  };
  const allowedValues = (table, values) => {
    const allowed = new Set(table.fields.map(field => field.name));
    const entries = Object.entries(values || {});
    for (const [key] of entries) if (!allowed.has(key)) throw new Error(`Champ non autorisé : ${key}`);
    return entries;
  };
  return {
    async list(sourceId, options = {}) {
      const { table, sql } = target(sourceId);
      const limit = Math.min(500, Math.max(1, Number.isInteger(options.limit) ? options.limit : 100));
      const offset = Math.max(0, Number.isInteger(options.offset) ? options.offset : 0);
      const allowed = new Set([...table.fields.map(field => field.name), table.primaryKey]);
      const filters = Object.entries(options.filters || {});
      for (const [key] of filters) if (!allowed.has(key)) throw new Error(`Filtre non autorisé : ${key}`);
      const params = filters.map(([, value]) => value);
      const where = filters.length ? ` WHERE ${filters.map(([key], i) => `${identifier(key)} = $${i + 1}`).join(' AND ')}` : '';
      const orderBy = options.orderBy || table.primaryKey;
      if (!allowed.has(orderBy) && !['_berkios_version', '_berkios_created_at', '_berkios_updated_at'].includes(orderBy)) throw new Error(`Tri non autorisé : ${orderBy}`);
      const direction = options.direction === 'desc' ? 'DESC' : 'ASC';
      const client = await pool.connect();
      try {
        const count = await client.query(`SELECT COUNT(*)::BIGINT AS total FROM ${sql}${where}`, params);
        const result = await client.query(`SELECT * FROM ${sql}${where} ORDER BY ${identifier(orderBy)} ${direction} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]);
        return { data: result.rows, total: Number(count.rows[0]?.total || 0), limit, offset };
      } finally { client.release(); }
    },
    async insert(sourceId, values) {
      const { table, sql } = target(sourceId); const entries = allowedValues(table, values);
      if (!entries.length) throw new Error('Aucune valeur à insérer.');
      const columns = entries.map(([key]) => identifier(key));
      const params = entries.map(([, value]) => value);
      const placeholders = params.map((_, i) => `$${i + 1}`);
      const client = await pool.connect();
      try {
        const result = await client.query(`INSERT INTO ${sql} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`, params);
        return result.rows[0];
      } finally { client.release(); }
    },
    async update(sourceId, id, expectedVersion, values) {
      const { table, sql } = target(sourceId); const entries = allowedValues(table, values);
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1) throw new Error('Version attendue invalide.');
      if (!entries.length) throw new Error('Aucune valeur à modifier.');
      const params = entries.map(([, value]) => value);
      const assignments = entries.map(([key], i) => `${identifier(key)} = $${i + 1}`);
      params.push(id, expectedVersion);
      const keyColumn = identifier(table.primaryKey);
      const client = await pool.connect();
      try {
        const result = await client.query(`UPDATE ${sql} SET ${assignments.join(', ')}, "_berkios_version" = "_berkios_version" + 1, "_berkios_updated_at" = NOW() WHERE ${keyColumn} = $${params.length - 1} AND "_berkios_version" = $${params.length} RETURNING *`, params);
        if (!result.rowCount) {
          const exists = await client.query(`SELECT "_berkios_version" FROM ${sql} WHERE ${keyColumn} = $1`, [id]);
          const error = new Error(exists.rowCount ? 'Conflit de version : cet enregistrement a été modifié par un autre utilisateur.' : 'Enregistrement introuvable.');
          error.code = exists.rowCount ? 'CONFLICT' : 'NOT_FOUND';
          throw error;
        }
        return result.rows[0];
      } finally { client.release(); }
    },
    async get(sourceId, id) {
      const { table, sql } = target(sourceId); const client = await pool.connect();
      try {
        const result = await client.query(`SELECT * FROM ${sql} WHERE ${identifier(table.primaryKey)} = $1`, [id]);
        return result.rows[0] || null;
      } finally { client.release(); }
    },
    async delete(sourceId, id, expectedVersion) {
      const { table, sql } = target(sourceId);
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1) throw new Error('Version attendue invalide.');
      const client = await pool.connect();
      try {
        const result = await client.query(`DELETE FROM ${sql} WHERE ${identifier(table.primaryKey)} = $1 AND "_berkios_version" = $2 RETURNING *`, [id, expectedVersion]);
        if (!result.rowCount) {
          const exists = await client.query(`SELECT 1 FROM ${sql} WHERE ${identifier(table.primaryKey)} = $1`, [id]);
          const error = new Error(exists.rowCount ? 'Conflit de version : cet enregistrement a été modifié par un autre utilisateur.' : 'Enregistrement introuvable.');
          error.code = exists.rowCount ? 'CONFLICT' : 'NOT_FOUND';
          throw error;
        }
        return result.rows[0];
      } finally { client.release(); }
    },
  };
}

/** Shared with the importer so every SQL identifier goes through the same whitelist. */
export const quoteIdentifier = identifier;

export function createCloudDeploymentId() { return crypto.randomUUID(); }
