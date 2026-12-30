import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { resolve } from 'node:path';
import pg from 'pg';
import { loadConfig } from '../config/env.mjs';

const { Client } = pg;
const migrationsDir = fileURLToPath(new URL('./migrations/', import.meta.url));
const LOCK_ID = 728104281;

export async function runMigrations(client, dir = migrationsDir) {
  await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS berkios_schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const files = (await readdir(dir)).filter(f => /^\d+_[a-z0-9_-]+\.sql$/i.test(f)).sort();
    for (const file of files) {
      const sql = await readFile(path.join(dir, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const existing = await client.query('SELECT checksum FROM berkios_schema_migrations WHERE version = $1', [file]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) throw new Error(`Migration déjà appliquée mais modifiée : ${file}. Créez une nouvelle migration.`);
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO berkios_schema_migrations(version, checksum) VALUES ($1, $2)', [file, checksum]);
        await client.query('COMMIT');
        console.log(`Migration appliquée : ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Échec de la migration ${file}: ${error.message}`, { cause: error });
      }
    }
    return files.length;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = loadConfig();
  const client = new Client({ connectionString: config.databaseUrl, ssl: config.dbSsl ? { rejectUnauthorized: true } : false, application_name: 'berkios-excel-sync-migrations' });
  try { await client.connect(); await runMigrations(client); console.log('Migrations terminées.'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
  finally { await client.end().catch(() => {}); }
}
