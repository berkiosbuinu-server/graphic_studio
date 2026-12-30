import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) },
});
const core = await import("../src/atelier-core.ts");
const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
function fake(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return handler(String(url), init); }) as typeof fetch;
  return { f, calls };
}
const reset = () => memory.clear();

test("le serveur de l'atelier est excelpro-api.berkios.online et le Studio public n'est pas un atelier", () => {
  assert.equal(core.DEFAULT_EXCELPRO_API_URL, "https://excelpro-api.berkios.online");
  assert.equal(core.EXCELPRO_API_URL, "https://excelpro-api.berkios.online");
  assert.equal(core.ATELIER_BUILD, false); // sans VITE_ATELIER=1
});

test("atelier disponible : seulement build atelier + desktop ; déverrouillé : + session", () => {
  reset();
  assert.equal(core.atelierAvailable({ isDesktop: true }, false), false);
  assert.equal(core.atelierAvailable(undefined, true), false);
  assert.equal(core.atelierAvailable({ isDesktop: true }, true), true);
  assert.equal(core.atelierUnlocked({ isDesktop: true }, true), false); // pas connecté
  memory.set("berkios.atelier.session.v1", "tok"); memory.set("berkios.atelier.user.v1", "a@b.c");
  assert.equal(core.atelierUnlocked({ isDesktop: true }, true), true);
  assert.equal(core.atelierUnlocked({ isDesktop: true }, false), false); // Studio public : jamais
  assert.equal(core.atelierUnlocked(undefined, true), false); // navigateur : jamais
});

test("la connexion exige le rôle administrateur du serveur ExcelPro", async () => {
  reset();
  const client = fake(() => json(200, { token: "T-client", role: "client" }));
  await assert.rejects(core.atelierLogin("client@x.com", "motdepasse", client.f), (e: unknown) => e instanceof core.AtelierError && e.kind === "forbidden");
  assert.equal(core.atelierSession(), null);
  const admin = fake(() => json(200, { token: "T-admin", role: "admin" }));
  const s = await core.atelierLogin(" Admin@X.com ", "motdepasse", admin.f);
  assert.equal(s.email, "admin@x.com");
  assert.equal(admin.calls[0].url, "https://excelpro-api.berkios.online/auth/login");
  assert.deepEqual(core.atelierSession(), { token: "T-admin", email: "admin@x.com" });
});

test("un 401 efface la session ; un rôle perdu la ferme à la vérification ; hors ligne on la garde", async () => {
  reset(); memory.set("berkios.atelier.session.v1", "tok"); memory.set("berkios.atelier.user.v1", "a@b.c");
  const net = (async () => { throw new TypeError("offline"); }) as unknown as typeof fetch;
  assert.equal(await core.atelierVerify(net), true);
  assert.notEqual(core.atelierSession(), null);
  assert.equal(await core.atelierVerify(fake(() => json(200, { role: "client" })).f), false);
  assert.equal(core.atelierSession(), null);
  memory.set("berkios.atelier.session.v1", "tok"); memory.set("berkios.atelier.user.v1", "a@b.c");
  await assert.rejects(core.listOrders(fake(() => json(401, { detail: "x" })).f), (e: unknown) => e instanceof core.AtelierError && e.kind === "unauthorized");
  assert.equal(core.atelierSession(), null);
  await assert.rejects(core.listOrders(), (e: unknown) => e instanceof core.AtelierError && e.kind === "unauthorized"); // sans session : aucune requête
});

test("le battement de cœur annonce le Bridge réel et « excel-convert » seulement pour un build atelier", () => {
  reset();
  const ok = { ok: true, version: "0.7.306", capabilities: ["x"] };
  const hb = core.buildHeartbeat({ studioVersion: "0.7.306", platform: "win32", probe: ok, build: true });
  assert.equal(hb.bridge_ok, true); assert.equal(hb.bridge_version, "0.7.306");
  assert.deepEqual(hb.features.sort(), ["bridge", "excel-convert"]);
  assert.ok(hb.machine_id.length >= 8 && hb.machine_id === core.buildHeartbeat({ studioVersion: "1", probe: ok }).machine_id);
  const down = core.buildHeartbeat({ studioVersion: "0.7.306", probe: { ok: false, version: null, capabilities: [] }, build: true });
  assert.equal(down.bridge_ok, false); assert.deepEqual(down.features, ["excel-convert"]);
  assert.deepEqual(core.buildHeartbeat({ studioVersion: "0.7.306", probe: ok, build: false }).features, ["bridge"]);
});

test("probeBridge : /health prêt, arrêté, mal formé, absent", async () => {
  const up = fake(() => json(200, { status: "ready", version: "0.7.306", capabilities: ["a", "b"] }));
  assert.deepEqual(await core.probeBridge({ bridgeUrl: "http://127.0.0.1:4321/" }, up.f), { ok: true, version: "0.7.306", capabilities: ["a", "b"] });
  assert.equal(up.calls[0].url, "http://127.0.0.1:4321/health");
  assert.equal((await core.probeBridge({ bridgeUrl: "http://127.0.0.1:1" }, (async () => { throw new Error("refused"); }) as unknown as typeof fetch)).ok, false);
  assert.equal((await core.probeBridge({ bridgeUrl: "http://x" }, fake(() => json(200, { status: "starting" })).f)).ok, false);
  assert.equal((await core.probeBridge({ bridgeUrl: "http://x" }, fake(() => json(500, {})).f)).ok, false);
  assert.equal((await core.probeBridge(undefined)).ok, false);
});

test("heartbeat, tâches, projet : routes, jeton et corps", async () => {
  reset(); memory.set("berkios.atelier.session.v1", "tok"); memory.set("berkios.atelier.user.v1", "a@b.c");
  const c = fake((url, init) => {
    if (url.endsWith("/studio/heartbeat")) return json(200, { ok: true, ready: true, issues: [], jobs: [{ id: 7, order_id: 3, app_name: "Stock", filename: "s.xlsx", status: "queued", machine_id: null }], heartbeat_seconds: 30 });
    if (url.includes("/studio/jobs/7/take")) return json(200, { id: 7 });
    if (url.endsWith("/studio/jobs/7/done")) return json(200, { id: 7 });
    if (url.endsWith("/studio/orders/3/project") && init.method === "PUT") return json(200, { revision: 2, size_bytes: 5 });
    if (url.endsWith("/studio/orders/3/project")) return new Response('{"a":1}', { status: 200, headers: { "X-Project-Revision": "4" } });
    if (url.endsWith("/studio/orders/9/project")) return json(404, { detail: "Aucun projet" });
    if (url.endsWith("/admin/orders/3/source")) return new Response(new Uint8Array([80, 75, 3, 4]), { status: 200 });
    return json(404, {});
  });
  const r = await core.sendHeartbeat({ studioVersion: "0.7.306", probe: { ok: true, version: "0.7.306", capabilities: [] }, build: true }, c.f);
  assert.equal(r.jobs[0].id, 7);
  assert.equal((c.calls[0].init.headers as Record<string, string>).Authorization, "Bearer tok");
  await core.takeJob(7, c.f); assert.match(c.calls[1].url, /machine_id=studio-/);
  await core.finishJob(7, false, "boom", c.f); assert.deepEqual(JSON.parse(String(c.calls[2].init.body)), { ok: false, message: "boom" });
  assert.deepEqual(await core.downloadProject(3, c.f), { content: '{"a":1}', revision: 4 });
  assert.equal(await core.downloadProject(9, c.f), null);
  assert.deepEqual(await core.uploadProject(3, "stock.berkios", '{"a":2}', c.f), { revision: 2, size_bytes: 5 });
  const put = c.calls.at(-1)!; assert.equal(put.init.method, "PUT"); assert.ok(put.init.body instanceof FormData);
  const file = await core.downloadSource(3, "s.xlsx", c.f); assert.equal(file.name, "s.xlsx"); assert.equal(file.size, 4);
});

test("409 du serveur (aucun Studio opérationnel…) devient une erreur « conflict » lisible", async () => {
  reset(); memory.set("berkios.atelier.session.v1", "tok"); memory.set("berkios.atelier.user.v1", "a@b.c");
  await assert.rejects(core.takeJob(1, fake(() => json(409, { detail: "déjà prise" })).f), (e: unknown) => e instanceof core.AtelierError && e.kind === "conflict" && /déjà prise/.test(e.message));
});

// ───── Garde-fous de code : la conversion n'est plus publique ─────
test("main.ts n'importe plus le convertisseur statiquement et ne le charge que via le chargeur d'atelier", () => {
  const main = read("src/main.ts");
  assert.doesNotMatch(main, /^import \{ convertExcelFileInBrowser \}/m);
  assert.doesNotMatch(main, /from "\.\/excel-import-browser\.ts"/);
  assert.match(main, /const convertExcelFileInBrowser = await loadConverter\(\)/);
});

test("le chargeur teste la forme littérale import.meta.env.VITE_ATELIER (suppression du convertisseur du Studio public)", () => {
  const loader = read("src/atelier-loader.ts");
  assert.match(loader, /import\.meta\.env\.VITE_ATELIER !== "1"/);
  assert.match(loader, /throw new Error\(/);
  assert.ok(loader.indexOf("VITE_ATELIER") < loader.indexOf('import("./excel-import-browser.ts")'));
});

test("le menu d'import Excel est caché par défaut et chaque point d'entrée vérifie la garde atelier avant de convertir", () => {
  const main = read("src/main.ts");
  assert.match(main, /<button id="menu-excel-import" type="button" hidden>/);
  assert.match(main, /<button id="menu-atelier" type="button" hidden/);
  const click = main.indexOf('$("#menu-excel-import").addEventListener("click"');
  const gate1 = main.indexOf("if (!atelierGate())", click);
  assert.ok(click > 0 && gate1 > click && gate1 < main.indexOf("bridge?.importExcel", click));
  const change = main.indexOf('$("#excel-file-browser").addEventListener("change"');
  const gate2 = main.indexOf("if (!atelierGate())", change);
  assert.ok(change > 0 && gate2 > change && gate2 < main.indexOf("loadConverter()", change));
});

test("le Studio public conserve l'ouverture de projets déjà convertis (grille, événements, mode Excel)", () => {
  const main = read("src/main.ts");
  for (const id of ["menu-excel-sheets", "menu-excel-events", "menu-excel"]) assert.match(main, new RegExp(`id="${id}"`));
  assert.match(main, /function importedExcelSheets\(\)/);
});

test("l'adresse du serveur ExcelPro est interne : jamais saisie par l'utilisateur", () => {
  assert.doesNotMatch(read("src/atelier-ui.ts"), /id="at-(url|server|api)/i);
});
