import { createHash } from "node:crypto";
import { compile, parse } from "./parser.mjs";

export function migrationChecksum(source) {
  return createHash("sha256").update(source, "utf8").digest("hex");
}

/**
 * Applique une migration versionnée dans une transaction PostgreSQL.
 * Une migration doit cibler une seule base, ne contenir que des DDL de schéma
 * et ne peut pas créer/supprimer une base, un rôle ou gérer une transaction.
 */
export async function applyMigration({ id, source, connection, Client: ClientOverride } = {}) {
  if (!id || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(id)) {
    throw new TypeError("Identifiant de migration invalide (1 à 120 caractères).");
  }
  if (typeof source !== "string" || !source.trim()) throw new TypeError("Le script de migration est vide.");
  const ast = parse(source);
  const commands = compile(source);
  const forbidden = ast.find(command =>
    command.object !== "table" && command.object !== "index"
  );
  if (forbidden) throw new Error(`Objet interdit dans une migration : ${forbidden.object}/${forbidden.action}.`);
  const databases = [...new Set(ast.map(command => command.database).filter(Boolean))];
  if (databases.length !== 1 || ast.some(command => !command.database)) {
    throw new Error("Toutes les commandes d'une migration doivent cibler une seule base avec DANS / IN.");
  }
  const pg = ClientOverride ? null : await import("pg");
  const Client = ClientOverride ?? pg.Client;
  const client = new Client({ ...(connection || {}), database: databases[0] });
  const checksum = migrationChecksum(source);
  await client.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext($1))", ["berkios_sql_migrations"]);
    await client.query(`CREATE TABLE IF NOT EXISTS "berkios_schema_migrations" (
      "id" VARCHAR(120) PRIMARY KEY,
      "checksum" CHAR(64) NOT NULL,
      "applied_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    const previous = await client.query(
      'SELECT "checksum" FROM "berkios_schema_migrations" WHERE "id" = $1', [id]
    );
    if (previous.rowCount) {
      if (previous.rows[0].checksum !== checksum) {
        throw new Error(`La migration ${id} existe déjà avec un contenu différent.`);
      }
      return { id, checksum, alreadyApplied: true, statements: 0 };
    }
    await client.query("BEGIN");
    try {
      for (const command of commands) await client.query(command.sql);
      await client.query(
        'INSERT INTO "berkios_schema_migrations" ("id", "checksum") VALUES ($1, $2)',
        [id, checksum]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    return { id, checksum, alreadyApplied: false, statements: commands.length };
  } finally {
    try { await client.query("SELECT pg_advisory_unlock(hashtext($1))", ["berkios_sql_migrations"]); }
    catch { /* la connexion sera fermée même si le verrou est déjà libéré */ }
    await client.end();
  }
}
