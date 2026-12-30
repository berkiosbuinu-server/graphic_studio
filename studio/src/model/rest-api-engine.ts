// BERKIOS CODE v0.7.294 — moteur d'API REST (« EasyAPI »).
// Module pur (sans DOM, sans eval, sans dépendance) qui permet à un script BERKIOS CODE de DÉFINIR une API REST
// (ressources CRUD validées, routes personnalisées, clés d'API à rôles, CORS, limite de débit), de la TESTER sans réseau
// (`appeler`), d'en tirer la description OpenAPI 3.1 et d'EXPORTER un serveur Node autonome (un seul fichier, aucune dépendance).
//
// Une seule implémentation du routeur : `createApiRuntime`. L'aperçu du Studio l'appelle directement ; le serveur exporté
// embarque son code source (Function.prototype.toString), donc l'aperçu et le serveur réel se comportent à l'identique.
// `createApiRuntime` doit rester AUTONOME : aucune référence à un identifiant du module (seuls ses paramètres et les
// globales standard JSON, Object, Math, Date, URLSearchParams, Map, Number, String, Array, RegExp sont permis).
//
// Limites assumées : stockage en mémoire (JSON sur disque dans le serveur exporté), pas d'authentification des utilisateurs
// finaux (clés d'API seulement), pas de relations entre ressources, pas de transactions ni d'index (parcours linéaire).

import { systemRandomBytes } from "./random-engine.ts";

export const API_SPEC_FORMAT = "berkios-rest-api/1";
export const API_FIELD_TYPES = ["text", "number", "integer", "boolean", "date", "email"] as const;
export type ApiFieldType = (typeof API_FIELD_TYPES)[number];
export type ApiRole = "read" | "write" | "admin";
export const API_LIMITS = { resources: 50, fields: 40, routes: 200, keys: 20, seed: 100000, bulk: 1000, page: 1000, records: 1_000_000, body: 5_000_000 } as const;

export interface ApiField { name: string; type: ApiFieldType; required: boolean; unique: boolean }
export interface ApiResourceSpec { name: string; fields: ApiField[] }
export interface ApiRouteSpec { method: string; path: string; status: number; kind: "text" | "json"; body: string; public: boolean }
export interface ApiKeySpec { name: string; role: ApiRole }
export interface ApiSpec {
  format: typeof API_SPEC_FORMAT;
  name: string; version: string; basePath: string;
  resources: ApiResourceSpec[]; routes: ApiRouteSpec[];
  requireKey: boolean; keys: ApiKeySpec[]; cors: string[]; rateLimit: number;
}
export interface ApiData { nextId: Record<string, number>; items: Record<string, Array<Record<string, unknown>>> }
export interface ApiRequest { method: string; url: string; headers?: Record<string, string>; body?: string; ip?: string }
export interface ApiResponse { status: number; headers: Record<string, string>; body: string }
export interface ApiRuntimeOptions {
  data?: ApiData;
  /** Clés valides, secrets compris (jamais enregistrés dans la spécification). */
  keys?: Array<{ name: string; role: ApiRole; secret: string }>;
  now?: () => number;
  /** Compteurs de la limite de débit, partagés entre plusieurs appels de `createApiRuntime`. */
  limits?: Map<string, { bucket: number; count: number }>;
  /** Description OpenAPI servie sur `<base>/openapi.json`. */
  openapi?: unknown;
  /** Appelé après chaque modification d'un enregistrement (le serveur exporté l'écrit dans son journal). */
  onChange?: (change: ApiChange) => void;
  /** Enregistrements maximum par ressource (1 000 000 par défaut). */
  maxRecords?: number;
}
/** Modification élémentaire des données : de quoi rejouer un journal. */
export interface ApiChange { op: "set" | "delete" | "clear"; resource: string; record?: Record<string, unknown>; id?: number; nextId?: number }
export type ApiInsertResult = { ok: true; count: number; firstId: number; lastId: number } | { ok: false; status: number; index: number; message: string; details: Array<{ field: string; message: string }> };
export interface ApiRuntime {
  handle(request: ApiRequest): ApiResponse;
  /** Copie des données (enregistrements triés par id) et des compteurs d'identifiants. */
  snapshot(): ApiData;
  count(resource: string): number;
  /** Vide une ressource (ou toutes) et repart de l'id 1. */
  clear(resource?: string): void;
  /** Rejoue un changement du journal, sans le ré-émettre. */
  apply(change: ApiChange): void;
  /** Insère un lot validé de façon atomique. */
  insertMany(resource: string, rows: unknown[]): ApiInsertResult;
}

/** Erreur de définition (message en français, affiché tel quel dans le script). */
export class ApiDomainError extends Error {}
function fail(message: string): never { throw new ApiDomainError(message); }

// ───────────────────────────── Le routeur (autonome : voir l'en-tête) ─────────────────────────────
export function createApiRuntime(spec: ApiSpec, options?: ApiRuntimeOptions): ApiRuntime {
  const opts: ApiRuntimeOptions = options || {};
  const now = opts.now || (() => Date.now());
  const limits = opts.limits || new Map<string, { bucket: number; count: number }>();
  const MAX_BODY = 5000000, MAX_BULK = 1000, MAX_PAGE = 1000;
  const MAX_RECORDS = opts.maxRecords && opts.maxRecords > 0 ? opts.maxRecords : 1000000;
  const own = (o: unknown, k: string): boolean => o !== null && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
  const baseSegs = spec.basePath.split("/").filter(Boolean);
  const rank: Record<string, number> = { read: 1, write: 2, admin: 3 };
  const safeEqual = (a: string, b: string): boolean => {
    let diff = a.length ^ b.length;
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return diff === 0;
  };

  // ── Stockage : par ressource, ids croissants (jamais réutilisés) + lignes parallèles ; une ligne supprimée devient null puis est compactée.
  // Recherche d'un id par dichotomie ; index d'unicité toujours tenus ; index d'égalité construits à la première utilisation ;
  // tri sur un champ mis en cache jusqu'à la prochaine modification de la ressource.
  type Rec = Record<string, unknown>;
  interface Store {
    ids: number[]; rows: Array<Rec | null>; live: number; nextId: number;
    uniq: Record<string, Map<unknown, number>>; eq: Record<string, Map<string, Set<number>>>; sorted: Record<string, number[]>;
  }
  const stores: Record<string, Store> = Object.create(null);
  const resourceOf: Record<string, ApiResourceSpec> = Object.create(null);
  const fresh = (r: ApiResourceSpec): Store => {
    const uniq: Record<string, Map<unknown, number>> = Object.create(null);
    for (const f of r.fields) if (f.unique) uniq[f.name] = new Map();
    return { ids: [], rows: [], live: 0, nextId: 1, uniq, eq: Object.create(null), sorted: Object.create(null) };
  };
  const lowerBound = (arr: number[], value: number): number => {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const mid = (lo + hi) >>> 1; if (arr[mid] < value) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const indexOfId = (s: Store, id: number): number => { const i = lowerBound(s.ids, id); return i < s.ids.length && s.ids[i] === id && s.rows[i] !== null ? i : -1; };
  const eqKey = (v: unknown): string => String(v);
  const indexAdd = (r: ApiResourceSpec, s: Store, rec: Rec): void => {
    if (s.eq.id) { const k = eqKey(rec.id); let set = s.eq.id.get(k); if (!set) { set = new Set(); s.eq.id.set(k, set); } set.add(rec.id as number); }
    for (const f of r.fields) {
      if (f.unique && rec[f.name] !== null) s.uniq[f.name].set(rec[f.name], rec.id as number);
      const m = s.eq[f.name];
      if (m) { const k = eqKey(rec[f.name]); let set = m.get(k); if (!set) { set = new Set(); m.set(k, set); } set.add(rec.id as number); }
    }
  };
  const indexRemove = (r: ApiResourceSpec, s: Store, rec: Rec): void => {
    if (s.eq.id) { const set = s.eq.id.get(eqKey(rec.id)); if (set) { set.delete(rec.id as number); if (!set.size) s.eq.id.delete(eqKey(rec.id)); } }
    for (const f of r.fields) {
      if (f.unique && rec[f.name] !== null) s.uniq[f.name].delete(rec[f.name]);
      const m = s.eq[f.name];
      if (m) { const k = eqKey(rec[f.name]); const set = m.get(k); if (set) { set.delete(rec.id as number); if (!set.size) m.delete(k); } }
    }
  };
  const equalityIndex = (r: ApiResourceSpec, s: Store, field: string): Map<string, Set<number>> => {
    let m = s.eq[field];
    if (!m) {
      m = new Map();
      for (let i = 0; i < s.ids.length; i++) {
        const row = s.rows[i];
        if (row === null) continue;
        const k = eqKey(field === "id" ? row.id : row[field]);
        let set = m.get(k); if (!set) { set = new Set(); m.set(k, set); } set.add(s.ids[i]);
      }
      s.eq[field] = m;
    }
    void r;
    return m;
  };
  const touched = (s: Store): void => { s.sorted = Object.create(null); };
  const insertRow = (r: ApiResourceSpec, s: Store, rec: Rec): void => {
    const id = rec.id as number;
    if (!s.ids.length || id > s.ids[s.ids.length - 1]) { s.ids.push(id); s.rows.push(rec); }
    else { const i = lowerBound(s.ids, id); if (s.ids[i] === id) { if (s.rows[i]) indexRemove(r, s, s.rows[i] as Rec); else s.live--; s.rows[i] = rec; } else { s.ids.splice(i, 0, id); s.rows.splice(i, 0, rec); } }
    s.live++; indexAdd(r, s, rec);
    if (id >= s.nextId) s.nextId = id + 1;
    touched(s);
  };
  const replaceRow = (r: ApiResourceSpec, s: Store, index: number, rec: Rec): void => { indexRemove(r, s, s.rows[index] as Rec); s.rows[index] = rec; indexAdd(r, s, rec); touched(s); };
  const removeRow = (r: ApiResourceSpec, s: Store, index: number): void => {
    indexRemove(r, s, s.rows[index] as Rec); s.rows[index] = null; s.live--; touched(s);
    if (s.ids.length > 1024 && s.live * 2 < s.ids.length) { // compactage : les index travaillent sur des ids, ils restent valables
      const ids: number[] = [], rows: Array<Rec | null> = [];
      for (let i = 0; i < s.ids.length; i++) if (s.rows[i] !== null) { ids.push(s.ids[i]); rows.push(s.rows[i]); }
      s.ids = ids; s.rows = rows;
    }
  };
  for (const r of spec.resources) {
    resourceOf[r.name] = r; const s = (stores[r.name] = fresh(r));
    const given = opts.data && opts.data.items && Array.isArray(opts.data.items[r.name]) ? opts.data.items[r.name] : [];
    const sortedGiven = given.filter((x) => x && Number.isSafeInteger(x.id) && (x.id as number) > 0).sort((a, b) => (a.id as number) - (b.id as number));
    for (const rec of sortedGiven) insertRow(r, s, { ...rec });
    const wanted = opts.data && opts.data.nextId ? Number(opts.data.nextId[r.name]) : 0;
    if (Number.isSafeInteger(wanted) && wanted > s.nextId) s.nextId = wanted;
  }

  // Table de routage : les routes personnalisées passent avant les routes des ressources.
  interface Compiled { method: string; segs: string[]; op: string; route?: ApiRouteSpec; resource?: ApiResourceSpec }
  const table: Compiled[] = [];
  for (const route of spec.routes) table.push({ method: route.method, segs: route.path.split("/").filter(Boolean), op: "route", route });
  for (const resource of spec.resources) {
    table.push({ method: "GET", segs: [resource.name], op: "list", resource });
    table.push({ method: "POST", segs: [resource.name], op: "create", resource });
    table.push({ method: "POST", segs: [resource.name, "bulk"], op: "bulk", resource });
    table.push({ method: "GET", segs: [resource.name, ":id"], op: "get", resource });
    table.push({ method: "PUT", segs: [resource.name, ":id"], op: "put", resource });
    table.push({ method: "PATCH", segs: [resource.name, ":id"], op: "patch", resource });
    table.push({ method: "DELETE", segs: [resource.name, ":id"], op: "delete", resource });
  }

  const json = (status: number, payload: unknown, extra?: Record<string, string>): ApiResponse => ({
    status, headers: { "content-type": "application/json; charset=utf-8", ...(extra || {}) }, body: status === 204 ? "" : JSON.stringify(payload),
  });
  const problem = (status: number, error: string, message: string, extra?: Record<string, string>, details?: unknown): ApiResponse =>
    json(status, details === undefined ? { error, message } : { error, message, details }, extra);

  const checkType = (field: ApiField, value: unknown): string | null => {
    switch (field.type) {
      case "text": return typeof value === "string" ? (value.length > 10000 ? "Texte trop long (10 000 caractères au plus)." : null) : "Un texte est attendu.";
      case "number": return typeof value === "number" && Number.isFinite(value) ? null : "Un nombre est attendu.";
      case "integer": return typeof value === "number" && Number.isSafeInteger(value) ? null : "Un nombre entier est attendu.";
      case "boolean": return typeof value === "boolean" ? null : "Un booléen (true ou false) est attendu.";
      case "date": {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Une date AAAA-MM-JJ est attendue.";
        const d = new Date(value + "T00:00:00Z");
        return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? "Date inexistante." : null;
      }
      default: return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : "Une adresse e-mail valide est attendue.";
    }
  };

  /** Valide `input` pour la ressource. `base` = enregistrement existant (PATCH). `batch` = valeurs uniques déjà prises dans le lot en cours. */
  const validate = (resource: ApiResourceSpec, input: Rec, mode: "create" | "put" | "patch", base: Rec | null, selfId: number | null, batch?: Record<string, Set<unknown>>) => {
    const s = stores[resource.name];
    const errors: Array<{ field: string; message: string }> = [];
    const known: Record<string, ApiField> = Object.create(null);
    for (const f of resource.fields) known[f.name] = f;
    for (const key of Object.keys(input)) {
      if (key === "id") {
        if (mode === "create") errors.push({ field: "id", message: "L'identifiant est attribué par le serveur." });
        else if (input.id !== selfId) errors.push({ field: "id", message: "L'identifiant n'est pas modifiable." });
      } else if (!known[key]) errors.push({ field: key, message: "Champ inconnu." });
    }
    const record: Rec = Object.create(null);
    if (selfId !== null) record.id = selfId;
    for (const f of resource.fields) {
      const supplied = own(input, f.name);
      const value: unknown = supplied ? input[f.name] : (mode === "patch" && base ? base[f.name] : undefined);
      if (value === undefined || value === null || value === "") {
        if (f.required) { errors.push({ field: f.name, message: "Champ obligatoire." }); continue; }
        record[f.name] = null; continue;
      }
      const problemText = checkType(f, value);
      if (problemText) { errors.push({ field: f.name, message: problemText }); continue; }
      record[f.name] = value;
    }
    const conflicts: Array<{ field: string; message: string }> = [];
    if (!errors.length) {
      for (const f of resource.fields) {
        if (!f.unique || record[f.name] === null) continue;
        const holder = s.uniq[f.name].get(record[f.name]);
        if ((holder !== undefined && holder !== selfId) || (batch && batch[f.name].has(record[f.name]))) conflicts.push({ field: f.name, message: "Cette valeur existe déjà." });
      }
    }
    return { errors, conflicts, record };
  };

  const interpolate = (text: string, scope: { params: Record<string, string>; query: Record<string, string>; body: unknown; method: string; path: string }): string =>
    text.replace(/\{([A-Za-z_][A-Za-z0-9_.]*)\}/g, (_whole: string, name: string) => {
      const parts = name.split(".");
      let node: unknown;
      if (parts[0] === "query") node = scope.query;
      else if (parts[0] === "body") node = scope.body;
      else if (parts[0] === "method") return scope.method;
      else if (parts[0] === "path") return scope.path;
      else if (parts[0] === "date") return new Date(now()).toISOString();
      else { node = scope.params; parts.unshift("params"); }
      for (let i = 1; i < parts.length; i++) {
        if (node === null || typeof node !== "object" || !own(node, parts[i])) return "";
        node = (node as Rec)[parts[i]];
      }
      if (node === undefined || node === null) return "";
      return typeof node === "object" ? JSON.stringify(node) : String(node);
    });
  const interpolateJson = (node: unknown, scope: Parameters<typeof interpolate>[1]): unknown => {
    if (typeof node === "string") return interpolate(node, scope);
    if (Array.isArray(node)) return node.map((x) => interpolateJson(x, scope));
    if (node && typeof node === "object") {
      const out: Rec = {};
      for (const k of Object.keys(node)) out[k] = interpolateJson((node as Rec)[k], scope);
      return out;
    }
    return node;
  };

  const emit = (change: ApiChange): void => { if (opts.onChange) opts.onChange(change); };

  /** Insère un lot de façon atomique (tout ou rien). */
  const insertMany = (resourceName: string, rows: unknown[]): { ok: true; count: number; firstId: number; lastId: number } | { ok: false; status: number; index: number; message: string; details: Array<{ field: string; message: string }> } => {
    const resource = resourceOf[resourceName], s = stores[resourceName];
    if (s.live + rows.length > MAX_RECORDS) return { ok: false, status: 507, index: -1, message: "Nombre maximal d'enregistrements atteint.", details: [] };
    const batch: Record<string, Set<unknown>> = Object.create(null);
    for (const f of resource.fields) if (f.unique) batch[f.name] = new Set();
    const prepared: Rec[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row === null || typeof row !== "object" || Array.isArray(row)) return { ok: false, status: 422, index: i, message: "Chaque élément doit être un objet JSON.", details: [] };
      const v = validate(resource, row as Rec, "create", null, null, batch);
      if (v.errors.length) return { ok: false, status: 422, index: i, message: "Données invalides.", details: v.errors };
      if (v.conflicts.length) return { ok: false, status: 409, index: i, message: "Une valeur unique existe déjà.", details: v.conflicts };
      for (const f of resource.fields) if (f.unique && v.record[f.name] !== null) batch[f.name].add(v.record[f.name]);
      prepared.push(v.record);
    }
    const firstId = s.nextId;
    for (const record of prepared) {
      const rec: Rec = { id: s.nextId++, ...record };
      insertRow(resource, s, rec);
      emit({ op: "set", resource: resourceName, record: rec, nextId: s.nextId });
    }
    return { ok: true, count: prepared.length, firstId, lastId: s.nextId - 1 };
  };

  const handle = (req: ApiRequest): ApiResponse => {
    const method = String(req.method || "GET").toUpperCase();
    const hin: Record<string, string> = {};
    for (const k of Object.keys(req.headers || {})) hin[k.toLowerCase()] = String((req.headers as Record<string, string>)[k]);
    const base: Record<string, string> = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
    const origin = hin.origin;
    const wildcard = spec.cors.indexOf("*") >= 0;
    if (origin && (wildcard || spec.cors.indexOf(origin) >= 0)) {
      base["access-control-allow-origin"] = wildcard ? "*" : origin;
      if (!wildcard) base.vary = "Origin";
      base["access-control-expose-headers"] = "Location, Retry-After";
    }
    const done = (r: ApiResponse): ApiResponse => ({ status: r.status, headers: { ...base, ...r.headers }, body: method === "HEAD" ? "" : r.body });

    if (spec.rateLimit > 0) {
      const bucket = Math.floor(now() / 60000), id = String(req.ip || "local");
      let entry = limits.get(id);
      if (!entry || entry.bucket !== bucket) {
        entry = { bucket, count: 0 }; limits.set(id, entry);
        if (limits.size > 10000) limits.forEach((v, k) => { if (v.bucket !== bucket) limits.delete(k); });
      }
      entry.count++;
      if (entry.count > spec.rateLimit) return done(problem(429, "rate_limited", "Trop de requêtes : réessayez dans un instant.", { "retry-after": String(60 - Math.floor((now() % 60000) / 1000)) }));
    }
    if (method === "OPTIONS") {
      const preflight: Record<string, string> = {};
      if (base["access-control-allow-origin"]) {
        preflight["access-control-allow-methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
        preflight["access-control-allow-headers"] = "Content-Type, Authorization, X-API-Key";
        preflight["access-control-max-age"] = "600";
      }
      return done({ status: 204, headers: preflight, body: "" });
    }

    const url = String(req.url || "/");
    const qi = url.indexOf("?");
    const rawPath = qi >= 0 ? url.slice(0, qi) : url;
    if (rawPath.charAt(0) !== "/") return done(problem(400, "bad_request", "Chemin invalide."));
    const rawSegs = rawPath.split("/").slice(1);
    if (rawSegs.length > 1 && rawSegs[rawSegs.length - 1] === "") rawSegs.pop();
    const segs: string[] = [];
    try { for (const s of rawSegs) segs.push(decodeURIComponent(s)); } catch (_e) { return done(problem(400, "bad_request", "Chemin mal encodé.")); }
    const query: Record<string, string> = Object.create(null);
    new URLSearchParams(qi >= 0 ? url.slice(qi + 1) : "").forEach((v, k) => { if (!(k in query)) query[k] = v; });
    const path = "/" + segs.join("/");

    for (let i = 0; i < baseSegs.length; i++) if (segs[i] !== baseSegs[i]) return done(problem(404, "not_found", "Ressource introuvable."));
    const rest = segs.slice(baseSegs.length);
    const isGet = method === "GET" || method === "HEAD";
    const effective = method === "HEAD" ? "GET" : method;

    // Points publics (jamais protégés par une clé).
    if (isGet && rest.length === 1 && rest[0] === "health") return done(json(200, { status: "ok", name: spec.name, version: spec.version }));
    if (isGet && rest.length === 1 && rest[0] === "openapi.json" && opts.openapi) return done(json(200, opts.openapi));

    // Recherche de la route.
    let matched: Compiled | null = null, params: Record<string, string> = {};
    const allowed: string[] = [];
    for (const c of table) {
      if (c.segs.length !== rest.length) continue;
      const p: Record<string, string> = Object.create(null);
      let ok = true;
      for (let i = 0; i < c.segs.length; i++) {
        if (c.segs[i].charAt(0) === ":") p[c.segs[i].slice(1)] = rest[i];
        else if (c.segs[i] !== rest[i]) { ok = false; break; }
      }
      if (!ok) continue;
      if (allowed.indexOf(c.method) < 0) allowed.push(c.method);
      if (!matched && c.method === effective) { matched = c; params = p; }
    }

    // Authentification : toute requête non publique exige une clé, y compris vers une route inconnue (pas de sondage des routes).
    if (spec.requireKey && !(matched && matched.route && matched.route.public)) {
      let presented = hin["x-api-key"] || "";
      const auth = hin.authorization || "";
      if (!presented && /^Bearer\s+/i.test(auth)) presented = auth.replace(/^Bearer\s+/i, "").trim();
      let found: { role: string } | null = null;
      if (presented) for (const k of opts.keys || []) if (safeEqual(presented, k.secret) && !found) found = k;
      if (!found) return done(problem(401, "unauthorized", "Clé d'API manquante ou invalide.", { "www-authenticate": 'ApiKey realm="api"' }));
      if (rank[found.role] < (isGet ? 1 : 2)) return done(problem(403, "forbidden", "Cette clé n'a pas le droit d'effectuer cette opération."));
    }
    if (!matched) {
      if (allowed.length) return done(problem(405, "method_not_allowed", "Méthode non autorisée pour ce chemin.", { allow: allowed.join(", ") }));
      return done(problem(404, "not_found", "Ressource introuvable."));
    }

    // Corps JSON.
    let body: unknown = undefined;
    const raw = typeof req.body === "string" ? req.body : "";
    if (effective === "POST" || effective === "PUT" || effective === "PATCH") {
      if (raw.length > MAX_BODY) return done(problem(413, "payload_too_large", "Corps de requête trop volumineux (5 Mo au plus)."));
      if (raw.trim() !== "") { try { body = JSON.parse(raw); } catch (_e) { if (matched.op !== "route") return done(problem(400, "invalid_json", "Le corps n'est pas un JSON valide.")); } }
      const listBody = matched.op === "bulk" && Array.isArray(body);
      if (matched.op !== "route" && !listBody && (body === null || typeof body !== "object" || Array.isArray(body))) return done(problem(400, "invalid_body", "Le corps doit être un objet JSON."));
    }

    if (matched.op === "route") {
      const route = matched.route as ApiRouteSpec;
      const scope = { params, query, body, method: effective, path };
      if (route.kind === "json") return done(json(route.status, interpolateJson(JSON.parse(route.body), scope)));
      return done({ status: route.status, headers: { "content-type": "text/plain; charset=utf-8" }, body: route.status === 204 ? "" : interpolate(route.body, scope) });
    }

    const resource = matched.resource as ApiResourceSpec;
    const store = stores[resource.name];
    if (matched.op === "list") {
      const reserved = ["limit", "offset", "sort", "q", "after"];
      const fieldOf: Record<string, ApiField> = Object.create(null);
      for (const f of resource.fields) fieldOf[f.name] = f;
      const filters: Array<[string, string]> = [];
      for (const k of Object.keys(query)) {
        if (reserved.indexOf(k) >= 0) continue;
        if (!fieldOf[k] && k !== "id") return done(problem(400, "unknown_filter", "Filtre inconnu : « " + k + " »."));
        filters.push([k, query[k]]);
      }
      const limit = query.limit === undefined ? 50 : Number(query.limit), offset = query.offset === undefined ? 0 : Number(query.offset);
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) return done(problem(400, "bad_request", "limit doit être un entier de 1 à " + MAX_PAGE + "."));
      if (!Number.isInteger(offset) || offset < 0) return done(problem(400, "bad_request", "offset doit être un entier positif ou nul."));
      let sortField = "id", dir = 1;
      if (query.sort) {
        dir = query.sort.charAt(0) === "-" ? -1 : 1;
        sortField = query.sort.replace(/^[-+]/, "");
        if (!fieldOf[sortField] && sortField !== "id") return done(problem(400, "bad_request", "Tri impossible : champ « " + sortField + " » inconnu."));
      }
      const after = query.after === undefined ? 0 : Number(query.after);
      if (query.after !== undefined) {
        if (!Number.isInteger(after) || after < 0) return done(problem(400, "bad_request", "after doit être un entier positif ou nul (dernier id déjà reçu)."));
        if (sortField !== "id" || dir !== 1 || offset !== 0) return done(problem(400, "bad_request", "after se combine seulement avec le tri par id croissant et sans offset."));
      }
      const needle = query.q ? query.q.toLowerCase() : "";
      const matches = (row: Rec): boolean => {
        for (const f of filters) if (String(row[f[0]]) !== f[1]) return false;
        if (needle && !resource.fields.some((f) => (f.type === "text" || f.type === "email") && typeof row[f.name] === "string" && (row[f.name] as string).toLowerCase().indexOf(needle) >= 0)) return false;
        return true;
      };
      // Séquence d'ids à parcourir : le plus petit index d'égalité s'il y a des filtres, sinon l'ordre de stockage.
      let seq: number[] | null = null;
      if (filters.length) {
        let best: Set<number> | null = null;
        for (const f of filters) {
          const set = equalityIndex(resource, store, f[0]).get(f[1]);
          if (!set) { best = new Set(); break; }
          if (!best || set.size < best.size) best = set;
        }
        seq = Array.from(best as Set<number>).sort((a, b) => a - b);
      }
      if (sortField !== "id") {
        let order = store.sorted[sortField];
        if (!order) {
          const live: Array<[number, unknown]> = [];
          for (let i = 0; i < store.ids.length; i++) { const row = store.rows[i]; if (row !== null) live.push([store.ids[i], row[sortField]]); }
          live.sort((a, b) => {
            if (a[1] === b[1]) return a[0] - b[0];
            if (a[1] === null) return 1;
            if (b[1] === null) return -1;
            return (a[1] as string | number) < (b[1] as string | number) ? -1 : 1;
          });
          order = store.sorted[sortField] = live.map((x) => x[0]);
        }
        if (seq) { const allowedIds = new Set(seq); seq = order.filter((id) => allowedIds.has(id)); } else seq = order;
        // Les valeurs nulles restent en fin de liste dans les deux sens.
        if (dir < 0) { const nulls: number[] = [], values: number[] = []; for (const id of seq) { const row = store.rows[indexOfId(store, id)] as Rec; (row[sortField] === null ? nulls : values).push(id); } seq = values.reverse().concat(nulls); }
      }
      const n = seq ? seq.length : store.ids.length;
      const plain = !filters.length && !needle;
      let start = 0;
      if (after > 0) start = seq ? lowerBound(seq, after + 1) : lowerBound(store.ids, after + 1);
      const page: Rec[] = [];
      let seen = 0, total = plain ? store.live : 0;
      const forward = sortField !== "id" || dir > 0;
      for (let k = 0; k < n - start; k++) {
        const pos = forward ? start + k : n - 1 - k;
        let row: Rec | null;
        if (seq) { const i = indexOfId(store, seq[pos]); row = i < 0 ? null : store.rows[i]; } else row = store.rows[pos];
        if (row === null || !matches(row)) continue;
        if (!plain) total++;
        if (seen >= offset && page.length < limit) page.push(row);
        seen++;
        if (plain && page.length >= limit) break;
      }
      const next = page.length === limit && page.length ? { next_after: page[page.length - 1].id } : {};
      return done(json(200, { data: page, total, limit, offset, ...next }));
    }
    if (matched.op === "create") {
      const r = insertMany(resource.name, [body]);
      if (!r.ok) return done(problem(r.status, r.status === 422 ? "validation_failed" : r.status === 409 ? "conflict" : "storage_full", r.message, undefined, r.status === 507 ? undefined : r.details));
      return done(json(201, store.rows[indexOfId(store, r.firstId)], { location: "/" + baseSegs.concat([resource.name, String(r.firstId)]).join("/") }));
    }
    if (matched.op === "bulk") {
      const rows = Array.isArray(body) ? body : (body as Rec).data;
      if (!Array.isArray(rows)) return done(problem(400, "invalid_body", "Attendu : un tableau JSON ou { \"data\": [...] }."));
      if (rows.length < 1 || rows.length > MAX_BULK) return done(problem(400, "bad_request", "Un lot contient de 1 à " + MAX_BULK + " enregistrements."));
      const r = insertMany(resource.name, rows);
      if (!r.ok) return done(problem(r.status, r.status === 422 ? "validation_failed" : r.status === 409 ? "conflict" : "storage_full", (r.index >= 0 ? "Enregistrement " + (r.index + 1) + " refusé : " : "") + r.message, undefined, r.status === 507 ? undefined : r.details.map((d) => ({ index: r.index, field: d.field, message: d.message }))));
      return done(json(201, { created: r.count, firstId: r.firstId, lastId: r.lastId }));
    }
    const rawId = params.id;
    const index = /^[1-9][0-9]{0,14}$/.test(rawId) ? indexOfId(store, Number(rawId)) : -1;
    if (index < 0) return done(problem(404, "not_found", "Enregistrement introuvable."));
    if (matched.op === "get") return done(json(200, store.rows[index]));
    const id = Number(rawId);
    if (matched.op === "delete") { removeRow(resource, store, index); emit({ op: "delete", resource: resource.name, id }); return done(json(204, null)); }
    const v = validate(resource, body as Rec, matched.op === "put" ? "put" : "patch", store.rows[index], id);
    if (v.errors.length) return done(problem(422, "validation_failed", "Données invalides.", undefined, v.errors));
    if (v.conflicts.length) return done(problem(409, "conflict", "Une valeur unique existe déjà.", undefined, v.conflicts));
    const updated: Rec = { ...v.record };
    replaceRow(resource, store, index, updated);
    emit({ op: "set", resource: resource.name, record: updated, nextId: store.nextId });
    return done(json(200, updated));
  };

  const snapshot = (): ApiData => {
    const data: ApiData = { nextId: {}, items: {} };
    for (const r of spec.resources) {
      const s = stores[r.name];
      data.nextId[r.name] = s.nextId;
      data.items[r.name] = s.rows.filter((x): x is Rec => x !== null);
    }
    return data;
  };
  const count = (name: string): number => (stores[name] ? stores[name].live : 0);
  const clear = (name?: string): void => {
    for (const r of spec.resources) if (!name || r.name === name) { stores[r.name] = fresh(r); emit({ op: "clear", resource: r.name, nextId: 1 }); }
  };
  /** Rejoue un changement du journal (sans le ré-émettre). */
  const apply = (change: ApiChange): void => {
    const r = resourceOf[change.resource];
    if (!r) return;
    const s = stores[change.resource];
    if (change.op === "clear") { stores[change.resource] = fresh(r); return; }
    if (change.op === "delete") { const i = indexOfId(s, Number(change.id)); if (i >= 0) removeRow(r, s, i); return; }
    if (change.op === "set" && change.record && Number.isSafeInteger(change.record.id) && (change.record.id as number) > 0) {
      const i = indexOfId(s, change.record.id as number);
      if (i >= 0) replaceRow(r, s, i, { ...change.record }); else insertRow(r, s, { ...change.record });
      if (Number.isSafeInteger(change.nextId) && (change.nextId as number) > s.nextId) s.nextId = change.nextId as number;
    }
  };
  return { handle, snapshot, count, clear, apply, insertMany: (name: string, rows: unknown[]) => insertMany(name, rows) };
}

// ───────────────────────────── Définition et validation de la spécification ─────────────────────────────
const FIELD_TYPE_ALIASES: Record<string, ApiFieldType> = {
  texte: "text", text: "text", string: "text", chaine: "text", "chaîne": "text", txt: "text",
  nombre: "number", number: "number", decimal: "number", "décimal": "number", reel: "number", "réel": "number", float: "number",
  entier: "integer", integer: "integer", int: "integer",
  booleen: "boolean", "booléen": "boolean", boolean: "boolean", bool: "boolean",
  date: "date", email: "email", courriel: "email", mail: "email",
};
const RESERVED_NAMES = new Set(["__proto__", "constructor", "prototype", "id"]);
const FIELD_NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const RESOURCE_NAME_RE = /^[a-z][a-z0-9-]{0,39}$/;
const ROUTE_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/** « titre:texte*, prix:nombre, sku:texte*! » → champs (`*` obligatoire, `!` unique). */
export function parseFieldsSpec(text: string): ApiField[] {
  const fields: ApiField[] = [];
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) fail("Aucun champ : écrivez par exemple « titre:texte*, prix:nombre ».");
  for (const part of parts) {
    const m = /^([^:*!\s]+)(?::\s*([^*!\s]+))?\s*([*!]*)$/.exec(part);
    if (!m) return fail(`Champ invalide : « ${part} ». Format : nom:type avec * (obligatoire) et ! (unique).`);
    const name = m[1];
    if (!FIELD_NAME_RE.test(name)) fail(`Nom de champ invalide : « ${name} » (lettres sans accent, chiffres et _ ; 40 caractères au plus).`);
    if (RESERVED_NAMES.has(name)) fail(`Nom de champ réservé : « ${name} ».`);
    if (fields.some((f) => f.name === name)) fail(`Champ en double : « ${name} ».`);
    const type = FIELD_TYPE_ALIASES[(m[2] ?? "texte").toLocaleLowerCase()];
    if (!type) fail(`Type inconnu : « ${m[2]} ». Types : texte, nombre, entier, booleen, date, email.`);
    fields.push({ name, type, required: m[3].includes("*"), unique: m[3].includes("!") });
  }
  if (fields.length > API_LIMITS.fields) fail(`Trop de champs (${API_LIMITS.fields} au plus).`);
  return fields;
}

const stripAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Nom de ressource → identifiant d'URL (minuscules, sans accent, tirets). */
export function resourceSlug(name: string): string {
  const slug = stripAccents(name.trim().toLocaleLowerCase()).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!RESOURCE_NAME_RE.test(slug)) fail(`Nom de ressource invalide : « ${name} » (lettres, chiffres et tirets ; 40 caractères au plus).`);
  return slug;
}

export function normalizeBasePath(raw: string): string {
  const p = ("/" + raw.trim()).replace(/\/+/g, "/").replace(/\/$/, "");
  if (p === "") return "";
  if (p.length > 60 || !/^(\/[a-z0-9][a-z0-9._~-]*)+$/i.test(p)) fail(`Préfixe invalide : « ${raw} » (ex. /api ou /api/v1).`);
  return p;
}

/** Chemin de route : `/a/:param/b`, segments `[A-Za-z0-9._~-]`, paramètres `:nom`. */
export function normalizeRoutePath(raw: string): string {
  const p = raw.trim();
  if (!p.startsWith("/")) fail(`Le chemin doit commencer par « / » : « ${raw} ».`);
  if (p.includes("//")) fail(`Segment vide dans le chemin : « ${raw} ».`);
  const segs = p.split("/").filter(Boolean);
  if (!segs.length) fail("Le chemin « / » seul n'est pas disponible : choisissez par exemple /bonjour.");
  if (segs.length > 8 || p.length > 120) fail("Chemin trop long (8 segments, 120 caractères).");
  const seen = new Set<string>();
  for (const s of segs) {
    if (s.startsWith(":")) {
      if (!/^:[A-Za-z_][A-Za-z0-9_]{0,29}$/.test(s)) fail(`Paramètre invalide : « ${s} ».`);
      if (seen.has(s)) fail(`Paramètre en double : « ${s} ».`);
      seen.add(s);
    } else if (!/^[A-Za-z0-9._~-]+$/.test(s) || s === "." || s === "..") fail(`Segment de chemin invalide : « ${s} ».`);
  }
  return "/" + segs.join("/");
}
const shapeOf = (path: string) => path.split("/").map((s) => (s.startsWith(":") ? ":" : s)).join("/");

function assertNoConflict(spec: ApiSpec, method: string, path: string): void {
  const shape = shapeOf(path);
  if (spec.routes.some((r) => r.method === method && shapeOf(r.path) === shape)) fail(`La route ${method} ${path} existe déjà.`);
  for (const r of spec.resources) {
    const clash = ((method === "GET" || method === "POST") && shape === `/${r.name}`) || (["GET", "PUT", "PATCH", "DELETE"].includes(method) && shape === `/${r.name}/:`) || (method === "POST" && shape === `/${r.name}/bulk`);
    if (clash) fail(`${method} ${path} est déjà fourni par la ressource « ${r.name} ».`);
  }
  if (method === "GET" && (shape === "/health" || shape === "/openapi.json")) fail(`${path} est réservé par le moteur.`);
}

export function emptyApiSpec(name = "Mon API", basePath = "/api", version = "1.0.0"): ApiSpec {
  return { format: API_SPEC_FORMAT, name, version, basePath, resources: [], routes: [], requireKey: false, keys: [], cors: [], rateLimit: 0 };
}

/** Valide un contenu inconnu (import) et retourne une spécification normalisée. Lève ApiDomainError. */
export function validateApiSpec(raw: unknown): ApiSpec {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail("La spécification doit être un objet JSON.");
  const o = raw as Record<string, unknown>;
  if (o.format !== API_SPEC_FORMAT) fail(`Format attendu : « ${API_SPEC_FORMAT} ».`);
  const name = typeof o.name === "string" ? o.name.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80) : "";
  if (!name) fail("Nom d'API manquant.");
  const version = typeof o.version === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(o.version) ? o.version : fail("Version invalide (forme 1.2.3).");
  const spec = emptyApiSpec(name, normalizeBasePath(typeof o.basePath === "string" ? o.basePath : ""), version);
  const list = (v: unknown, max: number, what: string): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) return fail(`« ${what} » doit être une liste.`);
    if (v.length > max) fail(`Trop d'éléments dans « ${what} » (${max} au plus).`);
    return v;
  };
  for (const item of list(o.resources, API_LIMITS.resources, "resources")) {
    const r = (item ?? {}) as Record<string, unknown>;
    if (typeof r.name !== "string" || !Array.isArray(r.fields)) fail("Ressource invalide.");
    const rname = resourceSlug(String(r.name));
    if (spec.resources.some((x) => x.name === rname)) fail(`Ressource en double : « ${rname} ».`);
    if (rname === "health") fail("« health » est réservé par le moteur.");
    const fieldTexts = (r.fields as unknown[]).map((raw) => {
      const f = (raw ?? {}) as Record<string, unknown>;
      if (typeof f.name !== "string" || typeof f.type !== "string" || !(API_FIELD_TYPES as readonly string[]).includes(f.type)) return fail(`Champ invalide dans « ${rname} ».`);
      return `${f.name}:${f.type}${f.required === true ? "*" : ""}${f.unique === true ? "!" : ""}`;
    });
    spec.resources.push({ name: rname, fields: parseFieldsSpec(fieldTexts.join(",")) });
  }
  for (const item of list(o.routes, API_LIMITS.routes, "routes")) {
    const r = (item ?? {}) as Record<string, unknown>;
    if (typeof r.method !== "string" || typeof r.path !== "string" || typeof r.body !== "string") fail("Route invalide.");
    spec.routes.push(makeRoute(spec, String(r.method), String(r.path), String(r.body), Number(r.status ?? 200), r.public === true, r.kind === "json" ? "json" : r.kind === "text" ? "text" : undefined));
  }
  spec.requireKey = o.requireKey === true;
  for (const item of list(o.keys, API_LIMITS.keys, "keys")) {
    const k = (item ?? {}) as Record<string, unknown>;
    if (typeof k.name !== "string" || !["read", "write", "admin"].includes(String(k.role))) fail("Clé invalide.");
    spec.keys.push(makeKey(spec, String(k.name), k.role as ApiRole));
  }
  spec.cors = normalizeCors(Array.isArray(o.cors) ? (o.cors as unknown[]).join(",") : "");
  spec.rateLimit = normalizeRateLimit(typeof o.rateLimit === "number" ? o.rateLimit : 0);
  return spec;
}

export function normalizeCors(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    if (part === "*") { out.push("*"); continue; }
    let u: URL;
    try { u = new URL(part); } catch { return fail(`Origine invalide : « ${part} » (ex. https://monsite.com).`); }
    if (!/^https?:$/.test(u.protocol) || u.origin !== part.replace(/\/$/, "")) fail(`Origine invalide : « ${part} » (schéma, hôte et port seulement).`);
    out.push(u.origin);
  }
  if (out.length > 20) fail("Trop d'origines (20 au plus).");
  return [...new Set(out)];
}

export function normalizeRateLimit(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 100000) fail("La limite doit être un entier de 0 (aucune) à 100 000 requêtes par minute.");
  return n;
}

function makeKey(spec: ApiSpec, name: string, role: ApiRole): ApiKeySpec {
  const n = stripAccents(name.trim()).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  if (!n) fail("Nom de clé invalide (lettres, chiffres, - et _).");
  if (spec.keys.some((k) => k.name === n)) fail(`La clé « ${n} » existe déjà.`);
  if (spec.keys.length >= API_LIMITS.keys) fail(`Trop de clés (${API_LIMITS.keys} au plus).`);
  return { name: n, role };
}

function makeRoute(spec: ApiSpec, methodRaw: string, pathRaw: string, bodyRaw: string, statusRaw: number | string, isPublic: boolean, forced?: "text" | "json"): ApiRouteSpec {
  const method = methodRaw.trim().toUpperCase();
  if (!ROUTE_METHODS.includes(method)) fail(`Méthode inconnue : « ${methodRaw} » (${ROUTE_METHODS.join(", ")}).`);
  const path = normalizeRoutePath(pathRaw);
  const status = Number(statusRaw);
  if (!Number.isInteger(status) || status < 200 || status > 599) fail("Le statut HTTP doit être compris entre 200 et 599.");
  if (spec.routes.length >= API_LIMITS.routes) fail(`Trop de routes (${API_LIMITS.routes} au plus).`);
  if (bodyRaw.length > 20000) fail("Réponse trop longue (20 000 caractères au plus).");
  assertNoConflict(spec, method, path);
  const trimmed = bodyRaw.trim();
  let kind: "text" | "json" = forced ?? (/^[{[]/.test(trimmed) ? "json" : "text");
  let body = bodyRaw;
  if (kind === "json") {
    try { body = JSON.stringify(JSON.parse(trimmed)); } catch { return fail("La réponse JSON est invalide : vérifiez les guillemets et les virgules."); }
  } else kind = "text";
  if (status === 204) body = "";
  return { method, path, status, kind, body, public: isPublic };
}

// ───────────────────────────── État de l'API en cours de définition (session du Studio) ─────────────────────────────
export class ApiBuilder {
  spec: ApiSpec = emptyApiSpec();
  private store: ApiData = { nextId: {}, items: {} };
  private live: ApiRuntime | null = null;
  private secrets = new Map<string, string>();
  private limits = new Map<string, { bucket: number; count: number }>();
  lastStatus = 0;
  lastHeaders: Record<string, string> = {};
  /** Serveur distant : si défini, `api-appeler` envoie la requête à ce serveur au lieu d'appeler le routeur local. */
  baseUrl = "";
  /** Génération du secret d'une clé (injectable pour les tests). */
  randomSecret: () => string = () => Array.from(systemRandomBytes(24), (b) => b.toString(16).padStart(2, "0")).join("");

  /** Les données d'essai vivent dans le routeur ; toute modification de la définition les reprend dans un nouveau routeur. */
  private rt(): ApiRuntime {
    if (!this.live) {
      this.live = createApiRuntime(this.spec, {
        data: this.store, limits: this.limits, openapi: buildOpenApi(this.spec),
        keys: this.spec.keys.map((k) => ({ name: k.name, role: k.role, secret: this.secrets.get(k.name) ?? "" })).filter((k) => k.secret),
      });
    }
    return this.live;
  }
  private changed(): void { if (this.live) { this.store = this.live.snapshot(); this.live = null; } }
  /** Données d'essai (copie), enregistrements triés par id. */
  get data(): ApiData { return this.live ? this.live.snapshot() : this.store; }

  create(name: string, basePath = "/api", version = "1.0.0"): void {
    const clean = name.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80);
    if (!clean) fail("Donnez un nom à l'API.");
    if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)) fail("Version invalide (forme 1.2.3).");
    this.spec = emptyApiSpec(clean, normalizeBasePath(basePath), version);
    this.store = { nextId: {}, items: {} }; this.live = null; this.secrets.clear(); this.limits.clear(); this.lastStatus = 0; this.lastHeaders = {};
  }
  addResource(name: string, fieldsText: string): ApiResourceSpec {
    const rname = resourceSlug(name);
    if (this.spec.resources.some((r) => r.name === rname)) fail(`La ressource « ${rname} » existe déjà.`);
    if (this.spec.resources.length >= API_LIMITS.resources) fail(`Trop de ressources (${API_LIMITS.resources} au plus).`);
    for (const r of this.spec.routes) { const s = shapeOf(r.path); if (s === `/${rname}` || s === `/${rname}/:` || s === `/${rname}/bulk`) fail(`La route personnalisée ${r.method} ${r.path} occupe déjà ce chemin.`); }
    if (rname === "health") fail("« health » est réservé par le moteur (point de contrôle GET /health).");
    const resource = { name: rname, fields: parseFieldsSpec(fieldsText) };
    this.changed();
    this.spec.resources.push(resource);
    return resource;
  }
  addRoute(method: string, path: string, body: string, status: number | string = 200, isPublic = false): ApiRouteSpec {
    const route = makeRoute(this.spec, method, path, body, status, isPublic);
    this.changed();
    this.spec.routes.push(route);
    return route;
  }
  setSecure(on: boolean): void { this.changed(); this.spec.requireKey = on; }
  setCors(text: string): void { const cors = normalizeCors(text); this.changed(); this.spec.cors = cors; }
  setRateLimit(n: number): void { const v = normalizeRateLimit(n); this.changed(); this.spec.rateLimit = v; this.limits.clear(); }
  /** Adresse d'un serveur distant (http ou https) ; texte vide = retour à l'API locale d'essai. */
  setBase(url: string): void {
    const t = url.trim();
    if (!t) { this.baseUrl = ""; return; }
    let u: URL;
    try { u = new URL(t); } catch { return fail(`Adresse invalide : « ${url} » (ex. https://api.monsite.com).`); }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) fail("Adresse http(s) attendue, sans identifiants, paramètres ni ancre.");
    this.baseUrl = u.origin + u.pathname.replace(/\/+$/, "");
  }
  /** Crée une clé et retourne son secret (à garder : il n'est ni exporté ni relisible). */
  newKey(name: string, role: ApiRole): string {
    const key = makeKey(this.spec, name, role);
    const secret = this.randomSecret();
    if (secret.length < 16) fail("Générateur de clés indisponible.");
    this.changed();
    this.spec.keys.push(key); this.secrets.set(key.name, secret);
    return secret;
  }
  /** Ajoute des enregistrements de démonstration (tableau JSON), validés comme par POST ; tout ou rien, par lots de `API_LIMITS.seed`. */
  seed(resourceName: string, jsonText: string): number {
    const rname = resourceSlug(resourceName);
    if (!this.spec.resources.some((r) => r.name === rname)) return fail(`Ressource inconnue : « ${rname} ». Déclarez-la d'abord avec api-ressource.`);
    let rows: unknown;
    try { rows = JSON.parse(jsonText); } catch { return fail("Les données doivent être un tableau JSON, par exemple [{\"titre\":\"A\"}]."); }
    if (!Array.isArray(rows)) fail("Les données doivent être un tableau JSON.");
    if ((rows as unknown[]).length > API_LIMITS.seed) fail(`Trop d'enregistrements d'un coup (${API_LIMITS.seed} au plus).`);
    const r = this.rt().insertMany(rname, rows as unknown[]);
    if (!r.ok) fail(`${r.index >= 0 ? `Enregistrement ${r.index + 1} refusé : ` : ""}${r.message}${r.details.length ? ` ${r.details.map((d) => `${d.field} : ${d.message}`).join(" ")}` : ""}`.trim());
    return r.count;
  }
  clearData(resourceName?: string): void {
    const n = resourceName ? resourceSlug(resourceName) : undefined;
    if (n && !this.spec.resources.some((r) => r.name === n)) fail(`Ressource inconnue : « ${n} ».`);
    this.rt().clear(n);
  }
  count(resourceName: string): number {
    const n = resourceSlug(resourceName);
    if (!this.spec.resources.some((r) => r.name === n)) fail(`Ressource inconnue : « ${n} ».`);
    return this.rt().count(n);
  }
  /** Prépare une requête : même validation en local et à distance. */
  private prepare(method: string, url: string, body: string): string {
    const m = method.trim().toUpperCase();
    if (![...ROUTE_METHODS, "HEAD", "OPTIONS"].includes(m)) fail(`Méthode inconnue : « ${method} ».`);
    if (!url.startsWith("/")) fail("Le chemin doit commencer par « / » et inclure le préfixe de l'API (voir api-routes).");
    if (body.length > API_LIMITS.body) fail("Corps trop volumineux (5 Mo au plus).");
    return m;
  }
  /** Appelle l'API locale sans réseau (même routeur que le serveur exporté). */
  call(method: string, url: string, body = "", apiKey = ""): ApiResponse {
    const m = this.prepare(method, url, body);
    const headers: Record<string, string> = {};
    if (apiKey) headers["x-api-key"] = apiKey;
    if (body) headers["content-type"] = "application/json";
    const res = this.rt().handle({ method: m, url, headers, body, ip: "apercu" });
    this.lastStatus = res.status; this.lastHeaders = res.headers;
    return res;
  }
  /** Description de la requête à envoyer au serveur distant (null si l'API locale est utilisée). */
  remoteRequest(method: string, url: string, body = "", apiKey = ""): { method: string; url: string; body: string; headers: Record<string, string> } | null {
    if (!this.baseUrl) return null;
    const m = this.prepare(method, url, body);
    const headers: Record<string, string> = { accept: "application/json" };
    if (apiKey) headers["x-api-key"] = apiKey;
    if (body) headers["content-type"] = "application/json";
    return { method: m, url: this.baseUrl + url, body, headers };
  }
  /** Enregistre la réponse d'un serveur distant pour api-statut et api-entete. */
  recordRemote(status: number, headers: Record<string, string>): void { this.lastStatus = status; this.lastHeaders = headers; }
  routes(): string[] { return describeRoutes(this.spec); }
  openapi(): string { return JSON.stringify(buildOpenApi(this.spec), null, 2); }
  exportSpec(): string { return JSON.stringify(this.spec, null, 2); }
  importSpec(text: string): void {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { return fail("La spécification n'est pas un JSON valide."); }
    this.spec = validateApiSpec(parsed);
    this.store = { nextId: {}, items: {} }; this.live = null; this.secrets.clear(); this.limits.clear();
  }
  exportServer(): string { return buildStandaloneServer(this.spec); }
}
export const globalApi = new ApiBuilder();

// ───────────────────────────── Description des routes et OpenAPI 3.1 ─────────────────────────────
export function describeRoutes(spec: ApiSpec): string[] {
  const out = [`GET ${spec.basePath}/health`, `GET ${spec.basePath}/openapi.json`];
  for (const r of spec.routes) out.push(`${r.method} ${spec.basePath}${r.path}`);
  for (const r of spec.resources) {
    out.push(`GET ${spec.basePath}/${r.name}`, `POST ${spec.basePath}/${r.name}`, `POST ${spec.basePath}/${r.name}/bulk`, `GET ${spec.basePath}/${r.name}/:id`, `PUT ${spec.basePath}/${r.name}/:id`, `PATCH ${spec.basePath}/${r.name}/:id`, `DELETE ${spec.basePath}/${r.name}/:id`);
  }
  return out;
}

const OPENAPI_TYPES: Record<ApiFieldType, Record<string, unknown>> = {
  text: { type: "string", maxLength: 10000 }, number: { type: "number" }, integer: { type: "integer" }, boolean: { type: "boolean" },
  date: { type: "string", format: "date" }, email: { type: "string", format: "email", maxLength: 254 },
};
const schemaName = (name: string) => name.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");

export function buildOpenApi(spec: ApiSpec): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  const schemas: Record<string, unknown> = {
    Error: { type: "object", required: ["error", "message"], properties: { error: { type: "string" }, message: { type: "string" }, details: { type: "array", items: { type: "object", properties: { field: { type: "string" }, message: { type: "string" } } } } } },
  };
  const errorRef = { content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
  const secured = spec.requireKey;
  const security = secured ? [{ ApiKeyAuth: [] }, { BearerAuth: [] }] : undefined;
  const secureOp = (op: Record<string, unknown>, isPublic = false): Record<string, unknown> => (secured ? { ...op, security: isPublic ? [] : security, responses: { ...(op.responses as object), ...(isPublic ? {} : { 401: { description: "Clé d'API manquante ou invalide.", ...errorRef }, 403: { description: "Droits insuffisants.", ...errorRef } }) } } : op);
  paths["/health"] = { get: { summary: "État du service", responses: { 200: { description: "Service disponible." } }, security: [] } };
  paths["/openapi.json"] = { get: { summary: "Description OpenAPI de l'API", responses: { 200: { description: "Document OpenAPI 3.1." } }, security: [] } };
  for (const r of spec.resources) {
    const sn = schemaName(r.name);
    const props: Record<string, unknown> = {};
    for (const f of r.fields) props[f.name] = f.required ? OPENAPI_TYPES[f.type] : { ...OPENAPI_TYPES[f.type], type: [OPENAPI_TYPES[f.type].type, "null"] };
    const required = r.fields.filter((f) => f.required).map((f) => f.name);
    schemas[`${sn}Input`] = { type: "object", additionalProperties: false, properties: props, ...(required.length ? { required } : {}) };
    schemas[sn] = { type: "object", required: ["id"], properties: { id: { type: "integer" }, ...props } };
    const idParam = [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }];
    const body = { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${sn}Input` } } } };
    const one = { description: "L'enregistrement.", content: { "application/json": { schema: { $ref: `#/components/schemas/${sn}` } } } };
    const invalid = { description: "Données invalides.", ...errorRef };
    paths[`/${r.name}`] = {
      get: secureOp({
        summary: `Liste des ${r.name}`, tags: [r.name],
        parameters: [
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000, default: 50 } },
          { name: "after", in: "query", description: "Pagination par curseur : renvoie les enregistrements d'id supérieur (valeur next_after de la page précédente). Incompatible avec offset et sort.", schema: { type: "integer", minimum: 0 } },
          { name: "offset", in: "query", schema: { type: "integer", minimum: 0, default: 0 } },
          { name: "sort", in: "query", description: "Champ de tri ; préfixe - pour décroissant.", schema: { type: "string" } },
          { name: "q", in: "query", description: "Recherche dans les champs texte et e-mail.", schema: { type: "string" } },
          ...r.fields.map((f) => ({ name: f.name, in: "query", description: "Filtre d'égalité.", schema: OPENAPI_TYPES[f.type] })),
        ],
        responses: { 200: { description: "Page de résultats.", content: { "application/json": { schema: { type: "object", properties: { data: { type: "array", items: { $ref: `#/components/schemas/${sn}` } }, total: { type: "integer" }, limit: { type: "integer" }, offset: { type: "integer" }, next_after: { type: "integer", description: "Curseur de la page suivante (absent à la dernière page)." } } } } } } },
      }),
      post: secureOp({ summary: `Crée un enregistrement`, tags: [r.name], requestBody: body, responses: { 201: { ...one, description: "Créé." }, 409: { description: "Valeur unique déjà utilisée.", ...errorRef }, 422: invalid } }),
    };
    paths[`/${r.name}/bulk`] = {
      post: secureOp({
        summary: "Import en masse (atomique, 1 000 enregistrements au plus)", tags: [r.name],
        requestBody: { required: true, content: { "application/json": { schema: { type: "array", minItems: 1, maxItems: 1000, items: { $ref: `#/components/schemas/${sn}Input` } } } } },
        responses: { 201: { description: "Tous les enregistrements sont créés.", content: { "application/json": { schema: { type: "object", properties: { created: { type: "integer" }, firstId: { type: "integer" }, lastId: { type: "integer" } } } } } }, 409: { description: "Valeur unique déjà utilisée (aucun enregistrement créé).", ...errorRef }, 422: invalid, 507: { description: "Limite d'enregistrements atteinte.", ...errorRef } },
      }),
    };
    paths[`/${r.name}/{id}`] = {
      get: secureOp({ summary: "Lit un enregistrement", tags: [r.name], parameters: idParam, responses: { 200: one, 404: { description: "Introuvable.", ...errorRef } } }),
      put: secureOp({ summary: "Remplace un enregistrement", tags: [r.name], parameters: idParam, requestBody: body, responses: { 200: one, 404: { description: "Introuvable.", ...errorRef }, 409: { description: "Valeur unique déjà utilisée.", ...errorRef }, 422: invalid } }),
      patch: secureOp({ summary: "Modifie des champs", tags: [r.name], parameters: idParam, requestBody: { ...body, required: true }, responses: { 200: one, 404: { description: "Introuvable.", ...errorRef }, 409: { description: "Valeur unique déjà utilisée.", ...errorRef }, 422: invalid } }),
      delete: secureOp({ summary: "Supprime un enregistrement", tags: [r.name], parameters: idParam, responses: { 204: { description: "Supprimé." }, 404: { description: "Introuvable.", ...errorRef } } }),
    };
  }
  for (const route of spec.routes) {
    const p = route.path.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, "{$1}");
    const parameters = [...route.path.matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
    const content = route.status === 204 ? undefined : route.kind === "json" ? { "application/json": { example: JSON.parse(route.body) } } : { "text/plain": { schema: { type: "string" }, example: route.body } };
    paths[p] = { ...(paths[p] ?? {}), [route.method.toLowerCase()]: secureOp({ summary: `Route personnalisée ${route.method} ${route.path}`, tags: ["personnalisées"], ...(parameters.length ? { parameters } : {}), responses: { [route.status]: { description: "Réponse définie dans le script.", ...(content ? { content } : {}) } } }, route.public) };
  }
  return {
    openapi: "3.1.0",
    info: { title: spec.name, version: spec.version },
    servers: [{ url: spec.basePath || "/" }],
    paths,
    components: { schemas, ...(secured ? { securitySchemes: { ApiKeyAuth: { type: "apiKey", in: "header", name: "X-API-Key" }, BearerAuth: { type: "http", scheme: "bearer" } } } : {}) },
    ...(secured ? { security } : {}),
  };
}

// ───────────────────────────── Serveur Node autonome ─────────────────────────────
/** Génère le fichier `serveur.mjs` : node:http + le routeur de `createApiRuntime`, aucune dépendance, aucun secret embarqué. */
export function buildStandaloneServer(spec: ApiSpec): string {
  const normalized = validateApiSpec(JSON.parse(JSON.stringify(spec)));
  const comment = `${normalized.name} v${normalized.version}`.replace(/[^\p{L}\p{N} ._()'+-]/gu, " ");
  const lines = [
    "#!/usr/bin/env node",
    `// API « ${comment} » — serveur généré par BERKIOS EasyAPI (moteur d'API REST). Aucune dépendance : Node.js 18 ou plus.`,
    "// Démarrage :  node serveur.mjs",
    "// Variables d'environnement :",
    "//   PORT        port d'écoute (3000 par défaut)",
    "//   HOST        interface d'écoute (127.0.0.1 par défaut ; 0.0.0.0 derrière un proxy ou dans un conteneur)",
    "//   DATA_FILE   instantané JSON des données (./donnees.json par défaut) ; les modifications sont ajoutées au journal DATA_FILE.journal (écriture groupée toutes les 100 ms) puis fusionnées dans l'instantané au démarrage, à l'arrêt et quand le journal dépasse EASYAPI_JOURNAL_MB (64 par défaut)",
    "//   EASYAPI_MAX_RECORDS  enregistrements maximum par ressource (1000000 par défaut ; compter environ 1 Ko de mémoire par enregistrement)",
    "//   EASYAPI_KEYS  clés d'API « nom:role:secret » séparées par des « ; » (role = read, write ou admin ; secret de 16 caractères ou plus)",
    "//   TRUST_PROXY=1  lit l'adresse du client dans X-Forwarded-For (derrière un proxy de confiance seulement)",
    "// Mettez toujours le serveur derrière HTTPS (Caddy, nginx…) : les clés d'API circulent dans les en-têtes.",
    "",
    'import { createServer } from "node:http";',
    'import { appendFileSync, closeSync, existsSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from "node:fs";',
    "",
    `const SPEC = ${JSON.stringify(normalized)};`,
    `const OPENAPI = ${JSON.stringify(buildOpenApi(normalized))};`,
    "",
    "// ── Routeur (identique à l'aperçu du Studio) ──",
    `const createApiRuntime = ${createApiRuntime.toString()};`,
    "",
    SERVER_MAIN,
  ];
  return lines.join("\n");
}

const SERVER_MAIN = String.raw`// ── Démarrage ──
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const DATA_FILE = process.env.DATA_FILE || "./donnees.json";
const JOURNAL_FILE = DATA_FILE + ".journal";
const MAX_BODY = 5000000;
const JOURNAL_LIMIT = Number(process.env.EASYAPI_JOURNAL_MB || 64) * 1048576;
const MAX_RECORDS = Number(process.env.EASYAPI_MAX_RECORDS || 1000000);
const stop = (message) => { console.error("Erreur : " + message); process.exit(1); };
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) stop("PORT invalide.");
if (!Number.isInteger(MAX_RECORDS) || MAX_RECORDS < 1) stop("EASYAPI_MAX_RECORDS invalide.");
if (!Number.isFinite(JOURNAL_LIMIT) || JOURNAL_LIMIT < 1048576) stop("EASYAPI_JOURNAL_MB invalide (1 ou plus).");

const keys = [];
for (const entry of (process.env.EASYAPI_KEYS || "").split(";").map((s) => s.trim()).filter(Boolean)) {
  const [name, role, ...secret] = entry.split(":");
  const value = secret.join(":");
  if (!name || !["read", "write", "admin"].includes(role) || value.length < 16) stop("EASYAPI_KEYS : attendu « nom:read|write|admin:secret » avec un secret de 16 caractères ou plus.");
  keys.push({ name, role, secret: value });
}
if (SPEC.requireKey && keys.length === 0) stop("cette API exige des clés : définissez EASYAPI_KEYS (ex. EASYAPI_KEYS=\"app:write:UnSecretLongEtAleatoire\").");

// Persistance : un instantané (DATA_FILE) + un journal des modifications (DATA_FILE.journal, une ligne JSON par modification).
// Au démarrage : instantané, puis rejeu du journal, puis nouvel instantané et journal vidé. Une dernière ligne tronquée par un arrêt brutal est ignorée.
let data;
if (existsSync(DATA_FILE)) {
  try { data = JSON.parse(readFileSync(DATA_FILE, "utf8")); } catch { stop("le fichier de données " + DATA_FILE + " n'est pas un JSON valide."); }
}
let pending = [], journalBytes = 0, timer = null;
const flushJournal = () => {
  clearTimeout(timer); timer = null;
  if (!pending.length) return;
  const text = pending.join("\n") + "\n";
  pending = [];
  appendFileSync(JOURNAL_FILE, text);
  journalBytes += text.length;
};
const writeSnapshot = () => {
  const tmp = DATA_FILE + ".tmp", snap = runtime.snapshot();
  const fd = openSync(tmp, "w");
  try {
    writeSync(fd, '{"nextId":' + JSON.stringify(snap.nextId) + ',"items":{');
    Object.keys(snap.items).forEach((name, i) => {
      writeSync(fd, (i ? "," : "") + JSON.stringify(name) + ":[");
      const rows = snap.items[name];
      for (let at = 0; at < rows.length; at += 5000) writeSync(fd, (at ? "," : "") + rows.slice(at, at + 5000).map((r) => JSON.stringify(r)).join(","));
      writeSync(fd, "]");
    });
    writeSync(fd, "}}");
  } finally { closeSync(fd); }
  renameSync(tmp, DATA_FILE);
};
const compact = () => { flushJournal(); writeSnapshot(); writeFileSync(JOURNAL_FILE, ""); journalBytes = 0; };
const runtime = createApiRuntime(SPEC, {
  data, keys, openapi: OPENAPI, maxRecords: MAX_RECORDS,
  onChange: (change) => {
    pending.push(JSON.stringify(change));
    if (pending.length >= 5000) flushJournal();
    else if (!timer) timer = setTimeout(() => { try { flushJournal(); if (journalBytes > JOURNAL_LIMIT) compact(); } catch (error) { console.error("Sauvegarde impossible :", error.message); } }, 100);
  },
});
if (existsSync(JOURNAL_FILE)) {
  const lines = readFileSync(JOURNAL_FILE, "utf8").split("\n").filter((l) => l.trim() !== "");
  lines.forEach((line, i) => {
    try { runtime.apply(JSON.parse(line)); }
    catch { if (i === lines.length - 1) console.warn("Dernière ligne du journal ignorée (écriture interrompue)."); else stop("journal corrompu à la ligne " + (i + 1) + " de " + JOURNAL_FILE + "."); }
  });
}
if (data !== undefined || existsSync(JOURNAL_FILE)) compact();

const server = createServer((req, res) => {
  const finish = (r) => { res.writeHead(r.status, r.headers); res.end(r.body); };
  const chunks = []; let size = 0, tooLarge = false;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size > MAX_BODY) { tooLarge = true; chunks.length = 0; return; }
    if (!tooLarge) chunks.push(chunk);
  });
  req.on("error", () => res.destroy());
  req.on("end", () => {
    try {
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(", ") : String(v);
      const forwarded = process.env.TRUST_PROXY === "1" ? String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() : "";
      finish(runtime.handle({ method: req.method, url: req.url, headers, body: tooLarge ? "x".repeat(MAX_BODY + 1) : Buffer.concat(chunks).toString("utf8"), ip: forwarded || req.socket.remoteAddress || "inconnu" }));
    } catch (error) {
      console.error(error);
      finish({ status: 500, headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ error: "internal_error", message: "Erreur interne du serveur." }) });
    }
  });
});
server.on("error", (error) => stop(error.message));
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
const shutdown = () => { try { compact(); } catch (error) { console.error("Sauvegarde impossible :", error.message); } process.exit(0); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
server.listen(PORT, HOST, () => console.log("API « " + SPEC.name + " » v" + SPEC.version + " sur http://" + HOST + ":" + PORT + SPEC.basePath + " (données : " + DATA_FILE + ")"));
`;
