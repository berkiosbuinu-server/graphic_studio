import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { validateAppId, buildRunArgs, renderCaddySnippet, names } from "../docker-spec.mjs";
import { Orchestrator } from "../orchestrator.mjs";
import { createControlServer } from "../control-api.mjs";
const { models, relations } = createRequire(import.meta.url)("../../../data-core/tests/fixtures.cjs");
const project = { name: "Gestion Clients", dataModels: models, dataRelations: relations };

function setup(failOn) {
  const calls = [];
  const run = async (cmd, args) => { calls.push([cmd, ...args]); if (failOn && failOn(args)) return { code: 1, stdout: "", stderr: "boom" }; return { code: 0, stdout: args[0] === "inspect" ? "running|healthy\n" : args[0] === "logs" ? "ligne1\n" : "", stderr: "" }; };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bsrv-"));
  const o = new Orchestrator({ dataRoot: root, domain: "apps.berkios.test", run });
  return { o, calls, root };
}

test("identifiants d'application : rejette tout ce qui pourrait sortir du cadre (chemins, majuscules, métacaractères)", () => {
  for (const ok of ["stock", "gestion-clients", "a12"]) assert.equal(validateAppId(ok), ok);
  for (const bad of ["", "ab", "../etc", "Stock", "a b", "a;rm -rf /", "a$(x)", "-abc", "abc-", "a--b", "1abc", "x".repeat(41), "a/b", "a\\b", null])
    assert.throws(() => validateAppId(bad), /invalide/, String(bad));
});

test("conteneur durci : lecture seule, aucune capacité, non-root, limites, réseau et volume dédiés", () => {
  const args = buildRunArgs({ id: "stock", image: "berkios/api-runtime:1.0", appDir: "/var/lib/berkios-server/apps/stock", corsOrigins: ["https://app.exemple.cd", "javascript:alert(1)"] });
  const has = (...seq) => args.join("\u0000").includes(seq.join("\u0000"));
  assert.ok(args.includes("--read-only")); assert.ok(has("--cap-drop", "ALL")); assert.ok(has("--security-opt", "no-new-privileges"));
  assert.ok(has("--user", "10001:10001")); assert.ok(has("--memory", "256m")); assert.ok(has("--pids-limit", "128"));
  assert.ok(has("--network", "berkios-net-stock")); assert.ok(has("-v", "berkios-data-stock:/data"));
  assert.ok(args.includes("/var/lib/berkios-server/apps/stock/manifest.json:/app/manifest.json:ro"));
  assert.ok(args.includes("BERKIOS_CORS_ORIGINS=https://app.exemple.cd"), "origine non http(s) écartée");
  assert.ok(!args.includes("--privileged") && !args.includes("--network=host") && !args.some((a) => /docker\.sock/.test(a)));
  assert.equal(args.at(-1), "berkios/api-runtime:1.0");
  assert.throws(() => buildRunArgs({ id: "stock", image: "x; rm", appDir: "/a" }), /image/);
  assert.throws(() => buildRunArgs({ id: "stock", image: "img", appDir: "relatif" }), /absolu/);
  assert.throws(() => buildRunArgs({ id: "stock", image: "img", appDir: "/a", limits: { memory: "1; rm" } }), /Limites/);
});

test("route HTTPS Caddy : un sous-domaine par application vers son conteneur", () => {
  assert.equal(renderCaddySnippet({ id: "stock", domain: "apps.berkios.test" }), "stock.apps.berkios.test {\n\tencode zstd gzip\n\theader -Server\n\treverse_proxy berkios-app-stock:8787\n}\n");
  assert.throws(() => renderCaddySnippet({ id: "stock", domain: "x.test}\nevil {" }), /domaine/);
});

test("create : artefacts générés, clés en clair rendues une seule fois, jamais stockées", () => {
  const { o, root } = setup();
  const r = o.create({ id: "gestion", name: "Gestion", project });
  assert.match(r.adminKey, /^bk_admin_/); assert.equal(r.url, "https://gestion.apps.berkios.test");
  const dir = path.join(root, "apps", "gestion");
  for (const f of ["manifest.json", "openapi.json", "schema.sqlite.sql", "schema.postgres.sql", "keys.json"]) assert.ok(fs.existsSync(path.join(dir, f)), f);
  const stored = fs.readFileSync(path.join(dir, "keys.json"), "utf8");
  assert.ok(!stored.includes(r.adminKey) && !stored.includes(r.writeKey));
  assert.throws(() => o.create({ id: "gestion", name: "x", project }), /déjà utilisé/);
  assert.throws(() => o.create({ id: "vide", name: "x", project: { name: "v", dataModels: [] } }), /aucun modèle/);
  assert.deepEqual(o.list().map((a) => a.id), ["gestion"]);
  o.close();
});

test("deploy : réseau interne, volume, conteneur, proxy rattaché, route écrite puis rechargement — dans cet ordre", async () => {
  const { o, calls, root } = setup();
  o.create({ id: "gestion", name: "Gestion", project });
  const r = await o.deploy("gestion");
  assert.equal(r.status, "running");
  const seq = calls.map((c) => c.slice(1, 3).join(" "));
  assert.deepEqual(seq.slice(0, 2), ["network create", "volume create"]);
  assert.ok(calls[0].includes("--internal"), "réseau privé sans accès Internet");
  assert.equal(calls[2][1], "run");
  assert.deepEqual(calls[3].slice(1), ["network", "connect", "berkios-net-gestion", "berkios-proxy"]);
  assert.deepEqual(calls[4].slice(1, 5), ["exec", "berkios-proxy", "caddy", "reload"]);
  assert.ok(fs.existsSync(path.join(root, "caddy", "gestion.caddy")));
  assert.ok(calls.every((c) => c[0] === "docker"));
  o.close();
});

test("deploy en échec : tout ce qui a été créé est annulé et l'application passe en « failed »", async () => {
  const { o, calls, root } = setup((args) => args[0] === "run");
  o.create({ id: "gestion", name: "Gestion", project });
  await assert.rejects(() => o.deploy("gestion"), /docker run a échoué/);
  assert.ok(calls.some((c) => c.slice(1).join(" ") === "network rm berkios-net-gestion"), "réseau supprimé");
  assert.ok(!fs.existsSync(path.join(root, "caddy", "gestion.caddy")));
  assert.equal(o.list()[0].status, "failed");
  o.close();
});

test("cycle de vie : update redémarre, stop/start, status, logs plafonnés ; remove conserve les données sauf purge explicite", async () => {
  const { o, calls, root } = setup();
  o.create({ id: "gestion", name: "Gestion", project }); await o.deploy("gestion");
  const keysBefore = fs.readFileSync(path.join(root, "apps", "gestion", "keys.json"), "utf8");
  calls.length = 0;
  await o.update("gestion", { name: "G", dataModels: [...models, { id: "m3", name: "Notes", fields: [{ name: "Texte", type: "TEXT" }] }], dataRelations: relations });
  assert.deepEqual(calls[0].slice(1), ["restart", "berkios-app-gestion"]);
  assert.equal(fs.readFileSync(path.join(root, "apps", "gestion", "keys.json"), "utf8"), keysBefore, "les clés sont conservées");
  assert.match(fs.readFileSync(path.join(root, "apps", "gestion", "manifest.json"), "utf8"), /notes/);
  assert.equal((await o.stop("gestion")).status, "stopped"); assert.equal((await o.start("gestion")).status, "running");
  assert.deepEqual(await o.status("gestion"), { id: "gestion", name: "Gestion", registered: "running", container: "running", health: "healthy", url: "https://gestion.apps.berkios.test" });
  await o.logs("gestion", 99999); assert.ok(calls.at(-1).includes("1000"));
  calls.length = 0;
  await o.remove("gestion");
  assert.ok(!calls.some((c) => c[1] === "volume"), "sans purge, le volume de données est conservé");
  assert.deepEqual(o.list(), []);
  o.create({ id: "autre", name: "A", project }); await o.deploy("autre"); calls.length = 0;
  await o.remove("autre", { purge: true });
  assert.ok(calls.some((c) => c.slice(1).join(" ") === "volume rm berkios-data-autre"));
  o.close();
});

test("API d'administration : jeton obligatoire, création complète, validation des identifiants, erreurs sans fuite", async () => {
  const { o } = setup();
  assert.throws(() => createControlServer({ orchestrator: o, adminToken: "court" }), /24 caractères/);
  const token = "t".repeat(32);
  const server = createControlServer({ orchestrator: o, adminToken: token });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/admin/v1`;
  const req = (method, p, body, tk = token) => fetch(base + p, { method, headers: { ...(tk ? { authorization: `Bearer ${tk}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await req("GET", "/health", null, null)).status, 200);
    assert.equal((await req("GET", "/apps", null, null)).status, 401);
    assert.equal((await req("GET", "/apps", null, "x".repeat(32))).status, 401);
    const created = await req("POST", "/apps", { id: "stock", name: "Stock", project });
    assert.equal(created.status, 201); const body = (await created.json()).data;
    assert.equal(body.status, "running"); assert.match(body.adminKey, /^bk_admin_/);
    assert.equal((await req("POST", "/apps", { id: "stock", name: "Stock", project })).status, 409);
    assert.equal((await req("POST", "/apps", { id: "../evil", name: "x", project })).status, 400);
    assert.equal((await req("POST", "/apps", { id: "vide", name: "x", project: { dataModels: [] } })).status, 422);
    assert.equal((await req("GET", "/apps/inconnu")).status, 404);
    assert.equal((await (await req("GET", "/apps/stock")).json()).data.health, "healthy");
    assert.equal((await req("POST", "/apps/stock/stop")).status, 200);
    assert.equal((await req("DELETE", "/apps/stock?purge=true")).status, 200);
    assert.equal((await req("GET", "/apps")).status, 200);
  } finally { await new Promise((r) => server.close(r)); o.close(); }
});

test("CORS du plan de contrôle : fermé par défaut, ouvert uniquement aux origines exactes déclarées", async () => {
  const { parseCorsOrigins } = await import("../control-api.mjs");
  assert.deepEqual(parseCorsOrigins("https://studio.exemple.cd/, http://localhost:5173, *, https://a.cd/chemin, javascript:alert(1), https://studio.exemple.cd"), ["https://studio.exemple.cd", "http://localhost:5173"]);
  const token = "t".repeat(32);
  for (const corsOrigins of [undefined, ["https://studio.exemple.cd"]]) {
    const { o } = setup();
    const server = createControlServer({ orchestrator: o, adminToken: token, corsOrigins });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${server.address().port}/admin/v1`;
    try {
      const good = await fetch(`${base}/apps`, { method: "OPTIONS", headers: { origin: "https://studio.exemple.cd", "access-control-request-method": "POST" } });
      const bad = await fetch(`${base}/apps`, { method: "OPTIONS", headers: { origin: "https://pirate.exemple" } });
      const real = await fetch(`${base}/apps`, { headers: { origin: "https://studio.exemple.cd", authorization: `Bearer ${token}` } });
      const evil = await fetch(`${base}/apps`, { headers: { origin: "https://pirate.exemple", authorization: `Bearer ${token}` } });
      if (corsOrigins) {
        assert.equal(good.status, 204);
        assert.equal(good.headers.get("access-control-allow-origin"), "https://studio.exemple.cd");
        assert.match(good.headers.get("access-control-allow-headers"), /authorization/);
        assert.equal(real.headers.get("access-control-allow-origin"), "https://studio.exemple.cd");
        assert.equal(real.headers.get("vary"), "Origin");
      } else assert.equal(good.headers.get("access-control-allow-origin"), null, "sans configuration, aucune origine n'est autorisée");
      assert.equal(bad.headers.get("access-control-allow-origin"), null);
      assert.equal(evil.headers.get("access-control-allow-origin"), null);
      assert.notEqual(bad.status, 204, "une origine inconnue n'obtient jamais de pré-vérification réussie");
    } finally { await new Promise((r) => server.close(r)); o.close(); }
  }
});
