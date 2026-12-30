"use strict";

const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");

const SESSION_COOKIE = "bk_emu";
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const MAX_PROJECT_BYTES = 7_500_000;
const MAX_BODY_BYTES = 8_000_000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_SESSIONS = 20;
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff",
  ".woff2": "font/woff2", ".ttf": "font/ttf", ".map": "application/json",
};

function json(res, status, data) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(data));
}
function text(res, status, value, headers = {}) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(value);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      raw += chunk;
      if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
        reject(new Error("Payload trop volumineux (8 Mo maximum)."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error("Corps JSON invalide.")); }
    });
    req.on("error", reject);
  });
}
function validProject(project) {
  if (!project || typeof project !== "object") return false;
  try { return Buffer.byteLength(JSON.stringify(project), "utf8") <= MAX_PROJECT_BYTES; }
  catch { return false; }
}
function getLanAddress() {
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const item of entries || []) {
      if (item && item.family === "IPv4" && !item.internal && !item.address.startsWith("169.254.")) return item.address;
    }
  }
  return "127.0.0.1";
}
function getCookie(header, name) {
  for (const part of String(header || "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return "";
}
function safeFile(root, requestPath) {
  let decoded;
  try { decoded = decodeURIComponent(requestPath); } catch { return null; }
  if (decoded.includes("\0")) return null;
  const rel = decoded === "/" ? "/index.html" : decoded;
  const base = path.resolve(root);
  const file = path.resolve(base, `.${rel}`);
  return file === base || file.startsWith(base + path.sep) ? file : null;
}
function resolveExecutable(command) {
  const win = process.platform === "win32";
  const names = win ? [`${command}.exe`, command] : [command];
  const candidates = [];
  const envPath = process.env.PATH || process.env.Path || "";
  for (const entry of envPath.split(path.delimiter).filter(Boolean)) for (const name of names) candidates.push(path.join(entry.replace(/^"|"$/g, ""), name));
  if (win) {
    const pf = process.env.ProgramFiles || "C:\\Program Files";
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    const winRoot = process.env.SystemRoot || "C:\\Windows";
    if (command === "cloudflared") candidates.push(path.join(pf86, "cloudflared", "cloudflared.exe"), path.join(pf, "cloudflared", "cloudflared.exe"), path.join(local, "Microsoft", "WinGet", "Links", "cloudflared.exe"));
    if (command === "ssh") candidates.push(path.join(winRoot, "System32", "OpenSSH", "ssh.exe"), path.join(pf, "OpenSSH", "ssh.exe"));
  } else if (command === "cloudflared") candidates.push("/usr/bin/cloudflared", "/usr/local/bin/cloudflared", "/opt/homebrew/bin/cloudflared");
  else if (command === "ssh") candidates.push("/usr/bin/ssh", "/usr/local/bin/ssh", "/bin/ssh");
  return candidates.find((candidate) => { try { return fs.existsSync(candidate); } catch { return false; } }) || command;
}
function tunnelUrl(output) {
  const matches = String(output).match(/https:\/\/[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:trycloudflare\.com|lhr\.life)/gi) || [];
  return matches.find((value) => !value.includes("api.trycloudflare.com")) || null;
}

function createTunnelManager(port, onLog = () => {}) {
  let child = null;
  let current = null;
  let starting = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    const processToStop = child;
    child = null;
    current = null;
    if (processToStop && !processToStop.killed) { try { processToStop.kill(); } catch {} }
  };
  const start = () => {
    if (current) return Promise.resolve(current);
    if (starting) return starting;
    stopped = false;
    starting = (async () => {
      const custom = String(process.env.BERKIOS_PUBLIC_URL || "").trim().replace(/\/+$/, "");
      if (custom) {
        let parsed;
        try { parsed = new URL(custom); } catch { throw new Error("BERKIOS_PUBLIC_URL doit être une URL HTTP(S) valide."); }
        if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) throw new Error("BERKIOS_PUBLIC_URL doit être une URL HTTP(S) valide, sans identifiant.");
        current = { url: custom, provider: "personnalisé", verified: false };
        return current;
      }
      const providers = [
        { label: "Cloudflare Tunnel", command: "cloudflared", args: ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`] },
        { label: "localhost.run (OpenSSH)", command: "ssh", args: ["-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=2", "-R", `80:127.0.0.1:${port}`, "nokey@localhost.run"] },
      ];
      const failures = [];
      for (const provider of providers) {
        if (stopped) throw new Error("Démarrage du tunnel annulé.");
        const command = resolveExecutable(provider.command);
        try {
          const info = await new Promise((resolve, reject) => {
            let output = "";
            let settled = false;
            let proc;
            const timer = setTimeout(() => fail(new Error(`${provider.label} : aucune URL reçue après 45 s${output.trim() ? ` ; ${output.trim().slice(-240)}` : ""}`)), 45_000);
            const cleanup = () => clearTimeout(timer);
            const fail = (error) => {
              if (settled) return;
              settled = true; cleanup();
              if (proc && !proc.killed) { try { proc.kill(); } catch {} }
              reject(error);
            };
            try { proc = spawn(command, provider.args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, shell: false }); }
            catch (error) { fail(error); return; }
            const onData = (chunk) => {
              if (settled) return;
              output = (output + String(chunk)).slice(-12000);
              onLog(`[emulator:tunnel] ${String(chunk)}`);
              const url = tunnelUrl(output);
              if (!url) return;
              settled = true; cleanup(); child = proc;
              proc.once("close", () => { if (child === proc) { child = null; current = null; } });
              resolve({ url, provider: provider.label, verified: false });
            };
            proc.stdout.on("data", onData); proc.stderr.on("data", onData);
            proc.once("error", (error) => fail(new Error(`${provider.label} : ${error.code === "ENOENT" ? `« ${provider.command} » introuvable` : error.message}`)));
            proc.once("close", (code, signal) => { if (!settled) fail(new Error(`${provider.label} : processus arrêté (code ${code ?? "?"}${signal ? `, signal ${signal}` : ""})${output.trim() ? ` ; ${output.trim().slice(-240)}` : ""}`)); });
          });
          if (stopped) { try { if (child) child.kill(); } catch {} throw new Error("Démarrage du tunnel annulé."); }
          current = info;
          // Le tunnel est utilisable dès que son URL est publiée ; le téléphone confirmera l'accès en ouvrant le lien.
          return info;
        } catch (error) { failures.push(error instanceof Error ? error.message : String(error)); }
      }
      throw new Error(`Impossible d'ouvrir l'accès Internet (${failures.join(" ; ")}). Vérifie la connexion Internet et le pare-feu Windows.`);
    })().finally(() => { starting = null; });
    return starting;
  };
  return { start, stop, get info() { return current; } };
}

function listen(server, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => { server.off("listening", onListening); reject(error); };
    const onListening = () => { server.off("error", onError); resolve(server.address().port); };
    server.once("error", onError); server.once("listening", onListening); server.listen(0, host);
  });
}

function startDesktopEmulator({ studioDir, mobileRuntimePath, apiPort: requestedApiPort = 0, apiToken = "", onLog = () => {} }) {
  const sessions = new Map();
  const publicTokens = new Set();
  let apiServer;
  let gatewayServer;
  let apiPort = 0;
  let gatewayPort = 0;
  let tunnel = null;
  let stopped = false;

  const findSession = (token) => {
    if (!TOKEN_RE.test(String(token || ""))) return null;
    const session = sessions.get(token);
    if (!session) return null;
    if (Date.now() - session.createdAt > SESSION_TTL_MS) {
      sessions.delete(token); publicTokens.delete(token); return null;
    }
    return session;
  };
  const ensureGateway = async () => {
    if (gatewayServer) return;
    gatewayServer = http.createServer((req, res) => void handleGateway(req, res));
    gatewayPort = await listen(gatewayServer, "0.0.0.0");
    tunnel = createTunnelManager(gatewayPort, onLog);
    onLog(`[emulator] passerelle locale démarrée sur le port ${gatewayPort}\n`);
  };
  const staticFile = (req, res, pathname) => {
    if (pathname === "/" || pathname === "/index.html" || /\.html?$/i.test(pathname)) return text(res, 404, "Ressource introuvable.");
    if (req.method !== "GET" && req.method !== "HEAD") return text(res, 405, "Méthode non autorisée.", { Allow: "GET, HEAD" });
    let file;
    if (pathname === "/berkios-mobile-runtime.js") file = mobileRuntimePath;
    else file = safeFile(studioDir, pathname);
    if (!file) return text(res, 403, "Accès refusé.");
    if (path.extname(file).toLowerCase() === ".html" || path.extname(file).toLowerCase() === ".htm") return text(res, 404, "Ressource introuvable.");
    fs.stat(file, (error, stat) => {
      if (error || !stat.isFile()) return text(res, 404, "Ressource introuvable.");
      const headers = { "Content-Type": pathname === "/berkios-mobile-runtime.js" ? "text/javascript; charset=utf-8" : (MIME[path.extname(file).toLowerCase()] || "application/octet-stream"), "Cache-Control": pathname.endsWith(".html") ? "no-store" : "public, max-age=3600", "X-Content-Type-Options": "nosniff" };
      res.writeHead(200, headers);
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).pipe(res);
    });
  };
  const mobileHtml = (session) => {
    let html = fs.readFileSync(path.join(studioDir, "index.html"), "utf8");
    const token = encodeURIComponent(session.token);
    const runtimeTag = /<script\b(?=[^>]*\bsrc="([^"]*mobile-runtime[^\"]*\.js(?:\?[^\"]*)?)")[^>]*>[\s\S]*?<\/script>/i;
    const match = html.match(runtimeTag);
    if (match) {
      const src = match[1];
      const sep = src.includes("?") ? "&" : "?";
      html = html.replace(match[0], match[0].replace(src, `${src}${sep}session=${token}`));
    } else {
      const script = `<script type="module" src="/berkios-mobile-runtime.js?session=${token}"></script>`;
      html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${script}</head>`) : `${script}${html}`;
    }
    const bootstrap = `<script>window.__BERKIOS_PLAYER__={project:${JSON.stringify(session.project).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")}};</script>`;
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${bootstrap}</head>`) : `${bootstrap}${html}`;
    return html;
  };
  const handleGateway = async (req, res) => {
    const url = new URL(req.url || "/", "http://berkios-gateway");
    const pathname = url.pathname;
    if (pathname === "/__berkios/health") return text(res, 200, "ok");
    const link = pathname.match(/^\/__berkios\/mobile\/([A-Za-z0-9_-]{32})$/);
    if (link && req.method === "GET") {
      const session = findSession(link[1]);
      if (!session) return text(res, 404, "Session BERKIOS expirée ou introuvable.");
      try {
        const secure = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https" || !!req.socket.encrypted;
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Set-Cookie": `${SESSION_COOKIE}=${session.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure ? "; Secure" : ""}` });
        res.end(mobileHtml(session));
      } catch (error) { text(res, 500, error instanceof Error ? error.message : "Erreur de lecture du Studio."); }
      return;
    }
    const cookieToken = getCookie(req.headers.cookie, SESSION_COOKIE);
    if (!cookieToken || !findSession(cookieToken)) return text(res, 401, "Accès refusé. Ouvre le lien ou scanne le QR Code affiché dans l'émulateur BERKIOS.");
    if (pathname.startsWith("/__berkios/")) {
      const api = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]{32})\/(device|status)$/);
      if (!api || api[1] !== cookieToken || (api[2] === "status" && req.method !== "GET") || (api[2] === "device" && req.method !== "POST")) return text(res, 403, "Interdit.");
      const session = findSession(api[1]);
      if (!session) return text(res, 404, "Session expirée.");
      if (api[2] === "status") return json(res, 200, { version: session.version });
      try {
        const data = await readBody(req);
        const id = String(data.id || "").slice(0, 80);
        if (!id) return json(res, 400, { error: "Identifiant appareil manquant." });
        session.devices.set(id, { id, name: String(data.name || "Appareil mobile").slice(0, 80), userAgent: String(data.userAgent || "").slice(0, 180), lastSeen: Date.now() });
        return json(res, 200, { ok: true });
      } catch (error) { return json(res, 400, { error: error instanceof Error ? error.message : "Requête invalide." }); }
    }
    staticFile(req, res, pathname);
  };

  const allowedOrigins = new Set(["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"]);
  const handleApi = async (req, res) => {
    const origin = String(req.headers.origin || "");
    if (allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Berkios-Emulator-Token");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
    const url = new URL(req.url || "/", "http://berkios-desktop");
    const pathname = url.pathname;
    if (pathname === "/__berkios/emulator/health" && req.method === "GET") {
      if (!apiToken || req.headers["x-berkios-emulator-token"] !== apiToken) return json(res, 401, { error: "unauthorized" });
      return json(res, 200, { ok: true });
    }
    if (!apiToken || req.headers["x-berkios-emulator-token"] !== apiToken) return json(res, 401, { error: "unauthorized" });
    try {
      if (req.method === "POST" && pathname === "/__berkios/emulator/session") {
        const data = await readBody(req);
        if (!validProject(data.project)) return json(res, 400, { error: "Projet absent, invalide ou trop volumineux." });
        for (const [token, session] of sessions) if (Date.now() - session.createdAt > SESSION_TTL_MS) { sessions.delete(token); publicTokens.delete(token); }
        if (sessions.size >= MAX_SESSIONS) {
          const oldest = [...sessions.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)[0];
          if (oldest) { sessions.delete(oldest[0]); publicTokens.delete(oldest[0]); }
        }
        const token = randomBytes(24).toString("base64url");
        const session = { token, project: data.project, version: 1, createdAt: Date.now(), devices: new Map() };
        sessions.set(token, session);
        await ensureGateway();
        const localUrl = `http://${getLanAddress()}:${gatewayPort}/__berkios/mobile/${token}`;
        let result = { url: localUrl, mode: "local", provider: undefined, warning: undefined };
        if (data.mode === "internet") {
          try {
            const info = await tunnel.start();
            result = { url: `${info.url}/__berkios/mobile/${token}`, mode: "internet", provider: info.provider, warning: info.verified === false && info.provider === "personnalisé" ? "URL publique configurée ; vérifie que le domaine pointe vers cette passerelle." : undefined };
            publicTokens.add(token);
          } catch (error) {
            result.warning = `${error instanceof Error ? error.message : "Accès Internet indisponible."} Le lien réseau local est utilisé à la place.`;
          }
        }
        return json(res, 201, { token, version: session.version, url: result.url, localUrl, mode: result.mode, provider: result.provider, warning: result.warning });
      }
      const closeMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]{32})$/);
      if (req.method === "DELETE" && closeMatch) {
        sessions.delete(closeMatch[1]); publicTokens.delete(closeMatch[1]);
        if (publicTokens.size === 0 && tunnel) tunnel.stop();
        return json(res, 200, { ok: true });
      }
      const updateMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]{32})\/update$/);
      if (req.method === "POST" && updateMatch) {
        const session = findSession(updateMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée ou introuvable." });
        const data = await readBody(req);
        if (!validProject(data.project)) return json(res, 400, { error: "Projet absent, invalide ou trop volumineux." });
        session.project = data.project; session.version += 1;
        return json(res, 200, { ok: true, version: session.version });
      }
      const devicesMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]{32})\/devices$/);
      if (req.method === "GET" && devicesMatch) {
        const session = findSession(devicesMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée." });
        return json(res, 200, { devices: [...session.devices.values()].filter((device) => Date.now() - device.lastSeen < 20_000) });
      }
      const sessionMatch = pathname.match(/^\/__berkios\/emulator\/session\/([A-Za-z0-9_-]{32})$/);
      if (req.method === "GET" && sessionMatch) {
        const session = findSession(sessionMatch[1]);
        if (!session) return json(res, 404, { error: "Session expirée." });
        return json(res, 200, { project: session.project, version: session.version, devices: [...session.devices.values()].filter((device) => Date.now() - device.lastSeen < 20_000) });
      }
      return json(res, 404, { error: "Route de l'émulateur introuvable." });
    } catch (error) { return json(res, 400, { error: error instanceof Error ? error.message : "Erreur interne de l'émulateur." }); }
  };

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [token, session] of sessions) if (now - session.createdAt > SESSION_TTL_MS) { sessions.delete(token); publicTokens.delete(token); }
    if (publicTokens.size === 0 && tunnel && tunnel.info) tunnel.stop();
  }, 60_000);
  sweep.unref?.();

  return {
    async start() {
      apiServer = http.createServer((req, res) => void handleApi(req, res));
      apiPort = await new Promise((resolve, reject) => {
        const onError = (error) => { apiServer.off("listening", onListening); reject(error); };
        const onListening = () => { apiServer.off("error", onError); resolve(apiServer.address().port); };
        apiServer.once("error", onError); apiServer.once("listening", onListening);
        apiServer.listen(Number(requestedApiPort) || 0, "127.0.0.1");
      });
      onLog(`[emulator] API Desktop prête sur 127.0.0.1:${apiPort}\n`);
      return apiPort;
    },
    async handleLocalRequest(request) {
      const url = new URL(request.url);
      if (!url.pathname.startsWith("/__berkios/emulator/")) return new Response("Not found", { status: 404 });
      const headers = new Headers(request.headers);
      let body;
      if (request.method !== "GET" && request.method !== "HEAD") body = await request.arrayBuffer();
      try {
        return await fetch(`http://127.0.0.1:${apiPort}${url.pathname}${url.search}`, { method: request.method, headers, body, redirect: "manual" });
      } catch { return new Response(JSON.stringify({ error: "Le service d'émulation Desktop ne répond pas." }), { status: 503, headers: { "Content-Type": "application/json" } }); }
    },
    stop() {
      if (stopped) return;
      stopped = true; clearInterval(sweep);
      if (tunnel) tunnel.stop();
      for (const server of [apiServer, gatewayServer]) if (server) { try { server.close(); } catch {} }
      sessions.clear(); publicTokens.clear();
    },
    get apiPort() { return apiPort; },
  };
}

module.exports = { startDesktopEmulator, getLanAddress, resolveExecutable, tunnelUrl };
