import test from "node:test";
import assert from "node:assert/strict";
import { validateBerkiosDataSchema } from "../berkios-data-engine.mjs";

test("valide les tables et relations du concepteur BERKIOS", () => {
  const schema = validateBerkiosDataSchema([
    { name: "clients", columns: [{ name: "id", type: "AUTOENTIER", primary: true }, { name: "nom", type: "TEXTE", required: true }] },
    { name: "commandes", columns: [{ name: "id", type: "AUTOENTIER", primary: true }, { name: "client_id", type: "ENTIER" }] },
  ], [{ fromTable: "commandes", fromColumn: "client_id", toTable: "clients", toColumn: "id", onDelete: "CASCADE" }]);
  assert.equal(schema[1].foreignKeys[0].toTable, "clients");
  assert.equal(schema[1].foreignKeys[0].onDelete, "CASCADE");
});

test("refuse les identifiants et types dangereux", () => {
  assert.throws(() => validateBerkiosDataSchema([{ name: "clients; DROP TABLE users", columns: [{ name: "id", type: "AUTOENTIER", primary: true }] }]), /Nom de table invalide/);
  assert.throws(() => validateBerkiosDataSchema([{ name: "clients", columns: [{ name: "nom", type: "TEXT; DROP TABLE" }] }]), /Type de colonne non autorisé/);
});

test("refuse les relations vers des colonnes absentes", () => {
  assert.throws(() => validateBerkiosDataSchema([
    { name: "clients", columns: [{ name: "id", type: "AUTOENTIER", primary: true }] },
    { name: "commandes", columns: [{ name: "client_id", type: "ENTIER" }] },
  ], [{ fromTable: "commandes", fromColumn: "absente", toTable: "clients", toColumn: "id" }]), /colonne absente/);
});


test("CRUD SQLite utilise des paramètres et interdit les suppressions sans condition", async () => {
  const { createBerkiosDataEngine } = await import("../berkios-data-engine.mjs");
  const calls = [];
  class FauxSQLite {
    exec(sql) { calls.push({ kind: "exec", sql }); }
    prepare(sql) {
      return {
        run(...params) { calls.push({ kind: "run", sql, params }); return { changes: 1, lastInsertRowid: 7 }; },
        all(...params) { calls.push({ kind: "all", sql, params }); return sql.includes("last_insert_rowid") ? [{ id: 7, nom: "Ada" }] : [{ id: 7, nom: "Ada" }]; },
      };
    }
    close() {}
  }
  const db = createBerkiosDataEngine({ root: "/tmp/berkios-data-test", scope: "test-user", projectId: "projet-test", engine: "sqlite", sqliteFactory: FauxSQLite });
  await db.synchronize([{ name: "clients", columns: [{ name: "id", type: "AUTOENTIER", primary: true }, { name: "nom", type: "TEXTE", required: true }] }]);
  const created = await db.create("clients", { nom: "Ada'; DROP TABLE clients;--" });
  assert.equal(created.row.id, 7);
  assert.equal(calls.some(call => call.sql?.includes("DROP TABLE")), false);
  assert.ok(calls.some(call => call.sql?.startsWith("INSERT INTO") && call.params?.[0] === "Ada'; DROP TABLE clients;--"));
  const updated = await db.update("clients", { nom: "Grace" }, { id: 7 });
  assert.equal(updated.changes, 1);
  const read = await db.read("clients", { id: 7 }, 10);
  assert.equal(read.rows[0].id, 7);
  await assert.rejects(() => db.delete("clients", {}), /condition est obligatoire/);
  const deleted = await db.delete("clients", { id: 7 });
  assert.equal(deleted.changes, 1);
  await db.close();
});
