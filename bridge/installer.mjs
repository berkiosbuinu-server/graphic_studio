import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const quoteInno = (value) => String(value ?? "").replace(/[\r\n]/g, " ").replace(/"/g, '""');
const safeFile = (value) => String(value || "BerkiosApp").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "BerkiosApp";
const stableGuid = (value) => {
  const h = createHash("sha256").update(String(value).toLowerCase()).digest("hex").slice(0, 32).split("");
  h[12] = "5";
  h[16] = ((parseInt(h[16], 16) & 3) | 8).toString(16);
  const s = h.join("");
  return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;
};

/**
 * Résout ISCC.exe de façon portable :
 * 1) chemins explicitement configurés ;
 * 2) dossiers standards des versions récentes ;
 * 3) chaque entrée du PATH Windows ;
 * 4) dernier recours via where.exe (et non "where", alias PowerShell).
 */
export function getInnoCompilerCandidates(env = process.env) {
  const pathApi = process.platform === "win32" || /^[A-Za-z]:[\\\\/]/.test(String(env.ProgramFiles || env["ProgramFiles(x86)"] || ""))
    ? path.win32 : path;
  const candidates = [
    env.BERKIOS_ISCC_PATH,
    env.INNO_SETUP_ISCC,
    pathApi.join(env.ProgramFiles || "C:\\Program Files", "Inno Setup 7", "ISCC.exe"),
    pathApi.join(env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Inno Setup 7", "ISCC.exe"),
    pathApi.join(env.ProgramFiles || "C:\\Program Files", "Inno Setup 6", "ISCC.exe"),
    pathApi.join(env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Inno Setup 6", "ISCC.exe"),
    ...String(env.PATH || env.Path || "").split(String(env.PATH || env.Path || "").includes(";") ? ";" : path.delimiter).filter(Boolean).map(entry => pathApi.join(entry.trim().replace(/^"|"$/g, ""), "ISCC.exe")),
  ];
  const seen = new Set();
  return candidates.filter(candidate => {
    if (!candidate) return false;
    const key = pathApi.resolve(candidate).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function findInPathWithWhere() {
  return new Promise(resolve => {
    if (process.platform !== "win32") return resolve(null);
    const child = spawn("where.exe", ["ISCC.exe"], { windowsHide: true, shell: false });
    let output = "";
    child.stdout?.on("data", chunk => { output += chunk.toString(); });
    child.on("error", () => resolve(null));
    child.on("close", code => resolve(code === 0 ? output.split(/\\r?\\n/).map(line => line.trim()).find(Boolean) || null : null));
  });
}

export async function findInnoCompiler(env = process.env) {
  for (const candidate of getInnoCompilerCandidates(env)) {
    try { await access(candidate); return candidate; } catch {}
  }
  // where.exe utilise le vrai exécutable Windows ; "where" seul est un alias
  // de Where-Object dans PowerShell et ne teste donc pas le PATH.
  const fromPath = await findInPathWithWhere();
  if (fromPath) {
    try { await access(fromPath); return fromPath; } catch {}
  }
  return null;
}

export function makeInnoScript({ appName, version, sourceDir, outputDir, executableName, publisher = "BERKIOS GRAPHIC", iconPath = null }) {
  const safe = safeFile(appName);
  const source = path.resolve(sourceDir);
  const output = path.resolve(outputDir);
  const exe = String(executableName || `${safe}.exe`).replace(/[\\/]/g, "");
  const ver = /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(String(version || "")) ? String(version) : "1.0.0";
  const id = stableGuid(`berkios-generated-app:${safe}`);
  return `; Généré automatiquement par BERKIOS GRAPHIC. Ne pas modifier pendant le build.
#define MyAppName "${quoteInno(appName || "Application BERKIOS")}"
#define MyAppVersion "${ver}"
#define MyAppPublisher "${quoteInno(publisher)}"
#define MyAppExeName "${quoteInno(exe)}"
#define MySourceDir "${quoteInno(source)}"

[Setup]
AppId={{${id}}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=admin
OutputDir="${quoteInno(output)}"
OutputBaseFilename=${safe}_Setup_{#MyAppVersion}
Compression=lzma2/fast
SolidCompression=yes
LZMANumBlockThreads=4
WizardStyle=modern
${iconPath ? `SetupIconFile="${quoteInno(iconPath)}"\n` : ""}ArchitecturesInstallIn64BitMode=x64
UninstallDisplayIcon={app}\\{#MyAppExeName}
CloseApplications=yes
RestartApplications=no

[Files]
Source: "{#MySourceDir}\\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{autodesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le Bureau"; GroupDescription: "Raccourcis :"; Flags: unchecked

[Run]
Filename: "{app}\\{#MyAppExeName}"; Description: "Lancer {#MyAppName}"; Flags: postinstall nowait skipifsilent
`;
}

// Les distributions volumineuses peuvent dépasser 2 minutes de compression LZMA.
// Délai par défaut : 20 min, ajustable via BERKIOS_INNO_TIMEOUT_MS.
export function getInnoTimeoutMs(env = process.env) {
  const value = Number(env.BERKIOS_INNO_TIMEOUT_MS);
  return Number.isFinite(value) && value >= 10000 ? value : 20 * 60 * 1000;
}

function runCompiler(iscc, args, cwd, timeoutMs = getInnoTimeoutMs()) {
  return new Promise((resolve) => {
    let output = "";
    let settled = false;
    const child = spawn(iscc, args, { cwd, windowsHide: true, shell: false, env: process.env });
    const timer = setTimeout(() => { child.kill(); finish({ ok: false, code: null, output: `${output}\nDélai dépassé pendant la création de l’installateur.` }); }, timeoutMs);
    const finish = (result) => { if (settled) return; settled = true; clearTimeout(timer); resolve(result); };
    child.stdout.on("data", b => { output = (output + b.toString()).slice(-16000); });
    child.stderr.on("data", b => { output = (output + b.toString()).slice(-16000); });
    child.on("error", e => finish({ ok: false, code: null, output: `${output}\nImpossible de lancer ISCC.exe : ${e.message}` }));
    child.on("close", code => finish({ ok: code === 0, code, output: output || (code === 0 ? "Installateur créé." : "ISCC.exe a échoué sans sortie.") }));
  });
}

export async function buildWindowsInstaller({ projectDir, appName, version, appId, publisher, sourceDir, outputDir: outputDirOverride, executableName, iconPath: iconOverride }) {
  const iscc = await findInnoCompiler();
  if (!iscc) return {
    status: "skipped", reason: "inno_setup_not_found",
    message: "Application créée, mais le compilateur Inno Setup (ISCC.exe) est introuvable. BERKIOS a vérifié les chemins standards, les variables BERKIOS_ISCC_PATH/INNO_SETUP_ISCC et le PATH Windows. Installez Inno Setup 6/7 ou ajoutez son dossier au PATH, puis relancez BERKIOS GRAPHIC.",
  };
  // Valeurs par défaut : projet Flutter. Berkios Engine fournit ses propres dossiers et son EXE.
  const releaseDir = sourceDir || path.join(projectDir, "build", "windows", "x64", "runner", "Release");
  const exeName = executableName || `${appId || safeFile(appName).toLowerCase()}.exe`;
  const outputDir = outputDirOverride || path.join(projectDir, "build", "installer");
  await mkdir(outputDir, { recursive: true });
  const issPath = path.join(outputDir, "berkios-installer.iss");
  let iconPath = null;
  const candidateIcon = iconOverride || path.join(projectDir, "windows", "runner", "resources", "app_icon.ico");
  try { await access(candidateIcon); iconPath = candidateIcon; } catch {}
  const script = makeInnoScript({ appName, version, sourceDir: releaseDir, outputDir, executableName: exeName, publisher, iconPath });
  await writeFile(issPath, script, "utf8");
  const result = await runCompiler(iscc, ["/Qp", issPath], projectDir);
  const setupPath = path.join(outputDir, `${safeFile(appName)}_Setup_${/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(String(version || "")) ? version : "1.0.0"}.exe`);
  return {
    status: result.ok ? "succeeded" : "failed",
    exitCode: result.code,
    logTail: result.output,
    installerPath: result.ok ? setupPath : null,
    scriptPath: issPath,
    message: result.ok ? "Installateur Windows créé en arrière-plan avec Inno Setup." : "Inno Setup n’a pas pu créer l’installateur.",
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i];
    const value = process.argv[i + 1];
    if (key?.startsWith("--")) args[key.slice(2)] = value;
  }
  const projectDir = path.resolve(args.project || process.cwd());
  buildWindowsInstaller({
    projectDir,
    appName: args.name || "Application BERKIOS",
    version: args.version || "1.0.0",
    appId: args.id || "berkios_app",
  }).then(result => {
    console.log(result.message);
    if (result.logTail) console.log(result.logTail);
    if (result.installerPath) console.log(`Installateur : ${result.installerPath}`);
    if (result.status !== "succeeded") process.exitCode = 1;
  }).catch(error => { console.error(error); process.exitCode = 1; });
}
