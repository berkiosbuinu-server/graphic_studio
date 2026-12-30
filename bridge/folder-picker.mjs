// Sélecteur de dossier natif + validation du dossier de sortie.
//
// Un navigateur ne fournit jamais le vrai chemin d'un dossier (showDirectoryPicker renvoie un
// « handle », pas un chemin). Le Bridge étant local, c'est lui qui ouvre la boîte de dialogue
// du système (Windows / macOS / Linux) et renvoie le chemin choisi au Studio.
// Aucune commande n'est construite à partir de données du projet : seul `initial` (chemin de
// départ) est transmis, par variable d'environnement et jamais interpolé dans le script.
import { spawn } from "node:child_process";
import { access, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import os from "node:os";

const WIN_SCRIPT = [
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  "Add-Type -AssemblyName System.Windows.Forms",
  "$d = New-Object System.Windows.Forms.FolderBrowserDialog",
  "$d.Description = $env:BERKIOS_PICK_TITLE",
  "$d.ShowNewFolderButton = $true",
  "if ($env:BERKIOS_PICK_INITIAL -and (Test-Path -LiteralPath $env:BERKIOS_PICK_INITIAL)) { $d.SelectedPath = $env:BERKIOS_PICK_INITIAL }",
  // Fenêtre parente invisible mais « toujours au premier plan » : sinon la boîte s'ouvre derrière le navigateur.
  "$f = New-Object System.Windows.Forms.Form",
  "$f.TopMost = $true",
  "$f.ShowInTaskbar = $false",
  "$f.StartPosition = 'CenterScreen'",
  "$f.Opacity = 0",
  "$f.Show()",
  "if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.SelectedPath) }",
  "$f.Close()",
].join("; ");

/** Construit la commande de sélection de dossier pour une plateforme. Exporté pour les tests. */
export function buildPickerCommands(platform, { title = "Choisir le dossier de sortie", initial = "" } = {}) {
  const env = { BERKIOS_PICK_TITLE: title, BERKIOS_PICK_INITIAL: initial };
  if (platform === "win32") {
    return [{ cmd: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-Command", WIN_SCRIPT], env }];
  }
  if (platform === "darwin") {
    return [{
      cmd: "osascript",
      args: ["-e", "on run argv", "-e", "POSIX path of (choose folder with prompt (item 1 of argv))", "-e", "end run", title],
      env,
    }];
  }
  return [
    { cmd: "zenity", args: ["--file-selection", "--directory", `--title=${title}`, ...(initial ? [`--filename=${initial.replace(/\/?$/, "/")}`] : [])], env },
    { cmd: "kdialog", args: ["--getexistingdirectory", initial || os.homedir(), "--title", title], env },
  ];
}

/** Nettoie la sortie d'un sélecteur (retire BOM, retours à la ligne et barre finale superflue). */
export function parsePickerOutput(raw) {
  let value = String(raw ?? "").replace(/^\uFEFF/, "").replace(/[\r\n]+$/g, "").trim();
  if (value.length > 1 && /[\\/]$/.test(value) && !/^[A-Za-z]:[\\/]$/.test(value)) value = value.slice(0, -1);
  return value;
}

function runOnce({ cmd, args, env }, timeoutMs) {
  return new Promise((resolve) => {
    let out = ""; let err = ""; let settled = false;
    const finish = (r) => { if (settled) return; settled = true; clearTimeout(timer); resolve(r); };
    let child;
    try { child = spawn(cmd, args, { windowsHide: false, shell: false, env: { ...process.env, ...env } }); }
    catch (e) { return resolve({ spawned: false, error: e }); }
    const timer = setTimeout(() => { child.kill(); finish({ spawned: true, timedOut: true, out, err, code: null }); }, timeoutMs);
    child.stdout.on("data", (b) => { out += b.toString("utf8"); });
    child.stderr.on("data", (b) => { err += b.toString("utf8"); });
    child.on("error", (e) => finish({ spawned: false, error: e }));
    child.on("close", (code) => finish({ spawned: true, out, err, code }));
  });
}

/**
 * Ouvre la boîte de dialogue native. Résultat :
 *  - { path }              dossier choisi ;
 *  - { cancelled: true }   fenêtre fermée sans choix ;
 *  - { unavailable: true } aucun sélecteur disponible (le Studio demande alors de saisir le chemin).
 */
export async function pickFolder(options = {}, { platform = process.platform, timeoutMs = 5 * 60 * 1000, run = runOnce } = {}) {
  const commands = buildPickerCommands(platform, options);
  let lastError = "";
  for (const command of commands) {
    const r = await run(command, timeoutMs);
    if (!r.spawned) { lastError = r.error?.message || "commande introuvable"; continue; }
    if (r.timedOut) return { unavailable: true, message: "Délai dépassé : aucune sélection reçue." };
    const picked = parsePickerOutput(r.out);
    if (r.code === 0 && picked) return { path: picked };
    // zenity/kdialog/osascript renvoient 1 quand l'utilisateur annule (osascript : « User canceled »).
    if (r.code === 0 || r.code === 1 || /cancel/i.test(r.err)) return { cancelled: true };
    lastError = r.err.trim() || `code ${r.code}`;
  }
  return { unavailable: true, message: `Sélecteur de dossier indisponible (${lastError || "aucun outil trouvé"}).` };
}

/**
 * Valide un dossier de sortie fourni par le Studio. Le dossier doit être absolu, exister (ou être
 * créable) et accepter l'écriture. Retourne { ok, path } ou { ok:false, error, message }.
 */
export async function validateOutputDir(value, { create = false } = {}) {
  if (typeof value !== "string" || !value.trim()) return { ok: false, error: "output_dir_missing", message: "Aucun dossier de sortie n’est indiqué." };
  const raw = value.trim();
  if (raw.includes("\0") || raw.length > 1024) return { ok: false, error: "output_dir_invalid", message: "Chemin de dossier invalide." };
  if (!path.isAbsolute(raw)) return { ok: false, error: "output_dir_not_absolute", message: "Le dossier de sortie doit être un chemin complet (ex. C:\\Applications ou /home/moi/apps)." };
  const resolved = path.resolve(raw);
  if (path.parse(resolved).root === resolved) return { ok: false, error: "output_dir_is_root", message: "Choisissez un sous-dossier plutôt que la racine du disque." };
  let info = null;
  try { info = await stat(resolved); } catch { /* absent */ }
  if (info && !info.isDirectory()) return { ok: false, error: "output_dir_not_directory", message: "Ce chemin existe mais n’est pas un dossier." };
  if (!info) {
    if (!create) return { ok: false, error: "output_dir_not_found", message: "Ce dossier n’existe pas.", path: resolved };
    try { await mkdir(resolved, { recursive: true }); }
    catch (e) { return { ok: false, error: "output_dir_not_creatable", message: `Impossible de créer le dossier : ${e?.message || e}` }; }
  }
  try {
    await access(resolved, constants.W_OK);
    const probe = path.join(resolved, `.berkios-write-test-${process.pid}-${Date.now()}`);
    await writeFile(probe, "ok", { flag: "wx" });
    await rm(probe, { force: true });
  } catch (e) {
    return { ok: false, error: "output_dir_not_writable", message: `Le dossier n’est pas accessible en écriture : ${e?.message || e}` };
  }
  return { ok: true, path: resolved };
}

/** Crée un sous-dossier jamais utilisé (nom, nom-2, nom-3…) : aucun fichier existant n'est écrasé. */
export async function createUniqueDir(parent, name) {
  let candidate = path.join(parent, name);
  let n = 2;
  for (;;) {
    try { await mkdir(candidate); return candidate; }
    catch (e) { if (e?.code !== "EEXIST") throw e; candidate = path.join(parent, `${name}-${n++}`); }
  }
}

/** Ouvre un dossier dans l'explorateur du système (chemin déjà validé par l'appelant). */
export function openFolder(dir, platform = process.platform) {
  const [cmd, args] = platform === "win32" ? ["explorer.exe", [dir]] : platform === "darwin" ? ["open", [dir]] : ["xdg-open", [dir]];
  try { const child = spawn(cmd, args, { detached: true, stdio: "ignore", shell: false }); child.on("error", () => {}); child.unref(); return true; }
  catch { return false; }
}

// ───────── Sélecteur de fichier (classeur Excel de liaison) ─────────
const WIN_FILE_SCRIPT = [
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  "Add-Type -AssemblyName System.Windows.Forms",
  "$d = New-Object System.Windows.Forms.OpenFileDialog",
  "$d.Title = $env:BERKIOS_PICK_TITLE",
  "$d.Filter = 'Classeurs Excel (*.xlsx;*.xlsm;*.xls)|*.xlsx;*.xlsm;*.xls|Tous les fichiers (*.*)|*.*'",
  "$d.CheckFileExists = $true",
  "if ($env:BERKIOS_PICK_INITIAL -and (Test-Path -LiteralPath $env:BERKIOS_PICK_INITIAL)) { $d.InitialDirectory = $env:BERKIOS_PICK_INITIAL }",
  "$f = New-Object System.Windows.Forms.Form",
  "$f.TopMost = $true",
  "$f.ShowInTaskbar = $false",
  "$f.StartPosition = 'CenterScreen'",
  "$f.Opacity = 0",
  "$f.Show()",
  "if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) }",
  "$f.Close()",
].join("; ");

/** Commandes de sélection d'un classeur Excel pour une plateforme. Exporté pour les tests. */
export function buildFilePickerCommands(platform, { title = "Choisir le classeur Excel", initial = "" } = {}) {
  const env = { BERKIOS_PICK_TITLE: title, BERKIOS_PICK_INITIAL: initial };
  if (platform === "win32") {
    return [{ cmd: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-Command", WIN_FILE_SCRIPT], env }];
  }
  if (platform === "darwin") {
    return [{
      cmd: "osascript",
      args: ["-e", "on run argv", "-e", "POSIX path of (choose file with prompt (item 1 of argv) of type {\"xlsx\", \"xlsm\", \"xls\"})", "-e", "end run", title],
      env,
    }];
  }
  return [
    { cmd: "zenity", args: ["--file-selection", `--title=${title}`, "--file-filter=Classeurs Excel | *.xlsx *.xlsm *.xls", ...(initial ? [`--filename=${initial.replace(/\/?$/, "/")}`] : [])], env },
    { cmd: "kdialog", args: ["--getopenfilename", initial || os.homedir(), "*.xlsx *.xlsm *.xls|Classeurs Excel", "--title", title], env },
  ];
}

/** Ouvre la boîte « Ouvrir un fichier ». Même contrat que pickFolder : { path } | { cancelled } | { unavailable }. */
export async function pickFile(options = {}, { platform = process.platform, timeoutMs = 5 * 60 * 1000, run = runOnce } = {}) {
  const commands = buildFilePickerCommands(platform, options);
  let lastError = "";
  for (const command of commands) {
    const r = await run(command, timeoutMs);
    if (!r.spawned) { lastError = r.error?.message || "commande introuvable"; continue; }
    if (r.timedOut) return { unavailable: true, message: "Délai dépassé : aucune sélection reçue." };
    const picked = String(r.out ?? "").replace(/^\uFEFF/, "").replace(/[\r\n]+$/g, "").trim();
    if (r.code === 0 && picked) return { path: picked };
    if (r.code === 0 || r.code === 1 || /cancel/i.test(r.err)) return { cancelled: true };
    lastError = r.err.trim() || `code ${r.code}`;
  }
  return { unavailable: true, message: `Sélecteur de fichier indisponible (${lastError || "aucun outil trouvé"}).` };
}
