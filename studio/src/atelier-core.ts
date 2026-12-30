// BERKIOS GRAPHIC Studio — Atelier ExcelPro : logique réseau et session (v0.7.306)
//
// La conversion d'un classeur Excel en projet BERKIOS n'est PAS une fonction publique du Studio : elle appartient à l'atelier.
// Elle n'est disponible que si (1) le Studio est la version desktop (Tauri) avec son Bridge, (2) il a été fabriqué avec
// VITE_ATELIER=1 (installateur publié dans la console admin ExcelPro) et (3) l'utilisateur est connecté avec un compte
// ADMINISTRATEUR du serveur ExcelPro. Ce module n'utilise pas le DOM : il est testable avec `node --test`.
import { machineId } from "./account.ts";

export const DEFAULT_EXCELPRO_API_URL = "https://excelpro-api.berkios.online";

function env(name: string): string {
  try {
    const e = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return e?.[name]?.trim() ?? "";
  } catch { return ""; }
}
export const EXCELPRO_API_URL: string = (env("VITE_EXCELPRO_API_URL") || DEFAULT_EXCELPRO_API_URL).replace(/\/+$/, "");
/** Vrai seulement pour l'installateur de l'atelier (publié dans la console admin). Le Studio public est fabriqué sans. */
export const ATELIER_BUILD: boolean = env("VITE_ATELIER") === "1";

const SESSION_KEY = "berkios.atelier.session.v1";
const USER_KEY = "berkios.atelier.user.v1";
const NAME_KEY = "berkios.atelier.machine-name.v1";

function store(): Storage | null { try { return globalThis.localStorage ?? null; } catch { return null; } }
const read = (k: string) => { try { return store()?.getItem(k) ?? ""; } catch { return ""; } };
const write = (k: string, v: string) => { try { store()?.setItem(k, v); } catch { /* stockage indisponible */ } };
const remove = (k: string) => { try { store()?.removeItem(k); } catch { /* stockage indisponible */ } };

export type AtelierErrorKind = "network" | "unauthorized" | "forbidden" | "conflict" | "notfound" | "client" | "server";
export class AtelierError extends Error {
  readonly kind: AtelierErrorKind; readonly status: number;
  constructor(kind: AtelierErrorKind, message: string, status = 0) { super(message); this.name = "AtelierError"; this.kind = kind; this.status = status; }
}

// ───────────── Session ─────────────
export interface AtelierSession { token: string; email: string }
export function atelierSession(): AtelierSession | null {
  const token = read(SESSION_KEY); const email = read(USER_KEY);
  return token && email ? { token, email } : null;
}
export function atelierLogout() { remove(SESSION_KEY); remove(USER_KEY); }
export function machineName(): string { return read(NAME_KEY) || "Poste atelier"; }
export function setMachineName(name: string) { write(NAME_KEY, name.trim().slice(0, 120) || "Poste atelier"); }

/** Le Studio courant peut-il servir d'atelier ? (build atelier + desktop). Ne dit rien de la connexion. */
export function atelierAvailable(desktop: { isDesktop?: boolean } | undefined, build: boolean = ATELIER_BUILD): boolean {
  return build && desktop?.isDesktop === true;
}
/** Conversion Excel autorisée : atelier disponible ET session administrateur. */
export function atelierUnlocked(desktop: { isDesktop?: boolean } | undefined, build: boolean = ATELIER_BUILD): boolean {
  return atelierAvailable(desktop, build) && atelierSession() !== null;
}

// ───────────── Requêtes ─────────────
type Fetch = typeof fetch;
interface Req { method?: "GET" | "POST" | "PUT" | "DELETE"; json?: unknown; form?: FormData; auth?: boolean; timeoutMs?: number; fetchImpl?: Fetch }

async function request(path: string, o: Req = {}): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (o.auth !== false) {
    const s = atelierSession();
    if (!s) throw new AtelierError("unauthorized", "Connectez-vous à l'atelier ExcelPro.", 401);
    headers.Authorization = `Bearer ${s.token}`;
  }
  let body: BodyInit | undefined;
  if (o.json !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(o.json); }
  if (o.form) body = o.form;
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), o.timeoutMs ?? 30000);
  let res: Response;
  try { res = await (o.fetchImpl ?? fetch)(EXCELPRO_API_URL + path, { method: o.method ?? "GET", headers, body, signal: ctrl.signal }); }
  catch { throw new AtelierError("network", "Serveur ExcelPro injoignable. Vérifiez la connexion Internet."); }
  finally { clearTimeout(timer); }
  if (res.ok) return res;
  let detail = ""; try { const j = await res.json() as { detail?: unknown }; detail = typeof j.detail === "string" ? j.detail : ""; } catch { /* corps non JSON */ }
  if (res.status === 401) { atelierLogout(); throw new AtelierError("unauthorized", "Session expirée : reconnectez-vous.", 401); }
  if (res.status === 403) throw new AtelierError("forbidden", detail || "Réservé à l'administrateur.", 403);
  if (res.status === 404) throw new AtelierError("notfound", detail || "Introuvable.", 404);
  if (res.status === 409) throw new AtelierError("conflict", detail || "Action impossible dans l'état actuel.", 409);
  throw new AtelierError(res.status >= 500 ? "server" : "client", detail || `Erreur ${res.status}`, res.status);
}
const jsonOf = async <T>(res: Response) => await res.json() as T;

export async function atelierLogin(email: string, password: string, fetchImpl?: Fetch): Promise<AtelierSession> {
  const res = await request("/auth/login", { method: "POST", json: { email: email.trim(), password }, auth: false, fetchImpl });
  const r = await jsonOf<{ token: string; role: string }>(res);
  if (r.role !== "admin") throw new AtelierError("forbidden", "Ce compte n'est pas un compte administrateur ExcelPro : la conversion est réservée à l'atelier.", 403);
  write(SESSION_KEY, r.token); write(USER_KEY, email.trim().toLowerCase());
  return { token: r.token, email: email.trim().toLowerCase() };
}

/** Revérifie la session (rôle toujours administrateur ?). Efface la session sinon. Hors ligne : on la garde. */
export async function atelierVerify(fetchImpl?: Fetch): Promise<boolean> {
  if (!atelierSession()) return false;
  try {
    const me = await jsonOf<{ role: string }>(await request("/auth/me", { fetchImpl }));
    if (me.role !== "admin") { atelierLogout(); return false; }
    return true;
  } catch (e) {
    if (e instanceof AtelierError && e.kind === "network") return true;
    atelierLogout(); return false;
  }
}

// ───────────── Bridge local ─────────────
export interface BridgeProbe { ok: boolean; version: string | null; capabilities: string[] }
export async function probeBridge(desktop: { bridgeUrl?: string } | undefined, fetchImpl: Fetch = fetch): Promise<BridgeProbe> {
  const none: BridgeProbe = { ok: false, version: null, capabilities: [] };
  if (!desktop?.bridgeUrl) return none;
  try {
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetchImpl(`${desktop.bridgeUrl.replace(/\/+$/, "")}/health`, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
    if (!res.ok) return none;
    const h = await res.json() as { status?: string; version?: string; capabilities?: unknown };
    if (h.status !== "ready") return none;
    return { ok: true, version: typeof h.version === "string" ? h.version : null, capabilities: Array.isArray(h.capabilities) ? h.capabilities.map(String) : [] };
  } catch { return none; }
}

export interface HeartbeatInput { studioVersion: string; platform?: string; probe: BridgeProbe; build?: boolean }
/** Corps du battement de cœur. « excel-convert » n'est annoncé que par un Studio fabriqué pour l'atelier. */
export function buildHeartbeat(i: HeartbeatInput) {
  const features = new Set<string>();
  if (i.probe.ok) features.add("bridge");
  if (i.build ?? ATELIER_BUILD) features.add("excel-convert");
  return {
    machine_id: machineId(), machine_name: machineName(), platform: i.platform ?? null, studio_version: i.studioVersion,
    bridge_ok: i.probe.ok, bridge_version: i.probe.version, features: [...features],
  };
}

export interface AtelierJob { id: number; order_id: number; app_name: string; filename: string; status: string; machine_id: string | null }
export interface HeartbeatReply { ok: boolean; ready: boolean; issues: string[]; jobs: AtelierJob[]; heartbeat_seconds: number }
export async function sendHeartbeat(input: HeartbeatInput, fetchImpl?: Fetch): Promise<HeartbeatReply> {
  return jsonOf<HeartbeatReply>(await request("/studio/heartbeat", { method: "POST", json: buildHeartbeat(input), fetchImpl }));
}

// ───────────── Commandes et projets ─────────────
export interface AtelierOrder { id: number; app_name: string; original_filename: string; status: string; user_email: string | null; platforms: string[] }
export async function listOrders(fetchImpl?: Fetch): Promise<AtelierOrder[]> { return jsonOf<AtelierOrder[]>(await request("/admin/orders", { fetchImpl })); }

export async function downloadSource(orderId: number, filename: string, fetchImpl?: Fetch): Promise<File> {
  const res = await request(`/admin/orders/${orderId}/source`, { fetchImpl, timeoutMs: 120000 });
  return new File([await res.arrayBuffer()], filename);
}
export async function downloadProject(orderId: number, fetchImpl?: Fetch): Promise<{ content: string; revision: number } | null> {
  try {
    const res = await request(`/studio/orders/${orderId}/project`, { fetchImpl, timeoutMs: 120000 });
    return { content: await res.text(), revision: Number(res.headers.get("X-Project-Revision") ?? "1") || 1 };
  } catch (e) { if (e instanceof AtelierError && e.kind === "notfound") return null; throw e; }
}
export async function uploadProject(orderId: number, filename: string, content: string, fetchImpl?: Fetch): Promise<{ revision: number; size_bytes: number }> {
  const form = new FormData(); form.set("file", new Blob([content], { type: "application/json" }), filename);
  return jsonOf(await request(`/studio/orders/${orderId}/project`, { method: "PUT", form, fetchImpl, timeoutMs: 120000 }));
}
export async function takeJob(jobId: number, fetchImpl?: Fetch): Promise<AtelierJob> {
  return jsonOf(await request(`/studio/jobs/${jobId}/take?machine_id=${encodeURIComponent(machineId())}`, { method: "POST", fetchImpl }));
}
export async function finishJob(jobId: number, ok: boolean, message?: string, fetchImpl?: Fetch): Promise<void> {
  await request(`/studio/jobs/${jobId}/done`, { method: "POST", json: { ok, message: message ?? null }, fetchImpl });
}
