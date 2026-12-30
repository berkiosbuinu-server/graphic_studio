// Exemple examples/application/api/requeto-client-api.berkios.json : scripts valides et comportement réel (réseau simulé).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, parseComponentScript, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { sanitizeLibraries } from "../src/model/libraries.ts";

const project = JSON.parse(readFileSync(new URL("../../examples/application/api/requeto-client-api.berkios.json", import.meta.url), "utf8"));
const libs = sanitizeLibraries(project.libraries);
const widgets: any[] = project.widgets;
const byId = (id: string) => widgets.find((w) => w.id === id);

async function click(id: string, init: Record<string, string>, request: (u: string) => Promise<string>, store: Record<string, string> = {}) {
  setActiveLibraries(libs, (n) => resolveScriptCommand(n) !== undefined);
  const values = new Map(Object.entries(init));
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || widgets.some((w) => w.id === r) || values.has(r),
    get: (r) => values.get(r) ?? "", set: (r, v) => { values.set(r, v); },
    visibility() {}, notify() {}, open() {},
    store: (k, v) => { store[k] = v; }, recall: (k) => store[k] ?? null, forget: (k) => { delete store[k]; }, request,
  } as ScriptHost;
  try {
    const started = runComponentScriptSource(byId(id).script.source, "click", host) as any;
    const result = started.pending ? await started.pending : started;
    return { result, values, store };
  } finally { clearActiveLibraries(); }
}

test("le projet embarque requeto et chaque script s'analyse sans diagnostic", () => {
  assert.deepEqual(libs.map((l) => l.id), ["requeto"]);
  assert.equal(project.interfaces[0].widgets.length, widgets.length);
  setActiveLibraries(libs, (n) => resolveScriptCommand(n) !== undefined);
  try {
    for (const w of widgets) if (w.script) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id);
  } finally { clearActiveLibraries(); }
});

test("Envoyer : adresse composée, paramètre, champ lu, aperçu", async () => {
  const urls: string[] = [];
  const body = JSON.stringify([{ id: 1, title: "Bonjour" }]);
  const r = await click("b_envoyer", { adresse_base: "", chemin_api: "posts", param_nom: "userId", param_valeur: "1", champ_json: "0.title" }, async (u) => { urls.push(u); return body; });
  assert.equal(r.result.ok, true, JSON.stringify(r.result));
  assert.deepEqual(urls, ["https://jsonplaceholder.typicode.com/posts?userId=1"]);
  assert.equal(r.values.get("etat"), "✅ Réponse reçue");
  assert.match(r.values.get("taille")!, /tableau JSON · \d+ caractères/);
  assert.equal(r.values.get("lecture"), "🔎 0.title → Bonjour");
  assert.equal(r.values.get("apercu"), body);
});

test("Envoyer : champ absent, champ vide, réponse non JSON, booléen false conservé", async () => {
  const base = { adresse_base: "https://api.test/", chemin_api: "/x", param_nom: "", param_valeur: "" };
  const urls: string[] = [];
  const go = (champ: string, resp: string) => click("b_envoyer", { ...base, champ_json: champ }, async (u) => { urls.push(u); return resp; });
  assert.match((await go("nope", '{"a":1}')).values.get("lecture")!, /champ absent/);
  assert.match((await go("", '{"a":1}')).values.get("lecture")!, /indiquez un champ/);
  const html = await go("a", "<html>erreur</html>");
  assert.equal(html.result.ok, true);
  assert.match(html.values.get("taille")!, /texte · 19 caractères/);
  assert.equal((await go("completed", '{"completed":false}')).values.get("lecture"), "🔎 completed → false");
  assert.equal(urls[0], "https://api.test/x");
});

test("Adresse invalide : message d'état, aucune requête", async () => {
  let called = 0;
  const r = await click("b_envoyer", { adresse_base: "ftp://x.test", chemin_api: "a", param_nom: "", param_valeur: "", champ_json: "" }, async () => { called++; return "{}"; });
  assert.match(r.values.get("etat")!, /❌ Adresse invalide/);
  assert.equal(called, 0);
});

test("Cache 30 s : deuxième envoi sans requête ; Oublier le cache refait la requête", async () => {
  const init = { adresse_base: "https://api.test", chemin_api: "u/1", param_nom: "", param_valeur: "", champ_json: "n" };
  const store: Record<string, string> = {};
  let n = 0;
  const request = async () => `{"n":${++n}}`;
  assert.equal((await click("b_cache", init, request, store)).values.get("lecture"), "🔎 n → 1");
  const second = await click("b_cache", init, request, store);
  assert.equal(second.values.get("lecture"), "🔎 n → 1");
  assert.equal(n, 1);
  assert.match(second.values.get("etat")!, /mémorisée depuis [01] s/);
  await click("b_vider", init, request, store);
  assert.equal((await click("b_cache", init, request, store)).values.get("lecture"), "🔎 n → 2");
});

test("Raccourcis : remplissent les champs", async () => {
  const r = await click("r_articles", {}, async () => "{}");
  assert.equal(r.values.get("chemin_api"), "posts");
  assert.equal(r.values.get("param_nom"), "userId");
  assert.equal(r.values.get("champ_json"), "0.title");
});
