// BERKIOS SQL ↔ AutoBackend : conversion du schéma dessiné, fusion avec les modèles du projet et adaptateur « bridgePost » (plan de contrôle simulé).
import test from "node:test";
import assert from "node:assert/strict";
import { designerToModels, mergeModels, createAutobackendSqlPost } from "../src/autobackend-sql.ts";

const TABLES = [
  { name: "clients", columns: [{ name: "id", type: "AUTOENTIER", primary: true }, { name: "nom", type: "TEXTE", required: true }, { name: "email", type: "TEXTE", unique: true }, { name: "actif", type: "BOOLEEN", defaultValue: "VRAI" }] },
  { name: "commandes", columns: [{ name: "id", type: "AUTOENTIER", primary: true }, { name: "client_id", type: "ENTIER" }, { name: "montant", type: "DECIMAL", defaultValue: "0" }, { name: "le", type: "HORODATAGE" }] },
];
const REL = [{ fromTable: "commandes", fromColumn: "client_id", toTable: "clients", toColumn: "id", onDelete: "CASCADE" }];

test("designerToModels : types, clés, unicité, défauts et relation (parent = table cible)", () => {
  const { models, relations } = designerToModels(TABLES, REL);
  const c = models[0], f = (n: string) => c.fields.find((x: any) => x.name === n) as any;
  assert.equal(c.id, "bsql_clients"); assert.equal(f("id").type, "AUTONUMBER"); assert.equal(f("id").primaryKey, true);
  assert.equal(f("nom").type, "TEXT"); assert.equal(f("nom").required, true); assert.equal(f("email").unique, true); assert.equal(f("actif").defaultValue, true);
  const o = models[1].fields as any[]; assert.equal(o.find((x) => x.name === "montant").type, "DECIMAL"); assert.equal(o.find((x) => x.name === "le").type, "DATETIME");
  assert.equal(relations.length, 1); assert.equal(relations[0].parentModelId, "bsql_clients"); assert.equal(relations[0].childModelId, "bsql_commandes");
  assert.equal(relations[0].childField, "client_id"); assert.equal(relations[0].cascadeDelete, true);
  assert.throws(() => designerToModels(TABLES, [{ ...REL[0], toTable: "absente" }]), /table absente/);
});

test("mergeModels : remplace par nom en gardant l'identifiant, conserve les autres modèles", () => {
  const first = designerToModels(TABLES, REL);
  const existing = [{ id: "m_autre", name: "Autre", fields: [], persistence: "sqlite" } as any, { ...first.models[0], id: "m_old" }];
  const merged = mergeModels(existing, [], designerToModels(TABLES, REL));
  assert.deepEqual(merged.models.map((m) => m.name).sort(), ["Autre", "clients", "commandes"]);
  assert.equal(merged.models.find((m) => m.name === "clients")!.id, "m_old");
  assert.ok(merged.relations.every((r) => merged.models.some((m) => m.id === r.parentModelId) && merged.models.some((m) => m.id === r.childModelId)));
});

function plane() {
  const calls: Array<{ method: string; path: string; body: any }> = [];
  const rows = new Map<string, { id: string; values: any }>(); let n = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any = {}) => {
    const u = new URL(url), p = u.pathname.replace(/^.*\/admin\/v1/, ""), body = init.body ? JSON.parse(init.body) : undefined, method = init.method ?? "GET";
    calls.push({ method, path: p + u.search, body });
    const out = (status: number, data: unknown) => new Response(JSON.stringify(status < 400 ? { data } : { error: data }), { status, headers: { "content-type": "application/json" } });
    if (/\/models$/.test(p)) return out(200, { backend: { id: "x" }, report: { created: ["clients", "commandes"], altered: [], warnings: [] } });
    const m = /\/data\/([^/?]+)(?:\/([^/?]+))?$/.exec(p); if (!m) return out(404, { message: "?" });
    if (method === "POST") { const r = { id: `r${++n}`, values: { id: n, ...body } }; rows.set(r.id, r); return out(201, r); }
    if (method === "GET") { const w = JSON.parse(u.searchParams.get("where") ?? "{}"); const items = [...rows.values()].filter((r) => Object.entries(w).every(([k, v]) => r.values[k] === v)); return out(200, { items, total: items.length }); }
    if (method === "PATCH") { const r = rows.get(m[2])!; Object.assign(r.values, body); return out(200, r); }
    if (method === "DELETE") { rows.delete(m[2]); return out(200, { deleted: true }); }
    return out(405, { message: "?" });
  }) as any;
  return { calls, rows, restore: () => { globalThis.fetch = realFetch; } };
}

test("adaptateur : schéma → publication + modèles du projet ; lire / créer / modifier / supprimer ; erreurs 401 et 409", async () => {
  const pl = plane();
  try {
    let project = { models: [] as any[], relations: [] as any[] };
    const mk = (over: any = {}) => createAutobackendSqlPost({ connection: () => ({ baseUrl: "https://srv.test", token: "t" }), backendId: () => "bk1", current: () => project, apply: (n) => { project = n; }, ...over });
    const post = mk();
    const s = await post("/api/donnees/schema", { tables: TABLES, relations: REL });
    assert.equal(s.ok, true); assert.deepEqual(s.data.created, ["clients", "commandes"]);
    assert.deepEqual(project.models.map((m) => m.name), ["clients", "commandes"]); assert.equal(project.relations.length, 1);
    const put = pl.calls.find((c) => c.method === "PUT")!; assert.equal(put.body.models.length, 2);

    const c1 = await post("/api/donnees/creer", { table: "clients", data: { nom: "Awa", email: "a@x.org" } }); assert.equal(c1.ok, true); assert.equal(c1.data.row.nom, "Awa");
    await post("/api/donnees/creer", { table: "clients", data: { nom: "Bob", email: "b@x.org" } });
    const l = await post("/api/donnees/lire", { table: "clients", conditions: { nom: "Bob" } }); assert.equal(l.data.rows.length, 1); assert.equal(l.data.rows[0].email, "b@x.org");
    const u = await post("/api/donnees/modifier", { table: "clients", conditions: { nom: "Awa" }, data: { nom: "Awa 2" } }); assert.equal(u.data.count, 1);
    assert.equal((await post("/api/donnees/lire", { table: "clients", conditions: { nom: "Awa 2" } })).data.rows.length, 1);
    assert.equal((await post("/api/donnees/supprimer", { table: "clients", conditions: {} })).status, 422, "condition obligatoire");
    const d = await post("/api/donnees/supprimer", { table: "clients", conditions: { nom: "Bob" } }); assert.equal(d.data.count, 1);
    assert.equal((await post("/api/donnees/lire", { table: "clients" })).data.rows.length, 1);
    assert.equal((await post("/api/donnees/inconnue", { table: "clients" })).status, 404);

    const off = await mk({ connection: () => null })("/api/donnees/lire", { table: "clients" }); assert.equal(off.ok, false); assert.equal(off.status, 401);
    const nob = await mk({ backendId: () => null })("/api/donnees/lire", { table: "clients" }); assert.equal(nob.ok, false); assert.equal(nob.status, 409);
  } finally { pl.restore(); }
});
