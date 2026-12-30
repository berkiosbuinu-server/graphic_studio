// Publication d'une application générée sur BERKIOS Store (dossier store/).
// Le Bridge lit les fichiers et parle au Store : le Studio (navigateur) n'y a pas accès directement.
import { open, readdir, stat } from "node:fs/promises";
import { createReadStream, openAsBlob } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const STORE_CATEGORIES = ["Business", "Education", "Finance", "Health", "Productivity", "Utilities", "Development", "Graphics", "Communication", "Games", "Other"];
const UPLOAD_TIMEOUT_MS = 60 * 60 * 1000;

class StoreError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

async function readManifest(file) {
  const handle = await open(file, "r");
  try {
    const head = Buffer.alloc(52);
    const { bytesRead } = await handle.read(head, 0, 52, 0);
    const length = bytesRead === 52 ? head.readUInt32LE(8) : 0;
    if (head.toString("latin1", 0, 4) !== "BKSP" || length < 2 || length > 16 * 1024 * 1024) return null;
    const json = Buffer.alloc(length);
    await handle.read(json, 0, length, 52);
    const manifest = JSON.parse(json.toString("utf8"));
    return manifest.app_id && manifest.version ? manifest : null;
  } catch { return null; } finally { await handle.close(); }
}

const newer = (a, b) => a.version.localeCompare(b.version, "en", { numeric: true }) || a.mtime - b.mtime;

/** Cherche le paquet .bksp le plus récent et son Setup.exe dans un dossier d'application générée. */
export async function findRelease(folder) {
  const found = [];
  for (const dir of [folder, path.join(folder, "installer"), path.join(folder, "build", "installer")]) {
    let entries = [];
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const match = entry.isFile() && /^(.+)_(\d+\.\d+\.\d+)\.bksp$/i.exec(entry.name);
      if (!match) continue;
      const packagePath = path.join(dir, entry.name);
      const manifest = await readManifest(packagePath);
      const setupName = `${match[1]}_Setup_${match[2]}.exe`;
      if (!manifest || !entries.some((e) => e.isFile() && e.name === setupName)) continue;
      const info = await stat(packagePath);
      found.push({ packagePath, setupPath: path.join(dir, setupName), appId: String(manifest.app_id), name: String(manifest.name || ""), version: String(manifest.version), publisher: String(manifest.publisher || ""), size: info.size, mtime: info.mtimeMs });
    }
  }
  if (!found.length) throw new StoreError(404, "store_release_not_found", "Aucun paquet .bksp avec son Setup.exe dans ce dossier. Générez d’abord l’application Windows.");
  return found.sort(newer).at(-1);
}

/** HTTPS obligatoire, sauf pour un Store d'essai sur ce poste : la clé éditeur ne doit pas circuler en clair. */
export function storeBase(value) {
  let url;
  try { url = new URL(String(value || "").trim()); } catch { throw new StoreError(400, "store_url_invalid", "Adresse du Store invalide (exemple : https://store.mon-domaine.com)."); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) throw new StoreError(400, "store_url_insecure", "L’adresse du Store doit commencer par https://");
  if (url.username || url.password || url.search || url.hash) throw new StoreError(400, "store_url_invalid", "Adresse du Store invalide.");
  return url.href.replace(/\/+$/, "").replace(/\/store$/, "");
}

function checkListing(listing = {}) {
  const text = (key) => String(listing[key] ?? "").trim();
  const fiche = { title: text("title"), description: text("description"), category: text("category"), website: text("website"), support_url: text("support_url"), privacy_url: text("privacy_url"), icon_url: text("icon_url"),
    tags: (Array.isArray(listing.tags) ? listing.tags : []).map((t) => String(t).trim()).filter(Boolean) };
  const bad = (message) => { throw new StoreError(400, "store_listing_invalid", message); };
  if (!fiche.title || !fiche.description) bad("Le titre et la description sont obligatoires.");
  if (fiche.title.length > 100) bad("Titre : 100 caractères au maximum.");
  if (fiche.description.length > 4000) bad("Description : 4000 caractères au maximum.");
  if (!STORE_CATEGORIES.includes(fiche.category)) bad("Choisissez une catégorie.");
  if (fiche.tags.length > 12 || fiche.tags.some((t) => t.length > 30)) bad("12 mots-clés au maximum, de 30 caractères chacun.");
  for (const key of ["website", "support_url", "privacy_url", "icon_url"]) if (fiche[key] && !/^https:\/\/[^\s/]+/i.test(fiche[key])) bad("Les liens doivent commencer par https://");
  return fiche;
}

const sha256 = async (file) => {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
};

async function call(fetchImpl, url, options) {
  let response;
  try {
    // Pas de redirection : la clé ne doit partir que vers l'adresse saisie.
    response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS), ...options });
  } catch (error) {
    throw new StoreError(502, "store_unreachable", `Store injoignable : ${error.cause?.message || error.message}`);
  }
  const data = await response.json().catch(() => ({}));
  return { status: response.status, ok: response.ok, data };
}

function refuse(reply, step) {
  if (reply.status === 401) throw new StoreError(403, "store_key_refused", "Clé éditeur refusée par le Store.");
  const detail = typeof reply.data?.detail === "string" ? reply.data.detail : `HTTP ${reply.status}`;
  throw new StoreError(502, "store_refused", `Le Store a refusé ${step} : ${detail}`);
}

/** Envoie le paquet et le Setup.exe, puis la fiche. Relancer après un échec reprend sans doublon. */
export async function publishToStore({ folder, url, apiKey, listing, env = process.env, fetchImpl = fetch }) {
  const envUrl = env.BERKIOS_STORE_URL ? storeBase(env.BERKIOS_STORE_URL) : "";
  const base = url ? storeBase(url) : envUrl;
  if (!base) throw new StoreError(400, "store_url_invalid", "Indiquez l’adresse du Store.");
  // La clé de l'environnement n'est envoyée qu'au Store de l'environnement.
  const key = String(apiKey || (base === envUrl ? env.BERKIOS_STORE_API_KEY || "" : "")).trim();
  if (!key) throw new StoreError(400, "store_key_missing", "Indiquez la clé éditeur du Store.");
  if (!/^[\x21-\x7e]+$/.test(key)) throw new StoreError(400, "store_key_missing", "La clé éditeur contient des caractères non autorisés.");
  const fiche = checkListing(listing);
  const release = await findRelease(folder);
  const auth = { Authorization: `Bearer ${key}` };

  const form = new FormData();
  form.set("channel", "stable");
  form.set("file", await openAsBlob(release.packagePath), path.basename(release.packagePath));
  form.set("setup_file", await openAsBlob(release.setupPath), path.basename(release.setupPath));
  const sent = await call(fetchImpl, `${base}/v1/packages`, { method: "POST", headers: auth, body: form });
  if (sent.status === 409) {
    const existing = await call(fetchImpl, `${base}/v1/apps/${encodeURIComponent(release.appId)}/${encodeURIComponent(release.version)}`, { headers: auth });
    if (!existing.ok || existing.data.sha256 !== await sha256(release.packagePath) || existing.data.setup_sha256 !== await sha256(release.setupPath)) {
      throw new StoreError(409, "store_version_exists", `La version ${release.version} existe déjà sur le Store avec un contenu différent. Augmentez la version du projet, régénérez, puis publiez.`);
    }
  } else if (!sent.ok) refuse(sent, "le paquet");

  const submitted = await call(fetchImpl, `${base}/v1/store/submissions`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ app_id: release.appId, ...fiche }) });
  if (!submitted.ok) refuse(submitted, "la fiche (le paquet est déjà envoyé)");
  return { appId: release.appId, version: release.version, status: submitted.data.status === "approved" ? "approved" : "pending_review", storeUrl: `${base}/store` };
}
