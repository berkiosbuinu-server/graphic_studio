// Prévisualisation locale BERKIOS : serveur loopback partagé par Tauri et le mode Web.
import { spawn } from "node:child_process";
import http from "node:http";
import { access, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { preparePlayerHtml, projectToScript, safeFileName } from "./player.mjs";
import { engineHome, resolvePlayer } from "./runtime.mjs";

export function previewRoot(env = process.env) { return path.join(engineHome(env), "preview"); }
function isProjectLike(project) {
  return Boolean(project) && typeof project === "object" && !Array.isArray(project)
    && (Array.isArray(project.interfaces) || Array.isArray(project.widgets));
}
// ───────────────────────── Mode « Web » : l'application s'ouvre dans le navigateur ─────────────────────────
// Le lecteur BERKIOS (Studio compilé) + le projet sont servis par un petit serveur local (127.0.0.1, port libre),
// puis l'adresse est ouverte dans le navigateur par défaut. Aucun accès réseau extérieur, aucun fichier hors du dossier servi.
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".wasm": "application/wasm", ".map": "application/json", ".txt": "text/plain; charset=utf-8" };
const webServers = new Map(); // clé : nom sûr du projet → { server, port, dir }

/** Ouvre une adresse http://127.0.0.1:<port>/ dans le navigateur par défaut du système. */
export function openInBrowser(url) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(url)) throw new Error("Adresse refusée.");
  const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => {});
  child.unref();
}

function serveDir(dir) {
  return http.createServer(async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
    let rel;
    try { rel = decodeURIComponent(new URL(req.url || "/", "http://127.0.0.1").pathname); } catch { res.writeHead(400); return res.end(); }
    if (rel === "/" || rel === "") rel = "/index.html";
    else if (rel.endsWith("/")) rel += "index.html"; // pages d'un site : /contact/ → /contact/index.html
    const file = path.normalize(path.join(dir, rel));
    if (file !== dir && !file.startsWith(dir + path.sep)) { res.writeHead(403); return res.end("Accès refusé"); }
    try {
      const data = await readFile(file);
      res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(req.method === "HEAD" ? undefined : data);
    } catch (error) {
      if (error?.code === "EISDIR" && !rel.endsWith("/")) { res.writeHead(301, { location: `${rel}/` }); return res.end(); } // /contact → /contact/
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
      try { res.end(await readFile(path.join(dir, "404.html"))); } catch { res.end("Introuvable"); }
    }
  });
}

/**
 * @param {object} o
 * @param {object} o.project   projet BERKIOS courant du Studio
 * @param {(url:string)=>void} [o.openUrl] injectable pour les tests
 */
export async function launchWebPreview({ project, env = process.env, openUrl } = {}) {
  if (!isProjectLike(project)) return { ok: false, status: 400, error: "invalid_project", message: "Projet invalide : rien à lancer." };
  const player = await resolvePlayer({ build: false, env });
  if (!player.ok) return { ok: false, status: 424, error: player.reason, message: `${player.message || "Lecteur indisponible."} Compilez le Studio (npm run build dans studio/) puis relancez.` };
  const key = safeFileName(project.name);
  const dir = path.join(previewRoot(env), key, "web");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await cp(player.dist, dir, { recursive: true });
  const indexPath = path.join(dir, "index.html");
  await writeFile(indexPath, preparePlayerHtml(await readFile(indexPath, "utf8")), "utf8");
  await writeFile(path.join(dir, "berkios-player.js"), projectToScript(project), "utf8");

  let entry = webServers.get(key);
  if (!entry) {
    const server = serveDir(dir);
    const port = await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", () => resolve(server.address().port)); });
    server.unref();
    entry = { server, port, dir };
    webServers.set(key, entry);
  }
  const url = `http://127.0.0.1:${entry.port}/`;
  (openUrl || openInBrowser)(url);
  return { ok: true, status: 200, launched: true, url, dir, name: String(project.name || "") };
}

/** Arrête les serveurs d'aperçu web (tests, arrêt du Bridge). */
export function stopWebPreviews() {
  for (const e of webServers.values()) { try { e.server.close(); } catch { /* déjà arrêté */ } }
  webServers.clear();
}

/**
 * Sert un dossier de build web déjà compilé (ex. build/web d'une application Flutter) sur 127.0.0.1 et l'ouvre
 * dans le navigateur. Une application web compilée ne fonctionne pas ouverte directement depuis un fichier (file://) :
 * elle a besoin d'un serveur. Le même dossier garde le même port d'un clic à l'autre.
 * L'appelant (Bridge) doit avoir vérifié que le dossier a été produit ou choisi pendant la session.
 */
export async function serveWebFolder({ dir, openUrl } = {}) {
  const root = typeof dir === "string" && dir ? path.resolve(dir) : "";
  if (!root) return { ok: false, status: 400, error: "invalid_folder", message: "Dossier invalide." };
  try { await access(path.join(root, "index.html")); }
  catch { return { ok: false, status: 404, error: "index_missing", message: "Ce dossier ne contient pas d'index.html : compilez d'abord l'application web." }; }
  const key = `dir:${root}`;
  let entry = webServers.get(key);
  if (!entry) {
    const server = serveDir(root);
    const port = await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", () => resolve(server.address().port)); });
    server.unref();
    entry = { server, port, dir: root };
    webServers.set(key, entry);
  }
  const url = `http://127.0.0.1:${entry.port}/`;
  (openUrl || openInBrowser)(url);
  return { ok: true, status: 200, url, dir: root };
}

/** Prépare l'application et retourne son URL loopback ; Tauri ouvre ensuite une WebviewWindow native. */
export async function prepareApplicationPreview({ project, env = process.env } = {}) {
  return launchWebPreview({ project, env, openUrl: () => {} });
}
