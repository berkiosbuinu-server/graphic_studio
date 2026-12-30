// berkios_server — API d'administration (plan de contrôle). Protégée par un jeton d'administration, comparé à temps constant.
// Phase suivante : remplacer ce jeton unique par les comptes/abonnements du backend BERKIOS (voir README).
import http from "node:http";
import crypto from "node:crypto";
import { HostingError } from "./orchestrator.mjs";
import { CloudApiError } from "./excel-cloud.mjs";

const MAX_BODY = 4 * 1024 * 1024;
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

/** Origines autorisées à appeler l'API depuis un navigateur (Studio web). Seules des origines http(s) exactes sont acceptées ; jamais de joker. */
export function parseCorsOrigins(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : String(list || "").split(",")) {
    const v = String(raw).trim().replace(/\/+$/, "");
    if (!v) continue;
    try { const u = new URL(v); if ((u.protocol === "http:" || u.protocol === "https:") && u.origin === v) out.push(v); } catch { /* origine ignorée */ }
  }
  return [...new Set(out)];
}

export function createControlServer({ orchestrator, adminToken, log = () => {}, corsOrigins = [], excelCloud = null }) {
  const allowedOrigins = new Set(parseCorsOrigins(corsOrigins));
  if (!adminToken || String(adminToken).length < 24) throw new Error("BERKIOS_SERVER_ADMIN_TOKEN doit contenir au moins 24 caractères.");
  const expected = sha(adminToken);
  const authorized = (req) => { const m = /^Bearer (.+)$/.exec(req.headers.authorization || ""); return Boolean(m) && crypto.timingSafeEqual(sha(m[1]), expected); };
  const body = (req) => new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return reject(new HostingError(415, "Content-Type doit être application/json."));
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > MAX_BODY) { reject(new HostingError(413, "Corps trop volumineux.")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(new HostingError(400, "JSON invalide.")); } });
  });
  const rawBody = (req, limit) => new Promise((resolve, reject) => {
    if (!/^application\/octet-stream\b/i.test(req.headers["content-type"] || "")) return reject(new CloudApiError(415, "Content-Type doit être application/octet-stream.", "FORMAT"));
    const declared = Number(req.headers["content-length"]);
    if (declared > limit) { req.resume(); return reject(new CloudApiError(413, `Classeur trop volumineux (${Math.round(limit / 1048576)} Mo au maximum).`, "TOO_LARGE")); }
    const chunks = []; let n = 0, done = false;
    req.on("data", (c) => { if (done) return; n += c.length; if (n > limit) { done = true; reject(new CloudApiError(413, `Classeur trop volumineux (${Math.round(limit / 1048576)} Mo au maximum).`, "TOO_LARGE")); req.resume(); } else chunks.push(c); });
    req.on("end", () => { if (!done) resolve(Buffer.concat(chunks)); });
    req.on("error", reject);
  });
  const send = (res, status, data) => { const t = JSON.stringify(status >= 400 ? { error: data } : { data }); res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(t) }); res.end(t); };

  /** Excel Cloud : tout s'exécute sur le serveur ; le Studio ne voit jamais l'adresse de PostgreSQL. */
  async function excelCloudRoutes(req, res, p, url) {
    if (!excelCloud) throw new CloudApiError(404, "Excel Cloud n'est pas activé sur ce serveur.", "DISABLED");
    const m = req.method, [a, id, action] = p;
    if (a === "capabilities" && m === "GET") return send(res, 200, await excelCloud.capabilities());
    if (a === "workbooks" && m === "PUT" && !id) return send(res, 201, excelCloud.saveWorkbook(await rawBody(req, excelCloud.maxUploadBytes), url.searchParams.get("name")));
    if (a !== "imports") throw new HostingError(404, "Route inconnue.");
    if (!id) {
      if (m === "GET") return send(res, 200, excelCloud.list());
      if (m === "POST") return send(res, 201, await excelCloud.create(await body(req)));
    } else if (!action) {
      if (m === "GET") return send(res, 200, excelCloud.get(id));
      if (m === "PUT") return send(res, 200, await excelCloud.update(id, await body(req)));
      if (m === "DELETE") return send(res, 200, excelCloud.remove(id));
    } else if (m === "POST" && action === "dry-run") return send(res, 200, await excelCloud.dryRun(id));
    else if (m === "POST" && action === "verify-secret") return send(res, 200, await excelCloud.verifySecret(id, await body(req)));
    else if (m === "POST" && action === "start") return send(res, 202, await excelCloud.start(id, await body(req)));
    else if (m === "GET" && action === "report") {
      const kind = url.searchParams.get("kind") === "dry-run" ? "dry-run" : "final";
      if (url.searchParams.get("format") === "md") { const t = await excelCloud.markdownReport(id, kind); res.writeHead(200, { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(t) }); return res.end(t); }
      return send(res, 200, excelCloud.fullReport(id, kind));
    }
    throw new HostingError(405, "Méthode non autorisée.");
  }

  const server = http.createServer(async (req, res) => {
    try {
      const origin = req.headers.origin;
      if (origin && allowedOrigins.has(origin)) {
        res.setHeader("access-control-allow-origin", origin); res.setHeader("vary", "Origin");
        if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "600" }); return res.end(); }
      }
      const url = new URL(req.url || "/", "http://x"); const p = url.pathname.split("/").filter(Boolean);
      if (p[0] !== "admin" || p[1] !== "v1") throw new HostingError(404, "Route inconnue.");
      if (p[2] === "health" && req.method === "GET") return send(res, 200, { status: "ok" });
      if (!authorized(req)) throw new HostingError(401, "Jeton d'administration invalide.");
      if (p[2] === "excel-cloud") return await excelCloudRoutes(req, res, p.slice(3), url);
      if (p[2] !== "apps") throw new HostingError(404, "Route inconnue.");
      const id = p[3], action = p[4], m = req.method;
      if (!id) {
        if (m === "GET") return send(res, 200, orchestrator.list());
        if (m === "POST") { const b = await body(req); const created = orchestrator.create({ id: b.id, name: b.name, project: b.project }); const dep = await orchestrator.deploy(created.id, { corsOrigins: Array.isArray(b.corsOrigins) ? b.corsOrigins : [] }); return send(res, 201, { ...created, ...dep }); }
      } else if (!action) {
        if (m === "GET") return send(res, 200, await orchestrator.status(id));
        if (m === "DELETE") return send(res, 200, await orchestrator.remove(id, { purge: url.searchParams.get("purge") === "true" }));
      } else if (action === "project" && m === "PUT") return send(res, 200, await orchestrator.update(id, (await body(req)).project));
      else if (["start", "stop", "restart"].includes(action) && m === "POST") return send(res, 200, await orchestrator[action](id));
      else if (action === "logs" && m === "GET") return send(res, 200, { logs: await orchestrator.logs(id, url.searchParams.get("tail")) });
      throw new HostingError(405, "Méthode non autorisée.");
    } catch (e) {
      if (e instanceof HostingError) send(res, e.status, { message: e.message });
      else if (e instanceof CloudApiError) send(res, e.status, { message: e.message, code: e.code, ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}) });
      else if (/Identifiant d'application invalide|Nom d'image|Limites/.test(String(e && e.message))) send(res, 400, { message: e.message });
      else { log(`erreur interne: ${(e && e.stack) || e}`); send(res, 500, { message: "Erreur interne." }); }
    }
  });
  return server;
}
