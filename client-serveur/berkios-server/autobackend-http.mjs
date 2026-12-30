// AutoBackend — API publique d'un backend : /ab/<id>/v1/... (consommée par les applications générées par le Studio).
// Compatible avec le fournisseur distant de l'ORM BERKIOS (baseUrl = <url du backend>, chemins /v1/<ressource>, en-tête x-api-key, réponses {data,total} / {error:{code,message}}).
import { BackendError } from "./autobackend.mjs";
import { BerkiosDataError, HTTP_STATUS } from "./autobackend-data.mjs";

const MAX_BODY = 2 * 1048576 + 65536;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, x-api-key, authorization, x-client", "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS", "access-control-max-age": "600" };

export function createAutoBackendHandler({ service, log = () => {}, ratePerMinute = 1200, now = Date.now }) {
  const buckets = new Map(), sizes = new Map();
  const send = (res, status, payload) => { const b = JSON.stringify(payload); res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(b), "cache-control": "no-store", ...CORS }); res.end(b); };
  const fail = (res, status, code, message) => send(res, status, { error: { code, message } });
  const readJson = (req) => new Promise((resolve, reject) => {
    if (req.method === "GET" || req.method === "DELETE") return resolve(undefined);
    const chunks = []; let n = 0, over = false;
    req.on("data", (c) => { if (over) return; n += c.length; if (n > MAX_BODY) { over = true; reject(new BackendError(413, "Corps trop volumineux.", "TOO_LARGE")); req.resume(); } else chunks.push(c); });
    req.on("end", () => { if (over) return; const t = Buffer.concat(chunks).toString("utf8"); if (!t) return resolve(undefined); try { resolve(JSON.parse(t)); } catch { reject(new BackendError(400, "JSON invalide.", "BAD_JSON")); } });
    req.on("error", reject);
  });
  const limited = (id) => { const m = Math.floor(now() / 60000), b = buckets.get(id); if (!b || b.m !== m) { buckets.set(id, { m, n: 1 }); if (buckets.size > 5000) buckets.clear(); return false; } return ++b.n > ratePerMinute; };
  const jsonParam = (v, name) => { if (v === null || v === undefined || v === "") return undefined; try { return JSON.parse(v); } catch { throw new BerkiosDataError("VALIDATION", `Paramètre « ${name} » : JSON invalide.`); } };

  /** @returns {Promise<void>} Répond toujours ; ne lève jamais. */
  return async function handle(req, res, id, rest, url) {
    try {
      if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
      if (rest[0] !== "v1") return fail(res, 404, "NOT_FOUND", "Chemin inconnu : utilisez /ab/<id>/v1/...");
      const path = rest.slice(1).map((s) => decodeURIComponent(s));
      if (limited(id)) return fail(res, 429, "RATE_LIMIT", "Trop de requêtes : réessayez dans une minute.");
      const s = service.settingsOf(id);
      if (!s) return fail(res, 404, "NOT_FOUND", "Backend introuvable.");
      const method = req.method;

      // Sans authentification : état du serveur (sert de « ping » au connection_manager) et connexion.
      if (path[0] === "_health" && method === "GET") {
        let ok = true, reason = null;
        try { await service.data(id); } catch (e) { ok = false; reason = e instanceof BackendError ? e.code : "ERROR"; }
        return send(res, ok ? 200 : 503, { data: { ok, reason, name: s.name, mode: s.mode, kind: s.kind, serverTime: new Date(now()).toISOString(), connection: s.config.connection, sync: s.config.sync } });
      }
      if (path[0] === "_auth" && path[1] === "login" && method === "POST") { const b = await readJson(req); return send(res, 200, { data: await service.login(id, b ?? {}) }); }

      const cred = (req.headers["x-api-key"] || "") || /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "")?.[1] || "";
      const who = service.authenticate(id, cred);
      const canWrite = who.role === "write" || who.role === "admin", isAdmin = who.role === "admin";
      const saas = s.kind === "saas";
      const hdrClient = String(req.headers["x-client"] || "");
      const client = who.kind === "user" && who.client ? who.client : saas ? hdrClient : "";
      const needClient = () => { if (saas && !client) throw new BackendError(400, "Mode SaaS : indiquez le client (en-tête x-client).", "CLIENT_REQUIRED"); };

      if (path[0] === "_auth" && path[1] === "me" && method === "GET") return send(res, 200, { data: { kind: who.kind, role: who.role, client: who.client ?? null, userId: who.userId } });
      if (path[0] === "_openapi.json" && method === "GET") { const d = await service.data(id); return send(res, 200, openapi(id, s, d, service.url(id))); }

      if (path[0] === "_users" || path[0] === "_clients") {
        if (!isAdmin) return fail(res, 403, "FORBIDDEN", "Réservé aux administrateurs.");
        if (path[0] === "_users") {
          if (method === "GET" && path.length === 1) return send(res, 200, { data: await service.listUsers(id, { client: saas && client ? client : null }) });
          if (method === "POST" && path.length === 1) { const b = await readJson(req); return send(res, 201, { data: await service.createUser(id, { ...(b ?? {}), client: saas ? (who.client || b?.client || "") : "" }) }); }
          if (method === "PATCH" && path.length === 2) return send(res, 200, { data: await service.updateUser(id, path[1], (await readJson(req)) ?? {}) });
          if (method === "DELETE" && path.length === 2) return send(res, 200, { data: await service.deleteUser(id, path[1]) });
        } else {
          if (who.kind === "user" && who.client) return fail(res, 403, "FORBIDDEN", "Réservé à l'administrateur de la plateforme.");
          if (method === "GET" && path.length === 1) return send(res, 200, { data: await service.listClients(id) });
          if (method === "POST" && path.length === 1) return send(res, 201, { data: await service.createClient(id, (await readJson(req)) ?? {}) });
          if (method === "PATCH" && path.length === 2) { const b = (await readJson(req)) ?? {}; return send(res, 200, { data: await service.setClientActive(id, path[1], b.active !== false) }); }
          if (method === "DELETE" && path.length === 2) return send(res, 200, { data: await service.deleteClient(id, path[1]) });
        }
        return fail(res, 404, "NOT_FOUND", "Route inconnue.");
      }

      // Données
      const write = async () => {
        if (!canWrite) throw new BackendError(403, "Ce jeton est en lecture seule.", "READ_ONLY");
        const d = await service.data(id, { write: true });
        const e = sizes.get(id); let size = e && now() - e.t < 60000 ? e.n : null;
        if (size === null) { size = await d.dbSize(); sizes.set(id, { t: now(), n: size }); }
        if (size > service.limitBytes(id)) throw new BackendError(402, "Espace de la base atteint : passez à une offre supérieure.", "DB_FULL");
        return d;
      };
      if (path[0] === "_changes" && method === "GET") { needClient(); const d = await service.data(id); return send(res, 200, { data: await d.changes({ since: url.searchParams.get("since") || undefined, limit: url.searchParams.get("limit") || undefined, client }) }); }
      if (path[0] === "_sync" && method === "POST") {
        needClient(); const d = await write(), b = await readJson(req), ops = b?.ops;
        if (!Array.isArray(ops) || ops.length > 200) throw new BerkiosDataError("VALIDATION", "ops : liste de 0 à 200 opérations.");
        const results = [];
        for (const o of ops) {
          try {
            if (o?.op === "upsert") { const r = await d.upsert(o.resource, o.id, o.values, { client }); results.push({ id: o.id, ok: true, data: r }); }
            else if (o?.op === "delete") { try { await d.delete(o.resource, o.id, { client }); } catch (e) { if (!(e instanceof BerkiosDataError && e.code === "NOT_FOUND")) throw e; } results.push({ id: o.id, ok: true }); }
            else results.push({ id: o?.id ?? null, ok: false, error: { code: "VALIDATION", message: "op : upsert | delete." } });
          } catch (e) { const f = e instanceof BerkiosDataError ? e : null; results.push({ id: o?.id ?? null, ok: false, error: { code: f?.code ?? "INTERNAL", message: f ? f.message : "Erreur interne." } }); }
        }
        return send(res, 200, { data: { results } });
      }
      if (!path[0] || path[0].startsWith("_")) return fail(res, 404, "NOT_FOUND", "Route inconnue.");
      const resource = path[0], rid = path[1];
      if (method === "GET" && path.length === 1) {
        needClient(); const d = await service.data(id);
        const r = await d.list(resource, { where: jsonParam(url.searchParams.get("where"), "where"), orderBy: jsonParam(url.searchParams.get("orderBy"), "orderBy"), limit: url.searchParams.get("limit") ?? 1000, offset: url.searchParams.get("offset") ?? 0, client });
        return send(res, 200, r);
      }
      if (method === "GET" && path.length === 2) { needClient(); const r = await (await service.data(id)).get(resource, rid, { client }); return r ? send(res, 200, { data: r }) : fail(res, 404, "NOT_FOUND", "Enregistrement introuvable."); }
      if (method === "POST" && path.length === 1) { needClient(); const d = await write(); const b = await readJson(req); return send(res, 201, { data: await d.create(resource, b, { client }) }); }
      if (method === "PUT" && path.length === 2) { needClient(); const d = await write(); return send(res, 200, { data: await d.upsert(resource, rid, await readJson(req), { client }) }); }
      if (method === "PATCH" && path.length === 2) { needClient(); const d = await write(); return send(res, 200, { data: await d.update(resource, rid, await readJson(req), { client }) }); }
      if (method === "DELETE" && path.length === 2) { needClient(); const d = await write(); return send(res, 200, { data: await d.delete(resource, rid, { client }) }); }
      return fail(res, 405, "METHOD", "Méthode non prise en charge.");
    } catch (e) {
      if (e instanceof BackendError) return fail(res, e.status, e.code, e.message);
      if (e instanceof BerkiosDataError) return fail(res, HTTP_STATUS[e.code] ?? 500, e.code, e.message);
      log(`autobackend ${id}: ${e?.stack || e}`); return fail(res, 500, "INTERNAL", "Erreur interne.");
    }
  };
}

function openapi(id, s, data, server) {
  const paths = {};
  for (const r of data.resources()) {
    paths[`/v1/${r.resource}`] = { get: { summary: `Lister ${r.name}` }, post: { summary: `Créer ${r.name}` } };
    paths[`/v1/${r.resource}/{id}`] = { get: { summary: `Lire ${r.name}` }, put: { summary: `Créer ou remplacer (synchronisation)` }, patch: { summary: `Modifier ${r.name}` }, delete: { summary: `Supprimer ${r.name}` } };
  }
  paths["/v1/_changes"] = { get: { summary: "Changements depuis une date (synchronisation)" } }; paths["/v1/_sync"] = { post: { summary: "Lot d'opérations hors ligne" } };
  paths["/v1/_auth/login"] = { post: { summary: "Connexion d'un utilisateur" } };
  return { openapi: "3.0.3", info: { title: s.name, version: "1.0.0", description: `Backend AutoBackend BERKIOS (${id}).` }, servers: [{ url: server }], paths, "x-resources": data.resources() };
}
