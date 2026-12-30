// Connexion à une API (studio/src/model/api-connection.ts) : Bearer, login → jeton, refresh, OAuth2, clé d'API, protocoles.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  ApiAuthRequired, ApiConnectionError, ApiSession, buildRequest, buildSoapEnvelope, formatApiResult, getPath, parseHeaderLines,
  redactHeaders, resolveApiUrl, sanitizeConnection, validateApiUrl, type ApiConnectionConfig, type FetchLike,
} from "../src/model/api-connection.ts";

const realFetch: FetchLike = (url, init) => fetch(url, init) as ReturnType<FetchLike>;

interface Fake { server: Server; base: string; log: Array<{ method: string; url: string; auth: string; body: string; headers: IncomingMessage["headers"] }>; state: { access: string; refresh: string; logins: number; refreshes: number; expireNext: boolean } }

async function startFake(): Promise<Fake> {
  const log: Fake["log"] = [];
  const state = { access: "tok-1", refresh: "ref-1", logins: 0, refreshes: 0, expireNext: false };
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const auth = String(req.headers.authorization || "");
      log.push({ method: req.method || "", url: req.url || "", auth, body, headers: req.headers });
      const json = (code: number, v: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
      const url = new URL(req.url || "/", "http://x");
      if (url.pathname === "/api/v1/auth/login") {
        const b = JSON.parse(body || "{}");
        if (b.email === "a@b.c" && b.password === "secret") { state.logins++; state.access = `tok-${state.logins + 1}`; return json(200, { access_token: state.access, token_type: "bearer", expires_in: 3600, refresh_token: state.refresh, user: { id: 1 } }); }
        return json(401, { detail: "bad credentials" });
      }
      if (url.pathname === "/api/v1/auth/refresh") {
        const b = JSON.parse(body || "{}");
        if (b.refresh_token === state.refresh) { state.refreshes++; state.access = `tok-r${state.refreshes}`; return json(200, { access_token: state.access, refresh_token: state.refresh, expires_in: 3600 }); }
        return json(401, { detail: "bad refresh" });
      }
      if (url.pathname === "/token") {
        const f = new URLSearchParams(body);
        if (req.headers["content-type"]?.includes("x-www-form-urlencoded") && (f.get("grant_type") === "client_credentials" ? f.get("client_secret") === "cs" && f.get("client_id") === "cid" : f.get("username") === "u" && f.get("password") === "p")) { state.access = "oauth-tok"; return json(200, { access_token: "oauth-tok", expires_in: 60 }); }
        return json(401, {});
      }
      if (url.pathname === "/api/v1/me") {
        if (state.expireNext) { state.expireNext = false; return json(401, { detail: "expired" }); }
        if (auth !== `Bearer ${state.access}`) return json(401, { detail: "Not authenticated" });
        return json(200, { me: "ok", token: auth.slice(7) });
      }
      if (url.pathname === "/api/v1/key") { return req.headers["x-api-key"] === "K" || url.searchParams.get("api_key") === "K" ? json(200, { ok: true }) : json(401, {}); }
      if (url.pathname === "/api/v1/basic") { return auth === `Basic ${Buffer.from("user:pä:ss").toString("base64")}` ? json(200, { ok: true }) : json(401, {}); }
      if (url.pathname === "/graphql") { const b = JSON.parse(body); return b.query.includes("boom") ? json(200, { errors: [{ message: "Champ inconnu" }] }) : json(200, { data: { hello: b.variables?.who || "world" } }); }
      if (url.pathname === "/rpc") { const b = JSON.parse(body); return b.method === "nope" ? json(200, { jsonrpc: "2.0", id: b.id, error: { code: -32601, message: "Method not found" } }) : json(200, { jsonrpc: "2.0", id: b.id, result: b.params }); }
      if (url.pathname === "/soap") { res.writeHead(200, { "content-type": "text/xml" }); return res.end(`<Envelope><Body><Echo>${req.headers.soapaction}|${body.includes("<soap:Envelope")}</Echo></Body></Envelope>`); }
      if (url.pathname === "/api/v1/items" && req.method === "POST") return json(201, { created: JSON.parse(body) });
      return json(404, {});
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, log, state };
}

const loginConn = (base: string, extra: Partial<ConnectionAuth> = {}): ApiConnectionConfig => ({
  protocol: "rest", baseUrl: `${base}/api/v1`, headers: "",
  auth: { mode: "login", loginUrl: "/auth/login", loginUserField: "email", loginPasswordField: "password", refreshUrl: "/auth/refresh", ...extra },
});
type ConnectionAuth = ApiConnectionConfig["auth"];

test("Bearer fixe : le jeton fourni est envoyé dans Authorization", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn: ApiConnectionConfig = { protocol: "rest", baseUrl: `${f.base}/api/v1`, headers: "", auth: { mode: "bearer" } };
    await assert.rejects(s.request("a", conn, { path: "/me" }, realFetch), (e: unknown) => e instanceof ApiAuthRequired && e.needs[0] === "token");
    f.state.access = "mon-jeton";
    s.setSecrets("a", { token: "mon-jeton" });
    const r = await s.request("a", conn, { path: "/me" }, realFetch);
    assert.equal(r.status, 200); assert.deepEqual(r.data, { me: "ok", token: "mon-jeton" });
    assert.equal(f.log.at(-1)?.auth, "Bearer mon-jeton");
  } finally { f.server.close(); }
});

test("Jeton brut (sans préfixe) et en-tête personnalisé", () => {
  const s = new ApiSession(); s.setSecrets("a", { token: "abc" });
  const conn: ApiConnectionConfig = { protocol: "rest", baseUrl: "https://api.exemple.com", headers: "", auth: { mode: "bearer", headerName: "X-Auth-Token", scheme: "" } };
  const b = buildRequest(conn, { path: "/x" });
  (s as unknown as { applyAuth(id: string, c: ApiConnectionConfig, h: Record<string, string>, u: URL): void }).applyAuth("a", conn, b.headers, b.url);
  assert.equal(b.headers["X-Auth-Token"], "abc");
});

test("Login par identifiants (comme l'API Medigest) : connexion, jeton Bearer, déconnexion", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn = loginConn(f.base);
    await assert.rejects(s.request("m", conn, { path: "/me" }, realFetch), (e: unknown) => e instanceof ApiAuthRequired && e.needs.join() === "username,password");
    s.setSecrets("m", { username: "a@b.c", password: "secret" });
    const r = await s.request("m", conn, { path: "/me" }, realFetch);
    assert.equal(r.status, 200); assert.equal(r.reauthenticated, true);
    assert.equal(f.log[0].url, "/api/v1/auth/login");
    assert.deepEqual(JSON.parse(f.log[0].body), { email: "a@b.c", password: "secret" });
    assert.equal(f.log[1].auth, `Bearer ${f.state.access}`);
    assert.equal(s.status("m", conn).connected, true);
    // 2ᵉ appel : réutilise le jeton, sans nouveau login.
    await s.request("m", conn, { path: "/me" }, realFetch);
    assert.equal(f.state.logins, 1);
    s.clear("m");
    assert.equal(s.status("m", conn).connected, false);
    assert.deepEqual(s.getSecrets("m"), {});
  } finally { f.server.close(); }
});

test("Mauvais mot de passe : erreur claire, aucun jeton conservé", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); s.setSecrets("m", { username: "a@b.c", password: "faux" });
    await assert.rejects(s.request("m", loginConn(f.base), { path: "/me" }, realFetch), (e: unknown) => e instanceof ApiConnectionError && e.code === "login_failed" && /401/.test(e.message));
    assert.equal(s.status("m", loginConn(f.base)).connected, false);
  } finally { f.server.close(); }
});

test("401 sur un appel : rafraîchissement par refresh_token puis rejeu automatique", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn = loginConn(f.base); s.setSecrets("m", { username: "a@b.c", password: "secret" });
    await s.request("m", conn, { path: "/me" }, realFetch);
    f.state.expireNext = true;
    const r = await s.request("m", conn, { path: "/me" }, realFetch);
    assert.equal(r.status, 200); assert.equal(r.reauthenticated, true);
    assert.equal(f.state.refreshes, 1); assert.equal(f.state.logins, 1);
  } finally { f.server.close(); }
});

test("Refresh refusé : nouvelle connexion avec les identifiants en mémoire", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn = loginConn(f.base); s.setSecrets("m", { username: "a@b.c", password: "secret" });
    await s.request("m", conn, { path: "/me" }, realFetch);
    f.state.refresh = "autre"; f.state.expireNext = true;
    const r = await s.request("m", conn, { path: "/me" }, realFetch);
    assert.equal(r.status, 200); assert.equal(f.state.logins, 2);
  } finally { f.server.close(); }
});

test("Expiration (expires_in) : renouvellement avant l'appel", async () => {
  const f = await startFake(); let t = 1_000_000;
  try {
    const s = new ApiSession(() => t); const conn = loginConn(f.base); s.setSecrets("m", { username: "a@b.c", password: "secret" });
    await s.request("m", conn, { path: "/me" }, realFetch);
    t += 3_600_000;
    await s.request("m", conn, { path: "/me" }, realFetch);
    assert.equal(f.state.refreshes, 1);
  } finally { f.server.close(); }
});

test("Login formulaire OAuth2 (username/password) et chemin de jeton imbriqué", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession();
    const conn: ApiConnectionConfig = { protocol: "rest", baseUrl: f.base, headers: "", auth: { mode: "login", loginUrl: "/token", loginBody: "form", loginUserField: "username", loginPasswordField: "password" } };
    s.setSecrets("o", { username: "u", password: "p" });
    await s.connect("o", conn, realFetch);
    assert.equal(s.status("o", conn).connected, true);
    assert.equal(getPath({ data: { items: [{ t: "x" }] } }, "data.items[0].t"), "x");
    assert.equal(getPath({ a: 1 }, "__proto__.x"), undefined);
  } finally { f.server.close(); }
});

test("OAuth 2.0 client credentials", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession();
    const conn: ApiConnectionConfig = { protocol: "rest", baseUrl: `${f.base}/api/v1`, headers: "", auth: { mode: "oauth2-client", tokenUrl: `${f.base}/token`, clientId: "cid", scope: "read" } };
    s.setSecrets("c", { clientSecret: "cs" });
    f.state.access = "oauth-tok";
    const r = await s.request("c", conn, { path: "/me" }, realFetch);
    assert.equal(r.status, 200); assert.equal(f.log.at(-1)?.auth, "Bearer oauth-tok");
  } finally { f.server.close(); }
});

test("Clé d'API en en-tête et en paramètre, Basic avec accents", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); s.setSecrets("k", { apiKey: "K" });
    const hdr: ApiConnectionConfig = { protocol: "rest", baseUrl: `${f.base}/api/v1`, headers: "", auth: { mode: "api-key", headerName: "X-API-Key" } };
    assert.equal((await s.request("k", hdr, { path: "/key" }, realFetch)).status, 200);
    const qry: ApiConnectionConfig = { ...hdr, auth: { mode: "api-key", headerName: "api_key", keyIn: "query" } };
    assert.equal((await s.request("k", qry, { path: "/key" }, realFetch)).status, 200);
    s.setSecrets("b", { username: "user", password: "pä:ss" });
    assert.equal((await s.request("b", { ...hdr, auth: { mode: "basic" } }, { path: "/basic" }, realFetch)).status, 200);
  } finally { f.server.close(); }
});

test("REST : POST JSON, en-têtes fixes et en-têtes de la requête", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); s.setSecrets("m", { token: "tok-1" });
    const conn: ApiConnectionConfig = { protocol: "rest", baseUrl: `${f.base}/api/v1`, headers: "X-Tenant: pharma-1\n# commentaire", auth: { mode: "bearer" } };
    const r = await s.request("m", conn, { method: "POST", path: "items", body: { nom: "Paracétamol" }, headers: { "X-Trace": "1" }, query: { dry: true } }, realFetch);
    assert.equal(r.status, 201); assert.deepEqual(r.data, { created: { nom: "Paracétamol" } });
    const l = f.log.at(-1)!;
    assert.equal(l.url, "/api/v1/items?dry=true"); assert.equal(l.headers["x-tenant"], "pharma-1"); assert.equal(l.headers["x-trace"], "1");
    assert.match(formatApiResult(r), /^HTTP 201/);
  } finally { f.server.close(); }
});

test("GraphQL : variables, erreurs protocolaires signalées malgré HTTP 200", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn: ApiConnectionConfig = { protocol: "graphql", baseUrl: `${f.base}/graphql`, headers: "", auth: { mode: "none" } };
    const ok = await s.request("g", conn, { graphql: { query: "query($who:String){hello(who:$who)}", variables: { who: "Studio" } } }, realFetch);
    assert.deepEqual(ok.data, { data: { hello: "Studio" } }); assert.equal(ok.protocolError, undefined);
    const ko = await s.request("g", conn, { graphql: { query: "{ boom }" } }, realFetch);
    assert.equal(ko.protocolError, "Champ inconnu");
    await assert.rejects(s.request("g", conn, {}, realFetch), /GraphQL/);
  } finally { f.server.close(); }
});

test("JSON-RPC 2.0 : résultat et erreur", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn: ApiConnectionConfig = { protocol: "jsonrpc", baseUrl: `${f.base}/rpc`, headers: "", auth: { mode: "none" } };
    const ok = await s.request("r", conn, { rpc: { method: "echo", params: [1, 2] } }, realFetch);
    assert.deepEqual((ok.data as { result: unknown }).result, [1, 2]);
    const ko = await s.request("r", conn, { rpc: { method: "nope" } }, realFetch);
    assert.match(String(ko.protocolError), /-32601/);
  } finally { f.server.close(); }
});

test("SOAP : enveloppe ajoutée, SOAPAction, réponse XML en texte", async () => {
  const f = await startFake();
  try {
    const s = new ApiSession(); const conn: ApiConnectionConfig = { protocol: "soap", baseUrl: `${f.base}/soap`, headers: "", auth: { mode: "none" } };
    const r = await s.request("s", conn, { body: "<Echo/>", soapAction: "urn:echo" }, realFetch);
    assert.equal(typeof r.data, "string"); assert.match(r.text, /"urn:echo"\|true/);
    assert.match(buildSoapEnvelope("<A/>"), /<soap:Body><A\/><\/soap:Body>/);
  } finally { f.server.close(); }
});

test("Sécurité : HTTPS obligatoire hors boucle locale, pas d'identifiants dans l'URL", () => {
  assert.throws(() => validateApiUrl("http://api.exemple.com"), /HTTPS/);
  assert.throws(() => validateApiUrl("https://u:p@api.exemple.com"), /identifiants/);
  assert.throws(() => validateApiUrl("ftp://x"), /http\(s\)/);
  assert.equal(validateApiUrl("http://localhost:8000").hostname, "localhost");
  assert.equal(validateApiUrl("http://127.0.0.1:8000").hostname, "127.0.0.1");
});

test("Sécurité : le jeton ne part jamais vers une autre origine", () => {
  assert.throws(() => resolveApiUrl("https://api.exemple.com/v1", "https://evil.example/steal"), (e: unknown) => e instanceof ApiConnectionError && e.code === "origin_mismatch");
  assert.throws(() => resolveApiUrl("https://api.exemple.com/v1", "//evil.example/x"), /invalide/);
  assert.equal(resolveApiUrl("https://api.exemple.com/v1/", "/items?x=1", { y: 2 }).toString(), "https://api.exemple.com/v1/items?x=1&y=2");
  assert.equal(resolveApiUrl("https://api.exemple.com/v1", "https://api.exemple.com/v1/ok").pathname, "/v1/ok");
});

test("Sécurité : en-têtes validés (injection CRLF, en-têtes interdits) et masquage", () => {
  assert.throws(() => parseHeaderLines("X-A: ok\r\nX-B"), /invalide/);
  assert.throws(() => parseHeaderLines("Host: evil"), /navigateur/);
  assert.throws(() => parseHeaderLines("Bad Name: x"), /invalide/);
  assert.throws(() => buildRequest({ protocol: "rest", baseUrl: "https://a.b", headers: "", auth: { mode: "none" } }, { headers: { "X-A": "x\r\nInjected: 1" } }), /saut de ligne/);
  const r = redactHeaders({ Authorization: "Bearer abc", "X-API-Key": "k", Accept: "json" });
  assert.deepEqual(r, { Authorization: "••••••", "X-API-Key": "••••••", Accept: "json" });
});

test("Configuration : nettoyage à l'import, compatibilité avec les anciennes sources, aucun secret", () => {
  const legacy = sanitizeConnection(undefined, "bearer", "https://api.exemple.com/v1");
  assert.equal(legacy.auth.mode, "bearer"); assert.equal(legacy.baseUrl, "https://api.exemple.com/v1"); assert.equal(legacy.protocol, "rest");
  const dirty = sanitizeConnection({ protocol: "ftp", baseUrl: "x".repeat(5000), headers: 5, timeoutMs: 5, auth: { mode: "hack", token: "SECRET", password: "SECRET", loginMethod: "DELETE", keyIn: "cookie", tokenPath: "t" } });
  assert.equal(dirty.protocol, "rest"); assert.equal(dirty.baseUrl.length, 2000); assert.equal(dirty.headers, ""); assert.equal(dirty.timeoutMs, undefined);
  assert.equal(dirty.auth.mode, "none"); assert.equal(dirty.auth.tokenPath, "t");
  assert.ok(!JSON.stringify(dirty).includes("SECRET"));
});

test("Erreur réseau : message explicite (CORS / URL) et délai dépassé", async () => {
  const s = new ApiSession(); const conn: ApiConnectionConfig = { protocol: "rest", baseUrl: "https://api.exemple.com", headers: "", auth: { mode: "none" } };
  await assert.rejects(s.request("x", conn, {}, () => Promise.reject(new TypeError("fetch failed"))), (e: unknown) => e instanceof ApiConnectionError && e.code === "network" && /CORS/.test(e.message));
  await assert.rejects(s.request("x", conn, {}, () => Promise.reject(Object.assign(new Error("t"), { name: "TimeoutError" }))), (e: unknown) => e instanceof ApiConnectionError && e.code === "timeout");
});
