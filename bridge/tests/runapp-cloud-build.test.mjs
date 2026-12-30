import test from "node:test";
import assert from "node:assert/strict";
import { generateSiteFiles, RUNTIME_JS } from "../engines/site/index.mjs";
import { resolveRuntimeConfig, publishRunAppToCloud } from "../runapp-cloud.mjs";
import { generateFlutterProject } from "../generator.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const widgets = [
  { id: "b1", name: "Calculer", type: "button", componentId: "button", text: "Calculer", x: 10, y: 10, width: 120, height: 40, runtimeAction: { engine: "berkios-excel-runtime", type: "macro", entry: "Module1.Calculer" } },
  { id: "b2", name: "Autre", type: "button", componentId: "button", text: "Autre", x: 10, y: 60, width: 120, height: 40, buttonAction: { type: "none" } },
];
const project = (extra = {}) => ({ schemaVersion: "1.2", mode: "standalone", name: "Compta", description: "d", author: "T", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"], ...extra,
  interfaces: [{ id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 600 }, widgets }] });
const runApp = { runApp: { execution: { transpileVba: false } } };
const book = { excelImport: { original: { storage: "embedded-base64", contentBase64: Buffer.from("PK").toString("base64"), fileName: "a.xlsm" } } };

test("site : le bouton lié au VBA appelle le runtime, jamais de VBA traduit", () => {
  const r = generateSiteFiles({ project: project(runApp), runtime: { cloudUrl: "https://excelpro-api.berkios.online", appId: "abcd1234efgh" } });
  assert.ok(r.ok);
  const html = r.files.get("index.html");
  assert.match(html, /data-runtime-action="Module1\.Calculer"/);
  assert.match(html, /runtime\.js/);
  assert.equal(r.files.get("runtime.js"), RUNTIME_JS);
  assert.match(RUNTIME_JS, /\/api\/v1\/runtime\/apps\/" \+ encodeURIComponent\(c\.appId\) \+ "\/sessions/);
  assert.match(RUNTIME_JS, /public\/sessions/); assert.match(RUNTIME_JS, /x-session-token/);
  assert.deepEqual(JSON.parse(r.files.get("runtime-config.json")), { cloudUrl: "https://excelpro-api.berkios.online", appId: "abcd1234efgh" });
  assert.equal(r.warnings.some((w) => /non publiée/.test(w)), false);
});

test("site : projet RunApp sans publication → avertissement, pas de crash", () => {
  const r = generateSiteFiles({ project: project(runApp), runtime: { cloudUrl: "https://x", appId: null, warning: "non publiée !" } });
  assert.ok(r.warnings.includes("non publiée !"));
});

test("site : un projet classique n'embarque pas de runtime", () => {
  const r = generateSiteFiles({ project: project() });
  assert.equal(r.files.has("runtime.js"), false);
});

test("resolveRuntimeConfig : null / appId fourni / publication avec jeton / sans rien", async () => {
  assert.equal(await resolveRuntimeConfig(project(), {}), null);
  assert.deepEqual(await resolveRuntimeConfig(project(runApp), { appId: "zz", cloudUrl: "https://c/" }), { cloudUrl: "https://c", appId: "zz", published: false });
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push({ url, auth: init.headers.Authorization }); return { ok: true, json: async () => ({ app_id: "newapp12345" }) }; };
  const r = await resolveRuntimeConfig(project({ ...runApp, ...book }), { token: "tok" }, { fetchImpl });
  assert.equal(r.appId, "newapp12345"); assert.equal(r.published, true);
  assert.equal(sent[0].url, "https://excelpro-api.berkios.online/api/v1/runtime/apps"); assert.equal(sent[0].auth, "Bearer tok");
  const none = await resolveRuntimeConfig(project(runApp), {});
  assert.equal(none.appId, null); assert.match(none.warning, /publié/);
});

test("publication refusée → erreur explicite ; HTTP clair refusé", async () => {
  await assert.rejects(publishRunAppToCloud(project({ ...runApp, ...book }), { token: "t", fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ detail: "Jeton invalide" }) }) }), /Jeton invalide/);
  await assert.rejects(publishRunAppToCloud(project({ ...runApp, ...book }), { token: "t", cloudUrl: "http://evil.example" }), /HTTPS/);
});

test("flutter : config RunApp et client Dart générés", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-flutter-"));
  try {
    await generateFlutterProject(project({ ...runApp, targets: ["windows"], widgets }), dir, null, { runtime: { cloudUrl: "https://excelpro-api.berkios.online", appId: "abcd1234efgh" } });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "assets/runapp_config.json"), "utf8")).appId, "abcd1234efgh");
    assert.ok(fs.existsSync(path.join(dir, "lib/berkios_runapp.dart")));
    const pub = fs.readFileSync(path.join(dir, "pubspec.yaml"), "utf8");
    assert.match(pub, /http: \^1/); assert.match(pub, /assets\/runapp_config\.json/);
    const main = fs.readFileSync(path.join(dir, "lib/main.dart"), "utf8");
    assert.match(main, /berkios_runapp\.dart/); assert.match(main, /runtimeAction/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
