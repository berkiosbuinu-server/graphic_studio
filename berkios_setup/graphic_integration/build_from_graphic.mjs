#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

function argsOf(argv) {
  const out = {};
  for (let i=0;i<argv.length;i++) {
    if (argv[i].startsWith("--")) out[argv[i].slice(2)] = argv[++i];
  }
  return out;
}
const args = argsOf(process.argv.slice(2));
const required = ["graphic-root","source","output-dir","result"];
for (const key of required) if (!args[key]) throw new Error(`Argument obligatoire absent : --${key}`);
const graphicRoot = path.resolve(args["graphic-root"]);
const sourcePath = path.resolve(args.source);
const outputDir = path.resolve(args["output-dir"]);
const resultPath = path.resolve(args.result);
const bridgeDir = path.join(graphicRoot, "bridge");
const compilerEntry = path.join(graphicRoot, "compiler", "src", "index.mjs");
const engineEntry = path.join(bridgeDir, "engines", "native", "index.mjs");
const generatorEntry = path.join(bridgeDir, "generator.mjs");

for (const p of [engineEntry, generatorEntry]) {
  try { await fs.access(p); } catch { throw new Error(`BERKIOS GRAPHIC incomplet : fichier introuvable ${p}`); }
}

let project;
let extraResources = null;
const ext = path.extname(sourcePath).toLowerCase();

if (ext === ".berkios" || ext === ".berkios.json" || ext === ".json") {
  const raw = JSON.parse(await fs.readFile(sourcePath, "utf8"));
  if (raw?.format === "BERKIOS_PACKAGE" && raw?.project) {
    if (raw.packageVersion !== "1.0") throw new Error("Version de package BERKIOS non prise en charge.");
    const canonical = JSON.stringify(raw.project, null, 2);
    const expected = "sha256:" + createHash("sha256").update(canonical, "utf8").digest("hex");
    if (raw.integrity !== expected) throw new Error("Intégrité du package BERKIOS invalide (SHA-256).");
    project = raw.project;
    extraResources = raw.resources || null;
  } else if (raw?.project && typeof raw.project === "object") {
    project = raw.project;
    extraResources = raw.resources || null;
  } else {
    project = raw;
  }
} else if (ext === ".bk") {
  // Bonus : source déclarative BERKIOS CODE (.bk), distincte du package applicatif .berkios.
  try { await fs.access(compilerEntry); } catch { throw new Error(`Compilateur BERKIOS CODE introuvable : ${compilerEntry}`); }
  const source = await fs.readFile(sourcePath, "utf8");
  const { compile } = await import(pathToFileURL(compilerEntry).href);
  const compiled = compile(source);
  if (!compiled?.ok || !compiled?.project) {
    const diagnostics = Array.isArray(compiled?.diagnostics)
      ? compiled.diagnostics.map(d => d.message || JSON.stringify(d)).join("\n")
      : "Le compilateur n'a pas retourné de projet.";
    throw new Error(`Compilation du fichier .bk impossible.\n${diagnostics}`);
  }
  project = compiled.project;
} else {
  throw new Error("Format attendu : .berkios (package), .berkios.json (projet), ou .bk (source BERKIOS CODE).");
}

if (!project || typeof project !== "object" || Array.isArray(project)) {
  throw new Error("Le fichier source ne contient pas un projet BERKIOS valide.");
}
if (!String(project.name || "").trim()) {
  project.name = path.basename(sourcePath, ext);
}
if (Array.isArray(project.targets) && !project.targets.includes("windows")) {
  throw new Error("La cible Windows n'est pas activée dans le projet BERKIOS GRAPHIC. Ajoutez \"windows\" dans project.targets.");
}
project.appVersion = /^\d+\.\d+\.\d+$/.test(String(project.appVersion || "")) ? project.appVersion : "1.0.0";

const canonical = JSON.stringify(project, null, 2);
const integrity = "sha256:" + createHash("sha256").update(canonical, "utf8").digest("hex");
const envelope = { format: "BERKIOS_PACKAGE", packageVersion: "1.0", project, integrity };
if (extraResources) envelope.resources = extraResources;

const { analyzeProject } = await import(pathToFileURL(generatorEntry).href);
const analysis = analyzeProject(project);
if (!analysis?.ok) {
  const messages = (analysis?.errors || []).map(e => typeof e === "string" ? e : (e.message || JSON.stringify(e))).join("\n");
  throw new Error(`Analyse BERKIOS GRAPHIC échouée.\n${messages || "Projet invalide."}`);
}

const { buildWithNativeEngine } = await import(pathToFileURL(engineEntry).href);
await fs.mkdir(outputDir, { recursive: true });
console.log(`Projet : ${project.name}`);
console.log(`Version : ${project.appVersion}`);
console.log("Analyse BERKIOS GRAPHIC : OK");
console.log("Génération de l'application Windows avec le moteur natif BERKIOS…");

const result = await buildWithNativeEngine({
  project,
  envelope,
  outputDir,
  target: "windows",
  deps: {
    // Le Designer BERKIOS SETUP crée lui-même le paquet et le Setup.exe.
    buildWindowsInstaller: async () => ({
      status: "delegated_to_berkios_setup",
      message: "La création de l'installateur est prise en charge par BKSP."
    })
  }
});
if (!result?.ok) throw new Error(result?.message || "Échec de génération BERKIOS GRAPHIC.");
const appDirectory = path.resolve(result.appDirectory);
const exePath = path.resolve(result.exePath);
const exeName = path.basename(exePath);
await fs.access(exePath);
const meta = {
  source: sourcePath,
  sourceFormat: ext,
  appName: project.name,
  appId: String(project.androidPackageId || `com.berkios.${String(project.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`),
  version: project.appVersion,
  publisher: project.author || "BERKIOS",
  appDirectory,
  exePath,
  entrypoint: exeName,
  outputDirectory: result.outputDirectory,
  engine: result.engine,
  engineVersion: result.engineVersion,
  warnings: result.warnings || [],
  analysis
};
await fs.writeFile(resultPath, JSON.stringify(meta, null, 2), "utf8");
console.log(`Application créée : ${exePath}`);
console.log("Passage au moteur BKSP.");
console.log(`BERKIOS_SETUP_RESULT=${resultPath}`);
