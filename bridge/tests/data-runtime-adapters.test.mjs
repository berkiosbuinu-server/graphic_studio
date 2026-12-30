import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { createPersistentStorage, createSqliteAdapter } from '../data-runtime-adapters.mjs';
import { stockageCommande, sqlCommande } from '../data-media-sql-commands.mjs';

 test('persistent storage survives adapter recreation', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-store-'));
  try {
    const first = await createPersistentStorage(root);
    await stockageCommande('stocker', 'brouillon', { note: 'Bonjour' }, first);
    const second = await createPersistentStorage(root);
    assert.deepEqual((await stockageCommande('charger', 'brouillon', undefined, second)).value, { note: 'Bonjour' });
    await stockageCommande('oublier', 'brouillon', undefined, second);
    assert.equal((await stockageCommande('charger', 'brouillon', undefined, second)).value, null);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('real SQLite CRUD and parameterized query work on the persistent database', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-sqlite-'));
  let db;
  try {
    db = await createSqliteAdapter(root);
    db.exec('CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT NOT NULL, solde REAL NOT NULL DEFAULT 0)');
    await sqlCommande('sql-inserer', ['clients', { nom: "O'Reilly", solde: 12.5 }], db);
    const selected = await sqlCommande('sql-requete-parametree', ['SELECT nom, solde FROM clients WHERE nom = ?', ["O'Reilly"]], db);
    assert.deepEqual(selected.rows.map(r => ({ nom: r.nom, solde: r.solde })), [{ nom: "O'Reilly", solde: 12.5 }]);
    await sqlCommande('sql-mettre-a-jour', ['clients', { solde: 20 }, { nom: "O'Reilly" }], db);
    assert.equal((await sqlCommande('sql-lire', ['clients', { nom: "O'Reilly" }], db)).rows[0].solde, 20);
    await sqlCommande('sql-supprimer', ['clients', { nom: "O'Reilly" }], db);
    assert.equal((await sqlCommande('sql-lire', ['clients', {}], db)).rows.length, 0);
  } finally { try { db?.close(); } catch {} await rm(root, { recursive: true, force: true }); }
});

test('real SQLite transaction rolls back all statements after failure', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'berkios-tx-'));
  let db;
  try {
    db = await createSqliteAdapter(root);
    db.exec('CREATE TABLE ledger (amount INTEGER NOT NULL)');
    await assert.rejects(() => sqlCommande('sql-transaction', [[{ sql: 'INSERT INTO ledger(amount) VALUES (?)', params: [10] }, { sql: 'INSERT INTO table_missing(amount) VALUES (?)', params: [20] }]], db));
    assert.equal((await sqlCommande('sql-requete-parametree', ['SELECT COUNT(*) AS n FROM ledger', []], db)).rows[0].n, 0);
  } finally { try { db?.close(); } catch {} await rm(root, { recursive: true, force: true }); }
});
