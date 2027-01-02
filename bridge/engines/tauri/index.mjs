// Moteur « tauri » — projet Tauri 2 qui embarque le lecteur BERKIOS et le projet, sans traduction en Dart.
// Bureau (Windows, Linux, macOS) et Android ; la cible Web est le lecteur statique seul.
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectEntries } from "../native/index.mjs";
import { safeFileName } from "../common/player.mjs";
import { resolvePlayer } from "../common/runtime.mjs";
import { createUniqueDir } from "../../folder-picker.mjs";

export const ENGINE_ID = "tauri";
export const ENGINE_VERSION = "0.1.0";
export const SUPPORTED_TARGETS = ["windows", "linux", "macos", "android-apk", "android-aab", "web"];
const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ICON = path.join(here, "..", "..", "assets", "default_app_icon.png");
const DESKTOP_HOSTS = { windows: "win32", linux: "linux", macos: "darwin" };
const HOST_NAMES = { win32: "Windows", linux: "Linux", darwin: "macOS" };
const BUILD_TIMEOUT_MS = 45 * 60 * 1000;
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; font-src 'self' data:; media-src 'self' data: blob: https: http:; connect-src 'self' ipc: http://ipc.localhost http://127.0.0.1:* http://localhost:* https:; frame-src 'self' blob: data: about:; object-src 'none'; base-uri 'self'";

const ascii = (v) => String(v || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Nom de paquet Cargo : minuscules, chiffres et tirets, commence par une lettre. */
export function crateName(name) {
  const n = ascii(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
  return /^[a-z]/.test(n) ? n : `app-${n || "berkios"}`;
}

/** Identifiant valable à la fois pour Tauri et Android (pas de tiret, segments commençant par une lettre). */
export function appIdentifier(project) {
  const given = String(project.androidPackageId || "");
  if (/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(given)) return given;
  return `com.berkios.apps.${crateName(project.name).replace(/-/g, "")}`;
}

/** Fichiers du projet Tauri (hors lecteur et icône). Fonction pure, testable sans Rust. */
export function tauriProjectFiles({ project, window }) {
  const name = crateName(project.name);
  const version = /^\d+\.\d+\.\d+$/.test(String(project.appVersion || "")) ? project.appVersion : "1.0.0";
  const title = String(project.name || "Application BERKIOS").trim() || "Application BERKIOS";
  const win = { label: "main", title, width: window.width, height: window.height, minWidth: window.minWidth, minHeight: window.minHeight,
    resizable: window.resizable, fullscreen: window.fullscreen, decorations: !window.frameless, maximized: window.state === "maximized" };
  if (window.maxWidth) win.maxWidth = window.maxWidth;
  if (window.maxHeight) win.maxHeight = window.maxHeight;
  const conf = {
    $schema: "https://schema.tauri.app/config/2",
    // Le nom du produit devient un nom de fichier : caractères interdits retirés.
    productName: title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").trim() || name,
    version, identifier: appIdentifier(project),
    build: { frontendDist: "../dist" },
    app: { withGlobalTauri: false, windows: [win], security: { csp: CSP, dangerousDisableAssetCspModification: ["style-src"] } },
    bundle: { active: true, targets: "all", icon: ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"] },
  };
  const json = (v) => `${JSON.stringify(v, null, 2)}\n`;
  return {
    "src-tauri/tauri.conf.json": json(conf),
    "src-tauri/capabilities/default.json": json({ identifier: "default", windows: ["main"], permissions: ["core:default"] }),
    "src-tauri/Cargo.toml": `[package]
name = "${name}"
version = "${version}"
edition = "2021"

[lib]
name = "app_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }

[profile.release]
codegen-units = 1
lto = true
opt-level = "s"
panic = "abort"
strip = true
`,
    "src-tauri/build.rs": "fn main() {\n    tauri_build::build()\n}\n",
    "src-tauri/src/lib.rs": `#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
`,
    "src-tauri/src/main.rs": "#![cfg_attr(not(debug_assertions), windows_subsystem = \"windows\")]\n\nfn main() {\n    app_lib::run()\n}\n",
  };
}

/** Commandes « cargo tauri … » à lancer pour une cible, dans l'ordre. */
export function buildSteps(target, buildMode = "release") {
  const debug = buildMode === "debug" ? ["--debug"] : [];
  const icon = ["tauri", "icon", "app-icon.png"];
  if (target.startsWith("android-")) {
    return [["tauri", "android", "init", "--ci"], icon, ["tauri", "android", "build", target === "android-aab" ? "--aab" : "--apk", ...debug]];
  }
  return [icon, ["tauri", "build", ...debug]];
}

function runCargo(args, cwd) {
  return new Promise((resolve) => {
    let output = "", settled = false;
    const finish = (ok) => { if (settled) return; settled = true; clearTimeout(timer); resolve({ ok, output }); };
    // Arguments fixes, aucune donnée du projet : pas de shell.
    const child = spawn("cargo", args, { cwd, windowsHide: true, env: process.env });
    const timer = setTimeout(() => { child.kill(); output += "\nDélai dépassé."; finish(false); }, BUILD_TIMEOUT_MS);
    const keep = (b) => { output = (output + b.toString()).slice(-8000); };
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    child.on("error", (e) => { output += `\n${e.message}`; finish(false); });
    child.on("close", (code) => finish(code === 0));
  });
}

/** Raison qui empêche de compiler ici, ou null. */
export async function toolchainProblem(target, { platform = process.platform, env = process.env, run = runCargo } = {}) {
  const host = DESKTOP_HOSTS[target];
  if (host && host !== platform) return `La cible ${HOST_NAMES[host]} se compile sur un ordinateur ${HOST_NAMES[host]} : copiez-y le projet généré.`;
  if (!(await run(["tauri", "--version"], here)).ok) return "Tauri CLI introuvable. Installez Rust (https://rustup.rs) puis : cargo install tauri-cli --version \"^2\" --locked";
  if (target.startsWith("android-")) {
    const missing = ["JAVA_HOME", "ANDROID_HOME", "NDK_HOME"].filter((k) => !env[k]);
    if (missing.length) return `Android : variable(s) à définir : ${missing.join(", ")}. Ajoutez aussi les cibles Rust : rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`;
  }
  return null;
}

export async function buildWithTauriEngine({ project, envelope, outputDir, target, buildMode = "release", deps = {} }) {
  if (!SUPPORTED_TARGETS.includes(target)) {
    return { ok: false, status: 400, error: "engine_target_not_supported", message: `Le moteur Tauri ne génère pas la cible « ${target} ».` };
  }
  if (project.runApp) {
    return { ok: false, status: 422, error: "engine_runapp_not_supported", message: "Ce projet exécute du VBA avec RunApp : le moteur Tauri ne l'embarque pas encore. Utilisez l'hôte natif (Windows)." };
  }
  const player = await (deps.resolvePlayer || resolvePlayer)();
  if (!player.ok) return { ok: false, status: 424, error: `engine_${player.reason}`, message: player.message };

  const { entries, icons } = await collectEntries({ project, playerDist: player.dist });
  const config = JSON.parse(entries.find((e) => e.path === "app.json").data);
  const root = await createUniqueDir(outputDir, `${safeFileName(project.name)}-${target === "web" ? "web" : "tauri"}`);
  const write = async (relative, data) => {
    const file = path.join(root, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  };
  const dist = target === "web" ? "web" : "dist";
  for (const e of entries) if (e.path !== "app.json" && e.path !== "icon.png") await write(path.join(dist, e.path), e.data);
  await write("source.berkios", JSON.stringify(envelope, null, 2));
  const base = { ok: true, status: 201, engine: ENGINE_ID, engineVersion: ENGINE_VERSION, target, outputDirectory: root };
  if (target === "web") return { ...base, compiled: true, webDirectory: path.join(root, "web"), warnings: [], message: "Application web créée." };

  for (const [relative, text] of Object.entries(tauriProjectFiles({ project, window: config }))) await write(relative, text);
  await write("app-icon.png", icons.png || await readFile(DEFAULT_ICON));
  const steps = buildSteps(target, buildMode);
  const commands = steps.map((args) => `cargo ${args.join(" ")}`);
  await write("README.txt", `${project.name} — projet Tauri 2\n\nDans ce dossier :\n${commands.map((c) => `  ${c}`).join("\n")}\n\n(« android init » n'est à lancer qu'une fois.)\n`);

  const warnings = icons.warning ? [icons.warning] : [];
  const problem = await (deps.toolchainProblem || toolchainProblem)(target);
  if (problem) {
    return { ...base, compiled: false, commands, warnings: [...warnings, problem], message: "Projet Tauri créé, mais pas encore compilé." };
  }
  const run = deps.run || runCargo;
  let log = "";
  for (const args of steps) {
    const r = await run(args, root);
    log = r.output;
    if (!r.ok) return { ok: false, status: 502, error: "engine_tauri_build_failed", message: `Échec de « cargo ${args.join(" ")} » dans ${root}\n${r.output.slice(-3000)}` };
  }
  const artifacts = target.startsWith("android-")
    ? path.join(root, "src-tauri", "gen", "android", "app", "build", "outputs", target === "android-aab" ? "bundle" : "apk")
    : path.join(root, "src-tauri", "target", buildMode === "debug" ? "debug" : "release", "bundle");
  if (target === "android-apk" && buildMode !== "debug") warnings.push("Un APK « release » doit être signé avant de pouvoir être installé. Pour un essai, générez en mode Debug.");
  return { ...base, compiled: true, commands, artifactsDirectory: artifacts, logTail: log, warnings, message: "Application Tauri compilée." };
}
