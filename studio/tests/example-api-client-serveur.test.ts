// Exemple examples/Library/easyapi/client-serveur : projet valide, scripts EasyAPI, essai dans le Studio et session réelle contre serveur.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveScriptCommand, runComponentScriptSource, parseComponentScript, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { sanitizeLibraries } from "../src/model/libraries.ts";
import { parseProject } from "../src/model/project.ts";

const dir = new URL("../../examples/Library/easyapi/client-serveur/", import.meta.url);
const project = JSON.parse(readFileSync(new URL("taches-client-serveur.berkios.json", dir), "utf8"));
const libs = sanitizeLibraries(project.libraries);
const widgets: any[] = project.widgets;
const byId = (id: string) => widgets.find((w) => w.id === id);
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

/** Session d'aperçu : valeurs de composants partagées entre les clics, `fetchApi` optionnel (serveur réel). */
function session(fetchApi?: (m: string, u: string, b: string, h: Record<string, string>) => Promise<{ status: number; headers: Record<string, string>; body: string }>) {
  const values = new Map<string, string>(widgets.map((w) => [w.id, w.type === "input" ? "" : (w.text ?? "")]));
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || widgets.some((w) => w.id === r) || values.has(r), get: (r) => values.get(r) ?? "", set: (r, v) => { values.set(r, v); },
    visibility() {}, notify() {}, open() {}, ...(fetchApi ? { fetchApi } : {}),
  } as ScriptHost;
  const run = async (id: string, event: "click" | "load" = "click") => {
    setActiveLibraries(libs, isBuiltin);
    try {
      const started = runComponentScriptSource(byId(id).script.source, event, host) as any;
      const result = started.pending ? await started.pending : started;
      assert.equal(result.ok, true, `${id} : ${result.error}`);
    } finally { clearActiveLibraries(); }
  };
  return { values, run };
}
const parsed = (s: string) => JSON.parse(s);

test("le projet est un client-serveur valide, embarque easyapi et chaque script s'analyse sans diagnostic", () => {
  assert.equal(project.architecture, "client-serveur");
  const parsedProject = parseProject(project); assert.equal(parsedProject.ok, true, JSON.stringify((parsedProject as any).errors)); assert.equal(parsedProject.project?.architecture, "client-serveur");
  assert.deepEqual(libs.map((l) => l.id), ["easyapi"]);
  assert.equal(project.interfaces[0].widgets.length, widgets.length);
  setActiveLibraries(libs, isBuiltin);
  try { for (const w of widgets) if (w.script) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id); } finally { clearActiveLibraries(); }
  assert.equal(new Set(widgets.map((w) => w.id)).size, widgets.length);
});

test("essai dans le Studio : démarrage, ajout, liste paginée, import en masse, mise à jour, suppression", async () => {
  const s = session();
  await s.run("entete", "load");
  assert.match(s.values.get("etat")!, /Mode essai/);
  assert.ok(s.values.get("cle")!.length >= 16, "la clé locale est créée au démarrage");
  await s.run("lister");
  assert.match(s.values.get("etat")!, /HTTP 200/);
  assert.equal(parsed(s.values.get("reponse")!).total, 3);
  s.values.set("tache_titre", "Écrire les tests"); s.values.set("tache_projet", "Qualité");
  await s.run("ajouter");
  assert.match(s.values.get("etat")!, /HTTP 201/);
  assert.equal(parsed(s.values.get("reponse")!).id, 4);
  s.values.set("tache_titre", "");
  await assert.rejects(() => s.run("ajouter"), /obligatoire|Champ|requis|vide/i, "titre obligatoire");
  await s.run("importer");
  assert.match(s.values.get("etat")!, /HTTP 201/); assert.equal(parsed(s.values.get("reponse")!).created, 5);
  s.values.set("apres", "0");
  await s.run("lister");
  const page1 = parsed(s.values.get("reponse")!);
  assert.equal(page1.data.length, 5); assert.equal(page1.total, 9); assert.equal(page1.next_after, 5);
  s.values.set("apres", String(page1.next_after));
  await s.run("lister");
  assert.deepEqual(parsed(s.values.get("reponse")!).data.map((r: any) => r.id), [6, 7, 8, 9]);
  s.values.set("apres", "0"); s.values.set("recherche", "importée");
  await s.run("lister");
  assert.equal(parsed(s.values.get("reponse")!).total, 5);
  s.values.set("ident", "2");
  await s.run("terminer");
  assert.equal(parsed(s.values.get("reponse")!).fait, true);
  await s.run("supprimer");
  assert.match(s.values.get("etat")!, /HTTP 204/);
  s.values.set("ident", "2");
  await s.run("supprimer");
  assert.match(s.values.get("etat")!, /HTTP 404/);
});

async function freePort(): Promise<number> { return new Promise((resolve) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => resolve(p)); }); }); }

test("session réelle : le client parle au serveur.mjs livré (clé requise, mêmes réponses que l'essai)", async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "client-serveur-"));
  const port = await freePort(), secret = "cle-de-demonstration-1234";
  const child: ChildProcess = spawn(process.execPath, [new URL("serveur.mjs", dir).pathname], { env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_FILE: path.join(tmp, "d.json"), EASYAPI_KEYS: `app:write:${secret}` }, stdio: "ignore" });
  try {
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 50; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    const fetchApi = async (method: string, url: string, body: string, headers: Record<string, string>) => {
      const r = await fetch(url, { method, headers, ...(body ? { body } : {}) });
      return { status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() };
    };
    const s = session(fetchApi);
    s.values.set("serveur", base);
    await s.run("connecter");
    assert.match(s.values.get("etat")!, /Connecté — HTTP 200/);
    s.values.set("cle", "mauvaise-cle-123456789");
    s.values.set("tache_titre", "Depuis le client");
    await s.run("ajouter");
    assert.match(s.values.get("etat")!, /HTTP 401/, "sans la bonne clé, le serveur refuse");
    s.values.set("cle", secret);
    await s.run("ajouter");
    assert.match(s.values.get("etat")!, /HTTP 201/); assert.equal(parsed(s.values.get("reponse")!).id, 1);
    await s.run("importer");
    assert.equal(parsed(s.values.get("reponse")!).created, 5);
    s.values.set("apres", "0");
    await s.run("lister");
    const page = parsed(s.values.get("reponse")!);
    assert.equal(page.total, 6); assert.equal(page.next_after, 5);
    s.values.set("ident", "1");
    await s.run("terminer");
    assert.equal(parsed(s.values.get("reponse")!).fait, true);
    // Retour à l'essai local : serveur vidé puis « Se connecter ».
    s.values.set("serveur", "");
    await s.run("connecter");
    assert.match(s.values.get("etat")!, /HTTP 200/);
  } finally { child.kill("SIGKILL"); rmSync(tmp, { recursive: true, force: true }); }
});

test("le serveur livré correspond à la définition du client (ressource, clé, CORS, OpenAPI)", () => {
  const server = readFileSync(new URL("serveur.mjs", dir), "utf8");
  assert.match(server, /^#!\/usr\/bin\/env node/);
  assert.ok(server.includes('"name":"taches"')); assert.ok(server.includes('"requireKey":true')); assert.ok(server.includes('"cors":["*"]'));
  assert.ok(!/cle-de-demonstration|"secret"/.test(server), "aucun secret dans le serveur exporté");
  const spec = parsed(readFileSync(new URL("openapi.json", dir), "utf8"));
  assert.equal(spec.openapi, "3.1.0"); assert.ok(spec.paths["/taches/bulk"]);
});
