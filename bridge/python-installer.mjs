// Installateur Windows d'une application « Python uniquement » : BERKIOS SETUP appliqué au dossier produit par
// berkios-installer. Utilisable seul, sans recompiler l'application :
//   node bridge/python-installer.mjs MonProjet.berkios.json [dossier « windows » de l'application]
import { access, copyFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildWindowsInstaller } from "./installer.mjs";

const APP_EXE = "berkios_app.exe"; // nom donné par « flutter create --project-name berkios_app »
// Bibliothèques Visual C++ exigées par Flutter, absentes d'un Windows neuf : placées à côté de l'application.
const VC_RUNTIME = ["msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"];
const has = async (p) => { try { await access(p); return true; } catch { return false; } };

export async function buildPythonInstaller({ project, appDir, env = process.env, deps = {} }) {
  if (!(await has(path.join(appDir, APP_EXE)))) {
    return { status: "failed", message: `Application introuvable : ${path.join(appDir, APP_EXE)}. Compilez-la d'abord (bouton « Application Python »).` };
  }
  const missing = [];
  for (const dll of VC_RUNTIME) {
    if (await has(path.join(appDir, dll))) continue;
    try { await copyFile(path.join(env.SystemRoot || "C:\\Windows", "System32", dll), path.join(appDir, dll)); }
    catch { missing.push(dll); }
  }
  const result = await (deps.buildWindowsInstaller || buildWindowsInstaller)({
    appName: project.name, version: project.appVersion, appId: project.appId, publisher: project.author,
    sourceDir: appDir, outputDir: path.join(path.dirname(appDir), "installateur"), executableName: APP_EXE, env,
  });
  if (missing.length) result.message += `\nAttention : ${missing.join(", ")} non inclus ; installez « Microsoft Visual C++ Redistributable » sur les postes qui en manquent.`;
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { documentsDir, appFolder } = await import("./python-app.mjs");
  const [file, folder] = process.argv.slice(2);
  if (!file) { console.error("Usage : node bridge/python-installer.mjs MonProjet.berkios.json [dossier de l'application]"); process.exit(1); }
  const project = JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, ""));
  const appDir = path.resolve(folder || path.join(documentsDir(), appFolder(project.name), "windows"));
  const result = await buildPythonInstaller({ project, appDir });
  console.log(result.message);
  if (result.installerPath) console.log(`Installateur : ${result.installerPath}\nPaquet Store : ${result.packagePath}`);
  else if (result.logTail) console.log(result.logTail);
  if (result.status !== "succeeded") process.exitCode = 1;
}
