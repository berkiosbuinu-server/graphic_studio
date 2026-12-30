// Bibliothèques BERKIOS CODE (extensions) côté Bridge : validation structurelle, empreinte SHA-256, catalogue GitHub,
// installation locale. Une bibliothèque est un fichier JSON « berkios-library/1 » : jamais exécuté ici, seulement lu.
// L'analyse complète des corps de commandes est faite par le Studio (même grammaire que l'aperçu) et par le runtime Dart.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const LIBRARY_FORMAT = "berkios-library/1";
export const DEFAULT_CATALOG_URL = "https://github.com/berkiosbuinu-server/berkios-code/releases/latest/download/index.json";
const PERMISSIONS = ["reseau", "fichiers", "presse-papiers", "impression", "audio", "video", "stockage"];
const ID_RE = /^[a-z][a-z0-9_-]{1,39}$/;
const SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const NAME_RE = /^[\p{L}][\p{L}\p{N}_-]{0,39}$/u;
const MAX_BYTES = 256 * 1024;

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** Dossier des bibliothèques installées (surchargeable par BERKIOS_LIBRARIES_HOME). */
export function librariesHome() {
  if (process.env.BERKIOS_LIBRARIES_HOME) return path.resolve(process.env.BERKIOS_LIBRARIES_HOME);
  const base = process.platform === "win32" ? (process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local")) : path.join(os.homedir(), ".berkios");
  return path.join(base, process.platform === "win32" ? "BerkiosLibraries" : "libraries");
}

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Vérifie la structure d'une bibliothèque et retourne une copie normalisée ({ ok, errors, library }). */
export function validateLibraryShape(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["La bibliothèque doit être un objet JSON."] };
  if (raw.format !== LIBRARY_FORMAT) errors.push(`format attendu : « ${LIBRARY_FORMAT} ».`);
  const id = text(raw.id, 40), version = text(raw.version, 20), title = text(raw.title, 80);
  if (!ID_RE.test(id)) errors.push("id invalide.");
  if (!SEMVER_RE.test(version)) errors.push("version invalide (forme 1.2.3).");
  if (!title) errors.push("titre manquant.");
  const permissions = Array.isArray(raw.permissions) ? raw.permissions.map(String) : [];
  for (const p of permissions) if (!PERMISSIONS.includes(p)) errors.push(`permission inconnue : « ${p} ».`);
  const commands = [];
  const list = Array.isArray(raw.commands) ? raw.commands : [];
  if (!list.length || list.length > 100) errors.push("une bibliothèque contient de 1 à 100 commandes.");
  for (const c of list.slice(0, 100)) {
    const cid = text(c?.id, 40);
    const names = (Array.isArray(c?.names) ? c.names : []).map((n) => String(n).toLowerCase()).slice(0, 8);
    const body = (Array.isArray(c?.body) ? c.body : []).map(String);
    const minArgs = Number.isInteger(c?.minArgs) ? c.minArgs : 0;
    const maxArgs = c?.maxArgs === undefined ? undefined : c.maxArgs;
    if (!ID_RE.test(cid)) errors.push(`commande « ${cid || "?"} » : id invalide.`);
    if (!names.length || names.some((n) => !NAME_RE.test(n))) errors.push(`commande « ${cid} » : noms invalides.`);
    if (!body.length || body.length > 40 || body.some((l) => l.length > 300)) errors.push(`commande « ${cid} » : corps invalide (1 à 40 lignes de 300 caractères).`);
    if (minArgs < 0 || minArgs > 9 || (maxArgs !== undefined && (!Number.isInteger(maxArgs) || maxArgs < minArgs || maxArgs > 9))) errors.push(`commande « ${cid} » : minArgs/maxArgs invalides.`);
    commands.push({ id: cid, names, usage: text(c?.usage, 200), summary: text(c?.summary, 200), minArgs, ...(maxArgs !== undefined ? { maxArgs } : {}), body });
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, errors: [], library: { format: LIBRARY_FORMAT, id, version, title, description: text(raw.description, 400) || undefined, author: text(raw.author, 80) || undefined, license: text(raw.license, 40) || undefined, permissions: [...new Set(permissions)], commands } };
}

/** Garde les bibliothèques valides d'un projet avant de les intégrer au projet Flutter généré. */
export function sanitizeProjectLibraries(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) { const check = validateLibraryShape(item); if (check.ok) byId.set(check.library.id, check.library); }
  return [...byId.values()];
}

/** Compare deux versions « a.b.c ». */
export const compareVersions = (a, b) => a.split(".").map(Number).reduce((r, n, i) => r || n - Number(b.split(".")[i]), 0);

async function fetchBytes(url, fetchImpl, limit = MAX_BYTES) {
  const target = new URL(url);
  if (target.protocol !== "https:" && !(target.protocol === "http:" && ["127.0.0.1", "localhost"].includes(target.hostname))) throw Object.assign(new Error("Seules les adresses https sont acceptées pour les bibliothèques."), { code: "insecure_url" });
  const response = await fetchImpl(url, { redirect: "follow", headers: { "user-agent": "berkios-bridge" } });
  if (!response.ok) throw Object.assign(new Error(`Téléchargement impossible (${response.status}) : ${url}`), { code: "download_failed" });
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > limit) throw Object.assign(new Error("Fichier trop volumineux."), { code: "too_large" });
  return buffer;
}

/** Lit le catalogue publié dans la release GitHub : { libraries: [{ id, version, title, description, url, sha256, permissions }] }. */
export async function fetchCatalog({ url = process.env.BERKIOS_LIBRARY_CATALOG_URL || DEFAULT_CATALOG_URL, fetchImpl = fetch } = {}) {
  const data = JSON.parse((await fetchBytes(url, fetchImpl)).toString("utf8"));
  const libraries = (Array.isArray(data?.libraries) ? data.libraries : []).filter((e) => ID_RE.test(String(e?.id)) && SEMVER_RE.test(String(e?.version)) && /^[0-9a-f]{64}$/.test(String(e?.sha256)) && typeof e?.url === "string").map((e) => ({
    id: e.id, version: e.version, title: text(e.title, 80) || e.id, description: text(e.description, 400), sha256: e.sha256, permissions: (Array.isArray(e.permissions) ? e.permissions : []).filter((p) => PERMISSIONS.includes(p)), url: new URL(e.url, url).href,
  }));
  return { source: url, libraries };
}

/** Télécharge une bibliothèque du catalogue, vérifie son empreinte puis son contenu, et l'installe. */
export async function installFromCatalog(id, { catalog, home = librariesHome(), fetchImpl = fetch } = {}) {
  const entry = catalog.libraries.filter((e) => e.id === id).sort((a, b) => compareVersions(b.version, a.version))[0];
  if (!entry) throw Object.assign(new Error(`Bibliothèque « ${id} » absente du catalogue.`), { code: "not_in_catalog" });
  const bytes = await fetchBytes(entry.url, fetchImpl);
  if (sha256(bytes) !== entry.sha256) throw Object.assign(new Error("Empreinte SHA-256 différente de celle du catalogue : installation refusée."), { code: "checksum_mismatch" });
  let parsed;
  try { parsed = JSON.parse(bytes.toString("utf8")); } catch { throw Object.assign(new Error("Fichier de bibliothèque illisible."), { code: "invalid_library" }); }
  const check = validateLibraryShape(parsed);
  if (!check.ok) throw Object.assign(new Error(`Bibliothèque invalide : ${check.errors.join(" ")}`), { code: "invalid_library", details: check.errors });
  if (check.library.id !== entry.id || check.library.version !== entry.version) throw Object.assign(new Error("Le contenu ne correspond pas à l'entrée du catalogue (id ou version)."), { code: "catalog_mismatch" });
  const dir = path.join(home, check.library.id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${check.library.version}.bkl`), JSON.stringify(check.library, null, 2), "utf8");
  return check.library;
}

/** Bibliothèques installées (dernière version de chaque id). */
export async function listInstalled({ home = librariesHome() } = {}) {
  const out = [];
  let ids = [];
  try { ids = await readdir(home); } catch { return out; }
  for (const id of ids) {
    if (!ID_RE.test(id)) continue;
    let files = [];
    try { files = (await readdir(path.join(home, id))).filter((f) => /^\d+\.\d+\.\d+\.bkl$/.test(f)).map((f) => f.slice(0, -4)).sort(compareVersions).reverse(); } catch { continue; }
    for (const version of files) {
      try {
        const check = validateLibraryShape(JSON.parse(await readFile(path.join(home, id, `${version}.bkl`), "utf8")));
        if (check.ok) { out.push(check.library); break; }
      } catch { /* version illisible : on essaie la précédente */ }
    }
  }
  return out;
}

export async function removeInstalled(id, { home = librariesHome() } = {}) {
  if (!ID_RE.test(String(id))) throw Object.assign(new Error("id invalide"), { code: "invalid_id" });
  await rm(path.join(home, id), { recursive: true, force: true });
}
