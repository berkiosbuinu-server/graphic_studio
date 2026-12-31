// Compilation d'un projet « Python uniquement » avec berkios-installer (lancée depuis le Studio).
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { buildPythonInstaller } from "./python-installer.mjs";

const PLATFORMS = { win32: "windows", linux: "linux", darwin: "macos" };
const jobs = new Map();

const root = fileURLToPath(new URL("..", import.meta.url));

/** Dossier Documents réel de l'utilisateur (y compris redirigé, par exemple vers OneDrive). */
export function documentsDir() {
  try {
    const [command, args] = process.platform === "win32"
      ? ["powershell.exe", ["-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8;[Environment]::GetFolderPath('MyDocuments')"]]
      : process.platform === "linux" ? ["xdg-user-dir", ["DOCUMENTS"]] : [null];
    const found = command ? execFileSync(command, args, { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() : "";
    if (found && path.resolve(found) !== os.homedir()) return found;
  } catch { /* repli ci-dessous */ }
  return path.join(os.homedir(), "Documents");
}

/** Nom du dossier de l'application, sous Documents. */
export const appFolder = (name) => String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "application";

const fail = (code, message) => Object.assign(new Error(message), { code });

export async function startAppBuild({ project, outputRoot }) {
  if (project?.programming !== "python" || !Array.isArray(project.interfaces)) throw fail("invalid_python_sources", "La compilation Python demande un projet « Python uniquement ».");
  // Une seule compilation à la fois : un nouveau clic se rattache à celle en cours.
  const running = [...jobs.values()].find((job) => job.state === "running");
  if (running) return { jobId: running.id, reused: true, name: running.name };
  const platform = PLATFORMS[process.platform];
  const slug = appFolder(project.name);
  const output = path.join(outputRoot || documentsDir(), slug);
  const job = { id: randomUUID(), name: String(project.name || slug), started: Date.now(), state: "running", log: "", output: path.join(output, platform) };
  jobs.set(job.id, job);
  // Le travail est préparé : une annulation peut déjà avoir eu lieu à chaque attente.
  const work = await mkdtemp(path.join(os.tmpdir(), "berkios-pyapp-"));
  const file = path.join(work, `${slug}.berkios.json`);
  await writeFile(file, JSON.stringify(project), "utf8");
  if (project.pyCode) {
    await mkdir(path.join(work, "pyCode"));
    await writeFile(path.join(work, "pyCode", "main.py"), String(project.pyCode), "utf8");
  }
  const python = process.env.BERKIOS_PYTHON || (process.platform === "win32" ? "python" : "python3");
  if (job.state !== "running") { await rm(work, { recursive: true, force: true }); return { jobId: job.id }; }
  const child = spawn(python, ["-c", "from berkios_installer.cli import main; main()", "build", platform, file, "-o", output],
    { cwd: work, windowsHide: true, detached: process.platform !== "win32", env: { ...process.env, PYTHONUTF8: "1", PYTHONPATH: [path.join(root, "berkios-installer"), path.join(root, "python"), process.env.PYTHONPATH].filter(Boolean).join(path.delimiter) } });
  const add = (chunk) => { job.log = (job.log + chunk).slice(-20000); };
  child.stdout.on("data", add);
  child.stderr.on("data", add);
  const finish = async (ok) => {
    if (job.state !== "running" || job.finishing) return;
    job.finishing = true;
    // Sous Windows, l'application compilée est aussitôt emballée dans un installateur BERKIOS SETUP.
    if (ok && platform === "windows") {
      add("\nCréation de l'installateur avec BERKIOS SETUP…\n");
      try {
        const installer = await buildPythonInstaller({ project, appDir: job.output });
        add(`${installer.message}\n${installer.status === "succeeded" ? "" : installer.logTail || ""}`);
        job.output = installer.installerPath || `${job.output} (installateur non créé : voir le journal)`;
      } catch (error) { add(`Installateur non créé : ${error.message}\n`); }
      if (job.state !== "running") return; // annulée pendant la création de l'installateur
    }
    job.state = ok ? "done" : "failed";
    if (job.log.includes("No module named 'berkios_installer'")) add("\nInstallez-le : pip install ./python ./berkios-installer");
    void rm(work, { recursive: true, force: true });
  };
  child.on("error", (error) => { add(`Python introuvable : ${error.message}`); void finish(false); });
  child.on("close", (code) => void finish(code === 0));
  job.stop = () => {
    // Arrêter aussi les processus lancés (PyInstaller, Flutter).
    if (!child.pid) return;
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    else try { process.kill(-child.pid, "SIGTERM"); } catch { /* déjà terminé */ }
  };
  return { jobId: job.id };
}

export function cancelAppBuild(id) {
  const job = jobs.get(id);
  if (job?.state === "running") {
    job.state = "cancelled";
    job.stop?.();
  }
  return appBuildStatus(id);
}

export function appBuildStatus(id) {
  const job = jobs.get(id);
  if (!job) throw fail("invalid_python_sources", "Compilation inconnue (le Bridge a peut-être redémarré).");
  return { state: job.state, log: job.log, output: job.output, name: job.name, seconds: Math.round((Date.now() - job.started) / 1000) };
}
