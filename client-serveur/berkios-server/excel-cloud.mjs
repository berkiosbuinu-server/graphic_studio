// berkios_server — service Excel Cloud : téléversement d'un classeur, analyse, plan PostgreSQL, simulation, importation.
//
// Tout s'exécute SUR LE SERVEUR : le Studio n'envoie que le classeur et des choix de mapping ; il ne voit jamais
// l'adresse ni les identifiants de PostgreSQL (BERKIOS_EXCELCLOUD_DATABASE_URL, lue uniquement ici).
// Le moteur (excel_engine/src/cloud) est réutilisé tel quel : une seule logique, la même que le CLI.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

export class CloudApiError extends Error { constructor(status, message, code, extra = {}) { super(message); this.status = status; this.code = code; Object.assign(this, extra); } }
const IDENT_RE = /^[a-z_][a-z0-9_]{0,62}$/;
const MAX_FAILS = 5, FAIL_WINDOW_MS = 15 * 60_000, MAX_PER_MINUTE = 60;

const ENGINE_DIR = new URL("../../excel_engine/src/cloud/", import.meta.url);
export const DEFAULT_MAX_UPLOAD = 50 * 1024 * 1024;
const EXT = new Set([".xlsx", ".xlsm", ".xls"]);
const ID_RE = /^[0-9a-f]{32}$/, SHA_RE = /^[0-9a-f]{64}$/;
const TENANT_RE = /^[a-z][a-z0-9-]{2,39}$/;
const ORPHANS = new Set(["reject", "warn"]);
const STATES = ["prepared", "dry_run", "running", "completed", "interrupted", "failed"];

/** Retire d'un message toute adresse de base de données avant de l'envoyer au Studio. */
export const redact = (text) => String(text ?? "").replace(/postgres(?:ql)?:\/\/\S+/gi, "[adresse masquée]").replace(/password=\S+/gi, "password=[masqué]").slice(0, 600);

function magicOk(buf, ext) {
  if (ext === ".xls") return buf.length > 8 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  return buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 3 || buf[2] === 5);
}
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const writeJson = (file, data) => { const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file); };

export class ExcelCloudService {
  /**
   * @param {{ dataRoot:string, createPool?:()=>Promise<object|null>, engine?:object, xlsx?:object, maxUploadBytes?:number, batchSize?:number, log?:Function }} o
   * `createPool` renvoie un pool compatible `pg.Pool` (ou null si PostgreSQL n'est pas configuré). `engine` et `xlsx` sont injectables (tests).
   */
  constructor({ dataRoot, createPool = async () => null, engine, xlsx, maxUploadBytes = DEFAULT_MAX_UPLOAD, batchSize, secretHash, log = () => {} }) {
    this.root = path.join(path.resolve(dataRoot), "excel-cloud");
    fs.mkdirSync(path.join(this.root, "workbooks"), { recursive: true }); fs.mkdirSync(path.join(this.root, "imports"), { recursive: true });
    this.createPool = createPool; this.xlsx = xlsx; this.maxUploadBytes = maxUploadBytes; this.batchSize = batchSize; this.secretHash = secretHash; this.log = log; this._engine = engine;
    this.db = new DatabaseSync(path.join(this.root, "excel-cloud.sqlite"));
    this.db.exec("CREATE TABLE IF NOT EXISTS imports (id TEXT PRIMARY KEY, tenant TEXT NOT NULL, file_name TEXT NOT NULL, workbook_id TEXT NOT NULL, stored_name TEXT NOT NULL, state TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
    // Journal des vérifications de secrets : persistant, pour que le verrou survive à un redémarrage ou à un déploiement.
    this.db.exec("CREATE TABLE IF NOT EXISTS verify_log (id INTEGER PRIMARY KEY AUTOINCREMENT, import_id TEXT NOT NULL, bucket TEXT NOT NULL, at INTEGER NOT NULL, failed INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS verify_log_bucket ON verify_log (bucket, at); CREATE INDEX IF NOT EXISTS verify_log_import ON verify_log (import_id, at);");
    // Un redémarrage du serveur interrompt les importations en cours : elles restent reprenables (lots déjà validés conservés en base).
    this.db.prepare("UPDATE imports SET state = 'interrupted', error = ?, updated_at = ? WHERE state = 'running'").run("Le serveur a redémarré pendant l'importation. Relancez-la : elle reprend après le dernier lot validé.", new Date().toISOString());
    this.jobs = new Map(); // id → { promise, progress }
  }
  close() { this.db.close(); }

  // ───────────── Vérification d'un secret haché ─────────────
  /**
   * Répond uniquement « valide / non valide » : jamais l'empreinte, jamais « inconnu » ≠ « mauvais » (même réponse, même durée).
   * Verrou : 5 échecs par enregistrement sur 15 minutes, 60 essais par minute et par importation.
   */
  async verifySecret(id, { table, field, key, secret, by } = {}) {
    const row = this.#row(id);
    if (row.state !== "completed") throw new CloudApiError(409, "La vérification n'est disponible qu'après une importation terminée.", "STATE");
    if (typeof table !== "string" || typeof field !== "string" || typeof key !== "string" || typeof secret !== "string" || !key || !secret) throw new CloudApiError(422, "table, field, key et secret sont requis (texte non vide).", "VERIFY");
    if (secret.length > 1024 || key.length > 512) throw new CloudApiError(422, "Valeur trop longue.", "VERIFY");
    const plan = this.#read(id, "plan.json");
    const t = plan?.tables.find((x) => x.table === table);
    const f = t?.fields.find((x) => x.name === field);
    if (!t || !f || f.sensitiveMode !== "hash") throw new CloudApiError(422, "Ce champ n'est pas un champ haché de cette importation.", "VERIFY");
    // Colonne de recherche : la clé primaire issue d'Excel par défaut ; sinon (`by`) n'importe quelle colonne NON protégée de la table.
    // Table à clé générée : `by` est obligatoire (ex. une colonne « email » ou « identifiant »).
    if (by !== undefined && (typeof by !== "string" || !by)) throw new CloudApiError(422, "by doit être un nom de colonne.", "VERIFY");
    if (by === undefined && t.generatedPrimaryKey) throw new CloudApiError(422, "Cette table n'a pas de clé issue d'Excel : précisez la colonne de recherche (by), par exemple « email » ou « identifiant ».", "VERIFY");
    const lookup = by ?? t.primaryKey;
    const lookupField = t.fields.find((x) => x.name === lookup);
    if (!(lookupField ? !lookupField.sensitiveMode : t.generatedPrimaryKey && lookup === "id")) throw new CloudApiError(422, "Colonne de recherche inconnue ou protégée.", "VERIFY");
    if (![lookup, field, plan.schema].every((n) => IDENT_RE.test(n)) || !IDENT_RE.test(t.table)) throw new CloudApiError(500, "Plan invalide.", "INTERNAL");
    // Limitation de débit persistante (SQLite). La tentative est comptée comme un échec AVANT la vérification :
    // des essais simultanés ne peuvent donc pas dépasser la limite ; un succès efface ensuite les échecs de l'enregistrement.
    const now = Date.now(), bucket = `${id}|${table}|${lookup}|${key}`;
    this.db.prepare("DELETE FROM verify_log WHERE at < ?").run(now - FAIL_WINDOW_MS);
    const fails = this.db.prepare("SELECT at FROM verify_log WHERE bucket = ? AND failed = 1 AND at >= ? ORDER BY at").all(bucket, now - FAIL_WINDOW_MS);
    if (fails.length >= MAX_FAILS) throw new CloudApiError(429, "Trop d'échecs pour cet enregistrement : réessayez plus tard.", "RATE_LIMITED", { retryAfter: Math.max(1, Math.ceil((FAIL_WINDOW_MS - (now - fails[0].at)) / 1000)) });
    if (this.db.prepare("SELECT COUNT(*) AS n FROM verify_log WHERE import_id = ? AND at >= ?").get(id, now - 60_000).n >= MAX_PER_MINUTE) throw new CloudApiError(429, "Trop de vérifications : réessayez dans une minute.", "RATE_LIMITED", { retryAfter: 60 });
    const entry = Number(this.db.prepare("INSERT INTO verify_log (import_id, bucket, at, failed) VALUES (?, ?, ?, 1)").run(id, bucket, now).lastInsertRowid);
    const refund = () => this.db.prepare("DELETE FROM verify_log WHERE id = ?").run(entry); // une panne de base ne doit pas verrouiller un utilisateur
    const pool = await this.createPool().catch((e) => { refund(); throw new CloudApiError(503, `PostgreSQL inaccessible : ${redact(e.message)}`, "NO_PG"); });
    if (!pool) { refund(); throw new CloudApiError(503, "PostgreSQL n'est pas configuré sur le serveur (BERKIOS_EXCELCLOUD_DATABASE_URL).", "NO_PG"); }
    const secrets = await import(new URL("secrets.mjs", ENGINE_DIR).href);
    let stored = null;
    try {
      const client = await pool.connect();
      try {
        const r = await client.query(`SELECT "${field}" AS h FROM "${plan.schema}"."${t.table}" WHERE "${lookup}"::text = $1 LIMIT 2`, [key]);
        if (r.rows.length > 1) { refund(); throw new CloudApiError(409, `Plusieurs enregistrements ont ${lookup} = « ${key} » : choisissez une colonne de recherche unique.`, "AMBIGUOUS_KEY"); }
        stored = r.rows[0]?.h ?? null;
      } finally { client.release(); }
    } catch (e) { if (e instanceof CloudApiError) throw e; this.log(`excel-cloud: verify ${id}: ${e?.message ?? e}`); refund(); throw new CloudApiError(503, "Vérification momentanément impossible.", "NO_PG"); }
    finally { await pool.end?.().catch(() => {}); }
    // Enregistrement absent ou sans secret : on calcule quand même une empreinte factice pour que la durée ne trahisse rien.
    this.dummyHash ??= await secrets.hashSecret("berkios-dummy-secret", this.secretHash);
    const valid = await secrets.verifySecret(secret, stored ?? this.dummyHash) && stored !== null;
    if (valid) this.db.prepare("UPDATE verify_log SET failed = 0 WHERE bucket = ?").run(bucket);
    return { valid };
  }

  async #engine() {
    if (this._engine) return this._engine;
    const load = async (f) => import(new URL(f, ENGINE_DIR).href);
    const [analyzer, plan, importer] = await Promise.all([load("analyzer.mjs"), load("cloud-engine.mjs"), load("importer.mjs")]);
    return (this._engine = { ...analyzer, ...plan, ...importer });
  }
  #analyzerAvailable() {
    if (this.xlsx) return true;
    try { createRequire(new URL("../../excel_engine/", import.meta.url))("xlsx"); return true; } catch { return false; }
  }

  async capabilities() {
    let postgres = { configured: false, reachable: false };
    try {
      const pool = await this.createPool();
      if (pool) {
        postgres.configured = true;
        try { await pool.query?.("SELECT 1"); postgres.reachable = true; } catch (e) { postgres.error = redact(e.message); }
        await pool.end?.().catch(() => {});
      }
    } catch (e) { postgres.error = redact(e.message); }
    return { analyzer: this.#analyzerAvailable(), postgres, maxUploadBytes: this.maxUploadBytes, formats: [...EXT] };
  }

  // ───────────── Fichiers ─────────────
  /** Le classeur est rangé sous son nom d'origine (dans un dossier propre à son empreinte) : les rapports affichent un nom lisible. */
  #wbPath(workbookId, storedName) { return path.join(this.root, "workbooks", workbookId, storedName); }
  /** Vrai si le plan hache ou ignore au moins un champ sensible : le classeur contient alors des secrets en clair. */
  #hasProtected(plan) { return Boolean(plan?.tables?.some((t) => t.fields.some((f) => f.sensitiveMode === "hash" || f.sensitiveMode === "discard"))); }
  #workbookPresent(row) { return fs.existsSync(this.#wbPath(row.workbook_id, row.stored_name)); }
  #requireWorkbook(row) { if (!this.#workbookPresent(row)) throw new CloudApiError(409, "Le classeur a été supprimé du serveur après l'importation (il contenait des valeurs sensibles). Téléversez-le de nouveau pour créer une nouvelle importation.", "WORKBOOK_DELETED"); }
  /** Supprime le classeur en clair, sauf si une autre importation non terminée en dépend encore. */
  #purgeWorkbook(row) {
    const others = this.db.prepare("SELECT COUNT(*) AS n FROM imports WHERE workbook_id = ? AND id != ? AND state != 'completed'").get(row.workbook_id, row.id).n;
    if (others) return false;
    fs.rmSync(path.join(this.root, "workbooks", row.workbook_id), { recursive: true, force: true });
    return true;
  }
  #storedName(workbookId) {
    const dir = path.join(this.root, "workbooks", workbookId);
    return fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => EXT.has(path.extname(f).toLowerCase())) : undefined;
  }
  saveWorkbook(buffer, fileName) {
    const raw = path.basename(String(fileName || "").replace(/\\/g, "/"));
    const ext = path.extname(raw).toLowerCase();
    const name = `${raw.slice(0, raw.length - ext.length).replace(/[^\p{L}\p{N} ._()-]/gu, "_").replace(/^\.+/, "").slice(0, 100) || "classeur"}${ext}`;
    if (!EXT.has(ext)) throw new CloudApiError(415, "Format non pris en charge : utilisez .xlsx, .xlsm ou .xls.", "FORMAT");
    if (!buffer?.length) throw new CloudApiError(400, "Le fichier est vide.", "EMPTY");
    if (buffer.length > this.maxUploadBytes) throw new CloudApiError(413, `Classeur trop volumineux (${Math.round(this.maxUploadBytes / 1048576)} Mo au maximum).`, "TOO_LARGE");
    if (!magicOk(buffer, ext)) throw new CloudApiError(415, "Ce fichier n'est pas un classeur Excel valide (contenu inattendu).", "BAD_CONTENT");
    const workbookId = crypto.createHash("sha256").update(buffer).digest("hex");
    const dir = path.join(this.root, "workbooks", workbookId);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const existing = this.#storedName(workbookId);
    if (!existing) { const file = path.join(dir, name), tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, buffer, { mode: 0o600 }); fs.renameSync(tmp, file); }
    return { workbookId, fileName: name, size: buffer.length };
  }

  // ───────────── Importations ─────────────
  #dir(id) { if (!ID_RE.test(String(id))) throw new CloudApiError(404, "Importation introuvable.", "NOT_FOUND"); return path.join(this.root, "imports", id); }
  #row(id) { this.#dir(id); const r = this.db.prepare("SELECT * FROM imports WHERE id = ?").get(id); if (!r) throw new CloudApiError(404, "Importation introuvable.", "NOT_FOUND"); return r; }
  #setState(id, state, error = null) { this.db.prepare("UPDATE imports SET state = ?, error = ?, updated_at = ? WHERE id = ?").run(state, error, new Date().toISOString(), id); }
  #file(id, name) { return path.join(this.#dir(id), name); }
  #read(id, name) { const f = this.#file(id, name); return fs.existsSync(f) ? readJson(f) : null; }

  #validateOptions(raw, previous = {}) {
    const o = { ...previous };
    if (raw.tenant !== undefined) { const t = String(raw.tenant).trim().toLowerCase(); if (!TENANT_RE.test(t) || t.includes("--") || t.endsWith("-")) throw new CloudApiError(422, "Identifiant d'entreprise invalide : 3 à 40 caractères, minuscules, chiffres et tirets.", "TENANT"); o.tenant = t; }
    if (raw.mapping !== undefined) { if (!raw.mapping || typeof raw.mapping !== "object" || Array.isArray(raw.mapping)) throw new CloudApiError(422, "mapping doit être un objet.", "MAPPING"); o.mapping = raw.mapping; }
    if (raw.relations !== undefined) { if (!Array.isArray(raw.relations) || raw.relations.length > 200) throw new CloudApiError(422, "relations doit être un tableau (200 au maximum).", "RELATIONS"); o.relations = raw.relations; }
    if (raw.orphanPolicy !== undefined) { if (!ORPHANS.has(raw.orphanPolicy)) throw new CloudApiError(422, "orphanPolicy doit valoir reject ou warn.", "OPTIONS"); o.orphanPolicy = raw.orphanPolicy; }
    if (raw.rejectIdenticalRows !== undefined) o.rejectIdenticalRows = Boolean(raw.rejectIdenticalRows);
    return { tenant: o.tenant, mapping: o.mapping ?? {}, relations: o.relations ?? [], orphanPolicy: o.orphanPolicy ?? "reject", rejectIdenticalRows: o.rejectIdenticalRows ?? false };
  }

  /** Construit le plan depuis l'analyse stockée ; toute erreur de mapping revient au Studio en clair (422). */
  async #buildPlan(analysis, options) {
    const engine = await this.#engine();
    try { return engine.buildCloudSchemaPlan(analysis, { tenantId: options.tenant, mapping: options.mapping }); }
    catch (e) { throw new CloudApiError(422, redact(e.message), "PLAN"); }
  }

  async create({ workbookId, tenant, ...rest }) {
    if (!SHA_RE.test(String(workbookId))) throw new CloudApiError(422, "workbookId invalide : téléversez d'abord le classeur.", "WORKBOOK");
    const stored = this.#storedName(workbookId);
    if (!stored) throw new CloudApiError(404, "Classeur introuvable sur le serveur : téléversez-le de nouveau.", "WORKBOOK");
    const options = this.#validateOptions({ tenant, ...rest });
    if (!options.tenant) throw new CloudApiError(422, "Identifiant d'entreprise requis.", "TENANT");
    const engine = await this.#engine();
    if (!this.#analyzerAvailable()) throw new CloudApiError(503, "La lecture des classeurs n'est pas installée sur le serveur (paquet « xlsx » : npm install dans excel_engine/).", "NO_XLSX");
    let analysis;
    try { analysis = engine.analyzeExcelWorkbook(this.#wbPath(workbookId, stored), this.xlsx ? { xlsx: this.xlsx } : {}); }
    catch (e) { throw new CloudApiError(422, `Analyse impossible : ${redact(e.message)}`, "ANALYZE"); }
    if (!analysis.tables?.length) throw new CloudApiError(422, "Aucun tableau de données n'a été détecté dans ce classeur.", "NO_TABLES");
    const plan = await this.#buildPlan(analysis, options);
    const id = crypto.randomBytes(16).toString("hex"), now = new Date().toISOString();
    const fileName = stored;
    fs.mkdirSync(this.#dir(id), { recursive: true, mode: 0o700 });
    writeJson(this.#file(id, "analysis.json"), analysis); writeJson(this.#file(id, "options.json"), options); writeJson(this.#file(id, "plan.json"), plan);
    this.db.prepare("INSERT INTO imports (id, tenant, file_name, workbook_id, stored_name, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'prepared', ?, ?)").run(id, options.tenant, fileName, workbookId, stored, now, now);
    return this.get(id);
  }

  /** Modifie mapping, relations ou options : le plan est recalculé et toute simulation précédente est invalidée. */
  async update(id, raw) {
    const row = this.#row(id);
    if (["running", "completed"].includes(row.state)) throw new CloudApiError(409, row.state === "running" ? "Une importation est en cours : attendez sa fin." : "Cette importation est terminée : créez-en une nouvelle.", "STATE");
    const options = this.#validateOptions(raw, this.#read(id, "options.json"));
    const analysis = this.#read(id, "analysis.json");
    const plan = await this.#buildPlan(analysis, options);
    writeJson(this.#file(id, "options.json"), options); writeJson(this.#file(id, "plan.json"), plan);
    for (const f of ["dry-run.json", "report.json"]) fs.rmSync(this.#file(id, f), { force: true });
    this.db.prepare("UPDATE imports SET tenant = ? WHERE id = ?").run(options.tenant, id);
    this.#setState(id, "prepared");
    return this.get(id);
  }

  async dryRun(id) {
    const row = this.#row(id);
    if (row.state === "running") throw new CloudApiError(409, "Une importation est en cours.", "STATE");
    if (row.state === "completed") throw new CloudApiError(409, "Cette importation est déjà terminée.", "STATE");
    this.#requireWorkbook(row);
    const engine = await this.#engine();
    const { report } = await this.#scan(id, row, engine, true);
    writeJson(this.#file(id, "dry-run.json"), report);
    if (row.state !== "interrupted") this.#setState(id, "dry_run");
    return this.get(id);
  }

  async #scan(id, row, engine, dryRun) {
    const analysis = this.#read(id, "analysis.json"), plan = this.#read(id, "plan.json"), o = this.#read(id, "options.json");
    try {
      const report = await engine.importExcelToPostgres(null, plan, analysis, { workbookPath: this.#wbPath(row.workbook_id, row.stored_name), relations: o.relations, orphanPolicy: o.orphanPolicy, rejectIdenticalRows: o.rejectIdenticalRows, dryRun, ...(this.xlsx ? { xlsx: this.xlsx } : {}) });
      return { report };
    } catch (e) { throw this.#mapEngineError(e); }
  }

  #mapEngineError(e) {
    if (e instanceof CloudApiError) return e;
    const code = e?.code;
    const status = { IMPORT_IN_PROGRESS: 409, IMPORT_ALREADY_DONE: 409, RESUME_MISMATCH: 409, SCHEMA_MISSING: 409, STALE_ANALYSIS: 409, CONFIG: 422 }[code] ?? 500;
    if (status === 500) { this.log(`excel-cloud: ${e?.stack || e}`); return new CloudApiError(500, "Erreur interne pendant le traitement du classeur.", "INTERNAL"); }
    return new CloudApiError(status, redact(e.message), code);
  }

  /** Démarre (ou reprend) l'importation réelle en arrière-plan. Exige une simulation à jour et une confirmation explicite. */
  async start(id, { confirm } = {}) {
    const row = this.#row(id);
    if (confirm !== true) throw new CloudApiError(400, "Confirmation requise (confirm: true) : l'importation écrit dans PostgreSQL.", "CONFIRM");
    if (this.jobs.has(id) || row.state === "running") throw new CloudApiError(409, "Cette importation est déjà en cours.", "STATE");
    if (row.state === "completed") throw new CloudApiError(409, "Cette importation est déjà terminée.", "STATE");
    this.#requireWorkbook(row);
    const dry = this.#read(id, "dry-run.json");
    if (!dry) throw new CloudApiError(409, "Lancez d'abord la simulation : elle contrôle doublons, valeurs invalides et références avant toute écriture.", "NO_DRY_RUN");
    if (!dry.summary.rowsValid) throw new CloudApiError(409, "La simulation ne trouve aucune ligne valide à importer. Corrigez le classeur ou le mapping.", "NOTHING_TO_IMPORT");
    const pool = await this.createPool().catch((e) => { throw new CloudApiError(503, `PostgreSQL inaccessible : ${redact(e.message)}`, "NO_PG"); });
    if (!pool) throw new CloudApiError(503, "PostgreSQL n'est pas configuré sur le serveur (BERKIOS_EXCELCLOUD_DATABASE_URL).", "NO_PG");
    const engine = await this.#engine();
    const job = { progress: null };
    this.jobs.set(id, job);
    this.#setState(id, "running");
    job.promise = this.#run(id, row, pool, engine, job).finally(() => this.jobs.delete(id));
    return this.get(id);
  }

  async #run(id, row, pool, engine, job) {
    const analysis = this.#read(id, "analysis.json"), plan = this.#read(id, "plan.json"), o = this.#read(id, "options.json");
    try {
      await engine.provisionCloudSchema(pool, plan);
      const result = await engine.importExcelToPostgres(pool, plan, analysis, {
        workbookPath: this.#wbPath(row.workbook_id, row.stored_name), relations: o.relations, orphanPolicy: o.orphanPolicy, rejectIdenticalRows: o.rejectIdenticalRows, ...(this.batchSize ? { batchSize: this.batchSize } : {}), ...(this.secretHash ? { secretHash: this.secretHash } : {}), ...(this.xlsx ? { xlsx: this.xlsx } : {}),
        onProgress: ({ table, done, total }) => { job.progress = { table, done, total, at: Date.now() }; },
      });
      writeJson(this.#file(id, "report.json"), result);
      if (result.status === "completed") {
        this.#setState(id, "completed");
        // Les valeurs sensibles ne vivent plus que sous forme d'empreintes : le classeur en clair n'a plus de raison d'être sur le serveur.
        if (this.#hasProtected(plan)) { try { this.#purgeWorkbook(row); } catch (e) { this.log(`excel-cloud: suppression du classeur ${id}: ${e?.message ?? e}`); } }
      }
      else if (result.status === "interrupted") this.#setState(id, "interrupted", "Importation interrompue : relancez-la pour reprendre après le dernier lot validé.");
      else this.#setState(id, "failed", "Le contrôle de cohérence a échoué : consultez le rapport.");
    } catch (e) {
      const known = e?.code && ["IMPORT_IN_PROGRESS", "IMPORT_ALREADY_DONE", "RESUME_MISMATCH", "SCHEMA_MISSING", "STALE_ANALYSIS", "CONFIG"].includes(e.code);
      if (!known) this.log(`excel-cloud: import ${id}: ${e?.stack || e}`);
      this.#setState(id, e?.resumable ? "interrupted" : "failed", redact(known || e?.resumable ? e.message : `Échec de l'importation : ${e?.message ?? e}`));
    } finally { await pool.end?.().catch(() => {}); }
  }

  /** Attend la fin du travail en cours (tests, arrêt propre). */
  async idle(id) { await this.jobs.get(id)?.promise; }

  // ───────────── Lecture ─────────────
  list() { return this.db.prepare("SELECT id, tenant, file_name AS fileName, state, error, created_at AS createdAt, updated_at AS updatedAt FROM imports ORDER BY created_at DESC LIMIT 100").all(); }

  get(id) {
    const row = this.#row(id), analysis = this.#read(id, "analysis.json"), plan = this.#read(id, "plan.json"), dry = this.#read(id, "dry-run.json"), rep = this.#read(id, "report.json");
    const summarize = (r) => r && { status: r.status, summary: r.summary, tables: r.tables.map((t) => ({ sheet: t.sheet, table: t.table, rows: t.rows, imported: t.imported, rejected: { total: t.rejected.total, items: t.rejected.items.slice(0, 15) }, warningTotal: t.warningDetails.total })), protectedFields: r.protectedFields ?? null, relations: { declared: r.relations.declared, suggestions: r.relations.suggestions, foreignKeys: r.relations.foreignKeys }, verification: r.verification, durationMs: r.durationMs, run: r.run, generatedAt: r.generatedAt };
    return {
      id, tenant: row.tenant, fileName: row.file_name, state: row.state, error: row.error, createdAt: row.created_at, updatedAt: row.updated_at,
      workbookPurged: !this.#workbookPresent(row), options: this.#read(id, "options.json"), progress: this.jobs.get(id)?.progress ?? null,
      analysis: {
        workbook: analysis.workbook, readiness: analysis.readiness, diagnostics: analysis.diagnostics.slice(0, 100),
        tables: analysis.tables.map((t) => ({ id: t.id, name: t.name, dataRowCount: t.dataRowCount, fields: t.fields.map((f) => ({ field: f.field, sourceHeader: f.sourceHeader, excelColumn: f.excelColumn, inferredTypes: f.inferredTypes, nullable: f.nullable, primaryKeyCandidate: Boolean(f.primaryKeyCandidate), primaryKeyConfidence: f.primaryKeyConfidence ?? null, sensitive: Boolean(f.sensitive) })) })),
      },
      plan: { schema: plan.schema, warnings: plan.warnings, tables: plan.tables.map((t) => ({ sourceId: t.sourceId, sourceSheet: t.sourceSheet, table: t.table, primaryKey: t.primaryKey, generatedPrimaryKey: t.generatedPrimaryKey, fields: t.fields.map((f) => ({ name: f.name, sourceHeader: f.sourceHeader, type: f.type, nullable: f.nullable, sensitive: Boolean(f.sensitive), sensitiveMode: f.sensitiveMode ?? (f.sensitive ? "reject" : null) })) })) },
      dryRun: summarize(dry), report: summarize(rep),
    };
  }

  fullReport(id, kind) {
    this.#row(id);
    const r = this.#read(id, kind === "dry-run" ? "dry-run.json" : "report.json");
    if (!r) throw new CloudApiError(404, "Rapport indisponible.", "NO_REPORT");
    return r;
  }
  async markdownReport(id, kind) { const engine = await this.#engine(); return engine.renderImportReportMarkdown(this.fullReport(id, kind)); }

  remove(id) {
    const row = this.#row(id);
    if (row.state === "running" || this.jobs.has(id)) throw new CloudApiError(409, "Une importation est en cours : attendez sa fin.", "STATE");
    const plan = this.#read(id, "plan.json");
    this.db.prepare("DELETE FROM imports WHERE id = ?").run(id);
    fs.rmSync(this.#dir(id), { recursive: true, force: true });
    if (this.#hasProtected(plan)) this.#purgeWorkbook(row);
    return { id, removed: true, databaseUntouched: true };
  }
}

/** Fabrique de pool PostgreSQL de production : `pg` est chargé à la demande ; l'URL ne sort jamais de ce module. */
export function pgPoolFactory(url) {
  if (!url) return async () => null;
  return async () => {
    let pg;
    try { pg = await import("pg"); } catch { throw new Error("Le paquet « pg » n'est pas installé sur le serveur (npm install pg dans client-serveur/)."); }
    return new (pg.default?.Pool || pg.Pool)({ connectionString: url, max: 2, connectionTimeoutMillis: 8000 });
  };
}
