// berkios_server — AutoBackend : héberge le serveur (base PostgreSQL + routes REST) des applications client-serveur créées dans le Studio.
// Un backend = une base PostgreSQL et un rôle dédiés (ab_<id>) + une API publique /ab/<id>/v1/<ressource>. Abonnement par backend, validé par l'administration (comme les sites).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { addMonths } from "./quotas.mjs";
import { PgData, BerkiosDataError } from "./autobackend-data.mjs";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

/** Le préfixe peut être un texte ou une liste de textes : le tenant doit commencer par l'un d'eux. */
const under = (tenant, prefix) => [].concat(prefix ?? "").some((x) => tenant.startsWith(x));
export class BackendError extends Error { constructor(status, message, code = "BACKEND") { super(message); this.status = status; this.code = code; } }

// ───────────── Offres ─────────────
// kind « team » = application personnelle ou d'entreprise (nombre d'utilisateurs) ; « saas » = nombre de clients (chaque client est isolé des autres).
export const BACKEND_PLANS = {
  "team-5": { kind: "team", label: "Équipe 5", limit: 5, price: 5, dbMb: 500 },
  "team-25": { kind: "team", label: "Équipe 25", limit: 25, price: 15, dbMb: 2048 },
  "team-100": { kind: "team", label: "Équipe 100", limit: 100, price: 40, dbMb: 10240 },
  "team-500": { kind: "team", label: "Équipe 500", limit: 500, price: 120, dbMb: 51200 },
  "saas-10": { kind: "saas", label: "SaaS 10 clients", limit: 10, price: 15, dbMb: 2048 },
  "saas-50": { kind: "saas", label: "SaaS 50 clients", limit: 50, price: 40, dbMb: 10240 },
  "saas-250": { kind: "saas", label: "SaaS 250 clients", limit: 250, price: 100, dbMb: 51200 },
  "saas-1000": { kind: "saas", label: "SaaS 1000 clients", limit: 1000, price: 250, dbMb: 204800 },
};
export const BACKEND_BILLING = { monthly: { months: 1, label: "mensuel" }, yearly: { months: 12, label: "annuel (−20 %)" } };
export const MODES = { direct: "Serveur direct", "offline-first": "Hors ligne d'abord (synchronisation)", dual: "Double mode (bascule hors ligne / en ligne)" };
export const ENGINES = { postgres: { label: "PostgreSQL", available: true }, mysql: { label: "MySQL", available: false }, mongodb: { label: "MongoDB (NoSQL)", available: false } };
export const GRACE_DAYS = 7;
const DAY = 86_400_000;
export const BACKEND_ID_RE = /^[a-z][a-z0-9-]{2,39}$/;
const RESERVED = new Set(["admin", "api", "www", "server", "postgres", "template", "root", "berkios", "excelpro", "public", "default", "test", "demo", "system"]);
export const ROLES = ["admin", "user", "readonly"];
export const KEY_ROLES = ["read", "write", "admin"];

export function backendAmountCents(plan, billing) {
  const p = BACKEND_PLANS[plan]; if (!p || !BACKEND_BILLING[billing]) return null;
  return billing === "monthly" ? p.price * 100 : Math.round(p.price * 12 * 0.8 * 100);
}
export function backendAccessOf(row, now = Date.now()) {
  if (!row || row.status === "pending") return { state: "pending", expiresAt: null, daysLeft: null };
  const exp = row.expires_at ?? null;
  if (exp === null) return { state: "active", expiresAt: null, daysLeft: null };
  const state = exp > now ? "active" : now - exp <= GRACE_DAYS * DAY ? "grace" : "expired";
  return { state, expiresAt: new Date(exp).toISOString(), daysLeft: Math.max(0, Math.ceil((exp - now) / DAY)) };
}
const hashPw = (pw) => { const salt = crypto.randomBytes(16); return `s1$${salt.toString("base64")}$${crypto.scryptSync(String(pw), salt, 32).toString("base64")}`; };
const checkPw = (pw, stored) => { const [v, s, h] = String(stored).split("$"); if (v !== "s1") return false; const x = crypto.scryptSync(String(pw), Buffer.from(s, "base64"), 32), y = Buffer.from(h, "base64"); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const dbName = (id) => `ab_${id.replace(/-/g, "_")}`;

export class AutoBackendService {
  /** @param {{ dataRoot:string, adminPool:{query:Function}, poolFactory:(c:{database:string,user:string,password:string})=>{connect:Function,end?:Function}, publicBase?:string, now?:()=>number }} o */
  constructor({ dataRoot, adminPool, poolFactory, publicBase = "https://server.berkios.online", now = Date.now }) {
    this.adminPool = adminPool; this.poolFactory = poolFactory; this.publicBase = publicBase.replace(/\/+$/, ""); this.now = now;
    const root = path.resolve(dataRoot); fs.mkdirSync(root, { recursive: true });
    const sf = path.join(root, "autobackend.secret");
    if (!fs.existsSync(sf)) fs.writeFileSync(sf, crypto.randomBytes(48).toString("hex"), { mode: 0o600 });
    this.secret = fs.readFileSync(sf, "utf8").trim();
    this.db = new DatabaseSync(path.join(root, "autobackend.sqlite"));
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS backends (id TEXT PRIMARY KEY, tenant TEXT NOT NULL, name TEXT NOT NULL, engine TEXT NOT NULL DEFAULT 'postgres', plan TEXT NOT NULL, status TEXT NOT NULL, expires_at INTEGER, mode TEXT NOT NULL DEFAULT 'direct', config TEXT NOT NULL DEFAULT '{}', schema TEXT NOT NULL DEFAULT '{"models":[],"relations":[]}', provisioned INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT 'paid', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS backends_tenant ON backends(tenant);
      CREATE TABLE IF NOT EXISTS backend_keys (id TEXT PRIMARY KEY, backend_id TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, hash TEXT NOT NULL, prefix TEXT NOT NULL, created_at INTEGER NOT NULL, last_used INTEGER);
      CREATE TABLE IF NOT EXISTS backend_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, backend_id TEXT NOT NULL, tenant TEXT NOT NULL, plan TEXT NOT NULL, billing TEXT NOT NULL, amount_cents INTEGER NOT NULL, reference TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, created_at INTEGER NOT NULL, decided_at INTEGER);
    `);
    this.pools = new Map(); this.datas = new Map();
  }
  async close() { for (const p of this.pools.values()) { try { await p.end?.(); } catch { /* ignoré */ } } this.pools.clear(); this.datas.clear(); this.db.close(); }
  url(id) { return `${this.publicBase}/ab/${id}`; }
  #pw(id) { return crypto.createHmac("sha256", this.secret).update(`ab-db:${id}`).digest("hex").slice(0, 40); }

  // ───────────── Offres et demandes ─────────────
  offers() {
    return { engines: Object.entries(ENGINES).map(([id, e]) => ({ id, ...e })), modes: Object.entries(MODES).map(([id, label]) => ({ id, label })),
      plans: Object.entries(BACKEND_PLANS).map(([id, p]) => ({ id, ...p, billing: Object.entries(BACKEND_BILLING).map(([b, v]) => ({ id: b, months: v.months, label: v.label, amountCents: backendAmountCents(id, b) })) })) };
  }
  quote({ plan, billing }) {
    if (!BACKEND_PLANS[plan]) throw new BackendError(422, `plan : ${Object.keys(BACKEND_PLANS).join(" | ")}.`, "BAD_PLAN");
    if (!BACKEND_BILLING[billing]) throw new BackendError(422, `billing : ${Object.keys(BACKEND_BILLING).join(" | ")}.`, "BAD_BILLING");
    return { plan, billing, months: BACKEND_BILLING[billing].months, amountCents: backendAmountCents(plan, billing) };
  }
  #request(id) {
    const r = this.db.prepare("SELECT * FROM backend_requests WHERE id = ?").get(id);
    return r && { id: `b${r.id}`, product: "autobackend", backendId: r.backend_id, tenant: r.tenant, plan: r.plan, billing: r.billing, months: BACKEND_BILLING[r.billing]?.months ?? 0, amountCents: r.amount_cents, creditCents: 0, reference: r.reference, phone: r.phone, status: r.status, createdAt: new Date(r.created_at).toISOString() };
  }
  #makeRequest(b, { plan, billing, reference = "", phone = "" }) {
    const q = this.quote({ plan, billing });
    this.db.prepare("DELETE FROM backend_requests WHERE backend_id = ? AND status = 'pending'").run(b.id);
    const r = this.db.prepare("INSERT INTO backend_requests (backend_id, tenant, plan, billing, amount_cents, reference, phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
      .run(b.id, b.tenant, plan, billing, q.amountCents, String(reference).slice(0, 120), String(phone).slice(0, 40), this.now());
    return this.#request(Number(r.lastInsertRowid));
  }
  async requestPlan(tenant, id, o = {}) {
    const b = this.#own(tenant, id), p = BACKEND_PLANS[o.plan];
    if (!p) throw new BackendError(422, `plan : ${Object.keys(BACKEND_PLANS).join(" | ")}.`, "BAD_PLAN");
    if (b.provisioned) {
      if (p.kind !== BACKEND_PLANS[b.plan].kind) throw new BackendError(422, "On ne peut pas passer d'une offre équipe à une offre SaaS (ou l'inverse) : créez un autre backend.", "KIND_CHANGE");
      const used = await this.#count(b, p.kind); if (used > p.limit) throw new BackendError(422, `Cette offre est trop petite : ${used} ${p.kind === "saas" ? "clients" : "utilisateurs"} existent déjà.`, "TOO_SMALL");
    }
    return this.#makeRequest(b, o);
  }
  listRequests(prefix = "", status = "pending") { return this.db.prepare("SELECT id FROM backend_requests WHERE status = ? ORDER BY id").all(status).map((r) => this.#request(r.id)).filter((r) => under(r.tenant, prefix)); }
  #pendingOf(rid, prefix) {
    const n = Number(String(rid).replace(/^b/, "")), r = Number.isInteger(n) ? this.#request(n) : null;
    if (!r || !under(r.tenant, prefix)) throw new BackendError(404, "Demande introuvable.", "NOT_FOUND");
    if (r.status !== "pending") throw new BackendError(409, "Cette demande est déjà traitée.", "DECIDED");
    return r;
  }
  async approveRequest(rid, prefix = "") {
    const r = this.#pendingOf(rid, prefix), b = this.#row(r.backendId), now = this.now(), acc = backendAccessOf(b, now);
    const exp = addMonths(acc.state === "active" && b.plan === r.plan && b.expires_at ? b.expires_at : now, r.months);
    this.db.prepare("UPDATE backends SET plan = ?, status = 'active', expires_at = ?, source = 'paid', updated_at = ? WHERE id = ?").run(r.plan, exp, now, b.id);
    this.db.prepare("UPDATE backend_requests SET status = 'approved', decided_at = ? WHERE id = ?").run(now, Number(String(r.id).slice(1)));
    await this.#provision(this.#row(b.id));
    return this.get(b.tenant, b.id);
  }
  rejectRequest(rid, prefix = "") {
    const r = this.#pendingOf(rid, prefix);
    this.db.prepare("UPDATE backend_requests SET status = 'rejected', decided_at = ? WHERE id = ?").run(this.now(), Number(String(r.id).slice(1)));
    return { id: r.id, status: "rejected" };
  }
  /** Administration : active/prolonge un backend sans paiement (offre, échéance). */
  async setPlan(id, { plan, expiresAt } = {}) {
    const b = this.#row(id); if (!b) throw new BackendError(404, "Backend introuvable.", "NOT_FOUND");
    if (!BACKEND_PLANS[plan]) throw new BackendError(422, `plan : ${Object.keys(BACKEND_PLANS).join(" | ")}.`, "BAD_PLAN");
    let exp = null;
    if (expiresAt !== undefined && expiresAt !== null) { exp = Date.parse(String(expiresAt)); if (!Number.isFinite(exp)) throw new BackendError(422, "expiresAt : date invalide (ex. 2027-03-31) ou null.", "BAD_DATE"); }
    this.db.prepare("UPDATE backends SET plan = ?, status = 'active', expires_at = ?, source = 'admin', updated_at = ? WHERE id = ?").run(plan, exp, this.now(), id);
    this.db.prepare("UPDATE backend_requests SET status = 'approved', decided_at = ? WHERE backend_id = ? AND status = 'pending'").run(this.now(), id); // activation manuelle : la demande est close
    await this.#provision(this.#row(id)); return this.get(b.tenant, id);
  }

  // ───────────── Backends ─────────────
  #row(id) { return this.db.prepare("SELECT * FROM backends WHERE id = ?").get(String(id)) ?? null; }
  #own(tenant, id) { const b = this.#row(id); if (!b || b.tenant !== tenant) throw new BackendError(404, "Backend introuvable.", "NOT_FOUND"); return b; }
  #view(b) {
    const acc = backendAccessOf(b, this.now()), p = BACKEND_PLANS[b.plan], schema = JSON.parse(b.schema);
    const pending = this.db.prepare("SELECT id FROM backend_requests WHERE backend_id = ? AND status = 'pending'").get(b.id);
    return { id: b.id, name: b.name, engine: b.engine, tenant: b.tenant, plan: b.plan, kind: p.kind, label: p.label, limit: p.limit, dbMb: p.dbMb, status: b.status, access: acc, mode: b.mode, config: JSON.parse(b.config),
      url: this.url(b.id), provisioned: !!b.provisioned, models: schema.models, relations: schema.relations, pending: pending ? this.#request(pending.id) : null,
      createdAt: new Date(b.created_at).toISOString(), updatedAt: new Date(b.updated_at).toISOString() };
  }
  get(tenant, id) { return this.#view(this.#own(tenant, id)); }
  list(tenant) { return this.db.prepare("SELECT * FROM backends WHERE tenant = ? ORDER BY id").all(tenant).map((b) => { const v = this.#view(b); return { id: v.id, name: v.name, engine: v.engine, plan: v.plan, kind: v.kind, status: v.status, access: v.access, mode: v.mode, url: v.url, updatedAt: v.updatedAt }; }); }
  listAll(prefix = "") { return this.db.prepare("SELECT * FROM backends ORDER BY id").all().filter((b) => under(b.tenant, prefix)).map((b) => { const v = this.#view(b); return { id: v.id, tenant: v.tenant, name: v.name, plan: v.plan, status: v.status, access: v.access, mode: v.mode, url: v.url, updatedAt: v.updatedAt }; }); }

  #cleanSchema({ models, relations } = {}) {
    if (!Array.isArray(models) || models.length > 100) throw new BackendError(422, "models : liste de 0 à 100 modèles.", "BAD_SCHEMA");
    const rel = Array.isArray(relations) ? relations : [];
    if (JSON.stringify({ models, rel }).length > 2_000_000) throw new BackendError(422, "Schéma trop volumineux.", "BAD_SCHEMA");
    return { models, relations: rel };
  }
  #cleanConfig(mode, config = {}) {
    if (!MODES[mode]) throw new BackendError(422, `mode : ${Object.keys(MODES).join(" | ")}.`, "BAD_MODE");
    const n = (v, d, lo, hi) => { const x = Number(v ?? d); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.trunc(x))) : d; };
    const c = config || {};
    return { connection: { pingIntervalMs: n(c.connection?.pingIntervalMs, 15000, 2000, 600000), timeoutMs: n(c.connection?.timeoutMs, 8000, 1000, 120000), failuresBeforeOffline: n(c.connection?.failuresBeforeOffline, 2, 1, 20), autoSwitch: c.connection?.autoSwitch !== false },
      sync: { intervalMs: n(c.sync?.intervalMs, 30000, 2000, 3600000), batchSize: n(c.sync?.batchSize, 200, 10, 1000), retryMs: n(c.sync?.retryMs, 10000, 1000, 600000), conflict: ["server-wins", "client-wins", "last-write-wins"].includes(c.sync?.conflict) ? c.sync.conflict : "last-write-wins" } };
  }
  /** Crée le backend (statut « pending ») et la demande d'abonnement ; la base n'est créée qu'à la validation du paiement. */
  create(tenant, { id, name, engine = "postgres", plan, billing = "monthly", mode = "direct", config, models = [], relations = [], reference = "", phone = "" } = {}) {
    if (!BACKEND_ID_RE.test(String(id ?? ""))) throw new BackendError(422, "Identifiant : 3 à 40 caractères (a-z, 0-9, tiret), commençant par une lettre.", "BAD_ID");
    if (RESERVED.has(id)) throw new BackendError(422, "Cet identifiant est réservé.", "RESERVED");
    if (!ENGINES[engine]) throw new BackendError(422, "Moteur inconnu.", "BAD_ENGINE");
    if (!ENGINES[engine].available) throw new BackendError(422, `${ENGINES[engine].label} : bientôt disponible. Choisissez PostgreSQL.`, "ENGINE_SOON");
    if (!BACKEND_PLANS[plan]) throw new BackendError(422, `plan : ${Object.keys(BACKEND_PLANS).join(" | ")}.`, "BAD_PLAN");
    if (this.#row(id)) throw new BackendError(409, "Cet identifiant est déjà pris.", "TAKEN");
    const nm = String(name ?? "").trim().slice(0, 80); if (!nm) throw new BackendError(422, "Le nom du serveur est obligatoire.", "BAD_NAME");
    const schema = this.#cleanSchema({ models, relations }), cfg = this.#cleanConfig(mode, config), now = this.now();
    this.#planCheck(schema, BACKEND_PLANS[plan].kind === "saas");
    this.db.prepare("INSERT INTO backends (id, tenant, name, engine, plan, status, mode, config, schema, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)").run(id, tenant, nm, engine, plan, mode, JSON.stringify(cfg), JSON.stringify(schema), now, now);
    const b = this.#row(id), request = this.#makeRequest(b, { plan, billing, reference, phone });
    return { backend: this.#view(this.#row(id)), request };
  }
  #planCheck(schema, saas) { try { new PgData({ pool: null, models: schema.models, relations: schema.relations, saas }); } catch (e) { throw new BackendError(422, `Modèles invalides : ${e.message}`, "BAD_SCHEMA"); } }
  settings(tenant, id, { name, mode, config } = {}) {
    const b = this.#own(tenant, id), nm = name === undefined ? b.name : String(name).trim().slice(0, 80);
    if (!nm) throw new BackendError(422, "Le nom du serveur est obligatoire.", "BAD_NAME");
    const m = mode ?? b.mode, cfg = this.#cleanConfig(m, config ?? JSON.parse(b.config));
    this.db.prepare("UPDATE backends SET name = ?, mode = ?, config = ?, updated_at = ? WHERE id = ?").run(nm, m, JSON.stringify(cfg), this.now(), id);
    return this.get(tenant, id);
  }
  /** Publie les modèles : (re)construit les tables (ajouts uniquement). Un backend en attente de paiement enregistre le schéma sans créer la base. */
  async setModels(tenant, id, input) {
    const b = this.#own(tenant, id), schema = this.#cleanSchema(input), saas = BACKEND_PLANS[b.plan].kind === "saas";
    this.#planCheck(schema, saas);
    this.#write(b);
    this.db.prepare("UPDATE backends SET schema = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(schema), this.now(), id);
    this.datas.delete(id);
    let report = null;
    if (b.provisioned) report = await (await this.data(id, { write: true, sync: false })).sync();
    return { backend: this.get(tenant, id), report };
  }
  #write(b) {
    const acc = backendAccessOf(b, this.now());
    if (acc.state === "pending") return; // brouillon : pas encore d'abonnement
    if (acc.state === "grace") throw new BackendError(402, "Votre offre a expiré : renouvelez-la pour modifier ce backend (il reste en lecture seule pendant 7 jours).", "PLAN_EXPIRED");
    if (acc.state === "expired") throw new BackendError(402, "Votre offre a expiré : ce backend est hors ligne. Renouvelez-la pour le remettre en ligne.", "PLAN_EXPIRED");
  }
  async #provision(b) {
    const db = dbName(b.id), pw = this.#pw(b.id);
    const has = async (sql, p) => (await this.adminPool.query(sql, p)).rows.length > 0;
    if (!(await has("SELECT 1 FROM pg_roles WHERE rolname = $1", [db]))) await this.adminPool.query(`CREATE ROLE "${db}" LOGIN PASSWORD '${pw}' NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 20`);
    else await this.adminPool.query(`ALTER ROLE "${db}" PASSWORD '${pw}'`);
    // PostgreSQL 16+ : le créateur d'un rôle n'a plus le droit d'en devenir propriétaire sans « SET » ; on s'accorde l'appartenance (sans effet pour un super-utilisateur).
    try { await this.adminPool.query(`GRANT "${db}" TO CURRENT_USER`); } catch { /* déjà membre ou superutilisateur */ }
    if (!(await has("SELECT 1 FROM pg_database WHERE datname = $1", [db]))) { await this.adminPool.query(`CREATE DATABASE "${db}" OWNER "${db}"`); await this.adminPool.query(`REVOKE CONNECT ON DATABASE "${db}" FROM PUBLIC`); }
    this.db.prepare("UPDATE backends SET provisioned = 1 WHERE id = ?").run(b.id);
    this.datas.delete(b.id); await this.data(b.id, { write: true });
  }
  async remove(tenant, id) {
    const b = this.#own(tenant, id), db = dbName(id);
    this.datas.delete(id); const pool = this.pools.get(id); this.pools.delete(id); try { await pool?.end?.(); } catch { /* ignoré */ }
    if (b.provisioned) { await this.adminPool.query(`DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`); await this.adminPool.query(`DROP ROLE IF EXISTS "${db}"`); }
    this.db.prepare("DELETE FROM backend_keys WHERE backend_id = ?").run(id);
    this.db.prepare("DELETE FROM backend_requests WHERE backend_id = ?").run(id);
    this.db.prepare("DELETE FROM backends WHERE id = ?").run(id);
    return { id };
  }

  // ───────────── Accès aux données ─────────────
  #pool(id) { let p = this.pools.get(id); if (!p) { p = this.poolFactory({ database: dbName(id), user: dbName(id), password: this.#pw(id) }); this.pools.set(id, p); } return p; }
  /** PgData d'un backend. `write:false` autorise la lecture pendant la période de grâce. */
  async data(id, { write = false, sync = true } = {}) {
    const b = this.#row(id); if (!b) throw new BackendError(404, "Backend introuvable.", "NOT_FOUND");
    const acc = backendAccessOf(b, this.now());
    if (acc.state === "pending" || !b.provisioned) throw new BackendError(402, "Ce backend n'est pas encore activé (paiement en attente de validation).", "NOT_ACTIVE");
    if (acc.state === "expired") throw new BackendError(402, "Ce backend est hors ligne : l'abonnement a expiré.", "PLAN_EXPIRED");
    if (write && acc.state === "grace") throw new BackendError(402, "Abonnement expiré : ce backend est en lecture seule.", "PLAN_EXPIRED");
    let d = this.datas.get(id);
    if (!d) { const s = JSON.parse(b.schema); d = new PgData({ pool: this.#pool(id), models: s.models, relations: s.relations, saas: BACKEND_PLANS[b.plan].kind === "saas" }); this.datas.set(id, d); if (sync) await d.sync(); }
    return d;
  }
  tenantOf(id) { return this.#row(id)?.tenant ?? null; }
  limitBytes(id) { return BACKEND_PLANS[this.#row(id).plan].dbMb * 1048576; }
  isSaas(id) { return BACKEND_PLANS[this.#row(id).plan].kind === "saas"; }
  settingsOf(id) { const b = this.#row(id); return b && { mode: b.mode, config: JSON.parse(b.config), kind: BACKEND_PLANS[b.plan].kind, name: b.name }; }
  async #q(id, sql, p) { const c = await this.#pool(id).connect(); try { return (await c.query(sql, p)).rows; } finally { c.release(); } }
  async #count(b, kind) { if (!b.provisioned) return 0; const [r] = await this.#q(b.id, kind === "saas" ? `SELECT COUNT(*)::text AS n FROM "_clients"` : `SELECT COUNT(*)::text AS n FROM "_users"`); return Number(r.n); }

  // ───────────── Clés d'API (serveur à serveur / scripts) ─────────────
  createKey(tenant, id, { name, role = "write" } = {}) {
    this.#own(tenant, id);
    if (!KEY_ROLES.includes(role)) throw new BackendError(422, `role : ${KEY_ROLES.join(" | ")}.`, "BAD_ROLE");
    const nm = String(name ?? "").trim().slice(0, 60); if (!nm) throw new BackendError(422, "Le nom de la clé est obligatoire.", "BAD_NAME");
    if (this.db.prepare("SELECT COUNT(*) AS n FROM backend_keys WHERE backend_id = ?").get(id).n >= 20) throw new BackendError(422, "20 clés au maximum par backend.", "TOO_MANY_KEYS");
    const secret = `bk_${crypto.randomBytes(24).toString("base64url")}`, kid = crypto.randomUUID();
    this.db.prepare("INSERT INTO backend_keys (id, backend_id, name, role, hash, prefix, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(kid, id, nm, role, sha(secret), secret.slice(0, 10), this.now());
    return { id: kid, name: nm, role, key: secret, note: "Conservez cette clé : elle ne sera plus affichée." };
  }
  listKeys(tenant, id) { this.#own(tenant, id); return this.db.prepare("SELECT id, name, role, prefix, created_at AS createdAt, last_used AS lastUsed FROM backend_keys WHERE backend_id = ? ORDER BY created_at").all(id).map((k) => ({ ...k, createdAt: new Date(k.createdAt).toISOString(), lastUsed: k.lastUsed ? new Date(k.lastUsed).toISOString() : null })); }
  revokeKey(tenant, id, kid) { this.#own(tenant, id); const r = this.db.prepare("DELETE FROM backend_keys WHERE id = ? AND backend_id = ?").run(String(kid), id); if (!r.changes) throw new BackendError(404, "Clé introuvable.", "NOT_FOUND"); return { id: String(kid) }; }

  // ───────────── Authentification d'une requête publique ─────────────
  #token(b, u) { const p = b64({ b: b.id, u: u.id, c: u.client, r: u.role, e: Math.floor(this.now() / 1000) + 12 * 3600 }); return `bka.${p}.${crypto.createHmac("sha256", this.secret).update(`${b.id}.${p}`).digest("base64url")}`; }
  /** Retourne { kind:"key"|"user", role:"read"|"write"|"admin", client, userId } ou lève 401. */
  authenticate(id, credential) {
    const c = String(credential ?? "").trim();
    if (c.startsWith("bka.")) {
      const [, p, sig] = c.split("."); const want = crypto.createHmac("sha256", this.secret).update(`${id}.${p}`).digest("base64url");
      if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) throw new BackendError(401, "Jeton invalide.", "BAD_TOKEN");
      let o; try { o = JSON.parse(Buffer.from(p, "base64url").toString()); } catch { throw new BackendError(401, "Jeton invalide.", "BAD_TOKEN"); }
      if (o.b !== id || o.e * 1000 < this.now()) throw new BackendError(401, "Jeton expiré : reconnectez-vous.", "TOKEN_EXPIRED");
      return { kind: "user", role: o.r === "admin" ? "admin" : o.r === "readonly" ? "read" : "write", userRole: o.r, client: o.c || "", userId: o.u };
    }
    if (c.startsWith("bk_")) {
      const k = this.db.prepare("SELECT * FROM backend_keys WHERE backend_id = ? AND hash = ?").get(id, sha(c));
      if (!k) throw new BackendError(401, "Clé d'API invalide.", "BAD_KEY");
      this.db.prepare("UPDATE backend_keys SET last_used = ? WHERE id = ?").run(this.now(), k.id);
      return { kind: "key", role: k.role, client: null, userId: null };
    }
    throw new BackendError(401, "Authentification requise : en-tête x-api-key ou Authorization: Bearer.", "NO_AUTH");
  }
  async login(id, { email, password } = {}) {
    const b = this.#row(id); if (!b) throw new BackendError(404, "Backend introuvable.", "NOT_FOUND");
    await this.data(id);
    const [u] = await this.#q(id, `SELECT * FROM "_users" WHERE lower(email) = lower($1)`, [String(email ?? "")]);
    if (!u || !u.active || !checkPw(password ?? "", u.pass_hash)) throw new BackendError(401, "Identifiants incorrects.", "BAD_LOGIN");
    if (u.client) { const [c] = await this.#q(id, `SELECT active FROM "_clients" WHERE id = $1`, [u.client]); if (!c || !c.active) throw new BackendError(403, "Ce client est désactivé.", "CLIENT_OFF"); }
    const user = { id: u.id, client: u.client, role: u.role };
    return { token: this.#token(b, user), expiresInSeconds: 12 * 3600, user: { id: u.id, email: u.email, name: u.name, role: u.role, client: u.client } };
  }

  // ───────────── Utilisateurs et clients (avec limites de l'offre) ─────────────
  #userView(u) { return { id: u.id, email: u.email, name: u.name, role: u.role, client: u.client, active: u.active, createdAt: new Date(u.created_at).toISOString() }; }
  async listUsers(id, { client = null } = {}) { await this.data(id); return (await this.#q(id, client === null ? `SELECT * FROM "_users" ORDER BY email` : `SELECT * FROM "_users" WHERE client = $1 ORDER BY email`, client === null ? [] : [client])).map((u) => this.#userView(u)); }
  async createUser(id, { email, name = "", password, role = "user", client = "" } = {}) {
    const b = this.#row(id); await this.data(id, { write: true });
    const saas = BACKEND_PLANS[b.plan].kind === "saas", em = String(email ?? "").trim();
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(em)) throw new BackendError(422, "Adresse e-mail invalide.", "BAD_EMAIL");
    if (typeof password !== "string" || password.length < 8 || password.length > 200) throw new BackendError(422, "Mot de passe : 8 caractères minimum.", "BAD_PASSWORD");
    if (!ROLES.includes(role)) throw new BackendError(422, `role : ${ROLES.join(" | ")}.`, "BAD_ROLE");
    let cl = String(client ?? "");
    if (saas) {
      if (!cl) { if (role === "admin") cl = ""; else throw new BackendError(422, "En mode SaaS, un utilisateur appartient à un client (champ client).", "CLIENT_REQUIRED"); }
      if (cl && !(await this.#q(id, `SELECT 1 FROM "_clients" WHERE id = $1`, [cl])).length) throw new BackendError(404, "Client introuvable.", "NOT_FOUND");
    } else {
      cl = "";
      const n = await this.#count(b, "team"), max = BACKEND_PLANS[b.plan].limit;
      if (n >= max) throw new BackendError(402, `Limite atteinte : votre offre autorise ${max} utilisateurs. Passez à une offre supérieure.`, "USER_LIMIT");
    }
    const uid = crypto.randomUUID();
    try { await this.#q(id, `INSERT INTO "_users" (id, client, email, name, role, pass_hash) VALUES ($1,$2,$3,$4,$5,$6)`, [uid, cl, em, String(name).slice(0, 80), role, hashPw(password)]); }
    catch (e) { if (e.code === "23505") throw new BackendError(409, "Cette adresse e-mail existe déjà.", "EMAIL_TAKEN"); throw e; }
    return this.#userView((await this.#q(id, `SELECT * FROM "_users" WHERE id = $1`, [uid]))[0]);
  }
  async updateUser(id, uid, { password, role, active, name } = {}) {
    await this.data(id, { write: true }); const [u] = await this.#q(id, `SELECT * FROM "_users" WHERE id = $1`, [String(uid)]); if (!u) throw new BackendError(404, "Utilisateur introuvable.", "NOT_FOUND");
    if (role !== undefined && !ROLES.includes(role)) throw new BackendError(422, `role : ${ROLES.join(" | ")}.`, "BAD_ROLE");
    if (password !== undefined && (typeof password !== "string" || password.length < 8)) throw new BackendError(422, "Mot de passe : 8 caractères minimum.", "BAD_PASSWORD");
    await this.#q(id, `UPDATE "_users" SET role = $2, active = $3, name = $4, pass_hash = $5 WHERE id = $1`, [u.id, role ?? u.role, active === undefined ? u.active : !!active, name === undefined ? u.name : String(name).slice(0, 80), password === undefined ? u.pass_hash : hashPw(password)]);
    return this.#userView((await this.#q(id, `SELECT * FROM "_users" WHERE id = $1`, [u.id]))[0]);
  }
  async deleteUser(id, uid) { await this.data(id, { write: true }); const r = await this.#q(id, `DELETE FROM "_users" WHERE id = $1 RETURNING id`, [String(uid)]); if (!r.length) throw new BackendError(404, "Utilisateur introuvable.", "NOT_FOUND"); return { id: String(uid) }; }
  async listClients(id) { await this.data(id); return (await this.#q(id, `SELECT id, name, active, created_at FROM "_clients" ORDER BY name`)).map((c) => ({ id: c.id, name: c.name, active: c.active, createdAt: new Date(c.created_at).toISOString() })); }
  async createClient(id, { name, adminEmail, adminPassword } = {}) {
    const b = this.#row(id); await this.data(id, { write: true });
    if (BACKEND_PLANS[b.plan].kind !== "saas") throw new BackendError(422, "Les clients concernent uniquement les offres SaaS.", "NOT_SAAS");
    const nm = String(name ?? "").trim().slice(0, 80); if (!nm) throw new BackendError(422, "Le nom du client est obligatoire.", "BAD_NAME");
    const n = await this.#count(b, "saas"), max = BACKEND_PLANS[b.plan].limit;
    if (n >= max) throw new BackendError(402, `Limite atteinte : votre offre autorise ${max} clients. Passez à une offre supérieure.`, "CLIENT_LIMIT");
    const cid = crypto.randomUUID(); await this.#q(id, `INSERT INTO "_clients" (id, name) VALUES ($1,$2)`, [cid, nm]);
    const out = { id: cid, name: nm, active: true };
    if (adminEmail) out.admin = await this.createUser(id, { email: adminEmail, password: adminPassword, role: "admin", client: cid, name: nm });
    return out;
  }
  async setClientActive(id, cid, active) { await this.data(id, { write: true }); const r = await this.#q(id, `UPDATE "_clients" SET active = $2 WHERE id = $1 RETURNING id`, [String(cid), !!active]); if (!r.length) throw new BackendError(404, "Client introuvable.", "NOT_FOUND"); return { id: String(cid), active: !!active }; }
  async deleteClient(id, cid) {
    await this.data(id, { write: true }); const d = await this.data(id, { write: true });
    const [c] = await this.#q(id, `SELECT id FROM "_clients" WHERE id = $1`, [String(cid)]); if (!c) throw new BackendError(404, "Client introuvable.", "NOT_FOUND");
    for (const p of d.plans.values()) await this.#q(id, `DELETE FROM ${JSON.stringify(p.table)} WHERE "_client" = $1`, [c.id]);
    await this.#q(id, `DELETE FROM "_users" WHERE client = $1`, [c.id]); await this.#q(id, `DELETE FROM "_tombstones" WHERE client = $1`, [c.id]); await this.#q(id, `DELETE FROM "_clients" WHERE id = $1`, [c.id]);
    return { id: c.id };
  }
  async usage(tenant, id) {
    const b = this.#own(tenant, id), p = BACKEND_PLANS[b.plan];
    if (!b.provisioned) return { provisioned: false, limit: p.limit, kind: p.kind };
    const d = await this.data(id), size = await d.dbSize(), n = await this.#count(b, p.kind);
    return { provisioned: true, kind: p.kind, limit: p.limit, used: n, dbBytes: size, dbLimitBytes: p.dbMb * 1048576 };
  }
}
export { BerkiosDataError };
