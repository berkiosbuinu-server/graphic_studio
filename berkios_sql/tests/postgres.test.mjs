import test from "node:test";
import assert from "node:assert/strict";
import { execute } from "../src/postgres.mjs";

class FakeClient {
  static instances = [];
  constructor(config) { this.config = config; this.queries = []; FakeClient.instances.push(this); }
  async connect() {}
  async end() {}
  async query(sql, params) { this.queries.push({ sql, params }); return { rowCount: 0, rows: [] }; }
}

test("exécute une transaction sur une seule connexion PostgreSQL", async () => {
  FakeClient.instances = [];
  const result = await execute(`
    BEGIN TRANSACTION;
    CREATE TABLE clients DANS app (id SERIAL PRIMARY KEY);
    INSERT INTO clients DANS app (id) VALUES (1);
    COMMIT;
  `, { Client: FakeClient });
  assert.equal(result.length, 4);
  assert.equal(FakeClient.instances.length, 1);
  assert.equal(FakeClient.instances[0].config.database, "app");
  assert.deepEqual(FakeClient.instances[0].queries.map(q => q.sql), [
    "BEGIN",
    'CREATE TABLE "clients" ("id" SERIAL PRIMARY KEY)',
    'INSERT INTO "clients" ("id") VALUES (1)',
    "COMMIT",
  ]);
});

test("annule une transaction si une commande échoue", async () => {
  class FailingClient extends FakeClient {
    async query(sql, params) {
      this.queries.push({ sql, params });
      if (sql.startsWith("CREATE TABLE")) throw new Error("DDL refusé");
      return { rowCount: 0, rows: [] };
    }
  }
  FakeClient.instances = [];
  await assert.rejects(execute(`
    BEGIN;
    CREATE TABLE clients DANS app (id INTEGER);
    COMMIT;
  `, { Client: FailingClient }), /DDL refusé/);
  assert.ok(FakeClient.instances[0].queries.some(q => q.sql === "ROLLBACK"));
});
