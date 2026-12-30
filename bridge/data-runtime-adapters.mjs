import path from 'node:path';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';

/** Store JSON durable, confiné au workspace du Bridge. */
export async function createPersistentStorage(root) {
  const dir = path.join(root, 'berkios-data');
  const file = path.join(dir, 'storage.json');
  await mkdir(dir, { recursive: true });
  async function readAll() {
    try { const parsed = JSON.parse(await readFile(file, 'utf8')); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('format'); return parsed; }
    catch (e) { if (e.code === 'ENOENT') return {}; throw Object.assign(new Error('Le stockage persistant est illisible ou invalide.'), { code: 'storage_corrupt', status: 500 }); }
  }
  return {
    async get(key) { const data = await readAll(); return Object.hasOwn(data, key) ? data[key] : undefined; },
    async set(key, value) { const data = await readAll(); data[key] = value; const tmp = `${file}.tmp`; await writeFile(tmp, JSON.stringify(data), 'utf8'); await rename(tmp, file); },
    async delete(key) { const data = await readAll(); delete data[key]; const tmp = `${file}.tmp`; await writeFile(tmp, JSON.stringify(data), 'utf8'); await rename(tmp, file); }
  };
}

/** SQLite local au workspace. Node 22+ expose node:sqlite; sinon l'erreur est explicite. */
export async function createSqliteAdapter(root) {
  let sqlite;
  try { sqlite = await import('node:sqlite'); }
  catch { throw Object.assign(new Error('SQLite natif indisponible : utilisez une version de Node.js avec node:sqlite ou configurez un adaptateur SQL hôte.'), { code: 'sql_unavailable', status: 503 }); }
  const dir = path.join(root, 'berkios-data');
  await mkdir(dir, { recursive: true });
  const db = new sqlite.DatabaseSync(path.join(dir, 'application.sqlite'));
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}
