"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { BerkiosDatabase, generateSchemaSql, translateCheckExpression, BerkiosDataError } = require("../src/index.cjs");

const models = [{ id: "m1", name: "Produits", fields: [
  { name: "id", type: "AUTONUMBER" },
  { name: "Code", type: "TEXT", required: true, check: "length(Code) = 4" },
  { name: "Statut", type: "TEXT", options: ["actif", "archivé", "l'ancien"] },
  { name: "Remise", type: "PERCENTAGE", minValue: 0, maxValue: 100 },
  { name: "Prix", type: "DECIMAL", check: "Prix >= 0 AND (Remise IS NULL OR Remise <= Prix)" },
  { name: "Niveau", type: "INTEGER", options: ["1", "2", "3"] },
] }];

test("le DDL porte des CHECK nommés : liste de valeurs, bornes, expression (SQLite et PostgreSQL)", () => {
  const { sql, warnings } = generateSchemaSql(models, [], { dialect: "sqlite" });
  assert.deepEqual(warnings, []);
  assert.match(sql, /"code" TEXT NOT NULL CONSTRAINT "ck_produits_code" CHECK \(\(length \( "code" \) = 4\)\)/);
  assert.match(sql, /CONSTRAINT "ck_produits_statut" CHECK \("statut" IN \('actif', 'archivé', 'l''ancien'\)\)/);
  assert.match(sql, /CONSTRAINT "ck_produits_remise" CHECK \("remise" >= 0 AND "remise" <= 100\)/);
  assert.match(sql, /CONSTRAINT "ck_produits_prix" CHECK \(\("prix" >= 0 AND \( "remise" IS NULL OR "remise" <= "prix" \)\)\)/);
  assert.match(sql, /CONSTRAINT "ck_produits_niveau" CHECK \("niveau" IN \(1, 2, 3\)\)/);
  assert.match(generateSchemaSql(models, [], { dialect: "postgres" }).sql, /CONSTRAINT "ck_produits_remise" CHECK/);
});

test("expression CHECK : seuls champs, nombres, textes et opérateurs sont traduits (aucune injection)", () => {
  const resolve = (w) => ({ a: "a", b: "b" })[w.toLowerCase()];
  assert.equal(translateCheckExpression("a ET b <> 'x''y'", resolve), `"a" AND "b" <> 'x''y'`);
  for (const bad of ["a; DROP TABLE t", "a = 1 -- fin", "(SELECT 1)", "load_extension('x')", "a = 1)", "(a = 1", "zz = 1", "a = 'ouvert", ""]) {
    assert.throws(() => translateCheckExpression(bad, resolve), Error, bad);
  }
  const { warnings } = generateSchemaSql([{ id: "m", name: "T", fields: [{ name: "x", type: "TEXT", check: "x = 1; DROP TABLE t" }] }], []);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /CHECK ignorée/);
});

test("la base refuse les valeurs hors contrat et le dit en français", () => {
  const db = new BerkiosDatabase(":memory:");
  db.syncSchema({ models });
  const ok = db.create("m1", { Code: "ABCD", Statut: "actif", Remise: 10, Prix: 20, Niveau: 2 });
  assert.equal(ok.values.Code, "ABCD");
  const refus = (values, re) => assert.throws(() => db.create("m1", { Code: "ABCD", ...values }), (e) => e instanceof BerkiosDataError && e.code === "VALIDATION" && re.test(e.message));
  refus({ Statut: "inconnu" }, /Statut/);
  refus({ Remise: 120 }, /Remise/);
  refus({ Niveau: 9 }, /Niveau/);
  assert.throws(() => db.create("m1", { Code: "ABC" }), (e) => e instanceof BerkiosDataError && /Code/.test(e.message));
  // Contrainte portée par SQLite seule (expression) : message CHECK relié au champ.
  assert.throws(() => db.create("m1", { Code: "ABCD", Prix: -5 }), (e) => e instanceof BerkiosDataError && e.code === "VALIDATION" && /Prix/.test(e.message));
  // Directement en SQL (contournement de l'application) : la contrainte tient encore.
  assert.throws(() => db.db.prepare(`INSERT INTO "produits" ("_id","code","statut","_created_at","_updated_at") VALUES ('z','ABCD','nimporte','t','t')`).run(), /CHECK constraint failed/);
  db.close();
});

test("migration : une ligne existante qui viole le nouveau CHECK annule la reconstruction, données intactes", () => {
  const db = new BerkiosDatabase(":memory:");
  const v1 = [{ id: "m1", name: "Produits", fields: [{ name: "Code", type: "TEXT" }, { name: "Stock", type: "INTEGER" }] }];
  db.syncSchema({ models: v1 });
  db.create("m1", { Code: "ABC", Stock: 5 });
  const v2 = [{ id: "m1", name: "Produits", fields: [{ name: "Code", type: "TEXT", check: "length(Code) = 4" }, { name: "Stock", type: "INTEGER", minValue: 0 }, { name: "Etat", type: "TEXT", options: ["ok", "ko"] }] }];
  const report = db.syncSchema({ models: v2 });
  assert.deepEqual(report.altered, [{ table: "produits", added: ["etat"] }]);
  assert.ok(report.warnings.some((w) => /reconstruction annulée, données intactes/.test(w)));
  assert.equal(report.rebuilt.length, 0);
  assert.throws(() => db.create("m1", { Code: "ABCD", Etat: "autre" }), /Etat|valeurs/);
  assert.equal(db.count("m1"), 1, "l'ancienne ligne est conservée");
  db.close();
});

const rowsOf = (db, sql) => db.db.prepare(sql).all();

test("lutte 1 : un CHECK est ajouté à une colonne existante par reconstruction de table, données conservées", () => {
  const db = new BerkiosDatabase(":memory:");
  db.syncSchema({ models: [{ id: "m1", name: "Produits", fields: [{ name: "Code", type: "TEXT" }, { name: "Stock", type: "INTEGER" }] }] });
  db.create("m1", { Code: "ABCD", Stock: 5 });
  db.db.exec("CREATE TABLE sans_rapport (x)");
  const report = db.syncSchema({ models: [{ id: "m1", name: "Produits", fields: [{ name: "Code", type: "TEXT", check: "length(Code) = 4" }, { name: "Stock", type: "INTEGER", minValue: 0 }] }] });
  assert.equal(report.rebuilt.length, 1);
  assert.equal(report.warnings.filter((w) => /CHECK/.test(w)).length, 0);
  assert.equal(db.count("m1"), 1);
  assert.throws(() => db.create("m1", { Code: "ABC", Stock: 1 }), /Code|contrainte|CHECK/);
  assert.throws(() => db.db.prepare("INSERT INTO produits(_id, code, stock, _created_at, _updated_at) VALUES('z','ABCDE',1,'a','b')").run(), /CHECK/);
  assert.equal(Number(db.db.prepare("PRAGMA foreign_keys").get().foreign_keys), 1, "clés étrangères réactivées");
  // Idempotent : un second passage ne reconstruit plus rien.
  assert.equal(db.syncSchema({ models: [{ id: "m1", name: "Produits", fields: [{ name: "Code", type: "TEXT", check: "length(Code) = 4" }, { name: "Stock", type: "INTEGER", minValue: 0 }] }] }).rebuilt.length, 0);
  db.close();
});

test("lutte 2 : renamedFrom renomme la colonne en gardant les données au lieu de créer une colonne orpheline", () => {
  const db = new BerkiosDatabase(":memory:");
  db.syncSchema({ models: [{ id: "m1", name: "Clients", fields: [{ name: "Nom", type: "TEXT" }, { name: "Tel", type: "TEXT" }] }] });
  db.create("m1", { Nom: "Awa", Tel: "0102" });
  const v2 = [{ id: "m1", name: "Clients", fields: [{ name: "Nom", type: "TEXT" }, { name: "Telephone", type: "TEXT", renamedFrom: ["Tel"] }] }];
  const report = db.syncSchema({ models: v2 });
  assert.deepEqual(report.renamedColumns, [{ table: "clients", from: "tel", to: "telephone" }]);
  assert.deepEqual(report.orphanColumns, []);
  assert.equal(rowsOf(db, "SELECT telephone FROM clients")[0].telephone, "0102");
  assert.equal(rowsOf(db, "PRAGMA table_info(clients)").some((c) => c.name === "tel"), false);
  // Sans renamedFrom, l'ancienne colonne reste conservée comme orpheline (aucune donnée perdue).
  const db2 = new BerkiosDatabase(":memory:");
  db2.syncSchema({ models: [{ id: "m1", name: "Clients", fields: [{ name: "Tel", type: "TEXT" }] }] });
  const r2 = db2.syncSchema({ models: [{ id: "m1", name: "Clients", fields: [{ name: "Telephone", type: "TEXT" }] }] });
  assert.deepEqual(r2.orphanColumns, [{ table: "clients", column: "tel" }]);
  db.close(); db2.close();
});

test("lutte 1 : une clé étrangère est ajoutée à une table existante, les colonnes orphelines sont conservées", () => {
  const db = new BerkiosDatabase(":memory:");
  const parent = { id: "p", name: "Clients", fields: [{ name: "id", type: "AUTONUMBER" }] };
  const child = { id: "c", name: "Commandes", fields: [{ name: "client_id", type: "INTEGER" }, { name: "Ancien", type: "TEXT" }] };
  db.syncSchema({ models: [parent, child] });
  db.create("p", {});
  const pid = Number(db.db.prepare("SELECT id FROM clients").get().id);
  db.create("c", { client_id: pid, Ancien: "garde" });
  const child2 = { id: "c", name: "Commandes", fields: [{ name: "client_id", type: "INTEGER" }] };
  const rel = [{ id: "r", name: "R", parentModelId: "p", parentField: "id", childModelId: "c", childField: "client_id", enforceIntegrity: true }];
  const report = db.syncSchema({ models: [parent, child2], relations: rel });
  assert.equal(report.rebuilt.length, 1, JSON.stringify(report));
  assert.match(rowsOf(db, "SELECT sql FROM sqlite_master WHERE name='commandes'")[0].sql, /FOREIGN KEY/);
  assert.equal(rowsOf(db, "SELECT ancien FROM commandes")[0].ancien, "garde");
  db.close();
});
