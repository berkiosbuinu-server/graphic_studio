import { spawn } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { mkdir, writeFile, readFile, rm, access } from "node:fs/promises";
import { PYTHON_CATALOG, analyzePythonImports, resolvePythonInterpreter } from "./python-engine.mjs";

const CATALOG_BY_IMPORT = new Map(PYTHON_CATALOG.map(item => [item.importName, item]));
const STDLIB = new Set(("abc argparse array ast asyncio base64 binascii bisect builtins calendar collections concurrent contextlib copy csv ctypes dataclasses datetime decimal difflib dis email enum errno faulthandler filecmp fnmatch fractions functools gc glob hashlib heapq html http importlib inspect io itertools json logging math multiprocessing pathlib pickle pkgutil platform plistlib pprint queue random re secrets shutil signal site socket sqlite3 statistics string subprocess sys tempfile textwrap threading time tkinter traceback types typing unicodedata unittest urllib uuid warnings weakref xml zipfile").split(" "));

const RUNNER_SOURCE = `import sys, json, contextlib, io, traceback, math
_ns={"__name__":"__main__"}
while True:
    line=sys.stdin.readline()
    if not line: break
    try:
        request=json.loads(line)
        code=request.get("code", "")
        out=io.StringIO(); err=io.StringIO(); widgets=[]
        before={k:v for k,v in _ns.items() if not k.startswith("_") and isinstance(v,(str,int,float,bool))}
        def berkios_print(*values, sep=" ", end="\\n", file=None, flush=False, target=None, component=None, to=None):
            destination=target if target is not None else (component if component is not None else to)
            value=sep.join(str(v) for v in values)+end
            if destination is None: (file if file is not None else out).write(value)
            else: widgets.append({"target":str(destination),"text":value})
        def berkios_set(name, value): widgets.append({"target":str(name),"text":str(value),"replace":True})
        _ns["print"]=berkios_print; _ns["berkios_set"]=berkios_set
        try:
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                exec(compile(code, "<berkios-component>", "exec"), _ns, _ns)
            exports={k:v for k,v in _ns.items() if not k.startswith("_") and isinstance(v,(str,int,float,bool)) and (k not in before or before[k] != v or type(before[k]) != type(v)) and not (isinstance(v,float) and not math.isfinite(v))}
            result={"ok":True,"stdout":out.getvalue(),"stderr":err.getvalue(),"widget_outputs":widgets,"exports":exports,"error":""}
        except BaseException as exc:
            result={"ok":False,"stdout":out.getvalue(),"stderr":err.getvalue(),"widget_outputs":widgets,"exports":{},"error":str(exc),"traceback":traceback.format_exc()}
    except BaseException as exc:
        result={"ok":False,"stdout":"","stderr":"","widget_outputs":[],"error":str(exc)}
    sys.__stdout__.write(json.dumps(result, ensure_ascii=False, default=str)+"\\n")
    sys.__stdout__.flush()
`;

function execute(command, args, { timeoutMs = 900000, cwd } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = "", stderr = "", done = false;
    const child = spawn(command, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => { child.kill(); finish(Object.assign(new Error("Délai dépassé pendant la préparation du runtime Python."), { code:"python_build_timeout" })); }, timeoutMs);
    const finish = (error, result) => { if (done) return; done = true; clearTimeout(timer); error ? reject(error) : resolve(result); };
    child.stdout.on("data", chunk => { stdout += chunk.toString(); if (stdout.length > 1_000_000) child.kill(); });
    child.stderr.on("data", chunk => { stderr += chunk.toString(); if (stderr.length > 200_000) stderr = stderr.slice(-200_000); });
    child.on("error", error => finish(error));
    child.on("close", code => finish(null, { code, stdout, stderr }));
  });
}

function normalizeSources(sources) {
  if (!Array.isArray(sources) || sources.length > 300) {
    const error = new Error("Fournissez au maximum 300 sources pour l'analyse Python.");
    error.code = "invalid_python_sources";
    throw error;
  }
  const result = [];
  for (const [index, source] of sources.entries()) {
    if (!source || typeof source.code !== "string" || source.code.length > 500_000) {
      const error = new Error(`Source ${index + 1} invalide ou supérieure à 500 Ko.`);
      error.code = "invalid_python_sources";
      throw error;
    }
    result.push({ name: String(source.name || `source-${index + 1}`).slice(0, 240), language: String(source.language || "").toLowerCase(), code: source.code });
  }
  return result;
}

function dedentBlock(lines) {
  const nonBlank = lines.filter(line => line.trim());
  if (!nonBlank.length) return "";
  const indent = Math.min(...nonBlank.map(line => (line.match(/^[ \t]*/) || [""])[0].length));
  return lines.map(line => line.slice(Math.min(indent, (line.match(/^[ \t]*/) || [""])[0].length))).join("\n").trim();
}

const IMPORT_LINE = /^(?:import\s+[A-Za-z_][\w.]*(?:\s+as\s+\w+)?(?:\s*,\s*[A-Za-z_][\w.]*(?:\s+as\s+\w+)?)*|from\s+[A-Za-z_][\w.]*\s+import\s+[\w*(), ]+)$/;
export function extractPythonSources(sources) {
  const normalized = normalizeSources(sources);
  const extracted = [];
  for (const source of normalized) {
    if (source.language === "python" || /\.py$/i.test(source.name)) {
      if (source.code.trim()) extracted.push({ name:source.name, code:source.code });
      continue;
    }
    const lines = source.code.replace(/\r\n/g, "\n").split("\n");
    const explicitLines = new Set();
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*python\s*:?\s*$/i.test(lines[i])) continue;
      const body = [];
      const markerIndent = (lines[i].match(/^[ \t]*/) || [""])[0].length;
      let j = i + 1;
      while (j < lines.length) {
        const line = lines[j];
        if (!line.trim()) { body.push(""); j++; continue; }
        const lineIndent = (line.match(/^[ \t]*/) || [""])[0].length;
        if (lineIndent > markerIndent) { body.push(line); j++; continue; }
        break;
      }
      const code = dedentBlock(body);
      if (code) extracted.push({ name:`${source.name}#python-${extracted.length + 1}`, code });
      for (let k = i; k < j; k++) explicitLines.add(k);
      i = j - 1;
    }
    // Python écrit directement parmi les commandes BERKIOS (sans « python: ») : seuls les imports comptent pour le plan de build.
    const inlineImports = lines.filter((l, k) => !explicitLines.has(k) && IMPORT_LINE.test(l.trim())).map(l => l.trim());
    if (inlineImports.length) extracted.push({ name:`${source.name}#python-imports`, code:[...new Set(inlineImports)].join("\n") });
  }
  return extracted;
}

export async function createPythonBuildPlan({ sources, target = process.platform, projectId = "berkios-project" } = {}) {
  const extracted = extractPythonSources(sources);
  const imports = new Set();
  const standardLibrary = new Set(STDLIB);
  for (const item of extracted) {
    const analyzableCode = item.code.replace(/\{\{berkios\.[A-Za-z_$][\w$]*\}\}/g, '""');
    const analysis = await analyzePythonImports(analyzableCode);
    for (const name of analysis.imports) imports.add(name);
    for (const name of analysis.standardLibrary || []) standardLibrary.add(name);
  }
  const libraries = [...imports].map(name => CATALOG_BY_IMPORT.get(name)).filter(Boolean);
  const unmappedImports = [...imports].filter(name => !CATALOG_BY_IMPORT.has(name) && !standardLibrary.has(name));
  const platform = String(target).toLowerCase();
  const desktop = ["win32","windows","linux","darwin","macos"].includes(platform);
  const packageNames = [...new Set(libraries.map(item => item.package))];
  const warnings = [];
  if (!desktop) warnings.push("Le packaging Python autonome est actuellement limité aux builds desktop Windows, Linux et macOS.");
  for (const lib of libraries) {
    if (["tensorflow","torch","opencv-python","scipy"].includes(lib.id)) {
      warnings.push(`${lib.name} contient des dépendances natives volumineuses : un test du runtime sur la machine cible est obligatoire.`);
    }
  }
  if (unmappedImports.length) warnings.push(`Imports externes non associés au catalogue : ${unmappedImports.join(", ")}. Ajoutez-les explicitement au manifeste avant le build.`);
  const dependencies = libraries.map(item => ({ id:item.id, name:item.name, package:item.package, importName:item.importName }));
  return {
    schemaVersion:"1.0",
    engine:"BERKIOS_PYTHON",
    projectId:String(projectId).slice(0,120),
    target:platform,
    python:{ minimum:"3.10", bundled:true },
    sources:extracted.map(item => item.name),
    imports:[...imports].sort(),
    dependencies,
    unmappedImports,
    requirements:packageNames.sort(),
    supported:desktop && unmappedImports.length === 0,
    warnings,
    runtimeStrategy:"PyInstaller one-folder runtime, Windows/Linux/macOS host-platform build only"
  };
}

export async function buildPythonRuntime({ plan, outputDirectory } = {}) {
  if (!plan || plan.engine !== "BERKIOS_PYTHON" || !Array.isArray(plan.requirements)) {
    const error = new Error("Plan de build Python invalide.");
    error.code = "invalid_python_build_plan";
    throw error;
  }
  if (!plan.supported) {
    const error = new Error("Le build Python est bloqué : corrigez les imports non associés ou choisissez une cible desktop compatible.");
    error.code = "python_build_unsupported";
    error.details = plan.warnings;
    throw error;
  }
  if (typeof outputDirectory !== "string" || !path.isAbsolute(outputDirectory)) {
    const error = new Error("Le dossier de sortie doit être un chemin absolu.");
    error.code = "invalid_python_output";
    throw error;
  }
  const hostTarget = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : process.platform;
  const requestedTarget = plan.target === "win32" ? "windows" : plan.target === "darwin" ? "macos" : plan.target;
  if (requestedTarget !== hostTarget) {
    const error = new Error(`PyInstaller doit être exécuté sur la plateforme cible (${requestedTarget}); hôte actuel : ${hostTarget}.`);
    error.code = "python_cross_compile_unsupported";
    throw error;
  }
  const interpreter = await resolvePythonInterpreter();
  const output = path.resolve(outputDirectory);
  const buildRoot = path.join(output, ".berkios-python-build");
  const venv = path.join(buildRoot, "venv");
  const venvPython = path.join(venv, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const work = path.join(buildRoot, "pyinstaller-work");
  const dist = path.join(output, "python-runtime");
  await mkdir(buildRoot, { recursive:true });
  await rm(venv, { recursive:true, force:true });
  const create = await execute(interpreter.command, [...interpreter.argsPrefix, "-m", "venv", venv], { timeoutMs:120000 });
  if (create.code !== 0) throw new Error(create.stderr || "Impossible de créer l'environnement isolé du build Python.");
  const requirements = path.join(buildRoot, "requirements.txt");
  await writeFile(requirements, [...plan.requirements, "pyinstaller>=6.0"].join("\n") + "\n", "utf8");
  const install = await execute(venvPython, ["-m","pip","install","--disable-pip-version-check","-r",requirements], { timeoutMs:30*60*1000 });
  if (install.code !== 0) throw new Error((install.stderr || install.stdout || "Installation des dépendances Python échouée.").slice(-16000));
  const runner = path.join(buildRoot, "berkios_python_runner.py");
  await writeFile(runner, RUNNER_SOURCE, "utf8");
  await rm(dist, { recursive:true, force:true });
  const moduleScan = `import importlib.metadata as md, json, sys
from packaging.requirements import Requirement
roots = sys.argv[1:]
seen = {}
def visit(name):
    key = name.lower().replace("_", "-")
    if key in seen: return
    try: dist = md.distribution(name)
    except md.PackageNotFoundError: return
    actual = (dist.metadata.get("Name") or name).lower().replace("_", "-")
    if actual in seen: return
    seen[actual] = True
    for raw in dist.requires or []:
        try: req = Requirement(raw)
        except Exception: continue
        if req.marker is not None and not req.marker.evaluate(): continue
        visit(req.name)
for root in roots: visit(root)
owners = md.packages_distributions()
modules = sorted({module for module, dists in owners.items() if any((d or "").lower().replace("_", "-") in seen for d in dists)})
print(json.dumps(modules))`;
  const scanned = await execute(venvPython, ["-c", moduleScan, ...plan.requirements], { timeoutMs:30000 });
  if (scanned.code !== 0) throw new Error(scanned.stderr || "Impossible de résoudre les modules transitifs Python.");
  const collectModules = new Set([...plan.dependencies.map(item => item.importName), ...JSON.parse(scanned.stdout.trim())]);
  const args = ["-m","PyInstaller","--noconfirm","--clean","--onedir","--name","berkios-python-runtime","--distpath",dist,"--workpath",work,"--specpath",buildRoot];
  for (const moduleName of collectModules) args.push("--collect-all", moduleName);
  args.push(runner);
  const packaged = await execute(venvPython, args, { timeoutMs:45*60*1000 });
  if (packaged.code !== 0) throw new Error((packaged.stderr || packaged.stdout || "PyInstaller n'a pas pu produire le runtime Python.").slice(-20000));
  const runtimeDir = path.join(dist, "berkios-python-runtime");
  const executableName = process.platform === "win32" ? "berkios-python-runtime.exe" : "berkios-python-runtime";
  const runtimeExecutable = path.join(runtimeDir, executableName);
  try { await access(runtimeExecutable); } catch { throw new Error("PyInstaller a terminé sans produire l'exécutable du runtime."); }
  const lock = await execute(venvPython, ["-m","pip","freeze"], { timeoutMs:30000 });
  await writeFile(path.join(runtimeDir, "berkios-python-lock.txt"), lock.stdout, "utf8");
  await writeFile(path.join(runtimeDir, "berkios-python-manifest.json"), JSON.stringify({ ...plan, packagedAt:new Date().toISOString(), executable:executableName }, null, 2), "utf8");
  await rm(buildRoot, { recursive:true, force:true });
  return { bundled:true, runtimeDirectory:runtimeDir, executable:runtimeExecutable, manifest:path.join(runtimeDir,"berkios-python-manifest.json"), lockfile:path.join(runtimeDir,"berkios-python-lock.txt"), dependencies:plan.requirements, target:plan.target, warnings:plan.warnings };
}
