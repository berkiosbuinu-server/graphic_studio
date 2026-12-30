// BERKIOS GRAPHIC Studio — logique de l'hébergement (v0.7.276)
//
// Pilote le plan de contrôle `berkios_server` (client-serveur/berkios-server/control-api.mjs) et prépare
// la chaîne Excel Cloud (analyse → plan → provisionnement → importation).
// Ce module n'utilise pas le DOM : il est testable avec `node --test`.
//
// Connexion : le Studio s'authentifie avec la SESSION du compte BERKIOS (identifiant + mot de passe, voir account.ts).
// L'utilisateur ne saisit aucun jeton ; le jeton d'administration du serveur est réservé à l'exploitation et
// ne passe jamais par le Studio. Chaque compte ne voit et ne gère que ses propres applications (contrôlé par le serveur).
import { sessionToken } from "./account.ts";

export type HostedStatus = "created" | "running" | "stopped" | "failed" | string;

export interface HostedApp { id: string; name: string; status: HostedStatus; createdAt?: string; updatedAt?: string }
export interface HostedAppStatus { id: string; name: string; registered: HostedStatus; container: string; health: string | null; url: string }
export interface DeployResult { id: string; url: string; status: string; adminKey?: string; writeKey?: string; warnings?: string[]; note?: string }
export interface Connection { baseUrl: string; token: string }

export type HostingErrorKind = "not-configured" | "network" | "timeout" | "unauthorized" | "client" | "server";
export class HostingError extends Error {
  readonly kind: HostingErrorKind;
  readonly status: number;
  constructor(kind: HostingErrorKind, message: string, status = 0) { super(message); this.name = "HostingError"; this.kind = kind; this.status = status; }
}

// ───────────── Identifiants et adresses ─────────────
/** Même règle que `validateAppId` côté serveur (docker-spec.mjs) : le Studio refuse avant l'envoi. */
export const APP_ID_RE = /^[a-z][a-z0-9-]{2,39}$/;
export function isValidAppId(id: string): boolean { return APP_ID_RE.test(id) && !id.includes("--") && !id.endsWith("-"); }

/** Propose un identifiant valide à partir d'un nom de projet (« Gestion Clients é » → « gestion-clients-e »). */
export function slugifyAppId(name: string): string {
  let s = String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!s) s = "application";
  if (!/^[a-z]/.test(s)) s = `app-${s}`;
  s = s.slice(0, 40).replace(/-+$/g, "");
  while (s.length < 3) s += "x";
  return s;
}

/** Valide l'adresse du plan de contrôle. HTTP n'est toléré que pour une machine locale (127.0.0.1, localhost, ::1). */
export function normalizeServerUrl(input: string): { ok: true; url: string } | { ok: false; reason: string } {
  const raw = String(input ?? "").trim();
  if (!raw) return { ok: false, reason: "Saisissez l’adresse du serveur." };
  let url: URL;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return { ok: false, reason: "Adresse invalide." }; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "Seules les adresses http(s) sont acceptées." };
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol === "http:" && !local) return { ok: false, reason: "Une adresse distante doit utiliser HTTPS : votre session ne doit pas circuler en clair." };
  if (url.username || url.password) return { ok: false, reason: "N’intégrez ni identifiant ni mot de passe dans l’adresse." };
  return { ok: true, url: url.origin + url.pathname.replace(/\/+$/, "") };
}

export function parseOrigins(text: string): { origins: string[]; rejected: string[] } {
  const origins: string[] = [], rejected: string[] = [];
  for (const part of String(text ?? "").split(/[\s,;]+/)) {
    const v = part.trim().replace(/\/+$/, "");
    if (!v) continue;
    try { const u = new URL(v); if ((u.protocol === "https:" || u.protocol === "http:") && u.origin === v) { if (!origins.includes(v)) origins.push(v); continue; } } catch { /* rejeté ci-dessous */ }
    rejected.push(v);
  }
  return { origins, rejected };
}

// ───────────── Connexion (session du compte BERKIOS) ─────────────
export const DEFAULT_SERVER_URL = "https://server.berkios.online";
const URL_KEY = "berkios.graphic.hosting.url.v1";
function local(): Storage | null { try { return globalThis.localStorage ?? null; } catch { return null; } }

export function savedServerUrl(): string { try { return local()?.getItem(URL_KEY) || DEFAULT_SERVER_URL; } catch { return DEFAULT_SERVER_URL; } }
export function saveServerUrl(url: string) { try { local()?.setItem(URL_KEY, url); } catch { /* facultatif */ } }
/** Jeton envoyé au serveur d'hébergement = session du compte BERKIOS connecté (vide si personne n'est connecté). */
export function currentToken(): string { return sessionToken(); }
export function currentConnection(): Connection | null {
  const baseUrl = savedServerUrl(), token = currentToken();
  return baseUrl && token ? { baseUrl, token } : null;
}

// ───────────── Requêtes ─────────────
interface CallOptions { raw?: Blob | ArrayBuffer | Uint8Array; text?: boolean }
async function call<T>(conn: Connection | null, method: string, path: string, body?: unknown, timeoutMs = 30000, opts: CallOptions = {}): Promise<T> {
  if (!conn || !conn.baseUrl || !conn.token) throw new HostingError("not-configured", "Connectez-vous d’abord au serveur d’hébergement.");
  const headers: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${conn.token}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.raw !== undefined) headers["Content-Type"] = "application/octet-stream";
  let response: Response;
  try {
    response = await fetch(`${conn.baseUrl}/admin/v1${path}`, { method, headers, body: opts.raw !== undefined ? (opts.raw as BodyInit) : body !== undefined ? JSON.stringify(body) : undefined, credentials: "omit", signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new HostingError("timeout", "Le serveur met trop de temps à répondre. Le déploiement peut être toujours en cours : actualisez la liste avant de réessayer.");
    throw new HostingError("network", "Serveur injoignable. Vérifiez l’adresse, votre connexion, et que le serveur autorise l’origine du Studio (BERKIOS_SERVER_CORS_ORIGINS).");
  }
  let data: { data?: unknown; error?: { message?: string } } = {};
  if (opts.text && response.ok) return (await response.text()) as unknown as T;
  try { data = await response.json() as typeof data; } catch { /* corps vide */ }
  if (!response.ok) {
    const message = data.error?.message || `Requête refusée (code ${response.status}).`;
    if (response.status === 401) throw new HostingError("unauthorized", "Session expirée ou refusée : reconnectez-vous à votre compte BERKIOS.", 401);
    if (response.status >= 500) throw new HostingError("server", response.status === 502 ? `Docker a refusé l’opération. ${message}` : message, response.status);
    throw new HostingError("client", message, response.status);
  }
  return data.data as T;
}

/** Vérifie l'adresse (route publique /health) puis le jeton (route protégée). */
export async function testConnection(conn: Connection): Promise<{ apps: number }> {
  let health: Response;
  try { health = await fetch(`${conn.baseUrl}/admin/v1/health`, { credentials: "omit", signal: AbortSignal.timeout(8000) }); }
  catch { throw new HostingError("network", "Serveur injoignable. Vérifiez l’adresse, et que le serveur autorise l’origine du Studio (BERKIOS_SERVER_CORS_ORIGINS)."); }
  if (!health.ok) throw new HostingError("client", "Cette adresse ne répond pas comme un serveur BERKIOS d’hébergement.", health.status);
  const apps = await listApps(conn);
  return { apps: apps.length };
}

export const listApps = (c: Connection | null) => call<HostedApp[]>(c, "GET", "/apps");
export const appStatus = (c: Connection | null, id: string) => call<HostedAppStatus>(c, "GET", `/apps/${encodeURIComponent(id)}`);
export const deployApp = (c: Connection | null, input: { id: string; name: string; project: BackendSpec; corsOrigins: string[] }) => call<DeployResult>(c, "POST", "/apps", input, 180000);
export const updateSchema = (c: Connection | null, id: string, project: BackendSpec) => call<{ id: string; status: string; warnings?: string[] }>(c, "PUT", `/apps/${encodeURIComponent(id)}/project`, { project }, 120000);
export const controlApp = (c: Connection | null, id: string, action: "start" | "stop" | "restart") => call<{ id: string; status: string }>(c, "POST", `/apps/${encodeURIComponent(id)}/${action}`, {}, 60000);
export const removeApp = (c: Connection | null, id: string, purge: boolean) => call<{ id: string; removed: boolean; dataPurged: boolean }>(c, "DELETE", `/apps/${encodeURIComponent(id)}${purge ? "?purge=true" : ""}`, undefined, 120000);
export async function appLogs(c: Connection | null, id: string, tail = 200): Promise<string> {
  return (await call<{ logs: string }>(c, "GET", `/apps/${encodeURIComponent(id)}/logs?tail=${Math.min(1000, Math.max(1, Math.trunc(tail) || 200))}`)).logs ?? "";
}

// ───────────── Excel Cloud (exécuté sur le serveur) ─────────────
export type CloudState = "prepared" | "dry_run" | "running" | "completed" | "interrupted" | "failed";
export interface CloudCapabilities { analyzer: boolean; postgres: { configured: boolean; reachable: boolean; error?: string }; maxUploadBytes: number; formats: string[] }
export interface CloudField { field: string; sourceHeader: string; excelColumn: string; inferredTypes: string[]; nullable: boolean; primaryKeyCandidate: boolean; primaryKeyConfidence: string | null; sensitive: boolean }
export type SensitiveMode = "reject" | "hash" | "discard";
export const SENSITIVE_MODES: readonly SensitiveMode[] = ["reject", "hash", "discard"];
export const SENSITIVE_MODE_LABELS: Record<SensitiveMode, string> = { reject: "Rejeter la ligne", hash: "Hacher (scrypt)", discard: "Ne pas importer la valeur" };
export interface CloudPlanField { name: string; sourceHeader: string; type: string; nullable: boolean; sensitive: boolean; sensitiveMode?: SensitiveMode | null }
export interface CloudProtectedFields { fields: Array<{ table: string; field: string; sourceHeader: string; mode: SensitiveMode; valuesProtected: number; rowsRejected: number }>; algorithm: { name: string; ln: number; r: number; p: number } | null; plaintextStored: boolean }
export interface CloudPlanTable { sourceId: string; sourceSheet: string; table: string; primaryKey: string; generatedPrimaryKey: boolean; fields: CloudPlanField[] }
export interface CloudIssue { excelRow: number; code: string; message: string; severity?: string }
export interface CloudReportSummary {
  status: string; durationMs: number; generatedAt: string; protectedFields?: CloudProtectedFields | null;
  summary: { sheets: number; rowsRead: number; rowsValid: number; rowsRejected: number; rowsWarned: number; rowsImported?: number; rejectionsByCode: Record<string, number> };
  tables: Array<{ sheet: string; table: string; rows: { read: number; emptySkipped: number; valid: number; rejected: number; warnings: number }; imported: { total: number } | null; rejected: { total: number; items: CloudIssue[] }; warningTotal: number }>;
  relations: { declared: unknown; suggestions: CloudRelation[]; foreignKeys: Array<{ name?: string; child?: string; field?: string; parent?: string; status: string; reason?: string }> };
  verification: Array<{ table: string; expected: number; rowMapEntries: number; recordsMatchingRowMap: number; ok: boolean }>;
}
export interface CloudRelation { name?: string; from: { source: string; field: string }; to: { source: string; field?: string }; coverage?: number; orphanValues?: number }
export interface CloudOptions { tenant: string; mapping: Record<string, { table?: string; primaryKeyField?: string; fields?: Record<string, { name?: string; type?: string; nullable?: boolean; sensitiveMode?: SensitiveMode }> }>; relations: CloudRelation[]; orphanPolicy: "reject" | "warn"; rejectIdenticalRows: boolean }
export interface CloudImport {
  id: string; tenant: string; fileName: string; state: CloudState; error: string | null; createdAt: string; updatedAt: string; options: CloudOptions;
  progress: { table: string; done: number; total: number; at: number } | null; workbookPurged?: boolean;
  analysis: { workbook: { sheetCount: number; formulaCount: number; vbaPresent: boolean; brokenDefinedNameCount: number }; readiness: { status: string; requiresHumanMapping: boolean }; diagnostics: Array<{ severity: string; code: string; sheet?: string; message: string }>; tables: Array<{ id: string; name: string; dataRowCount: number; fields: CloudField[] }> };
  plan: { schema: string; warnings: string[]; tables: CloudPlanTable[] };
  dryRun: CloudReportSummary | null; report: CloudReportSummary | null;
}
export const MAX_CLOUD_UPLOAD_FALLBACK = 50 * 1024 * 1024;
export const cloudCapabilities = (c: Connection | null) => call<CloudCapabilities>(c, "GET", "/excel-cloud/capabilities");
export const uploadWorkbook = (c: Connection | null, file: Blob, name: string) => call<{ workbookId: string; fileName: string; size: number }>(c, "PUT", `/excel-cloud/workbooks?name=${encodeURIComponent(name)}`, undefined, 300000, { raw: file });
export const createCloudImport = (c: Connection | null, input: { workbookId: string; tenant: string } & Partial<Omit<CloudOptions, "tenant">>) => call<CloudImport>(c, "POST", "/excel-cloud/imports", input, 120000);
export const getCloudImport = (c: Connection | null, id: string) => call<CloudImport>(c, "GET", `/excel-cloud/imports/${encodeURIComponent(id)}`);
export const updateCloudImport = (c: Connection | null, id: string, patch: Partial<CloudOptions>) => call<CloudImport>(c, "PUT", `/excel-cloud/imports/${encodeURIComponent(id)}`, patch, 60000);
export const dryRunCloudImport = (c: Connection | null, id: string) => call<CloudImport>(c, "POST", `/excel-cloud/imports/${encodeURIComponent(id)}/dry-run`, {}, 300000);
export const startCloudImport = (c: Connection | null, id: string) => call<CloudImport>(c, "POST", `/excel-cloud/imports/${encodeURIComponent(id)}/start`, { confirm: true });
/** Vérifie un secret contre l'empreinte stockée. Le serveur répond seulement « valide / non valide » (jamais l'empreinte). */
export const verifyCloudSecret = (c: Connection | null, id: string, input: { table: string; field: string; key: string; secret: string; by?: string }) =>
  call<{ valid: boolean }>(c, "POST", `/excel-cloud/imports/${encodeURIComponent(id)}/verify-secret`, input);
export const deleteCloudImport = (c: Connection | null, id: string) => call<{ id: string; removed: boolean }>(c, "DELETE", `/excel-cloud/imports/${encodeURIComponent(id)}`);
export const listCloudImports = (c: Connection | null) => call<Array<{ id: string; tenant: string; fileName: string; state: CloudState; error: string | null; updatedAt: string }>>(c, "GET", "/excel-cloud/imports");
export const cloudReportMarkdown = (c: Connection | null, id: string, kind: "dry-run" | "final") => call<string>(c, "GET", `/excel-cloud/imports/${encodeURIComponent(id)}/report?kind=${kind}&format=md`, undefined, 60000, { text: true });

export const CLOUD_STATE_LABELS: Record<CloudState, { label: string; tone: "ok" | "warn" | "bad" | "idle" }> = {
  prepared: { label: "Plan prêt", tone: "idle" }, dry_run: { label: "Simulation faite", tone: "warn" }, running: { label: "Importation en cours", tone: "warn" },
  completed: { label: "Terminée", tone: "ok" }, interrupted: { label: "Interrompue", tone: "warn" }, failed: { label: "Échec", tone: "bad" },
};
export const PG_TYPES = ["TEXT", "NUMERIC", "INTEGER", "BIGINT", "BOOLEAN", "DATE", "TIMESTAMPTZ", "JSONB"] as const;

/** Vérifie le fichier avant envoi : extension, taille ; le serveur recontrôle le contenu. */
export function checkWorkbookFile(file: { name: string; size: number }, maxBytes: number): string | null {
  if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) return "Format non pris en charge : choisissez un fichier .xlsx, .xlsm ou .xls.";
  if (file.size === 0) return "Ce fichier est vide.";
  if (file.size > maxBytes) return `Fichier trop volumineux (${(file.size / 1048576).toFixed(1)} Mo) : ${Math.round(maxBytes / 1048576)} Mo au maximum sur ce serveur.`;
  return null;
}

/** Construit la modification de mapping pour une clé primaire ou un type de colonne, sans perdre le reste. */
export function withMapping(current: CloudOptions["mapping"], sourceId: string, change: { primaryKeyField?: string | null; field?: { key: string; type?: string; nullable?: boolean; sensitiveMode?: SensitiveMode } }): CloudOptions["mapping"] {
  const next = JSON.parse(JSON.stringify(current ?? {})) as CloudOptions["mapping"];
  const t = (next[sourceId] ??= {});
  if (change.primaryKeyField !== undefined) { if (change.primaryKeyField) t.primaryKeyField = change.primaryKeyField; else delete t.primaryKeyField; }
  if (change.field) { const f = ((t.fields ??= {})[change.field.key] ??= {}); if (change.field.type !== undefined) f.type = change.field.type; if (change.field.nullable !== undefined) f.nullable = change.field.nullable; if (change.field.sensitiveMode !== undefined) { if (change.field.sensitiveMode === "reject") delete f.sensitiveMode; else f.sensitiveMode = change.field.sensitiveMode; } }
  return next;
}

// ───────────── Projet → backend ─────────────
export interface BackendSpec { name: string; dataModels: unknown[]; dataRelations: unknown[] }
interface ProjectLike { name?: string; dataModels?: Array<{ name?: string; fields?: unknown[] }>; dataRelations?: unknown[]; excelWorkbook?: Record<string, unknown>; excelTables?: Array<Record<string, unknown>>; mode?: string }

/** Ne transmet au serveur que les modèles et relations : jamais les composants, médias, code ni données Excel. */
export function backendSpecOf(project: ProjectLike): BackendSpec {
  return { name: String(project.name || "application"), dataModels: Array.isArray(project.dataModels) ? project.dataModels : [], dataRelations: Array.isArray(project.dataRelations) ? project.dataRelations : [] };
}

export interface ReadinessItem { level: "ok" | "warn" | "blocker"; text: string }
export interface Readiness { canDeploy: boolean; items: ReadinessItem[]; payloadBytes: number }
export const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024; // limite du plan de contrôle
export const MAX_MODELS = 200;

export function deployReadiness(project: ProjectLike): Readiness {
  const spec = backendSpecOf(project);
  const items: ReadinessItem[] = [];
  const n = spec.dataModels.length;
  const payloadBytes = new TextEncoder().encode(JSON.stringify({ project: spec })).length;
  if (n === 0) items.push({ level: "blocker", text: "Le projet n’a aucun modèle de données : il n’y a rien à exposer par l’API. Créez-en dans « Sources de données »." });
  else if (n > MAX_MODELS) items.push({ level: "blocker", text: `Trop de modèles (${n}) : ${MAX_MODELS} au maximum.` });
  else items.push({ level: "ok", text: `${n} modèle${n > 1 ? "s" : ""} de données seront exposés en API REST (${spec.dataRelations.length} relation${spec.dataRelations.length > 1 ? "s" : ""}).` });
  const empty = (spec.dataModels as Array<{ name?: string; fields?: unknown[] }>).filter((m) => !Array.isArray(m?.fields) || m.fields.length === 0).map((m) => m?.name || "sans nom");
  if (empty.length) items.push({ level: "warn", text: `Modèle${empty.length > 1 ? "s" : ""} sans champ : ${empty.slice(0, 5).join(", ")}.` });
  if (payloadBytes > MAX_PAYLOAD_BYTES) items.push({ level: "blocker", text: "Le schéma dépasse 4 Mo : le serveur le refusera." });
  if (project.mode === "excel" || project.excelWorkbook) items.push({ level: "warn", text: "Les feuilles et formules Excel ne sont pas hébergées par cette voie : seul le schéma de données l’est. Pour héberger les lignes d’un classeur, utilisez l’onglet « Excel Cloud »." });
  items.push({ level: "ok", text: "Les composants, médias et le code de l’application ne quittent pas votre machine." });
  return { canDeploy: !items.some((i) => i.level === "blocker"), items, payloadBytes };
}

// ───────────── Affichage ─────────────
export const STATUS_LABELS: Record<string, { label: string; tone: "ok" | "warn" | "bad" | "idle" }> = {
  running: { label: "En ligne", tone: "ok" }, stopped: { label: "Arrêtée", tone: "idle" }, created: { label: "Créée", tone: "warn" }, failed: { label: "Échec", tone: "bad" },
};
export function statusInfo(status: string) { return STATUS_LABELS[status] ?? { label: status || "Inconnu", tone: "idle" as const }; }

export function describeError(error: unknown): string {
  if (error instanceof HostingError) return error.message;
  return error instanceof Error ? error.message : "Erreur inconnue.";
}

/** Contenu d'un fichier de clés à télécharger : les clés ne sont affichées qu'une fois par le serveur. */
export function keysFileText(app: { id: string; url: string }, keys: { adminKey?: string; writeKey?: string }): string {
  return [`# BERKIOS — clés d'API de « ${app.id} »`, `# Générées le ${new Date().toISOString()}. Conservez ce fichier dans un gestionnaire de secrets.`, `URL=${app.url}`, `ADMIN_KEY=${keys.adminKey ?? ""}`, `WRITE_KEY=${keys.writeKey ?? ""}`, ""].join("\n");
}

// ───────────── Excel Cloud (chaîne de commandes) ─────────────
export interface CloudStep { id: string; title: string; where: "studio" | "poste" | "serveur"; detail: string; command?: string }
const quote = (v: string) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(v) ? v : `"${v.replace(/(["\\$`])/g, "\\$1")}"`);

export function isValidTenant(t: string): boolean { return /^[a-z][a-z0-9-]{2,39}$/.test(t) && !t.includes("--") && !t.endsWith("-"); }

export function cloudSteps(opts: { workbook: string; tenant: string }): CloudStep[] {
  const wb = opts.workbook || "classeur.xlsx";
  const base = wb.replace(/\.(xlsx|xlsm|xls)$/i, "");
  const analysis = `${base}.cloud-analysis.json`, plan = `${base}.cloud-plan.json`;
  return [
    { id: "analyze", title: "Analyser le classeur", where: "poste", detail: "Détecte les tableaux, clés candidates et formules. Rien n’est envoyé nulle part ; aucune macro n’est exécutée.", command: `npm run cloud:analyze -- ${quote(wb)} --out ${quote(analysis)}` },
    { id: "plan", title: "Établir le plan de tables", where: "poste", detail: "Produit le plan PostgreSQL (tables, types, clés). Relisez-le et corrigez le mapping avant de continuer.", command: `npm run cloud:plan -- ${quote(analysis)} --tenant ${opts.tenant} --mapping mapping.json --out ${quote(plan)}` },
    { id: "provision", title: "Créer le schéma PostgreSQL", where: "serveur", detail: "provisionCloudSchema(pool, plan) s’exécute côté serveur, avec un rôle PostgreSQL autorisé à créer les tables _berkios_*." },
    { id: "dry-run", title: "Simuler l’importation", where: "poste", detail: "Valide tout en mémoire : doublons, données invalides, références orphelines. Aucune connexion, aucune écriture.", command: `npm run cloud:import -- ${quote(wb)} --analysis ${quote(analysis)} --plan ${quote(plan)} --relations relations.json --dry-run` },
    { id: "import", title: "Importer les lignes", where: "serveur", detail: "Écriture par lots transactionnels, reprise possible après interruption. Relancez la même commande pour reprendre.", command: `DATABASE_URL=postgres://… npm run cloud:import -- ${quote(wb)} --analysis ${quote(analysis)} --plan ${quote(plan)} --relations relations.json` },
  ];
}

export interface WorkbookSummary { sheets: number; tables: Array<{ name: string; rows: number; columns: number }>; formulas: number; hasVba: boolean }
/** Résumé du classeur converti dans le projet (même source que la grille Excel du Studio). */
export function summarizeWorkbook(project: ProjectLike): WorkbookSummary | null {
  const wb = project.excelWorkbook as { sheets?: Array<{ name?: string; cells?: Record<string, { value?: unknown }> }>; vbaPresent?: boolean } | undefined;
  if (!wb || !Array.isArray(wb.sheets) || wb.sheets.length === 0) return null;
  let formulas = 0;
  for (const s of wb.sheets) for (const c of Object.values(s.cells ?? {})) { const v = c?.value; if (v && typeof v === "object" && "formula" in (v as object) && (v as { formula?: unknown }).formula) formulas++; }
  const tables = (project.excelTables ?? []).map((t) => ({ name: String(t.name ?? "Feuille"), rows: Array.isArray(t.rows) ? t.rows.length : 0, columns: Array.isArray(t.columns) ? t.columns.length : 0 }));
  return { sheets: wb.sheets.length, tables, formulas, hasVba: wb.vbaPresent === true };
}
export { call as hostingCall };
