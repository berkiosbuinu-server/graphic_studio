import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { generateFlutterProject } from "../generator.mjs";
import { buildDartSchema } from "../dart-schema.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const require = createRequire(import.meta.url);
const { BerkiosDatabase } = require("../../data-core/src/index.cjs");

const project = {
  schemaVersion: "1.2", mode: "standalone", name: "Boutique", targets: ["android"],
  widgets: [{ id: "t", type: "label", name: "t", text: "x", x: 0, y: 0, width: 100, height: 30, visible: true }],
  dataModels: [
    { id: "m_c", name: "Clients", persistence: "sqlite", fields: [
      { name: "id", type: "AUTONUMBER" }, { name: "Nom", type: "TEXT", required: true, check: "length(Nom) >= 2" },
      { name: "Statut", type: "DROPDOWN", options: ["nouveau", "l'ancien"], defaultValue: "nouveau" }, { name: "Solde", type: "CURRENCY", minValue: 0, maxValue: 1000 }] },
    { id: "m_o", name: "Commandes", persistence: "sqlite", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "client_id", type: "INTEGER", required: true }, { name: "Total", type: "DECIMAL" }] },
    { id: "m_mem", name: "Brouillons", persistence: "memory", fields: [{ name: "Texte", type: "TEXT" }] },
  ],
  dataRelations: [{ id: "r1", name: "Clients_Commandes", parentModelId: "m_c", parentField: "id", childModelId: "m_o", childField: "client_id", enforceIntegrity: true, cascadeUpdate: true, cascadeDelete: false }],
};

/** Rejoue en JavaScript, instruction pour instruction, ce que fait _ensureSchema (Dart) avec le schéma embarqué. */
function rebuildTable(db, m, info, source, claimed, warnings) {
  const q = (n) => `"${n}"`, tmp = `${m.table}__rebuild`, parts = m.parts, tech = parts.tech;
  const orphans = info.filter((c) => !c.name.startsWith("_") && !claimed.has(c.name));
  const defs = [parts.head], into = [q(tech.id)], from = [q(tech.id)];
  for (const c of parts.columns) { defs.push(source.has(c.column) ? c.full : c.relaxed); if (source.has(c.column)) { into.push(q(c.column)); from.push(q(source.get(c.column))); } }
  for (const o of orphans) { defs.push(`${q(o.name)} ${o.type}`.trim()); into.push(q(o.name)); from.push(q(o.name)); }
  defs.push(...parts.tail);
  into.push(q(tech.createdAt), q(tech.updatedAt)); from.push(q(tech.createdAt), q(tech.updatedAt));
  db.exec("SAVEPOINT berkios_rebuild");
  try {
    db.exec(`DROP TABLE IF EXISTS ${q(tmp)}`);
    db.exec(`CREATE TABLE ${q(tmp)} (${defs.join(", ")})`);
    db.exec(`INSERT INTO ${q(tmp)} (${into.join(", ")}) SELECT ${from.join(", ")} FROM ${q(m.table)}`);
    db.exec(`DROP TABLE ${q(m.table)}`);
    db.exec(`ALTER TABLE ${q(tmp)} RENAME TO ${q(m.table)}`);
    if (db.prepare(`PRAGMA foreign_key_check(${q(m.table)})`).all().length) throw new Error("fk");
    db.exec("RELEASE berkios_rebuild");
    return true;
  } catch (e) {
    db.exec("ROLLBACK TO berkios_rebuild"); db.exec("RELEASE berkios_rebuild");
    warnings.push(`rebuild-refused:${m.table}`);
    return false;
  }
}
function ensureSchema(db, schema) {
  const warnings = [], created = [], rebuilt = [];
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec("BEGIN");
  for (const m of schema.models) {
    const found = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(m.table);
    if (!found) { db.exec(m.create); created.push(m.table); }
    else {
      const ddl = found.sql;
      const info = db.prepare(`PRAGMA table_info("${m.table}")`).all();
      const have = new Set(info.map((c) => c.name));
      const source = new Map(), claimed = new Set();
      for (const c of m.columns) if (have.has(c.column)) { source.set(c.column, c.column); claimed.add(c.column); }
      for (const c of m.columns) {
        if (source.has(c.column)) continue;
        for (const old of c.renamedFrom || []) if (have.has(old) && !claimed.has(old)) { source.set(c.column, old); claimed.add(old); break; }
      }
      const renamed = m.columns.filter((c) => source.has(c.column) && source.get(c.column) !== c.column);
      const missing = m.columns.filter((c) => c.check && source.has(c.column) && !ddl.includes(`"${c.check}"`));
      const wanted = new Set(m.columns.filter((c) => c.check).map((c) => c.check));
      const stale = [...ddl.matchAll(/CONSTRAINT "(ck_[^"]+)"/g)].map((x) => x[1]).filter((n) => !wanted.has(n));
      const missingFks = m.foreignKeys.filter((f) => !ddl.includes(`REFERENCES "${f.parent}"("${f.parentColumn}")`));
      let ok = false;
      if (renamed.length || missing.length || stale.length || missingFks.length) { ok = rebuildTable(db, m, info, source, claimed, warnings); if (ok) rebuilt.push(m.table); }
      if (!ok) {
        for (const c of m.columns) if (!have.has(c.column)) db.exec(c.add);
        for (const c of missing) warnings.push(`${m.table}.${c.field}`);
      }
    }
    for (const ix of m.indexes) db.exec(ix);
  }
  db.exec("COMMIT");
  db.exec("PRAGMA foreign_keys = ON");
  return { warnings, created, rebuilt };
}

test("le schéma embarqué : une table typée par modèle « sqlite », avec CHECK, clé étrangère et index", () => {
  const schema = buildDartSchema(project);
  assert.deepEqual(schema.models.map((m) => m.table), ["clients", "commandes"], "le modèle en mémoire n'a pas de table");
  const clients = schema.models[0], commandes = schema.models[1];
  assert.match(clients.create, /CONSTRAINT "ck_clients_nom" CHECK \(\(length \( "nom" \) >= 2\)\)/);
  assert.match(clients.create, /CONSTRAINT "ck_clients_statut" CHECK \("statut" IN \('nouveau', 'l''ancien'\)\)/);
  assert.match(clients.create, /CONSTRAINT "ck_clients_solde" CHECK \("solde" >= 0 AND "solde" <= 1000\)/);
  assert.match(commandes.create, /FOREIGN KEY \("client_id"\) REFERENCES "clients"\("id"\) ON UPDATE CASCADE ON DELETE RESTRICT/);
  assert.ok(clients.indexes.some((s) => /UNIQUE INDEX .*ux_clients_id/.test(s)));
  assert.deepEqual(buildDartSchema({ dataModels: [] }).models, []);
});

test("même DDL que data-core : la base créée par l'application Dart est identique à celle du desktop", () => {
  const schema = buildDartSchema(project);
  const app = new DatabaseSync(":memory:");
  ensureSchema(app, schema);
  const core = new BerkiosDatabase(":memory:");
  core.syncSchema({ models: project.dataModels.filter((m) => m.persistence === "sqlite"), relations: project.dataRelations });
  const ddl = (db) => db.prepare("SELECT name, sql FROM sqlite_master WHERE name IN ('clients','commandes') OR name LIKE 'ux\\_%' ESCAPE '\\' OR name LIKE 'ix\\_%' ESCAPE '\\' ORDER BY name").all();
  assert.deepEqual(ddl(app), ddl(core.db));
});

test("démarrage répété : sans effet ; migration additive : colonne et CHECK ajoutés, données conservées, avertissement pour un CHECK impossible", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const v1 = { ...project, dataModels: [{ id: "m_c", name: "Clients", persistence: "sqlite", fields: [{ name: "Nom", type: "TEXT" }] }], dataRelations: [] };
  assert.deepEqual(ensureSchema(db, buildDartSchema(v1)).created, ["clients"]);
  db.prepare("INSERT INTO clients (_id, nom, _created_at, _updated_at) VALUES ('a', 'X', 't', 't')").run();
  assert.deepEqual(ensureSchema(db, buildDartSchema(v1)).created, [], "deuxième démarrage : rien à faire");
  const v2 = { ...v1, dataModels: [{ id: "m_c", name: "Clients", persistence: "sqlite", fields: [{ name: "Nom", type: "TEXT", check: "length(Nom) >= 2" }, { name: "Statut", type: "TEXT", options: ["ok", "ko"] }] }] };
  const { warnings } = ensureSchema(db, buildDartSchema(v2));
  assert.deepEqual(warnings, ["rebuild-refused:clients", "clients.Nom"], "la ligne « X » viole le CHECK : reconstruction annulée et signalée");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM clients").get().n, 1, "aucune donnée perdue");
  assert.throws(() => db.prepare("INSERT INTO clients (_id, nom, statut, _created_at, _updated_at) VALUES ('b', 'Xy', 'pas ok', 't', 't')").run(), /CHECK constraint failed: ck_clients_statut/);
  db.prepare("INSERT INTO clients (_id, nom, statut, _created_at, _updated_at) VALUES ('c', 'Xy', 'ok', 't', 't')").run();
});

test("lutte : CHECK et clé étrangère ajoutés par reconstruction, champ renommé repris, colonne orpheline gardée", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const v1 = { ...project, dataRelations: [], dataModels: [
    { id: "m_c", name: "Clients", persistence: "sqlite", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "Nom", type: "TEXT" }, { name: "Tel", type: "TEXT" }, { name: "Vieux", type: "TEXT" }] },
    { id: "m_o", name: "Commandes", persistence: "sqlite", fields: [{ name: "client_id", type: "INTEGER" }] }] };
  ensureSchema(db, buildDartSchema(v1));
  db.prepare("INSERT INTO clients (_id, id, nom, tel, vieux, _created_at, _updated_at) VALUES ('a', 1, 'Awa', '0102', 'garde', 't', 't')").run();
  db.prepare("INSERT INTO commandes (_id, client_id, _created_at, _updated_at) VALUES ('o', 1, 't', 't')").run();
  const v2 = { ...project, dataModels: [
    { id: "m_c", name: "Clients", persistence: "sqlite", fields: [{ name: "id", type: "AUTONUMBER" }, { name: "Nom", type: "TEXT", check: "length(Nom) >= 2" }, { name: "Telephone", type: "TEXT", renamedFrom: ["Tel"] }] },
    v1.dataModels[1]] };
  const r = ensureSchema(db, buildDartSchema(v2));
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.rebuilt.sort(), ["clients", "commandes"]);
  const row = db.prepare("SELECT nom, telephone, vieux FROM clients").get();
  assert.deepEqual({ ...row }, { nom: "Awa", telephone: "0102", vieux: "garde" });
  assert.throws(() => db.prepare("INSERT INTO clients (_id, id, nom, _created_at, _updated_at) VALUES ('b', 2, 'X', 't', 't')").run(), /CHECK constraint failed: ck_clients_nom/);
  assert.throws(() => db.prepare("INSERT INTO commandes (_id, client_id, _created_at, _updated_at) VALUES ('p', 99, 't', 't')").run(), /FOREIGN KEY/);
  assert.equal(ensureSchema(db, buildDartSchema(v2)).rebuilt.length, 0, "idempotent");
});

test("application exportée : tables typées au démarrage, CRUD sur la vraie table, repli générique sans modèle", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-typed-"));
  try {
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.deepEqual(checkDartStructure(dart), { ok: true });
    for (const needle of ["Future<void> _ensureSchema(Database db)", "onConfigure: (db) async { await db.execute('PRAGMA foreign_keys = ON'); }", "onOpen: (db) async {",
      "Future<String> _insertTyped(", "CHECK constraint failed", "Future<String> _createRecordGeneric("]) assert.ok(dart.includes(needle), needle);
    assert.match(dart, /final m = _schemaModel\(modelId\);\n    if \(m == null\) return _createRecord/);
    const literal = /const String _berkiosProjectJson = ("(?:[^"\\]|\\.)*");/.exec(dart)[1];
    const config = JSON.parse(JSON.parse(literal));
    assert.deepEqual(config.dataSchema, buildDartSchema(project));
    const dir2 = await mkdtemp(path.join(os.tmpdir(), "berkios-typed2-"));
    try {
      await generateFlutterProject({ ...project, dataModels: [], dataRelations: [] }, dir2);
      const plain = JSON.parse(JSON.parse(/const String _berkiosProjectJson = ("(?:[^"\\]|\\.)*");/.exec(await readFile(path.join(dir2, "lib", "main.dart"), "utf8"))[1]));
      assert.deepEqual(plain.dataSchema.models, []);
    } finally { await rm(dir2, { recursive: true, force: true }); }
  } finally { await rm(dir, { recursive: true, force: true }); }
});
