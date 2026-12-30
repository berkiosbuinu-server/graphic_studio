import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = new Map<string, string>(), sess = new Map<string, string>();
const storage = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage(mem) });
Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage(sess) });

const h = await import("../src/hosting.ts");

function stubFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { calls.push({ url: String(url), init: init ?? {} }); return handler(String(url), init ?? {}); }) as typeof fetch;
  return calls;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const conn = { baseUrl: "https://admin.apps.exemple.cd", token: "t".repeat(32) };

test("identifiants : le Studio applique la même règle que le serveur", () => {
  for (const ok of ["stock", "gestion-clients", "a12"]) assert.ok(h.isValidAppId(ok), ok);
  for (const bad of ["", "ab", "Stock", "a b", "1abc", "a--b", "abc-", "../x", "x".repeat(41)]) assert.ok(!h.isValidAppId(bad), bad);
});

test("slugifyAppId produit toujours un identifiant valide", () => {
  for (const name of ["Gestion Clients", "  Été 2026 !! ", "123", "é", "", "---", "A".repeat(80), "Ça va très bien — merci", "x"]) {
    const id = h.slugifyAppId(name);
    assert.ok(h.isValidAppId(id), `${JSON.stringify(name)} → ${id}`);
  }
  assert.equal(h.slugifyAppId("Gestion Clients"), "gestion-clients");
  assert.equal(h.slugifyAppId("Été 2026"), "ete-2026");
});

test("adresse du serveur : HTTPS obligatoire hors machine locale, pas d'identifiants dans l'URL", () => {
  assert.deepEqual(h.normalizeServerUrl("admin.apps.exemple.cd/"), { ok: true, url: "https://admin.apps.exemple.cd" });
  assert.deepEqual(h.normalizeServerUrl("http://127.0.0.1:9100"), { ok: true, url: "http://127.0.0.1:9100" });
  assert.deepEqual(h.normalizeServerUrl("http://localhost:9100/"), { ok: true, url: "http://localhost:9100" });
  assert.equal(h.normalizeServerUrl("http://serveur.exemple.cd").ok, false);
  assert.equal(h.normalizeServerUrl("ftp://x.cd").ok, false);
  assert.equal(h.normalizeServerUrl("https://user:pw@x.cd").ok, false);
  assert.equal(h.normalizeServerUrl("").ok, false);
});

test("origines CORS : seules des origines exactes sont acceptées", () => {
  const r = h.parseOrigins("https://a.cd, https://a.cd/\nhttp://localhost:5173 javascript:alert(1) https://b.cd/chemin *");
  assert.deepEqual(r.origins, ["https://a.cd", "http://localhost:5173"]);
  assert.deepEqual(r.rejected, ["javascript:alert(1)", "https://b.cd/chemin", "*"]);
});

test("le Studio utilise la session du compte BERKIOS : aucun jeton saisi, aucun jeton d'administration stocké", () => {
  mem.clear(); sess.clear();
  assert.equal(h.savedServerUrl(), "https://server.berkios.online", "serveur BERKIOS par défaut");
  assert.equal(h.currentToken(), ""); assert.equal(h.currentConnection(), null, "pas connecté au compte = pas de connexion");
  mem.set("berkios.graphic.session.v1", "session-du-compte");
  assert.equal(h.currentToken(), "session-du-compte");
  assert.deepEqual(h.currentConnection(), { baseUrl: "https://server.berkios.online", token: "session-du-compte" });
  h.saveServerUrl("https://s.cd");
  assert.equal(h.currentConnection()?.baseUrl, "https://s.cd");
  assert.equal(sess.size, 0, "rien dans sessionStorage");
  mem.delete("berkios.graphic.session.v1");
  assert.equal(h.currentConnection(), null, "déconnexion du compte = déconnexion de l'hébergement");
});

test("requêtes : jeton Bearer, chemin /admin/v1, aucun cookie, corps JSON", async () => {
  const calls = stubFetch((_url, init) => init.method === "GET" ? json(200, { data: [{ id: "stock", name: "Stock", status: "running" }] }) : json(201, { data: { id: "stock", url: "https://stock.apps.cd", status: "running", adminKey: "bk_admin_x", writeKey: "bk_write_y" } }));
  assert.equal((await h.listApps(conn))[0].id, "stock");
  assert.equal(calls[0].url, "https://admin.apps.exemple.cd/admin/v1/apps");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Bearer ${conn.token}`);
  assert.equal(calls[0].init.credentials, "omit");
  const r = await h.deployApp(conn, { id: "stock", name: "Stock", project: { name: "Stock", dataModels: [], dataRelations: [] }, corsOrigins: ["https://a.cd"] });
  assert.equal(r.adminKey, "bk_admin_x");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(JSON.parse(String(calls[1].init.body)).corsOrigins[0], "https://a.cd");
});

test("identifiants d'application encodés dans l'URL ; purge et journaux", async () => {
  const calls = stubFetch(() => json(200, { data: { logs: "ligne 1", id: "x", removed: true, dataPurged: true } }));
  await h.removeApp(conn, "stock", true);
  assert.equal(calls[0].url, "https://admin.apps.exemple.cd/admin/v1/apps/stock?purge=true");
  assert.equal(calls[0].init.method, "DELETE");
  await h.removeApp(conn, "stock", false);
  assert.ok(!calls[1].url.includes("purge"), "sans purge, les données sont conservées");
  assert.equal(await h.appLogs(conn, "stock", 99999), "ligne 1");
  assert.ok(calls[2].url.endsWith("tail=1000"), "tail borné à 1000");
  await h.controlApp(conn, "a/../b", "restart");
  assert.ok(calls[3].url.includes("a%2F..%2Fb"), "l'identifiant ne peut pas sortir du chemin");
});

test("erreurs : jeton refusé, serveur, Docker, réseau, absence de connexion", async () => {
  stubFetch(() => json(401, { error: { message: "Jeton d'administration invalide." } }));
  await assert.rejects(h.listApps(conn), (e: Error) => e instanceof h.HostingError && e.kind === "unauthorized");
  stubFetch(() => json(409, { error: { message: "Cet identifiant d'application est déjà utilisé." } }));
  await assert.rejects(h.deployApp(conn, { id: "stock", name: "x", project: { name: "x", dataModels: [], dataRelations: [] }, corsOrigins: [] }), /déjà utilisé/);
  stubFetch(() => json(502, { error: { message: "docker run a échoué : boom" } }));
  await assert.rejects(h.controlApp(conn, "stock", "start"), /Docker a refusé/);
  stubFetch(() => { throw new TypeError("fetch failed"); });
  await assert.rejects(h.listApps(conn), (e: Error) => e instanceof h.HostingError && e.kind === "network" && /CORS/.test(e.message));
  await assert.rejects(h.listApps(null), (e: Error) => e instanceof h.HostingError && e.kind === "not-configured");
});

test("testConnection : vérifie /health puis le jeton", async () => {
  const calls = stubFetch((url) => url.endsWith("/health") ? json(200, { data: { status: "ok" } }) : json(200, { data: [] }));
  assert.deepEqual(await h.testConnection(conn), { apps: 0 });
  assert.ok(calls[0].url.endsWith("/admin/v1/health"));
  assert.ok(!(calls[0].init?.headers), "le jeton n'est pas envoyé à la route publique /health");
  stubFetch(() => new Response("<html>nginx</html>", { status: 404 }));
  await assert.rejects(h.testConnection(conn), /ne répond pas comme un serveur BERKIOS/);
});

test("seuls modèles et relations quittent le Studio", () => {
  const spec = h.backendSpecOf({ name: "Stock", dataModels: [{ name: "Produit", fields: [{}] }], dataRelations: [], widgets: [{ secret: 1 }], excelWorkbook: { x: 1 } } as never);
  assert.deepEqual(Object.keys(spec).sort(), ["dataModels", "dataRelations", "name"]);
  assert.equal(JSON.stringify(spec).includes("secret"), false);
});

test("préparation au déploiement : bloquant, avertissements, Excel", () => {
  assert.equal(h.deployReadiness({ name: "x", dataModels: [] }).canDeploy, false);
  const ok = h.deployReadiness({ name: "x", dataModels: [{ name: "P", fields: [{}] }] });
  assert.equal(ok.canDeploy, true);
  assert.ok(ok.items.every((i) => i.level !== "blocker"));
  const empty = h.deployReadiness({ name: "x", dataModels: [{ name: "Vide", fields: [] }] });
  assert.ok(empty.items.some((i) => i.level === "warn" && /Vide/.test(i.text)));
  const excel = h.deployReadiness({ name: "x", mode: "excel", dataModels: [{ name: "P", fields: [{}] }], excelWorkbook: {} });
  assert.ok(excel.items.some((i) => i.level === "warn" && /Excel Cloud/.test(i.text)), "le mode Excel renvoie vers Excel Cloud");
  const huge = h.deployReadiness({ name: "x", dataModels: [{ name: "P", fields: [{ pad: "x".repeat(5 * 1024 * 1024) }] }] });
  assert.equal(huge.canDeploy, false);
  const many = h.deployReadiness({ name: "x", dataModels: Array.from({ length: 201 }, () => ({ name: "m", fields: [{}] })) });
  assert.equal(many.canDeploy, false);
});

test("étapes Excel Cloud : commandes alignées sur le CLI de la phase 3, noms protégés", () => {
  const steps = h.cloudSteps({ workbook: "Gestion scolaire.xlsx", tenant: "ecole-001" });
  assert.deepEqual(steps.map((s) => s.id), ["analyze", "plan", "provision", "dry-run", "import"]);
  assert.match(steps[0].command!, /^npm run cloud:analyze -- "Gestion scolaire\.xlsx" --out "Gestion scolaire\.cloud-analysis\.json"$/);
  assert.match(steps[1].command!, /--tenant ecole-001/);
  assert.match(steps[3].command!, /--dry-run$/);
  assert.ok(!/--dry-run/.test(steps[4].command!), "l'importation réelle n'est pas une simulation");
  assert.match(steps[4].command!, /^DATABASE_URL=postgres:\/\/… /);
  const evil = h.cloudSteps({ workbook: 'a"; rm -rf ~ #.xlsx', tenant: "t-001" })[0].command!;
  assert.ok(evil.includes('\\"'), "guillemets échappés");
  assert.ok(h.isValidTenant("entreprise-001") && !h.isValidTenant("Entreprise") && !h.isValidTenant("a;b"));
});

test("résumé du classeur converti", () => {
  assert.equal(h.summarizeWorkbook({ name: "x" }), null);
  const s = h.summarizeWorkbook({ name: "x", excelWorkbook: { sheets: [{ name: "A", cells: { A1: { value: 1 }, B1: { value: { formula: "=SUM(A1)" } } } }] }, excelTables: [{ name: "A", rows: [{}, {}], columns: [{}, {}, {}] }] });
  assert.deepEqual(s, { sheets: 1, tables: [{ name: "A", rows: 2, columns: 3 }], formulas: 1, hasVba: false });
});

test("fichier de clés : contient l'URL et les deux clés", () => {
  const t = h.keysFileText({ id: "stock", url: "https://stock.apps.cd" }, { adminKey: "A", writeKey: "W" });
  assert.match(t, /URL=https:\/\/stock\.apps\.cd/); assert.match(t, /ADMIN_KEY=A/); assert.match(t, /WRITE_KEY=W/);
});

test("branchement : la page est initialisée, accessible depuis le ruban et par #/hebergement", () => {
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /initHostingPage\(\{/);
  for (const id of ["rb-hosting-apps", "rb-hosting-deploy", "rb-hosting-excel", "rb-hosting-server"]) {
    assert.match(main, new RegExp(`id="${id}"`)); assert.match(main, new RegExp(`on\\("${id}"`));
  }
  assert.match(main, /openHostingFromHash\(\)/);
  const page = readFileSync(new URL("../src/hosting-page.ts", import.meta.url), "utf8");
  assert.match(page, /#\/hebergement/);
});

test("Excel Cloud : le classeur est envoyé en binaire, le rapport en texte, jamais l'adresse de PostgreSQL", async () => {
  const calls = stubFetch((url) => url.includes("format=md") ? new Response("# Rapport", { status: 200 }) : json(201, { data: { workbookId: "a".repeat(64), fileName: "Mon classeur.xlsx", size: 4 } }));
  const bytes = new Blob([new Uint8Array([0x50, 0x4b, 3, 4])]);
  const up = await h.uploadWorkbook(conn, bytes, "Mon classeur é.xlsx");
  assert.equal(up.workbookId.length, 64);
  assert.equal(calls[0].init.method, "PUT");
  assert.equal((calls[0].init.headers as Record<string, string>)["Content-Type"], "application/octet-stream");
  assert.ok(calls[0].url.endsWith("/admin/v1/excel-cloud/workbooks?name=Mon%20classeur%20%C3%A9.xlsx"));
  assert.equal(calls[0].init.body, bytes, "le fichier n'est pas converti en JSON");
  assert.equal(await h.cloudReportMarkdown(conn, "abc123", "dry-run"), "# Rapport");
  assert.ok(calls[1].url.endsWith("/excel-cloud/imports/abc123/report?kind=dry-run&format=md"));
  await h.startCloudImport(conn, "abc123");
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), { confirm: true }, "l'importation exige une confirmation explicite");
  for (const c of calls) assert.ok(!/postgres|DATABASE/i.test(c.url + String(c.init.body ?? "")), "aucune information de base de données ne transite par le Studio");
});

test("Excel Cloud : contrôles avant envoi et mapping sans perte", () => {
  assert.equal(h.checkWorkbookFile({ name: "a.xlsx", size: 10 }, 100), null);
  assert.equal(h.checkWorkbookFile({ name: "A.XLSM", size: 10 }, 100), null);
  assert.match(h.checkWorkbookFile({ name: "a.csv", size: 10 }, 100)!, /Format/);
  assert.match(h.checkWorkbookFile({ name: "a.xlsx", size: 0 }, 100)!, /vide/);
  assert.match(h.checkWorkbookFile({ name: "a.xlsx", size: 200 * 1048576 }, 50 * 1048576)!, /50 Mo/);
  const m1 = h.withMapping({}, "sheet_1_x", { primaryKeyField: "code" });
  const m2 = h.withMapping(m1, "sheet_1_x", { field: { key: "montant", type: "NUMERIC" } });
  const m3 = h.withMapping(m2, "sheet_2_y", { field: { key: "n", nullable: false } });
  assert.deepEqual(m3, { sheet_1_x: { primaryKeyField: "code", fields: { montant: { type: "NUMERIC" } } }, sheet_2_y: { fields: { n: { nullable: false } } } });
  assert.deepEqual(h.withMapping(m3, "sheet_1_x", { primaryKeyField: null }).sheet_1_x, { fields: { montant: { type: "NUMERIC" } } });
  assert.deepEqual(m1, { sheet_1_x: { primaryKeyField: "code" } }, "l'objet d'origine n'est pas modifié");
});

test("branchement : la vue Excel Cloud est reliée à la page", () => {
  const page = readFileSync(new URL("../src/hosting-page.ts", import.meta.url), "utf8");
  for (const fn of ["cloudClick(t)", "cloudChange(", "cloudInput(el)", "cloudSubmit(", "cloudDrop(", "enterCloud()", "leaveCloud()", "resetCloud()"]) assert.ok(page.includes(fn), fn);
});

test("withMapping : le traitement d'un champ sensible s'ajoute, et « rejeter » (défaut) le retire sans toucher au reste", () => {
  const m1 = h.withMapping({}, "sheet_1_u", { field: { key: "mot_de_passe", sensitiveMode: "hash" } });
  assert.deepEqual(m1, { sheet_1_u: { fields: { mot_de_passe: { sensitiveMode: "hash" } } } });
  const m2 = h.withMapping(m1, "sheet_1_u", { field: { key: "mot_de_passe", type: "TEXT" } });
  assert.deepEqual(m2.sheet_1_u.fields?.mot_de_passe, { sensitiveMode: "hash", type: "TEXT" });
  assert.deepEqual(h.withMapping(m2, "sheet_1_u", { field: { key: "mot_de_passe", sensitiveMode: "reject" } }).sheet_1_u.fields?.mot_de_passe, { type: "TEXT" });
  assert.deepEqual(m1, { sheet_1_u: { fields: { mot_de_passe: { sensitiveMode: "hash" } } } }, "l'original n'est pas modifié");
  assert.deepEqual([...h.SENSITIVE_MODES], ["reject", "hash", "discard"]);
  for (const m of h.SENSITIVE_MODES) assert.ok(h.SENSITIVE_MODE_LABELS[m]);
});

test("verifyCloudSecret : POST vers la bonne route, secret dans le corps seulement, réponse valide/non valide", async () => {
  const calls = stubFetch(() => json(200, { data: { valid: true } }));
  const r = await h.verifyCloudSecret(conn, "abc123", { table: "utilisateurs", field: "mot_de_passe", key: "U001", secret: "S3cret & co" });
  assert.deepEqual(r, { valid: true });
  assert.equal(calls[0].url, `${conn.baseUrl}/admin/v1/excel-cloud/imports/abc123/verify-secret`);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].url.includes("S3cret"), false);
  assert.equal(JSON.parse(String(calls[0].init.body)).secret, "S3cret & co");
});

test("verifyCloudSecret : la colonne de recherche (by) est transmise dans le corps", async () => {
  const calls = stubFetch(() => json(200, { data: { valid: false } }));
  await h.verifyCloudSecret(conn, "abc123", { table: "comptes", field: "mot_de_passe", key: "a@x.cd", secret: "x", by: "email" });
  assert.equal(JSON.parse(String(calls[0].init.body)).by, "email");
});
