#!/usr/bin/env node
// API « Tâches v1.0.0 » — serveur généré par BERKIOS EasyAPI (moteur d'API REST). Aucune dépendance : Node.js 18 ou plus.
// Démarrage :  node serveur.mjs
// Variables d'environnement :
//   PORT        port d'écoute (3000 par défaut)
//   HOST        interface d'écoute (127.0.0.1 par défaut ; 0.0.0.0 derrière un proxy ou dans un conteneur)
//   DATA_FILE   instantané JSON des données (./donnees.json par défaut) ; les modifications sont ajoutées au journal DATA_FILE.journal (écriture groupée toutes les 100 ms) puis fusionnées dans l'instantané au démarrage, à l'arrêt et quand le journal dépasse EASYAPI_JOURNAL_MB (64 par défaut)
//   EASYAPI_MAX_RECORDS  enregistrements maximum par ressource (1000000 par défaut ; compter environ 1 Ko de mémoire par enregistrement)
//   EASYAPI_KEYS  clés d'API « nom:role:secret » séparées par des « ; » (role = read, write ou admin ; secret de 16 caractères ou plus)
//   TRUST_PROXY=1  lit l'adresse du client dans X-Forwarded-For (derrière un proxy de confiance seulement)
// Mettez toujours le serveur derrière HTTPS (Caddy, nginx…) : les clés d'API circulent dans les en-têtes.

import { createServer } from "node:http";
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from "node:fs";

const SPEC = {"format":"berkios-rest-api/1","name":"Tâches","version":"1.0.0","basePath":"/api","resources":[{"name":"taches","fields":[{"name":"titre","type":"text","required":true,"unique":false},{"name":"projet","type":"text","required":false,"unique":false},{"name":"fait","type":"boolean","required":false,"unique":false},{"name":"echeance","type":"date","required":false,"unique":false}]}],"routes":[],"requireKey":true,"keys":[{"name":"app","role":"write"}],"cors":["*"],"rateLimit":600};
const OPENAPI = {"openapi":"3.1.0","info":{"title":"Tâches","version":"1.0.0"},"servers":[{"url":"/api"}],"paths":{"/health":{"get":{"summary":"État du service","responses":{"200":{"description":"Service disponible."}},"security":[]}},"/openapi.json":{"get":{"summary":"Description OpenAPI de l'API","responses":{"200":{"description":"Document OpenAPI 3.1."}},"security":[]}},"/taches":{"get":{"summary":"Liste des taches","tags":["taches"],"parameters":[{"name":"limit","in":"query","schema":{"type":"integer","minimum":1,"maximum":1000,"default":50}},{"name":"after","in":"query","description":"Pagination par curseur : renvoie les enregistrements d'id supérieur (valeur next_after de la page précédente). Incompatible avec offset et sort.","schema":{"type":"integer","minimum":0}},{"name":"offset","in":"query","schema":{"type":"integer","minimum":0,"default":0}},{"name":"sort","in":"query","description":"Champ de tri ; préfixe - pour décroissant.","schema":{"type":"string"}},{"name":"q","in":"query","description":"Recherche dans les champs texte et e-mail.","schema":{"type":"string"}},{"name":"titre","in":"query","description":"Filtre d'égalité.","schema":{"type":"string","maxLength":10000}},{"name":"projet","in":"query","description":"Filtre d'égalité.","schema":{"type":"string","maxLength":10000}},{"name":"fait","in":"query","description":"Filtre d'égalité.","schema":{"type":"boolean"}},{"name":"echeance","in":"query","description":"Filtre d'égalité.","schema":{"type":"string","format":"date"}}],"responses":{"200":{"description":"Page de résultats.","content":{"application/json":{"schema":{"type":"object","properties":{"data":{"type":"array","items":{"$ref":"#/components/schemas/Taches"}},"total":{"type":"integer"},"limit":{"type":"integer"},"offset":{"type":"integer"},"next_after":{"type":"integer","description":"Curseur de la page suivante (absent à la dernière page)."}}}}}},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]},"post":{"summary":"Crée un enregistrement","tags":["taches"],"requestBody":{"required":true,"content":{"application/json":{"schema":{"$ref":"#/components/schemas/TachesInput"}}}},"responses":{"201":{"description":"Créé.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Taches"}}}},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"409":{"description":"Valeur unique déjà utilisée.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"422":{"description":"Données invalides.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]}},"/taches/bulk":{"post":{"summary":"Import en masse (atomique, 1 000 enregistrements au plus)","tags":["taches"],"requestBody":{"required":true,"content":{"application/json":{"schema":{"type":"array","minItems":1,"maxItems":1000,"items":{"$ref":"#/components/schemas/TachesInput"}}}}},"responses":{"201":{"description":"Tous les enregistrements sont créés.","content":{"application/json":{"schema":{"type":"object","properties":{"created":{"type":"integer"},"firstId":{"type":"integer"},"lastId":{"type":"integer"}}}}}},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"409":{"description":"Valeur unique déjà utilisée (aucun enregistrement créé).","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"422":{"description":"Données invalides.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"507":{"description":"Limite d'enregistrements atteinte.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]}},"/taches/{id}":{"get":{"summary":"Lit un enregistrement","tags":["taches"],"parameters":[{"name":"id","in":"path","required":true,"schema":{"type":"integer","minimum":1}}],"responses":{"200":{"description":"L'enregistrement.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Taches"}}}},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"404":{"description":"Introuvable.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]},"put":{"summary":"Remplace un enregistrement","tags":["taches"],"parameters":[{"name":"id","in":"path","required":true,"schema":{"type":"integer","minimum":1}}],"requestBody":{"required":true,"content":{"application/json":{"schema":{"$ref":"#/components/schemas/TachesInput"}}}},"responses":{"200":{"description":"L'enregistrement.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Taches"}}}},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"404":{"description":"Introuvable.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"409":{"description":"Valeur unique déjà utilisée.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"422":{"description":"Données invalides.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]},"patch":{"summary":"Modifie des champs","tags":["taches"],"parameters":[{"name":"id","in":"path","required":true,"schema":{"type":"integer","minimum":1}}],"requestBody":{"required":true,"content":{"application/json":{"schema":{"$ref":"#/components/schemas/TachesInput"}}}},"responses":{"200":{"description":"L'enregistrement.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Taches"}}}},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"404":{"description":"Introuvable.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"409":{"description":"Valeur unique déjà utilisée.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"422":{"description":"Données invalides.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]},"delete":{"summary":"Supprime un enregistrement","tags":["taches"],"parameters":[{"name":"id","in":"path","required":true,"schema":{"type":"integer","minimum":1}}],"responses":{"204":{"description":"Supprimé."},"401":{"description":"Clé d'API manquante ou invalide.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"403":{"description":"Droits insuffisants.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}},"404":{"description":"Introuvable.","content":{"application/json":{"schema":{"$ref":"#/components/schemas/Error"}}}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]}}},"components":{"schemas":{"Error":{"type":"object","required":["error","message"],"properties":{"error":{"type":"string"},"message":{"type":"string"},"details":{"type":"array","items":{"type":"object","properties":{"field":{"type":"string"},"message":{"type":"string"}}}}}},"TachesInput":{"type":"object","additionalProperties":false,"properties":{"titre":{"type":"string","maxLength":10000},"projet":{"type":["string","null"],"maxLength":10000},"fait":{"type":["boolean","null"]},"echeance":{"type":["string","null"],"format":"date"}},"required":["titre"]},"Taches":{"type":"object","required":["id"],"properties":{"id":{"type":"integer"},"titre":{"type":"string","maxLength":10000},"projet":{"type":["string","null"],"maxLength":10000},"fait":{"type":["boolean","null"]},"echeance":{"type":["string","null"],"format":"date"}}}},"securitySchemes":{"ApiKeyAuth":{"type":"apiKey","in":"header","name":"X-API-Key"},"BearerAuth":{"type":"http","scheme":"bearer"}}},"security":[{"ApiKeyAuth":[]},{"BearerAuth":[]}]};

// ── Routeur (identique à l'aperçu du Studio) ──
const createApiRuntime = function createApiRuntime(spec         , options                    )             {
  const opts                    = options || {};
  const now = opts.now || (() => Date.now());
  const limits = opts.limits || new Map                                           ();
  const MAX_BODY = 5000000, MAX_BULK = 1000, MAX_PAGE = 1000;
  const MAX_RECORDS = opts.maxRecords && opts.maxRecords > 0 ? opts.maxRecords : 1000000;
  const own = (o         , k        )          => o !== null && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
  const baseSegs = spec.basePath.split("/").filter(Boolean);
  const rank                         = { read: 1, write: 2, admin: 3 };
  const safeEqual = (a        , b        )          => {
    let diff = a.length ^ b.length;
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return diff === 0;
  };

  // ── Stockage : par ressource, ids croissants (jamais réutilisés) + lignes parallèles ; une ligne supprimée devient null puis est compactée.
  // Recherche d'un id par dichotomie ; index d'unicité toujours tenus ; index d'égalité construits à la première utilisation ;
  // tri sur un champ mis en cache jusqu'à la prochaine modification de la ressource.
                                     
                   
                                                                         
                                                                                                                               
   
  const stores                        = Object.create(null);
  const resourceOf                                  = Object.create(null);
  const fresh = (r                 )        => {
    const uniq                                       = Object.create(null);
    for (const f of r.fields) if (f.unique) uniq[f.name] = new Map();
    return { ids: [], rows: [], live: 0, nextId: 1, uniq, eq: Object.create(null), sorted: Object.create(null) };
  };
  const lowerBound = (arr          , value        )         => {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const mid = (lo + hi) >>> 1; if (arr[mid] < value) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const indexOfId = (s       , id        )         => { const i = lowerBound(s.ids, id); return i < s.ids.length && s.ids[i] === id && s.rows[i] !== null ? i : -1; };
  const eqKey = (v         )         => String(v);
  const indexAdd = (r                 , s       , rec     )       => {
    if (s.eq.id) { const k = eqKey(rec.id); let set = s.eq.id.get(k); if (!set) { set = new Set(); s.eq.id.set(k, set); } set.add(rec.id          ); }
    for (const f of r.fields) {
      if (f.unique && rec[f.name] !== null) s.uniq[f.name].set(rec[f.name], rec.id          );
      const m = s.eq[f.name];
      if (m) { const k = eqKey(rec[f.name]); let set = m.get(k); if (!set) { set = new Set(); m.set(k, set); } set.add(rec.id          ); }
    }
  };
  const indexRemove = (r                 , s       , rec     )       => {
    if (s.eq.id) { const set = s.eq.id.get(eqKey(rec.id)); if (set) { set.delete(rec.id          ); if (!set.size) s.eq.id.delete(eqKey(rec.id)); } }
    for (const f of r.fields) {
      if (f.unique && rec[f.name] !== null) s.uniq[f.name].delete(rec[f.name]);
      const m = s.eq[f.name];
      if (m) { const k = eqKey(rec[f.name]); const set = m.get(k); if (set) { set.delete(rec.id          ); if (!set.size) m.delete(k); } }
    }
  };
  const equalityIndex = (r                 , s       , field        )                           => {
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
  const touched = (s       )       => { s.sorted = Object.create(null); };
  const insertRow = (r                 , s       , rec     )       => {
    const id = rec.id          ;
    if (!s.ids.length || id > s.ids[s.ids.length - 1]) { s.ids.push(id); s.rows.push(rec); }
    else { const i = lowerBound(s.ids, id); if (s.ids[i] === id) { if (s.rows[i]) indexRemove(r, s, s.rows[i]       ); else s.live--; s.rows[i] = rec; } else { s.ids.splice(i, 0, id); s.rows.splice(i, 0, rec); } }
    s.live++; indexAdd(r, s, rec);
    if (id >= s.nextId) s.nextId = id + 1;
    touched(s);
  };
  const replaceRow = (r                 , s       , index        , rec     )       => { indexRemove(r, s, s.rows[index]       ); s.rows[index] = rec; indexAdd(r, s, rec); touched(s); };
  const removeRow = (r                 , s       , index        )       => {
    indexRemove(r, s, s.rows[index]       ); s.rows[index] = null; s.live--; touched(s);
    if (s.ids.length > 1024 && s.live * 2 < s.ids.length) { // compactage : les index travaillent sur des ids, ils restent valables
      const ids           = [], rows                    = [];
      for (let i = 0; i < s.ids.length; i++) if (s.rows[i] !== null) { ids.push(s.ids[i]); rows.push(s.rows[i]); }
      s.ids = ids; s.rows = rows;
    }
  };
  for (const r of spec.resources) {
    resourceOf[r.name] = r; const s = (stores[r.name] = fresh(r));
    const given = opts.data && opts.data.items && Array.isArray(opts.data.items[r.name]) ? opts.data.items[r.name] : [];
    const sortedGiven = given.filter((x) => x && Number.isSafeInteger(x.id) && (x.id          ) > 0).sort((a, b) => (a.id          ) - (b.id          ));
    for (const rec of sortedGiven) insertRow(r, s, { ...rec });
    const wanted = opts.data && opts.data.nextId ? Number(opts.data.nextId[r.name]) : 0;
    if (Number.isSafeInteger(wanted) && wanted > s.nextId) s.nextId = wanted;
  }

  // Table de routage : les routes personnalisées passent avant les routes des ressources.
                                                                                                                     
  const table             = [];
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

  const json = (status        , payload         , extra                         )              => ({
    status, headers: { "content-type": "application/json; charset=utf-8", ...(extra || {}) }, body: status === 204 ? "" : JSON.stringify(payload),
  });
  const problem = (status        , error        , message        , extra                         , details          )              =>
    json(status, details === undefined ? { error, message } : { error, message, details }, extra);

  const checkType = (field          , value         )                => {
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
  const validate = (resource                 , input     , mode                            , base            , selfId               , batch                               ) => {
    const s = stores[resource.name];
    const errors                                            = [];
    const known                           = Object.create(null);
    for (const f of resource.fields) known[f.name] = f;
    for (const key of Object.keys(input)) {
      if (key === "id") {
        if (mode === "create") errors.push({ field: "id", message: "L'identifiant est attribué par le serveur." });
        else if (input.id !== selfId) errors.push({ field: "id", message: "L'identifiant n'est pas modifiable." });
      } else if (!known[key]) errors.push({ field: key, message: "Champ inconnu." });
    }
    const record      = Object.create(null);
    if (selfId !== null) record.id = selfId;
    for (const f of resource.fields) {
      const supplied = own(input, f.name);
      const value          = supplied ? input[f.name] : (mode === "patch" && base ? base[f.name] : undefined);
      if (value === undefined || value === null || value === "") {
        if (f.required) { errors.push({ field: f.name, message: "Champ obligatoire." }); continue; }
        record[f.name] = null; continue;
      }
      const problemText = checkType(f, value);
      if (problemText) { errors.push({ field: f.name, message: problemText }); continue; }
      record[f.name] = value;
    }
    const conflicts                                            = [];
    if (!errors.length) {
      for (const f of resource.fields) {
        if (!f.unique || record[f.name] === null) continue;
        const holder = s.uniq[f.name].get(record[f.name]);
        if ((holder !== undefined && holder !== selfId) || (batch && batch[f.name].has(record[f.name]))) conflicts.push({ field: f.name, message: "Cette valeur existe déjà." });
      }
    }
    return { errors, conflicts, record };
  };

  const interpolate = (text        , scope                                                                                                                )         =>
    text.replace(/\{([A-Za-z_][A-Za-z0-9_.]*)\}/g, (_whole        , name        ) => {
      const parts = name.split(".");
      let node         ;
      if (parts[0] === "query") node = scope.query;
      else if (parts[0] === "body") node = scope.body;
      else if (parts[0] === "method") return scope.method;
      else if (parts[0] === "path") return scope.path;
      else if (parts[0] === "date") return new Date(now()).toISOString();
      else { node = scope.params; parts.unshift("params"); }
      for (let i = 1; i < parts.length; i++) {
        if (node === null || typeof node !== "object" || !own(node, parts[i])) return "";
        node = (node       )[parts[i]];
      }
      if (node === undefined || node === null) return "";
      return typeof node === "object" ? JSON.stringify(node) : String(node);
    });
  const interpolateJson = (node         , scope                                   )          => {
    if (typeof node === "string") return interpolate(node, scope);
    if (Array.isArray(node)) return node.map((x) => interpolateJson(x, scope));
    if (node && typeof node === "object") {
      const out      = {};
      for (const k of Object.keys(node)) out[k] = interpolateJson((node       )[k], scope);
      return out;
    }
    return node;
  };

  const emit = (change           )       => { if (opts.onChange) opts.onChange(change); };

  /** Insère un lot de façon atomique (tout ou rien). */
  const insertMany = (resourceName        , rows           )                                                                                                                                                                                   => {
    const resource = resourceOf[resourceName], s = stores[resourceName];
    if (s.live + rows.length > MAX_RECORDS) return { ok: false, status: 507, index: -1, message: "Nombre maximal d'enregistrements atteint.", details: [] };
    const batch                               = Object.create(null);
    for (const f of resource.fields) if (f.unique) batch[f.name] = new Set();
    const prepared        = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row === null || typeof row !== "object" || Array.isArray(row)) return { ok: false, status: 422, index: i, message: "Chaque élément doit être un objet JSON.", details: [] };
      const v = validate(resource, row       , "create", null, null, batch);
      if (v.errors.length) return { ok: false, status: 422, index: i, message: "Données invalides.", details: v.errors };
      if (v.conflicts.length) return { ok: false, status: 409, index: i, message: "Une valeur unique existe déjà.", details: v.conflicts };
      for (const f of resource.fields) if (f.unique && v.record[f.name] !== null) batch[f.name].add(v.record[f.name]);
      prepared.push(v.record);
    }
    const firstId = s.nextId;
    for (const record of prepared) {
      const rec      = { id: s.nextId++, ...record };
      insertRow(resource, s, rec);
      emit({ op: "set", resource: resourceName, record: rec, nextId: s.nextId });
    }
    return { ok: true, count: prepared.length, firstId, lastId: s.nextId - 1 };
  };

  const handle = (req            )              => {
    const method = String(req.method || "GET").toUpperCase();
    const hin                         = {};
    for (const k of Object.keys(req.headers || {})) hin[k.toLowerCase()] = String((req.headers                          )[k]);
    const base                         = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
    const origin = hin.origin;
    const wildcard = spec.cors.indexOf("*") >= 0;
    if (origin && (wildcard || spec.cors.indexOf(origin) >= 0)) {
      base["access-control-allow-origin"] = wildcard ? "*" : origin;
      if (!wildcard) base.vary = "Origin";
      base["access-control-expose-headers"] = "Location, Retry-After";
    }
    const done = (r             )              => ({ status: r.status, headers: { ...base, ...r.headers }, body: method === "HEAD" ? "" : r.body });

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
      const preflight                         = {};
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
    const segs           = [];
    try { for (const s of rawSegs) segs.push(decodeURIComponent(s)); } catch (_e) { return done(problem(400, "bad_request", "Chemin mal encodé.")); }
    const query                         = Object.create(null);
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
    let matched                  = null, params                         = {};
    const allowed           = [];
    for (const c of table) {
      if (c.segs.length !== rest.length) continue;
      const p                         = Object.create(null);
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
      let found                          = null;
      if (presented) for (const k of opts.keys || []) if (safeEqual(presented, k.secret) && !found) found = k;
      if (!found) return done(problem(401, "unauthorized", "Clé d'API manquante ou invalide.", { "www-authenticate": 'ApiKey realm="api"' }));
      if (rank[found.role] < (isGet ? 1 : 2)) return done(problem(403, "forbidden", "Cette clé n'a pas le droit d'effectuer cette opération."));
    }
    if (!matched) {
      if (allowed.length) return done(problem(405, "method_not_allowed", "Méthode non autorisée pour ce chemin.", { allow: allowed.join(", ") }));
      return done(problem(404, "not_found", "Ressource introuvable."));
    }

    // Corps JSON.
    let body          = undefined;
    const raw = typeof req.body === "string" ? req.body : "";
    if (effective === "POST" || effective === "PUT" || effective === "PATCH") {
      if (raw.length > MAX_BODY) return done(problem(413, "payload_too_large", "Corps de requête trop volumineux (5 Mo au plus)."));
      if (raw.trim() !== "") { try { body = JSON.parse(raw); } catch (_e) { if (matched.op !== "route") return done(problem(400, "invalid_json", "Le corps n'est pas un JSON valide.")); } }
      const listBody = matched.op === "bulk" && Array.isArray(body);
      if (matched.op !== "route" && !listBody && (body === null || typeof body !== "object" || Array.isArray(body))) return done(problem(400, "invalid_body", "Le corps doit être un objet JSON."));
    }

    if (matched.op === "route") {
      const route = matched.route                ;
      const scope = { params, query, body, method: effective, path };
      if (route.kind === "json") return done(json(route.status, interpolateJson(JSON.parse(route.body), scope)));
      return done({ status: route.status, headers: { "content-type": "text/plain; charset=utf-8" }, body: route.status === 204 ? "" : interpolate(route.body, scope) });
    }

    const resource = matched.resource                   ;
    const store = stores[resource.name];
    if (matched.op === "list") {
      const reserved = ["limit", "offset", "sort", "q", "after"];
      const fieldOf                           = Object.create(null);
      for (const f of resource.fields) fieldOf[f.name] = f;
      const filters                          = [];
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
      const matches = (row     )          => {
        for (const f of filters) if (String(row[f[0]]) !== f[1]) return false;
        if (needle && !resource.fields.some((f) => (f.type === "text" || f.type === "email") && typeof row[f.name] === "string" && (row[f.name]          ).toLowerCase().indexOf(needle) >= 0)) return false;
        return true;
      };
      // Séquence d'ids à parcourir : le plus petit index d'égalité s'il y a des filtres, sinon l'ordre de stockage.
      let seq                  = null;
      if (filters.length) {
        let best                     = null;
        for (const f of filters) {
          const set = equalityIndex(resource, store, f[0]).get(f[1]);
          if (!set) { best = new Set(); break; }
          if (!best || set.size < best.size) best = set;
        }
        seq = Array.from(best               ).sort((a, b) => a - b);
      }
      if (sortField !== "id") {
        let order = store.sorted[sortField];
        if (!order) {
          const live                           = [];
          for (let i = 0; i < store.ids.length; i++) { const row = store.rows[i]; if (row !== null) live.push([store.ids[i], row[sortField]]); }
          live.sort((a, b) => {
            if (a[1] === b[1]) return a[0] - b[0];
            if (a[1] === null) return 1;
            if (b[1] === null) return -1;
            return (a[1]                   ) < (b[1]                   ) ? -1 : 1;
          });
          order = store.sorted[sortField] = live.map((x) => x[0]);
        }
        if (seq) { const allowedIds = new Set(seq); seq = order.filter((id) => allowedIds.has(id)); } else seq = order;
        // Les valeurs nulles restent en fin de liste dans les deux sens.
        if (dir < 0) { const nulls           = [], values           = []; for (const id of seq) { const row = store.rows[indexOfId(store, id)]       ; (row[sortField] === null ? nulls : values).push(id); } seq = values.reverse().concat(nulls); }
      }
      const n = seq ? seq.length : store.ids.length;
      const plain = !filters.length && !needle;
      let start = 0;
      if (after > 0) start = seq ? lowerBound(seq, after + 1) : lowerBound(store.ids, after + 1);
      const page        = [];
      let seen = 0, total = plain ? store.live : 0;
      const forward = sortField !== "id" || dir > 0;
      for (let k = 0; k < n - start; k++) {
        const pos = forward ? start + k : n - 1 - k;
        let row            ;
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
      const rows = Array.isArray(body) ? body : (body       ).data;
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
    const v = validate(resource, body       , matched.op === "put" ? "put" : "patch", store.rows[index], id);
    if (v.errors.length) return done(problem(422, "validation_failed", "Données invalides.", undefined, v.errors));
    if (v.conflicts.length) return done(problem(409, "conflict", "Une valeur unique existe déjà.", undefined, v.conflicts));
    const updated      = { ...v.record };
    replaceRow(resource, store, index, updated);
    emit({ op: "set", resource: resource.name, record: updated, nextId: store.nextId });
    return done(json(200, updated));
  };

  const snapshot = ()          => {
    const data          = { nextId: {}, items: {} };
    for (const r of spec.resources) {
      const s = stores[r.name];
      data.nextId[r.name] = s.nextId;
      data.items[r.name] = s.rows.filter((x)           => x !== null);
    }
    return data;
  };
  const count = (name        )         => (stores[name] ? stores[name].live : 0);
  const clear = (name         )       => {
    for (const r of spec.resources) if (!name || r.name === name) { stores[r.name] = fresh(r); emit({ op: "clear", resource: r.name, nextId: 1 }); }
  };
  /** Rejoue un changement du journal (sans le ré-émettre). */
  const apply = (change           )       => {
    const r = resourceOf[change.resource];
    if (!r) return;
    const s = stores[change.resource];
    if (change.op === "clear") { stores[change.resource] = fresh(r); return; }
    if (change.op === "delete") { const i = indexOfId(s, Number(change.id)); if (i >= 0) removeRow(r, s, i); return; }
    if (change.op === "set" && change.record && Number.isSafeInteger(change.record.id) && (change.record.id          ) > 0) {
      const i = indexOfId(s, change.record.id          );
      if (i >= 0) replaceRow(r, s, i, { ...change.record }); else insertRow(r, s, { ...change.record });
      if (Number.isSafeInteger(change.nextId) && (change.nextId          ) > s.nextId) s.nextId = change.nextId          ;
    }
  };
  return { handle, snapshot, count, clear, apply, insertMany: (name        , rows           ) => insertMany(name, rows) };
};

// ── Démarrage ──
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
