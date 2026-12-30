import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const bridgeFile = path.join(here, "..", "server.mjs");
const bridgeToken = "plan-enforcement-test-token";
const plans = {
  "free-token": { plan: "free", capabilities: { mobileBuild: false, webBuild: false, desktopBuild: false, excelMode: false, websiteCreation: false } },
  "starter-token": { plan: "starter", capabilities: { mobileBuild: true, webBuild: false, desktopBuild: false, excelMode: false, websiteCreation: false } },
  "pro-token": { plan: "pro", capabilities: { clientServer: true, mobileBuild: true, webBuild: true, desktopBuild: true, excelMode: true, websiteCreation: true } },
};
let accountServer, bridge, baseUrl, accountUrl;

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

before(async () => {
  accountServer = http.createServer((req, res) => {
    if (req.url === "/api/account/capabilities" && req.method === "GET") {
      const token = String(req.headers.authorization || "").replace(/^Bearer\s+/, "");
      const value = plans[token];
      res.writeHead(value ? 200 : 401, { "content-type": "application/json" });
      res.end(JSON.stringify(value || { error: "unauthorized" }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" }); res.end("{}");
  });
  accountServer.listen(0, "127.0.0.1");
  await once(accountServer, "listening");
  accountUrl = `http://127.0.0.1:${accountServer.address().port}`;
  const port = await freePort();
  bridge = spawn(process.execPath, [bridgeFile], { cwd: path.join(here, ".."), env: { ...process.env, BERKIOS_BRIDGE_PORT: String(port), BERKIOS_BRIDGE_TOKEN: bridgeToken, BERKIOS_ALLOWED_ORIGINS: "http://127.0.0.1:5173", BERKIOS_ACCOUNT_ENFORCEMENT: "1", BERKIOS_ACCOUNT_API_URL: accountUrl, BERKIOS_OUTPUT_DIR: path.join(here, ".account-plan-output") }, stdio: "ignore" });
  baseUrl = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${baseUrl}/health`)).ok) return; } catch { /* wait */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Bridge avec contrôle d'abonnement non démarré");
});

after(async () => {
  bridge?.kill();
  if (accountServer) await new Promise((resolve) => accountServer.close(resolve));
});

async function post(route, accountToken, body = {}) {
  const response = await fetch(`${baseUrl}${route}`, { method: "POST", headers: { authorization: `Bearer ${bridgeToken}`, "content-type": "application/json" }, body: JSON.stringify({ ...body, accountToken }) });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

async function excelStatus(accountToken) {
  const response = await fetch(`${baseUrl}/api/excel/status`, { headers: { authorization: `Bearer ${bridgeToken}`, "x-berkios-account-token": accountToken } });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

test("Free conserve la CLI mais ne peut pas créer de build mobile, Web ou Desktop", async () => {
  const cli = await post("/api/compile", "free-token", { mode: "core", source: "application Test\n  ecran Accueil" });
  assert.notEqual(cli.status, 401, JSON.stringify(cli.body));
  assert.notEqual(cli.status, 403, JSON.stringify(cli.body));
  assert.equal((await post("/api/generate", "free-token", { buildTarget: "android-apk" })).status, 403);
  assert.equal((await post("/api/generate", "free-token", { buildTarget: "web" })).status, 403);
  assert.equal((await post("/api/generate", "free-token", { buildTarget: "windows" })).status, 403);
});

test("Starter autorise le mobile mais refuse Web, Excel et sites Web", async () => {
  assert.notEqual((await post("/api/generate", "starter-token", { buildTarget: "android-apk" })).status, 403);
  assert.equal((await post("/api/generate", "starter-token", { buildTarget: "web" })).status, 403);
  assert.equal((await excelStatus("starter-token")).status, 403);
  assert.equal((await post("/api/site/archive", "starter-token", {})).status, 403);
});

test("Pro autorise les fonctionnalités avancées", async () => {
  assert.equal((await excelStatus("pro-token")).status, 200);
  const website = await post("/api/site/archive", "pro-token", {});
  assert.notEqual(website.status, 403, JSON.stringify(website.body));
  const webBuild = await post("/api/generate", "pro-token", { buildTarget: "web", engine: "site" });
  assert.notEqual(webBuild.status, 403, JSON.stringify(webBuild.body));
});

test("le développement client-serveur est réservé à Pro et Premium", async () => {
  for (const token of ["free-token", "starter-token"]) {
    const refused = await post("/api/generate", token, { architecture: "client-serveur" });
    assert.equal(refused.status, 403, token);
    assert.equal(refused.body.error, "plan_does_not_allow_client_server");
  }
  const allowed = await post("/api/generate", "pro-token", { architecture: "client-serveur" });
  assert.notEqual(allowed.status, 403, JSON.stringify(allowed.body));
});
