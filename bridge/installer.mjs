// Installateur Windows de BERKIOS GRAPHIC : BERKIOS SETUP (dossier berkios_setup/), à la place d'Inno Setup.
// Fichier autonome : le Bridge le copie dans les projets Flutter générés (build-installer.mjs).
import { mkdir, writeFile, readFile, copyFile, access, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const EXE = process.platform === "win32" ? ".exe" : "";
const has = async (p) => { try { await access(p); return true; } catch { return false; } };

export const safeFile = (value) => String(value || "BerkiosApp").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "BerkiosApp";
export const safeVersion = (value) => /^\d+\.\d+\.\d+$/.test(String(value || "")) ? String(value) : "1.0.0";

/** Identifiant stable d'une version à l'autre (dossier d'installation, registre, Store). */
export function packageId(appId, appName) {
  const given = String(appId || "");
  if (given.includes(".") && /^[A-Za-z0-9][A-Za-z0-9._-]{2,127}$/.test(given)) return given;
  return `com.berkios.${safeFile(given || appName).toLowerCase()}`;
}

export function makeSetupPlan(env = process.env) {
  return {
    format: "BERKIOS_SETUP_BUILD_PLAN", planVersion: "1.0",
    installer: {
      scope: env.BERKIOS_SETUP_SCOPE === "machine" ? "machine" : "user",
      desktopShortcut: true, startMenuShortcut: true, createUninstaller: true,
    },
    prerequisites: [], fileAssociations: [], services: [],
  };
}

/** Dossier berkios_setup/ : variable d'environnement, fichier laissé par le Bridge, puis voisin du Bridge. */
export async function findSetupDir(projectDir, env = process.env) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  let recorded = null;
  if (projectDir) {
    try { recorded = JSON.parse(await readFile(path.join(projectDir, "berkios-setup.json"), "utf8")).setupDir; } catch {}
  }
  for (const dir of [env.BERKIOS_SETUP_DIR, recorded, path.resolve(here, "..", "berkios_setup")]) {
    if (dir && await has(path.join(dir, "engine", "Cargo.toml"))) return path.resolve(dir);
  }
  return null;
}

/** Compilation hors du dossier d'installation, qui peut être en lecture seule. */
export function setupTargetDir(env = process.env) {
  if (env.BERKIOS_SETUP_TARGET_DIR) return path.resolve(env.BERKIOS_SETUP_TARGET_DIR);
  return path.join(env.LOCALAPPDATA || path.join(os.homedir(), ".berkios"), "BERKIOS", "setup-target");
}

function run(command, args, { cwd, env, timeoutMs = 30 * 60 * 1000 } = {}) {
  return new Promise((resolve) => {
    let output = ""; let settled = false;
    const finish = (r) => { if (settled) return; settled = true; clearTimeout(timer); resolve({ ...r, output: r.output ?? output }); };
    const child = spawn(command, args, { cwd, env, windowsHide: true, shell: false });
    const timer = setTimeout(() => { child.kill(); finish({ ok: false, code: null, output: `${output}\nDélai dépassé.` }); }, timeoutMs);
    child.stdout?.on("data", (b) => { output = (output + b.toString()).slice(-16000); });
    child.stderr?.on("data", (b) => { output = (output + b.toString()).slice(-16000); });
    child.on("error", (e) => finish({ ok: false, code: null, notFound: e.code === "ENOENT", output: `${output}\n${e.message}` }));
    child.on("close", (code) => finish({ ok: code === 0, code }));
  });
}

let engineBuild = null;

/** bksp et bksp-setup : précompilés si possible, sinon compilés une seule fois avec Cargo. */
export async function ensureSetupEngine({ projectDir, env = process.env, runner = run } = {}) {
  const pair = async (bksp) => {
    const stub = path.join(path.dirname(bksp), `bksp-setup${EXE}`);
    return (await has(bksp)) && (await has(stub)) ? { ok: true, bksp, stub } : null;
  };
  if (env.BERKIOS_BKSP_PATH) {
    return (await pair(path.resolve(env.BERKIOS_BKSP_PATH)))
      || { ok: false, reason: "bksp_not_found", message: "BERKIOS_BKSP_PATH doit désigner bksp, avec bksp-setup dans le même dossier." };
  }
  const setupDir = await findSetupDir(projectDir, env);
  if (setupDir) {
    const bundled = await pair(path.join(setupDir, "bin", `bksp${EXE}`));
    if (bundled) return bundled;
  }
  const targetDir = setupTargetDir(env);
  const built = path.join(targetDir, "release", `bksp${EXE}`);
  if (!setupDir) {
    return (await pair(built)) || { ok: false, reason: "berkios_setup_not_found", message: "Dossier berkios_setup introuvable. Définissez BERKIOS_SETUP_DIR." };
  }
  // Cargo est relancé à chaque fois : immédiat si rien n'a changé, et un moteur modifié est pris en compte.
  engineBuild ||= runner("cargo", ["build", "--release"], { cwd: path.join(setupDir, "engine"), env: { ...env, CARGO_TARGET_DIR: targetDir } })
    .finally(() => { engineBuild = null; });
  const result = await engineBuild;
  if (result.ok) {
    return (await pair(built)) || { ok: false, reason: "engine_build_incomplete", message: "Compilation de BERKIOS SETUP terminée sans produire bksp." };
  }
  if (result.notFound) {
    return (await pair(built)) || { ok: false, reason: "rust_missing", message: "BERKIOS SETUP n'est pas encore compilé et Rust est introuvable. Installez Rust (https://rustup.rs) ou lancez berkios_setup\\build-engine.bat sur un poste équipé." };
  }
  return { ok: false, reason: "engine_build_failed", message: `Compilation de BERKIOS SETUP impossible.\n${String(result.output).slice(-3000)}`, output: result.output };
}

export async function buildWindowsInstaller({ projectDir, appName, version, appId, publisher, sourceDir, outputDir: outputDirOverride, executableName, iconPath, brandStub, env = process.env, deps = {} }) {
  // Valeurs par défaut : projet Flutter. Le moteur natif fournit ses propres dossiers et son EXE.
  const releaseDir = sourceDir || path.join(projectDir, "build", "windows", "x64", "runner", "Release");
  const exeName = executableName || `${appId || safeFile(appName).toLowerCase()}.exe`;
  const outputDir = outputDirOverride || path.join(projectDir, "build", "installer");
  const runner = deps.runner || run;
  const engine = await (deps.ensureSetupEngine || ensureSetupEngine)({ projectDir, env, runner });
  if (!engine.ok) {
    return { status: "skipped", reason: engine.reason, message: `Application créée, mais pas l'installateur. ${engine.message}`, logTail: engine.output };
  }

  const ver = safeVersion(version);
  const safe = safeFile(appName);
  const id = packageId(appId, appName);
  await mkdir(outputDir, { recursive: true });
  const planPath = path.join(outputDir, "setup-plan.json");
  const packagePath = path.join(outputDir, `${safe}_${ver}.bksp`);
  const installerPath = path.join(outputDir, `${safe}_Setup_${ver}.exe`);
  await writeFile(planPath, JSON.stringify(makeSetupPlan(env), null, 2), "utf8");
  await rm(installerPath, { force: true });

  const fail = (step, result) => ({ status: "failed", exitCode: result.code, logTail: result.output, installerPath: null, message: `BERKIOS SETUP : échec ${step}.` });
  const packed = await runner(engine.bksp, ["pack", "--source", releaseDir, "--output", packagePath,
    "--name", String(appName || "Application BERKIOS"), "--id", id, "--version", ver,
    "--publisher", String(publisher || "BERKIOS GRAPHIC"), "--entrypoint", exeName, "--plan", planPath], { env });
  if (!packed.ok) return fail("de la création du paquet .bksp", packed);

  let stub = engine.stub;
  const warnings = [];
  if (brandStub && iconPath) {
    // L'icône est posée sur une copie du programme d'installation AVANT d'y ajouter le paquet.
    const copy = path.join(outputDir, `setup-stub${EXE}`);
    await copyFile(engine.stub, copy);
    const branded = await brandStub(copy);
    if (branded?.status === "succeeded") stub = copy; else if (branded?.message) warnings.push(branded.message);
  }
  const built = await runner(engine.bksp, ["build-setup", packagePath, "--output", installerPath, "--stub", stub], { env });
  await rm(path.join(outputDir, `setup-stub${EXE}`), { force: true });
  if (!built.ok) return fail("de l'assemblage du Setup.exe", built);

  return { status: "succeeded", exitCode: 0, installerPath, packagePath, appId: id, warnings, logTail: `${packed.output}\n${built.output}`.trim(), message: "Installateur Windows créé avec BERKIOS SETUP." };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i];
    if (key?.startsWith("--")) args[key.slice(2)] = process.argv[i + 1];
  }
  buildWindowsInstaller({
    projectDir: path.resolve(args.project || process.cwd()),
    appName: args.name || "Application BERKIOS",
    version: args.version || "1.0.0",
    appId: args.id || "berkios_app",
    publisher: args.publisher,
  }).then((result) => {
    console.log(result.message);
    if (result.logTail) console.log(result.logTail);
    if (result.installerPath) console.log(`Installateur : ${result.installerPath}\nPaquet Store : ${result.packagePath}`);
    if (result.status !== "succeeded") process.exitCode = 1;
  }).catch((error) => { console.error(error); process.exitCode = 1; });
}
