// Prépare tout ce que `tauri dev` / `tauri build` attendent :
//   dist-studio/                       ← Studio compilé (../studio/dist)
//   dist-studio/editor/                ← BERKIOS Editor (../editor, construit par editor/scripts/build.mjs : aucune dépendance npm)
//   src-tauri/resources/bridge/        ← Bridge local (sans tests ni sorties)
//   src-tauri/resources/emulator/      ← service d’émulation Desktop (sessions, passerelle LAN, tunnel)
//   src-tauri/resources/compiler/      ← compilateur BERKIOS CODE (importé par le Bridge) + VERSION.txt + player/ (Studio compilé)
//   src-tauri/resources/examples/      ← projets d'exemple
//   src-tauri/resources/libraries-repo/ ← bibliothèques natives (kpartage, kconnect, berkrypt, passo, ftplab…) + dépendances npm de production
//   src-tauri/resources/runtime_flutter/lib/ ← runtime Dart copié dans chaque projet Flutter généré
//   src-tauri/resources/office-addin/pane/   ← volet du complément Excel
//   src-tauri/resources/bridge/engines/native/bin/berkios-host.exe ← hôte natif (compilé ici si Rust + Windows)
//   src-tauri/binaries/node-<triplet>  ← Node.js embarqué (sidecar qui exécute le Bridge)
// Contrôle final : le Bridge embarqué est démarré depuis la disposition préparée et /health doit répondre ; le runtime mobile est également vérifié.
// Options : --dev (le serveur Vite sert l'interface Tauri) ; --no-build (réutilise le dernier build du Studio) ;
//           --no-verify (saute le démarrage de contrôle du Bridge) ; --no-host (ne compile pas l'hôte natif).
import { cpSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { bridgeFilter, checkResources, compilerFilter, exampleFilter, librariesFilter, nodeVersionOk, officeAddinFilter, parseHostTriple, sidecarName } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, "..");
const root = path.join(app, "..");
const tauri = path.join(app, "src-tauri");
const dev = process.argv.includes("--dev");
const noBuild = process.argv.includes("--no-build");
const noVerify = process.argv.includes("--no-verify");
const noHost = process.argv.includes("--no-host");
const isWin = process.platform === "win32";

function fail(msg) { console.error(`\n✗ ${msg}\n`); process.exit(1); }
function step(msg) { console.log(`• ${msg}`); }

if (!nodeVersionOk(process.versions.node)) {
  fail(`Node.js ${process.versions.node} est trop ancien : installez Node.js 22.18 ou plus (https://nodejs.org). Cette version est aussi embarquée dans l'application pour exécuter le Bridge.`);
}

// 1. Rust → triplet de la machine.
let triple;
try { triple = parseHostTriple(execFileSync("rustc", ["-vV"], { encoding: "utf8" })); }
catch { fail("Rust est introuvable. Installez-le avec rustup (https://rustup.rs), puis rouvrez le terminal."); }
if (!triple) fail("Impossible de lire le triplet de la plateforme dans `rustc -vV`.");

// 2. Studio compilé.
const studioDist = path.join(root, "studio", "dist");
if (!noBuild) {
  step("Compilation du Studio et du runtime mobile (npm run build)…");
  const studio = path.join(root, "studio");
  const npm = isWin ? "npm.cmd" : "npm";
  if (!existsSync(path.join(studio, "node_modules"))) {
    if (spawnSync(npm, ["install"], { cwd: studio, stdio: "inherit", shell: isWin }).status !== 0) fail("« npm install » a échoué dans studio/.");
  }
  if (spawnSync(npm, ["run", "build"], { cwd: studio, stdio: "inherit", shell: isWin }).status !== 0) fail("La compilation du Studio a échoué.");
}
const out = path.join(app, "dist-studio");
rmSync(out, { recursive: true, force: true });
if (existsSync(path.join(studioDist, "index.html"))) {
  step("Copie du Studio → dist-studio/");
  cpSync(studioDist, out, { recursive: true });
} else if (dev) {
  mkdirSync(out, { recursive: true }); // développement : le serveur Vite (port 5173) sert l'interface
} else {
  fail("Studio introuvable (studio/dist/index.html). Lancez « npm run build » dans studio/.");
}

// 2b. BERKIOS Editor : site statique (page + compilateur vendorisé) servi par Tauri à l'adresse editor/index.html.
step("Construction de BERKIOS Editor → dist-studio/editor/");
const editorRoot = path.join(root, "editor");
if (!existsSync(path.join(editorRoot, "index.html"))) fail("editor/index.html est introuvable.");
{
  const { buildAll } = await import(pathToFileURL(path.join(editorRoot, "scripts", "build.mjs")).href);
  const built = buildAll();
  cpSync(built.distRoot, path.join(out, "editor"), { recursive: true });
}

// 3. Bridge + exemples.
const resources = path.join(tauri, "resources");
rmSync(resources, { recursive: true, force: true });
mkdirSync(resources, { recursive: true });
step("Copie du Bridge → src-tauri/resources/bridge/");
const bridgeSrc = path.join(root, "bridge");
if (!existsSync(path.join(bridgeSrc, "server.mjs"))) fail("bridge/server.mjs est introuvable.");
cpSync(bridgeSrc, path.join(resources, "bridge"), { recursive: true, filter: (src) => bridgeFilter(path.relative(bridgeSrc, src)) });
// Le Bridge importe ../compiler/src/index.mjs et lit ../VERSION.txt : ils doivent rester à côté de bridge/.
step("Copie du compilateur et de VERSION.txt → src-tauri/resources/");
const compilerSrc = path.join(root, "compiler");
if (!existsSync(path.join(compilerSrc, "src", "index.mjs"))) fail("compiler/src/index.mjs est introuvable.");
cpSync(compilerSrc, path.join(resources, "compiler"), { recursive: true, filter: (src) => compilerFilter(path.relative(compilerSrc, src)) });
if (existsSync(path.join(root, "VERSION.txt"))) copyFileSync(path.join(root, "VERSION.txt"), path.join(resources, "VERSION.txt"));
// Bibliothèques natives : le Bridge les importe statiquement (../libraries-repo/*) ; sans elles il ne démarre pas.
const libsSrc = path.join(root, "libraries-repo");
if (!existsSync(path.join(libsSrc, "kpartage", "src", "index.mjs"))) fail("libraries-repo/ est introuvable ou incomplet.");
step("Copie des bibliothèques natives → src-tauri/resources/libraries-repo/");
cpSync(libsSrc, path.join(resources, "libraries-repo"), { recursive: true, filter: (src) => librariesFilter(path.relative(libsSrc, src)) });
// Dépendances npm de production (bcryptjs pour berkrypt) : installées ICI, jamais chez l'utilisateur.
for (const lib of readdirSync(path.join(resources, "libraries-repo"), { withFileTypes: true })) {
  const dir = path.join(resources, "libraries-repo", lib.name);
  if (!lib.isDirectory() || !existsSync(path.join(dir, "package.json"))) continue;
  const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
  if (!Object.keys(pkg.dependencies || {}).length) continue;
  step(`npm install --omit=dev → libraries-repo/${lib.name} (${Object.keys(pkg.dependencies).join(", ")})`);
  const r = spawnSync(isWin ? "npm.cmd" : "npm", ["install", "--omit=dev", "--no-audit", "--no-fund"], { cwd: dir, stdio: "inherit", shell: isWin });
  if (r.status !== 0) fail(`« npm install » a échoué dans libraries-repo/${lib.name} (accès au registre npm requis sur le poste de fabrication).`);
}
// Moteur Excel : le Bridge l'importe (../excel_engine/src/*) ; sans lui il ne démarre pas.
const excelSrc = path.join(root, "excel_engine");
if (!existsSync(path.join(excelSrc, "src", "runtime-client.mjs"))) fail("excel_engine/ est introuvable ou incomplet.");
step("Copie du moteur Excel → src-tauri/resources/excel_engine/ (dépendances de production)");
const excelOut = path.join(resources, "excel_engine");
cpSync(path.join(excelSrc, "src"), path.join(excelOut, "src"), { recursive: true });
for (const f of ["package.json", "package-lock.json"]) if (existsSync(path.join(excelSrc, f))) copyFileSync(path.join(excelSrc, f), path.join(excelOut, f));
if (spawnSync(isWin ? "npm.cmd" : "npm", ["install", "--omit=dev", "--no-audit", "--no-fund"], { cwd: excelOut, stdio: "inherit", shell: isWin }).status !== 0) {
  fail("« npm install » a échoué dans excel_engine (accès au registre npm requis sur le poste de fabrication).");
}
// Runtime Dart copié dans les projets Flutter générés (bridge/server.mjs : ../runtime_flutter/lib/data_command_runtime.dart).
const rtSrc = path.join(root, "runtime_flutter", "lib");
if (existsSync(rtSrc)) { step("Copie de runtime_flutter/lib"); cpSync(rtSrc, path.join(resources, "runtime_flutter", "lib"), { recursive: true }); }
// Complément Excel : le Bridge sert ../office-addin/pane (relais Excel).
const addinSrc = path.join(root, "office-addin");
if (existsSync(path.join(addinSrc, "pane"))) {
  step("Copie du volet Excel → src-tauri/resources/office-addin/");
  cpSync(addinSrc, path.join(resources, "office-addin"), { recursive: true, filter: (src) => officeAddinFilter(path.relative(addinSrc, src)) });
}
// Lecteur BERKIOS (Studio compilé) pour les moteurs « berkios » et « native » : évite de recompiler le Studio chez l'utilisateur.
if (existsSync(path.join(out, "index.html"))) cpSync(out, path.join(resources, "player"), { recursive: true });
{
  const playerAssets = path.join(resources, "player", "assets");
  const hasMobileRuntime = existsSync(playerAssets) && readdirSync(playerAssets).some((name) => /mobile-runtime.*\.js$/i.test(name));
  if (!hasMobileRuntime) fail("Le bundle mobile-runtime.js est absent du Studio compilé. Vérifiez studio/vite.config.ts et relancez « npm run build » dans studio/.");
}
// Service d'émulation Desktop : le Node embarqué l'exécute ; Rust ne gère que son cycle de vie.
const emulatorSrc = path.join(app, "runtime");
if (!existsSync(path.join(emulatorSrc, "emulator-host.cjs")) || !existsSync(path.join(emulatorSrc, "emulator.cjs"))) {
  fail("Les sources du service d'émulation Tauri sont absentes de desktop-tauri/runtime/.");
}
step("Copie du service d'émulation → src-tauri/resources/emulator/");
cpSync(emulatorSrc, path.join(resources, "emulator"), { recursive: true });
const exSrc = path.join(root, "examples");
const exOut = path.join(resources, "examples");
mkdirSync(exOut, { recursive: true });
if (existsSync(exSrc)) {
  // Les exemples sont classés en sous-dossiers : on les parcourt tous en gardant le classement.
  for (const f of readdirSync(exSrc, { recursive: true })) {
    const p = path.join(exSrc, String(f));
    if (!exampleFilter(String(f)) || !statSync(p).isFile()) continue;
    mkdirSync(path.dirname(path.join(exOut, String(f))), { recursive: true });
    copyFileSync(p, path.join(exOut, String(f)));
  }
}

// 4. Node.js embarqué (sidecar).
const bin = path.join(tauri, "binaries");
mkdirSync(bin, { recursive: true });
const target = path.join(bin, sidecarName(triple));
if (!existsSync(target) || statSync(target).size !== statSync(process.execPath).size) {
  step(`Node.js embarqué → binaries/${path.basename(target)}`);
  copyFileSync(process.execPath, target);
}

// 4b. Hôte natif (moteur « native » : applications Windows autonomes). Compilé ici, jamais chez l'utilisateur.
if (!noHost && !dev && triple.includes("windows") && existsSync(path.join(root, "host", "Cargo.toml"))) {
  step("Compilation de l'hôte natif (cargo build --release -p berkios-host)…");
  const b = spawnSync("cargo", ["build", "--release", "-p", "berkios-host"], { cwd: path.join(root, "host"), stdio: "inherit", shell: isWin });
  const exe = path.join(root, "host", "target", "release", "berkios-host.exe");
  if (b.status === 0 && existsSync(exe)) {
    const binDir = path.join(resources, "bridge", "engines", "native", "bin");
    mkdirSync(binDir, { recursive: true });
    copyFileSync(exe, path.join(binDir, "berkios-host.exe"));
    step("Hôte natif embarqué → bridge/engines/native/bin/berkios-host.exe");
  } else {
    console.warn("⚠ Hôte natif non compilé : le moteur « native » tentera de le compiler chez l'utilisateur (exige Rust). Relancez avec une chaîne Rust fonctionnelle, ou --no-host pour ignorer.");
  }
} else if (!noHost && !dev) {
  console.log("• Hôte natif : ignoré (plateforme non Windows).");
}

// 4c. BERKIOS SETUP (installateur des applications générées) : sources, et binaires compilés sous Windows.
{
  const setupSrc = path.join(root, "berkios_setup");
  const setupOut = path.join(resources, "berkios_setup");
  if (!existsSync(path.join(setupSrc, "engine", "Cargo.toml"))) fail("berkios_setup/ est introuvable ou incomplet.");
  step("Copie de BERKIOS SETUP → src-tauri/resources/berkios_setup/");
  cpSync(path.join(setupSrc, "engine"), path.join(setupOut, "engine"), { recursive: true, filter: (src) => path.basename(src) !== "target" });
  if (!dev && triple.includes("windows")) {
    const targetDir = path.join(setupSrc, "engine", "target");
    const b = spawnSync("cargo", ["build", "--release"], { cwd: path.join(setupSrc, "engine"), stdio: "inherit", shell: isWin, env: { ...process.env, CARGO_TARGET_DIR: targetDir } });
    if (b.status !== 0) fail("La compilation de BERKIOS SETUP a échoué (cargo build --release dans berkios_setup/engine).");
    mkdirSync(path.join(setupOut, "bin"), { recursive: true });
    for (const name of ["bksp.exe", "bksp-setup.exe"]) copyFileSync(path.join(targetDir, "release", name), path.join(setupOut, "bin", name));
  }
}

// 4d. berkios_android (APK des projets Python) : le client précompilé et les sources Python qu'il emballe.
step("Copie de berkios_android → src-tauri/resources/");
cpSync(path.join(root, "berkios_android"), path.join(resources, "berkios_android"), { recursive: true });
cpSync(path.join(root, "python", "berkios"), path.join(resources, "python", "berkios"), { recursive: true, filter: (src) => path.basename(src) !== "__pycache__" });
mkdirSync(path.join(resources, "berkios-installer", "berkios_installer"), { recursive: true });
for (const f of ["__init__.py", "runtime.py", "media.py"]) copyFileSync(path.join(root, "berkios-installer", "berkios_installer", f), path.join(resources, "berkios-installer", "berkios_installer", f));

// 5. Icônes.
if (!existsSync(path.join(tauri, "icons", "icon.ico"))) {
  fail("Icônes manquantes : placez une image carrée dans app-icon.png puis lancez « npx tauri icon app-icon.png ».");
}

// 6. Contrôle de la disposition embarquée.
const { missing, optionalMissing } = checkResources((rel) => existsSync(path.join(resources, rel)));
for (const c of optionalMissing) console.warn(`⚠ Absent (facultatif) : ${c.path} — ${c.why}`);
if (missing.length) fail("Ressources indispensables absentes de l'application :\n" + missing.map((c) => `   - ${c.path} (${c.why})`).join("\n"));

// 7. Démarrage réel du Bridge depuis cette disposition (mêmes variables que bridge.rs) : /health doit répondre.
if (!noVerify) {
  step("Contrôle : démarrage du Bridge embarqué…");
  const { createServer } = await import("node:net");
  const port = await new Promise((resolve) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  const scratch = mkdtempSync(path.join(tmpdir(), "berkios-verify-"));
  const child = spawn(process.execPath, [path.join(resources, "bridge", "server.mjs")], {
    cwd: path.join(resources, "bridge"),
    env: { ...process.env, BERKIOS_BRIDGE_PORT: String(port), BERKIOS_BRIDGE_TOKEN: "verify".repeat(12), BERKIOS_ALLOWED_ORIGINS: "http://tauri.localhost", BERKIOS_OUTPUT_DIR: scratch, BERKIOS_EXCEL_PANE_PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
  });
  let log = "";
  child.stdout.on("data", (b) => { log = (log + b).slice(-4000); });
  child.stderr.on("data", (b) => { log = (log + b).slice(-4000); });
  let exited = false;
  child.on("exit", () => { exited = true; });
  const ping = () => new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: "/health", timeout: 800 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on("error", () => resolve(false)); req.on("timeout", () => { req.destroy(); resolve(false); });
  });
  let ok = false;
  for (let i = 0; i < 40 && !exited && !ok; i++) { ok = await ping(); if (!ok) await new Promise((r) => setTimeout(r, 250)); }
  child.kill();
  try { rmSync(scratch, { recursive: true, force: true }); } catch { /* ignoré */ }
  if (!ok) fail("Le Bridge embarqué ne démarre pas depuis la disposition préparée :\n" + (log.trim() || "(aucune sortie)"));
  console.log("  ✓ Bridge embarqué : /health répond.");
}

console.log(`\n✓ Préparation terminée (${triple}).`);
