// BERKIOS GRAPHIC Studio — logique du compte (v0.7.115)
//
// L'adresse du serveur est une constante interne : l'utilisateur ne la voit jamais
// et ne la saisit jamais. Pour le développement local, on peut la remplacer à la
// compilation avec la variable d'environnement VITE_BERKIOS_API_URL (par exemple
// `VITE_BERKIOS_API_URL=http://127.0.0.1:8787 npm run dev`).
//
// Ce module n'utilise pas le DOM : il est testable avec `node --test`.

export const DEFAULT_API_URL = "https://api.berkios.online";

function buildTimeApiUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const value = env?.VITE_BERKIOS_API_URL?.trim();
    return value ? value.replace(/\/+$/, "") : DEFAULT_API_URL;
  } catch { return DEFAULT_API_URL; }
}

export const BERKIOS_API_URL: string = buildTimeApiUrl();

const SESSION_KEY = "berkios.graphic.session.v1";
const CACHE_KEY = "berkios.graphic.account-cache.v1";
const MACHINE_KEY = "berkios.graphic.machine.v1";
/** Ancienne clé où l'adresse du backend était saisie à la main : purgée au démarrage. */
const LEGACY_API_KEY = "berkios.graphic.api.v1";

export type PlanId = "free" | "starter" | "pro" | "premium";

export interface AccountUser {
  id?: number;
  email: string;
  phone?: string;
  role?: string;
  createdAt?: string;
  plan: PlanId | string;
  subscription?: { status?: string; startsAt?: string | null; expiresAt?: string | null; graceUntil?: string | null; source?: string; provider?: string };
  machineBound?: boolean;
  machineId?: string | null;
  pricing?: { components?: number; mobileBuild?: boolean; coworking?: boolean };
}

export type AccountErrorKind = "network" | "timeout" | "unauthorized" | "client" | "server";

export class AccountError extends Error {
  readonly kind: AccountErrorKind;
  readonly status: number;
  constructor(kind: AccountErrorKind, message: string, status = 0) {
    super(message); this.name = "AccountError"; this.kind = kind; this.status = status;
  }
}

// ───────────── Stockage local (jamais bloquant) ─────────────
function store(): Storage | null { try { return globalThis.localStorage ?? null; } catch { return null; } }
function read(key: string): string { try { return store()?.getItem(key) ?? ""; } catch { return ""; } }
function write(key: string, value: string) { try { store()?.setItem(key, value); } catch { /* stockage indisponible */ } }
function remove(key: string) { try { store()?.removeItem(key); } catch { /* stockage indisponible */ } }

export function purgeLegacyApiSetting() { remove(LEGACY_API_KEY); }
export function sessionToken(): string { return read(SESSION_KEY); }
export function setSession(token: string) { write(SESSION_KEY, token); }
export function clearSession() { remove(SESSION_KEY); remove(CACHE_KEY); }
export function cachedAccount(): AccountUser | null {
  try { const v = JSON.parse(read(CACHE_KEY) || "null"); return v && typeof v === "object" && typeof v.email === "string" ? v as AccountUser : null; } catch { return null; }
}
export function cacheAccount(user: unknown) { try { write(CACHE_KEY, JSON.stringify(user)); } catch { /* cache hors ligne facultatif */ } }
export function machineId(): string {
  let id = read(MACHINE_KEY);
  if (!id) {
    const random = typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    id = `studio-${random}`; write(MACHINE_KEY, id);
  }
  return id;
}

// ───────────── Requêtes ─────────────
interface RequestOptions { method?: "GET" | "POST"; body?: unknown; token?: string; timeoutMs?: number }

export async function accountRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let response: Response;
  try {
    response = await fetch(`${BERKIOS_API_URL}${path}`, {
      method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: "omit",
      signal: AbortSignal.timeout(options.timeoutMs ?? 12000),
    });
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new AccountError("timeout", "Le serveur Berkios met trop de temps à répondre. Réessayez dans un instant.");
    throw new AccountError("network", "Impossible de joindre le serveur Berkios. Vérifiez votre connexion Internet.");
  }
  let data: Record<string, unknown> = {};
  try { data = await response.json() as Record<string, unknown>; } catch { /* corps vide ou non JSON */ }
  if (!response.ok) {
    const serverMessage = typeof data.error === "string" && data.error ? data.error : "";
    if (response.status === 401 && options.token) throw new AccountError("unauthorized", serverMessage || "Votre session a expiré. Reconnectez-vous.", 401);
    if (response.status >= 500) throw new AccountError("server", "Le serveur Berkios rencontre un problème. Réessayez plus tard.", response.status);
    throw new AccountError("client", serverMessage || `Requête refusée (code ${response.status}).`, response.status);
  }
  return data as T;
}

interface AuthResponse { token?: string; user: AccountUser }

export async function login(identifier: string, password: string): Promise<AccountUser> {
  const data = await accountRequest<AuthResponse>("/api/auth/login", { body: { identifier: identifier.trim(), password } });
  return acceptSession(data);
}
export async function register(input: { email: string; phone: string; password: string }): Promise<AccountUser> {
  const data = await accountRequest<AuthResponse>("/api/auth/register", { body: { email: input.email.trim(), phone: input.phone.trim(), password: input.password } });
  return acceptSession(data);
}
function acceptSession(data: AuthResponse): AccountUser {
  if (!data.token || !data.user) throw new AccountError("server", "Réponse inattendue du serveur Berkios.");
  setSession(data.token); cacheAccount(data.user);
  return data.user;
}
export async function fetchAccount(): Promise<AccountUser> {
  const data = await accountRequest<{ user?: AccountUser }>("/api/account/me", { token: sessionToken(), timeoutMs: 6000 });
  if (!data.user) throw new AccountError("unauthorized", "Session invalide.", 401);
  cacheAccount(data.user);
  return data.user;
}
export async function logout(): Promise<void> {
  const token = sessionToken();
  try { if (token) await accountRequest("/api/account/logout", { method: "POST", body: {}, token, timeoutMs: 4000 }); } catch { /* hors ligne : la session locale est quand même fermée */ }
  clearSession();
}

// ───────────── Paiement en ligne (MaishaPay, Mobile Money) ─────────────
// Les clés MaishaPay restent sur le serveur : le Studio n'envoie que l'offre et le numéro enregistré choisi,
// puis interroge le statut. L'offre n'est activée qu'après vérification serveur-à-serveur chez MaishaPay.
export interface OnlinePaymentProvider { id: string; label: string; enabled: boolean; mode?: "sandbox" | "live"; operators?: string[]; currency?: string; prices?: Record<string, number> }
export type OnlinePaymentStatus = "pending" | "paid" | "failed" | "cancelled";
export interface OnlinePaymentState { status: OnlinePaymentStatus; user?: AccountUser }

export async function fetchMaishaPay(): Promise<OnlinePaymentProvider | null> {
  try {
    const data = await accountRequest<{ providers?: OnlinePaymentProvider[] }>("/api/payments/providers", { timeoutMs: 6000 });
    const p = data.providers?.find((x) => x.id === "maishapay");
    return p && p.enabled ? p : null;
  } catch { return null; }
}

export function validMobileMoneyNumber(value: string): boolean { return /^\+?[0-9]{9,15}$/.test(value.trim().replace(/[ ()-]/g, "")); }

/** Numéro Mobile Money enregistré dans le compte. Le serveur ne renvoie jamais le numéro complet (champ phoneMasked). */
export interface PaymentMethod { id: number; operator: string; label: string; phoneMasked: string; isDefault: boolean }
export interface PaymentMethods { methods: PaymentMethod[]; max: number }

export const OPERATOR_LABELS: Record<string, string> = { MPESA: "M-Pesa", ORANGE: "Orange Money", AIRTEL: "Airtel Money" };
export function operatorLabel(operator: string): string { return OPERATOR_LABELS[operator.toUpperCase()] ?? operator; }

function methodsFrom(data: { methods?: PaymentMethod[]; max?: number }): PaymentMethods {
  if (!Array.isArray(data.methods)) throw new AccountError("server", "Réponse inattendue du serveur Berkios.");
  return { methods: data.methods, max: typeof data.max === "number" ? data.max : 5 };
}
export async function listPaymentMethods(): Promise<PaymentMethods> {
  return methodsFrom(await accountRequest("/api/payments/methods", { token: sessionToken(), timeoutMs: 8000 }));
}
export async function addPaymentMethod(input: { operator: string; phone: string; label?: string }): Promise<PaymentMethods> {
  return methodsFrom(await accountRequest("/api/payments/methods", { body: { operator: input.operator, phone: input.phone.trim(), label: (input.label ?? "").trim() }, token: sessionToken() }));
}
export async function removePaymentMethod(id: number): Promise<PaymentMethods> {
  return methodsFrom(await accountRequest("/api/payments/methods/delete", { body: { id }, token: sessionToken() }));
}
export async function setDefaultPaymentMethod(id: number): Promise<PaymentMethods> {
  return methodsFrom(await accountRequest("/api/payments/methods/default", { body: { id }, token: sessionToken() }));
}

/** Paiement avec un numéro enregistré : le Studio n'envoie que l'offre et l'identifiant du numéro. */
export async function startMobileMoneyPayment(input: { plan: PlanId | string; methodId: number }): Promise<{ reference: string; mode: string; amount: number; message: string }> {
  const data = await accountRequest<{ reference?: string; mode?: string; amount?: number; message?: string }>("/api/payments/checkout", {
    body: { provider: "maishapay", plan: input.plan, methodId: input.methodId, machineId: machineId() }, token: sessionToken(), timeoutMs: 30000 });
  if (!data.reference) throw new AccountError("server", "Réponse inattendue du serveur Berkios.");
  return { reference: data.reference, mode: data.mode ?? "", amount: data.amount ?? 0, message: data.message ?? "" };
}

export async function fetchPaymentState(reference: string): Promise<OnlinePaymentState> {
  const data = await accountRequest<{ payment?: { status?: OnlinePaymentStatus }; user?: AccountUser }>(`/api/payments/status?reference=${encodeURIComponent(reference)}`, { token: sessionToken(), timeoutMs: 20000 });
  if (!data.payment?.status) throw new AccountError("server", "Réponse inattendue du serveur Berkios.");
  if (data.user) cacheAccount(data.user);
  return { status: data.payment.status, user: data.user };
}

/** Interroge le statut jusqu'à un état final ou jusqu'au délai (3 min par défaut). Sans DOM : testable. */
export async function waitForPayment(reference: string, opts: { intervalMs?: number; timeoutMs?: number; check?: (ref: string) => Promise<OnlinePaymentState>; sleep?: (ms: number) => Promise<void>; onTick?: (elapsedMs: number) => void } = {}): Promise<OnlinePaymentState> {
  const interval = opts.intervalMs ?? 5000, timeout = opts.timeoutMs ?? 180000;
  const check = opts.check ?? fetchPaymentState, sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let elapsed = 0, last: OnlinePaymentState = { status: "pending" };
  while (elapsed <= timeout) {
    try { last = await check(reference); } catch (error) { if (error instanceof AccountError && error.kind === "unauthorized") throw error; /* panne réseau passagère : on réessaie */ }
    if (last.status !== "pending") return last;
    opts.onTick?.(elapsed);
    await sleep(interval); elapsed += interval;
  }
  return last;
}

// ───────────── Validation (reprend les règles du backend) ─────────────
export function validEmail(value: string): boolean { const v = value.trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254; }
export function validPhone(value: string): boolean { const v = value.trim().replace(/[ ()-]/g, ""); return /^\+?[0-9]{7,24}$/.test(v) && v.replace(/\D/g, "").length >= 7; }

/** Force du mot de passe de 0 à 4 ; le backend exige entre 10 et 256 caractères. */
export function passwordStrength(password: string): { score: 0 | 1 | 2 | 3 | 4; label: string; acceptable: boolean } {
  if (!password) return { score: 0, label: "", acceptable: false };
  if (password.length < 10) return { score: 1, label: "Trop court", acceptable: false };
  if (password.length > 256) return { score: 1, label: "Trop long", acceptable: false };
  let score = 1;
  if (password.length >= 14) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  const labels = ["", "Faible", "Correct", "Bon", "Excellent"];
  return { score: score as 1 | 2 | 3 | 4, label: labels[score], acceptable: true };
}

export function initials(user: Pick<AccountUser, "email"> | null | undefined): string {
  const local = (user?.email ?? "").split("@")[0].replace(/[^A-Za-z0-9]+/g, " ").trim();
  if (!local) return "?";
  const parts = local.split(" ").filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2)).toUpperCase();
}

export const PLAN_CATALOG: Record<PlanId, { label: string; price: string; period: string; features: string[] }> = {
  free: { label: "Free", price: "0 $", period: "Gratuit", features: ["50 composants par interface", "2 h de travail par jour", "Création d’applications autonomes", "Ligne de commande (CLI)", "Pas de développement client-serveur", "Aucun build mobile, Web ou Desktop"] },
  starter: { label: "Starter", price: "25 $", period: "/an", features: ["150 composants", "Build mobile", "Création d’applications autonomes", "Ligne de commande (CLI)", "Pas de build Web ni Desktop"] },
  pro: { label: "Pro", price: "48 $", period: "/an", features: ["Tous les composants", "Tous les builds", "Ligne de commande (CLI)", "Développement client-serveur", "Mode Excel", "Création de sites Web"] },
  premium: { label: "Premium", price: "89 $", period: "/an", features: ["Tous les composants", "Tous les builds", "Ligne de commande (CLI)", "Développement client-serveur", "Mode Excel", "Création de sites Web", "Co-working (bientôt disponible)"] },
};

export function planOf(user: Pick<AccountUser, "plan"> | null | undefined): PlanId {
  return user?.plan === "starter" || user?.plan === "pro" || user?.plan === "premium" ? user.plan : "free";
}
