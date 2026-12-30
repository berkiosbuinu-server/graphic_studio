// Client du Bridge local (jeton Bearer). Découverte : coque de bureau (window.berkiosDesktop), fragment/requête d'URL, sinon http://127.0.0.1:3000.

export class BridgeError extends Error {
  constructor(message, { status = 0, code = "bridge_error", details } = {}) { super(message); this.name = "BridgeError"; this.status = status; this.code = code; this.details = details; }
}

/** Retourne { url, token, source }. Le jeton lu dans l'URL est retiré de la barre d'adresse et de l'historique. */
export function discoverBridge(win = globalThis.window) {
  const desktop = win?.berkiosDesktop;
  if (desktop?.bridgeUrl) return { url: String(desktop.bridgeUrl).replace(/\/$/, ""), token: String(desktop.bridgeToken || ""), source: "desktop" };
  const loc = win?.location;
  const fromHash = new URLSearchParams(String(loc?.hash ?? "").replace(/^#/, ""));
  const fromQuery = new URLSearchParams(loc?.search ?? "");
  const pick = (k) => fromHash.get(k) || fromQuery.get(k) || "";
  const token = pick("bridgeToken");
  const url = (pick("bridge") || "http://127.0.0.1:3000").replace(/\/$/, "");
  if ((token || pick("bridge")) && win?.history?.replaceState) win.history.replaceState({}, "", `${loc.pathname}`);
  return { url, token, source: token ? "url" : "default" };
}

export class BridgeClient {
  constructor({ url, token, fetchImpl = globalThis.fetch?.bind(globalThis) } = {}) { this.url = url; this.token = token; this.fetchImpl = fetchImpl; }
  get hasToken() { return Boolean(this.token); }

  /** POST JSON authentifié. Lève BridgeError (code/status du Bridge, ou « unreachable »). */
  async call(route, body = {}, { signal } = {}) {
    let res;
    // Le Studio et BERKIOS Editor partagent l'origine locale Tauri (ou l'origine web).
    // L'éditeur transmet le même jeton de compte que le Studio pour les contrôles de droits.
    let accountToken = "", accountMachineId = "";
    try {
      accountToken = globalThis.localStorage?.getItem("berkios.graphic.session.v1") || "";
      accountMachineId = globalThis.localStorage?.getItem("berkios.graphic.machine.v1") || "";
    } catch { /* stockage indisponible */ }
    const accountContext = { ...(accountToken ? { accountToken } : {}), ...(accountMachineId ? { accountMachineId } : {}) };
    const payload = body && typeof body === "object" && !Array.isArray(body) ? { ...body, ...accountContext } : { payload: body, ...accountContext };
    try {
      res = await this.fetchImpl(`${this.url}${route}`, { method: "POST", headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" }, body: JSON.stringify(payload), signal });
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      throw new BridgeError("Bridge injoignable. Démarrez-le (start.bat) ou utilisez l'application de bureau.", { code: "unreachable" });
    }
    let data = null;
    try { data = await res.json(); } catch { /* corps vide ou non JSON */ }
    if (!res.ok) throw new BridgeError(data?.message || data?.error || `Erreur ${res.status}`, { status: res.status, code: data?.error || "http_error", details: data?.details });
    return data;
  }

  /** État du Bridge : { reachable, editor } — `editor` vrai si cette version connaît BERKIOS Editor. */
  async health() {
    try {
      const res = await this.fetchImpl(`${this.url}/health`, { cache: "no-store" });
      if (!res.ok) return { reachable: false, editor: false };
      const data = await res.json();
      return { reachable: true, editor: Array.isArray(data?.capabilities) && data.capabilities.includes("berkios-editor"), version: data?.version };
    } catch { return { reachable: false, editor: false }; }
  }
}
