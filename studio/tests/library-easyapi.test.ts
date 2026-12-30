// Bibliothèque « easyapi » (libraries-repo/libraries/easyapi.bkl) : macros vers les commandes « API REST » du moteur.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";

const raw = JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/easyapi.bkl", import.meta.url), "utf8"));
const check = validateLibrary(raw);
const easyapi = check.library!;
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(lines: string[], initial: Record<string, string> = {}) {
  const notes = setActiveLibraries([easyapi], isBuiltin);
  const values = new Map<string, string>(Object.entries(initial));
  const downloads: Array<{ name: string; content: string }> = [];
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref), get: (ref) => values.get(ref) ?? "", set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    ...({ download: (name: string, content: string) => { downloads.push({ name, content }); } } as object),
  };
  try {
    return { result: runComponentScriptSource(`quand clic\n${lines.map((l) => `  ${l}`).join("\n")}`, "click", host), values, notes, downloads };
  } finally { clearActiveLibraries(); }
}

test("easyapi est valide : 27 commandes, noms en 4 langues, permissions fichiers et réseau", () => {
  assert.equal(check.ok, true, check.errors.join("\n"));
  assert.equal(easyapi.id, "easyapi"); assert.equal(easyapi.commands.length, 27);
  assert.deepEqual(easyapi.permissions, ["fichiers", "reseau"]);
  assert.deepEqual([...inferPermissions(easyapi.commands.flatMap((c) => c.body))].sort(), ["fichiers", "reseau"]);
  for (const c of easyapi.commands) assert.equal(c.names.length, 4, `${c.id} : en/fr/es/sw attendus`);
  const names = easyapi.commands.flatMap((c) => c.names);
  assert.equal(new Set(names).size, names.length, "aucun nom en double");
});

test("aucun nom d'easyapi ne masque une commande intégrée", () => {
  const notes = setActiveLibraries([easyapi], isBuiltin);
  clearActiveLibraries();
  assert.deepEqual(notes, [], notes.join("\n"));
  for (const n of easyapi.commands.flatMap((c) => c.names)) assert.equal(isBuiltin(n), false, `« ${n} » existe déjà dans BERKIOS CODE`);
});

test("chaque macro cible une commande « API REST » existante", () => {
  for (const c of easyapi.commands) for (const line of c.body) {
    const word = line.trim().split(/\s+/)[0];
    if (word === "telecharger") continue;
    assert.match(word, /^api-/, `${c.id} : ${line}`);
    assert.ok(resolveScriptCommand(word), `${c.id} : commande inconnue ${word}`);
  }
});

test("easy-api crée une API complète en une ligne (4 langues)", () => {
  const fr = run(['api-rapide "Boutique" "produits" "nom:texte*, prix:nombre"', 'appeler-api "$r" "POST" "/api/produits" \'{"nom":"Stylo","prix":2}\'', 'code-http "$s"', 'compter-enregistrements "$n" "produits"']);
  assert.equal(fr.result.ok, true, fr.result.error);
  assert.equal(fr.values.get("$s"), "201"); assert.equal(fr.values.get("$n"), "1");
  for (const name of ["easy-api", "api-facil", "api-rahisi"]) {
    const r = run([`${name} "X" "notes" "texte:texte*"`, 'call-api "$r" "GET" "/api/notes"', 'status-code "$s"']);
    assert.equal(r.result.ok, true, `${name} : ${r.result.error}`); assert.equal(r.values.get("$s"), "200");
  }
});

test("raccourcis get/post/put/patch/delete, clés, débit, CORS et OpenAPI", () => {
  const { result, values } = run([
    'new-api "Mini" "/v1" "0.3.0"', 'resource "notes" "texte:texte*"',
    "get-route \"/ping\" '{\"ok\":true}'", 'post-route "/log" "reçu {body.m}" 201', 'put-route "/p/:id" "put {id}"', 'patch-route "/p/:id" "patch {id}"', 'delete-route "/p/:id" "" 204',
    'protect-api', 'make-key "app" "ecriture" "$cle"', 'allow-origin "https://exemple.com"', 'rate-limit 100',
    'call-api "$sans" "GET" "/v1/ping"', 'status-code "$s1"',
    'call-api "$ping" "GET" "/v1/ping" "" "$cle"',
    'call-api "$log" "POST" "/v1/log" \'{"m":"salut"}\' "$cle"', 'status-code "$s2"',
    'call-api "$del" "DELETE" "/v1/p/3" "" "$cle"', 'status-code "$s3"',
    'list-routes "$routes"', 'openapi "$doc"',
  ]);
  assert.equal(result.ok, true, result.error);
  assert.equal(values.get("$s1"), "401"); assert.equal(values.get("$ping"), '{"ok":true}');
  assert.equal(values.get("$log"), "reçu salut"); assert.equal(values.get("$s2"), "201"); assert.equal(values.get("$s3"), "204");
  assert.match(values.get("$routes")!, /PUT \/v1\/p\/:id/);
  const doc = JSON.parse(values.get("$doc")!);
  assert.equal(doc.info.version, "0.3.0"); assert.deepEqual(doc.servers, [{ url: "/v1" }]);
});

test("export et import de définition, vidage des données, données de démonstration", () => {
  const { result, values } = run([
    'easy-api "Rec" "gens" "nom:texte*"', "seed-data \"gens\" '[{\"nom\":\"A\"},{\"nom\":\"B\"}]'", 'count-records "$n1" "gens"',
    'export-spec "$def"', 'clear-data "gens"', 'count-records "$n2" "gens"', 'import-spec "$def"', 'list-routes "$r"', 'server-code "$code"',
  ]);
  assert.equal(result.ok, true, result.error);
  assert.equal(values.get("$n1"), "2"); assert.equal(values.get("$n2"), "0");
  assert.match(values.get("$r")!, /GET \/api\/gens/);
  assert.ok(values.get("$code")!.startsWith("#!/usr/bin/env node"));
});

test("save-server et save-openapi déclenchent un téléchargement (permission fichiers)", () => {
  const { result, downloads } = run(['easy-api "Dl" "a" "n:texte"', 'save-server "serveur.mjs"', 'save-openapi "openapi.json"']);
  assert.equal(result.ok, true, result.error);
  assert.equal(downloads.length, 2);
  assert.equal(downloads[0].name, "serveur.mjs"); assert.ok(downloads[0].content.includes("createApiRuntime"));
  assert.equal(downloads[1].name, "openapi.json"); assert.equal(JSON.parse(downloads[1].content).openapi, "3.1.0");
});

test("erreurs : arguments manquants et définitions invalides remontent un message clair", () => {
  assert.match(run(["easy-api \"A\""]).result.error ?? "", /Syntaxe/);
  assert.match(run(['easy-api "A" "x" "a:inconnu"']).result.error ?? "", /Type inconnu/);
  assert.match(run(['new-api "A"', 'get-route "pas-de-slash" "x"']).result.error ?? "", /commencer par/);
  assert.match(run(['new-api "A"', 'make-key "k" "root" "$c"']).result.error ?? "", /Rôle inconnu/);
});

test("set-server : sans argument l'API d'essai, avec une URL les appels partent vers le serveur réel", async () => {
  const sent: Array<{ url: string; method: string }> = [];
  const notes = setActiveLibraries([easyapi], isBuiltin);
  const values = new Map<string, string>();
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref), get: (ref) => values.get(ref) ?? "", set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    ...({ fetchApi: async (method: string, url: string) => { sent.push({ method, url }); return { status: 201, headers: { "x-test": "1" }, body: '{"id":7}' }; } } as object),
  };
  try {
    const r = await runComponentScriptSource(`quand clic\n  easy-api "X" "notes" "t:texte"\n  set-server "http://localhost:8080"\n  call-api "$r" "POST" "/api/notes" '{"t":"a"}'\n  status-code "$s"\n  set-server\n  call-api "$l" "GET" "/api/notes"`, "click", host);
    assert.deepEqual(notes, []);
    assert.equal(r.ok, true, r.error);
    const end = r.pending ? await r.pending : r;
    assert.equal(end.ok, true, end.error);
    assert.equal(sent.length, 1); assert.equal(sent[0].url, "http://localhost:8080/api/notes"); assert.equal(sent[0].method, "POST");
    assert.equal(values.get("$r"), '{"id":7}'); assert.equal(values.get("$s"), "201");
    assert.equal(JSON.parse(values.get("$l")!).total, 0, "après set-server vide : API d'essai locale");
  } finally { clearActiveLibraries(); }
});
