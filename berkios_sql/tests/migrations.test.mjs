import test from "node:test";
import assert from "node:assert/strict";
import { applyMigration, migrationChecksum } from "../src/migrations.mjs";

class FakeClient {
  static instances = [];
  constructor(config) { this.config = config; this.queries = []; FakeClient.instances.push(this); }
  async connect() {}
  async end() {}
  async query(sql, params) {
    this.queries.push({ sql, params });
    if (sql.includes('SELECT "checksum"')) return { rowCount: 0, rows: [] };
    return { rowCount: 0, rows: [] };
  }
}

test("checksum de migration stable", () => {
  assert.equal(migrationChecksum("CREATE TABLE a (id INTEGER);"), migrationChecksum("CREATE TABLE a (id INTEGER);"));
  assert.notEqual(migrationChecksum("CREATE TABLE a (id INTEGER);"), migrationChecksum("CREATE TABLE b (id INTEGER);"));
});

test("applique une migration dans une transaction", async () => {
  FakeClient.instances = [];
  const result = await applyMigration({
    id: "0001_create_clients",
    source: "CREATE TABLE clients DANS app (id SERIAL PRIMARY KEY);",
    Client: FakeClient,
    connection: { host: "localhost" },
  });
  assert.equal(result.alreadyApplied, false);
  assert.equal(result.statements, 1);
  const client = FakeClient.instances[0];
  assert.equal(client.config.database, "app");
  assert.ok(client.queries.some(q => q.sql === "BEGIN"));
  assert.ok(client.queries.some(q => q.sql.startsWith("CREATE TABLE")));
  assert.ok(client.queries.some(q => q.sql === "COMMIT"));
});

test("refuse les commandes hors périmètre des migrations", async () => {
  await assert.rejects(
    applyMigration({ id: "unsafe", source: "CREATE DATABASE app;", Client: FakeClient }),
    /Objet interdit/
  );
});
