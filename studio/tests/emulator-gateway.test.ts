import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { createGateway, listenGateway } from "../emulateur/core/gateway.ts";

interface Seen { method?: string; url?: string; host?: string }

async function harness(validTokens = ["tok123"]) {
  const seen: Seen[] = [];
  const upstream = http.createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, host: req.headers.host });
    res.setHeader("Content-Type", "text/plain");
    res.end(`upstream:${req.url}`);
  });
  // Faux serveur de rechargement à chaud : accepte l'upgrade puis renvoie en écho ce qu'il reçoit.
  upstream.on("upgrade", (req, socket) => {
    seen.push({ method: "UPGRADE", url: req.url, host: req.headers.host });
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n");
    socket.on("data", (chunk) => socket.write(chunk));
    socket.on("end", () => socket.end());
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamPort = (upstream.address() as AddressInfo).port;
  const gateway = createGateway({ upstream: () => ({ port: upstreamPort, tls: false }), validToken: (t) => validTokens.includes(t) });
  const port = await listenGateway(gateway);
  const request = (method: string, path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
        let body = ""; res.on("data", (c) => (body += c)); res.on("end", () => resolve({ status: res.statusCode || 0, body, headers: res.headers }));
      });
      req.on("error", reject); req.end();
    });
  const close = async () => { gateway.closeAllConnections?.(); upstream.closeAllConnections?.(); await Promise.all([new Promise((r) => gateway.close(r)), new Promise((r) => upstream.close(r))]); };
  return { request, seen, port, close };
}

test("passerelle : le contrôle de santé répond sans jeton", async () => {
  const h = await harness();
  try { const r = await h.request("GET", "/__berkios/health"); assert.equal(r.status, 200); assert.equal(r.body, "ok"); assert.equal(h.seen.length, 0); }
  finally { await h.close(); }
});

test("passerelle : sans cookie de session, rien ne passe (l'éditeur du Studio n'est pas exposé)", async () => {
  const h = await harness();
  try {
    for (const path of ["/", "/src/main.ts", "/@vite/client", "/@fs/etc/passwd"]) assert.equal((await h.request("GET", path)).status, 401, path);
    assert.equal((await h.request("GET", "/", { Cookie: "bk_emu=inconnu" })).status, 401);
    assert.equal(h.seen.length, 0);
  } finally { await h.close(); }
});

test("passerelle : le lien de session ouvre un cookie HttpOnly et réécrit l'hôte", async () => {
  const h = await harness();
  try {
    assert.equal((await h.request("GET", "/__berkios/mobile/faux")).status, 404);
    const r = await h.request("GET", "/__berkios/mobile/tok123", { Host: "demo.trycloudflare.com", "X-Forwarded-Proto": "https" });
    assert.equal(r.status, 200);
    const cookie = String(r.headers["set-cookie"]);
    assert.match(cookie, /^bk_emu=tok123;/); assert.match(cookie, /HttpOnly/); assert.match(cookie, /Secure/); assert.match(cookie, /SameSite=Lax/);
    assert.equal(h.seen[0].host, `127.0.0.1:${(h.seen[0].host || "").split(":")[1]}`);
    assert.ok(!/trycloudflare/.test(h.seen[0].host || ""));
  } finally { await h.close(); }
});

test("passerelle : avec le cookie, les fichiers du lecteur passent mais pas l'API d'administration", async () => {
  const h = await harness();
  const cookie = { Cookie: "bk_emu=tok123" };
  try {
    assert.equal((await h.request("GET", "/src/main.ts", cookie)).status, 200);
    assert.equal((await h.request("GET", "/emulateur/mobile/mobile-runtime.ts?session=tok123", cookie)).status, 200);
    assert.equal((await h.request("GET", "/__berkios/emulator/session/tok123/status", cookie)).status, 200);
    assert.equal((await h.request("POST", "/__berkios/emulator/session/tok123/device", cookie)).status, 200);
    const refused: Array<[string, string]> = [
      ["POST", "/__berkios/emulator/session"],
      ["GET", "/__berkios/emulator/session/tok123"],
      ["GET", "/__berkios/emulator/session/tok123/devices"],
      ["POST", "/__berkios/emulator/session/tok123/update"],
      ["DELETE", "/__berkios/emulator/session/tok123"],
      ["POST", "/__berkios/emulator/session/tok123/status"],
      ["GET", "/__berkios/emulator/session/autre/status"],
      ["GET", "/__berkios/autre"]
    ];
    for (const [method, path] of refused) assert.equal((await h.request(method, path, cookie)).status, 403, `${method} ${path}`);
    assert.equal(h.seen.length, 4, "seules les 4 requêtes autorisées atteignent le Studio");
  } finally { await h.close(); }
});

test("passerelle : le WebSocket de rechargement à chaud exige le cookie puis circule dans les deux sens", async () => {
  const h = await harness();
  try {
    const denied = await new Promise<number>((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port: h.port, path: "/", headers: { Connection: "Upgrade", Upgrade: "websocket" } }, (res) => resolve(res.statusCode || 0));
      req.on("upgrade", () => reject(new Error("upgrade accepté sans cookie")));
      req.on("error", reject); req.end();
    });
    assert.equal(denied, 401);

    const echoed = await new Promise<string>((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port: h.port, path: "/?token=abc", headers: { Connection: "Upgrade", Upgrade: "websocket", Cookie: "bk_emu=tok123", Origin: "https://demo.lhr.life" } });
      req.on("upgrade", (_res, socket: net.Socket) => { socket.once("data", (d) => { socket.destroy(); resolve(String(d)); }); socket.write("ping"); });
      req.on("error", reject); req.end();
    });
    assert.equal(echoed, "ping");
    assert.equal(h.seen.at(-1)?.method, "UPGRADE");
  } finally { await h.close(); }
});
