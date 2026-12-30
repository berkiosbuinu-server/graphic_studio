// Fournisseur distant : parle à un ApiBerkios (REST/JSON). Les erreurs HTTP redeviennent des BerkiosDataError
// avec les mêmes codes que le fournisseur local (NOT_FOUND, CONFLICT, VALIDATION…) : le code appelant est identique.
import { createRequire } from "node:module";
const { BerkiosDataError } = createRequire(import.meta.url)("../../data-core/src/index.cjs");

const CODE_BY_STATUS = { 404: "NOT_FOUND", 409: "CONFLICT", 422: "VALIDATION" };

/**
 * @param {{ baseUrl:string, apiKey:string, fetch?:typeof fetch, timeoutMs?:number, allowInsecure?:boolean }} options
 */
export function createRemoteProvider({ baseUrl, apiKey, fetch: fetchImpl = globalThis.fetch, timeoutMs = 15000, allowInsecure = false }) {
  const url = new URL(baseUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local || allowInsecure)) throw new Error("ApiBerkios doit être appelée en HTTPS (HTTP n'est accepté que pour localhost).");
  if (!apiKey) throw new Error("Clé d'API manquante.");
  const base = url.toString().replace(/\/+$/, "");

  async function call(method, path, { query, body } = {}) {
    const target = new URL(`${base}/v1/${path}`);
    for (const [k, v] of Object.entries(query || {})) if (v !== undefined) target.searchParams.set(k, typeof v === "string" ? v : JSON.stringify(v));
    let res;
    try {
      res = await fetchImpl(target, { method, headers: { "x-api-key": apiKey, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) { throw new BerkiosDataError("UNSYNCED", `Serveur injoignable : ${e instanceof Error ? e.message : e}`); }
    let payload = null;
    try { payload = await res.json(); } catch { /* corps vide ou non JSON */ }
    if (!res.ok) {
      if (res.status === 404 && method === "GET" && payload?.error?.message === "Enregistrement introuvable.") return null;
      const msg = payload?.error?.message || `Erreur HTTP ${res.status}`;
      throw new BerkiosDataError(payload?.error?.code && ["NOT_FOUND", "CONFLICT", "VALIDATION", "UNSYNCED"].includes(payload.error.code) ? payload.error.code : (CODE_BY_STATUS[res.status] || "INTERNAL"), msg);
    }
    return payload;
  }

  return {
    kind: "remote",
    async list(ref, q = {}) { const r = await call("GET", ref.resource, { query: { where: q.where, orderBy: q.orderBy, limit: q.limit, offset: q.offset } }); return { data: r.data, total: r.total }; },
    async get(ref, id) { const r = await call("GET", `${ref.resource}/${encodeURIComponent(id)}`); return r ? r.data : null; },
    async create(ref, values) { return (await call("POST", ref.resource, { body: values })).data; },
    async update(ref, id, values) { return (await call("PATCH", `${ref.resource}/${encodeURIComponent(id)}`, { body: values })).data; },
    async delete(ref, id) { return (await call("DELETE", `${ref.resource}/${encodeURIComponent(id)}`)).data; },
  };
}
