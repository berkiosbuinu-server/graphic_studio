import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildWindowsInstaller, ensureSetupEngine, makeSetupPlan, packageId, safeVersion } from "../installer.mjs";

const temp = () => mkdtemp(path.join(os.tmpdir(), "bksetup-"));
const okEngine = async () => ({ ok: true, bksp: "/x/bksp", stub: "/x/bksp-setup" });

test("identifiant de paquet stable et valide, version normalisée", () => {
  assert.equal(packageId("com.acme.stock", "Stock"), "com.acme.stock");
  assert.equal(packageId("gestion_de_stock", "Gestion de stock"), "com.berkios.gestion_de_stock");
  assert.equal(packageId(undefined, "Gestion des clients — été"), "com.berkios.gestion_des_clients_ete");
  assert.equal(safeVersion("2.1.0"), "2.1.0");
  assert.equal(safeVersion("v2"), "1.0.0");
});

test("plan d'installation : par utilisateur par défaut, machine sur demande", () => {
  assert.equal(makeSetupPlan({}).format, "BERKIOS_SETUP_BUILD_PLAN");
  assert.equal(makeSetupPlan({}).installer.scope, "user");
  assert.equal(makeSetupPlan({ BERKIOS_SETUP_SCOPE: "machine" }).installer.scope, "machine");
});

test("pack puis build-setup, avec les noms de fichiers attendus", async () => {
  const dir = await temp();
  const calls = [];
  const result = await buildWindowsInstaller({
    projectDir: dir, appName: "Gestion de stock", version: "1.2.3", appId: "gestion_de_stock", env: {},
    deps: { ensureSetupEngine: okEngine, runner: async (cmd, args) => { calls.push([cmd, args]); return { ok: true, code: 0, output: "" }; } },
  });
  assert.equal(result.status, "succeeded");
  assert.match(result.installerPath, /Gestion_de_stock_Setup_1\.2\.3\.exe$/);
  assert.match(result.packagePath, /Gestion_de_stock_1\.2\.3\.bksp$/);
  assert.deepEqual(calls.map(([, a]) => a[0]), ["pack", "build-setup"]);
  const pack = calls[0][1];
  assert.equal(pack[pack.indexOf("--id") + 1], "com.berkios.gestion_de_stock");
  assert.equal(pack[pack.indexOf("--entrypoint") + 1], "gestion_de_stock.exe");
  assert.equal(calls[1][1].at(-1), "/x/bksp-setup");
  const plan = JSON.parse(await readFile(path.join(dir, "build", "installer", "setup-plan.json"), "utf8"));
  assert.equal(plan.installer.createUninstaller, true);
  await rm(dir, { recursive: true, force: true });
});

test("échec du paquet signalé, moteur absent = étape ignorée", async () => {
  const dir = await temp();
  const failed = await buildWindowsInstaller({ projectDir: dir, appName: "A", env: {},
    deps: { ensureSetupEngine: okEngine, runner: async () => ({ ok: false, code: 1, output: "boom" }) } });
  assert.equal(failed.status, "failed");
  assert.equal(failed.logTail, "boom");
  const skipped = await buildWindowsInstaller({ projectDir: dir, appName: "A", env: {},
    deps: { ensureSetupEngine: async () => ({ ok: false, reason: "rust_missing", message: "Rust absent." }) } });
  assert.equal(skipped.status, "skipped");
  assert.equal(skipped.reason, "rust_missing");
  await rm(dir, { recursive: true, force: true });
});

test("moteur : compilation par Cargo dans un dossier de sortie séparé", async () => {
  const dir = await temp();
  await mkdir(path.join(dir, "setup", "engine"), { recursive: true });
  await writeFile(path.join(dir, "setup", "engine", "Cargo.toml"), "");
  const env = { BERKIOS_SETUP_DIR: path.join(dir, "setup"), BERKIOS_SETUP_TARGET_DIR: path.join(dir, "target") };
  const ext = process.platform === "win32" ? ".exe" : "";
  const engine = await ensureSetupEngine({ env, runner: async (cmd, args, options) => {
    assert.equal(cmd, "cargo");
    const release = path.join(options.env.CARGO_TARGET_DIR, "release");
    await mkdir(release, { recursive: true });
    for (const name of ["bksp", "bksp-setup"]) await writeFile(path.join(release, name + ext), "");
    return { ok: true, code: 0, output: "" };
  } });
  assert.equal(engine.ok, true);
  assert.match(engine.stub, /bksp-setup/);
  const missing = await ensureSetupEngine({ env: { ...env, BERKIOS_SETUP_TARGET_DIR: path.join(dir, "vide") },
    runner: async () => ({ ok: false, notFound: true, output: "" }) });
  assert.equal(missing.reason, "rust_missing");
  await rm(dir, { recursive: true, force: true });
});
