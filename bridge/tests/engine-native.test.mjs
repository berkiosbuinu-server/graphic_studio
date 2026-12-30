import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { appendPack, buildPayload, buildFooter, readPack, cleanPath } from "../engines/native/pack.mjs";
import { buildWithNativeEngine, collectEntries, ensurePackSurvives, resolveNativeHost, ensureNativeHost } from "../engines/native/index.mjs";

const project = { name: "Gestion stock é", canvas: { width: 800, height: 600 }, widgets: [], appVersion: "2.1.0" };
async function fixture() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bk-native-"));
  const player = path.join(dir, "player"); await mkdir(path.join(player, "assets"), { recursive: true });
  await writeFile(path.join(player, "index.html"), "<html><head><script src=\"https://appsforoffice.microsoft.com/lib/1/hosted/office.js\"></script></head></html>");
  await writeFile(path.join(player, "assets", "a.js"), "1");
  const host = path.join(dir, "berkios-host.exe"); await writeFile(host, Buffer.from("MZ-host"));
  return { dir, player, host };
}

test("pack : aller-retour et refus des chemins dangereux", () => {
  const all = appendPack(Buffer.from("MZ"), [{ path: "a/b.js", data: "x" }, { path: "é.txt", data: Buffer.from([1, 2, 3]) }]);
  const m = readPack(all); assert.equal(m.get("a/b.js").toString(), "x"); assert.deepEqual([...m.get("é.txt")], [1, 2, 3]);
  for (const bad of ["../x", "/abs", "a\\b", "", "a/../b"]) assert.equal(cleanPath(bad), null, bad);
  assert.throws(() => buildPayload([{ path: "../x", data: "" }]));
  assert.throws(() => buildPayload([{ path: "a", data: "" }, { path: "a", data: "" }]));
  assert.throws(() => appendPack(all, []), /déjà un paquet/);
});
test("pack : corruption détectée", () => {
  const all = Buffer.from(appendPack(Buffer.from("MZ"), [{ path: "a", data: "hello" }]));
  all[all.length - 24 - 2] ^= 0xff;
  assert.throws(() => readPack(all), /Somme de contrôle/);
  assert.equal(readPack(Buffer.from("rien")), null);
});
test("collectEntries : retire Office.js, ajoute projet + config", async () => {
  const f = await fixture();
  try {
    const { entries } = await collectEntries({ project, playerDist: f.player });
    const by = new Map(entries.map((e) => [e.path, e.data]));
    assert.ok(!by.get("index.html").toString().includes("appsforoffice"));
    assert.match(by.get("index.html").toString(), /berkios-player\.js/);
    assert.match(by.get("berkios-player.js").toString(), /__BERKIOS_PLAYER__/);
    const config = JSON.parse(by.get("app.json"));
    assert.equal(config.appName, "Gestion stock é"); assert.equal(config.width, 800); assert.equal(config.height, 600);
    assert.equal(config.minWidth, 320); assert.equal(config.minHeight, 280); assert.equal(config.resizable, true);
    assert.equal(config.engine, "berkios-native"); assert.equal(config.engineVersion, "0.1.0");
    assert.ok(by.has("assets/a.js"));
  } finally { await rm(f.dir, { recursive: true, force: true }); }
});
test("build natif : un seul exe avec paquet, installateur simulé", async () => {
  const f = await fixture();
  try {
    let installerArgs;
    const r = await buildWithNativeEngine({
      project, envelope: { x: 1 }, outputDir: f.dir, target: "windows",
      deps: { resolveNativeHost: async () => ({ ok: true, exe: f.host }), resolvePlayer: async () => ({ ok: true, dist: f.player }), rcedit: null,
              buildWindowsInstaller: async (a) => { installerArgs = a; return { status: "succeeded" }; } },
    });
    assert.equal(r.ok, true); assert.equal(r.status, 201);
    assert.match(path.basename(r.exePath), /^Gestion_stock_e\.exe$/);
    const m = readPack(await readFile(r.exePath)); assert.ok(m.has("index.html") && m.has("project.json") === false && m.has("berkios-player.js"));
    assert.ok((await readFile(r.exePath)).subarray(0, 7).equals(Buffer.from("MZ-host")));
    assert.equal(installerArgs.executableName, "Gestion_stock_e.exe"); assert.equal(installerArgs.version, "2.1.0");
    assert.equal(r.branding.status, "skipped");
  } finally { await rm(f.dir, { recursive: true, force: true }); }
});
test("hôte manquant : erreur 424 explicite ; cible Android refusée", async () => {
  const miss = await buildWithNativeEngine({ project, envelope: {}, outputDir: os.tmpdir(), target: "windows", deps: { ensureNativeHost: async () => ({ ok: false, reason: "native_host_missing", message: "m" }) } });
  assert.equal(miss.status, 424); assert.equal(miss.error, "engine_native_host_missing");
  assert.equal((await buildWithNativeEngine({ project, envelope: {}, outputDir: os.tmpdir(), target: "android-apk" })).status, 400);
  assert.equal((await resolveNativeHost({ BERKIOS_NATIVE_HOST: "/nope/x.exe" })).reason ?? "found", "native_host_missing");
});
test("ensurePackSurvives : ré-appose le paquet si rcedit l'a effacé", async () => {
  const f = await fixture();
  try {
    const entries = [{ path: "index.html", data: "x" }];
    const exe = path.join(f.dir, "a.exe"); await writeFile(exe, Buffer.from("MZ-rewritten-without-pack"));
    assert.equal(await ensurePackSurvives(exe, f.host, entries), true);
    assert.ok(readPack(await readFile(exe)).has("index.html"));
    assert.equal(await ensurePackSurvives(exe, f.host, entries), false);
  } finally { await rm(f.dir, { recursive: true, force: true }); }
});

test("ensureNativeHost : compile l'hôte automatiquement (une seule fois pour des appels simultanés)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-nh-"));
  try {
    const src = path.join(dir, "host"); await mkdir(src); await writeFile(path.join(src, "Cargo.toml"), "[workspace]");
    const env = { BERKIOS_HOST_SRC: src, BERKIOS_ENGINE_HOME: path.join(dir, "home") };
    let built = false; let cargoCalls = 0; let cargoArgs = null; let cargoEnv = null;
    const deps = {
      resolveNativeHost: async () => built ? { ok: true, exe: "x.exe" } : { ok: false, reason: "native_host_missing", message: "m" },
      runCargo: async (args, cwd, e) => { cargoCalls++; cargoArgs = args; cargoEnv = e; await new Promise((r) => setTimeout(r, 20)); built = true; return { ok: true, output: "" }; },
    };
    const [a, b] = await Promise.all([ensureNativeHost(env, deps), ensureNativeHost(env, deps)]);
    assert.equal(a.ok, true); assert.equal(b.ok, true); assert.equal(cargoCalls, 1);
    assert.deepEqual(cargoArgs, ["build", "--release", "-p", "berkios-host"]);
    assert.ok(cargoEnv.CARGO_TARGET_DIR.startsWith(path.join(dir, "home")));
    assert.equal((await ensureNativeHost(env, deps)).ok, true); assert.equal(cargoCalls, 1); // déjà présent : pas de recompilation
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test("ensureNativeHost : sans sources (production) ou sans Rust, message clair sans build-host.bat", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-nh-"));
  try {
    const missing = { resolveNativeHost: async () => ({ ok: false, reason: "native_host_missing", message: "m" }) };
    const none = await ensureNativeHost({ BERKIOS_HOST_SRC: path.join(dir, "absent"), BERKIOS_ENGINE_HOME: dir }, missing);
    assert.equal(none.reason, "native_host_not_bundled"); assert.ok(!/build-host/.test(none.message));
    const src = path.join(dir, "host"); await mkdir(src); await writeFile(path.join(src, "Cargo.toml"), "[workspace]");
    const env = { BERKIOS_HOST_SRC: src, BERKIOS_ENGINE_HOME: dir };
    const noRust = await ensureNativeHost(env, { ...missing, runCargo: async () => ({ ok: false, notFound: true, output: "ENOENT" }) });
    assert.equal(noRust.reason, "rust_missing"); assert.ok(!/build-host/.test(noRust.message));
    const failed = await ensureNativeHost(env, { ...missing, runCargo: async () => ({ ok: false, output: "error[E0432]" }) });
    assert.equal(failed.reason, "native_host_build_failed"); assert.match(failed.message, /E0432/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

import { packRunApp, withoutOriginalBytes } from "../engines/native/index.mjs";
import { access as acc } from "node:fs/promises";

test("RunApp : sans runtime Windows, la génération est refusée (jamais d'application sans son VBA)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rapp-"));
  const project = { runApp: { format: "berkios.runapp" }, excelImport: { original: { fileName: "a.xlsx", storage: "embedded-base64", contentBase64: Buffer.from("PK").toString("base64") } }, excelTranslation: { macros: [] }, interfaces: [] };
  const r = await packRunApp({ project, appDir: dir, env: { BERKIOS_RUNAPP_RUNNER_WIN32: path.join(dir, "absent.exe") } });
  assert.equal(r.ok, false);
  assert.match(r.message, /excelpro-runner\.exe/);
});

test("RunApp : paquet et runtime sont copiés à côté de l'exécutable", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rapp-"));
  const fake = path.join(dir, "fake.exe"); await writeFile(fake, "MZ");
  const project = { runApp: { format: "berkios.runapp" }, excelImport: { original: { fileName: "a.xlsx", storage: "embedded-base64", contentBase64: Buffer.from("PK").toString("base64") } }, excelTranslation: { macros: [{ sourceFile: "M.bas", source: "Sub A()\nEnd Sub" }] }, interfaces: [] };
  const r = await packRunApp({ project, appDir: dir, env: { BERKIOS_RUNAPP_RUNNER_WIN32: fake } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.files, ["manifest.json", "book.xlsx", "vba/M.bas"]);
  await acc(path.join(dir, "app.runapp")); await acc(path.join(dir, "runtime", "excelpro-runner.exe"));
  assert.equal(withoutOriginalBytes(project).excelImport.original.contentBase64, undefined);
});
