import http from "node:http";
import { adaptManifest, adaptGradle, TV_BANNER } from "./android-form-factor.mjs";
import { createExcelRelay } from "./excel-relay.mjs"; // BERKIOS-EXCEL-RELAY
import { createEditorService, EDITOR_ROUTES } from "./editor-routes.mjs"; // BERKIOS-EDITOR
import { createWorkbookLink } from "./excel-workbook.mjs";
import { createHash, randomUUID, randomBytes, timingSafeEqual, createPublicKey, verify as verifySignature, sign as signSignature } from "node:crypto";
import os from "node:os";
import { mkdir, writeFile, copyFile, cp, readFile, rename, rm, readdir } from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { analyzeProject, generateFlutterProject } from "./generator.mjs";
import { buildWindowsInstaller } from "./installer.mjs";
import { findRelease, publishToStore } from "./store-publish.mjs";
import { pickFolder, validateOutputDir, openFolder } from "./folder-picker.mjs";
import { fetchCatalog, installFromCatalog, listInstalled, removeInstalled, librariesHome } from "./libraries.mjs";
import { pythonStatus, pythonCatalog, pythonInstalled, installPythonLibrary, removePythonLibrary, executePython, analyzePythonImports } from "./python-engine.mjs";
import { createPythonBuildPlan, buildPythonRuntime } from "./python-build.mjs";
import { startAppBuild, appBuildStatus, cancelAppBuild, documentsDir } from "./python-app.mjs";
import { buildPythonAndroid } from "./python-android.mjs";
import { createPythonPlatformPlan } from "./python-platforms.mjs";
import { fetchNativeExtensionCatalog, installNativeExtension, listInstalledNativeExtensions, removeNativeExtension, nativeExtensionsHome } from "./extensions.mjs";
import { resolvePlayer } from "./engines/common/runtime.mjs";
import { prepareApplicationPreview, launchWebPreview, serveWebFolder } from "./engines/common/preview.mjs";
import { executeSystemCommand, SYSTEM_COMMANDS, systemCommandError } from "./system-commands.mjs";
import { SYSTEM_COMMAND_REGISTRY, resolveSystemCommand } from "./system-command-registry.mjs";
import { createPersistentStorage, createSqliteAdapter } from "./data-runtime-adapters.mjs";

/** Sessions de transaction SQL ouvertes par « transaction … fin-transaction » (une seule à la fois, annulées après 60 s). */
const sqlSessions = new Map();
function endSqlSession(id, action) {
  const session = sqlSessions.get(id);
  if (!session) return false;
  clearTimeout(session.timer);
  sqlSessions.delete(id);
  try {
    try { session.db.exec(action === "commit" ? "COMMIT" : "ROLLBACK"); }
    catch (error) { try { session.db.exec("ROLLBACK"); } catch {} throw error; }
  } finally { try { session.db.close(); } catch {} }
  return true;
}
import { createBerkiosDataEngine } from "./berkios-data-engine.mjs";
import { authorizeSystemCommand } from "./system-command-policy.mjs";
import { compile as compileBerkios, parseCore, checkCore, loadPackageRegistry, resolvePackageDependencies } from "../compiler/src/index.mjs";
import { buildSiteArchive } from "./site-archive.mjs";
import { startRunAppHost, runCompat } from "./runapp-host.mjs";
import { resolveRuntimeConfig } from "./runapp-cloud.mjs";
import { buildRunAppPackage } from "../excel_engine/src/runapp-package.mjs";
import { buildWithTauriEngine, ENGINE_VERSION as TAURI_ENGINE_VERSION, SUPPORTED_TARGETS as TAURI_ENGINE_TARGETS } from "./engines/tauri/index.mjs";
import { buildWithSiteEngine, ENGINE_VERSION as SITE_ENGINE_VERSION, SUPPORTED_TARGETS as SITE_ENGINE_TARGETS } from "./engines/site/index.mjs";
import { buildWithNativeEngine, resolveNativeHost, ENGINE_VERSION as NATIVE_ENGINE_VERSION, SUPPORTED_TARGETS as NATIVE_ENGINE_TARGETS } from "./engines/native/index.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const port = Number(process.env.BERKIOS_BRIDGE_PORT || 3000);
// Le Studio demande explicitement un build Windows via buildTarget="windows".
// Pour que cette action fonctionne aussi si le Bridge est lancé directement,
// la compilation est active par défaut. Définir BERKIOS_ENABLE_FLUTTER_BUILD=0
// permet de la désactiver explicitement ; --build force son activation.
if (process.argv.includes("--build")) process.env.BERKIOS_ENABLE_FLUTTER_BUILD = "1";
else if (process.env.BERKIOS_ENABLE_FLUTTER_BUILD !== "0") process.env.BERKIOS_ENABLE_FLUTTER_BUILD = "1";
const providedToken = (process.env.BERKIOS_BRIDGE_TOKEN || "").trim();
// Sans jeton fourni par le lanceur, le Bridge en génère un aléatoire pour cette session
// (jamais de routes POST ouvertes sans authentification).
const tokenWasGenerated = !providedToken;
const token = providedToken || randomBytes(32).toString("hex");
const allowedOrigins = new Set((process.env.BERKIOS_ALLOWED_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173").split(",").map(s => s.trim()).filter(Boolean));
const outputDir = path.resolve(process.env.BERKIOS_OUTPUT_DIR || path.join(here, "output"));
// Taille maximale d'une requête JSON (paquet de projet, classeurs Excel intégrés, etc.).
// Modifiable : set BERKIOS_MAX_BODY_MB=500 avant de lancer le Bridge. Défaut : 200 Mo.
const MAX_BODY_MB = Number(process.env.BERKIOS_MAX_BODY_MB);
const MAX_BODY = (Number.isFinite(MAX_BODY_MB) && MAX_BODY_MB > 0 ? MAX_BODY_MB : 200) * 1024 * 1024;
const packagePublishToken = (process.env.BERKIOS_PACKAGE_PUBLISH_TOKEN || "").trim();
const publishedPackagesDir = path.resolve(process.env.BERKIOS_PUBLISHED_PACKAGES_DIR || path.join(os.homedir(), ".berkios", "published-packages"));
const packageSigningPrivateKeyFile = (process.env.BERKIOS_PACKAGE_SIGNING_PRIVATE_KEY_FILE || "").trim();
const packageSigningPublicKeyFile = (process.env.BERKIOS_PACKAGE_SIGNING_PUBLIC_KEY_FILE || "").trim();
const machineId = createHash("sha256").update([os.hostname(), os.platform(), os.arch()].join("|")).digest("hex");
function collectProjectPythonSources(project) {
  const sources = [];
  const seen = new Set();
  function visit(value, key = "project") {
    if (typeof value === "string") {
      const isPythonFile = /\.py$/i.test(key);
      const hasPythonBlock = /^\s*python\s*:?\s*$/im.test(value);
      if (isPythonFile || hasPythonBlock) {
        sources.push({ name:key.slice(0, 240), language:isPythonFile ? "python" : "berkios", code:value });
      }
      return;
    }
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) value.forEach((item, index) => visit(item, `${key}[${index}]`));
    else for (const [childKey, child] of Object.entries(value)) visit(child, childKey);
  }
  visit(project);
  return sources.slice(0, 300);
}

const offlineLeasePath = path.join(os.homedir(), ".berkios", "offline-lease.json");
async function verifyCachedOfflineLease(expectedMachineId) {
  const publicKeyPath = process.env.BERKIOS_LICENSE_PUBLIC_KEY_FILE;
  if (!publicKeyPath) return null;
  try {
    const [raw, pem] = await Promise.all([readFile(offlineLeasePath, "utf8"), readFile(publicKeyPath, "utf8")]);
    const envelope = JSON.parse(raw);
    if (envelope?.algorithm !== "Ed25519" || typeof envelope.payload !== "string" || typeof envelope.signature !== "string") return null;
    const valid = verifySignature(null, Buffer.from(envelope.payload), createPublicKey(pem), Buffer.from(envelope.signature, "base64url"));
    if (!valid) return null;
    const payload = JSON.parse(Buffer.from(envelope.payload, "base64url").toString("utf8"));
    if (payload.machineId !== expectedMachineId || !Number.isFinite(payload.expiresAt) || Date.now() >= payload.expiresAt || payload.issuedAt > Date.now() + 300000) return null;
    return { plan: payload.plan, capabilities: payload.capabilities, offlineLease: true, leaseExpiresAt: payload.expiresAt };
  } catch { return null; }
}
async function refreshOfflineLease(accountApi, accountToken, accountMachineId = machineId) {
  // Ne jamais demander/attacher un bail machine si la clé publique épinglée n'est pas embarquée.
  // Sinon le backend pourrait lier l'abonnement à un identifiant différent de celui du Studio.
  const publicKeyPath = process.env.BERKIOS_LICENSE_PUBLIC_KEY_FILE;
  if (!publicKeyPath) return null;
  try {
    const response = await fetch(`${accountApi}/api/account/offline-lease`, { method: "POST", headers: { Authorization: `Bearer ${accountToken}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ machineId: accountMachineId }), signal: AbortSignal.timeout(5000) });
    if (response.status === 409) return { boundElsewhere: true };
    if (!response.ok) return null;
    const result = await response.json();
    if (result?.lease?.algorithm !== "Ed25519") return;
    // La clé publique du serveur n'est pas utilisée pour la confiance; le Bridge utilise la clé épinglée localement.
    const pem = await readFile(publicKeyPath, "utf8");
    const ok = verifySignature(null, Buffer.from(result.lease.payload), createPublicKey(pem), Buffer.from(result.lease.signature, "base64url"));
    if (!ok) return;
    const payload = JSON.parse(Buffer.from(result.lease.payload, "base64url").toString("utf8"));
    if (payload.machineId !== accountMachineId || Date.now() >= payload.expiresAt) return;
    await mkdir(path.dirname(offlineLeasePath), { recursive: true });
    await writeFile(offlineLeasePath, JSON.stringify(result.lease), { mode: 0o600 });
    return { refreshed: true };
  } catch { /* La licence hors ligne existante reste utilisable jusqu'à son expiration. */ }
  return null;
}
const BUILD_TIMEOUT_MS = Math.max(60_000, Number(process.env.BERKIOS_BUILD_TIMEOUT_MS) || 45 * 60 * 1000);
const BRIDGE_VERSION = "0.7.354";
const ENGINES = ["flutter", "native", "site", "tauri"];
// Dossiers que le Bridge a lui-même validés/produits pendant cette session : seuls ceux-là
// peuvent être ouverts dans l'explorateur (jamais un chemin arbitraire reçu du réseau).
const knownDirs = new Set();
let runAppHost = null; // hôte RunApp de l'aperçu (un seul à la fois)
let flutterStatus = { checked: false, available: false, version: null };
async function checkFlutter() {
  await new Promise((resolve) => {
    let out = ""; let done = false;
    const finish = (ok) => { if (done) return; done = true; flutterStatus = { checked: true, available: ok, version: ok ? (out.match(/Flutter\s+([0-9][^\s]*)/i)?.[1] ?? null) : null }; resolve(); };
    try {
      // Windows : exécuter explicitement via cmd.exe permet à cmd de résoudre
      // flutter.bat depuis le PATH hérité, sans supposer un dossier d'installation.
      // BERKIOS_FLUTTER_PATH peut définir le chemin personnalisé (fichier ou dossier).
      const flutterPath = (process.env.BERKIOS_FLUTTER_PATH || "").trim().replace(/^"|"$/g, "");
      const flutterExe = flutterPath
        ? (existsSync(flutterPath) && !/\.(?:bat|cmd|exe)$/i.test(flutterPath)
            ? path.join(flutterPath, process.platform === "win32" ? "flutter.bat" : "flutter")
            : flutterPath)
        : "flutter";
      const command = process.platform === "win32" ? (process.env.ComSpec || "cmd.exe") : flutterExe;
      const args = process.platform === "win32"
        ? ["/d", "/s", "/c", `""${flutterExe}" --version"`]
        : ["--version"];
      const child = spawn(command, args, { windowsHide: true, windowsVerbatimArguments: process.platform === "win32", env: { ...process.env } });
      const t = setTimeout(() => { child.kill(); finish(false); }, 25000);
      child.stdout?.on("data", (b) => { out += b.toString(); });
      child.on("error", () => { clearTimeout(t); finish(false); });
      child.on("close", (code) => { clearTimeout(t); finish(code === 0); });
    } catch { finish(false); }
  });
}

async function checkAndroidToolchain() {
  return new Promise((resolve) => {
    let output = "";
    let settled = false;
    const finish = (result) => { if (settled) return; settled = true; clearTimeout(timer); resolve(result); };
    const flutterPath = (process.env.BERKIOS_FLUTTER_PATH || "").trim().replace(/^"|"$/g, "");
    const flutterExe = flutterPath
      ? (existsSync(flutterPath) && !/\.(?:bat|cmd|exe)$/i.test(flutterPath)
          ? path.join(flutterPath, process.platform === "win32" ? "flutter.bat" : "flutter")
          : flutterPath)
      : "flutter";
    const command = process.platform === "win32" ? (process.env.ComSpec || "cmd.exe") : flutterExe;
    const args = process.platform === "win32"
      ? ["/d", "/s", "/c", `""${flutterExe}" doctor -v"`]
      : ["doctor", "-v"];
    const child = spawn(command, args, { windowsHide: true, windowsVerbatimArguments: process.platform === "win32", env: { ...process.env } });
    const timer = setTimeout(() => { child.kill(); finish({ ok: false, output: `${output}\nDélai dépassé pendant la vérification Android.` }); }, 5 * 60 * 1000);
    child.stdout?.on("data", (b) => { output = (output + b.toString()).slice(-20000); });
    child.stderr?.on("data", (b) => { output = (output + b.toString()).slice(-20000); });
    child.on("error", (e) => finish({ ok: false, output: `${output}\nImpossible d'exécuter flutter doctor : ${e.message}` }));
    child.on("close", () => {
      // Flutter Doctor reports the combined Java/JDK, Android SDK and command-line-tools readiness.
      const androidLine = output.split(/\r?\n/).find((line) => /Android toolchain/i.test(line));
      const ok = Boolean(androidLine && /^\s*(?:\u001b\[[0-9;]*m)*\[[✓✔√]\]/u.test(androidLine));
      finish({ ok, output, androidLine: androidLine || null });
    });
  });
}

function send(res, status, body, extra = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra });
  res.end(JSON.stringify(body));
}
function safeEqual(a, b) {
  const aa = Buffer.from(a); const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
function sha256(value) { return createHash("sha256").update(value, "utf8").digest("hex"); }
async function readBody(req) {
  let total = 0; let tooLarge = false; const chunks = [];
  // On continue à lire (et jeter) le flux même au-delà de la limite : interrompre la lecture
  // détruit la connexion et le navigateur affiche « Failed to fetch » au lieu de l'erreur 413.
  for await (const chunk of req) { total += chunk.length; if (total > MAX_BODY) { tooLarge = true; chunks.length = 0; continue; } if (!tooLarge) chunks.push(chunk); }
  if (tooLarge) throw new Error("body-too-large");
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function verifyPackage(envelope) {
  if (!envelope || envelope.format !== "BERKIOS_PACKAGE" || envelope.packageVersion !== "1.0" || !envelope.project || typeof envelope.integrity !== "string") {
    return { ok: false, status: 400, error: "invalid_berkios_package" };
  }
  const canonical = JSON.stringify(envelope.project, null, 2);
  const expected = `sha256:${sha256(canonical)}`;
  if (!safeEqual(envelope.integrity, expected)) return { ok: false, status: 400, error: "integrity_check_failed" };
  return { ok: true, project: envelope.project };
}
function safeName(value) {
  return String(value || "berkios-project").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "berkios-project";
}
async function uniqueProjectDir(name, baseDir = outputDir) {
  await mkdir(baseDir, { recursive: true });
  let candidate = path.join(baseDir, name);
  let suffix = 2;
  while (true) {
    try { await mkdir(candidate); return candidate; }
    catch (error) { if (error?.code !== "EEXIST") throw error; candidate = path.join(baseDir, `${name}-${suffix++}`); }
  }
}
function runFlutterCreate(cwd, projectName, platforms, org) {
  return new Promise((resolve) => {
    let output = "";
    cwd = path.resolve(cwd);
    if (!existsSync(cwd)) return resolve({ ok: false, code: null, output: `Dossier de projet introuvable : ${cwd}` });
    const command = `flutter create --platforms=${platforms.join(",")} --project-name ${projectName} --org ${org} .`;
    let settled = false;
    let timer;
    const finish = (result) => { if (settled) return; settled = true; if (timer) clearTimeout(timer); resolve(result); };
    const env = { ...process.env };
    // Flutter/Dart peuvent échouer avant même la résolution des dépendances si une
    // variable d'environnement pointe vers un lecteur absent (souvent D:\).
    // On répare le contexte du processus uniquement : aucun réglage Windows global
    // n'est modifié et le dossier de sortie choisi dans le Studio reste inchangé.
    const isMissingDrive = (value) => {
      if (!value || !/^[A-Za-z]:[\\/]/.test(value.trim())) return false;
      const root = path.win32.parse(value.trim()).root;
      return Boolean(root) && !existsSync(root);
    };
    const localRoot = env.LOCALAPPDATA || (env.USERPROFILE ? path.win32.join(env.USERPROFILE, "AppData", "Local") : cwd);
    const safeTemp = path.win32.join(localRoot, "Temp");
    const safePubCache = path.win32.join(localRoot, "Pub", "Cache");
    if (isMissingDrive(env.PUB_CACHE)) env.PUB_CACHE = safePubCache;
    if (isMissingDrive(env.TEMP)) env.TEMP = safeTemp;
    if (isMissingDrive(env.TMP)) env.TMP = safeTemp;
    if (isMissingDrive(env.TMPDIR)) env.TMPDIR = safeTemp;
    for (const dir of [env.PUB_CACHE, env.TEMP, env.TMP, env.TMPDIR]) {
      if (dir && /^[A-Za-z]:[\\/]/.test(dir) && !isMissingDrive(dir)) {
        try { mkdirSync(dir, { recursive: true }); } catch { /* Flutter affichera l'erreur utile si le dossier est inaccessible. */ }
      }
    }
    const child = spawn(command, [], { cwd, shell: true, windowsHide: true, env });
    timer = setTimeout(() => { child.kill(); finish({ ok: false, code: null, output: `${output}\nDélai dépassé pendant flutter create.` }); }, 5 * 60 * 1000);
    child.stdout?.on("data", b => { output = (output + b.toString()).slice(-20000); });
    child.stderr?.on("data", b => { output = (output + b.toString()).slice(-20000); });
    child.on("error", e => finish({ ok: false, code: null, output: `${output}\nImpossible de lancer flutter create : ${e.message}` }));
    child.on("close", code => finish({ ok: code === 0, code, output: output || (code === 0 ? "Squelette Windows créé." : "flutter create a échoué sans sortie.") }));
  });
}


async function configureAndroidProject(project, projectDir) {
  const androidDir = path.join(projectDir, "android", "app");
  const packageId = String(project.androidPackageId || `com.berkios.${safeName(project.name).toLowerCase()}`).toLowerCase();
  if (!/^(?:[a-z][a-z0-9_]*\.)+[a-z][a-z0-9_]*$/.test(packageId)) {
    throw Object.assign(new Error(`Identifiant Android invalide : ${packageId}. Utilisez un format comme com.berkios.monapplication.`), { code: "INVALID_ANDROID_PACKAGE_ID" });
  }
  const candidates = [path.join(androidDir, "build.gradle.kts"), path.join(androidDir, "build.gradle")];
  let gradlePath = null;
  for (const candidate of candidates) if (existsSync(candidate)) { gradlePath = candidate; break; }
  if (gradlePath) {
    let gradle = await readFile(gradlePath, "utf8");
    if (gradlePath.endsWith(".kts")) {
      gradle = gradle.replace(/applicationId\s*=\s*"[^"]+"/, `applicationId = "${packageId}"`);
    } else {
      gradle = gradle.replace(/applicationId\s+["'][^"']+["']/, `applicationId "${packageId}"`);
    }
    gradle = adaptGradle(gradle, project.mobileFormFactor);
    await writeFile(gradlePath, gradle, "utf8");
  }
  const manifestPath = path.join(androidDir, "src", "main", "AndroidManifest.xml");
  if (existsSync(manifestPath)) {
    const label = String(project.name || "Application BERKIOS").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    let manifest = await readFile(manifestPath, "utf8");
    manifest = manifest.replace(/android:label="[^"]*"/, `android:label="${label}"`);
    // Le runtime généré référence les commandes média natives même si le projet
    // n'utilise pas encore de composant caméra/enregistreur. Déclarer les deux
    // permissions évite un échec silencieux lorsque ces commandes sont appelées.
    for (const permission of ["android.permission.CAMERA", "android.permission.RECORD_AUDIO"]) {
      if (!manifest.includes(`android:name="${permission}"`)) manifest = manifest.replace(/<application\b/, `<uses-permission android:name="${permission}"/>\n    <application`);
    }
    if (!manifest.includes('android:name="android.hardware.camera"')) {
      manifest = manifest.replace(/<application\b/, '<uses-feature android:name="android.hardware.camera" android:required="false"/>\n    <application');
    }
    manifest = adaptManifest(manifest, project.mobileFormFactor);
    if (project.mobileFormFactor === "tv") {
      const drawableDir = path.join(androidDir, "src", "main", "res", "drawable");
      await mkdir(drawableDir, { recursive: true });
      await writeFile(path.join(drawableDir, "tv_banner.xml"), TV_BANNER, "utf8");
    }
    await writeFile(manifestPath, manifest, "utf8");
  }
  // iOS exige des descriptions d'usage explicites pour caméra et microphone.
  // Ajouter seulement les clés absentes conserve les textes personnalisés.
  const plistPath = path.join(projectDir, "ios", "Runner", "Info.plist");
  if (existsSync(plistPath)) {
    let plist = await readFile(plistPath, "utf8");
    const usage = [
      ["NSCameraUsageDescription", "La caméra est utilisée lorsque vous prenez une photo dans cette application."],
      ["NSMicrophoneUsageDescription", "Le microphone est utilisé lorsque vous enregistrez un son dans cette application."]
    ];
    for (const [key, description] of usage) {
      if (!plist.includes(`<key>${key}</key>`)) plist = plist.replace(/<\/dict>\s*<\/plist>/, `  <key>${key}</key>\n  <string>${description}</string>\n</dict>\n</plist>`);
    }
    await writeFile(plistPath, plist, "utf8");
  }
  return { packageId, gradlePath };
}

async function configureAndroidPythonProject(projectDir, pythonPlan, pythonSources = []) {
  const androidRoot = path.join(projectDir, "android");
  const appDir = path.join(androidRoot, "app");
  const settingsCandidates = [path.join(androidRoot, "settings.gradle.kts"), path.join(androidRoot, "settings.gradle")];
  const rootGradleCandidates = [path.join(androidRoot, "build.gradle.kts"), path.join(androidRoot, "build.gradle")];
  const appGradleCandidates = [path.join(appDir, "build.gradle.kts"), path.join(appDir, "build.gradle")];
  const settingsPath = settingsCandidates.find(existsSync);
  const rootGradlePath = rootGradleCandidates.find(existsSync);
  const appGradlePath = appGradleCandidates.find(existsSync);
  if (!settingsPath || !rootGradlePath || !appGradlePath) {
    throw Object.assign(new Error("Projet Android Flutter incomplet : fichiers Gradle introuvables pour activer Chaquopy."), { code: "chaquopy_gradle_files_missing" });
  }

  let settings = await readFile(settingsPath, "utf8");
  if (!settings.includes("mavenCentral()")) {
    if (/pluginManagement\s*\{\s*repositories\s*\{/.test(settings)) {
      settings = settings.replace(/(pluginManagement\s*\{\s*repositories\s*\{)/, "$1\n        mavenCentral()");
    } else {
      throw Object.assign(new Error("Impossible d'ajouter Maven Central : bloc pluginManagement.repositories introuvable dans settings.gradle."), { code: "chaquopy_plugin_repositories_missing" });
    }
    await writeFile(settingsPath, settings, "utf8");
  }

  let rootGradle = await readFile(rootGradlePath, "utf8");
  const pluginDeclaration = 'id("com.chaquo.python") version "17.2.0" apply false';
  if (!rootGradle.includes("com.chaquo.python")) {
    if (/plugins\s*\{/.test(rootGradle)) rootGradle = rootGradle.replace(/plugins\s*\{/, match => `${match}\n    ${pluginDeclaration}`);
    else rootGradle = `plugins {\n    ${pluginDeclaration}\n}\n\n${rootGradle}`;
    await writeFile(rootGradlePath, rootGradle, "utf8");
  }

  let appGradle = await readFile(appGradlePath, "utf8");
  const appUsesKotlinDsl = appGradlePath.endsWith(".kts");
  if (!appGradle.includes('id("com.chaquo.python")') && !appGradle.includes("id 'com.chaquo.python'") && !appGradle.includes("id(\"com.chaquo.python\")")) {
    if (/plugins\s*\{/.test(appGradle)) appGradle = appGradle.replace(/plugins\s*\{/, match => `${match}\n    id("com.chaquo.python")`);
    else throw Object.assign(new Error("Bloc plugins introuvable dans android/app/build.gradle."), { code: "chaquopy_app_plugin_block_missing" });
  }

  // Chaquopy 17.2 requiert minSdk 24. Ne pas diminuer une valeur supérieure existante.
  if (/minSdk\s*=\s*flutter\.minSdkVersion/.test(appGradle)) {
    appGradle = appGradle.replace(/minSdk\s*=\s*flutter\.minSdkVersion/, "minSdk = maxOf(flutter.minSdkVersion, 24)");
  } else if (/minSdk\s*=\s*\d+/.test(appGradle)) {
    appGradle = appGradle.replace(/minSdk\s*=\s*(\d+)/, (_m, value) => `minSdk = maxOf(${value}, 24)`);
  } else if (/minSdkVersion\s+flutter\.minSdkVersion/.test(appGradle)) {
    appGradle = appGradle.replace(/minSdkVersion\s+flutter\.minSdkVersion/, "minSdkVersion 24");
  } else if (/defaultConfig\s*\{/.test(appGradle)) {
    appGradle = appGradle.replace(/defaultConfig\s*\{/, match => `${match}\n        ${appUsesKotlinDsl ? "minSdk = 24" : "minSdkVersion 24"}`);
  } else {
    throw Object.assign(new Error("Impossible de configurer minSdk 24 dans android/app/build.gradle."), { code: "chaquopy_min_sdk_missing" });
  }

  // Python 3.13 is 64-bit: package the common ARM64 ABI and x86_64 emulator ABI.
  if (!appGradle.includes("abiFilters")) {
    const abiConfig = appUsesKotlinDsl
      ? 'ndk { abiFilters += listOf("arm64-v8a", "x86_64") }'
      : "ndk { abiFilters 'arm64-v8a', 'x86_64' }";
    appGradle = appGradle.replace(/defaultConfig\s*\{/, match => `${match}\n        ${abiConfig}`);
  }

  const packages = [...new Set((pythonPlan.packages || []).map(String))].filter(name => /^[A-Za-z0-9_.-]+$/.test(name)).sort();
  const pipLines = packages.map(name => `            install(${JSON.stringify(name)})`).join("\n");
  if (!appGradle.includes("chaquopy {")) {
    appGradle += `\n\n// BERKIOS PYTHON ENGINE 1.4 — generated Chaquopy configuration\nchaquopy {\n    defaultConfig {\n        version = "3.13"\n        pip {\n${pipLines || "            // No external Python packages detected"}\n        }\n    }\n}\n`;
  } else {
    throw Object.assign(new Error("Une configuration Chaquopy existe déjà : refus de la remplacer automatiquement."), { code: "chaquopy_config_already_exists" });
  }
  await writeFile(appGradlePath, appGradle, "utf8");
  const manifestPath = path.join(appDir, "src", "main", "AndroidManifest.xml");
  if (existsSync(manifestPath)) {
    let manifest = await readFile(manifestPath, "utf8");
    if (!manifest.includes('android.permission.INTERNET')) {
      manifest = manifest.replace(/<application\b/, '<uses-permission android:name="android.permission.INTERNET"/>\n    <application');
      await writeFile(manifestPath, manifest, "utf8");
    }
  }
  const pythonDir = path.join(appDir, "src", "main", "python");
  await mkdir(pythonDir, { recursive: true });
  await writeFile(path.join(pythonDir, "berkios_runtime.py"),
    await readFile(path.join(here, "templates", "python-engine-1.4", "android", "app", "src", "main", "python", "berkios_runtime.py"), "utf8"), "utf8");

  // Copy user-owned standalone .py files while rejecting traversal and duplicate names.
  for (const item of pythonSources) {
    if (!/\.py$/i.test(String(item.name || ""))) continue;
    const relative = String(item.name).replace(/\\/g, "/").replace(/^\/+/, "");
    if (relative.split("/").some(part => !part || part === "." || part === "..")) continue;
    const destination = path.resolve(pythonDir, relative);
    if (!destination.startsWith(path.resolve(pythonDir) + path.sep)) continue;
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, String(item.code || ""), "utf8");
  }

  // Flutter's stock MainActivity is a single class declaration. Extend it without
  // replacing the generated package name or the rest of the Android manifest.
  const kotlinRoot = path.join(appDir, "src", "main", "kotlin");
  async function findMainActivity(dir) {
    if (!existsSync(dir)) return null;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { const found = await findMainActivity(full); if (found) return found; }
      else if (entry.isFile() && entry.name === "MainActivity.kt") return full;
    }
    return null;
  }
  const activityPath = await findMainActivity(kotlinRoot);
  if (!activityPath) throw Object.assign(new Error("MainActivity.kt introuvable : impossible de raccorder Chaquopy au canal Flutter."), { code: "chaquopy_main_activity_missing" });
  let kotlin = await readFile(activityPath, "utf8");
  if (!kotlin.includes("BERKIOS_PYTHON_CHANNEL")) {
    const imports = [
      "import com.chaquo.python.Python",
      "import com.chaquo.python.android.AndroidPlatform",
      "import io.flutter.embedding.engine.FlutterEngine",
      "import io.flutter.plugin.common.MethodChannel"
    ].filter(line => !kotlin.includes(line)).join("\n");
    if (imports) kotlin = kotlin.replace(/(\nclass\s+MainActivity\b)/, `\n${imports}\n$1`);
    const classMatch = kotlin.match(/class\s+MainActivity\s*:\s*FlutterActivity\s*\(\s*\)\s*\{?/);
    if (!classMatch) throw Object.assign(new Error("MainActivity.kt ne correspond pas au modèle FlutterActivity standard."), { code: "chaquopy_activity_shape_unsupported" });
    const replacement = `class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "berkios/python")
            .setMethodCallHandler { call, result ->
                if (call.method != "run") {
                    result.notImplemented()
                } else {
                    val code = call.argument<String>("code")
                    if (code == null || code.length > 100000) {
                        result.error("invalid_code", "Code Python absent ou supérieur à 100 Ko.", null)
                    } else {
                        Thread {
                            try {
                                synchronized(Python::class.java) {
                                    if (!Python.isStarted()) Python.start(AndroidPlatform(this@MainActivity))
                                }
                                val output = Python.getInstance().getModule("berkios_runtime").callAttr("run", code).toString()
                                runOnUiThread { result.success(output) }
                            } catch (error: Exception) {
                                runOnUiThread { result.error("python_runtime_error", error.message ?: "Erreur Python.", null) }
                            }
                        }.start()
                    }
                }
            }
    }
}`;
    kotlin = kotlin.replace(classMatch[0], replacement);
    await writeFile(activityPath, kotlin, "utf8");
  }

  return { plugin: "17.2.0", python: "3.13", minSdk: 24, abiFilters: ["arm64-v8a", "x86_64"], packages, gradleFiles: [settingsPath, rootGradlePath, appGradlePath], mainActivity: activityPath };
}

async function configureWebPythonProject(projectDir) {
  const indexPath = path.join(projectDir, "web", "index.html");
  if (!existsSync(indexPath)) throw Object.assign(new Error("web/index.html introuvable dans le projet Flutter."), { code: "pyodide_web_index_missing" });
  let html = await readFile(indexPath, "utf8");
  const scriptTag = '<script src="berkios_python_runtime.js"></script>';
  if (!html.includes(scriptTag)) {
    const flutterBootstrap = /<script[^>]+src=["']flutter_bootstrap\.js["'][^>]*><\/script>/i;
    if (flutterBootstrap.test(html)) html = html.replace(flutterBootstrap, `${scriptTag}\n    $&`);
    else html = html.replace(/<\/body>/i, `    ${scriptTag}\n</body>`);
    await writeFile(indexPath, html, "utf8");
  }
  return { runtime: "Pyodide 314.0.8", script: "web/berkios_python_runtime.js", indexHtmlConfigured: true };
}

async function configurePythonDartHost(projectDir, target) {
  const mainPath = path.join(projectDir, "lib", "main.dart");
  if (!existsSync(mainPath)) throw Object.assign(new Error("lib/main.dart introuvable après génération Flutter."), { code: "python_dart_host_missing" });
  let main = await readFile(mainPath, "utf8");
  const materialImport = "import 'package:flutter/material.dart';";
  if (target === "android") {
    const marker = "if (Platform.isAndroid) {";
    if (!main.includes(marker)) {
      const methodStart = main.indexOf("@override Future<Map<String, dynamic>> runPython(String code) async {");
      if (methodStart < 0) throw Object.assign(new Error("Hôte runPython introuvable dans le code Dart généré."), { code: "python_dart_host_method_missing" });
      const bodyStart = main.indexOf("{", methodStart) + 1;
      const androidBlock = `
    if (Platform.isAndroid) {
      if (code.length > 100000) throw BerkiosHostError('Le bloc Python dépasse 100 Ko.');
      try {
        final raw = await const MethodChannel('berkios/python').invokeMethod<String>('run', <String, dynamic>{'code': code});
        final decoded = jsonDecode(raw ?? '{}');
        if (decoded is Map) return Map<String, dynamic>.from(decoded);
        throw BerkiosHostError('Réponse Chaquopy invalide.');
      } on PlatformException catch (error) {
        return <String, dynamic>{'ok': false, 'stdout': '', 'stderr': '', 'error': error.message ?? error.code};
      }
    }
`;
      main = main.slice(0, bodyStart) + androidBlock + main.slice(bodyStart);
    }
  } else if (target === "web") {
    if (!main.includes("berkios_python_web.dart")) {
      main = main.replace(materialImport, `${materialImport}
import 'package:flutter/foundation.dart' show kIsWeb;
import 'berkios_python_stub.dart' if (dart.library.js_interop) 'berkios_python_web.dart' as berkios_web_python;`);
    }
    // Platform.is* throws on Web. Guard all OS checks before evaluating dart:io getters.
    main = main.replace(/Platform\.(isWindows|isLinux|isMacOS|isAndroid|isIOS)/g, "(!kIsWeb && Platform.$1)");
    main = main.replace(
      "import 'package:sqflite_common_ffi/sqflite_ffi.dart';",
      "import 'berkios_sqflite_ffi_stub.dart' if (dart.library.io) 'berkios_sqflite_ffi_native.dart' if (dart.library.js_interop) 'berkios_sqflite_ffi_web.dart';"
    );
    for (const adapter of ["berkios_sqflite_ffi_stub.dart", "berkios_sqflite_ffi_native.dart", "berkios_sqflite_ffi_web.dart"]) {
      await copyFile(
        path.join(here, "templates", "python-engine-1.4", "web", adapter),
        path.join(projectDir, "lib", adapter)
      );
    }
    const pubspecPath = path.join(projectDir, "pubspec.yaml");
    let pubspec = await readFile(pubspecPath, "utf8");
    if (!pubspec.includes("sqflite_common_ffi_web:")) {
      pubspec = pubspec.replace("  sqflite_common_ffi: ^2.3.6", "  sqflite_common_ffi: ^2.3.6\n  sqflite_common_ffi_web: ^1.2.2");
      await writeFile(pubspecPath, pubspec, "utf8");
    }
    const desktopDbInit = "if ((!kIsWeb && Platform.isWindows) || (!kIsWeb && Platform.isLinux) || (!kIsWeb && Platform.isMacOS)) {";
    if (main.includes(desktopDbInit) && !main.includes("if (kIsWeb) { databaseFactory = databaseFactoryFfi; }")) {
      main = main.replace(desktopDbInit, "if (kIsWeb) { databaseFactory = databaseFactoryFfi; } else " + desktopDbInit);
    }
    const methodStart = main.indexOf("@override Future<Map<String, dynamic>> runPython(String code) async {");
    if (methodStart < 0) throw Object.assign(new Error("Hôte runPython introuvable dans le code Dart généré."), { code: "python_dart_host_method_missing" });
    const bodyStart = main.indexOf("{", methodStart) + 1;
    if (!main.slice(bodyStart, bodyStart + 300).includes("kIsWeb")) {
      main = main.slice(0, bodyStart) + `
    if (kIsWeb) {
      if (code.length > 100000) throw BerkiosHostError('Le bloc Python dépasse 100 Ko.');
      return berkios_web_python.runBerkiosPythonWeb(code);
    }
` + main.slice(bodyStart);
    }
  }
  await writeFile(mainPath, main, "utf8");
  return { dartHost: target, method: "runPython" };
}

function runFlutterBuild(cwd, target, { buildMode = "release", cleanBuild = false, buildName = "", buildNumber = "1", splitPerAbi = false, obfuscate = false } = {}) {
  return new Promise((resolve) => {
    let output = "";
    // Sous Windows, `flutter` est un fichier flutter.bat : il faut passer par cmd.exe.
    // IMPORTANT : on ne construit PAS nous-mêmes la ligne ["/c", '"flutter build ..."'].
    // Node échappe alors les guillemets (\"flutter ...\") et cmd.exe cherche une commande
    // nommée « \"flutter » -> erreur « n'est pas reconnu comme commande ».
    // `shell: true` laisse Node appeler correctement `cmd.exe /d /s /c "..."` (arguments verbatim).
    const hasIcon = existsSync(path.join(cwd, "assets", "app_icon.png"));
    // Chemin facultatif propre à l'utilisateur. Sans cette variable, cmd résout
    // simplement `flutter` depuis le PATH, quel que soit le dossier d'installation.
    const configuredFlutter = (process.env.BERKIOS_FLUTTER_PATH || "").trim().replace(/^"|"$/g, "");
    const resolvedFlutter = configuredFlutter && existsSync(configuredFlutter) && !/\.(?:bat|cmd|exe)$/i.test(configuredFlutter)
      ? path.join(configuredFlutter, process.platform === "win32" ? "flutter.bat" : "flutter")
      : configuredFlutter;
    const flutterCommand = resolvedFlutter ? `"${resolvedFlutter}"` : "flutter";
    const modeFlag = `--${buildMode}`;
    const androidFlags = target.startsWith("android-")
      ? `${buildName ? ` --build-name=${buildName}` : ""} --build-number=${buildNumber}${target === "android-apk" && splitPerAbi ? " --split-per-abi" : ""}${obfuscate ? " --obfuscate --split-debug-info=build/debug-info" : ""}`
      : "";
    const buildCommand = target === "windows" ? `${flutterCommand} build windows ${modeFlag}` : target === "linux" ? `${flutterCommand} build linux ${modeFlag}` : target === "macos" ? `${flutterCommand} build macos ${modeFlag}` : target === "web" ? `${flutterCommand} build web ${modeFlag}` : target === "android-aab" ? `${flutterCommand} build appbundle ${modeFlag}${androidFlags}` : `${flutterCommand} build apk ${modeFlag}${androidFlags}`;
    const cleanCommand = cleanBuild ? `${flutterCommand} clean && ` : "";
    const webPythonSqliteSetup = target === "web" && existsSync(path.join(cwd, "berkios.python.json"))
      ? " && dart run sqflite_common_ffi_web:setup"
      : "";
    const command = target === "web"
      ? `${cleanCommand}${flutterCommand} pub get${webPythonSqliteSetup} && ${buildCommand}`
      : ["windows","linux","macos"].includes(target) ? `${cleanCommand}${flutterCommand} pub get && ${buildCommand}` : `${cleanCommand}${flutterCommand} pub get${hasIcon ? " && dart run flutter_launcher_icons" : ""} && ${buildCommand}`;
    let settled = false;
    const finish = (result) => { if (settled) return; settled = true; clearTimeout(timer); resolve(result); };
    const child = spawn(command, [], { cwd, shell: true, windowsHide: true, env: { ...process.env } });
    const timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, code: null, output: `${output}\nDélai dépassé : arrêt après ${Math.round(BUILD_TIMEOUT_MS / 60000)} minutes. Le premier build Windows télécharge et compile les plugins (pdfium pour l'impression, sqlite3…) : relancez-le, ou augmentez BERKIOS_BUILD_TIMEOUT_MS (en millisecondes). Vérifiez aussi l'accès réseau et que Visual Studio « Développement Desktop en C++ » est installé.` });
    }, BUILD_TIMEOUT_MS);
    child.stdout?.on("data", (b) => { output = (output + b.toString()).slice(-20000); });
    child.stderr?.on("data", (b) => { output = (output + b.toString()).slice(-20000); });
    child.on("error", (e) => finish({ ok: false, code: null, output: `${output}\nImpossible de lancer Flutter (${command}) : ${e.message}\nVérifiez le PATH hérité par le Bridge ou définissez BERKIOS_FLUTTER_PATH vers le fichier flutter.bat (ou son dossier bin).` }));
    child.on("close", (code) => {
      let text = output || (code === 0 ? "Flutter a terminé sans sortie." : "Flutter a échoué sans fournir de sortie.");
      if (code !== 0 && /(flutter|dart)(\.bat)?['\u2019"]?\s+(n.est pas reconnu|is not recognized)|(flutter|dart): (command )?not found/i.test(text)) {
        text += "\n\nFlutter est introuvable dans le PATH du processus qui a lancé le Bridge. Ajoutez <dossier-flutter>\\bin au PATH, puis fermez et rouvrez le terminal avant de relancer start-bridge.bat.";
      }
      finish({ ok: code === 0, code, output: text });
    });
  });
}

function compareSemver(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
async function listPublishedVersions(packageRoot) {
  let entries;
  try { entries = await readdir(packageRoot, { withFileTypes: true }); }
  catch (error) { if (error?.code === "ENOENT") return []; throw error; }
  return entries.filter(entry => entry.isDirectory() && /^\d+\.\d+\.\d+$/.test(entry.name)).map(entry => entry.name);
}
async function loadPublishedPackageVersions(root) {
  const results = [];
  let ids;
  try { ids = await readdir(root, { withFileTypes: true }); }
  catch (error) { if (error?.code === "ENOENT") return results; throw error; }
  for (const entry of ids.filter(item => item.isDirectory() && /^[a-z][a-z0-9._-]{1,79}$/.test(item.name))) {
    for (const version of await listPublishedVersions(path.join(root, entry.name))) {
      const manifestPath = path.join(root, entry.name, version, "berkios-package.json");
      try {
        const rawText = await readFile(manifestPath, "utf8");
        const raw = JSON.parse(rawText);
        const { validatePackageManifest } = await import("../compiler/src/registry.mjs");
        const checked = validatePackageManifest(raw);
        if (!checked.ok || checked.manifest.id !== entry.name || checked.manifest.version !== version) continue;
        results.push({ ...checked.manifest, manifestSha256: createHash("sha256").update(rawText).digest("hex"), manifestPath });
      } catch (error) { if (error?.code !== "ENOENT") throw error; }
    }
  }
  return results;
}

const excelWorkbook = createWorkbookLink(); // classeur de liaison (arrière-plan, hors ligne)
// BERKIOS-EDITOR : fichiers des projets en ligne de commande et exécution réelle (compiler/bin/berkios.mjs, voisin de bridge/).
const editorService = createEditorService({ compilerBin: path.join(here, "..", "compiler", "bin", "berkios.mjs"), pickFolder });
process.on("exit", () => editorService.dispose());
const excelRelay = createExcelRelay({ token, workbook: excelWorkbook }); // BERKIOS-EXCEL-RELAY
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  // Les fenêtres Application Tauri chargent une prévisualisation sur un port loopback éphémère.
  // Seul 127.0.0.1 avec un port explicite est ajouté ; aucun domaine réseau externe n'est autorisé.
  const loopbackPreviewOrigin = typeof origin === "string" && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin);
  if (origin && !allowedOrigins.has(origin) && !loopbackPreviewOrigin) return send(res, 403, { error: "origin_not_allowed" });
  const cors = origin ? { "access-control-allow-origin": origin, "vary": "Origin", "access-control-allow-headers": "authorization,content-type,x-berkios-account-token,x-berkios-account-machine", "access-control-allow-methods": "GET,POST,OPTIONS" } : {};
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (req.method === "GET" && url.pathname === "/health") {
    const [player, nativeHost] = await Promise.all([resolvePlayer({ build: false }), resolveNativeHost()]);
    return send(res, 200, {
      service: "Berkios Bridge", status: "ready", version: BRIDGE_VERSION,
      capabilities: ["package-validation", "project-analysis", "berkios-code-compile", "berkios-core-check", "berkios-libraries", "berkios-editor", "berkios-sql-data-engine", "sqlite", "postgresql", "flutter-source-generation", "engine-selection", "native-folder-picker", "safe-system-commands", "berkios-python-engine", "native-app-launch", "web-app-launch"],
      windowsBuild: process.env.BERKIOS_ENABLE_FLUTTER_BUILD === "1" ? "enabled" : "disabled-by-configuration",
      defaultOutputDirectory: outputDir,
      engines: {
        flutter: { available: flutterStatus.available, checked: flutterStatus.checked, version: flutterStatus.version, targets: ["windows", "linux", "macos", "android-apk", "android-aab", "web"] },
        native: { version: NATIVE_ENGINE_VERSION, targets: NATIVE_ENGINE_TARGETS, host: nativeHost.ok ? "ready" : nativeHost.reason, player: player.ok ? "ready" : player.reason },
        site: { version: SITE_ENGINE_VERSION, targets: SITE_ENGINE_TARGETS },
        tauri: { version: TAURI_ENGINE_VERSION, targets: TAURI_ENGINE_TARGETS, player: player.ok ? "ready" : player.reason },
      },
    }, cors);
  }
  if (url.pathname.startsWith("/api/excel/")) {
    // Le relais Excel doit être protégé lui aussi : cette route ne passe pas par bridgePost.
    if (process.env.BERKIOS_ACCOUNT_ENFORCEMENT === "1") {
      const accountToken = String(req.headers["x-berkios-account-token"] || "").trim();
      const accountMachineId = String(req.headers["x-berkios-account-machine"] || "").trim().slice(0, 256) || machineId;
      const accountApi = (process.env.BERKIOS_ACCOUNT_API_URL || "").replace(/\/$/, "");
      if (!accountApi) return send(res, 503, { error: "account_backend_not_configured", message: "Le service de compte BERKIOS n'est pas configuré." }, cors);
      if (!accountToken || accountToken.length > 4096) return send(res, 401, { error: "account_login_required", message: "Connectez-vous à votre compte BERKIOS." }, cors);
      let capabilities = null;
      try {
        const response = await fetch(`${accountApi}/api/account/capabilities`, { headers: { Authorization: `Bearer ${accountToken}`, Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return send(res, response.status === 401 ? 401 : 503, { error: response.status === 401 ? "account_session_invalid" : "account_backend_unavailable", message: "Impossible de vérifier les droits du compte BERKIOS." }, cors);
        capabilities = data.capabilities || {};
      } catch {
        const offline = await verifyCachedOfflineLease(accountMachineId);
        capabilities = offline?.capabilities || null;
      }
      if (!capabilities) return send(res, 503, { error: "account_backend_unreachable", message: "Connexion au service de compte requise pour vérifier le Mode Excel." }, cors);
      if (capabilities.excelMode !== true) return send(res, 403, { error: "plan_does_not_allow_excel", message: "Le Mode Excel est réservé aux offres Pro et Premium." }, cors);
    }
    return excelRelay.handleStudioRequest(req, res, url, cors);
  } // BERKIOS-EXCEL-RELAY
  const postRoutes = ["/api/runapp/start", "/api/runapp/stop", "/api/runapp/compat", "/api/libraries/catalog", "/api/libraries/installed", "/api/libraries/install", "/api/libraries/remove", "/api/python/status", "/api/python/catalog", "/api/python/installed", "/api/python/install", "/api/python/remove", "/api/python/execute", "/api/python/analyze", "/api/python/build-plan", "/api/python/platform-plan", "/api/python/build", "/api/python/documents", "/api/python/app-build", "/api/python/app-status", "/api/python/app-cancel", "/api/python/android-build", "/api/packages/registry", "/api/packages/resolve", "/api/packages/publish", "/api/packages/download", "/api/packages/install", "/api/extensions/catalog", "/api/extensions/installed", "/api/extensions/install", "/api/extensions/remove", "/api/analyze", "/api/site/archive", "/api/generate", "/api/compile", "/api/pick-folder", "/api/validate-output", "/api/store/inspect", "/api/store/publish", "/api/open-folder", "/api/launch-app", "/api/launch-web", "/api/serve-web", "/api/system/execute", "/api/system/sql-session", "/api/system/commands", "/api/system/resolve", "/api/donnees/schema", "/api/donnees/lire", "/api/donnees/creer", "/api/donnees/modifier", "/api/donnees/supprimer", ...EDITOR_ROUTES];
  if (!postRoutes.includes(url.pathname) || req.method !== "POST") return send(res, 404, { error: "not_found" }, cors);
  if (!token) return send(res, 503, { error: "bridge_token_not_configured", message: "Définissez BERKIOS_BRIDGE_TOKEN avant de démarrer le Bridge." }, cors);
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ") || !safeEqual(auth.slice(7), token)) return send(res, 401, { error: "unauthorized" }, cors);

  let body;
  try { body = await readBody(req); }
  catch (e) { return send(res, e?.message === "body-too-large" ? 413 : 400, { error: e?.message === "body-too-large" ? "body_too_large" : "invalid_json" }, cors); }

  let berkiosDataScope = machineId;
  // Contrôle centralisé des droits de compte. Activable en production sans casser
  // les installations locales existantes : BERKIOS_ACCOUNT_ENFORCEMENT=1.
  // Le jeton de compte est distinct du jeton local du Bridge.
  if (process.env.BERKIOS_ACCOUNT_ENFORCEMENT === "1") {
    const accountToken = typeof body?.accountToken === "string" ? body.accountToken.trim() : "";
    const accountApi = (process.env.BERKIOS_ACCOUNT_API_URL || "").replace(/\/$/, "");
    if (!accountApi) return send(res, 503, { error: "account_backend_not_configured", message: "Configurez BERKIOS_ACCOUNT_API_URL pour activer les contrôles de compte." }, cors);
    if (!accountToken || accountToken.length > 4096) return send(res, 401, { error: "account_login_required", message: "Connectez-vous à votre compte BERKIOS pour continuer." }, cors);
    let accountResponse;
    let account; let offlineMode = false;
    try {
      accountResponse = await fetch(`${accountApi}/api/account/capabilities`, { headers: { Authorization: `Bearer ${accountToken}`, Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
      account = await accountResponse.json().catch(() => ({}));
      if (accountResponse.status >= 500) throw new Error("account_backend_unavailable");
      if (!accountResponse.ok) return send(res, 401, { error: "account_session_invalid", message: "Session BERKIOS invalide ou expirée. Reconnectez-vous." }, cors);
      const accountMachineId = typeof body?.accountMachineId === "string" && body.accountMachineId.length >= 8 && body.accountMachineId.length <= 256 ? body.accountMachineId : machineId;
      const leaseRefresh = await refreshOfflineLease(accountApi, accountToken, accountMachineId);
      if (leaseRefresh?.boundElsewhere) return send(res, 409, { error: "subscription_machine_mismatch", message: "Cet abonnement est lié à une autre machine. Contactez Berkios pour demander un transfert." }, cors);
    } catch {
      const accountMachineId = typeof body?.accountMachineId === "string" && body.accountMachineId.length >= 8 && body.accountMachineId.length <= 256 ? body.accountMachineId : machineId;
      const offline = await verifyCachedOfflineLease(accountMachineId);
      if (!offline) return send(res, 503, { error: "account_backend_unreachable", message: "Serveur indisponible et aucune licence hors ligne signée valide pour cette machine. Connectez-vous à Internet pour renouveler le bail." }, cors);
      account = offline; offlineMode = true;
    }
    const stableAccountId = account?.user?.id || account?.userId || account?.account?.id || account?.id;
    berkiosDataScope = stableAccountId ? `compte:${stableAccountId}` : `session:${createHash("sha256").update(accountToken).digest("hex")}`;
    const requestedTarget = String(body?.buildTarget || "").toLowerCase();
    const capabilities = account.capabilities || {};
    if (requestedTarget.startsWith("android-") || requestedTarget.startsWith("ios-") || requestedTarget === "android" || requestedTarget === "ios") {
      if (capabilities.mobileBuild !== true) return send(res, 403, { error: "plan_does_not_allow_mobile_build", plan: account.plan || "free", message: "Le build mobile nécessite l’offre Starter, Pro ou Premium." }, cors);
    } else if (requestedTarget === "web" || requestedTarget.startsWith("web-")) {
      if (capabilities.webBuild !== true) return send(res, 403, { error: "plan_does_not_allow_web_build", plan: account.plan || "free", message: "Le build Web est réservé aux offres Pro et Premium." }, cors);
    } else if (["windows", "macos", "linux", "desktop"].includes(requestedTarget) || requestedTarget.startsWith("windows-") || requestedTarget.startsWith("macos-") || requestedTarget.startsWith("linux-")) {
      if (capabilities.desktopBuild !== true) return send(res, 403, { error: "plan_does_not_allow_desktop_build", plan: account.plan || "free", message: "Les builds Desktop sont réservés aux offres Pro et Premium." }, cors);
    }
    if ((url.pathname === "/api/site/archive" || (url.pathname === "/api/generate" && String(body?.engine || "").toLowerCase() === "site")) && capabilities.websiteCreation !== true) {
      return send(res, 403, { error: "plan_does_not_allow_website_creation", plan: account.plan || "free", message: "La création de sites Web est réservée aux offres Pro et Premium." }, cors);
    }
    const projectArchitecture = String(body?.architecture || body?.project?.architecture || "").toLowerCase();
    if ((projectArchitecture === "client-serveur" || projectArchitecture === "client-server" || body?.mode === "client-server") && capabilities.clientServer !== true) {
      return send(res, 403, { error: "plan_does_not_allow_client_server", plan: account.plan || "free", message: "Le développement client-serveur est réservé aux offres Pro et Premium." }, cors);
    }
    if (body?.mode === "excel" && capabilities.excelMode !== true) {
      return send(res, 403, { error: "plan_does_not_allow_excel", plan: account.plan || "free", message: "Le Mode Excel est réservé aux offres Pro et Premium." }, cors);
    }
    if (body?.enableCoworking === true) {
      return send(res, 403, { error: "coworking_not_yet_available", plan: account.plan || "free", message: "Le co-working Premium sera activé dans une prochaine version." }, cors);
    }
  }

  // ── RunApp : hôte d'exécution local (VBA/macros/formules exécutés tels quels, jamais traduits) pour l'aperçu du Studio ──
  if (url.pathname === "/api/runapp/start" || url.pathname === "/api/runapp/stop") {
    if (runAppHost) { const old = runAppHost; runAppHost = null; await old.stop().catch(() => {}); }
    if (url.pathname === "/api/runapp/stop") return send(res, 200, { status: "stopped" }, cors);
    try {
      const project = body?.project || body?.package?.project;
      if (!project?.runApp) return send(res, 422, { error: "not_a_runapp_project", message: "Ce projet n’a pas été importé depuis un classeur Excel." }, cors);
      const pkgFile = path.join(os.tmpdir(), `berkios-runapp-${process.pid}.runapp`);
      await writeFile(pkgFile, buildRunAppPackage(project).buffer);
      const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
      runAppHost = await startRunAppHost(pkgFile, { allowOrigins: origin ? [origin] : [] });
      return send(res, 200, { status: "started", url: runAppHost.info.url, token: runAppHost.info.token }, cors);
    } catch (error) {
      return send(res, 424, { error: "runapp_unavailable", message: error instanceof Error ? error.message : "Hôte RunApp indisponible." }, cors);
    }
  }

  if (url.pathname === "/api/runapp/compat") {
    try {
      const project = body?.project || body?.package?.project;
      if (!project?.runApp) return send(res, 422, { error: "not_a_runapp_project", message: "Ce projet n’a pas été importé depuis un classeur Excel." }, cors);
      const pkgFile = path.join(os.tmpdir(), `berkios-compat-${process.pid}-${Date.now()}.runapp`);
      await writeFile(pkgFile, buildRunAppPackage(project).buffer);
      try { return send(res, 200, await runCompat(pkgFile), cors); } finally { rm(pkgFile, { force: true }).catch(() => {}); }
    } catch (error) {
      return send(res, 424, { error: "compat_unavailable", message: error instanceof Error ? error.message : "Analyse de compatibilité indisponible." }, cors);
    }
  }

  // ── Moteur de données BERKIOS SQL 0.6 : aucune requête SQL libre depuis le navigateur ──
  if (url.pathname.startsWith("/api/donnees/")) {
    const engineName = body?.engine === "postgresql" ? "postgresql" : body?.engine === "sqlite" || !body?.engine ? "sqlite" : null;
    if (!engineName) return send(res, 400, { error: "unsupported_database_engine", message: "Choisissez SQLite ou PostgreSQL." }, cors);
    let engine;
    try {
      engine = createBerkiosDataEngine({
        root: here,
        scope: berkiosDataScope,
        projectId: String(body?.projectId || ""),
        engine: engineName,
      });
      let result;
      if (url.pathname === "/api/donnees/schema") {
        result = await engine.synchronize(body.tables, body.relations || []);
      } else if (url.pathname === "/api/donnees/lire") {
        result = await engine.read(body.table, body.conditions || {}, body.limit);
      } else if (url.pathname === "/api/donnees/creer") {
        result = await engine.create(body.table, body.data);
      } else if (url.pathname === "/api/donnees/modifier") {
        result = await engine.update(body.table, body.data, body.conditions);
      } else if (url.pathname === "/api/donnees/supprimer") {
        result = await engine.delete(body.table, body.conditions);
      } else {
        return send(res, 404, { error: "not_found" }, cors);
      }
      return send(res, 200, { ok: true, ...result }, cors);
    } catch (error) {
      return send(res, error?.status || 500, {
        error: error?.code || "data_engine_error",
        message: error instanceof Error ? error.message : "Erreur du moteur de données.",
      }, cors);
    } finally {
      await engine?.close?.().catch(() => {});
    }
  }

  // ── Registre commun des paquets BERKIOS (manifestes déclaratifs uniquement) ──
  if (["/api/packages/registry", "/api/packages/resolve", "/api/packages/publish", "/api/packages/download", "/api/packages/install"].includes(url.pathname)) {
    try {
      const configured = (process.env.BERKIOS_PACKAGE_REGISTRY_PATHS || "").split(path.delimiter).map(x => x.trim()).filter(Boolean);
      const roots = configured.length ? configured : [path.join(here, "..", "libraries-repo"), path.join(os.homedir(), ".berkios", "packages")];
      const localRegistry = await loadPackageRegistry({ roots });
      const publishedRegistry = await loadPublishedPackageVersions(publishedPackagesDir);
      const latestPublished = new Map();
      for (const item of publishedRegistry) {
        const previous = latestPublished.get(item.id);
        if (!previous || compareSemver(item.version, previous.version) > 0) latestPublished.set(item.id, item);
      }
      const registryById = new Map(localRegistry.map(item => [item.id, item]));
      for (const [id, item] of latestPublished) registryById.set(id, item);
      const registry = [...registryById.values()].sort((a, b) => a.id.localeCompare(b.id));
      if (url.pathname === "/api/packages/registry") {
        return send(res, 200, { format: "berkios-package-registry/1", packages: registry.map(({ manifestPath, ...item }) => item), count: registry.length }, cors);
      }
      if (url.pathname === "/api/packages/publish") {
        if (!packagePublishToken) return send(res, 503, { error: "package_publishing_disabled", message: "Configurez BERKIOS_PACKAGE_PUBLISH_TOKEN pour autoriser la publication." }, cors);
        if (!packageSigningPrivateKeyFile || !packageSigningPublicKeyFile) return send(res, 503, { error: "package_signing_not_configured", message: "Configurez les clés Ed25519 du registre avant de publier." }, cors);
        const supplied = typeof body?.publishToken === "string" ? body.publishToken : "";
        if (!safeEqual(supplied, packagePublishToken)) return send(res, 403, { error: "publisher_unauthorized" }, cors);
        const checked = (await import("../compiler/src/registry.mjs")).validatePackageManifest(body?.manifest);
        if (!checked.ok) return send(res, 422, { error: "invalid_package_manifest", details: checked.errors }, cors);
        const files = body?.files;
        if (!Array.isArray(files) || files.length < 1 || files.length > 100) return send(res, 400, { error: "package_files_required", message: "Fournissez entre 1 et 100 fichiers." }, cors);
        const safeFiles = [];
        const seen = new Set();
        let totalBytes = 0;
        for (const entry of files) {
          const rel = typeof entry?.path === "string" ? entry.path.replace(/\\/g, "/") : "";
          if (!rel || rel.startsWith("/") || /^[A-Za-z]:/.test(rel) || rel.split("/").some(part => !part || part === "." || part === "..") || !/^[A-Za-z0-9._/-]+$/.test(rel) || !/\.(dart|json|md|yaml|yml|txt)$/.test(rel)) return send(res, 422, { error: "unsafe_package_path", path: rel });
          if (seen.has(rel) || rel === "berkios-package.json" || rel === "berkios-publish-receipt.json") return send(res, 422, { error: "duplicate_or_reserved_package_path", path: rel });
          seen.add(rel);
          if (typeof entry.content !== "string") return send(res, 422, { error: "package_file_content_required", path: rel });
          const bytes = Buffer.from(entry.content, "utf8"); totalBytes += bytes.length;
          if (totalBytes > MAX_BODY) return send(res, 413, { error: "package_too_large" });
          safeFiles.push({ path: rel, content: entry.content, sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length });
        }
        const packageRoot = path.join(publishedPackagesDir, checked.manifest.id);
        const targetDir = path.join(packageRoot, checked.manifest.version);
        const stageDir = path.join(publishedPackagesDir, `.stage-${checked.manifest.id}-${checked.manifest.version}-${randomBytes(6).toString("hex")}`);
        try {
          await mkdir(packageRoot, { recursive: true });
          if (existsSync(targetDir)) return send(res, 409, { error: "package_version_already_published", id: checked.manifest.id, version: checked.manifest.version, message: "Cette version existe déjà. Publiez une nouvelle version sémantique." }, cors);
          await mkdir(stageDir, { recursive: true });
          await writeFile(path.join(stageDir, "berkios-package.json"), JSON.stringify(checked.manifest, null, 2) + "\n", { flag: "wx" });
          for (const file of safeFiles) { const dest = path.join(stageDir, file.path); await mkdir(path.dirname(dest), { recursive: true }); await writeFile(dest, file.content, { flag: "wx" }); }
          const receipt = { format: "berkios-package-receipt/1", id: checked.manifest.id, version: checked.manifest.version, publishedAt: new Date().toISOString(), files: safeFiles.map(({ path, sha256, size }) => ({ path, sha256, size })).sort((a,b) => a.path.localeCompare(b.path)) };
          const publicPem = await readFile(packageSigningPublicKeyFile, "utf8");
          const privatePem = await readFile(packageSigningPrivateKeyFile, "utf8");
          const publicKey = createPublicKey(publicPem);
          if (publicKey.asymmetricKeyType !== "ed25519" || createPublicKey(privatePem).asymmetricKeyType !== "ed25519") throw new Error("package_signing_key_must_be_ed25519");
          const signedPayload = Buffer.from(JSON.stringify({ format: "berkios-signed-package/1", manifest: checked.manifest, receipt }), "utf8");
          const signatureEnvelope = { format: "berkios-package-signature/1", algorithm: "Ed25519", keyId: createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex").slice(0, 24), publicKeyFingerprint: createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex"), payloadBase64: signedPayload.toString("base64url"), signatureBase64: signSignature(null, signedPayload, privatePem).toString("base64url") };
          await writeFile(path.join(stageDir, "berkios-publish-receipt.json"), JSON.stringify(receipt, null, 2) + "\n", { flag: "wx" });
          await writeFile(path.join(stageDir, "berkios-package-signature.json"), JSON.stringify(signatureEnvelope, null, 2) + "\n", { flag: "wx" });
          await rename(stageDir, targetDir);
          return send(res, 201, { published: true, package: { ...checked.manifest, files: receipt.files }, receipt, signature: { algorithm: signatureEnvelope.algorithm, keyId: signatureEnvelope.keyId, publicKeyFingerprint: signatureEnvelope.publicKeyFingerprint } }, cors);
        } catch (error) { await rm(stageDir, { recursive: true, force: true }).catch(() => {}); throw error; }
      }
      if (url.pathname === "/api/packages/install") {
        const id = typeof body?.id === "string" ? body.id : "";
        if (!/^[a-z][a-z0-9._-]{1,79}$/.test(id)) return send(res, 400, { error: "invalid_package_id" }, cors);
        const requestedVersion = typeof body?.version === "string" ? body.version : null;
        if (requestedVersion && !/^\d+\.\d+\.\d+$/.test(requestedVersion)) return send(res, 400, { error: "invalid_package_version" }, cors);
        let version = requestedVersion;
        if (!version) version = (await listPublishedVersions(path.join(publishedPackagesDir, id))).sort(compareSemver).at(-1);
        if (!version) return send(res, 404, { error: "package_not_found" }, cors);
        if (!packageSigningPublicKeyFile) return send(res, 503, { error: "package_trust_not_configured", message: "La clé publique de confiance du registre n’est pas configurée." }, cors);
        const sourceDir = path.join(publishedPackagesDir, id, version);
        const installedRoot = path.resolve(process.env.BERKIOS_PACKAGE_INSTALL_DIR || path.join(os.homedir(), ".berkios", "packages"));
        const targetDir = path.join(installedRoot, id);
        try {
          const manifestText = await readFile(path.join(sourceDir, "berkios-package.json"), "utf8");
          const manifest = JSON.parse(manifestText);
          const { validatePackageManifest } = await import("../compiler/src/registry.mjs");
          const checked = validatePackageManifest(manifest);
          if (!checked.ok || checked.manifest.id !== id || checked.manifest.version !== version) throw new Error("package_manifest_invalid");
          const receipt = JSON.parse(await readFile(path.join(sourceDir, "berkios-publish-receipt.json"), "utf8"));
          const signature = JSON.parse(await readFile(path.join(sourceDir, "berkios-package-signature.json"), "utf8"));
          const publicKey = createPublicKey(await readFile(packageSigningPublicKeyFile, "utf8"));
          if (publicKey.asymmetricKeyType !== "ed25519" || signature?.format !== "berkios-package-signature/1" || signature.algorithm !== "Ed25519") throw new Error("package_signature_missing_or_untrusted");
          const fingerprint = createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
          const signedBytes = Buffer.from(signature.payloadBase64 || "", "base64url");
          if (fingerprint !== signature.publicKeyFingerprint || !verifySignature(null, signedBytes, publicKey, Buffer.from(signature.signatureBase64 || "", "base64url"))) throw new Error("package_signature_invalid");
          const signed = JSON.parse(signedBytes.toString("utf8"));
          if (signed?.format !== "berkios-signed-package/1" || JSON.stringify(signed.manifest) !== JSON.stringify(manifest) || JSON.stringify(signed.receipt) !== JSON.stringify(receipt) || !Array.isArray(receipt.files) || receipt.id !== id || receipt.version !== version) throw new Error("package_signed_content_mismatch");
          const configuredRoots = (process.env.BERKIOS_PACKAGE_REGISTRY_PATHS || "").split(path.delimiter).map(x => x.trim()).filter(Boolean);
          const roots = configuredRoots.length ? configuredRoots : [path.join(here, "..", "libraries-repo"), installedRoot];
          const alreadyAvailable = await loadPackageRegistry({ roots });
          if (alreadyAvailable.some(item => item.id === id)) return send(res, 409, { error: "package_id_already_available_locally", id, message: "Un paquet portant cet identifiant est déjà présent dans un registre local." }, cors);
          if (existsSync(targetDir)) return send(res, 409, { error: "package_already_installed", id, message: "Ce paquet est déjà installé. La mise à jour/remplacement doit être effectuée explicitement." }, cors);
          const stageDir = path.join(installedRoot, `.stage-${id}-${randomBytes(6).toString("hex")}`);
          await mkdir(stageDir, { recursive: true });
          try {
            await writeFile(path.join(stageDir, "berkios-package.json"), JSON.stringify(checked.manifest, null, 2) + "\n", { flag: "wx" });
            for (const item of receipt.files) {
              const rel = typeof item.path === "string" ? item.path.replace(/\\/g, "/") : "";
              if (!rel || rel.startsWith("/") || /^[A-Za-z]:/.test(rel) || rel.split("/").some(part => !part || part === "." || part === "..") || !/^[A-Za-z0-9._/-]+$/.test(rel)) throw new Error("unsafe_receipt_path");
              const source = path.resolve(sourceDir, rel);
              if (!source.startsWith(sourceDir + path.sep)) throw new Error("unsafe_receipt_path");
              const bytes = await readFile(source);
              const digest = createHash("sha256").update(bytes).digest("hex");
              if (digest !== item.sha256 || bytes.length !== item.size) throw new Error(`checksum_mismatch:${rel}`);
              const dest = path.join(stageDir, rel);
              await mkdir(path.dirname(dest), { recursive: true });
              await writeFile(dest, bytes, { flag: "wx" });
            }
            await writeFile(path.join(stageDir, "berkios-publish-receipt.json"), JSON.stringify(receipt, null, 2) + "\n", { flag: "wx" });
            await writeFile(path.join(stageDir, "berkios-package-signature.json"), JSON.stringify(signature, null, 2) + "\n", { flag: "wx" });
            await mkdir(installedRoot, { recursive: true });
            await rename(stageDir, targetDir);
          } catch (error) { await rm(stageDir, { recursive: true, force: true }).catch(() => {}); throw error; }
          return send(res, 201, { installed: true, id, version, path: targetDir, signatureVerified: true, files: receipt.files.length }, cors);
        } catch (error) { return send(res, error?.code === "ENOENT" ? 404 : 422, { error: error?.code === "ENOENT" ? "package_not_found" : "package_install_failed", message: error instanceof Error ? error.message : String(error) }, cors); }
      }
      if (url.pathname === "/api/packages/download") {
        const id = typeof body?.id === "string" ? body.id : "";
        if (!/^[a-z][a-z0-9._-]{1,79}$/.test(id)) return send(res, 400, { error: "invalid_package_id" }, cors);
        const requestedVersion = typeof body?.version === "string" ? body.version : null;
        if (requestedVersion && !/^\d+\.\d+\.\d+$/.test(requestedVersion)) return send(res, 400, { error: "invalid_package_version" }, cors);
        let version = requestedVersion;
        if (!version) {
          const versions = await listPublishedVersions(path.join(publishedPackagesDir, id));
          version = versions.sort(compareSemver).at(-1);
        }
        if (!version) return send(res, 404, { error: "package_not_found" }, cors);
        const dir = path.join(publishedPackagesDir, id, version);
        try {
          const manifest = JSON.parse(await readFile(path.join(dir, "berkios-package.json"), "utf8"));
          const receipt = JSON.parse(await readFile(path.join(dir, "berkios-publish-receipt.json"), "utf8"));
          const signature = JSON.parse(await readFile(path.join(dir, "berkios-package-signature.json"), "utf8"));
          if (signature?.format !== "berkios-package-signature/1" || signature?.algorithm !== "Ed25519" || !packageSigningPublicKeyFile) throw new Error("package_signature_missing_or_untrusted");
          const publicPem = await readFile(packageSigningPublicKeyFile, "utf8");
          const publicKey = createPublicKey(publicPem);
          const fingerprint = createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
          if (fingerprint !== signature.publicKeyFingerprint) throw new Error("package_signing_key_fingerprint_mismatch");
          const signedPayload = Buffer.from(signature.payloadBase64 || "", "base64url");
          if (!verifySignature(null, signedPayload, publicKey, Buffer.from(signature.signatureBase64 || "", "base64url"))) throw new Error("package_signature_invalid");
          const signedObject = JSON.parse(signedPayload.toString("utf8"));
          if (signedObject?.format !== "berkios-signed-package/1" || JSON.stringify(signedObject.manifest) !== JSON.stringify(manifest) || JSON.stringify(signedObject.receipt) !== JSON.stringify(receipt)) throw new Error("package_signed_content_mismatch");
          const output = [];
          for (const item of receipt.files) {
            const filePath = path.resolve(dir, item.path);
            if (!filePath.startsWith(dir + path.sep)) throw new Error("unsafe_receipt_path");
            const bytes = await readFile(filePath);
            const digest = createHash("sha256").update(bytes).digest("hex");
            if (digest !== item.sha256) throw new Error(`checksum_mismatch:${item.path}`);
            output.push({ path: item.path, contentBase64: bytes.toString("base64"), sha256: digest, size: bytes.length });
          }
          return send(res, 200, { format: "berkios-package-download/1", manifest, receipt, signature, files: output }, cors);
        } catch (error) { return send(res, error?.code === "ENOENT" ? 404 : 422, { error: error?.code === "ENOENT" ? "package_not_found" : "package_integrity_error", message: error instanceof Error ? error.message : String(error) }, cors); }
      }
      const requested = Array.isArray(body?.packages) ? body.packages.filter(x => typeof x === "string").slice(0, 100) : [];
      if (!requested.length) return send(res, 400, { error: "packages_required", message: "Indiquez un tableau packages contenant les identifiants à résoudre." }, cors);
      const target = typeof body?.target === "string" ? body.target : undefined;
      const lock = resolvePackageDependencies(registry, requested, { target });
      return send(res, 200, { ok: true, lock }, cors);
    } catch (error) {
      return send(res, 422, { error: "package_registry_error", message: error instanceof Error ? error.message : String(error) }, cors);
    }
  }

  // ── Compilation réelle de BERKIOS CODE et validation sémantique de BERKIOS Core ──
  if (url.pathname === "/api/compile") {
    const source = typeof body?.source === "string" ? body.source : "";
    const mode = body?.mode === "core" ? "core" : "bk";
    const language = typeof body?.language === "string" ? body.language : undefined;
    if (!source.trim()) return send(res, 400, { ok: false, error: "source_required", message: "Le code source est vide." }, cors);
    if (source.length > 500_000) return send(res, 413, { ok: false, error: "source_too_large", message: "Le code source dépasse la limite de 500 Ko." }, cors);
    try {
      if (mode === "core") {
        const program = parseCore(source, { language });
        const checked = checkCore(program);
        return send(res, 200, { ok: true, mode, language: program.language || language || null, summary: { functions: checked.functions, types: checked.types, interfaces: program.interfaces?.length || 0 }, diagnostics: [] }, cors);
      }
      const result = compileBerkios(source, { language, file: typeof body?.fileName === "string" ? body.fileName.slice(0, 200) : "studio.bk" });
      return send(res, result.ok ? 200 : 422, { ok: result.ok, mode, language: result.language || language || null, diagnostics: result.diagnostics || [], project: result.ok ? result.project : undefined, cli: result.ok ? result.cli : undefined }, cors);
    } catch (error) {
      return send(res, 422, { ok: false, mode, diagnostics: [{ severity: "error", code: error?.code || "E_CORE_SYNTAX", line: Number(error?.line) || 1, col: Number(error?.col) || 1, message: error instanceof Error ? error.message : String(error) }] }, cors);
    }
  }

  // ── Bibliothèques BERKIOS CODE (extensions) : catalogue GitHub, installation locale ──
  if (url.pathname.startsWith("/api/libraries/")) {
    try {
      if (url.pathname === "/api/libraries/installed") return send(res, 200, { home: librariesHome(), libraries: await listInstalled() }, cors);
      if (url.pathname === "/api/libraries/catalog") return send(res, 200, await fetchCatalog(), cors);
      if (url.pathname === "/api/libraries/install") {
        const catalog = await fetchCatalog();
        const library = await installFromCatalog(String(body?.id ?? ""), { catalog });
        return send(res, 200, { installed: true, library }, cors);
      }
      if (url.pathname === "/api/libraries/remove") { await removeInstalled(String(body?.id ?? "")); return send(res, 200, { removed: true }, cors); }
    } catch (error) {
      const status = ["not_in_catalog", "invalid_id"].includes(error?.code) ? 404 : ["checksum_mismatch", "invalid_library", "catalog_mismatch", "insecure_url", "too_large"].includes(error?.code) ? 422 : 502;
      return send(res, status, { error: error?.code || "library_error", message: error instanceof Error ? error.message : String(error), details: error?.details }, cors);
    }
  }

  // ── BERKIOS PYTHON : interpréteur, catalogue de paquets et exécution explicite ──
  if (url.pathname.startsWith("/api/python/")) {
    try {
      if (url.pathname === "/api/python/status") return send(res, 200, await pythonStatus(), cors);
      if (url.pathname === "/api/python/catalog") return send(res, 200, await pythonCatalog(), cors);
      if (url.pathname === "/api/python/installed") return send(res, 200, await pythonInstalled(), cors);
      if (url.pathname === "/api/python/install") return send(res, 200, await installPythonLibrary(String(body?.id ?? "")), cors);
      if (url.pathname === "/api/python/remove") return send(res, 200, await removePythonLibrary(String(body?.id ?? "")), cors);
      if (url.pathname === "/api/python/execute") return send(res, 200, await executePython({ code:body?.code, timeoutMs:body?.timeoutMs, workingDirectory:body?.workingDirectory, sessionId:body?.sessionId }), cors);
      if (url.pathname === "/api/python/documents") return send(res, 200, { path: documentsDir() }, cors);
      if (url.pathname === "/api/python/app-build") {
        let chosen = "";
        if (typeof body?.outputDir === "string" && body.outputDir.trim()) {
          const v = await validateOutputDir(body.outputDir, { create: true });
          if (!v.ok) return send(res, 400, v, cors);
          chosen = v.path; knownDirs.add(v.path);
        }
        return send(res, 200, await startAppBuild({ project: body?.project, outputRoot: chosen }), cors);
      }
      if (url.pathname === "/api/python/android-build") {
        let chosen = "";
        if (typeof body?.outputDir === "string" && body.outputDir.trim()) {
          const v = await validateOutputDir(body.outputDir, { create: true });
          if (!v.ok) return send(res, 400, v, cors);
          chosen = v.path; knownDirs.add(v.path);
        }
        return send(res, 200, await buildPythonAndroid({ project: body?.project, outputRoot: chosen }), cors);
      }
      if (url.pathname === "/api/python/app-status") return send(res, 200, appBuildStatus(String(body?.jobId ?? "")), cors);
      if (url.pathname === "/api/python/app-cancel") return send(res, 200, cancelAppBuild(String(body?.jobId ?? "")), cors);
      if (url.pathname === "/api/python/analyze") return send(res, 200, await analyzePythonImports(String(body?.source ?? "")), cors);
      if (url.pathname === "/api/python/build-plan") {
        const plan = await createPythonBuildPlan({ sources:body?.sources, target:body?.target || process.platform, projectId:body?.projectId || "berkios-project" });
        return send(res, 200, { ok:true, plan }, cors);
      }
      if (url.pathname === "/api/python/platform-plan") {
        const plan = await createPythonPlatformPlan({ sources:body?.sources, target:body?.target, projectId:body?.projectId || "berkios-project" });
        return send(res, 200, { ok:true, plan }, cors);
      }
      if (url.pathname === "/api/python/build") {
        const plan = await createPythonBuildPlan({ sources:body?.sources, target:body?.target || process.platform, projectId:body?.projectId || "berkios-project" });
        if (!plan.supported) return send(res, 422, { ok:false, error:"python_build_unsupported", message:"Le projet contient des dépendances Python non résolues ou une cible non prise en charge.", plan }, cors);
        const requestedOutput = typeof body?.outputDirectory === "string" ? path.resolve(body.outputDirectory) : path.join(outputDir, "python-build");
        const allowedOutput = requestedOutput === outputDir || requestedOutput.startsWith(outputDir + path.sep) || [...knownDirs].some(dir => requestedOutput === dir || requestedOutput.startsWith(dir + path.sep));
        if (!allowedOutput) return send(res, 403, { ok:false, error:"python_output_not_allowed", message:"Le dossier de sortie doit être dans un dossier choisi ou géré par le Bridge." }, cors);
        const result = await buildPythonRuntime({ plan, outputDirectory:requestedOutput });
        return send(res, 200, { ok:true, plan, runtime:result }, cors);
      }
    } catch (error) {
      const status = error?.code === "python_not_found" ? 503 : error?.code === "not_in_catalog" ? 404 : ["invalid_python_source","invalid_python_workdir","invalid_python_sources","invalid_python_output","invalid_python_build_plan"].includes(error?.code) ? 400 : error?.code === "python_timeout" || error?.code === "python_build_timeout" ? 408 : ["python_build_unsupported","python_cross_compile_unsupported","python_runtime_engine_not_supported"].includes(error?.code) ? 422 : 500;
      return send(res, status, { error:error?.code || "python_engine_error", message:error instanceof Error ? error.message : String(error), details:error?.details }, cors);
    }
  }

  // ── Extensions natives : catalogue HTTPS, compatibilité et empreintes SHA-256 ──
  if (url.pathname.startsWith("/api/extensions/")) {
    try {
      if (url.pathname === "/api/extensions/catalog") return send(res, 200, await fetchNativeExtensionCatalog(), cors);
      if (url.pathname === "/api/extensions/installed") return send(res, 200, { home: nativeExtensionsHome(), extensions: await listInstalledNativeExtensions() }, cors);
      if (url.pathname === "/api/extensions/install") {
        const catalog = await fetchNativeExtensionCatalog();
        const extension = await installNativeExtension(String(body?.id ?? ""), { catalog });
        return send(res, 200, { installed: true, extension }, cors);
      }
      if (url.pathname === "/api/extensions/remove") return send(res, 200, await removeNativeExtension(String(body?.id ?? "")), cors);
    } catch (error) {
      const status = ["not_in_catalog", "invalid_id"].includes(error?.code) ? 404 : ["checksum_mismatch", "invalid_extension", "catalog_mismatch", "insecure_url", "too_large", "invalid_path", "missing_adapter", "incompatible_studio", "builtin_extension", "invalid_catalog", "invalid_url"].includes(error?.code) ? 422 : error?.code === "catalog_not_configured" ? 503 : 502;
      return send(res, status, { error: error?.code || "native_extension_error", message: error instanceof Error ? error.message : String(error), details: error?.details }, cors);
    }
  }

  // ── Dossier de sortie : sélecteur natif, validation, ouverture dans l'explorateur ──
  if (editorService.owns(url.pathname)) { // BERKIOS-EDITOR
    const reply = await editorService.handle(url.pathname, body);
    return send(res, reply.status, reply.body, cors);
  }
  if (url.pathname === "/api/pick-folder") {
    const initial = typeof body?.initial === "string" && path.isAbsolute(body.initial) ? body.initial : outputDir;
    const picked = await pickFolder({ title: "BERKIOS — Choisir le dossier de sortie", initial });
    if (picked.path) knownDirs.add(path.resolve(picked.path));
    return send(res, 200, picked, cors);
  }
  if (url.pathname === "/api/validate-output") {
    const v = await validateOutputDir(body?.path, { create: body?.create === true });
    if (v.ok) knownDirs.add(v.path);
    return send(res, v.ok ? 200 : 400, v, cors);
  }
  if (url.pathname === "/api/open-folder") {
    const target = typeof body?.path === "string" ? path.resolve(body.path) : "";
    const allowed = target && [...knownDirs].some((d) => target === d || target.startsWith(d + path.sep));
    if (!allowed) return send(res, 403, { error: "folder_not_known", message: "Ce dossier n’a pas été produit ou choisi pendant cette session du Bridge." }, cors);
    return send(res, openFolder(target) ? 200 : 500, { opened: true, path: target }, cors);
  }
  // ── BERKIOS Store : uniquement depuis un dossier produit ou choisi pendant cette session ──
  if (url.pathname === "/api/store/inspect" || url.pathname === "/api/store/publish") {
    const folder = typeof body?.folder === "string" && body.folder ? path.resolve(body.folder) : "";
    const allowed = folder && [...knownDirs].some((d) => folder === d || folder.startsWith(d + path.sep));
    if (!allowed) return send(res, 403, { error: "folder_not_known", message: "Choisissez ce dossier avec « Parcourir… » avant de publier." }, cors);
    try {
      if (url.pathname === "/api/store/inspect") {
        const { appId, name, version, publisher, size } = await findRelease(folder);
        return send(res, 200, { appId, name, version, publisher, size }, cors);
      }
      return send(res, 200, await publishToStore({ folder, url: body.url, apiKey: body.apiKey, listing: body.listing }), cors);
    } catch (error) {
      return send(res, error.status || 500, { error: error.code || "store_publish_failed", message: error.message }, cors);
    }
  }
  // ── Mode Application du Studio : ouvre l'interface dans une vraie fenêtre native (hôte + lecteur des applications compilées) ──
  if (url.pathname === "/api/launch-app") {
    try {
      const r = await prepareApplicationPreview({ project: body?.project });
      if (!r.ok) return send(res, r.status || 500, { error: r.error, message: r.message }, cors);
      return send(res, 200, { launched: true, url: r.url, name: r.name }, cors);
    } catch (error) {
      return send(res, 500, { error: "launch_app_failed", message: error instanceof Error ? error.message : "Erreur inconnue" }, cors);
    }
  }
  // ── Mode Web du Studio : l'application s'ouvre dans le navigateur (lecteur servi sur 127.0.0.1) ──
  if (url.pathname === "/api/launch-web") {
    try {
      const r = await launchWebPreview({ project: body?.project });
      if (!r.ok) return send(res, r.status || 500, { error: r.error, message: r.message }, cors);
      return send(res, 200, { launched: true, url: r.url, name: r.name }, cors);
    } catch (error) {
      return send(res, 500, { error: "launch_web_failed", message: error instanceof Error ? error.message : "Erreur inconnue" }, cors);
    }
  }
  // ── Bouton « Ouvrir » après un build web : sert le dossier compilé sur 127.0.0.1 et l'ouvre dans le navigateur ──
  if (url.pathname === "/api/serve-web") {
    const target = typeof body?.path === "string" ? path.resolve(body.path) : "";
    const allowed = target && [...knownDirs].some((d) => target === d || target.startsWith(d + path.sep));
    if (!allowed) return send(res, 403, { error: "folder_not_known", message: "Ce dossier n’a pas été produit ou choisi pendant cette session du Bridge." }, cors);
    try {
      const r = await serveWebFolder({ dir: target });
      if (!r.ok) return send(res, r.status || 500, { error: r.error, message: r.message }, cors);
      return send(res, 200, { served: true, url: r.url }, cors);
    } catch (error) {
      return send(res, 500, { error: "serve_web_failed", message: error instanceof Error ? error.message : "Erreur inconnue" }, cors);
    }
  }
  if (url.pathname === "/api/system/commands") {
    const domain = typeof body?.domain === "string" ? body.domain : null;
    const commands = domain ? SYSTEM_COMMAND_REGISTRY.filter(item => item.domain === domain) : SYSTEM_COMMAND_REGISTRY;
    return send(res, 200, { schemaVersion: "1.0.0", count: commands.length, commands }, cors);
  }
  if (url.pathname === "/api/system/resolve") {
    const name = typeof body?.name === "string" ? body.name : "";
    const command = resolveSystemCommand(name, typeof body?.language === "string" ? body.language : "fr");
    return command ? send(res, 200, { ok: true, command }, cors) : send(res, 404, { ok: false, error: "system_command_not_found", name: name.slice(0, 100) }, cors);
  }
  if (url.pathname === "/api/system/sql-session") {
    // Transaction SQL en bloc (« transaction … fin-transaction ») : une connexion dédiée reste ouverte entre les requêtes, une seule à la fois.
    const granted = body?.grantedPermissions ?? [];
    if (!granted.includes("sql.write")) return send(res, 403, { error: "permission_denied", message: "Permission SQL requise : sql.write." }, cors);
    const action = body?.action;
    try {
      if (action === "begin") {
        if (sqlSessions.size) return send(res, 409, { error: "sql_transaction_busy", message: "Une transaction SQL est déjà en cours." }, cors);
        const id = randomUUID();
        const session = { db: null, timer: null };
        sqlSessions.set(id, session);
        try {
          const systemRoot = path.resolve(process.env.BERKIOS_SYSTEM_WORKSPACE || path.join(outputDir, "system-workspace"));
          session.db = await createSqliteAdapter(systemRoot);
          session.db.exec("BEGIN IMMEDIATE");
        } catch (error) { try { session.db?.close(); } catch {} sqlSessions.delete(id); throw error; }
        session.timer = setTimeout(() => { try { endSqlSession(id, "rollback"); } catch {} }, 60000);
        session.timer.unref?.();
        return send(res, 200, { ok: true, id }, cors);
      }
      if (action === "commit" || action === "rollback") {
        const ended = endSqlSession(typeof body?.id === "string" ? body.id : "", action);
        if (!ended) return send(res, 409, { error: "sql_transaction_unknown", message: "Transaction SQL introuvable ou expirée (60 s maximum)." }, cors);
        return send(res, 200, { ok: true }, cors);
      }
      return send(res, 400, { error: "invalid_action", message: "Action attendue : begin, commit ou rollback." }, cors);
    } catch (error) {
      const normalized = systemCommandError(error);
      return send(res, normalized.status, normalized.body, cors);
    }
  }
  if (url.pathname === "/api/system/execute") {
    const command = typeof body?.command === "string" ? body.command : "";
    const authorization = authorizeSystemCommand(command, body?.grantedPermissions ?? []);
    if (!authorization.ok) return send(res, authorization.status, authorization, cors);
    if (!SYSTEM_COMMANDS.includes(command)) return send(res, 501, { error: "system_command_unavailable", message: `Commande système non activée : ${command.slice(0, 80)}`, availableCommands: SYSTEM_COMMANDS }, cors);
    try {
      const systemRoot = path.resolve(process.env.BERKIOS_SYSTEM_WORKSPACE || path.join(outputDir, "system-workspace"));
      const granted = body?.grantedPermissions ?? [];
      const options = { root: systemRoot, grantedPermissions: granted, allowPrivateNetwork: process.env.BERKIOS_SYSTEM_ALLOW_PRIVATE_NETWORK === "1" };
      if (['stocker','charger','oublier'].includes(command)) {
        if (!granted.includes(command === 'charger' ? 'storage.read' : 'storage.write')) return send(res, 403, { error: 'permission_denied', message: 'Permission de stockage manquante.' }, cors);
        options.storage = await createPersistentStorage(systemRoot);
      }
      if (command.startsWith('sql-')) {
        const required = command === 'sql-lire' || command === 'sql-requete-parametree' ? 'sql.read' : command === 'sql-supprimer' ? 'sql.delete' : command === 'sql-transaction' ? 'sql.transaction' : command === 'sql-executer' ? 'sql.execute' : 'sql.write';
        if (!granted.includes(required)) return send(res, 403, { error: 'permission_denied', message: `Permission SQL requise : ${required}.` }, cors);
        const transactionId = typeof body?.transactionId === "string" ? body.transactionId : "";
        if (transactionId) {
          const session = sqlSessions.get(transactionId);
          if (!session?.db) return send(res, 409, { error: "sql_transaction_unknown", message: "Transaction SQL introuvable ou expirée (60 s maximum)." }, cors);
          options.db = session.db; options.keepDb = true;
        } else options.db = await createSqliteAdapter(systemRoot);
      }
      try {
        const result = await executeSystemCommand(command, body?.args ?? [], options);
        return send(res, 200, { ok: true, command, result }, cors);
      } finally { if (!options.keepDb) try { options.db?.close(); } catch {} }
    } catch (error) {
      const normalized = systemCommandError(error);
      return send(res, normalized.status, normalized.body, cors);
    }
  }

  const verified = verifyPackage(body?.package || body);
  if (!verified.ok) return send(res, verified.status, { error: verified.error }, cors);
  const analysis = analyzeProject(verified.project);
  if (url.pathname === "/api/analyze") return send(res, analysis.ok ? 200 : 422, { status: analysis.ok ? "analysis_ok" : "analysis_failed", ...analysis }, cors);
  if (!analysis.ok) return send(res, 422, { error: "project_validation_failed", analysis }, cors);
  if (url.pathname === "/api/site/archive") {
    // Site statique du projet, en archive ZIP (base64) : le Studio l'envoie ensuite à l'hébergement de sites. Rien n'est écrit sur le disque.
    let runtime = null;
    try { runtime = await resolveRuntimeConfig(verified.project, body?.runtime); } catch (error) { return send(res, 424, { error: "runapp_publish_failed", message: error instanceof Error ? error.message : "Publication RunApp impossible." }, cors); }
    const r = buildSiteArchive({ project: verified.project, siteUrl: typeof body?.siteUrl === "string" ? body.siteUrl : undefined, runtime });
    if (!r.ok) return send(res, r.status, { error: r.error, message: r.message }, cors);
    return send(res, 200, { status: "site_archived", zipBase64: r.zip.toString("base64"), bytes: r.bytes, fileCount: r.fileCount, pages: r.pages, warnings: r.warnings }, cors);
  }

  const requestedBuild = body?.buildTarget || null;
  const buildMode = body?.buildMode || "release";
  const cleanBuild = body?.cleanBuild === true;
  const buildName = typeof body?.buildName === "string" ? body.buildName.trim() : "";
  const buildNumber = String(body?.buildNumber ?? "1");
  const splitPerAbi = body?.splitPerAbi === true;
  const obfuscate = body?.obfuscate === true;
  if (requestedBuild && !["windows", "linux", "macos", "android-apk", "android-aab", "web"].includes(requestedBuild)) return send(res, 400, { error: "target_build_not_supported_yet", supportedBuildTargets: ["windows", "linux", "macos", "android-apk", "android-aab", "web"], requestedBuild }, cors);
  if (!["debug", "profile", "release"].includes(buildMode)) return send(res, 400, { error: "invalid_build_mode", supportedBuildModes: ["debug", "profile", "release"] }, cors);
  if (buildName && !/^[0-9][0-9A-Za-z.+-]{0,31}$/.test(buildName)) return send(res, 400, { error: "invalid_build_name", message: "La version Android doit commencer par un chiffre et ne contenir que lettres, chiffres, points, + ou - (32 caractères maximum)." }, cors);
  if (!/^([1-9][0-9]{0,9})$/.test(buildNumber) || Number(buildNumber) > 2147483647) return send(res, 400, { error: "invalid_build_number", message: "Le numéro de build doit être un entier entre 1 et 2147483647." }, cors);
  if (splitPerAbi && requestedBuild !== "android-apk") return send(res, 400, { error: "split_per_abi_requires_apk", message: "La séparation par architecture est disponible uniquement pour le paquet Android APK." }, cors);
  if (obfuscate && (!requestedBuild?.startsWith("android-") || buildMode === "debug")) return send(res, 400, { error: "obfuscation_requires_android_profile_or_release", message: "L’obfuscation est disponible pour Android en mode Profile ou Release." }, cors);
  if (requestedBuild && requestedBuild === "windows" && buildMode === "profile") {
    // Flutter supports profile builds on Windows; keep the mode unchanged.
  }
  const requiredTarget = ["windows","linux","macos"].includes(requestedBuild) ? requestedBuild : requestedBuild?.startsWith("android-") ? "android" : requestedBuild === "web" ? "web" : null;
  if (requiredTarget && !(verified.project.targets || []).includes(requiredTarget)) return send(res, 400, { error: "build_target_not_in_project", message: `La cible ${requiredTarget} doit être cochée dans le projet avant la compilation.`, requestedBuild, projectTargets: verified.project.targets || [] }, cors);
  const pythonProjectSources = requestedBuild ? collectProjectPythonSources(verified.project) : [];
  let pythonBuildPlan = null;
  if (requestedBuild && pythonProjectSources.length) {
    const pythonTarget = ["windows","linux","macos"].includes(requestedBuild) ? requestedBuild : requestedBuild.startsWith("android-") ? "android" : "web";
    try {
      pythonBuildPlan = ["android", "web"].includes(pythonTarget)
        ? await createPythonPlatformPlan({ sources:pythonProjectSources, target:pythonTarget, projectId:verified.project.id || verified.project.name || "berkios-project" })
        : await createPythonBuildPlan({ sources:pythonProjectSources, target:pythonTarget, projectId:verified.project.id || verified.project.name || "berkios-project" });
    } catch (error) {
      const missingPython = error?.code === "python_not_found";
      return send(res, missingPython ? 503 : 422, {
        error:error?.code || "python_dependency_scan_failed",
        message:missingPython ? "Python 3.10+ doit être installé sur le PC du développeur pour analyser les dépendances du projet." : (error instanceof Error ? error.message : "Impossible d'analyser les imports Python."),
      }, cors);
    }
    if (!pythonBuildPlan.supported) {
      return send(res, 422, {
        error:"python_build_unsupported",
        message:`Des imports Python ne sont pas compatibles avec la cible ${pythonTarget}. Consultez blockedImports et warnings avant de compiler.`,
        pythonBuild:pythonBuildPlan
      }, cors);
    }
    if (["windows","linux","macos"].includes(pythonTarget)) {
      const hostTarget = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : process.platform;
      if (pythonTarget !== hostTarget) return send(res, 422, {
        error:"python_cross_compile_unsupported",
        message:`Le runtime Python desktop doit être construit sur la plateforme cible (${pythonTarget}). Machine de build actuelle : ${hostTarget}.`,
        pythonBuild:pythonBuildPlan
      }, cors);
    }
  }

  // ── Moteur et dossier de sortie choisis dans le Studio ──
  const engine = body?.engine ?? "flutter";
  if (!ENGINES.includes(engine)) return send(res, 400, { error: "unknown_engine", supportedEngines: ENGINES, requestedEngine: String(engine).slice(0, 40) }, cors);
  if (pythonBuildPlan && engine !== "flutter") return send(res, 422, {
    error:"python_runtime_engine_not_supported",
    message:"Le runtime Python intégré est raccordé au générateur Flutter (desktop, Android et Web). Les moteurs Native et Site nécessitent leurs adaptateurs Python dédiés.",
    pythonBuild:pythonBuildPlan
  }, cors);
  let baseDir = outputDir;
  if (typeof body?.outputDir === "string" && body.outputDir.trim()) {
    const v = await validateOutputDir(body.outputDir, { create: body?.createOutputDir === true });
    if (!v.ok) return send(res, 400, v, cors);
    baseDir = v.path; knownDirs.add(v.path);
  }
  if (engine === "native" || engine === "site" || engine === "tauri") {
    if (!requestedBuild) return send(res, 400, { error: "build_target_required", message: "Ce moteur génère directement l’application : indiquez la cible (buildTarget)." }, cors);
    try {
      const builder = engine === "native" ? buildWithNativeEngine : engine === "tauri" ? buildWithTauriEngine : buildWithSiteEngine;
      const runtime = engine === "site" ? await resolveRuntimeConfig(verified.project, body?.runtime) : null;
      const r = await builder({ project: verified.project, envelope: body?.package || body, outputDir: baseDir, target: requestedBuild, buildMode, siteUrl: typeof body?.siteUrl === "string" ? body.siteUrl : undefined, ...(engine === "site" ? { runtime } : {}) });
      if (!r.ok) return send(res, r.status || 500, { error: r.error, message: r.message, engine }, cors);
      knownDirs.add(r.outputDirectory);
      const { ok: _ok, status: _status, ...rest } = r;
      return send(res, 201, { status: "generated_and_built", ...rest, analysis }, cors);
    } catch (error) {
      return send(res, 500, { error: "engine_build_failed", engine, message: error instanceof Error ? error.message : "Erreur inconnue" }, cors);
    }
  }
  if (requestedBuild?.startsWith("android-") && engine === "flutter") {
    const toolchain = await checkAndroidToolchain();
    if (!toolchain.ok) {
      return send(res, 424, {
        error: "android_toolchain_not_ready",
        message: "La compilation Android exige un JDK compatible, Android SDK, Android SDK Command-line Tools et les licences Android acceptées. Installez/configurez ces outils, puis exécutez `flutter doctor --android-licenses` et `flutter doctor -v`. Relancez ensuite BERKIOS.\n\nDiagnostic Flutter :\n" + (toolchain.output || "Aucune sortie de diagnostic."),
        setupGuide: ["Installer un JDK compatible avec la version de Flutter utilisée.", "Installer Android Studio et Android SDK Platform-Tools, Build-Tools et Command-line Tools.", "Définir ANDROID_HOME ou ANDROID_SDK_ROOT si Flutter ne détecte pas le SDK.", "Exécuter flutter doctor --android-licenses puis accepter les licences.", "Vérifier que la section Android toolchain est validée dans flutter doctor -v."]
      }, cors);
    }
  }
  if (requestedBuild && process.env.BERKIOS_ENABLE_FLUTTER_BUILD === "0") {
    return send(res, 403, { error: "flutter_build_disabled", message: "La compilation Flutter a été désactivée explicitement (BERKIOS_ENABLE_FLUTTER_BUILD=0). Retirez cette variable ou lancez le Bridge avec « node server.mjs --build » après avoir configuré Flutter et les SDK nécessaires." }, cors);
  }

  let projectDir;
  try {
    projectDir = await uniqueProjectDir(safeName(verified.project.name), baseDir);
    knownDirs.add(projectDir);
    const nativeTargets = new Set(verified.project.targets || []);
    // Le squelette natif est limité à la cible demandée pour éviter qu’un build
    // Android ne dépende d’une configuration Windows (et inversement).
    const platforms = requestedBuild === "windows" ? ["windows"]
      : requestedBuild?.startsWith("android-") ? ["android"]
      : requestedBuild === "web" ? ["web"]
      : ["linux","macos"].includes(requestedBuild) ? [requestedBuild]
      : [...nativeTargets].filter(t => ["windows", "linux", "macos", "android", "web"].includes(t));
    if (platforms.length) {
      const packageId = String(verified.project.androidPackageId || `com.berkios.${safeName(verified.project.name).toLowerCase()}`).toLowerCase();
      const org = packageId.includes(".") ? packageId.split(".").slice(0, -1).join(".") : "com.berkios";
      const scaffold = await runFlutterCreate(projectDir, safeName(verified.project.name).toLowerCase(), platforms, org);
      if (!scaffold.ok) {
        return send(res, 502, { status: "generated_scaffold_failed", error: "flutter_create_failed", message: `Flutter n’a pas réussi à créer le squelette natif (${platforms.join(", ")}).`, projectDirectory: projectDir, build: { status: "failed", exitCode: scaffold.code, logTail: scaffold.output } }, cors);
      }
    }
    if (platforms.includes("android")) await configureAndroidProject(verified.project, projectDir);
    let pythonPlatformIntegration = null;
    if (platforms.includes("android") && pythonBuildPlan?.target === "android") {
      pythonPlatformIntegration = await configureAndroidPythonProject(projectDir, pythonBuildPlan, pythonProjectSources);
    }
    const bundledResources = (body?.package && typeof body.package === "object" ? body.package.resources : null) || body?.resources || null;
    let flutterRuntime = null;
    try { flutterRuntime = await resolveRuntimeConfig(verified.project, body?.runtime); } catch (error) { return send(res, 424, { error: "runapp_publish_failed", message: error instanceof Error ? error.message : "Publication RunApp impossible." }, cors); }
    const result = await generateFlutterProject(verified.project, projectDir, bundledResources, { runtime: flutterRuntime });
    if (flutterRuntime && !flutterRuntime.appId) result.warnings = [...(result.warnings || []), flutterRuntime.warning];
    if (pythonBuildPlan?.target === "android" || pythonBuildPlan?.target === "web") {
      const hostIntegration = await configurePythonDartHost(projectDir, pythonBuildPlan.target);
      pythonPlatformIntegration = { ...(pythonPlatformIntegration || {}), ...hostIntegration };
    }
    if (platforms.includes("web") && pythonBuildPlan?.target === "web") {
      pythonPlatformIntegration = await configureWebPythonProject(projectDir);
    }
    let pythonRuntimeBuild = null;
    if (pythonBuildPlan) {
      try {
        if (["windows","linux","macos"].includes(pythonBuildPlan.target)) {
          pythonRuntimeBuild = await buildPythonRuntime({ plan:pythonBuildPlan, outputDirectory:projectDir });
        }
        await writeFile(path.join(projectDir, "berkios.python.json"), JSON.stringify(pythonBuildPlan, null, 2), "utf8");
      } catch (error) {
        return send(res, 502, {
          status:"python_runtime_build_failed",
          error:error?.code || "python_runtime_build_failed",
          message:error instanceof Error ? error.message : "Impossible de préparer le runtime Python.",
          projectDirectory:projectDir,
          pythonBuild:pythonBuildPlan
        }, cors);
      }
    }
    await copyFile(path.join(here, "installer.mjs"), path.join(projectDir, "build-installer.mjs"));
    // Le script copié dans le projet retrouve ainsi BERKIOS SETUP depuis build-installer.bat.
    await writeFile(path.join(projectDir, "berkios-setup.json"), JSON.stringify({ setupDir: path.resolve(here, "..", "berkios_setup") }, null, 2), "utf8");
    await writeFile(path.join(projectDir, "source.berkios"), JSON.stringify(body?.package || body, null, 2), { flag: "wx", mode: 0o600 });
    let build = { status: "not_requested" };
    if (requestedBuild) {
      const run = await runFlutterBuild(projectDir, requestedBuild, { buildMode, cleanBuild, buildName, buildNumber, splitPerAbi, obfuscate });
      const isWindows = requestedBuild === "windows";
      const isDesktop = ["windows","linux","macos"].includes(requestedBuild);
      const modeLabel = buildMode[0].toUpperCase() + buildMode.slice(1);
      const artifactDirectory = requestedBuild === "windows"
        ? path.join(projectDir, "build", "windows", "x64", "runner", modeLabel)
        : requestedBuild === "linux"
          ? path.join(projectDir, "build", "linux", "x64", buildMode, "bundle")
          : requestedBuild === "macos"
            ? path.join(projectDir, "build", "macos", "Build", "Products", modeLabel)
            : requestedBuild === "web"
              ? path.join(projectDir, "build", "web")
              : requestedBuild === "android-aab"
                ? path.join(projectDir, "build", "app", "outputs", "bundle", buildMode)
                : path.join(projectDir, "build", "app", "outputs", "flutter-apk");
      build = { target: requestedBuild, buildMode, cleanBuild, status: run.ok ? "succeeded" : "failed", exitCode: run.code, logTail: run.output, artifactDirectory: run.ok ? artifactDirectory : null };
      if (!run.ok) return send(res, 502, { status: "generated_build_failed", error: "flutter_build_failed", message: `La génération du projet a réussi, mais Flutter a échoué (code ${run.code ?? "inconnu"}). Consultez le journal de compilation.`, projectDirectory: projectDir, generator: result.generator, analysis, build }, cors);
      if (pythonRuntimeBuild?.bundled && isDesktop) {
        const runtimeSource = path.join(projectDir, "python-runtime");
        let runtimeDestination = path.join(artifactDirectory, "python-runtime");
        if (requestedBuild === "macos") {
          const entries = await readdir(artifactDirectory, { withFileTypes:true }).catch(() => []);
          const appBundle = entries.find(entry => entry.isDirectory() && entry.name.endsWith(".app"));
          if (!appBundle) return send(res, 502, { error:"macos_app_bundle_not_found", message:"Flutter a réussi le build macOS, mais le bundle .app est introuvable pour intégrer le runtime Python." }, cors);
          runtimeDestination = path.join(artifactDirectory, appBundle.name, "Contents", "MacOS", "python-runtime");
        }
        await rm(runtimeDestination, { recursive:true, force:true });
        await cp(runtimeSource, runtimeDestination, { recursive:true });
        build.pythonRuntime = { bundled:true, directory:runtimeDestination, dependencies:pythonRuntimeBuild.dependencies, warnings:pythonRuntimeBuild.warnings, target:requestedBuild };
      }
      if (isWindows && buildMode === "release") {
        const installer = await buildWindowsInstaller({ projectDir, appName: verified.project.name, version: verified.project.appVersion || "1.0.0", appId: result.appId, publisher: verified.project.author || undefined });
        build.installer = installer;
      } else if (isWindows) {
        build.installer = { status: "skipped", message: "L’installateur Windows est créé uniquement pour les builds Release." };
      } else {
        const suffix = buildMode === "release" ? "release" : buildMode;
        if (requestedBuild === "android-apk" && splitPerAbi) {
          build.artifactPaths = ["armeabi-v7a", "arm64-v8a", "x86_64"].map((abi) => path.join(artifactDirectory, `app-${abi}-${suffix}.apk`));
        } else {
          build.artifactPath = requestedBuild === "web" ? path.join(artifactDirectory, "index.html") : path.join(artifactDirectory, requestedBuild === "android-aab" ? `app-${suffix}.aab` : `app-${suffix}.apk`);
        }
        build.message = requestedBuild === "web" ? `Application Web (${buildMode}) compilée. Utilisez « Ouvrir dans le navigateur » (elle a besoin d’un serveur local) ou déployez le dossier build/web.` : requestedBuild === "android-aab" ? `Bundle Android AAB (${buildMode}) compilé.` : splitPerAbi ? `APK Android séparés par architecture (${buildMode}) compilés.` : `APK Android (${buildMode}) compilé.`;
      }
    }
    return send(res, 201, {
      status: requestedBuild ? "generated_and_built" : "flutter_project_generated",
      engine: "flutter",
      outputDirectory: projectDir,
      projectDirectory: projectDir,
      package: path.basename(projectDir) + ".berkios",
      generator: result.generator,
      sourceFiles: result.sourceFiles,
      targets: verified.project.targets,
      pythonBuild: pythonRuntimeBuild || pythonBuildPlan,
      pythonPlatformIntegration,
      buildConfiguration: requestedBuild ? { target: requestedBuild, mode: buildMode, clean: cleanBuild, buildName: buildName || null, buildNumber: requestedBuild.startsWith("android-") ? buildNumber : null, splitPerAbi: requestedBuild === "android-apk" && splitPerAbi, obfuscate: requestedBuild.startsWith("android-") && obfuscate } : null,
      analysis,
      build,
      message: requestedBuild === "windows" ? (build.installer?.status === "succeeded" ? "Application Flutter compilée et installateur Setup.exe créé." : build.installer?.status === "skipped" ? `Application Flutter compilée. ${build.installer.message}` : "Application Flutter compilée, mais la création de l’installateur a échoué.") : requestedBuild === "android-apk" ? "APK Android compilé avec succès." : requestedBuild === "android-aab" ? "Bundle Android AAB compilé avec succès." : requestedBuild === "web" ? "Application Web compilée avec succès." : "Projet Flutter généré. Sélectionnez une cible puis lancez la compilation dans le Studio."
    }, cors);
  } catch (error) {
    return send(res, 500, { error: "generation_failed", message: error instanceof Error ? error.message : "Erreur inconnue", projectDirectory: projectDir || null }, cors);
  }
});

// Envois volumineux et compilations longues : pas de délai maximal sur la requête.
server.requestTimeout = 0;
server.headersTimeout = 120_000;
server.timeout = 0;
excelRelay.startPaneServer({ bridgeDir: here }); // BERKIOS-EXCEL-RELAY
server.listen(port, host, () => {
  console.log(`Berkios Bridge v${BRIDGE_VERSION} écoute sur http://${host}:${port}`);
  void checkFlutter();
  console.log(`Origines autorisées : ${[...allowedOrigins].join(", ")}`);
  if (process.env.BERKIOS_ENABLE_FLUTTER_BUILD === "1") console.log("Compilation Flutter activée (Windows et Android selon les cibles du projet). Les runners natifs sont créés avec flutter create.");
  else console.warn("Compilation Windows désactivée explicitement par BERKIOS_ENABLE_FLUTTER_BUILD=0.");
  if (tokenWasGenerated) {
    const studioOrigin = [...allowedOrigins][0] || "http://127.0.0.1:5173";
    console.warn("BERKIOS_BRIDGE_TOKEN n'était pas défini : un jeton aléatoire a été généré pour cette session.");
    console.warn("Ouvrez le Studio avec ce lien pour le lui transmettre (ou utilisez start.bat à la racine) :");
    console.warn(`${studioOrigin}/?bridgeToken=${token}`);
  }
});
