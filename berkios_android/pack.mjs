// Emballe un projet BERKIOS « Python uniquement » dans le client Android : ni Flutter, ni SDK, ni JDK.
//   node berkios_android/pack.mjs projet.berkios.json [dossier de sortie]
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { patchManifest } from "./lib/axml.mjs";
import { signApk, signingKey } from "./lib/sign.mjs";
import { content, makeEntry, readZip, writeZip } from "./lib/zip.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const studio = path.dirname(here);
const at = (...parts) => path.join(here, ...parts);

export const SUPPORTED = new Set(["label", "button", "input", "checkbox", "switch", "slider", "dropdown", "select", "panel", "image",
  "radio", "datepicker", "kpi", "chart", "table", "datatable", "drawing", "gamecanvas"]);
const WEB = ["index.html", "style.css", "app.js"];
const PYODIDE = ["pyodide.js", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

export const defaultKeyFile = () => process.env.BERKIOS_ANDROID_KEY || path.join(os.homedir(), ".berkios", "android", "signature.pem");

const fail = (code, message) => Object.assign(new Error(message), { code });
const ascii = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function packageId(project) {
  const safe = ascii(project.name).toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "application";
  const id = String(project.androidPackageId || `com.berkios.${/^[a-z]/.test(safe) ? safe : "app_" + safe}`).toLowerCase();
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(id)) throw fail("invalid_python_sources", `Identifiant Android invalide : ${id}. Utilisez un format comme com.berkios.monapplication.`);
  return id;
}

function sources(project) {
  const list = [project.pyCode, project.application?.source, ...(project.modules || []).map((m) => m.source)];
  for (const i of project.interfaces) list.push(i.script?.source, ...i.widgets.map((w) => w.script?.source));
  return list.filter(Boolean).map(String);
}

/** Modules importés qui n'existent pas dans le Python embarqué. */
export async function missingModules(project) {
  const known = new Set(["berkios", "berkios_installer", "berkios_host", "js", "pyodide"]);
  for (const name of JSON.parse(await readFile(at("vendor", "pyodide", "builtin-modules.json"), "utf8"))) known.add(name);
  for (const entry of readZip(await readFile(at("vendor", "pyodide", "python_stdlib.zip")))) known.add(entry.name.split("/")[0].replace(/\.pyc?$/, ""));
  const missing = new Set();
  for (const code of sources(project)) {
    for (const [, from, list] of code.matchAll(/^[ \t]*(?:from[ \t]+([A-Za-z_][\w.]*)[ \t]+import\b|import[ \t]+([A-Za-z_][\w. \t,]*))/gm)) {
      for (const item of from ? [from] : list.split(",")) {
        const name = item.trim().split(/[.\s]/)[0];
        if (name && !known.has(name)) missing.add(name);
      }
    }
  }
  return [...missing].sort();
}

function iconPng(project) {
  const [prefix, encoded] = String(project.icon || "").split(",", 2);
  if (prefix !== "data:image/png;base64") return null;
  const png = Buffer.from(encoded || "", "base64");
  return png.length > 24 && png.toString("latin1", 1, 4) === "PNG" && Math.max(png.readUInt32BE(16), png.readUInt32BE(20)) <= 256 ? png : null;
}

export async function buildAndroidApk({ project, outputDir, keyFile = defaultKeyFile(), log = () => {} }) {
  if (project?.programming !== "python" || !Array.isArray(project.interfaces) || !project.interfaces.length) {
    throw fail("invalid_python_sources", "berkios_android emballe les projets « Python uniquement ».");
  }
  const unsupported = [...new Set(project.interfaces.flatMap((i) => i.widgets.map((w) => w.type)))].filter((t) => !SUPPORTED.has(t)).sort();
  if (unsupported.length) throw fail("invalid_python_sources", `Composants pas encore pris en charge sur Android : ${unsupported.join(", ")}.`);
  const missing = await missingModules(project);
  if (missing.length) throw fail("invalid_python_sources", `Modules Python absents de l'application Android : ${missing.join(", ")}. Seule la bibliothèque standard est disponible.`);

  const name = String(project.name || "Application").trim().slice(0, 100) || "Application";
  const id = packageId(project);
  const version = String(project.appVersion || "1.0.0");
  const [major = 1, minor = 0, patch = 0] = version.split(/[^0-9]+/).filter(Boolean).map(Number);
  const versionCode = Math.min(Math.max(1, major * 10000 + Math.min(minor, 99) * 100 + Math.min(patch, 99)), 2100000000);
  const main = project.interfaces.find((i) => i.id === (project.mainInterfaceId || project.activeInterfaceId)) || project.interfaces[0];
  const portrait = Number(main.canvas?.height) > Number(main.canvas?.width);

  log("Préparation du client Android…");
  const icon = iconPng(project);
  const entries = readZip(await readFile(at("prebuilt", "client.apk"))).map((entry) => {
    if (entry.name === "AndroidManifest.xml") {
      return makeEntry(entry.name, patchManifest(content(entry), {
        texts: { "com.berkios.client": id, BERKIOSAPPLABEL: name, BERKIOSVERSION: version },
        numbers: { versionCode, screenOrientation: portrait ? 7 : 6 },
      }));
    }
    if (icon && entry.name.endsWith("ic_launcher.png")) return makeEntry(entry.name, icon, { store: true });
    // resources.arsc doit rester non compressé et aligné (Android 11 et suivants).
    return entry.name === "resources.arsc" || entry.name.endsWith(".png") ? makeEntry(entry.name, content(entry), { store: true }) : entry;
  });

  log("Ajout de Python et de votre projet…");
  const files = [];
  const add = (file, bytes) => entries.push(makeEntry(`assets/www/${file}`, bytes));
  const python = async (file, source) => { files.push(file); add(file, await readFile(source)); };
  for (const file of WEB) add(file, await readFile(at("web", file)));
  for (const file of PYODIDE) add(`pyodide/${file}`, await readFile(at("vendor", "pyodide", file)));
  await python("engine/boot.py", at("web", "boot.py"));
  await python("engine/berkios/__init__.py", path.join(studio, "python", "berkios", "__init__.py"));
  for (const file of ["__init__.py", "runtime.py", "media.py"]) {
    await python(`engine/berkios_installer/${file}`, path.join(studio, "berkios-installer", "berkios_installer", file));
  }
  const data = { ...project };
  delete data.icon;
  const projectFile = "app/projet.berkios.json";
  files.push(projectFile);
  add(projectFile, Buffer.from(JSON.stringify(data)));
  if (project.pyCode) { files.push("app/pyCode/main.py"); add("app/pyCode/main.py", Buffer.from(String(project.pyCode))); }
  add("files.json", Buffer.from(JSON.stringify({ project: projectFile, files })));

  log("Signature de l'APK…");
  const newKey = !existsSync(keyFile);
  const apk = signApk(writeZip(entries), await signingKey(keyFile));
  if (newKey) log(`Nouvelle clé de signature : ${keyFile}\nSauvegardez ce fichier : sans lui, les mises à jour ne s'installeront pas par-dessus l'application.`);
  await mkdir(outputDir, { recursive: true });
  const slug = ascii(name).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "application";
  const file = path.join(outputDir, `${slug}-${ascii(version).replace(/[^A-Za-z0-9.]+/g, "-")}.apk`);
  await writeFile(file + ".tmp", apk);
  await rename(file + ".tmp", file);
  return { apkPath: file, packageId: id, versionCode, size: apk.length, keyFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [input, output] = process.argv.slice(2);
  if (!input) {
    console.error("Usage : node berkios_android/pack.mjs <projet.berkios.json> [dossier de sortie]");
    process.exit(2);
  }
  try {
    const project = JSON.parse((await readFile(input, "utf8")).replace(/^\uFEFF/, ""));
    const result = await buildAndroidApk({ project, outputDir: path.resolve(output || "android"), log: console.log });
    console.log(`APK créé : ${result.apkPath} (${(result.size / 1048576).toFixed(1)} Mo, ${result.packageId})`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
