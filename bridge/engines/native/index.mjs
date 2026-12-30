// Moteur « native » — hôte Rust (WebView système) + lecteur BERKIOS + projet, en UN SEUL .exe.
// Aucune compilation à la génération : on copie l'hôte précompilé et on lui ajoute un paquet BKSP.
import { access, copyFile, readFile, readdir, stat, writeFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appendPack } from "./pack.mjs";
import { preparePlayerHtml, projectToScript, safeFileName } from "../common/player.mjs";
import { brandExecutable } from "../common/branding.mjs";
import { prepareIcons } from "../common/icon.mjs";
import { resolvePlayer, loadRcedit, engineHome } from "../common/runtime.mjs";
import { createUniqueDir } from "../../folder-picker.mjs";
import { buildWindowsInstaller } from "../../installer.mjs";
import { buildRunAppPackage } from "../../../excel_engine/src/runapp-package.mjs";

export const ENGINE_ID = "native";
export const ENGINE_VERSION = "0.1.0";
export const SUPPORTED_TARGETS = ["windows"];
const here = path.dirname(fileURLToPath(import.meta.url));
const has = async (p) => { try { await access(p); return true; } catch { return false; } };

/** Dossier de compilation de l'hôte (hors du dossier d'installation : toujours inscriptible). */
export const nativeHostTargetDir = (env = process.env) => path.join(engineHome(env), "native-host", "target");

/**
 * Localise berkios-host.exe : BERKIOS_NATIVE_HOST, puis bin/ du moteur (fourni par l'installation), puis la
 * compilation faite automatiquement par ensureNativeHost, puis la sortie de `cargo build --release` du dépôt.
 */
export async function resolveNativeHost(env = process.env) {
  const candidates = [
    env.BERKIOS_NATIVE_HOST,
    path.join(here, "bin", "berkios-host.exe"),
    path.join(nativeHostTargetDir(env), "release", "berkios-host.exe"),
    path.resolve(here, "..", "..", "..", "host", "target", "release", "berkios-host.exe"),
  ].filter(Boolean).map((p) => path.resolve(p));
  for (const exe of candidates) if (await has(exe)) return { ok: true, exe };
  return {
    ok: false, reason: "native_host_missing",
    message: "Hôte natif introuvable (berkios-host.exe).",
  };
}

const BUILD_TIMEOUT_MS = 30 * 60 * 1000;
let hostBuild = null;

function runCargo(args, cwd, env) {
  return new Promise((resolve) => {
    let output = ""; let settled = false;
    const finish = (r) => { if (settled) return; settled = true; clearTimeout(timer); resolve(r); };
    // Commande fixe, aucune donnée du projet : pas de shell nécessaire (cargo.exe est dans le PATH).
    const child = spawn("cargo", args, { cwd, windowsHide: true, env });
    const timer = setTimeout(() => { child.kill(); finish({ ok: false, output: `${output}\nDélai dépassé.` }); }, BUILD_TIMEOUT_MS);
    child.stdout?.on("data", (b) => { output = (output + b.toString()).slice(-8000); });
    child.stderr?.on("data", (b) => { output = (output + b.toString()).slice(-8000); });
    child.on("error", (e) => finish({ ok: false, notFound: e?.code === "ENOENT", output: `${output}\n${e.message}` }));
    child.on("close", (code) => finish({ ok: code === 0, output }));
  });
}

/**
 * Comme resolveNativeHost, mais compile l'hôte en arrière-plan s'il manque et que ses sources sont présentes
 * (poste de développement avec Rust). Une installation de production fournit berkios-host.exe dans
 * engines/native/bin : dans ce cas il n'y a rien à compiler. Une seule compilation à la fois.
 */
export async function ensureNativeHost(env = process.env, deps = {}) {
  const found = await (deps.resolveNativeHost || resolveNativeHost)(env);
  if (found.ok) return found;
  const srcDir = path.resolve(env.BERKIOS_HOST_SRC || path.join(here, "..", "..", "..", "host"));
  if (!(await has(path.join(srcDir, "Cargo.toml")))) {
    return { ok: false, reason: "native_host_not_bundled", message: "L'hôte natif n'est pas inclus dans cette installation de BERKIOS. Utilisez le moteur natif Rust ou Flutter, ou réinstallez une version complète." };
  }
  hostBuild ||= (async () => {
    const cargo = deps.runCargo || runCargo;
    const r = await cargo(["build", "--release", "-p", "berkios-host"], srcDir, { ...env, CARGO_TARGET_DIR: nativeHostTargetDir(env) });
    if (!r.ok) {
      return r.notFound
        ? { ok: false, reason: "rust_missing", message: "La préparation de l'hôte natif demande Rust (non détecté sur ce poste). Installez-le depuis https://rustup.rs puis relancez la génération." }
        : { ok: false, reason: "native_host_build_failed", message: `Compilation automatique de l'hôte natif impossible.\n${String(r.output || "").slice(-3000)}` };
    }
    return (deps.resolveNativeHost || resolveNativeHost)(env);
  })().finally(() => { hostBuild = null; });
  return hostBuild;
}

async function walk(dir, base = dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, base, out);
    else if (e.isFile()) out.push({ path: path.relative(base, p).split(path.sep).join("/"), data: await readFile(p) });
  }
  return out;
}

/** Entrées du paquet : lecteur compilé (index.html préparé) + projet + configuration. Fonction testable sans Windows. */
export async function collectEntries({ project, playerDist }) {
  const entries = (await walk(playerDist)).filter((e) => e.path !== "berkios-player.js" && e.path !== "app.json" && e.path !== "icon.png");
  const idx = entries.find((e) => e.path === "index.html");
  if (!idx) throw Object.assign(new Error("Lecteur BERKIOS sans index.html."), { code: "ENGINE_PLAYER_MISSING" });
  idx.data = Buffer.from(preparePlayerHtml(idx.data.toString("utf8")), "utf8");
  const icons = prepareIcons(project.icon);
  const interfaces = Array.isArray(project.interfaces) ? project.interfaces : [];
  const mainInterface = interfaces.find((i) => i.id === project.mainInterfaceId) || interfaces.find((i) => i.kind === "page") || null;
  const canvas = mainInterface?.canvas || project.canvas || {};
  const ws = mainInterface?.windowSettings || {};
  entries.push({ path: "berkios-player.js", data: projectToScript(project) });
  entries.push({ path: "app.json", data: JSON.stringify({
    appName: String(project.name || "Application BERKIOS"), width: Number(canvas.width) || 1024, height: Number(canvas.height) || 720,
    minWidth: Number(ws.minWidth) > 0 ? Number(ws.minWidth) : 320, minHeight: Number(ws.minHeight) > 0 ? Number(ws.minHeight) : 280,
    maxWidth: Number(ws.maxWidth) > 0 ? Number(ws.maxWidth) : 0, maxHeight: Number(ws.maxHeight) > 0 ? Number(ws.maxHeight) : 0,
    resizable: ws.fixedSize === true ? false : ws.resizable !== false, fixedSize: ws.fixedSize === true,
    fullscreen: ws.fullscreen === true, frameless: ws.frameless === true || ws.showTitleBar === false,
    positionX: Number.isFinite(Number(ws.positionX)) ? Number(ws.positionX) : null,
    positionY: Number.isFinite(Number(ws.positionY)) ? Number(ws.positionY) : null,
    state: ["normal", "minimized", "maximized"].includes(ws.state) ? ws.state : "normal",
    engine: "berkios-native", engineVersion: ENGINE_VERSION }) });
  if (icons.png) entries.push({ path: "icon.png", data: icons.png });
  return { entries, icons };
}

/** Runtime Windows attendu : BERKIOS_RUNAPP_RUNNER_WIN32, sinon bridge/runtime/runapp/win32/excelpro-runner.exe. */
/** Le classeur d'origine vit dans app.runapp : inutile (et lourd) de le dupliquer dans le projet du lecteur. */
export function withoutOriginalBytes(project) {
  const original = project?.excelImport?.original;
  if (!original?.contentBase64) return project;
  const { contentBase64, ...rest } = original;
  return { ...project, excelImport: { ...project.excelImport, original: { ...rest, storage: "runapp-package" } } };
}

export async function packRunApp({ project, appDir, env = process.env }) {
  if (!project?.runApp) return { ok: true, included: false };
  const runner = env.BERKIOS_RUNAPP_RUNNER_WIN32 || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "runtime", "runapp", "win32", "excelpro-runner.exe");
  try { await access(runner); } catch {
    return { ok: false, message: "Ce projet contient du VBA/des macros exécutés par RunApp, mais le runtime Windows (excelpro-runner.exe) est introuvable. Définissez BERKIOS_RUNAPP_RUNNER_WIN32 ou placez-le dans bridge/runtime/runapp/win32/." };
  }
  let pkg;
  try { pkg = buildRunAppPackage(project); } catch (error) { return { ok: false, message: error.message }; }
  await writeFile(path.join(appDir, "app.runapp"), pkg.buffer);
  await mkdir(path.join(appDir, "runtime"), { recursive: true });
  await copyFile(runner, path.join(appDir, "runtime", "excelpro-runner.exe"));
  return { ok: true, included: true, files: pkg.files };
}

export async function buildWithNativeEngine({ project, envelope, outputDir, target, deps = {} }) {
  if (!SUPPORTED_TARGETS.includes(target)) {
    return { ok: false, status: 400, error: "engine_target_not_supported", message: `Le moteur natif ne génère pas encore la cible « ${target} ». Choisissez Flutter pour Android.` };
  }
  const host = await (deps.ensureNativeHost || ensureNativeHost)(process.env, deps);
  if (!host.ok) return { ok: false, status: 424, error: `engine_${host.reason}`, message: host.message };
  const player = await (deps.resolvePlayer || resolvePlayer)();
  if (!player.ok) return { ok: false, status: 424, error: `engine_${player.reason}`, message: player.message };

  const appName = String(project.name || "Application BERKIOS");
  const base = safeFileName(project.name);
  const version = /^\d+\.\d+\.\d+$/.test(String(project.appVersion || "")) ? project.appVersion : "1.0.0";
  const root = await createUniqueDir(outputDir, `${base}-windows-native`);
  const appDir = path.join(root, "app");
  await mkdir(appDir, { recursive: true });

  // RunApp : le VBA/les macros du classeur importé ne sont jamais traduits ; l'application embarque le paquet et le runtime.
  const runApp = await (deps.packRunApp || packRunApp)({ project, appDir, env: process.env });
  if (!runApp.ok) return { ok: false, status: 424, error: "engine_runapp_runtime_missing", message: runApp.message };

  const { entries, icons } = await collectEntries({ project: runApp.included ? withoutOriginalBytes(project) : project, playerDist: player.dist });
  const exeName = `${base}.exe`; const exePath = path.join(appDir, exeName);
  await writeFile(exePath, appendPack(await readFile(host.exe), entries));

  let iconIco = null;
  if (icons.ico) { iconIco = path.join(root, "app_icon.ico"); await writeFile(iconIco, icons.ico); }
  // rcedit modifie les ressources PE ; le paquet est à la fin du fichier, hors des sections PE : il est conservé
  // seulement si rcedit ne réécrit pas le fichier. On re-vérifie donc et, au besoin, on ré-appose le paquet.
  const rcedit = deps.rcedit !== undefined ? deps.rcedit : await loadRcedit();
  const branding = await brandExecutable({ exePath, iconIco, appName, version, company: project.author, rcedit });
  await ensurePackSurvives(exePath, host.exe, entries);
  await writeFile(path.join(root, "source.berkios"), JSON.stringify(envelope, null, 2), { mode: 0o600 });

  const installer = await (deps.buildWindowsInstaller || buildWindowsInstaller)({
    projectDir: root, sourceDir: appDir, outputDir: path.join(root, "installer"), executableName: exeName,
    iconPath: iconIco, appName, version, publisher: project.author || undefined,
    appId: project.androidPackageId || undefined,
    brandStub: (stubPath) => brandExecutable({ exePath: stubPath, iconIco, appName, version, company: project.author, rcedit }),
  });
  const warnings = [...(icons.warning ? [icons.warning] : []), ...(installer.warnings || [])];
  if (branding.status !== "succeeded") warnings.push(branding.message);
  const size = (await stat(exePath)).size;
  return {
    ok: true, status: 201, engine: ENGINE_ID, engineVersion: ENGINE_VERSION, target,
    outputDirectory: root, appDirectory: appDir, exePath, exeSizeBytes: size, installer, branding, warnings,
    message: installer.status === "succeeded" ? "Application Windows native (exécutable unique) et installateur créés." : "Application Windows native créée (installateur non créé : voir les détails).",
  };
}

/** Si la personnalisation de l'EXE a effacé le paquet, on reconstruit : exe personnalisé (sans paquet) + paquet. */
export async function ensurePackSurvives(exePath, hostExe, entries) {
  const { readPack } = await import("./pack.mjs");
  const bytes = await readFile(exePath);
  let ok = false;
  try { ok = readPack(bytes) instanceof Map; } catch { ok = false; }
  if (ok) return false;
  await writeFile(exePath, appendPack(bytes, entries));
  return true;
}
