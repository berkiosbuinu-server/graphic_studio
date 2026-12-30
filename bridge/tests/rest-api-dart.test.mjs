// API REST (v0.7.294, EasyAPI) : les 19 commandes api-* existent dans l'interpréteur Dart, le moteur Dart est livré avec les applications
// Flutter, l'hôte sait envoyer une requête HTTP complète et le gabarit de serveur Node est à jour. Dart n'est pas compilé ici : tests statiques.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => readFileSync(path.join(root, f), "utf8");
const dart = read("bridge/runtime/berkios_script.dart");
const engine = read("bridge/runtime/berkios_rest_api.dart");
const template = read("bridge/runtime/berkios_rest_server.dart");
const generator = read("bridge/generator.mjs");
const { EXTRA_COMMANDS } = await import(pathToFileURL(path.join(root, "studio/src/model/component-script-commands.ts")).href);
const q = (x) => "'" + String(x).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\$/g, "\\$") + "'";
const api = EXTRA_COMMANDS.filter((c) => c.category === "API REST");

test("les 19 commandes api-* sont portées dans l'interpréteur Dart (alias, syntaxe, case)", () => {
  assert.equal(api.length, 19);
  const body = dart.slice(dart.indexOf("Future<void> _apiCommand(String id, _Call c)"), dart.indexOf("Future<void> _extra(String id, _Call c)"));
  assert.ok(body.length > 1000, "méthode _apiCommand absente");
  const dispatch = dart.slice(dart.indexOf("Future<void> _extra(String id, _Call c)"));
  for (const cmd of api) {
    assert.ok(body.includes(`case '${cmd.id}':`), `traitement absent : ${cmd.id}`);
    assert.ok(dispatch.includes(`case '${cmd.id}':`), `aiguillage absent : ${cmd.id}`);
    assert.ok(dart.includes(`${q(cmd.id)}: ${q(cmd.usage)},`), `syntaxe absente ou différente : ${cmd.id}`);
    for (const name of cmd.names) assert.ok(dart.includes(`${q(name)}: ${q(cmd.id)},`), `alias absent : ${name}`);
  }
  assert.ok(dart.includes("import 'berkios_rest_api.dart';"));
  assert.ok(dart.includes("final ApiBuilder _api = ApiBuilder();"));
  assert.ok(dart.includes("Future<Map<String, dynamic>> httpRequest(String method, String url, String body, Map<String, String> headers);"));
  assert.ok(body.includes("await host.httpRequest("), "api-appeler distant");
  assert.ok(body.includes("on ApiDomainError catch (error)"), "erreurs de définition → message de script");
});

test("le moteur Dart reprend les règles du moteur TypeScript (messages, limites, routes)", () => {
  const ts = read("studio/src/model/rest-api-engine.ts");
  // Messages d'erreur utilisateur : chaque message fixe du moteur TypeScript existe à l'identique côté Dart.
  const messages = [...ts.matchAll(/fail\("([^"$`]{12,}?)"\)/g)].map((m) => m[1]);
  assert.ok(messages.length > 15, String(messages.length));
  const missing = messages.filter((m) => m !== "Générateur de clés indisponible.").filter((m) => !engine.includes(m.replace(/\\"/g, '"').replace(/'/g, "\\'")) && !engine.includes(m.replace(/\\"/g, '"')));
  assert.deepEqual(missing, [], "messages absents côté Dart");
  for (const needle of ["maxLength': 10000", "'/bulk'", "'next_after'", "'after'", "_maxPage = 1000", "_maxBulk = 1000", "_maxRecords = 1000000", "_maxSeed = 100000", "_maxBody = 5000000", "'x-api-key'", "'retry-after'", "'www-authenticate'",
    "'validation_failed'", "'conflict'", "'storage_full'", "'unknown_filter'", "'method_not_allowed'", "'payload_too_large'", "'3.1.0'", "berkios-rest-api/1"]) assert.ok(engine.includes(needle), needle);
  assert.ok(ts.includes('"berkios-rest-api/1"') || ts.includes("berkios-rest-api/1"));
  assert.ok(!/package:flutter|dart:io|dart:ui|dart:html/.test(engine), "le moteur doit rester du Dart pur");
});

test("le générateur Flutter livre le moteur et le gabarit, et implémente httpRequest", () => {
  assert.ok(generator.includes('"berkios_rest_api.dart", "berkios_rest_server.dart"]'));
  assert.ok(generator.includes('"lib/berkios_rest_api.dart", "lib/berkios_rest_server.dart"'));
  assert.ok(generator.includes("@override Future<Map<String, dynamic>> httpRequest(String method, String url, String body, Map<String, String> headers) async"));
  assert.ok(generator.includes("client.openUrl(method, uri)"));
  assert.ok(generator.includes("'status': response.statusCode, 'headers': received, 'body': text"));
});

test("le gabarit Dart du serveur est à jour et ne contient pas ''' (chaîne brute)", () => {
  const out = execFileSync(process.execPath, ["--experimental-strip-types", path.join(root, "scripts/generate-dart-rest-server.mjs"), "--check"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.match(out, /à jour/);
  const parts = [...template.matchAll(/r'''([\s\S]*?)'''/g)].map((m) => m[1]);
  assert.equal(parts.length, 2);
  for (const p of parts) assert.ok(!p.includes("'''"));
});

test("assemblé comme le fait buildStandaloneServer (Dart), le gabarit donne un serveur qui démarre et répond", async () => {
  const marker = /berkiosRestServerNameMarker = '([^']+)'/.exec(template)[1];
  // Dart ignore le premier saut de ligne d'une chaîne ''' : même règle ici.
  const head = /berkiosRestServerHead = r'''([\s\S]*?)''';/.exec(template)[1];
  const tail = /berkiosRestServerTail = r'''\n([\s\S]*?)''';/.exec(template)[1];
  const { ApiBuilder } = await import(pathToFileURL(path.join(root, "studio/src/model/rest-api-engine.ts")).href);
  const b = new ApiBuilder(); b.create("Mini boutique", "/api", "2.0.0"); b.addResource("produits", "nom:texte*!, prix:nombre");
  const spec = JSON.stringify(JSON.parse(JSON.stringify(b.spec)));
  const openapi = JSON.stringify(JSON.parse(b.openapi()));
  const source = head.replace(marker, "Mini boutique v2.0.0") + "const SPEC = " + spec + ";\nconst OPENAPI = " + openapi + ";\n" + tail;
  const reference = b.exportServer();
  assert.equal(source.length > 30000, true);
  assert.equal(source.split("\n").length, reference.split("\n").length, "même structure que le serveur du Studio");
  const dir = mkdtempSync(path.join(tmpdir(), "dart-tpl-"));
  const port = await new Promise((resolve) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  const file = path.join(dir, "serveur.mjs"); writeFileSync(file, source);
  const child = spawn(process.execPath, [file], { env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_FILE: path.join(dir, "d.json") }, stdio: "ignore" });
  try {
    let res; for (let i = 0; i < 50 && !res; i++) { try { res = await fetch(`http://127.0.0.1:${port}/api/health`); } catch { await new Promise((r) => setTimeout(r, 100)); } }
    assert.equal(res.status, 200); assert.equal((await res.json()).name, "Mini boutique");
    const created = await fetch(`http://127.0.0.1:${port}/api/produits`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"nom":"Stylo","prix":2}' });
    assert.equal(created.status, 201);
  } finally { child.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true }); }
});
