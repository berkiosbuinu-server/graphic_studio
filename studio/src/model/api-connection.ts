// Connexion à une API distante : REST, GraphQL, JSON-RPC, SOAP ou HTTP brut, avec
// authentification Bearer token, connexion par identifiants (login → jeton, rafraîchissement,
// nouvelle tentative sur 401), Basic, clé d'API (en-tête ou paramètre), OAuth 2.0 « client
// credentials » et en-tête personnalisé.
//
// Module pur : aucune dépendance au DOM. `fetch` est injectable (tests, Node, navigateur).
// Règles de sécurité :
//  - les secrets (mot de passe, jeton, clé) vivent uniquement en mémoire dans `ApiSession` ;
//    ils ne sont jamais écrits dans la configuration, le projet ou un export ;
//  - le jeton n'est envoyé qu'à l'origine de `baseUrl` (jamais à une autre origine) ;
//  - HTTPS obligatoire sauf boucle locale (localhost, 127.0.0.1, ::1) ;
//  - pas d'identifiants dans l'URL, en-têtes validés (pas de CR/LF, en-têtes sensibles interdits).

export type ApiProtocol = "rest" | "graphql" | "jsonrpc" | "soap" | "raw";
export type ApiAuthMode = "none" | "bearer" | "basic" | "api-key" | "login" | "oauth2-client" | "custom-header";
export type ApiHttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export const API_PROTOCOLS: readonly ApiProtocol[] = ["rest", "graphql", "jsonrpc", "soap", "raw"];
export const API_AUTH_MODES: readonly ApiAuthMode[] = ["none", "bearer", "basic", "api-key", "login", "oauth2-client", "custom-header"];
export const API_HTTP_METHODS: readonly ApiHttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

export const API_PROTOCOL_LABELS: Record<ApiProtocol, string> = {
  rest: "REST / JSON", graphql: "GraphQL", jsonrpc: "JSON-RPC 2.0", soap: "SOAP / XML", raw: "HTTP brut (texte, XML, formulaire)",
};
export const API_AUTH_LABELS: Record<ApiAuthMode, string> = {
  none: "Aucune",
  bearer: "Bearer token (jeton fourni)",
  login: "Connexion par identifiants → Bearer token (login, refresh)",
  "oauth2-client": "OAuth 2.0 (client credentials)",
  basic: "Basic (utilisateur:mot de passe)",
  "api-key": "Clé d'API (en-tête ou paramètre)",
  "custom-header": "En-tête personnalisé",
};

export interface ApiAuthConfig {
  mode: ApiAuthMode;
  /** En-tête porteur du jeton (défaut « Authorization »), ou nom de l'en-tête / du paramètre pour api-key et custom-header. */
  headerName?: string;
  /** Préfixe du jeton (défaut « Bearer ») ; chaîne vide = jeton brut. */
  scheme?: string;
  /** api-key : « header » (défaut) ou « query ». */
  keyIn?: "header" | "query";
  // login
  loginUrl?: string; loginMethod?: "POST" | "PUT"; loginBody?: "json" | "form";
  loginUserField?: string; loginPasswordField?: string;
  /** Champs fixes ajoutés au corps de connexion (objet JSON sous forme de texte). */
  loginExtra?: string;
  tokenPath?: string; refreshTokenPath?: string; expiresInPath?: string;
  refreshUrl?: string; refreshField?: string;
  // oauth2-client
  tokenUrl?: string; clientId?: string; scope?: string;
}

export interface ApiConnectionConfig {
  protocol: ApiProtocol;
  /** URL de base (https://api.exemple.com/v1). Les chemins des requêtes s'y ajoutent. */
  baseUrl: string;
  /** En-têtes fixes, un par ligne « Nom: valeur ». Jamais de secret ici. */
  headers: string;
  auth: ApiAuthConfig;
  timeoutMs?: number;
}

/** Secrets de session (mémoire uniquement). */
export interface ApiSecrets { token?: string; username?: string; password?: string; clientSecret?: string; apiKey?: string }

export interface ApiRequestSpec {
  method?: ApiHttpMethod;
  /** Chemin relatif à baseUrl (ou URL absolue de la même origine). Vide = baseUrl. */
  path?: string;
  query?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  /** Corps : objet (JSON), texte ou XML. */
  body?: unknown;
  bodyType?: "json" | "form" | "text" | "xml";
  graphql?: { query: string; variables?: Record<string, unknown>; operationName?: string };
  rpc?: { method: string; params?: unknown; id?: number | string };
  soapAction?: string;
}

export interface ApiResult {
  ok: boolean; status: number; statusText: string;
  contentType: string; headers: Record<string, string>;
  /** Corps analysé : JSON si possible, sinon texte. */
  data: unknown; text: string; truncated: boolean; durationMs: number;
  /** Erreurs GraphQL / JSON-RPC présentes dans une réponse HTTP 200. */
  protocolError?: string;
  /** Vrai si un jeton a été (re)négocié pendant cet appel. */
  reauthenticated: boolean;
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal; credentials?: "omit"; redirect?: "follow" | "error" | "manual" }) => Promise<{
  ok: boolean; status: number; statusText: string; headers: { get(name: string): string | null; forEach(cb: (value: string, key: string) => void): void }; text(): Promise<string>;
}>;

export class ApiConnectionError extends Error {
  code: string; status?: number;
  constructor(code: string, message: string, status?: number) { super(message); this.name = "ApiConnectionError"; this.code = code; this.status = status; }
}

/** Levée quand des secrets manquent : l'interface demande alors le jeton ou les identifiants. */
export class ApiAuthRequired extends ApiConnectionError {
  needs: Array<"token" | "username" | "password" | "clientSecret" | "apiKey">;
  constructor(needs: ApiAuthRequired["needs"], message: string) { super("auth_required", message); this.name = "ApiAuthRequired"; this.needs = needs; }
}

const MAX_RESPONSE_CHARS = 2_000_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const FORBIDDEN_HEADERS = new Set(["host", "content-length", "cookie", "set-cookie", "transfer-encoding", "connection", "upgrade", "te", "trailer", "proxy-authorization", "proxy-connection", "keep-alive", "expect"]);
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

// ───────────────────────── Utilitaires ─────────────────────────

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Lit « a.b[0].c » dans un objet. */
export function getPath(value: unknown, path: string): unknown {
  const parts = path.split(/[.[\]]/).filter(Boolean);
  let cur: unknown = value;
  for (const p of parts) {
    if (cur === null || typeof cur !== "object") return undefined;
    if (p === "__proto__" || p === "constructor" || p === "prototype") return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

export function validateHeaderName(name: string): string {
  if (!HEADER_NAME.test(name)) throw new ApiConnectionError("invalid_header", `Nom d'en-tête invalide : « ${name.slice(0, 40)} ».`);
  if (FORBIDDEN_HEADERS.has(name.toLowerCase())) throw new ApiConnectionError("forbidden_header", `L'en-tête « ${name} » est géré par le navigateur et ne peut pas être défini.`);
  return name;
}
function validateHeaderValue(name: string, value: string): string {
  if (/[\r\n\0]/.test(value)) throw new ApiConnectionError("invalid_header", `La valeur de l'en-tête « ${name} » contient un saut de ligne.`);
  return value;
}

/** « Nom: valeur » par ligne. Les lignes vides et les commentaires (#) sont ignorés. */
export function parseHeaderLines(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = String(source || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length > 30) throw new ApiConnectionError("too_many_headers", "30 en-têtes au maximum.");
  for (const line of lines) {
    const i = line.indexOf(":");
    if (i < 1) throw new ApiConnectionError("invalid_header", `Ligne d'en-tête invalide : « ${line.slice(0, 40)} » (attendu « Nom: valeur »).`);
    const name = validateHeaderName(line.slice(0, i).trim());
    out[name] = validateHeaderValue(name, line.slice(i + 1).trim());
  }
  return out;
}

function isLocal(u: URL): boolean { return LOCAL_HOSTS.has(u.hostname); }

/** Valide une URL d'API : http(s), sans identifiants, HTTPS sauf boucle locale. */
export function validateApiUrl(raw: string, label = "URL"): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new ApiConnectionError("invalid_url", `${label} invalide.`); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new ApiConnectionError("invalid_url", `${label} : seuls http(s) sont acceptés.`);
  if (u.username || u.password) throw new ApiConnectionError("invalid_url", `${label} : n'intégrez pas d'identifiants dans l'URL.`);
  if (u.protocol === "http:" && !isLocal(u)) throw new ApiConnectionError("insecure_transport", `${label} : HTTPS est obligatoire (HTTP n'est accepté que sur localhost).`);
  return u;
}

/** Construit l'URL finale : le chemin s'ajoute à baseUrl, une URL absolue doit rester sur la même origine. */
export function resolveApiUrl(baseUrl: string, path = "", query?: ApiRequestSpec["query"]): URL {
  const base = validateApiUrl(baseUrl, "URL de base");
  let u: URL;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) {
    u = validateApiUrl(path, "URL de la requête");
    if (u.origin !== base.origin) throw new ApiConnectionError("origin_mismatch", "L'URL de la requête doit rester sur l'origine de l'API connectée : le jeton n'est jamais envoyé ailleurs.");
  } else {
    if (path.startsWith("//")) throw new ApiConnectionError("origin_mismatch", "Chemin invalide.");
    const prefix = base.pathname.replace(/\/+$/, "");
    const rel = path.replace(/^\/+/, "");
    u = new URL(base.toString());
    const [pathPart, queryPart] = rel.split("?", 2);
    u.pathname = `${prefix}${pathPart ? `/${pathPart}` : ""}` || "/";
    if (queryPart) for (const [k, v] of new URLSearchParams(queryPart)) u.searchParams.append(k, v);
  }
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
  return u;
}

function toBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function jwtExpiryMs(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(parts[1].length / 4) * 4, "=")), (c) => c.charCodeAt(0))));
    return typeof json.exp === "number" ? json.exp * 1000 : null;
  } catch { return null; }
}

/** Enveloppe SOAP 1.1 autour d'un fragment XML (le contenu de <Body>). */
export function buildSoapEnvelope(bodyXml: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${bodyXml}</soap:Body></soap:Envelope>`;
}

/** Masque les valeurs sensibles d'un jeu d'en-têtes (journal, affichage). */
export function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) out[k] = /^(authorization|x-api-key|api-key|x-auth-token|proxy-authorization)$/i.test(k) || /token|secret|key|password/i.test(k) ? "••••••" : v;
  return out;
}

// ───────────────────────── Configuration ─────────────────────────

export function defaultAuth(mode: ApiAuthMode = "none"): ApiAuthConfig {
  return { mode };
}

/** Nettoie une configuration lue (import, stockage) : types, longueurs, valeurs autorisées. Ne contient jamais de secret. */
export function sanitizeConnection(raw: unknown, legacyAuth?: string, legacyEndpoint?: string): ApiConnectionConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const a = (r.auth && typeof r.auth === "object" ? r.auth : {}) as Record<string, unknown>;
  const modeRaw = String(a.mode ?? legacyAuth ?? "none");
  const mode = (API_AUTH_MODES as readonly string[]).includes(modeRaw) ? modeRaw as ApiAuthMode : "none";
  const protocolRaw = String(r.protocol ?? "rest");
  const auth: ApiAuthConfig = { mode };
  const str = (key: keyof ApiAuthConfig, max = 300) => { const v = text(a[key], max); if (v) (auth as unknown as Record<string, unknown>)[key] = v; };
  for (const k of ["headerName", "loginUrl", "loginUserField", "loginPasswordField", "tokenPath", "refreshTokenPath", "expiresInPath", "refreshUrl", "refreshField", "tokenUrl", "clientId", "scope"] as const) str(k);
  str("loginExtra", 2000);
  if (typeof a.scheme === "string") auth.scheme = a.scheme.trim().slice(0, 40);
  if (a.keyIn === "query" || a.keyIn === "header") auth.keyIn = a.keyIn;
  if (a.loginMethod === "PUT" || a.loginMethod === "POST") auth.loginMethod = a.loginMethod;
  if (a.loginBody === "form" || a.loginBody === "json") auth.loginBody = a.loginBody;
  const timeout = Number(r.timeoutMs);
  return {
    protocol: (API_PROTOCOLS as readonly string[]).includes(protocolRaw) ? protocolRaw as ApiProtocol : "rest",
    baseUrl: text(r.baseUrl ?? legacyEndpoint, 2000),
    headers: typeof r.headers === "string" ? r.headers.slice(0, 4000) : "",
    auth,
    ...(Number.isFinite(timeout) && timeout >= 1000 && timeout <= 120_000 ? { timeoutMs: Math.round(timeout) } : {}),
  };
}

/** Secrets réclamés avant le premier appel (pour que l'interface les demande). */
export function requiredSecrets(conn: ApiConnectionConfig, have: ApiSecrets): ApiAuthRequired["needs"] {
  const m = conn.auth.mode;
  if (m === "bearer") return have.token ? [] : ["token"];
  if (m === "basic") return [...(have.username ? [] : ["username" as const]), ...(have.password ? [] : ["password" as const])];
  if (m === "api-key" || m === "custom-header") return have.apiKey ? [] : ["apiKey"];
  if (m === "login") return [...(have.username ? [] : ["username" as const]), ...(have.password ? [] : ["password" as const])];
  if (m === "oauth2-client") return have.clientSecret ? [] : ["clientSecret"];
  return [];
}

// ───────────────────────── Session ─────────────────────────

interface TokenState { token: string; refreshToken?: string; expiresAt?: number; obtainedAt: number }

export interface ApiSessionStatus { connected: boolean; mode: ApiAuthMode; expiresAt: number | null; canRefresh: boolean }

export class ApiSession {
  private secrets = new Map<string, ApiSecrets>();
  private tokens = new Map<string, TokenState>();
  private now: () => number;
  constructor(now: () => number = () => Date.now()) { this.now = now; }

  setSecrets(id: string, s: ApiSecrets): void { this.secrets.set(id, { ...(this.secrets.get(id) || {}), ...s }); }
  getSecrets(id: string): ApiSecrets { return { ...(this.secrets.get(id) || {}) }; }
  /** Déconnexion : efface jeton ET identifiants de la mémoire. */
  clear(id: string): void { this.secrets.delete(id); this.tokens.delete(id); }
  clearAll(): void { this.secrets.clear(); this.tokens.clear(); }

  status(id: string, conn: ApiConnectionConfig): ApiSessionStatus {
    const st = this.tokens.get(id); const s = this.secrets.get(id) || {};
    const mode = conn.auth.mode;
    const connected = mode === "none" ? true
      : mode === "login" || mode === "oauth2-client" ? !!st
      : requiredSecrets(conn, s).length === 0;
    return { connected, mode, expiresAt: st?.expiresAt ?? null, canRefresh: !!(st?.refreshToken && conn.auth.refreshUrl) || (mode === "login" && !!s.username && !!s.password) || (mode === "oauth2-client" && !!s.clientSecret) };
  }

  /** Obtient (ou renouvelle) le jeton pour les modes login et oauth2-client. */
  async connect(id: string, conn: ApiConnectionConfig, fetchImpl: FetchLike): Promise<ApiSessionStatus> {
    if (conn.auth.mode === "login") await this.loginWithCredentials(id, conn, fetchImpl);
    else if (conn.auth.mode === "oauth2-client") await this.oauthClient(id, conn, fetchImpl);
    else { const need = requiredSecrets(conn, this.getSecrets(id)); if (need.length) throw new ApiAuthRequired(need, "Secrets manquants."); }
    return this.status(id, conn);
  }

  private authUrl(conn: ApiConnectionConfig, raw: string | undefined, label: string): URL {
    if (!raw) throw new ApiConnectionError("invalid_config", `${label} : URL non renseignée.`);
    // Un chemin relatif s'appuie sur la base ; une URL absolue HTTPS d'un autre serveur est permise pour obtenir un jeton.
    return /^[a-z][a-z0-9+.-]*:/i.test(raw) ? validateApiUrl(raw, label) : resolveApiUrl(conn.baseUrl, raw);
  }

  private async tokenCall(conn: ApiConnectionConfig, url: URL, body: Record<string, string> | Record<string, unknown>, kind: "json" | "form", fetchImpl: FetchLike, method = "POST", basic?: string): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = { Accept: "application/json", ...(parseHeaderLines(conn.headers)) };
    if (basic) headers.Authorization = basic;
    let payload: string;
    if (kind === "form") { headers["Content-Type"] = "application/x-www-form-urlencoded"; payload = new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v)])).toString(); }
    else { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await send(fetchImpl, url, { method, headers, body: payload }, conn.timeoutMs);
    if (!res.ok) throw new ApiConnectionError("login_failed", `Connexion refusée par le serveur (HTTP ${res.status}).${res.status === 401 || res.status === 400 || res.status === 422 ? " Vérifiez l'identifiant et le mot de passe." : ""}`, res.status);
    if (!res.data || typeof res.data !== "object") throw new ApiConnectionError("login_failed", "La réponse de connexion n'est pas du JSON.", res.status);
    return res.data as Record<string, unknown>;
  }

  private storeToken(id: string, conn: ApiConnectionConfig, data: Record<string, unknown>, keepRefresh?: string): void {
    const a = conn.auth;
    const candidates = [a.tokenPath || "access_token", "access_token", "token", "accessToken", "jwt", "id_token", "data.access_token", "data.token", "result.token"];
    let token: string | undefined;
    for (const p of candidates) { const v = getPath(data, p); if (typeof v === "string" && v) { token = v; break; } }
    if (!token) throw new ApiConnectionError("token_not_found", `Jeton introuvable dans la réponse de connexion (chemin « ${a.tokenPath || "access_token"} »). Ajustez le chemin du jeton.`);
    const rp = [a.refreshTokenPath || "refresh_token", "refreshToken", "data.refresh_token"];
    let refresh: string | undefined;
    for (const p of rp) { const v = getPath(data, p); if (typeof v === "string" && v) { refresh = v; break; } }
    let expiresAt: number | undefined;
    const exp = getPath(data, a.expiresInPath || "expires_in");
    const secs = typeof exp === "number" ? exp : typeof exp === "string" && /^\d+$/.test(exp) ? Number(exp) : NaN;
    if (Number.isFinite(secs) && secs > 0) expiresAt = this.now() + secs * 1000;
    else { const j = jwtExpiryMs(token); if (j) expiresAt = j; }
    this.tokens.set(id, { token, refreshToken: refresh || keepRefresh, expiresAt, obtainedAt: this.now() });
  }

  private async loginWithCredentials(id: string, conn: ApiConnectionConfig, fetchImpl: FetchLike): Promise<void> {
    const a = conn.auth; const s = this.getSecrets(id);
    const need = requiredSecrets(conn, s);
    if (need.length) throw new ApiAuthRequired(need, "Identifiant et mot de passe requis.");
    let extra: Record<string, unknown> = {};
    if (a.loginExtra) { try { const v = JSON.parse(a.loginExtra); if (v && typeof v === "object" && !Array.isArray(v)) extra = v; else throw 0; } catch { throw new ApiConnectionError("invalid_config", "Champs supplémentaires de connexion : JSON objet attendu."); } }
    const body = { ...extra, [a.loginUserField || "email"]: s.username as string, [a.loginPasswordField || "password"]: s.password as string };
    const url = this.authUrl(conn, a.loginUrl, "URL de connexion");
    const data = await this.tokenCall(conn, url, body, a.loginBody === "form" ? "form" : "json", fetchImpl, a.loginMethod || "POST");
    this.storeToken(id, conn, data);
  }

  private async refreshToken(id: string, conn: ApiConnectionConfig, fetchImpl: FetchLike): Promise<boolean> {
    const st = this.tokens.get(id); const a = conn.auth;
    if (!st?.refreshToken || !a.refreshUrl) return false;
    try {
      const url = this.authUrl(conn, a.refreshUrl, "URL de rafraîchissement");
      const data = await this.tokenCall(conn, url, { [a.refreshField || "refresh_token"]: st.refreshToken }, a.loginBody === "form" ? "form" : "json", fetchImpl);
      this.storeToken(id, conn, data, st.refreshToken);
      return true;
    } catch { this.tokens.delete(id); return false; }
  }

  private async oauthClient(id: string, conn: ApiConnectionConfig, fetchImpl: FetchLike): Promise<void> {
    const a = conn.auth; const s = this.getSecrets(id);
    if (!s.clientSecret) throw new ApiAuthRequired(["clientSecret"], "Secret client requis.");
    if (!a.clientId) throw new ApiConnectionError("invalid_config", "OAuth 2.0 : identifiant client non renseigné.");
    const url = this.authUrl(conn, a.tokenUrl, "URL du jeton OAuth");
    const form: Record<string, string> = { grant_type: "client_credentials", client_id: a.clientId, client_secret: s.clientSecret };
    if (a.scope) form.scope = a.scope;
    const data = await this.tokenCall(conn, url, form, "form", fetchImpl);
    this.storeToken(id, conn, data);
  }

  /** Renouvelle le jeton : refresh d'abord, puis nouvelle connexion si les identifiants sont en mémoire. */
  private async renew(id: string, conn: ApiConnectionConfig, fetchImpl: FetchLike): Promise<boolean> {
    if (conn.auth.mode === "oauth2-client") { try { await this.oauthClient(id, conn, fetchImpl); return true; } catch { return false; } }
    if (conn.auth.mode !== "login") return false;
    if (await this.refreshToken(id, conn, fetchImpl)) return true;
    try { await this.loginWithCredentials(id, conn, fetchImpl); return true; } catch { return false; }
  }

  private applyAuth(id: string, conn: ApiConnectionConfig, headers: Record<string, string>, url: URL): void {
    const a = conn.auth; const s = this.secrets.get(id) || {};
    const name = a.headerName?.trim() || "Authorization";
    const scheme = a.scheme === undefined ? "Bearer" : a.scheme;
    const bearer = (tok: string) => (scheme ? `${scheme} ${tok}` : tok);
    switch (a.mode) {
      case "none": return;
      case "bearer": headers[validateHeaderName(name)] = validateHeaderValue(name, bearer(s.token as string)); return;
      case "login": case "oauth2-client": { const st = this.tokens.get(id); headers[validateHeaderName(name)] = validateHeaderValue(name, bearer((st as TokenState).token)); return; }
      case "basic": headers.Authorization = `Basic ${toBase64(`${s.username}:${s.password}`)}`; return;
      case "api-key": case "custom-header": {
        const keyName = a.headerName?.trim() || "X-API-Key";
        if (a.mode === "api-key" && a.keyIn === "query") url.searchParams.set(keyName, s.apiKey as string);
        else headers[validateHeaderName(keyName)] = validateHeaderValue(keyName, a.mode === "custom-header" && a.scheme ? `${a.scheme} ${s.apiKey}` : (s.apiKey as string));
      }
    }
  }

  /** Envoie une requête authentifiée. Renouvelle le jeton si besoin, rejoue une fois sur 401. */
  async request(id: string, conn: ApiConnectionConfig, spec: ApiRequestSpec, fetchImpl: FetchLike): Promise<ApiResult> {
    const mode = conn.auth.mode;
    let reauth = false;
    const need = requiredSecrets(conn, this.getSecrets(id));
    if ((mode === "login" || mode === "oauth2-client") && !this.tokens.has(id)) { await this.connect(id, conn, fetchImpl); reauth = true; }
    else if (need.length && mode !== "login" && mode !== "oauth2-client") throw new ApiAuthRequired(need, "Authentification requise.");
    const st = this.tokens.get(id);
    if (st?.expiresAt && st.expiresAt - 30_000 <= this.now()) { if (!(await this.renew(id, conn, fetchImpl))) { this.tokens.delete(id); await this.connect(id, conn, fetchImpl); } reauth = true; }
    let res = await this.once(id, conn, spec, fetchImpl);
    if (res.status === 401 && (mode === "login" || mode === "oauth2-client") && await this.renew(id, conn, fetchImpl)) { res = await this.once(id, conn, spec, fetchImpl); reauth = true; }
    return { ...res, reauthenticated: reauth };
  }

  private async once(id: string, conn: ApiConnectionConfig, spec: ApiRequestSpec, fetchImpl: FetchLike): Promise<ApiResult> {
    const { method, headers, body, url, rpcId } = buildRequest(conn, spec);
    this.applyAuth(id, conn, headers, url);
    const res = await send(fetchImpl, url, { method, headers, body }, conn.timeoutMs);
    return { ...res, protocolError: protocolError(conn.protocol, res.data, rpcId), reauthenticated: false };
  }
}

// ───────────────────────── Construction et envoi ─────────────────────────

let rpcCounter = 0;

/** Assemble méthode, URL, en-têtes et corps selon le protocole. N'ajoute pas l'authentification. */
export function buildRequest(conn: ApiConnectionConfig, spec: ApiRequestSpec): { method: string; url: URL; headers: Record<string, string>; body?: string; rpcId?: number | string } {
  const protocol = conn.protocol;
  let method = (spec.method || (protocol === "rest" || protocol === "raw" ? "GET" : "POST")).toUpperCase();
  if (!(API_HTTP_METHODS as readonly string[]).includes(method)) throw new ApiConnectionError("invalid_method", "Méthode HTTP non prise en charge.");
  const url = resolveApiUrl(conn.baseUrl, spec.path || "", spec.query);
  const headers: Record<string, string> = { Accept: protocol === "soap" ? "text/xml, application/xml, */*" : "application/json, text/plain, */*", ...parseHeaderLines(conn.headers) };
  for (const [k, v] of Object.entries(spec.headers || {})) headers[validateHeaderName(k)] = validateHeaderValue(k, String(v));
  let body: string | undefined; let rpcId: number | string | undefined;
  if (protocol === "graphql") {
    if (!spec.graphql?.query?.trim()) throw new ApiConnectionError("invalid_request", "GraphQL : la requête (query) est obligatoire.");
    method = "POST"; headers["Content-Type"] = "application/json";
    body = JSON.stringify({ query: spec.graphql.query, ...(spec.graphql.variables ? { variables: spec.graphql.variables } : {}), ...(spec.graphql.operationName ? { operationName: spec.graphql.operationName } : {}) });
  } else if (protocol === "jsonrpc") {
    if (!spec.rpc?.method?.trim()) throw new ApiConnectionError("invalid_request", "JSON-RPC : le nom de la méthode est obligatoire.");
    method = "POST"; headers["Content-Type"] = "application/json"; rpcId = spec.rpc.id ?? ++rpcCounter;
    body = JSON.stringify({ jsonrpc: "2.0", id: rpcId, method: spec.rpc.method, ...(spec.rpc.params !== undefined ? { params: spec.rpc.params } : {}) });
  } else if (protocol === "soap") {
    method = "POST"; headers["Content-Type"] = "text/xml; charset=utf-8";
    if (spec.soapAction !== undefined) headers.SOAPAction = validateHeaderValue("SOAPAction", `"${spec.soapAction.replace(/"/g, "")}"`);
    const raw = typeof spec.body === "string" ? spec.body : "";
    if (!raw.trim()) throw new ApiConnectionError("invalid_request", "SOAP : le corps XML est obligatoire.");
    body = /<([\w-]+:)?Envelope[\s>]/.test(raw) ? raw : buildSoapEnvelope(raw);
  } else if (spec.body !== undefined && spec.body !== null && spec.body !== "" && !["GET", "HEAD"].includes(method)) {
    const type = spec.bodyType || (typeof spec.body === "string" ? "text" : "json");
    if (type === "json") { headers["Content-Type"] = "application/json"; body = typeof spec.body === "string" ? JSON.stringify(JSON.parse(spec.body)) : JSON.stringify(spec.body); }
    else if (type === "form") { headers["Content-Type"] = "application/x-www-form-urlencoded"; body = typeof spec.body === "string" ? spec.body : new URLSearchParams(Object.entries(spec.body as Record<string, unknown>).map(([k, v]) => [k, String(v)])).toString(); }
    else if (type === "xml") { headers["Content-Type"] = "application/xml; charset=utf-8"; body = String(spec.body); }
    else { headers["Content-Type"] = "text/plain; charset=utf-8"; body = String(spec.body); }
    // Un en-tête Content-Type explicite de l'appelant prime.
    for (const [k, v] of Object.entries(spec.headers || {})) if (k.toLowerCase() === "content-type") { delete headers["Content-Type"]; headers[k] = String(v); }
  }
  return { method, url, headers, body, rpcId };
}

async function send(fetchImpl: FetchLike, url: URL, init: { method: string; headers: Record<string, string>; body?: string }, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<ApiResult> {
  const started = Date.now();
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await fetchImpl(url.toString(), { ...init, credentials: "omit", redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new ApiConnectionError("timeout", `Délai dépassé (${Math.round(timeoutMs / 1000)} s).`);
    throw new ApiConnectionError("network", `Appel impossible : ${err instanceof Error ? err.message : "erreur réseau"}. Dans un navigateur, le serveur doit autoriser CORS pour cette origine ; vérifiez aussi l'URL et la connexion.`);
  }
  let raw = await res.text(); let truncated = false;
  if (raw.length > MAX_RESPONSE_CHARS) { raw = raw.slice(0, MAX_RESPONSE_CHARS); truncated = true; }
  const headers: Record<string, string> = {}; res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  const contentType = res.headers.get("content-type") || "";
  let data: unknown = raw;
  if (!truncated && (/json/i.test(contentType) || /^\s*[[{]/.test(raw))) { try { data = JSON.parse(raw); } catch { data = raw; } }
  return { ok: res.ok, status: res.status, statusText: res.statusText || "", contentType, headers, data, text: raw, truncated, durationMs: Date.now() - started, reauthenticated: false };
}

function protocolError(protocol: ApiProtocol, data: unknown, rpcId?: number | string): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const d = data as Record<string, unknown>;
  if (protocol === "graphql" && Array.isArray(d.errors) && d.errors.length) return d.errors.map((e) => (e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string" ? (e as { message: string }).message : "erreur GraphQL")).join(" · ");
  if (protocol === "jsonrpc" && d.error && typeof d.error === "object") { const e = d.error as { code?: unknown; message?: unknown }; return `JSON-RPC ${String(e.code ?? "")} : ${String(e.message ?? "erreur")}`; }
  void rpcId;
  return undefined;
}

/** Affichage lisible d'un résultat (réponse, JSON indenté, tronqué). */
export function formatApiResult(r: ApiResult, maxChars = 20_000): string {
  const body = typeof r.data === "string" ? r.data : JSON.stringify(r.data, null, 2);
  const head = `HTTP ${r.status} ${r.statusText} · ${r.contentType || "type inconnu"} · ${r.durationMs} ms${r.reauthenticated ? " · jeton renouvelé" : ""}${r.protocolError ? `\n⚠ ${r.protocolError}` : ""}`;
  return `${head}\n\n${body.slice(0, maxChars)}${body.length > maxChars ? `\n… réponse tronquée à ${maxChars} caractères` : ""}`;
}

/** Gabarits proposés dans l'interface. */
export const API_PRESETS: Record<string, { label: string; protocol: ApiProtocol; auth: ApiAuthConfig }> = {
  "login-json": { label: "Login JSON (email + mot de passe) → Bearer", protocol: "rest", auth: { mode: "login", loginUrl: "/auth/login", loginBody: "json", loginUserField: "email", loginPasswordField: "password", tokenPath: "access_token", refreshTokenPath: "refresh_token", refreshUrl: "/auth/refresh", refreshField: "refresh_token" } },
  "login-form": { label: "Login formulaire OAuth2 (username + password) → Bearer", protocol: "rest", auth: { mode: "login", loginUrl: "/token", loginBody: "form", loginUserField: "username", loginPasswordField: "password", tokenPath: "access_token" } },
  "bearer-static": { label: "Bearer token fixe", protocol: "rest", auth: { mode: "bearer" } },
  "oauth2": { label: "OAuth 2.0 client credentials", protocol: "rest", auth: { mode: "oauth2-client", tokenUrl: "https://auth.exemple.com/oauth/token", clientId: "" } },
  "api-key-header": { label: "Clé d'API (en-tête X-API-Key)", protocol: "rest", auth: { mode: "api-key", headerName: "X-API-Key", keyIn: "header" } },
  "graphql-bearer": { label: "GraphQL + Bearer token", protocol: "graphql", auth: { mode: "bearer" } },
};
