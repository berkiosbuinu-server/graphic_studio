// Registre générique des extensions natives déclarées par un manifeste.
// Les manifestes sont des données : aucun code téléchargé n'est exécuté par ce module.
import { mkdir, readdir, readFile, rm, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

/** Import Dart d'une extension : « package:x/x.dart », éventuellement suivi de « as nom » ou « show A, B » / « hide A, B » (v0.7.290). */
export const EXTENSION_IMPORT_RE = /^(\S+)(?:\s+((?:as\s+[A-Za-z_]\w*)|(?:(?:show|hide)\s+[A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)))?$/;
import { existsSync } from "node:fs";

export const EXTENSION_FORMAT = "berkios-extension/1";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "extensions");
const STUDIO_VERSION = process.env.BERKIOS_STUDIO_VERSION || "0.7.81";
export const DEFAULT_NATIVE_EXTENSION_CATALOG_URL = process.env.BERKIOS_NATIVE_EXTENSION_CATALOG_URL || "";
const MAX_EXTENSION_FILE_BYTES = 2 * 1024 * 1024;
const MAX_EXTENSION_TOTAL_BYTES = 8 * 1024 * 1024;
const SHA256_RE = /^[0-9a-f]{64}$/;

export function extensionDirectory(id, { root = ROOT, installedRoot = nativeExtensionsHome() } = {}) {
  if (!ID_RE.test(String(id))) throw new Error("Identifiant d'extension invalide.");
  const bundled = path.join(root, id);
  if (existsSync(path.join(bundled, "berkios-extension.json"))) return bundled;
  const installed = path.join(installedRoot, id);
  if (existsSync(path.join(installed, "berkios-extension.json"))) return installed;
  throw Object.assign(new Error(`Dossier introuvable pour l'extension ${id}.`), { code: "extension_files_missing" });
}

export function nativeExtensionsHome() {
  if (process.env.BERKIOS_NATIVE_EXTENSIONS_HOME) return path.resolve(process.env.BERKIOS_NATIVE_EXTENSIONS_HOME);
  const base = process.platform === "win32" ? (process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local")) : path.join(os.homedir(), ".berkios");
  return path.join(base, process.platform === "win32" ? "BerkiosNativeExtensions" : "native-extensions");
}
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const safeRelativePath = value => typeof value === "string" && value.length > 0 && value.length <= 240 && !path.isAbsolute(value) && !/^[a-zA-Z]:/.test(value) && !value.split(/[\\/]/).some(part => !part || part === "." || part === "..") && !/[\r\n\0]/.test(value);
const ID_RE = /^[a-z][a-z0-9._-]{1,79}$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const PACKAGE_RE = /^[a-zA-Z0-9_]+$/;

export function validateExtensionManifest(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["Le manifeste doit être un objet JSON."] };
  if (raw.format !== EXTENSION_FORMAT) errors.push(`format attendu : ${EXTENSION_FORMAT}`);
  if (!ID_RE.test(String(raw.id || ""))) errors.push("id d'extension invalide");
  if (!VERSION_RE.test(String(raw.version || ""))) errors.push("version d'extension invalide");
  const targets = {};
  if (!raw.targets || typeof raw.targets !== "object" || Array.isArray(raw.targets)) errors.push("targets manquant ou invalide");
  else for (const [target, cfg] of Object.entries(raw.targets)) {
    if (!/^[a-z][a-z0-9_-]*$/.test(target) || !cfg || typeof cfg !== "object" || Array.isArray(cfg)) { errors.push(`cible invalide : ${target}`); continue; }
    const dependencies = {};
    for (const [name, range] of Object.entries(cfg.dependencies || {})) {
      if (!PACKAGE_RE.test(name) || typeof range !== "string" || !range.trim() || /[\r\n]/.test(range)) errors.push(`dépendance invalide : ${name}`);
      else dependencies[name] = range.trim();
    }
    const stringList = (key) => Array.isArray(cfg[key]) ? cfg[key].filter(v => typeof v === "string" && v.trim()).map(v => v.trim()) : [];
    const dartImports = stringList("dartImports");
    if (dartImports.some(value => !/^[a-zA-Z][a-zA-Z0-9+.-]*:[^\r\n]+$/.test(value) || !EXTENSION_IMPORT_RE.test(value))) errors.push(`import Dart invalide pour ${target}`);
    let dartAdapterFile = null;
    if (cfg.dartAdapterFile !== undefined) {
      if (typeof cfg.dartAdapterFile !== "string" || !cfg.dartAdapterFile.trim() || path.isAbsolute(cfg.dartAdapterFile) || cfg.dartAdapterFile.split(/[\\/]/).includes("..")) errors.push(`dartAdapterFile invalide pour ${target}`);
      else dartAdapterFile = cfg.dartAdapterFile.replace(/\\/g, "/");
    }
    const renderers = [];
    if (cfg.renderers !== undefined && !Array.isArray(cfg.renderers)) errors.push(`renderers invalide pour ${target}`);
    for (const renderer of (Array.isArray(cfg.renderers) ? cfg.renderers : [])) {
      if (!renderer || typeof renderer !== "object" || !/^[A-Z][A-Za-z0-9_]*$/.test(String(renderer.constructor || "")) || !Array.isArray(renderer.widgetTypes) || renderer.widgetTypes.some(value => typeof value !== "string" || !value.trim())) errors.push(`renderer invalide pour ${target}`);
      else renderers.push({ constructor: renderer.constructor, widgetTypes: renderer.widgetTypes.map(value => value.trim()), host: renderer.host === true });
    }
    targets[target] = { dependencies, widgetTypes: stringList("widgetTypes"), componentIds: stringList("componentIds"), dartImports, dartAdapterFile, renderers };
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, errors: [], manifest: { format: EXTENSION_FORMAT, id: raw.id, version: raw.version, type: String(raw.type || "native-component"), title: String(raw.title || raw.id), targets } };
}

export async function loadExtensionRegistry({ root = ROOT, installedRoot = nativeExtensionsHome() } = {}) {
  const manifests = [];
  for (const registryRoot of [...new Set([root, installedRoot])]) {
    let dirs = [];
    try { dirs = await readdir(registryRoot, { withFileTypes: true }); } catch (error) { if (error.code === "ENOENT") continue; throw error; }
    for (const dir of dirs.filter(entry => entry.isDirectory())) {
      const file = path.join(registryRoot, dir.name, "berkios-extension.json");
      try {
        const raw = JSON.parse(await readFile(file, "utf8"));
        const checked = validateExtensionManifest(raw);
        if (!checked.ok) throw new Error(checked.errors.join("; "));
        manifests.push(checked.manifest);
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw new Error(`Manifeste d'extension invalide (${file}) : ${error.message}`, { cause: error });
      }
    }
  }
  const ids = new Set();
  for (const manifest of manifests) {
    if (ids.has(manifest.id)) throw new Error(`Identifiant d'extension dupliqué : ${manifest.id}`);
    ids.add(manifest.id);
  }
  return manifests.sort((a, b) => a.id.localeCompare(b.id));
}

function compareSemver(a, b) {
  const aa = String(a).split(".").map(Number), bb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((aa[i] || 0) !== (bb[i] || 0)) return (aa[i] || 0) - (bb[i] || 0);
  return 0;
}
function compatibleWithStudio(entry, studioVersion = STUDIO_VERSION) {
  if (entry.minStudioVersion && compareSemver(studioVersion, entry.minStudioVersion) < 0) return false;
  if (entry.maxStudioVersion && compareSemver(studioVersion, entry.maxStudioVersion) > 0) return false;
  return true;
}
async function fetchHttpsBytes(url, fetchImpl = fetch, maxBytes = MAX_EXTENSION_FILE_BYTES) {
  let parsed;
  try { parsed = new URL(url); } catch { throw Object.assign(new Error("URL d'extension invalide."), { code: "invalid_url" }); }
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && ["127.0.0.1", "localhost"].includes(parsed.hostname))) throw Object.assign(new Error("Les extensions natives doivent être téléchargées via HTTPS."), { code: "insecure_url" });
  const response = await fetchImpl(parsed.href, { redirect: "error", headers: { "user-agent": "berkios-bridge-native-extensions" } });
  if (!response.ok) throw Object.assign(new Error(`Téléchargement impossible (${response.status}).`), { code: "download_failed" });
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > maxBytes) throw Object.assign(new Error("Fichier d'extension trop volumineux."), { code: "too_large" });
  return bytes;
}

/** Catalogue de paquets natifs. Le catalogue doit être hébergé sur HTTPS et configuré explicitement. */
export async function fetchNativeExtensionCatalog({ url = DEFAULT_NATIVE_EXTENSION_CATALOG_URL, fetchImpl = fetch, studioVersion = STUDIO_VERSION } = {}) {
  if (!url) throw Object.assign(new Error("Catalogue natif non configuré. Définissez BERKIOS_NATIVE_EXTENSION_CATALOG_URL vers un index HTTPS de confiance."), { code: "catalog_not_configured" });
  const bytes = await fetchHttpsBytes(url, fetchImpl, 1024 * 1024);
  let raw;
  try { raw = JSON.parse(bytes.toString("utf8")); } catch { throw Object.assign(new Error("Index du catalogue natif illisible."), { code: "invalid_catalog" }); }
  const extensions = [];
  for (const item of (Array.isArray(raw?.extensions) ? raw.extensions : [])) {
    if (!ID_RE.test(String(item?.id || "")) || !VERSION_RE.test(String(item?.version || "")) || !SHA256_RE.test(String(item?.manifestSha256 || "")) || typeof item?.manifestUrl !== "string") continue;
    let manifestUrl;
    try { manifestUrl = new URL(item.manifestUrl, url).href; } catch { continue; }
    if (new URL(manifestUrl).protocol !== "https:" && !["127.0.0.1", "localhost"].includes(new URL(manifestUrl).hostname)) continue;
    const files = Array.isArray(item.files) ? item.files.filter(file => safeRelativePath(file?.path) && typeof file?.url === "string" && SHA256_RE.test(String(file?.sha256 || ""))).map(file => ({ path: file.path.replace(/\\/g, "/"), url: new URL(file.url, url).href, sha256: file.sha256 })) : [];
    if (!files.length || files.length > 100) continue;
    if (files.some(file => { const u = new URL(file.url); return u.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(u.hostname); })) continue;
    extensions.push({ id: item.id, version: item.version, title: String(item.title || item.id).slice(0, 100), description: String(item.description || "").slice(0, 500), manifestUrl, manifestSha256: item.manifestSha256, files, minStudioVersion: item.minStudioVersion, maxStudioVersion: item.maxStudioVersion, compatible: compatibleWithStudio(item, studioVersion) });
  }
  return { source: url, studioVersion, extensions };
}

export async function installNativeExtension(id, { catalog, home = nativeExtensionsHome(), fetchImpl = fetch, studioVersion = STUDIO_VERSION } = {}) {
  const entry = (catalog?.extensions || []).find(item => item.id === id);
  if (!entry) throw Object.assign(new Error(`Extension native « ${id} » absente du catalogue.`), { code: "not_in_catalog" });
  if (!compatibleWithStudio(entry, studioVersion)) throw Object.assign(new Error(`Extension incompatible avec BERKIOS GRAPHIC ${studioVersion}.`), { code: "incompatible_studio" });
  if (existsSync(path.join(ROOT, entry.id, "berkios-extension.json"))) throw Object.assign(new Error("Une extension intégrée porte déjà cet identifiant ; remplacement refusé."), { code: "builtin_extension" });
  const manifestBytes = await fetchHttpsBytes(entry.manifestUrl, fetchImpl);
  if (sha256(manifestBytes) !== entry.manifestSha256) throw Object.assign(new Error("Empreinte du manifeste incorrecte."), { code: "checksum_mismatch" });
  let raw;
  try { raw = JSON.parse(manifestBytes.toString("utf8")); } catch { throw Object.assign(new Error("Manifeste téléchargé illisible."), { code: "invalid_extension" }); }
  const checked = validateExtensionManifest(raw);
  if (!checked.ok) throw Object.assign(new Error(`Manifeste invalide : ${checked.errors.join("; ")}`), { code: "invalid_extension", details: checked.errors });
  if (checked.manifest.id !== entry.id || checked.manifest.version !== entry.version) throw Object.assign(new Error("Le manifeste ne correspond pas au catalogue."), { code: "catalog_mismatch" });
  const stage = path.join(home, `.install-${entry.id}-${process.pid}-${Date.now()}`);
  let total = manifestBytes.length;
  try {
    await mkdir(stage, { recursive: true });
    await writeFile(path.join(stage, "berkios-extension.json"), manifestBytes, { flag: "wx" });
    for (const file of entry.files) {
      if (!safeRelativePath(file.path) || file.path === "berkios-extension.json") throw Object.assign(new Error("Chemin de fichier d'extension interdit."), { code: "invalid_path" });
      const bytes = await fetchHttpsBytes(file.url, fetchImpl);
      total += bytes.length;
      if (total > MAX_EXTENSION_TOTAL_BYTES) throw Object.assign(new Error("Extension trop volumineuse."), { code: "too_large" });
      if (sha256(bytes) !== file.sha256) throw Object.assign(new Error(`Empreinte incorrecte : ${file.path}`), { code: "checksum_mismatch" });
      const destination = path.resolve(stage, file.path);
      if (!destination.startsWith(path.resolve(stage) + path.sep)) throw Object.assign(new Error("Chemin de fichier interdit."), { code: "invalid_path" });
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, bytes, { flag: "wx" });
    }
    for (const target of Object.values(checked.manifest.targets)) if (target.dartAdapterFile && !entry.files.some(file => file.path.replace(/\\/g, "/") === target.dartAdapterFile)) throw Object.assign(new Error(`Adaptateur manquant : ${target.dartAdapterFile}`), { code: "missing_adapter" });
    await mkdir(home, { recursive: true });
    const destination = path.join(home, entry.id);
    await rm(destination, { recursive: true, force: true });
    await rename(stage, destination);
    return { id: entry.id, version: entry.version, title: entry.title, installed: true, trustNotice: "Le code natif sera compilé dans votre application. Installez uniquement des extensions provenant d'un éditeur de confiance." };
  } catch (error) {
    await rm(stage, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

export async function listInstalledNativeExtensions({ home = nativeExtensionsHome() } = {}) {
  const entries = [];
  let dirs = [];
  try { dirs = await readdir(home, { withFileTypes: true }); } catch (error) { if (error.code === "ENOENT") return entries; throw error; }
  for (const dir of dirs.filter(item => item.isDirectory() && ID_RE.test(item.name))) {
    try {
      const raw = JSON.parse(await readFile(path.join(home, dir.name, "berkios-extension.json"), "utf8"));
      const checked = validateExtensionManifest(raw);
      if (checked.ok) entries.push({ id: checked.manifest.id, version: checked.manifest.version, title: checked.manifest.title });
    } catch { /* manifeste incomplet : ne pas déclarer l'extension installée */ }
  }
  return entries.sort((a, b) => a.id.localeCompare(b.id));
}
export async function removeNativeExtension(id, { home = nativeExtensionsHome() } = {}) {
  if (!ID_RE.test(String(id))) throw Object.assign(new Error("Identifiant d'extension invalide."), { code: "invalid_id" });
  await rm(path.join(home, id), { recursive: true, force: true });
  return { removed: true, id };
}

export function resolveProjectExtensions(project, registry, target = "flutter") {
  const widgets = [
    ...(Array.isArray(project?.widgets) ? project.widgets : []),
    ...(Array.isArray(project?.interfaces) ? project.interfaces.flatMap(i => Array.isArray(i?.widgets) ? i.widgets : []) : []),
  ];
  const normalized = value => String(value || "").toLowerCase().replace(/[-_]/g, "");
  const used = registry.filter(manifest => {
    const cfg = manifest.targets[target];
    if (!cfg) return false;
    const types = new Set(cfg.widgetTypes.map(normalized));
    const ids = new Set(cfg.componentIds.map(normalized));
    return widgets.some(widget => types.has(normalized(widget?.type)) || ids.has(normalized(widget?.componentId)));
  });
  const dependencies = {};
  const conflicts = [];
  for (const extension of used) for (const [name, range] of Object.entries(extension.targets[target].dependencies)) {
    if (dependencies[name] && dependencies[name] !== range) conflicts.push(`${name}: ${dependencies[name]} (${extension.id}) contre ${range}`);
    else dependencies[name] = range;
  }
  if (conflicts.length) throw Object.assign(new Error(`Conflit de dépendances d'extensions : ${conflicts.join("; ")}`), { code: "EXTENSION_DEPENDENCY_CONFLICT", conflicts });
  return { extensions: used, dependencies };
}
