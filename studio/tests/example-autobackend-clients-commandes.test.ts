// Exemple examples/application/autobackend/clients-commandes : projet valide, schéma BERKIOS SQL → modèles AutoBackend,
// et session réelle des scripts EasyAPI contre un AutoBackend en processus (PostgreSQL de test requis, sinon ignoré).
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, parseComponentScript, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { sanitizeLibraries } from "../src/model/libraries.ts";
import { parseProject } from "../src/model/project.ts";
import { designerToModels } from "../src/autobackend-sql.ts";

const dir = new URL("../../examples/application/autobackend/clients-commandes/", import.meta.url);
const project = JSON.parse(readFileSync(new URL("clients-commandes.berkios.json", dir), "utf8"));
const schema = JSON.parse(readFileSync(new URL("schema-berkios-sql.json", dir), "utf8"));
const libs = sanitizeLibraries(project.libraries);
const widgets: any[] = project.widgets;
const byId = (id: string) => widgets.find((w) => w.id === id);
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

test("le projet est un client-serveur valide dont les modèles viennent du schéma BERKIOS SQL", () => {
  const parsed = parseProject(project); assert.equal(parsed.ok, true, JSON.stringify((parsed as any).errors));
  assert.equal(project.architecture, "client-serveur");
  assert.deepEqual(project.dataModels.map((m: any) => m.name), ["clients", "commandes"]);
  assert.deepEqual(designerToModels(schema.tables, schema.relations).models.map((m) => m.name), ["clients", "commandes"]);
  assert.equal(project.dataRelations.length, 1);
  assert.equal(project.dataRelations[0].cascadeDelete, true);
  setActiveLibraries(libs, isBuiltin);
  try { for (const w of widgets) if (w.script) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id); } finally { clearActiveLibraries(); }
  assert.equal(new Set(widgets.map((w) => w.id)).size, widgets.length);
});

// ── Session réelle ──
const root = new URL("../../client-serveur/berkios-server/", import.meta.url);
const PORT = Number(process.env.BERKIOS_TEST_PG_PORT || 54329);
const { createMiniPool } = await import(new URL("../../excel_engine/tests/cloud/helpers/mini-pg.mjs", import.meta.url).href);
const { AutoBackendService } = await import(new URL("autobackend.mjs", root).href);
const { createAutoBackendHandler } = await import(new URL("autobackend-http.mjs", root).href);
const probe = createMiniPool({ port: PORT });
let pgUp = true;
try { const c = await probe.connect(); await c.query("SELECT 1"); c.release(); } catch { pgUp = false; }
await probe.end();

test("scripts EasyAPI : connexion, ajout de clients et commandes, listes, suppression en cascade", { skip: pgUp ? false : `PostgreSQL de test indisponible sur 127.0.0.1:${PORT}` }, async () => {
  const admin = createMiniPool({ port: PORT }); const pools: any[] = [];
  const adminPool = { query: async (s: string, p?: any[]) => { const c = await admin.connect(); try { return await c.query(s, p); } finally { c.release(); } } };
  const svc = new AutoBackendService({ dataRoot: fs.mkdtempSync(path.join(os.tmpdir(), "bk-ex-")), adminPool, publicBase: "https://srv.test",
    poolFactory: ({ database, user }: any) => { const p = createMiniPool({ port: PORT, database, user }); pools.push(p); return p; } });
  const id = `ex${Math.random().toString(36).slice(2, 7)}`;
  const handler = createAutoBackendHandler({ service: svc, ratePerMinute: 100000 });
  const server = http.createServer((req, res) => { const url = new URL(req.url!, "http://x"), p = url.pathname.split("/").filter(Boolean); handler(req, res, p[1], p.slice(2), url); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const { request } = svc.create("acme", { id, name: "Clients", plan: "team-5", billing: "monthly", mode: "direct", models: project.dataModels, relations: project.dataRelations });
    await svc.approveRequest(request.id, "");
    await svc.createUser(id, { email: "awa@x.org", password: "motdepasse1", role: "user" });
    const base = `http://127.0.0.1:${(server.address() as any).port}/ab/${id}`;

    const values = new Map<string, string>(widgets.map((w) => [w.id, w.type === "input" ? "" : (w.text ?? "")]));
    const host = { has: (r: string) => r.startsWith("$") || values.has(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); }, visibility() {}, notify() {}, open() {},
      fetchApi: async (m: string, u: string, b: string, h: Record<string, string>) => { const r = await fetch(u, { method: m, headers: h, body: b || undefined }); const headers: Record<string, string> = {}; r.headers.forEach((v, k) => { headers[k] = v; }); return { status: r.status, headers, body: await r.text() }; } } as ScriptHost;
    const run = async (wid: string) => { setActiveLibraries(libs, isBuiltin); try { const s = runComponentScriptSource(byId(wid).script.source, "click", host) as any; const r = s.pending ? await s.pending : s; assert.equal(r.ok, true, `${wid} : ${r.error}`); } finally { clearActiveLibraries(); } };
    const reponse = () => JSON.parse(values.get("reponse")!);

    values.set("serveur", base);
    await run("sante"); assert.match(values.get("etat")!, /HTTP 200/);
    values.set("email", "awa@x.org"); values.set("mdp", "motdepasse1");
    await run("connecter"); assert.match(values.get("etat")!, /HTTP 200/); assert.ok(values.get("cle")!.startsWith("bka."), "jeton utilisateur stocké");

    values.set("c_nom", "Awa Diop"); values.set("c_email", "awa@diop.sn"); values.set("c_ville", "Dakar");
    await run("ajouter_client"); assert.match(values.get("etat")!, /HTTP 201/);
    const rid = reponse().data.id, cid = reponse().data.values.id; assert.ok(rid && cid);
    await run("ajouter_client"); assert.match(values.get("etat")!, /HTTP 409/, "e-mail unique du schéma BERKIOS SQL appliqué");

    values.set("o_client", String(cid)); values.set("o_produit", "Riz 25 kg"); values.set("o_montant", "18500");
    await run("ajouter_commande"); assert.match(values.get("etat")!, /HTTP 201/, values.get("reponse"));
    await run("lister_clients"); assert.equal(reponse().total, 1);
    await run("lister_commandes"); assert.equal(reponse().total, 1);

    values.set("ident", rid); await run("supprimer_client"); assert.match(values.get("etat")!, /HTTP 200/);
    await run("lister_clients"); assert.equal(reponse().total, 0);
    await run("lister_commandes"); assert.equal(reponse().total, 0, "suppression en cascade (relation du schéma)");
  } finally {
    await new Promise((r) => server.close(r));
    await svc.close(); for (const p of pools) await p.end();
    for (const n of [`ab_${id}`]) { await adminPool.query(`DROP DATABASE IF EXISTS "${n}" WITH (FORCE)`); await adminPool.query(`DROP ROLE IF EXISTS "${n}"`); }
    await admin.end();
  }
});
