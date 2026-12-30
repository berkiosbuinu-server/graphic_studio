import test from "node:test";
import assert from "node:assert/strict";

const mem = new Map<string, string>();
const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage });
const s = await import("../src/sites-hosting.ts");
const conn = { baseUrl: "https://server.berkios.online", token: "t".repeat(32) };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function stub(handler: (url: string, init: RequestInit) => Response) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { calls.push({ url: String(url), init: init ?? {} }); return handler(String(url), init ?? {}); }) as typeof fetch;
  return calls;
}

test("identifiant de site : même règle que le serveur", () => {
  assert.equal(s.siteIdFor("Ma Boutique Étoile"), "ma-boutique-etoile");
  for (const n of ["", "é", "123", "A".repeat(80)]) assert.ok(s.isValidSiteId(s.siteIdFor(n)), n);
  assert.equal(s.siteUrlOf("ma-boutique"), "https://ma-boutique.sites.berkios.online");
});

test("archive base64 → Blob identique", async () => {
  const raw = Buffer.from([0x50, 0x4b, 3, 4, 0, 255, 128, 7]);
  const blob = s.zipBlobFromBase64(raw.toString("base64"));
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), raw);
});

test("publication : PUT binaire sur /admin/v1/sites/<id>/deploy avec la note encodée et le jeton", async () => {
  const calls = stub(() => json(200, { data: { id: "boutique", name: "B", url: "https://boutique.sites.berkios.online", currentVersion: 2, versions: [], deployed: { version: 2, files: 5, bytes: 900, ignored: 0 } } }));
  const r = await s.siteDeploy(conn, "boutique", new Blob(["zip"]), "page Contact & Équipe");
  assert.equal(r.deployed?.version, 2);
  assert.equal(calls[0].url, "https://server.berkios.online/admin/v1/sites/boutique/deploy?note=page%20Contact%20%26%20%C3%89quipe");
  assert.equal(calls[0].init.method, "PUT");
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h.Authorization, `Bearer ${conn.token}`); assert.equal(h["Content-Type"], "application/octet-stream");
  assert.ok(calls[0].init.body instanceof Blob);
});

test("sans note : pas de paramètre ; liste, offre et création", async () => {
  const calls = stub((url) => json(200, { data: url.endsWith("/sites/me") ? { plan: "site-starter", access: { state: "active", expiresAt: null, daysLeft: 90 }, limits: { sites: 1, storageMb: 100, versions: 3, domains: 0, env: false }, usage: { sites: 0, storageBytes: 0 }, pending: null, label: "Starter" } : [] }));
  await s.siteDeploy(conn, "a-b", new Blob(["x"]), "");
  assert.ok(!calls[0].url.includes("?"));
  const p = await s.sitePlan(conn); assert.equal(p.plan, "site-starter");
  assert.deepEqual(await s.siteList(conn), []);
  await s.siteCreate(conn, "mon-site", "Mon site");
  assert.equal(calls.at(-1)!.init.method, "POST"); assert.equal(JSON.parse(String(calls.at(-1)!.init.body)).id, "mon-site");
});

test("erreurs du serveur : message clair et 401 → reconnexion", async () => {
  stub(() => json(402, { error: { message: "Votre offre a expiré." } }));
  await assert.rejects(() => s.siteDeploy(conn, "x-y-z", new Blob(["x"]), ""), /offre a expiré/);
  stub(() => json(401, { error: { message: "no" } }));
  await assert.rejects(() => s.sitePlan(conn), (e: { kind?: string }) => e.kind === "unauthorized");
  await assert.rejects(() => s.sitePlan(null), (e: { kind?: string }) => e.kind === "not-configured");
});

test("règles d'offre : publication, création, avertissements", () => {
  const base = { plan: "site-starter", label: "Starter", access: { state: "active", expiresAt: "2027-01-01", daysLeft: 30 }, limits: { sites: 1, storageMb: 100, versions: 3, domains: 0, env: false }, usage: { sites: 0, storageBytes: 0 }, pending: null } as const;
  assert.ok(s.canPublish(base as never)); assert.ok(s.canCreateSite(base as never, []));
  assert.ok(!s.canCreateSite(base as never, [{ id: "a-a-a" } as never]));
  assert.equal(s.planNotice(base as never), null);
  assert.equal(s.planNotice({ ...base, access: { ...base.access, daysLeft: 3 } } as never)?.kind, "info");
  assert.equal(s.planNotice({ ...base, access: { state: "grace", expiresAt: null, daysLeft: null } } as never)?.kind, "warn");
  assert.ok(!s.canPublish({ ...base, access: { state: "grace", expiresAt: null, daysLeft: null } } as never));
  assert.equal(s.planNotice({ ...base, plan: null, access: { state: "none", expiresAt: null, daysLeft: null } } as never)?.kind, "none");
  assert.ok(!s.canPublish(null));
});
