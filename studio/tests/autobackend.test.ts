// AutoBackend côté Studio (v0.7.325) : aides pures, appels au plan de contrôle, persistance du serveur relié, branchement dans l'interface.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FALLBACK_PLANS, accessNotice, amountOf, backendBaseUrl, backendConfigOf, backendCreate, backendIdFor, clientEnvText, draftProblems, fmtMoney, isValidBackendId, modelsOf, newDraft, planById, plansOf } from "../src/autobackend.ts";
import { createEmptyProject, normalizeProjectBackend, parseProject } from "../src/model/project.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("grille de secours : 4 offres équipe, 4 offres SaaS, annuel −20 %", () => {
  assert.equal(plansOf(null, "team").length, 4); assert.equal(plansOf(null, "saas").length, 4);
  const p = planById(null, "saas-50")!; assert.equal(amountOf(p, "monthly"), 4000); assert.equal(amountOf(p, "yearly"), 38400);
  assert.equal(FALLBACK_PLANS.every((x) => x.limit > 0 && x.dbMb > 0), true);
  assert.equal(fmtMoney(500).replace(/\s/g, " "), "5 $");
});

test("identifiant et brouillon : mêmes règles que le serveur, PostgreSQL seul", () => {
  assert.equal(backendIdFor("Scolarité Plus"), "scolarite-plus");
  assert.equal(isValidBackendId("admin"), false); assert.equal(isValidBackendId("ma-ecole"), true); assert.equal(isValidBackendId("a"), false);
  const d = newDraft("Ma Mutuelle"); assert.equal(d.id, "ma-mutuelle"); assert.deepEqual(draftProblems(d, null), []);
  assert.ok(draftProblems({ ...d, name: " " }, null).length); assert.ok(draftProblems({ ...d, engine: "mysql" }, null).some((p) => /PostgreSQL/.test(p)));
  assert.ok(draftProblems(d, null, ["ma-mutuelle"]).some((p) => /existe déjà/.test(p)));
  assert.ok(draftProblems({ ...d, kind: "saas" }, null).some((p) => /clients/.test(p)), "offre équipe avec type SaaS : refusé");
  assert.deepEqual(draftProblems({ ...d, kind: "saas", plan: "saas-10" }, null), []);
});

test("adresse de l'API, fichier d'environnement sans secret dans le projet", () => {
  assert.equal(backendBaseUrl("ma-ecole", "https://server.berkios.online/"), "https://server.berkios.online/ab/ma-ecole");
  const env = clientEnvText("ma-ecole", "bk_x", "dual", "https://server.berkios.online");
  assert.match(env, /BERKIOS_BACKEND_URL=https:\/\/server\.berkios\.online\/ab\/ma-ecole\n/); assert.match(env, /BERKIOS_BACKEND_MODE=dual/);
  const cfg = backendConfigOf(newDraft("X Y Z")); assert.equal(JSON.stringify(cfg).includes("bk_"), false);
  assert.deepEqual(modelsOf({ dataModels: [{ name: "a" }], dataRelations: [] }), { models: [{ name: "a" }], relations: [] }); assert.deepEqual(modelsOf({}), { models: [], relations: [] });
});

test("messages d'état de l'abonnement", () => {
  const acc = (state: string, daysLeft: number | null = null) => ({ state, expiresAt: null, daysLeft }) as never;
  assert.match(accessNotice({ access: acc("pending"), pending: { id: "b3", amountCents: 500 } as never })!.text, /b3/);
  assert.equal(accessNotice({ access: acc("expired"), pending: null })!.kind, "bad"); assert.equal(accessNotice({ access: acc("grace"), pending: null })!.kind, "warn");
  assert.equal(accessNotice({ access: acc("active", 30), pending: null }), null); assert.match(accessNotice({ access: acc("active", 3), pending: null })!.text, /3 jour/);
});

test("création : un seul appel POST /admin/v1/autobackends avec la session, PostgreSQL imposé", async () => {
  const calls: Array<{ url: string; method: string; body: Record<string, unknown>; auth: string }> = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => { calls.push({ url, method: String(init.method), body: JSON.parse(String(init.body)), auth: String((init.headers as Record<string, string>).Authorization) }); return new Response(JSON.stringify({ data: { backend: {}, request: { id: "b1", amountCents: 500 } } }), { status: 201 }); }) as typeof fetch;
  try {
    const d = newDraft("Ma Mutuelle");
    const r = await backendCreate({ baseUrl: "https://server.berkios.online", token: "tok" }, { id: d.id, name: d.name, plan: "team-5", billing: "monthly", mode: "direct", config: { connection: d.connection, sync: d.sync }, models: [], relations: [] });
    assert.equal(r.request.id, "b1"); assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://server.berkios.online/admin/v1/autobackends"); assert.equal(calls[0].method, "POST"); assert.equal(calls[0].auth, "Bearer tok"); assert.equal(calls[0].body.engine, "postgres");
  } finally { globalThis.fetch = orig; }
});

test("le serveur relié est conservé à la relecture, normalisé et réservé au mode client-serveur", () => {
  const p = createEmptyProject("standalone"); p.architecture = "client-serveur";
  p.backend = { ...backendConfigOf(newDraft("Ma Mutuelle")), mode: "dual" };
  const back = parseProject(JSON.parse(JSON.stringify(p))); assert.equal(back.ok, true);
  assert.equal(back.project?.backend?.id, "ma-mutuelle"); assert.equal(back.project?.backend?.mode, "dual");
  const bad = JSON.parse(JSON.stringify(p)); bad.backend = { id: "Pas Valide", mode: "x" }; assert.equal(parseProject(bad).project?.backend, undefined);
  const forged = JSON.parse(JSON.stringify(p)); forged.backend.connection = { pingIntervalMs: 1, failuresBeforeOffline: 999 }; forged.backend.engine = "mysql"; forged.backend.apiKey = "bk_secret";
  const n = parseProject(forged).project?.backend!; assert.equal(n.connection.pingIntervalMs, 2000); assert.equal(n.connection.failuresBeforeOffline, 20); assert.equal(n.engine, "postgres"); assert.equal(JSON.stringify(n).includes("bk_secret"), false);
  const plain = JSON.parse(JSON.stringify(p)); delete plain.architecture; assert.equal(parseProject(plain).project?.backend, undefined, "hors mode client-serveur : ignoré");
  assert.equal(normalizeProjectBackend(null), undefined);
});

test("interface : assistant à la création d'un projet client-serveur, onglet dédié, pas de déploiement autonome", () => {
  const main = src("main.ts"), page = src("hosting-page.ts");
  assert.match(main, /if \(mode === "client-server"\) setTimeout\(\(\) => openBackendWizard\(\), 80\)/);
  assert.match(main, /setBackend: \(b\) => \{ if \(b\) project\.backend = b; else delete project\.backend;/);
  assert.match(page, /const visibleTabs = \(\) => ALL_TABS\.filter/); assert.match(page, /t\.id === "cloud" \|\| t\.id === "server"/);
  assert.match(page, /isClientServer\(\) \? "backend"/); assert.match(page, /backendClick\(t\)/); assert.match(page, /data-ab-form/);
});
