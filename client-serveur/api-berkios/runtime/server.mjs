// Runtime ApiBerkios : un serveur REST générique qui sert UNE application (un conteneur = une application).
// Aucun SQL ici : tout passe par data-core (mêmes tables, mêmes validations, mêmes migrations que le desktop).
import http from "node:http";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { authenticate, hasRole } from "../keys.mjs";
import { generateApi } from "../generate.mjs";
const core = createRequire(import.meta.url)("../../../data-core/src/index.cjs");

const MAX_BODY = 2 * 1024 * 1024;
const TITLES = { 400: "BAD_REQUEST", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 413: "PAYLOAD_TOO_LARGE", 415: "UNSUPPORTED_MEDIA_TYPE", 429: "RATE_LIMITED" };

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; this.code = TITLES[status] || "ERROR"; } }

/**
 * @param {{manifest:object, dbFile:string, keys:Array, corsOrigins?:string[], rateLimitPerMinute?:number, log?:(line:string)=>void}} options
 */
export function createApiServer({ manifest, dbFile, keys, corsOrigins = [], rateLimitPerMinute = 600, log = () => {} }) {
  if (!manifest || manifest.format !== "berkios-api-manifest") throw new Error("Manifeste ApiBerkios invalide.");
  const db = new core.BerkiosDatabase(dbFile);
  const report = db.syncSchema({ models: manifest.schema.models, relations: manifest.schema.relations || [] }); // migrations additives au démarrage
  const byResource = new Map(manifest.models.map((m) => [m.resource, m]));
  const openapi = generateApi({ name: manifest.app.name, dataModels: manifest.schema.models, dataRelations: manifest.schema.relations || [] }, { appSlug: manifest.app.slug }).openapi;
  const hits = new Map(); // identifiant de clé → { windowStart, count }

  function limited(id) {
    const now = Date.now(); let h = hits.get(id);
    if (!h || now - h.windowStart >= 60000) { h = { windowStart: now, count: 0 }; hits.set(id, h); if (hits.size > 5000) for (const [k, v] of hits) if (now - v.windowStart >= 60000) hits.delete(k); }
    return ++h.count > rateLimitPerMinute;
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return reject(new HttpError(415, "Content-Type doit être application/json."));
      const chunks = []; let size = 0;
      req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { reject(new HttpError(413, "Corps trop volumineux (2 Mio maximum).")); req.destroy(); } else chunks.push(c); });
      req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "null")); } catch { reject(new HttpError(400, "JSON invalide.")); } });
      req.on("error", reject);
    });
  }
  const jsonParam = (raw, name) => { if (raw === null || raw === "") return undefined; try { return JSON.parse(raw); } catch { throw new HttpError(400, `Paramètre « ${name} » : JSON invalide.`); } };

  function send(res, status, body, pretty = false) {
    const text = JSON.stringify(body, null, pretty ? 2 : 0);
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text), "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(text);
  }

  async function route(req, res, url) {
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (parts[0] !== "v1") throw new HttpError(404, "Route inconnue.");
    if (parts[1] === "_health" && req.method === "GET") return send(res, 200, { data: { status: "ok", app: manifest.app.slug, resources: manifest.models.length } });

    const key = authenticate(keys, req.headers["x-api-key"]);
    if (!key) throw new HttpError(401, "Clé API absente ou invalide.");
    if (limited(key.id)) throw new HttpError(429, "Trop de requêtes.");
    if (parts[1] === "_openapi.json" && req.method === "GET") return send(res, 200, openapi, true);

    const model = byResource.get(parts[1]);
    if (!model || parts.length > 3) throw new HttpError(404, "Ressource inconnue.");
    if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) throw new HttpError(405, "Méthode non autorisée.");
    const needs = req.method === "GET" ? "read" : "write";
    if (!hasRole(key.role, needs)) throw new HttpError(403, `Cette clé (${key.role}) ne permet pas ${needs === "read" ? "la lecture" : "l'écriture"}.`);
    const id = parts[2];

    if (!id) {
      if (req.method === "GET") {
        const where = jsonParam(url.searchParams.get("where"), "where");
        const q = { where, orderBy: jsonParam(url.searchParams.get("orderBy"), "orderBy"), includeNulls: true };
        if (url.searchParams.has("limit")) q.limit = Number(url.searchParams.get("limit"));
        if (url.searchParams.has("offset")) q.offset = Number(url.searchParams.get("offset"));
        return send(res, 200, { data: db.list(model.id, q), total: db.count(model.id, where) });
      }
      if (req.method === "POST") return send(res, 201, { data: db.create(model.id, await readBody(req)) });
      throw new HttpError(405, "Méthode non autorisée.");
    }
    if (req.method === "GET") { const r = db.get(model.id, id, { includeNulls: true }); if (!r) throw new HttpError(404, "Enregistrement introuvable."); return send(res, 200, { data: r }); }
    if (req.method === "PATCH") return send(res, 200, { data: db.update(model.id, id, await readBody(req)) });
    if (req.method === "DELETE") return send(res, 200, { data: db.delete(model.id, id) });
    throw new HttpError(405, "Méthode non autorisée.");
  }

  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    const origin = req.headers.origin;
    if (origin && corsOrigins.includes(origin)) {
      res.setHeader("access-control-allow-origin", origin); res.setHeader("vary", "Origin");
      res.setHeader("access-control-allow-headers", "content-type, x-api-key"); res.setHeader("access-control-allow-methods", "GET, POST, PATCH, DELETE, OPTIONS");
    }
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
    try {
      await route(req, res, new URL(req.url || "/", "http://localhost"));
    } catch (e) {
      let status = 500, code = "INTERNAL", message = "Erreur interne.";
      if (e instanceof HttpError) { status = e.status; code = e.code; message = e.message; }
      else if (e instanceof core.BerkiosDataError && e.code !== "INTERNAL") { status = core.HTTP_STATUS[e.code] || 500; code = e.code; message = e.message; }
      else log(`erreur interne: ${(e && e.stack) || e}`); // jamais renvoyée au client
      if (!res.headersSent) send(res, status, { error: { code, message } });
    }
    log(`${req.method} ${(req.url || "").split("?")[0]} ${res.statusCode} ${Date.now() - started}ms`); // ni corps ni clé dans les journaux
  });
  server.on("close", () => db.close());
  return { server, db, report };
}

/** Démarrage depuis l'environnement (conteneur) : BERKIOS_MANIFEST, BERKIOS_DB, BERKIOS_KEYS_FILE, PORT, HOST, BERKIOS_CORS_ORIGINS. */
export function startFromEnv(env = process.env) {
  const manifest = JSON.parse(fs.readFileSync(env.BERKIOS_MANIFEST || "/app/manifest.json", "utf8"));
  const keys = JSON.parse(fs.readFileSync(env.BERKIOS_KEYS_FILE || "/app/keys.json", "utf8"));
  if (!Array.isArray(keys) || keys.length === 0) throw new Error("Aucune clé d'API configurée : le serveur refuse de démarrer sans authentification.");
  const { server, report } = createApiServer({
    manifest, keys, dbFile: env.BERKIOS_DB || "/data/app.sqlite",
    corsOrigins: (env.BERKIOS_CORS_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
    log: (l) => process.stdout.write(`${new Date().toISOString()} ${l}\n`),
  });
  const port = Number(env.PORT || 8787), host = env.HOST || "0.0.0.0";
  server.listen(port, host, () => process.stdout.write(`ApiBerkios « ${manifest.app.slug} » sur ${host}:${port} — ${manifest.models.length} ressource(s) ; tables créées: ${report.created.length}, modifiées: ${report.altered.length}\n`));
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startFromEnv();
