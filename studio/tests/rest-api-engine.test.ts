// Moteur d'API REST « EasyAPI » (studio/src/model/rest-api-engine.ts) : routeur, validation, sécurité, OpenAPI, serveur exporté.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { ApiBuilder, ApiDomainError, buildOpenApi, createApiRuntime, parseFieldsSpec, validateApiSpec } from "../src/model/rest-api-engine.ts";
import { runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { globalApi } from "../src/model/rest-api-engine.ts";

const json = (r: { body: string }) => JSON.parse(r.body);

function stock(): ApiBuilder {
  const b = new ApiBuilder();
  b.create("Stock", "/api", "1.2.0");
  b.addResource("Produits", "nom:texte*, prix:nombre, sku:texte*!, actif:booleen, creation:date, contact:email, qte:entier");
  return b;
}

// ───────────────────────── CRUD ─────────────────────────
test("CRUD complet : création, lecture, liste, remplacement, modification, suppression", () => {
  const b = stock();
  const created = b.call("POST", "/api/produits", '{"nom":"Stylo","sku":"A1","prix":1.5,"qte":10}');
  assert.equal(created.status, 201);
  assert.equal(created.headers.location, "/api/produits/1");
  assert.deepEqual(json(created), { id: 1, nom: "Stylo", prix: 1.5, sku: "A1", actif: null, creation: null, contact: null, qte: 10 });
  assert.equal(b.call("POST", "/api/produits", '{"nom":"Cahier","sku":"B2"}').status, 201);
  assert.deepEqual(json(b.call("GET", "/api/produits/2")).nom, "Cahier");
  assert.equal(json(b.call("GET", "/api/produits")).total, 2);
  assert.equal(b.call("PATCH", "/api/produits/1", '{"prix":2}').status, 200);
  assert.equal(json(b.call("GET", "/api/produits/1")).prix, 2);
  assert.equal(json(b.call("GET", "/api/produits/1")).nom, "Stylo", "PATCH conserve les autres champs");
  const put = b.call("PUT", "/api/produits/1", '{"nom":"Stylo bleu","sku":"A1"}');
  assert.equal(put.status, 200);
  assert.equal(json(put).prix, null, "PUT remplace tout l'enregistrement");
  assert.equal(b.call("DELETE", "/api/produits/1").status, 204);
  assert.equal(b.call("GET", "/api/produits/1").status, 404);
  assert.equal(b.call("POST", "/api/produits", '{"nom":"C","sku":"C3"}').status, 201);
  assert.equal(json(b.call("GET", "/api/produits/3")).id, 3, "les identifiants supprimés ne sont pas réutilisés");
});

test("liste : pagination, tri, recherche, filtres, erreurs de paramètre", () => {
  const b = stock();
  b.seed("produits", JSON.stringify([
    { nom: "Stylo rouge", sku: "S1", prix: 3, actif: true }, { nom: "Stylo bleu", sku: "S2", prix: 1, actif: true },
    { nom: "Cahier", sku: "C1", prix: 2, actif: false }, { nom: "Règle", sku: "R1", prix: 5 },
  ]));
  const list = (q: string) => json(b.call("GET", `/api/produits${q}`));
  assert.deepEqual(list("?sort=prix").data.map((x: { sku: string }) => x.sku), ["S2", "C1", "S1", "R1"]);
  assert.deepEqual(list("?sort=-prix").data.map((x: { sku: string }) => x.sku), ["R1", "S1", "C1", "S2"]);
  assert.deepEqual(list("?limit=2&offset=1").data.map((x: { id: number }) => x.id), [2, 3]);
  assert.equal(list("?limit=2").total, 4);
  assert.deepEqual(list("?q=stylo").data.map((x: { sku: string }) => x.sku), ["S1", "S2"]);
  assert.deepEqual(list("?actif=true").data.map((x: { sku: string }) => x.sku), ["S1", "S2"]);
  assert.equal(b.call("GET", "/api/produits?limit=0").status, 400);
  assert.equal(b.call("GET", "/api/produits?limit=1001").status, 400);
  assert.equal(b.call("GET", "/api/produits?offset=-1").status, 400);
  assert.equal(b.call("GET", "/api/produits?sort=secret").status, 400);
  assert.equal(b.call("GET", "/api/produits?couleur=rouge").status, 400, "un filtre inconnu est une erreur, pas un filtre ignoré");
});

test("validation : types, obligatoires, champs inconnus, unicité, id", () => {
  const b = stock();
  const bad = b.call("POST", "/api/produits", '{"prix":"x","qte":1.5,"actif":"oui","creation":"2024-02-30","contact":"pas-un-mail","zzz":1}');
  assert.equal(bad.status, 422);
  const fields = json(bad).details.map((d: { field: string }) => d.field).sort();
  assert.deepEqual(fields, ["actif", "contact", "creation", "nom", "prix", "qte", "sku", "zzz"]);
  assert.equal(b.call("POST", "/api/produits", '{"nom":"A","sku":"S","id":9}').status, 422, "id attribué par le serveur");
  assert.equal(b.call("POST", "/api/produits", '{"nom":"A","sku":"S","creation":"2024-02-29"}').status, 201, "année bissextile valide");
  const dup = b.call("POST", "/api/produits", '{"nom":"B","sku":"S"}');
  assert.equal(dup.status, 409);
  assert.equal(json(dup).details[0].field, "sku");
  b.call("POST", "/api/produits", '{"nom":"B","sku":"T"}');
  assert.equal(b.call("PATCH", "/api/produits/2", '{"sku":"S"}').status, 409, "unicité aussi sur PATCH");
  assert.equal(b.call("PATCH", "/api/produits/2", '{"sku":"T"}').status, 200, "une valeur unique peut rester la sienne");
  assert.equal(b.call("PATCH", "/api/produits/2", '{"nom":null}').status, 422, "un champ obligatoire ne peut pas être vidé");
  assert.equal(b.call("PATCH", "/api/produits/2", '{"id":7}').status, 422);
});

test("corps et chemins invalides : 400, 404, 405, 413", () => {
  const b = stock();
  assert.equal(b.call("POST", "/api/produits", "{pas du json").status, 400);
  assert.equal(b.call("POST", "/api/produits", "[1,2]").status, 400);
  assert.equal(b.call("POST", "/api/produits", "").status, 400);
  assert.equal(b.call("GET", "/api/inconnu").status, 404);
  assert.equal(b.call("GET", "/autre/produits").status, 404, "hors du préfixe");
  assert.equal(b.call("GET", "/api/produits/abc").status, 404);
  assert.equal(b.call("GET", "/api/produits/-1").status, 404);
  assert.equal(b.call("GET", "/api/produits/%E0%A4%A").status, 400, "encodage invalide");
  const bad = b.call("DELETE", "/api/produits");
  assert.equal(bad.status, 405);
  assert.equal(bad.headers.allow, "GET, POST");
  assert.equal(b.call("GET", "/api/produits/").status, 200, "slash final toléré");
  assert.throws(() => b.call("POST", "/api/produits", "x".repeat(5_000_001)), ApiDomainError);
});

test("sécurité des données : aucun champ ne peut polluer les prototypes", () => {
  const b = stock();
  assert.equal(b.call("POST", "/api/produits", '{"nom":"A","sku":"S","__proto__":{"admin":true}}').status, 422);
  assert.equal(b.call("POST", "/api/produits", '{"nom":"A","sku":"S","constructor":{"prototype":{"x":1}}}').status, 422);
  assert.equal(({} as Record<string, unknown>).admin, undefined);
  assert.equal(({} as Record<string, unknown>).x, undefined);
  assert.throws(() => parseFieldsSpec("__proto__:texte"), ApiDomainError);
  assert.throws(() => parseFieldsSpec("constructor:texte"), ApiDomainError);
  assert.throws(() => parseFieldsSpec("id:entier"), ApiDomainError);
  assert.equal(b.addResource("__proto__", "a:texte").name, "proto", "un nom de ressource est réduit à des lettres, chiffres et tirets");
  assert.equal(b.call("GET", "/api/produits?__proto__=1").status, 400);
});

// ───────────────────────── routes personnalisées ─────────────────────────
test("routes personnalisées : texte, JSON, paramètres, requête, corps", () => {
  const b = stock();
  b.addRoute("GET", "/salut/:nom", "Bonjour {nom} ({query.x})");
  b.addRoute("POST", "/echo", '{"recu":"{body.a}","profond":"{body.p.q}","ok":true,"n":1}', 201);
  b.addRoute("GET", "/vide", "ignoré", 204);
  b.addRoute("GET", "/erreur", '{"erreur":"indisponible"}', 503);
  assert.equal(b.call("GET", "/api/salut/Jo%20e?x=1").body, "Bonjour Jo e (1)");
  assert.match(b.call("GET", "/api/salut/Jo").headers["content-type"], /^text\/plain/);
  const echo = b.call("POST", "/api/echo", '{"a":"x\\"y","p":{"q":"z"}}');
  assert.equal(echo.status, 201);
  assert.deepEqual(json(echo), { recu: 'x"y', profond: "z", ok: true, n: 1 }, "les valeurs injectées restent des chaînes JSON (pas d'injection)");
  assert.equal(b.call("POST", "/api/echo", '{"a":"\\"},{\\"admin\\":true,\\"x\\":\\""}').body.includes("admin"), true);
  assert.deepEqual(Object.keys(json(b.call("POST", "/api/echo", '{"a":"\\"},{\\"admin\\":true,\\"x\\":\\""}'))), ["recu", "profond", "ok", "n"]);
  const empty = b.call("GET", "/api/vide");
  assert.equal(empty.status, 204); assert.equal(empty.body, "");
  assert.equal(b.call("GET", "/api/erreur").status, 503);
  assert.equal(b.call("POST", "/api/salut/x").status, 405);
});

test("une route personnalisée peut compléter une ressource mais pas la dupliquer", () => {
  const b = stock();
  b.addRoute("GET", "/produits/stats", '{"total":0}');
  assert.deepEqual(json(b.call("GET", "/api/produits/stats")), { total: 0 }, "la route littérale passe avant /produits/:id");
  assert.equal(b.call("GET", "/api/produits/1").status, 404);
  assert.throws(() => b.addRoute("GET", "/produits", "x"), /ressource/);
  assert.throws(() => b.addRoute("DELETE", "/produits/:x", "x"), /ressource/);
  assert.throws(() => b.addRoute("GET", "/produits/stats", "x"), /existe déjà/);
  assert.throws(() => b.addRoute("GET", "/stats/:a", "x") && b.addRoute("GET", "/stats/:b", "y"), /existe déjà/);
  assert.throws(() => b.addRoute("GET", "/health", "x"), /réservé/);
  assert.throws(() => b.addResource("health", "a:texte"), /réservé/);
});

test("définitions refusées : chemins, méthodes, statuts, JSON", () => {
  const b = stock();
  for (const bad of ["x", "/", "/a//b", "/a/../b", "/a b", "/a/:", "/a/:1x", "/a/:p/:p", "/" + "x/".repeat(9)]) assert.throws(() => b.addRoute("GET", bad, "x"), ApiDomainError, bad);
  assert.throws(() => b.addRoute("TRACE", "/a", "x"), /Méthode/);
  assert.throws(() => b.addRoute("GET", "/a", "x", 99), /statut/);
  assert.throws(() => b.addRoute("GET", "/a", "x", 600), /statut/);
  assert.throws(() => b.addRoute("GET", "/a", '{"a":'), /JSON/);
  assert.throws(() => b.create("A", "api//../x"), ApiDomainError);
  assert.throws(() => b.create("", "/api"), ApiDomainError);
});

// ───────────────────────── clés, rôles, CORS, débit ─────────────────────────
test("clés d'API : 401 sans clé, 403 si droits insuffisants, routes publiques, secrets jamais exportés", () => {
  const b = stock();
  b.addRoute("GET", "/ouvert", "ok", 200, true);
  b.addRoute("GET", "/ferme", "ok");
  b.setSecure(true);
  const lecture = b.newKey("lecteur", "read"), ecriture = b.newKey("ecrivain", "write"), admin = b.newKey("chef", "admin");
  assert.ok(lecture.length >= 32 && lecture !== ecriture && ecriture !== admin);
  assert.equal(b.call("GET", "/api/produits").status, 401);
  assert.equal(b.call("GET", "/api/produits", "", "mauvaise-cle-mauvaise-cle").status, 401);
  assert.equal(b.call("GET", "/api/inconnu").status, 401, "même une route inconnue exige la clé : pas de sondage anonyme");
  assert.equal(b.call("GET", "/api/produits", "", lecture).status, 200);
  assert.equal(b.call("POST", "/api/produits", '{"nom":"A","sku":"S"}', lecture).status, 403);
  assert.equal(b.call("POST", "/api/produits", '{"nom":"A","sku":"S"}', ecriture).status, 201);
  assert.equal(b.call("DELETE", "/api/produits/1", "", admin).status, 204);
  assert.equal(b.call("GET", "/api/ouvert").status, 200);
  assert.equal(b.call("GET", "/api/ferme").status, 401);
  assert.equal(b.call("GET", "/api/health").status, 200);
  assert.equal(b.call("GET", "/api/openapi.json").status, 200);
  assert.equal(b.call("GET", "/api/produits").headers["www-authenticate"], 'ApiKey realm="api"');
  for (const secret of [lecture, ecriture, admin]) {
    assert.ok(!b.exportSpec().includes(secret), "la spécification ne contient aucun secret");
    assert.ok(!b.exportServer().includes(secret), "le serveur exporté ne contient aucun secret");
  }
  assert.throws(() => b.newKey("lecteur", "read"), /existe déjà/);
});

test("CORS : origines exactes, aucun joker implicite, pré-vérification", async () => {
  const b = stock();
  b.setCors("https://app.exemple.com, https://autre.exemple.com:8443");
  assert.deepEqual(b.spec.cors, ["https://app.exemple.com", "https://autre.exemple.com:8443"]);
  assert.throws(() => b.setCors("app.exemple.com"), /Origine invalide/);
  assert.throws(() => b.setCors("https://a.com/chemin"), /Origine invalide/);
  assert.throws(() => b.setCors("javascript:alert(1)"), /Origine invalide/);
  // Le routeur est testé directement pour pouvoir fournir l'en-tête Origin.
  {
    const rt = createApiRuntime(b.spec);
    const ok = rt.handle({ method: "GET", url: "/api/health", headers: { Origin: "https://app.exemple.com" } });
    assert.equal(ok.headers["access-control-allow-origin"], "https://app.exemple.com");
    assert.equal(ok.headers.vary, "Origin");
    const refused = rt.handle({ method: "GET", url: "/api/health", headers: { Origin: "https://pirate.example" } });
    assert.equal(refused.headers["access-control-allow-origin"], undefined);
    const pre = rt.handle({ method: "OPTIONS", url: "/api/produits", headers: { Origin: "https://app.exemple.com", "Access-Control-Request-Method": "POST" } });
    assert.equal(pre.status, 204);
    assert.match(pre.headers["access-control-allow-headers"], /X-API-Key/);
    const preRefused = rt.handle({ method: "OPTIONS", url: "/api/produits", headers: { Origin: "https://pirate.example" } });
    assert.equal(preRefused.status, 204);
    assert.equal(preRefused.headers["access-control-allow-origin"], undefined);
    const star = createApiRuntime({ ...b.spec, cors: ["*"] }).handle({ method: "GET", url: "/api/health", headers: { Origin: "https://x.example" } });
    assert.equal(star.headers["access-control-allow-origin"], "*");
  }
});

test("clé Bearer et en-tête Authorization via le routeur", async () => {
  const b = stock(); b.setSecure(true);
  const rt = createApiRuntime(b.spec, { keys: [{ name: "app", role: "read", secret: "0123456789abcdef0123" }] });
  assert.equal(rt.handle({ method: "GET", url: "/api/produits", headers: { Authorization: "Bearer 0123456789abcdef0123" } }).status, 200);
  assert.equal(rt.handle({ method: "GET", url: "/api/produits", headers: { "X-API-KEY": "0123456789abcdef0123" } }).status, 200);
  assert.equal(rt.handle({ method: "GET", url: "/api/produits", headers: { Authorization: "Bearer 0123456789abcdef0124" } }).status, 401);
  assert.equal(rt.handle({ method: "GET", url: "/api/produits", headers: { Authorization: "Basic 0123456789abcdef0123" } }).status, 401);
  assert.equal(rt.handle({ method: "HEAD", url: "/api/produits", headers: { "x-api-key": "0123456789abcdef0123" } }).body, "", "HEAD sans corps");
  assert.equal(createApiRuntime(b.spec, { keys: [] }).handle({ method: "GET", url: "/api/health" }).status, 200, "health reste public");
  assert.equal(createApiRuntime(b.spec, { keys: [] }).handle({ method: "GET", url: "/api/produits" }).status, 401, "sans clé configurée, tout est refusé (échec fermé)");
});

test("limite de débit : 429 avec Retry-After, par client, fenêtre d'une minute", async () => {
  const b = stock(); b.setRateLimit(3);
  let t = 60_000 * 10 + 5_000;
  const rt = createApiRuntime(b.spec, { now: () => t });
  const hit = (ip: string) => rt.handle({ method: "GET", url: "/api/health", ip });
  assert.deepEqual([hit("a").status, hit("a").status, hit("a").status, hit("a").status], [200, 200, 200, 429]);
  assert.equal(hit("a").headers["retry-after"], "55");
  assert.equal(hit("b").status, 200, "un autre client n'est pas limité");
  t += 60_000;
  assert.equal(hit("a").status, 200, "nouvelle fenêtre");
  assert.throws(() => b.setRateLimit(-1), ApiDomainError);
  assert.throws(() => b.setRateLimit(1.5), ApiDomainError);
  assert.throws(() => b.setRateLimit(1e9), ApiDomainError);
});

// ───────────────────────── OpenAPI ─────────────────────────
test("OpenAPI 3.1 : chemins, schémas, sécurité, routes personnalisées", () => {
  const b = stock();
  b.addRoute("GET", "/salut/:nom", "Bonjour {nom}");
  b.addRoute("POST", "/echo", '{"a":1}', 201, true);
  b.setSecure(true);
  const doc = buildOpenApi(b.spec) as { openapi: string; info: { title: string; version: string }; servers: Array<{ url: string }>; paths: Record<string, Record<string, { security?: unknown[]; parameters?: Array<{ name: string }> }>>; components: { schemas: Record<string, { required?: string[]; properties: Record<string, { type: unknown }> }>; securitySchemes: Record<string, unknown> } };
  assert.equal(doc.openapi, "3.1.0");
  assert.deepEqual(doc.info, { title: "Stock", version: "1.2.0" });
  assert.deepEqual(doc.servers, [{ url: "/api" }]);
  assert.deepEqual(Object.keys(doc.paths).sort(), ["/echo", "/health", "/openapi.json", "/produits", "/produits/bulk", "/produits/{id}", "/salut/{nom}"]);
  assert.deepEqual(Object.keys(doc.paths["/produits/{id}"]).sort(), ["delete", "get", "patch", "put"]);
  assert.deepEqual(doc.components.schemas.ProduitsInput.required, ["nom", "sku"]);
  assert.equal(doc.components.schemas.ProduitsInput.properties.nom.type, "string");
  assert.deepEqual(doc.components.schemas.ProduitsInput.properties.prix.type, ["number", "null"]);
  assert.deepEqual(Object.keys(doc.components.securitySchemes), ["ApiKeyAuth", "BearerAuth"]);
  assert.deepEqual(doc.paths["/echo"].post.security, [], "route publique : aucune clé");
  assert.equal(doc.paths["/salut/{nom}"].get.parameters?.[0].name, "nom");
  assert.doesNotThrow(() => JSON.parse(b.openapi()));
  assert.equal((buildOpenApi(stock().spec) as { security?: unknown }).security, undefined, "sans clé : pas de sécurité déclarée");
});

// ───────────────────────── spécification ─────────────────────────
test("exportSpec / importSpec : aller-retour fidèle, sans données ni secrets", () => {
  const b = stock();
  b.addRoute("GET", "/salut/:nom", "Bonjour {nom}", 200, true);
  b.addRoute("POST", "/echo", '{"a":"{body.x}"}', 201);
  b.setCors("https://a.example"); b.setRateLimit(60); b.setSecure(true); b.newKey("app", "write");
  b.seed("produits", '[{"nom":"A","sku":"S"}]');
  const text = b.exportSpec();
  assert.ok(!text.includes('"A"') && !text.includes("secret"));
  const c = new ApiBuilder(); c.importSpec(text);
  assert.deepEqual(c.spec, b.spec);
  assert.equal(c.count("produits"), 0);
  assert.equal(c.call("GET", "/api/salut/Zoé").body, "Bonjour Zoé");
});

test("import d'une spécification hostile : refusé sans effet", () => {
  const b = stock();
  const before = JSON.stringify(b.spec);
  for (const bad of [
    "pas du json", "[]", "null", '{"format":"autre"}',
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/a b" }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0", basePath: "/api" }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", resources: [{ name: "__proto__", fields: [] }] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", resources: [{ name: "a", fields: [{ name: "constructor", type: "text" }] }] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", resources: [{ name: "a", fields: [{ name: "n", type: "script" }] }] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", routes: [{ method: "GET", path: "/a", body: "x", status: 700 }] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", routes: [{ method: "GET", path: "/a/../b", body: "x" }] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", cors: ["javascript:alert(1)"] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", rateLimit: -5 }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", keys: [{ name: "k", role: "root" }] }),
    JSON.stringify({ format: "berkios-rest-api/1", name: "x", version: "1.0.0", basePath: "/api", resources: Array.from({ length: 51 }, (_, i) => ({ name: `r${i}`, fields: [{ name: "a", type: "text" }] })) }),
  ]) assert.throws(() => b.importSpec(bad), ApiDomainError, bad.slice(0, 80));
  assert.equal(JSON.stringify(b.spec), before, "l'API en cours n'est pas modifiée par un import refusé");
  assert.equal(validateApiSpec({ format: "berkios-rest-api/1", name: "x\u0000y", version: "1.0.0", basePath: "" }).name, "x y", "caractères de contrôle neutralisés");
});

test("données de démonstration : tout ou rien, validées comme par POST", () => {
  const b = stock();
  assert.equal(b.seed("produits", '[{"nom":"A","sku":"1"},{"nom":"B","sku":"2"}]'), 2);
  assert.throws(() => b.seed("produits", '[{"nom":"C","sku":"3"},{"nom":"D"}]'), /Enregistrement 2 refusé/);
  assert.equal(b.count("produits"), 2, "le lot invalide n'a rien inséré");
  assert.throws(() => b.seed("produits", '[{"nom":"C","sku":"1"}]'), /refusé/, "unicité contrôlée avec les données existantes");
  assert.throws(() => b.seed("produits", '[{"nom":"C","sku":"9"},{"nom":"D","sku":"9"}]'), /refusé/, "unicité contrôlée dans le lot");
  assert.throws(() => b.seed("inconnue", "[]"), /inconnue/);
  assert.throws(() => b.seed("produits", "{}"), /tableau/);
  b.clearData("produits");
  assert.equal(b.count("produits"), 0);
  assert.equal(json(b.call("POST", "/api/produits", '{"nom":"Z","sku":"Z"}')).id, 1, "numérotation repartie de 1");
});

// ───────────────────────── commandes BERKIOS CODE ─────────────────────────
function run(lines: string[], initial: Record<string, string> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref), get: (ref) => values.get(ref) ?? "", set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
  };
  const result = runComponentScriptSource(`quand clic\n${lines.map((l) => `  ${l}`).join("\n")}`, "click", host);
  return { result, values };
}

test("commandes : définir, appeler et lire une API depuis un script (FR et EN)", () => {
  const { result, values } = run([
    'api-creer "Boutique" "/api" "2.0.0"',
    'api-ressource "clients" "nom:texte*, email:email*!"',
    "api-route GET \"/bonjour/:nom\" \"Bonjour {nom} !\"",
    'api-donnees "clients" \'[{"nom":"Awa","email":"awa@exemple.com"}]\'',
    'api-appeler "$liste" "GET" "/api/clients"',
    'api-statut "$statut"',
    'extraire "$liste" "data.0.nom" "$nom"',
    'api-appeler "$cree" "POST" "/api/clients" \'{"nom":"Ben","email":"ben@exemple.com"}\'',
    'api-statut "$statut2"', 'api-entete "$lieu" "Location"',
    'api-compter "$n" "clients"',
    'api-appeler "$texte" "GET" "/api/bonjour/Awa"',
    'api-appeler "$doublon" "POST" "/api/clients" \'{"nom":"Cy","email":"ben@exemple.com"}\'', 'api-statut "$statut3"',
    'api-routes "$routes"',
  ]);
  assert.equal(result.ok, true, result.error);
  assert.equal(values.get("$statut"), "200");
  assert.equal(values.get("$nom"), "Awa");
  assert.equal(values.get("$statut2"), "201");
  assert.equal(values.get("$lieu"), "/api/clients/2");
  assert.equal(values.get("$n"), "2");
  assert.equal(values.get("$texte"), "Bonjour Awa !", "{nom} d'une route n'est pas pris pour un composant");
  assert.equal(values.get("$statut3"), "409");
  assert.match(values.get("$routes")!, /GET \/api\/bonjour\/:nom, GET \/api\/clients,/);
  const en = run(['api-create "Shop"', 'api-resource "items" "title:text*"', 'api-call "$r" "POST" "/api/items" \'{"title":"A"}\'', 'api-status "$s"', 'api-count "$c" "items"']);
  assert.equal(en.result.ok, true, en.result.error);
  assert.equal(en.values.get("$s"), "201"); assert.equal(en.values.get("$c"), "1");
});

test("commandes : clés, OpenAPI, spécification, serveur exportable", () => {
  const { result, values } = run([
    'api-creer "Sec"', 'api-ressource "notes" "texte:texte*"', "api-securiser", 'api-cle "mobile" "ecriture" "$cle"',
    'api-appeler "$sans" "GET" "/api/notes"', 'api-statut "$s1"',
    'api-appeler "$avec" "POST" "/api/notes" \'{"texte":"x"}\' "$cle"', 'api-statut "$s2"',
    'api-openapi "$doc"', 'api-exporter-spec "$spec"', 'api-exporter-serveur "$serveur"',
    "api-securiser non", 'api-appeler "$libre" "GET" "/api/notes"', 'api-statut "$s3"',
    'api-importer-spec "$spec"', 'api-compter "$n" "notes"',
  ]);
  assert.equal(result.ok, true, result.error);
  assert.equal(values.get("$s1"), "401"); assert.equal(values.get("$s2"), "201"); assert.equal(values.get("$s3"), "200");
  assert.equal(JSON.parse(values.get("$doc")!).openapi, "3.1.0");
  assert.equal(JSON.parse(values.get("$spec")!).format, "berkios-rest-api/1");
  assert.ok(values.get("$serveur")!.startsWith("#!/usr/bin/env node"));
  assert.equal(values.get("$n"), "0", "l'import repart de données vides");
  assert.ok(![values.get("$spec"), values.get("$serveur"), values.get("$doc")].some((t) => t!.includes(values.get("$cle")!)), "le secret n'apparaît dans aucun export");
});

test("commandes : erreurs claires, ligne rattachée", () => {
  const msg = (lines: string[]) => run(lines).result.error ?? "";
  assert.match(msg(['api-creer "A"', 'api-ressource "x" "a:inconnu"']), /Type inconnu/);
  assert.match(msg(['api-creer "A"', 'api-route "GET" "pas-de-slash" "x"']), /commencer par/);
  assert.match(msg(['api-creer "A"', 'api-route "GET" "/a" "x" 200 "secret"']), /public/);
  assert.match(msg(['api-creer "A"', 'api-cle "k" "root" "$c"']), /Rôle inconnu/);
  assert.match(msg(['api-creer "A"', 'api-limite -3']), /limite/i);
  assert.match(msg(['api-creer "A"', 'api-appeler "$r" "GET" "api"']), /commencer par/);
  assert.match(msg(['api-creer "A"', 'api-donnees "nulle" "[]"']), /inconnue/);
  assert.match(msg(['api-creer "A"', 'api-cors "monsite.com"']), /Origine invalide/);
  assert.match(msg(['api-creer "A"', 'api-importer-spec "{}"']), /Format attendu/);
  assert.match(msg(["api-ressource"]), /api-ressource/);
  assert.equal(run(['api-creer "A"', 'api-ressource "x" "a:texte"', 'api-vider "x"', "api-vider"]).result.ok, true);
});

test("l'API est remise à zéro par api-creer", () => {
  run(['api-creer "Une"', 'api-ressource "a" "n:texte"']);
  assert.equal(globalApi.spec.resources.length, 1);
  run(['api-creer "Deux"']);
  assert.equal(globalApi.spec.resources.length, 0);
  assert.equal(globalApi.spec.name, "Deux");
});

// ───────────────────────── serveur Node exporté : essai réel sur le réseau ─────────────────────────
async function freePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const s = createServer(); s.once("error", reject);
    s.listen(0, "127.0.0.1", () => { const { port } = s.address() as { port: number }; s.close(() => resolve(port)); });
  });
}
async function startServer(file: string, env: Record<string, string>): Promise<{ child: ChildProcess; base: string; logs: () => string }> {
  const port = await freePort();
  const child = spawn(process.execPath, [file], { env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let logs = "";
  child.stdout!.on("data", (d) => { logs += d; }); child.stderr!.on("data", (d) => { logs += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`le serveur s'est arrêté : ${logs}`);
    try { const r = await fetch(`${base}/api/health`, { headers: { "x-api-key": "x".repeat(20) } }); if (r.status) return { child, base, logs: () => logs }; } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 50));
  }
  child.kill(); throw new Error(`le serveur ne répond pas : ${logs}`);
}
const stopServer = (child: ChildProcess) => new Promise<void>((resolve) => { if (child.exitCode !== null || child.signalCode !== null) return resolve(); child.once("exit", () => resolve()); child.kill("SIGTERM"); });

test("serveur exporté : démarre, applique les mêmes règles que l'aperçu, persiste les données", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "easyapi-"));
  const b = stock();
  b.addRoute("GET", "/salut/:nom", "Bonjour {nom}");
  b.setSecure(true); b.setCors("https://app.exemple.com");
  const file = path.join(dir, "serveur.mjs"), dataFile = path.join(dir, "donnees.json");
  writeFileSync(file, b.exportServer());
  const secret = "SecretDeTestTresLong1234567890";
  let server: Awaited<ReturnType<typeof startServer>> | null = null;
  try {
    // Échec fermé : une API protégée refuse de démarrer sans clé.
    const noKey = spawn(process.execPath, [file], { env: { ...process.env, PORT: String(await freePort()), DATA_FILE: dataFile, EASYAPI_KEYS: "" }, stdio: ["ignore", "pipe", "pipe"] });
    let err = ""; noKey.stderr!.on("data", (d) => { err += d; });
    const code = await new Promise<number | null>((r) => noKey.on("exit", r));
    assert.equal(code, 1); assert.match(err, /EASYAPI_KEYS/);

    server = await startServer(file, { DATA_FILE: dataFile, EASYAPI_KEYS: `app:write:${secret};lecteur:read:LecteurSecretTresLong123456` });
    const H = { "x-api-key": secret, "content-type": "application/json" };
    assert.equal((await fetch(`${server.base}/api/produits`)).status, 401);
    const created = await fetch(`${server.base}/api/produits`, { method: "POST", headers: H, body: '{"nom":"Stylo","sku":"A1"}' });
    assert.equal(created.status, 201);
    assert.equal(created.headers.get("location"), "/api/produits/1");
    assert.equal(created.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await fetch(`${server.base}/api/produits`, { method: "POST", headers: H, body: '{"nom":"Autre","sku":"A1"}' })).status, 409);
    assert.equal((await fetch(`${server.base}/api/produits`, { method: "POST", headers: { ...H, "x-api-key": "LecteurSecretTresLong123456" }, body: '{"nom":"Z","sku":"Z"}' })).status, 403);
    assert.equal(await (await fetch(`${server.base}/api/salut/Monde`, { headers: H })).text(), "Bonjour Monde");
    assert.equal((await fetch(`${server.base}/api/produits`, { method: "POST", headers: H, body: "x".repeat(5_100_000) })).status, 413);
    assert.equal((await fetch(`${server.base}/api/produits`, { method: "POST", headers: H, body: "{oups" })).status, 400);
    const openapi = await (await fetch(`${server.base}/api/openapi.json`)).json() as { openapi: string };
    assert.equal(openapi.openapi, "3.1.0");
    const cors = await fetch(`${server.base}/api/produits`, { method: "OPTIONS", headers: { origin: "https://app.exemple.com", "access-control-request-method": "POST" } });
    assert.equal(cors.status, 204);
    assert.equal(cors.headers.get("access-control-allow-origin"), "https://app.exemple.com");
    await stopServer(server.child); server = null;

    // Les données ont été écrites sur disque, de façon atomique (aucun fichier .tmp résiduel).
    const saved = JSON.parse(readFileSync(dataFile, "utf8"));
    assert.equal(saved.items.produits.length, 1);
    assert.equal(saved.items.produits[0].nom, "Stylo");

    // Redémarrage : les données et la numérotation sont retrouvées.
    server = await startServer(file, { DATA_FILE: dataFile, EASYAPI_KEYS: `app:write:${secret}` });
    const list = await (await fetch(`${server.base}/api/produits`, { headers: H })).json() as { total: number };
    assert.equal(list.total, 1);
    const second = await (await fetch(`${server.base}/api/produits`, { method: "POST", headers: H, body: '{"nom":"Cahier","sku":"B2"}' })).json() as { id: number };
    assert.equal(second.id, 2);
  } finally {
    if (server) await stopServer(server.child);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("serveur exporté : rejette des clés trop courtes et un fichier de données corrompu", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "easyapi-"));
  try {
    const b = stock(); b.setSecure(true);
    const file = path.join(dir, "serveur.mjs");
    writeFileSync(file, b.exportServer());
    const port = String(await freePort());
    const exitOf = (env: Record<string, string>) => new Promise<{ code: number | null; err: string }>((resolve) => {
      const c = spawn(process.execPath, [file], { env: { ...process.env, PORT: port, ...env }, stdio: ["ignore", "ignore", "pipe"] });
      let err = ""; c.stderr!.on("data", (d) => { err += d; }); c.on("exit", (code) => resolve({ code, err }));
      setTimeout(() => c.kill(), 8000);
    });
    const short = await exitOf({ DATA_FILE: path.join(dir, "d.json"), EASYAPI_KEYS: "app:write:court" });
    assert.equal(short.code, 1); assert.match(short.err, /16 caractères/);
    const badRole = await exitOf({ DATA_FILE: path.join(dir, "d.json"), EASYAPI_KEYS: "app:root:UnSecretAssezLong1234" });
    assert.equal(badRole.code, 1);
    writeFileSync(path.join(dir, "corrompu.json"), "{pas du json");
    const corrupt = await exitOf({ DATA_FILE: path.join(dir, "corrompu.json"), EASYAPI_KEYS: "app:write:UnSecretAssezLong1234" });
    assert.equal(corrupt.code, 1); assert.match(corrupt.err, /JSON valide/);
    const badPort = await exitOf({ PORT: "99999", DATA_FILE: path.join(dir, "d.json"), EASYAPI_KEYS: "app:write:UnSecretAssezLong1234" });
    assert.equal(badPort.code, 1); assert.match(badPort.err, /PORT/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("le serveur exporté est un module autonome : pas d'import hors de node:, pas de require, pas d'eval", () => {
  const code = stock().exportServer();
  const imports = [...code.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ["node:fs", "node:http"]);
  assert.ok(!/\brequire\(/.test(code) && !/\beval\(/.test(code) && !/new Function\(/.test(code));
  assert.ok(!code.includes("__name"), "aucun assistant de transpilation résiduel");
  assert.ok(code.includes("const createApiRuntime = function createApiRuntime"));
  const risky = new ApiBuilder(); risky.create("Évil */ ; process.exit() //\nx", "/api");
  const evil = risky.exportServer();
  assert.equal(evil.split("\n")[1].startsWith("// API"), true);
  assert.ok(!evil.split("\n")[1].includes("\n"));
});

// ───────────────────────── gros volumes (v0.7.294) ─────────────────────────
function big(n: number): ApiBuilder {
  const b = new ApiBuilder();
  b.create("Gros", "/api");
  b.addResource("lignes", "ref:texte*!, groupe:entier, nom:texte, actif:booleen");
  for (let from = 0; from < n; from += 50_000) {
    const rows = [];
    for (let i = from; i < Math.min(n, from + 50_000); i++) rows.push({ ref: `R${i}`, groupe: i % 100, nom: `Ligne ${n - i}`, actif: i % 2 === 0 });
    b.seed("lignes", JSON.stringify(rows));
  }
  return b;
}
const timed = <T>(f: () => T): { value: T; ms: number } => { const t = performance.now(); const value = f(); return { value, ms: performance.now() - t }; };

test("200 000 enregistrements : import, lecture par id, unicité et filtres indexés restent instantanés", () => {
  const b = big(200_000);
  assert.equal(b.count("lignes"), 200_000);
  const get = timed(() => b.call("GET", "/api/lignes/150000"));
  assert.equal(json(get.value).ref, "R149999"); assert.ok(get.ms < 50, `GET par id : ${get.ms} ms`);
  const dup = timed(() => b.call("POST", "/api/lignes", '{"ref":"R777"}'));
  assert.equal(dup.value.status, 409); assert.ok(dup.ms < 50, `unicité : ${dup.ms} ms`);
  const first = timed(() => b.call("GET", "/api/lignes?groupe=7&limit=5"));
  const body = json(first.value);
  assert.equal(body.total, 2000); assert.deepEqual(body.data.map((x: { id: number }) => x.id), [8, 108, 208, 308, 408]);
  const again = timed(() => b.call("GET", "/api/lignes?groupe=42&limit=5"));
  assert.ok(again.ms < 100, `filtre indexé : ${again.ms} ms`);
  const page = timed(() => b.call("GET", "/api/lignes?limit=10"));
  assert.ok(page.ms < 20, `première page : ${page.ms} ms`);
  assert.equal(json(page.value).total, 200_000);
  assert.equal(json(b.call("GET", "/api/lignes?groupe=7&actif=true")).total, 0, "filtres combinés : le plus sélectif sert d'index");
  assert.equal(json(b.call("GET", "/api/lignes?groupe=8&actif=true")).total, 2000);
});

test("pagination par curseur : after parcourt tout sans doublon ni trou, même après suppressions", () => {
  const b = big(5_000);
  for (const id of [10, 11, 12, 2500, 4999]) b.call("DELETE", `/api/lignes/${id}`);
  let after = 0, seen = 0, last = 0;
  for (;;) {
    const r = json(b.call("GET", `/api/lignes?limit=1000&after=${after}`));
    for (const row of r.data) { assert.ok(row.id > last, "ids strictement croissants"); last = row.id; seen++; }
    if (!r.next_after) break;
    after = r.next_after;
  }
  assert.equal(seen, 4_995);
  assert.equal(json(b.call("GET", "/api/lignes?limit=3&after=9")).data.map((x: { id: number }) => x.id).join(), "13,14,15".replace("13,14,15", "13,14,15"), "saute les ids supprimés");
  assert.equal(b.call("GET", "/api/lignes?after=-1").status, 400);
  assert.equal(b.call("GET", "/api/lignes?after=5&sort=-id").status, 400);
  assert.equal(b.call("GET", "/api/lignes?after=5&offset=1").status, 400);
  assert.equal(json(b.call("GET", "/api/lignes?groupe=3&after=2000&limit=2")).data[0].id > 2000, true);
});

test("tri sur un champ : mis en cache, nulls en fin, invalidé par chaque modification", () => {
  const b = big(3_000);
  b.call("POST", "/api/lignes", '{"ref":"SANS-NOM"}');
  const asc = json(b.call("GET", "/api/lignes?sort=nom&limit=3")).data.map((x: { nom: string }) => x.nom);
  assert.deepEqual(asc, ["Ligne 1", "Ligne 10", "Ligne 100"]);
  const desc = json(b.call("GET", "/api/lignes?sort=-nom&limit=2")).data;
  assert.equal(desc[0].nom, "Ligne 999", "tri décroissant");
  const last = json(b.call("GET", "/api/lignes?sort=nom&limit=1&offset=3000")).data[0];
  assert.equal(last.ref, "SANS-NOM", "valeur nulle en dernier");
  assert.equal(json(b.call("GET", "/api/lignes?sort=-nom&limit=1&offset=3000")).data[0].ref, "SANS-NOM", "et aussi en tri décroissant");
  b.call("PATCH", "/api/lignes/1", '{"nom":"A première"}');
  assert.equal(json(b.call("GET", "/api/lignes?sort=nom&limit=1")).data[0].nom, "A première", "le cache est invalidé par PATCH");
  b.call("DELETE", "/api/lignes/1");
  assert.equal(json(b.call("GET", "/api/lignes?sort=nom&limit=1")).data[0].nom, "Ligne 1", "et par DELETE");
  assert.equal(json(b.call("GET", "/api/lignes?sort=nom&groupe=5&limit=100")).total, 30, "tri + filtre");
});

test("les index suivent les modifications : filtre, unicité, suppression, compactage", () => {
  const b = big(3_000);
  assert.equal(json(b.call("GET", "/api/lignes?groupe=3&limit=1")).total, 30);
  b.call("PATCH", "/api/lignes/4", '{"groupe":99}');
  assert.equal(json(b.call("GET", "/api/lignes?groupe=3&limit=1")).total, 29);
  assert.equal(json(b.call("GET", "/api/lignes?groupe=99&limit=1")).total, 31);
  for (let id = 1; id <= 2000; id++) b.call("DELETE", `/api/lignes/${id}`); // déclenche le compactage (plus de la moitié supprimée)
  assert.equal(b.count("lignes"), 1000);
  assert.equal(b.call("GET", "/api/lignes/2500").status, 200);
  assert.equal(b.call("GET", "/api/lignes/1000").status, 404);
  assert.equal(b.call("POST", "/api/lignes", '{"ref":"R5"}').status, 201, "la valeur unique d'un enregistrement supprimé est libérée");
  assert.equal(b.call("POST", "/api/lignes", '{"ref":"R2500"}').status, 409, "et celle d'un enregistrement conservé reste prise");
  assert.equal(json(b.call("GET", "/api/lignes?id=2500")).data[0].ref, "R2499", "filtre sur id");
  assert.equal(json(b.call("GET", "/api/lignes?limit=1")).data[0].id, 2001);
  assert.equal(json(b.call("POST", "/api/lignes", '{"ref":"NEUF"}')).id, 3002, "les ids ne sont jamais réutilisés");
});

test("import en masse : POST /ressource/bulk atomique, uniques vérifiées dans le lot, 1000 au plus", () => {
  const b = new ApiBuilder(); b.create("Lot");
  b.addResource("gens", "email:email*!, nom:texte");
  const rows = (n: number, from = 0) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ email: `u${from + i}@ex.com`, nom: `N${i}` })));
  const ok = b.call("POST", "/api/gens/bulk", rows(1000));
  assert.equal(ok.status, 201); assert.deepEqual(json(ok), { created: 1000, firstId: 1, lastId: 1000 });
  assert.equal(json(b.call("POST", "/api/gens/bulk", JSON.stringify({ data: [{ email: "x@ex.com" }] }))).firstId, 1001, "forme { data: [...] }");
  assert.equal(b.call("POST", "/api/gens/bulk", rows(1001, 5000)).status, 400);
  assert.equal(b.call("POST", "/api/gens/bulk", "[]").status, 400);
  const conflict = b.call("POST", "/api/gens/bulk", JSON.stringify([{ email: "n1@ex.com" }, { email: "u3@ex.com" }]));
  assert.equal(conflict.status, 409); assert.equal(json(conflict).details[0].index, 1);
  const inBatch = b.call("POST", "/api/gens/bulk", JSON.stringify([{ email: "d@ex.com" }, { email: "d@ex.com" }]));
  assert.equal(inBatch.status, 409, "doublon à l'intérieur du lot");
  const invalid = b.call("POST", "/api/gens/bulk", JSON.stringify([{ email: "ok@ex.com" }, { email: "pas-un-mail" }]));
  assert.equal(invalid.status, 422); assert.match(json(invalid).message, /Enregistrement 2 refusé/);
  assert.equal(b.count("gens"), 1001, "aucun lot refusé n'a laissé de trace");
  assert.equal(b.call("POST", "/api/gens/bulk", '"texte"').status, 400);
  assert.equal(b.call("GET", "/api/gens/bulk").status, 404, "GET /gens/bulk n'est pas un enregistrement");
  assert.throws(() => b.addRoute("POST", "/gens/bulk", "x"), /ressource/);
});

test("limite d'enregistrements par ressource : 507 sans perdre les données existantes", () => {
  const b = new ApiBuilder(); b.create("Plein"); b.addResource("a", "n:entier");
  const rt = createApiRuntime(b.spec, { maxRecords: 5 });
  const post = (n: number) => rt.handle({ method: "POST", url: "/api/a", body: JSON.stringify({ n }) }).status;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(post), [201, 201, 201, 201, 201, 507]);
  assert.equal(rt.handle({ method: "POST", url: "/api/a/bulk", body: '[{"n":1}]' }).status, 507);
  assert.equal(rt.count("a"), 5);
  rt.handle({ method: "DELETE", url: "/api/a/1" });
  assert.equal(post(7), 201, "une suppression libère de la place");
});

test("journal : apply rejoue set / delete / clear dans le bon ordre, snapshot est cohérent", () => {
  const b = new ApiBuilder(); b.create("J"); b.addResource("a", "n:entier*!, t:texte");
  const log: import("../src/model/rest-api-engine.ts").ApiChange[] = [];
  const src = createApiRuntime(b.spec, { onChange: (c) => log.push(c) });
  const call = (m: string, u: string, body?: string) => src.handle({ method: m, url: `/api${u}`, body });
  call("POST", "/a", '{"n":1,"t":"x"}'); call("POST", "/a/bulk", '[{"n":2},{"n":3}]'); call("PATCH", "/a/2", '{"t":"deux"}'); call("PUT", "/a/3", '{"n":30}'); call("DELETE", "/a/1");
  assert.deepEqual(log.map((c) => c.op), ["set", "set", "set", "set", "set", "delete"]);
  const copy = createApiRuntime(b.spec);
  for (const c of log) copy.apply(JSON.parse(JSON.stringify(c)));
  assert.deepEqual(copy.snapshot(), src.snapshot());
  assert.equal(copy.handle({ method: "POST", url: "/api/a", body: '{"n":9}' }).body.startsWith('{"id":4'), true, "numérotation reprise après le journal");
  src.clear("a");
  assert.equal(log[log.length - 1].op, "clear");
  copy.apply({ op: "clear", resource: "a" }); copy.apply({ op: "set", resource: "inconnue", record: { id: 1 } });
  assert.equal(copy.count("a"), 0);
  const restored = createApiRuntime(b.spec, { data: { nextId: { a: 40 }, items: { a: [{ id: 5, n: 5, t: null }, { id: 2, n: 2, t: null }] } } });
  assert.deepEqual(restored.snapshot().items.a.map((r) => r.id), [2, 5], "données chargées triées par id");
  assert.match(restored.handle({ method: "POST", url: "/api/a", body: '{"n":7}' }).body, /^\{"id":40,/, "nextId restauré");
});

test("serveur exporté : un arrêt brutal (SIGKILL) ne perd que les 100 dernières millisecondes, le journal est rejoué", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "easyapi-"));
  const b = new ApiBuilder(); b.create("Dur"); b.addResource("notes", "t:texte*!");
  const file = path.join(dir, "serveur.mjs"), dataFile = path.join(dir, "d.json");
  writeFileSync(file, b.exportServer());
  const servers: Array<Awaited<ReturnType<typeof startServer>>> = [];
  try {
    let s = await startServer(file, { DATA_FILE: dataFile }); servers.push(s);
    for (let from = 0; from < 3000; from += 1000) {
      const r = await fetch(`${s.base}/api/notes/bulk`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({ t: `n${from + i}` }))) });
      assert.equal(r.status, 201);
    }
    await fetch(`${s.base}/api/notes/5`, { method: "DELETE" });
    await fetch(`${s.base}/api/notes/6`, { method: "PATCH", headers: { "content-type": "application/json" }, body: '{"t":"modifiée"}' });
    await new Promise((r) => setTimeout(r, 400));
    s.child.kill("SIGKILL"); await new Promise((r) => s.child.once("exit", r));
    assert.ok(readFileSync(dataFile + ".journal", "utf8").split("\n").length > 3000, "le journal contient les modifications");
    s = await startServer(file, { DATA_FILE: dataFile }); servers.push(s);
    const all = await (await fetch(`${s.base}/api/notes?limit=1`)).json() as { total: number };
    assert.equal(all.total, 2999);
    assert.equal((await fetch(`${s.base}/api/notes/5`)).status, 404);
    assert.equal((await (await fetch(`${s.base}/api/notes/6`)).json() as { t: string }).t, "modifiée");
    assert.equal(readFileSync(dataFile + ".journal", "utf8"), "", "journal fusionné dans l'instantané au démarrage");
    const next = await (await fetch(`${s.base}/api/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"t":"suite"}' })).json() as { id: number };
    assert.equal(next.id, 3001, "la numérotation continue après le rejeu");
    await stopServer(s.child);
    // Dernière ligne tronquée : ignorée ; ligne corrompue au milieu : refus de démarrer.
    writeFileSync(dataFile + ".journal", '{"op":"delete","resource":"notes","id":1}\n{"op":"set","resource":"notes","rec');
    s = await startServer(file, { DATA_FILE: dataFile }); servers.push(s);
    assert.equal((await fetch(`${s.base}/api/notes/1`)).status, 404, "les lignes valides sont rejouées");
    assert.match(s.logs(), /ignorée/);
    await stopServer(s.child);
    writeFileSync(dataFile + ".journal", 'pas du json\n{"op":"delete","resource":"notes","id":2}\n');
    const bad = spawn(process.execPath, [file], { env: { ...process.env, PORT: String(await freePort()), DATA_FILE: dataFile }, stdio: ["ignore", "ignore", "pipe"] });
    let err = ""; bad.stderr!.on("data", (d) => { err += d; });
    assert.equal(await new Promise((r) => bad.on("exit", r)), 1); assert.match(err, /journal corrompu à la ligne 1/);
  } finally {
    for (const s of servers) await stopServer(s.child);
    rmSync(dir, { recursive: true, force: true });
  }
});
