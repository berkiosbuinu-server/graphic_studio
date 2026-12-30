import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { generateApi, extractBackendSpec } from "../generate.mjs";
import { createApiServer } from "../runtime/server.mjs";
import { generateKey, authenticate } from "../keys.mjs";
import { connect, createLocalProvider, createRemoteProvider } from "../../orm/index.mjs";
const core = createRequire(import.meta.url)("../../../data-core/src/index.cjs");
const { models, relations } = createRequire(import.meta.url)("../../../data-core/tests/fixtures.cjs");

const project = { name: "Gestion Clients", dataModels: models, dataRelations: relations };

async function boot(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "apib-"));
  const { manifest } = generateApi(project);
  const admin = generateKey("admin"), writer = generateKey("write"), reader = generateKey("read");
  const { server } = createApiServer({ manifest, dbFile: path.join(dir, "app.sqlite"), keys: [admin.record, writer.record, reader.record], ...extra });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, base, manifest, keys: { admin: admin.key, write: writer.key, read: reader.key }, close: () => new Promise((r) => server.close(r)) };
}
const call = (base, key, method, p, body) => fetch(`${base}${p}`, { method, headers: { ...(key ? { "x-api-key": key } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });

test("generateApi : manifeste, OpenAPI 3.1, SQL SQLite et PostgreSQL à partir du projet (enveloppe .berkios acceptée)", () => {
  const r = generateApi({ project });
  assert.equal(r.manifest.app.slug, "gestion-clients");
  assert.deepEqual(r.manifest.models.map((m) => m.resource), ["clients", "commandes"]);
  assert.equal(r.openapi.openapi, "3.1.0");
  assert.ok(r.openapi.paths["/v1/clients/{id}"].patch);
  assert.equal(r.openapi.components.schemas.ClientsValues.properties.Email.format, "email");
  assert.deepEqual(r.openapi.components.schemas.ClientsValues.properties.Statut.enum, ["nouveau", "vip"]);
  assert.match(r.sql.postgres, /TIMESTAMPTZ/); assert.match(r.sql.sqlite, /CREATE TABLE "clients"/);
  assert.throws(() => extractBackendSpec({ name: "x", dataModels: [] }), /aucun modèle/);
});

test("clés d'API : seule l'empreinte est stockée ; authentification exacte", () => {
  const { key, record } = generateKey("write");
  assert.ok(!JSON.stringify(record).includes(key));
  assert.equal(authenticate([record], key).id, record.id);
  assert.equal(authenticate([record], key + "x"), null);
  assert.equal(authenticate([record], ""), null);
});

test("runtime : authentification et rôles (401 sans clé, 403 lecture seule en écriture, santé publique)", async () => {
  const s = await boot();
  try {
    assert.equal((await call(s.base, null, "GET", "/v1/_health")).status, 200);
    assert.equal((await call(s.base, null, "GET", "/v1/clients")).status, 401);
    assert.equal((await call(s.base, "bk_read_faux", "GET", "/v1/clients")).status, 401);
    assert.equal((await call(s.base, s.keys.read, "GET", "/v1/clients")).status, 200);
    assert.equal((await call(s.base, s.keys.read, "POST", "/v1/clients", { Prénom: "x" })).status, 403);
    assert.equal((await call(s.base, s.keys.write, "POST", "/v1/clients", { Prénom: "x" })).status, 201);
    assert.equal((await call(s.base, s.keys.admin, "GET", "/v1/_openapi.json")).status, 200);
  } finally { await s.close(); }
});

test("runtime : CRUD, filtres, tri, pagination et codes HTTP (404, 409, 422)", async () => {
  const s = await boot();
  try {
    const w = s.keys.write;
    const created = await (await call(s.base, w, "POST", "/v1/clients", { Prénom: "Awa", Email: "awa@ex.cd" })).json();
    assert.equal(created.data.values.id, 1); assert.equal(created.data.values.Actif, true);
    await call(s.base, w, "POST", "/v1/clients", { Prénom: "Jo" });
    const id = created.data.id;
    const patched = await (await call(s.base, w, "PATCH", `/v1/clients/${id}`, { Statut: "vip" })).json();
    assert.equal(patched.data.values.Statut, "vip"); assert.equal(patched.data.values.Prénom, "Awa");
    const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(JSON.stringify(v))}`).join("&");
    const filtered = await (await call(s.base, w, "GET", `/v1/clients?${q({ where: { Statut: "vip" } })}`)).json();
    assert.equal(filtered.total, 1);
    const ordered = await (await call(s.base, w, "GET", `/v1/clients?${q({ orderBy: [{ field: "Prénom", dir: "asc" }] })}&limit=1&offset=1`)).json();
    assert.deepEqual(ordered.data.map((r) => r.values.Prénom), ["Jo"]); assert.equal(ordered.total, 2);
    assert.equal((await call(s.base, w, "GET", "/v1/clients/inconnu")).status, 404);
    assert.equal((await call(s.base, w, "GET", "/v1/nimporte")).status, 404);
    const bad = await call(s.base, w, "POST", "/v1/clients", {});
    assert.equal(bad.status, 422); assert.equal((await bad.json()).error.code, "VALIDATION");
    assert.equal((await call(s.base, w, "POST", "/v1/commandes", { client_id: 99 })).status, 409);
    assert.equal((await call(s.base, w, "GET", `/v1/clients?where=${encodeURIComponent('{"x\\" OR 1=1":1}')}`)).status, 422);
    assert.equal((await call(s.base, w, "GET", "/v1/clients?where=pas-du-json")).status, 400);
    assert.equal((await call(s.base, w, "DELETE", `/v1/clients/${id}`)).status, 200);
    assert.equal((await call(s.base, w, "DELETE", `/v1/clients/${id}`)).status, 404);
  } finally { await s.close(); }
});

test("runtime : corps non JSON, trop gros ; limite de débit ; CORS limité aux origines autorisées ; aucune fuite d'erreur interne", async () => {
  const s = await boot({ corsOrigins: ["https://app.exemple.cd"], rateLimitPerMinute: 5 });
  try {
    const w = s.keys.write;
    assert.equal((await fetch(`${s.base}/v1/clients`, { method: "POST", headers: { "x-api-key": w, "content-type": "text/plain" }, body: "x" })).status, 415);
    assert.equal((await fetch(`${s.base}/v1/clients`, { method: "POST", headers: { "x-api-key": w, "content-type": "application/json" }, body: "{pas json" })).status, 400);
    const big = await fetch(`${s.base}/v1/clients`, { method: "POST", headers: { "x-api-key": w, "content-type": "application/json" }, body: JSON.stringify({ Prénom: "x".repeat(2.2 * 1024 * 1024) }) }).catch(() => ({ status: 413 }));
    assert.equal(big.status, 413);
    const ok = await fetch(`${s.base}/v1/_health`, { headers: { origin: "https://app.exemple.cd" } });
    assert.equal(ok.headers.get("access-control-allow-origin"), "https://app.exemple.cd");
    const other = await fetch(`${s.base}/v1/_health`, { headers: { origin: "https://evil.example" } });
    assert.equal(other.headers.get("access-control-allow-origin"), null);
    let last = 0; for (let i = 0; i < 8; i++) last = (await call(s.base, s.keys.read, "GET", "/v1/clients")).status;
    assert.equal(last, 429);
  } finally { await s.close(); }
});

test("ORM : le même code applicatif donne les mêmes résultats en local (SQLite) et en distant (ApiBerkios)", async () => {
  const s = await boot();
  try {
    const { manifest } = generateApi(project);
    const localDb = new core.BerkiosDatabase(":memory:"); localDb.syncSchema({ models, relations });
    const providers = { local: createLocalProvider(localDb), remote: createRemoteProvider({ baseUrl: s.base, apiKey: s.keys.write }) };
    const results = {};
    for (const [kind, provider] of Object.entries(providers)) {
      const clients = connect(provider, manifest).model("Clients");
      const trace = [];
      const a = await clients.create({ Prénom: "Awa" });
      await clients.create({ Prénom: "Jo", Actif: false });
      trace.push(a.values);
      trace.push((await clients.update(a.id, { Statut: "vip" })).values.Statut);
      trace.push((await clients.list({ where: { Actif: true } })).total);
      trace.push((await clients.first({ Prénom: "Jo" })).values.Actif);
      trace.push(await clients.get("inconnu"));
      for (const bad of [() => clients.create({}), () => clients.delete("inconnu"), () => connect(provider, manifest).model("Commandes").create({ client_id: 99 })]) {
        try { await bad(); trace.push("pas d'erreur"); } catch (e) { trace.push(e.code); }
      }
      results[kind] = trace;
    }
    assert.deepEqual(results.remote, results.local);
    assert.deepEqual(results.local.slice(4), [null, "VALIDATION", "NOT_FOUND", "CONFLICT"]);
    assert.throws(() => createRemoteProvider({ baseUrl: "http://serveur.exemple.cd", apiKey: "k" }), /HTTPS/);
    assert.throws(() => connect(providers.local, manifest).model("Inconnu"), /Modèle inconnu/);
  } finally { await s.close(); }
});

test("runtime : au redémarrage, le schéma est migré (nouvelle colonne) sans perdre les données", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "apib-mig-")); const dbFile = path.join(dir, "app.sqlite");
  const k = generateKey("write");
  const v1 = generateApi({ name: "App", dataModels: [{ id: "a", name: "Articles", fields: [{ name: "Nom", type: "TEXT" }] }] }).manifest;
  let a = createApiServer({ manifest: v1, dbFile, keys: [k.record] }); await new Promise((r) => a.server.listen(0, "127.0.0.1", r));
  const base1 = `http://127.0.0.1:${a.server.address().port}`;
  await call(base1, k.key, "POST", "/v1/articles", { Nom: "Stylo" }); await new Promise((r) => a.server.close(r));
  const v2 = generateApi({ name: "App", dataModels: [{ id: "a", name: "Articles", fields: [{ name: "Nom", type: "TEXT" }, { name: "Prix", type: "DECIMAL" }] }] }).manifest;
  a = createApiServer({ manifest: v2, dbFile, keys: [k.record] }); await new Promise((r) => a.server.listen(0, "127.0.0.1", r));
  assert.deepEqual(a.report.altered, [{ table: "articles", added: ["prix"] }]);
  const list = await (await call(`http://127.0.0.1:${a.server.address().port}`, k.key, "GET", "/v1/articles")).json();
  assert.equal(list.data[0].values.Nom, "Stylo"); assert.equal(list.data[0].values.Prix, null);
  await new Promise((r) => a.server.close(r));
});
