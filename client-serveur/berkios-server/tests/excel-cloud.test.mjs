import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { Orchestrator } from "../orchestrator.mjs";
import { createControlServer } from "../control-api.mjs";
import { ExcelCloudService, redact } from "../excel-cloud.mjs";
import { createMiniPool } from "../../../excel_engine/tests/cloud/helpers/mini-pg.mjs";
import { makeWorkbook, fakeXlsx, SCHOOL, SCHOOL_MAPPING, SCHOOL_RELATIONS } from "../../../excel_engine/tests/cloud/helpers/import-fixtures.mjs";

const PORT = Number(process.env.BERKIOS_TEST_PG_PORT || 54329);
const probe = createMiniPool({ port: PORT });
let pgUp = true;
try { const c = await probe.connect(); await c.query("SELECT 1"); c.release(); } catch { pgUp = false; }
await probe.end();
const pg = { skip: pgUp ? false : `PostgreSQL de test indisponible sur 127.0.0.1:${PORT}` };

const TOKEN = "t".repeat(32);
const xlsxBytes = (extra = "") => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(`classeur-${crypto.randomUUID()}${extra}`)]);
const xlsx = fakeXlsx(makeWorkbook(SCHOOL));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "bk-ec-"));
/** Pool « production » de test : un pool par travail, fermé en fin de travail, comme pgPoolFactory. */
const realPool = () => async () => { const p = createMiniPool({ port: PORT }); return { connect: () => p.connect(), query: async (s) => { const c = await p.connect(); try { return await c.query(s); } finally { c.release(); } }, end: () => p.end() }; };

async function boot({ createPool = async () => null, maxUploadBytes, dir = tmp(), sheets } = {}) {
  const orchestrator = new Orchestrator({ dataRoot: dir, domain: "apps.test", run: async () => ({ code: 0, stdout: "", stderr: "" }) });
  const excelCloud = new ExcelCloudService({ dataRoot: dir, createPool, xlsx: sheets ? fakeXlsx(makeWorkbook(sheets)) : xlsx, maxUploadBytes, batchSize: 2, secretHash: { ln: 10, r: 8, p: 1 } });
  const server = createControlServer({ orchestrator, adminToken: TOKEN, excelCloud, corsOrigins: ["https://studio.test"] });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/admin/v1/excel-cloud`;
  const call = async (method, p, { json, raw, token = TOKEN, headers = {} } = {}) => {
    const res = await fetch(base + p, { method, headers: { authorization: `Bearer ${token}`, ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(raw ? { "content-type": "application/octet-stream" } : {}), ...headers }, body: json !== undefined ? JSON.stringify(json) : raw });
    const text = await res.text(); let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: res.status, body, data: body?.data, res };
  };
  const close = async () => { await new Promise((r) => server.close(r)); await excelCloud.idle?.(); excelCloud.close(); orchestrator.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { call, close, excelCloud, dir };
}
async function prepared(h, extra = {}) {
  const up = await h.call("PUT", "/workbooks?name=" + encodeURIComponent("Gestion scolaire.xlsx"), { raw: xlsxBytes() });
  assert.equal(up.status, 201, JSON.stringify(up.body));
  const tenant = `t-${crypto.randomUUID().slice(0, 8)}`;
  const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant, mapping: SCHOOL_MAPPING, relations: SCHOOL_RELATIONS, ...extra } });
  return { up, made, tenant, id: made.data?.id };
}
async function waitFor(h, id, states, ms = 20000) {
  const t0 = Date.now();
  for (;;) { const r = await h.call("GET", `/imports/${id}`); if (states.includes(r.data.state)) return r.data; if (Date.now() - t0 > ms) throw new Error(`délai dépassé : ${r.data.state}`); await new Promise((r2) => setTimeout(r2, 40)); }
}

test("autorisation : toutes les routes Excel Cloud exigent le jeton ; désactivé = 404", async () => {
  const h = await boot();
  try {
    assert.equal((await h.call("GET", "/capabilities", { token: "x".repeat(32) })).status, 401);
    assert.equal((await h.call("PUT", "/workbooks?name=a.xlsx", { raw: xlsxBytes(), token: "x".repeat(32) })).status, 401);
    assert.equal((await h.call("GET", "/capabilities")).status, 200);
  } finally { await h.close(); }
  const dir = tmp(); const o = new Orchestrator({ dataRoot: dir, domain: "apps.test", run: async () => ({ code: 0, stdout: "", stderr: "" }) });
  const s = createControlServer({ orchestrator: o, adminToken: TOKEN });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const res = await fetch(`http://127.0.0.1:${s.address().port}/admin/v1/excel-cloud/capabilities`, { headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(res.status, 404); await new Promise((r) => s.close(r)); o.close(); fs.rmSync(dir, { recursive: true, force: true });
});

test("téléversement : format, contenu, taille et nom sont contrôlés", async () => {
  const h = await boot({ maxUploadBytes: 1024 });
  try {
    assert.equal((await h.call("PUT", "/workbooks?name=a.exe", { raw: xlsxBytes() })).status, 415);
    assert.equal((await h.call("PUT", "/workbooks?name=a.xlsx", { raw: Buffer.from("<?php echo 1;") })).status, 415, "le contenu doit être un vrai classeur, pas seulement l'extension");
    assert.equal((await h.call("PUT", "/workbooks?name=a.xlsx", { raw: Buffer.alloc(0) })).status, 400);
    assert.equal((await h.call("PUT", "/workbooks?name=a.xlsx", { raw: Buffer.concat([xlsxBytes(), Buffer.alloc(2000)]) })).status, 413);
    const bad = await h.call("PUT", "/workbooks?name=a.xlsx", { json: {}, headers: {} });
    assert.equal(bad.status, 415, "Content-Type octet-stream obligatoire");
    const ok = await h.call("PUT", "/workbooks?name=" + encodeURIComponent("../../etc/Mon fichier;rm -rf.xlsx"), { raw: xlsxBytes() });
    assert.equal(ok.status, 201); assert.equal(ok.data.fileName, "Mon fichier_rm -rf.xlsx");
    assert.ok(fs.existsSync(path.join(h.dir, "excel-cloud", "workbooks", ok.data.workbookId, ok.data.fileName)), "rangé sous son nom nettoyé, sans sortir du dossier");
    const none = await h.call("POST", "/imports", { json: { workbookId: "a".repeat(64), tenant: "ecole-001" } });
    assert.equal(none.status, 404);
  } finally { await h.close(); }
});

test("préparation : analyse + plan renvoyés au Studio ; erreurs de mapping et d'entreprise en clair", async () => {
  const h = await boot();
  try {
    const { made, up } = await prepared(h);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const v = made.data;
    assert.equal(v.state, "prepared"); assert.equal(v.fileName, "Gestion scolaire.xlsx");
    assert.deepEqual(v.plan.tables.map((t) => t.table), ["classes", "eleves", "notes"]);
    assert.equal(v.plan.tables.find((t) => t.table === "eleves").primaryKey, "matricule");
    assert.ok(v.plan.tables.find((t) => t.table === "notes").generatedPrimaryKey);
    assert.match(v.plan.schema, /^bk_t_/);
    assert.ok(v.analysis.tables.length === 3 && v.analysis.readiness.status);
    assert.equal("statements" in v.plan, false, "le SQL brut n'est pas renvoyé");
    assert.equal((await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: "Mauvais Nom" } })).status, 422);
    const bad = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: "ecole-001", mapping: { sheet_2_eleves: { primaryKeyField: "inexistant" } } } });
    assert.equal(bad.status, 422); assert.match(bad.body.error.message, /Clé primaire inconnue/);
    assert.equal((await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: "ecole-001", mapping: { sheet_1_classes: { fields: { code: { type: "DROP TABLE" } } } } } })).status, 422, "type SQL non autorisé refusé");
    assert.equal((await h.call("GET", "/imports/zzz")).status, 404);
  } finally { await h.close(); }
});

test("simulation : aucun accès base ; rapport récapitulatif et Markdown ; modifier le mapping l'invalide", async () => {
  const h = await boot();   // aucune base configurée : la simulation doit marcher quand même
  try {
    const { id } = await prepared(h);
    const dry = await h.call("POST", `/imports/${id}/dry-run`);
    assert.equal(dry.status, 200, JSON.stringify(dry.body));
    assert.equal(dry.data.state, "dry_run"); assert.equal(dry.data.dryRun.status, "dry_run");
    assert.ok(dry.data.dryRun.summary.rowsRejected > 0 && dry.data.dryRun.summary.rowsValid > 0);
    assert.ok(Object.keys(dry.data.dryRun.summary.rejectionsByCode).length > 0);
    const md = await h.call("GET", `/imports/${id}/report?kind=dry-run&format=md`);
    assert.equal(md.status, 200); assert.match(md.body, /Rapport d'importation/);
    const full = await h.call("GET", `/imports/${id}/report?kind=dry-run`);
    assert.equal(full.data.format, "berkios-excel-cloud-import-report");
    const upd = await h.call("PUT", `/imports/${id}`, { json: { orphanPolicy: "warn" } });
    assert.equal(upd.data.state, "prepared"); assert.equal(upd.data.dryRun, null, "toute modification invalide la simulation");
    assert.equal((await h.call("PUT", `/imports/${id}`, { json: { orphanPolicy: "x" } })).status, 422);
    const start = await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    assert.equal(start.status, 409, "importation refusée sans simulation à jour"); assert.match(start.body.error.message, /simulation/);
  } finally { await h.close(); }
});

test("importation sans PostgreSQL configuré : refus clair, rien n'est démarré", async () => {
  const h = await boot();
  try {
    const { id } = await prepared(h);
    await h.call("POST", `/imports/${id}/dry-run`);
    assert.equal((await h.call("POST", `/imports/${id}/start`, { json: {} })).status, 400, "confirmation explicite obligatoire");
    const r = await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    assert.equal(r.status, 503); assert.match(r.body.error.message, /BERKIOS_EXCELCLOUD_DATABASE_URL/);
    assert.equal((await h.call("GET", `/imports/${id}`)).data.state, "dry_run");
    const caps = (await h.call("GET", "/capabilities")).data;
    assert.equal(caps.postgres.configured, false); assert.equal(caps.analyzer, true);
  } finally { await h.close(); }
});

test("l'adresse de PostgreSQL n'est jamais renvoyée au Studio", async () => {
  assert.equal(redact("connect ECONNREFUSED postgres://admin:S3cret@10.0.0.5:5432/db password=abc"), "connect ECONNREFUSED [adresse masquée] password=[masqué]");
  const h = await boot({ createPool: async () => { throw new Error("échec postgres://admin:S3cret@10.0.0.5/db"); } });
  try {
    const { id } = await prepared(h); await h.call("POST", `/imports/${id}/dry-run`);
    const r = await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    assert.equal(r.status, 503); assert.ok(!JSON.stringify(r.body).includes("S3cret") && !JSON.stringify(r.body).includes("10.0.0.5"));
    const caps = (await h.call("GET", "/capabilities")).data;
    assert.ok(!JSON.stringify(caps).includes("S3cret"));
  } finally { await h.close(); }
});

test("importation réelle dans PostgreSQL : provisionnement, lots, progression, rapport, relations", pg, async () => {
  const h = await boot({ createPool: realPool() });
  const verify = createMiniPool({ port: PORT });
  let schema;
  try {
    assert.equal((await h.call("GET", "/capabilities")).data.postgres.reachable, true);
    const { id, made } = await prepared(h); schema = made.data.plan.schema;
    await h.call("POST", `/imports/${id}/dry-run`);
    const start = await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    assert.equal(start.status, 202, JSON.stringify(start.body));
    assert.equal((await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } })).status, 409, "pas de second démarrage en parallèle");
    const done = await waitFor(h, id, ["completed", "failed", "interrupted"]);
    assert.equal(done.state, "completed", done.error);
    assert.equal(done.report.status, "completed");
    assert.ok(done.report.summary.rowsImported > 0 && done.report.summary.rowsImported === done.dryRun.summary.rowsValid, "l'import écrit exactement les lignes valides de la simulation");
    assert.ok(done.report.relations.foreignKeys.length >= 1);
    const c = await verify.connect();
    try {
      const n = (await c.query(`SELECT count(*)::int AS n FROM "${schema}"."eleves"`)).rows[0].n;
      assert.equal(n, done.report.tables.find((t) => t.table === "eleves").imported.total);
      assert.ok(n > 0);
    } finally { c.release(); }
    assert.equal((await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } })).status, 409, "une importation terminée ne se relance pas");
    assert.equal((await h.call("PUT", `/imports/${id}`, { json: { orphanPolicy: "warn" } })).status, 409);
    const final = await h.call("GET", `/imports/${id}/report?kind=final&format=md`);
    assert.match(final.body, /Terminée/);
    assert.equal((await h.call("DELETE", `/imports/${id}`)).data.databaseUntouched, true);
    const c2 = await verify.connect(); try { assert.ok((await c2.query(`SELECT count(*)::int AS n FROM "${schema}"."eleves"`)).rows[0].n > 0, "supprimer le suivi ne touche pas aux données"); } finally { c2.release(); }
  } finally {
    await h.close();
    if (schema) { const c = await verify.connect(); try { await c.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } finally { c.release(); } }
    await verify.end();
  }
});

test("redémarrage du serveur : une importation « en cours » devient « interrompue » et reste reprenable", async () => {
  const dir = tmp();
  const a = new ExcelCloudService({ dataRoot: dir, xlsx });
  const up = a.saveWorkbook(xlsxBytes(), "x.xlsx");
  const v = await a.create({ workbookId: up.workbookId, tenant: "ecole-001", mapping: SCHOOL_MAPPING });
  a.db.prepare("UPDATE imports SET state = 'running' WHERE id = ?").run(v.id); a.close();
  const b = new ExcelCloudService({ dataRoot: dir, xlsx });
  const after = b.get(v.id);
  assert.equal(after.state, "interrupted"); assert.match(after.error, /redémarré/);
  b.close(); fs.rmSync(dir, { recursive: true, force: true });
});

const USERS = { Utilisateurs: [["Identifiant", "Mot de passe", "Rôle"], ["U001", "Secret-Alpha-2026", "admin"], ["U002", "Secret-Beta-2026", "user"], ["U003", null, "user"]] };

test("champs sensibles : refusés par défaut, hachés ou ignorés au choix, classeur en clair supprimé après import", pg, async () => {
  const h = await boot({ createPool: realPool(), sheets: USERS });
  const verify = createMiniPool({ port: PORT });
  const { verifySecret } = await import("../../../excel_engine/src/cloud/secrets.mjs");
  let schema;
  try {
    const up = await h.call("PUT", "/workbooks?name=users.xlsx", { raw: xlsxBytes() });
    const tenant = `t-${crypto.randomUUID().slice(0, 8)}`;
    const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant, mapping: { sheet_1_utilisateurs: { primaryKeyField: "identifiant" } } } });
    assert.equal(made.status, 201, JSON.stringify(made.body)); const id = made.data.id; schema = made.data.plan.schema;
    const field = (d) => d.plan.tables[0].fields.find((f) => f.name === "mot_de_passe");
    assert.equal(field(made.data).sensitiveMode, "reject");
    let dry = await h.call("POST", `/imports/${id}/dry-run`);
    assert.equal(dry.data.dryRun.summary.rowsRejected, 2, "par défaut : valeurs sensibles rejetées");
    assert.equal((await h.call("PUT", `/imports/${id}`, { json: { mapping: { sheet_1_utilisateurs: { primaryKeyField: "identifiant", fields: { mot_de_passe: { sensitiveMode: "chiffrer" } } } } } })).status, 422);
    const upd = await h.call("PUT", `/imports/${id}`, { json: { mapping: { sheet_1_utilisateurs: { primaryKeyField: "identifiant", fields: { mot_de_passe: { sensitiveMode: "hash" } } } } } });
    assert.equal(upd.status, 200, JSON.stringify(upd.body)); assert.equal(field(upd.data).sensitiveMode, "hash");
    assert.equal(upd.data.dryRun, null, "changer le traitement invalide la simulation");
    dry = await h.call("POST", `/imports/${id}/dry-run`);
    assert.equal(dry.data.dryRun.summary.rowsRejected, 0); assert.equal(dry.data.dryRun.protectedFields.fields[0].valuesProtected, 2);
    assert.equal(dry.data.workbookPurged, false);
    assert.equal((await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } })).status, 202);
    const done = await waitFor(h, id, ["completed", "failed", "interrupted"]);
    assert.equal(done.state, "completed", done.error);
    assert.equal(done.workbookPurged, true, "le classeur contenant les mots de passe est supprimé du serveur");
    assert.equal(fs.readdirSync(path.join(h.dir, "excel-cloud", "workbooks")).length, 0);
    assert.equal((await h.call("POST", `/imports/${id}/dry-run`)).status, 409);
    const c = await verify.connect();
    try {
      const rows = (await c.query(`SELECT identifiant, mot_de_passe FROM "${schema}"."utilisateurs" ORDER BY identifiant`)).rows;
      assert.equal(rows.length, 3); assert.equal(await verifySecret("Secret-Alpha-2026", rows[0].mot_de_passe), true); assert.equal(rows[2].mot_de_passe, null);
    } finally { c.release(); }
    const everything = JSON.stringify(done) + JSON.stringify((await h.call("GET", `/imports/${id}/report?kind=final`)).body) + (await h.call("GET", `/imports/${id}/report?kind=final&format=md`)).body;
    assert.equal(/Secret-(Alpha|Beta)/.test(everything), false, "aucun secret dans les réponses du serveur");
    for (const f of fs.readdirSync(path.join(h.dir, "excel-cloud", "imports", id))) assert.equal(/Secret-(Alpha|Beta)/.test(fs.readFileSync(path.join(h.dir, "excel-cloud", "imports", id, f), "utf8")), false, `aucun secret dans ${f}`);
  } finally {
    await h.close();
    if (schema) { const c = await verify.connect(); try { await c.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } finally { c.release(); } }
    await verify.end();
  }
});

test("champs sensibles : supprimer le suivi d'une importation protégée supprime aussi le classeur en clair", async () => {
  const h = await boot({ sheets: USERS });
  try {
    const up = await h.call("PUT", "/workbooks?name=users.xlsx", { raw: xlsxBytes() });
    const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: "t-purge", mapping: { sheet_1_utilisateurs: { primaryKeyField: "identifiant", fields: { mot_de_passe: { sensitiveMode: "discard" } } } } } });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.equal(fs.readdirSync(path.join(h.dir, "excel-cloud", "workbooks")).length, 1);
    assert.equal((await h.call("DELETE", `/imports/${made.data.id}`)).status, 200);
    assert.equal(fs.readdirSync(path.join(h.dir, "excel-cloud", "workbooks")).length, 0);
  } finally { await h.close(); }
});

test("vérification d'un mot de passe haché : valide/non valide, sans fuite, verrou après échecs", pg, async () => {
  const h = await boot({ createPool: realPool(), sheets: USERS });
  const verify = createMiniPool({ port: PORT });
  let schema;
  try {
    const up = await h.call("PUT", "/workbooks?name=users.xlsx", { raw: xlsxBytes() });
    const mapping = { sheet_1_utilisateurs: { primaryKeyField: "identifiant", fields: { mot_de_passe: { sensitiveMode: "hash" } } } };
    const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: `t-${crypto.randomUUID().slice(0, 8)}`, mapping } });
    const id = made.data.id; schema = made.data.plan.schema;
    const V = (body, token) => h.call("POST", `/imports/${id}/verify-secret`, { json: body, token });
    const ok = { table: "utilisateurs", field: "mot_de_passe", key: "U001", secret: "Secret-Alpha-2026" };
    assert.equal((await V(ok)).status, 409, "avant la fin de l'importation");
    await h.call("POST", `/imports/${id}/dry-run`); await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    assert.equal((await waitFor(h, id, ["completed", "failed"])).state, "completed");
    assert.equal((await V(ok, "x".repeat(32))).status, 401, "jeton administrateur requis");
    const good = await V(ok); assert.equal(good.status, 200); assert.deepEqual(good.data, { valid: true });
    assert.deepEqual((await V({ ...ok, key: "U002", secret: "Secret-Beta-2026" })).data, { valid: true });
    assert.deepEqual((await V({ ...ok, key: "U002" })).data, { valid: false }, "mot de passe d'un autre utilisateur");
    assert.deepEqual((await V({ ...ok, key: "INCONNU" })).data, { valid: false }, "utilisateur inconnu : même réponse");
    assert.deepEqual((await V({ ...ok, key: "U003" })).data, { valid: false }, "utilisateur sans mot de passe");
    assert.equal(JSON.stringify(good.body).includes("scrypt"), false);
    for (const bad of [{ ...ok, field: "role" }, { ...ok, table: "nope" }, { ...ok, secret: "" }, { ...ok, secret: 5 }, { ...ok, key: undefined }, { ...ok, field: 'mot_de_passe"; DROP' }]) assert.equal((await V(bad)).status, 422, JSON.stringify(bad));
    // verrou : 5 échecs sur le même enregistrement (U002 en a déjà 1)
    for (let i = 0; i < 4; i++) assert.equal((await V({ ...ok, key: "U002", secret: `faux-${i}` })).status, 200);
    const locked = await V({ ...ok, key: "U002", secret: "Secret-Beta-2026" });
    assert.equal(locked.status, 429); assert.equal(locked.body.error.code, "RATE_LIMITED"); assert.ok(locked.body.error.retryAfter > 0);
    assert.deepEqual((await V(ok)).data, { valid: true }, "un autre enregistrement n'est pas verrouillé");
    // le verrou survit à un redémarrage : un nouveau service sur les mêmes données refuse toujours, sans même joindre PostgreSQL
    const reborn = new ExcelCloudService({ dataRoot: h.dir, createPool: async () => null, xlsx });
    try { await assert.rejects(() => reborn.verifySecret(id, { ...ok, key: "U002", secret: "Secret-Beta-2026" }), (e) => e.status === 429 && e.code === "RATE_LIMITED"); } finally { reborn.close(); }
  } finally {
    await h.close();
    if (schema) { const c = await verify.connect(); try { await c.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } finally { c.release(); } }
    await verify.end();
  }
});

test("vérification d'un mot de passe : refus clair sans PostgreSQL ou sur champ non haché", async () => {
  const h = await boot({ sheets: USERS });
  try {
    const up = await h.call("PUT", "/workbooks?name=users.xlsx", { raw: xlsxBytes() });
    const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: "t-verif", mapping: { sheet_1_utilisateurs: { primaryKeyField: "identifiant", fields: { mot_de_passe: { sensitiveMode: "hash" } } } } } });
    assert.equal((await h.call("POST", `/imports/${made.data.id}/verify-secret`, { json: { table: "utilisateurs", field: "mot_de_passe", key: "U001", secret: "x" } })).status, 409);
    assert.equal((await h.call("POST", "/imports/inconnu/verify-secret", { json: {} })).status, 404);
  } finally { await h.close(); }
});

test("vérification : une panne PostgreSQL n'est pas comptée comme un échec (pas de verrouillage injuste)", pg, async () => {
  const h = await boot({ createPool: realPool(), sheets: USERS });
  const verify = createMiniPool({ port: PORT });
  let schema;
  try {
    const up = await h.call("PUT", "/workbooks?name=users.xlsx", { raw: xlsxBytes() });
    const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: `t-${crypto.randomUUID().slice(0, 8)}`, mapping: { sheet_1_utilisateurs: { primaryKeyField: "identifiant", fields: { mot_de_passe: { sensitiveMode: "hash" } } } } } });
    const id = made.data.id; schema = made.data.plan.schema;
    await h.call("POST", `/imports/${id}/dry-run`); await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    await waitFor(h, id, ["completed"]);
    const down = new ExcelCloudService({ dataRoot: h.dir, createPool: async () => null, xlsx });
    try {
      for (let i = 0; i < 8; i++) await assert.rejects(() => down.verifySecret(id, { table: "utilisateurs", field: "mot_de_passe", key: "U001", secret: "x" }), (e) => e.status === 503);
    } finally { down.close(); }
    const r = await h.call("POST", `/imports/${id}/verify-secret`, { json: { table: "utilisateurs", field: "mot_de_passe", key: "U001", secret: "Secret-Alpha-2026" } });
    assert.deepEqual(r.data, { valid: true });
  } finally {
    await h.close();
    if (schema) { const c = await verify.connect(); try { await c.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } finally { c.release(); } }
    await verify.end();
  }
});

test("vérification sur une table sans clé Excel : colonne de recherche (by) obligatoire, unique, non protégée", pg, async () => {
  const sheets = { Comptes: [["Email", "Mot de passe", "Nom"], ["a@x.cd", "pw-A-2026", "Awa"], ["b@x.cd", "pw-B-2026", "Bob"], ["dup@x.cd", "pw-1", "D1"], ["dup@x.cd", "pw-2", "D2"]] };
  const h = await boot({ createPool: realPool(), sheets });
  const verify = createMiniPool({ port: PORT });
  let schema;
  try {
    const up = await h.call("PUT", "/workbooks?name=comptes.xlsx", { raw: xlsxBytes() });
    const made = await h.call("POST", "/imports", { json: { workbookId: up.data.workbookId, tenant: `t-${crypto.randomUUID().slice(0, 8)}`, mapping: { sheet_1_comptes: { fields: { mot_de_passe: { sensitiveMode: "hash" } } } } } });
    assert.equal(made.status, 201, JSON.stringify(made.body)); const id = made.data.id; schema = made.data.plan.schema;
    assert.equal(made.data.plan.tables[0].generatedPrimaryKey, true, "table à clé générée");
    await h.call("POST", `/imports/${id}/dry-run`); await h.call("POST", `/imports/${id}/start`, { json: { confirm: true } });
    assert.equal((await waitFor(h, id, ["completed", "failed"])).state, "completed");
    const V = (body) => h.call("POST", `/imports/${id}/verify-secret`, { json: { table: "comptes", field: "mot_de_passe", secret: "pw-A-2026", ...body } });
    const noBy = await V({ key: "a@x.cd" }); assert.equal(noBy.status, 422); assert.match(noBy.body.error.message, /by/);
    assert.deepEqual((await V({ key: "a@x.cd", by: "email" })).data, { valid: true });
    assert.deepEqual((await V({ key: "a@x.cd", by: "email", secret: "faux" })).data, { valid: false });
    assert.deepEqual((await V({ key: "inconnu@x.cd", by: "email" })).data, { valid: false });
    const amb = await V({ key: "dup@x.cd", by: "email", secret: "pw-1" }); assert.equal(amb.status, 409); assert.equal(amb.body.error.code, "AMBIGUOUS_KEY");
    assert.equal((await V({ key: "x", by: "mot_de_passe" })).status, 422, "on ne cherche pas sur une colonne protégée");
    assert.equal((await V({ key: "x", by: "colonne_inconnue" })).status, 422);
    assert.equal((await V({ key: "x", by: 'email"; DROP' })).status, 422);
    assert.equal((await V({ key: "x", by: 5 })).status, 422);
  } finally {
    await h.close();
    if (schema) { const c = await verify.connect(); try { await c.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } finally { c.release(); } }
    await verify.end();
  }
});
