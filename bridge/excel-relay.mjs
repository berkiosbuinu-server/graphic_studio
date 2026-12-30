// Relais Excel de BERKIOS (v0.7.194) — permet au Studio (navigateur / hôte desktop) de lire et
// écrire des cellules d'un classeur Excel ouvert, même quand le volet Excel tourne dans un moteur
// ancien (Excel 2016 : Internet Explorer 11).
//
//   Studio  --HTTP(Bridge :3000)-->  relais  <--HTTPS(:3443, long-polling)--  volet Excel (ES5)
//
// Deux interfaces :
//  - handleStudioRequest : routes /api/excel/* servies par le Bridge (jeton Bearer obligatoire) ;
//  - startPaneServer     : petit serveur HTTPS qui sert le volet et ses routes /api/pane/*.
import https from "node:https";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { timingSafeEqual, createHash, randomBytes, randomInt } from "node:crypto";

const MAX_OPS = 500;
const MAX_CELLS = 10000;
const EXEC_TIMEOUT_MS = 20000;
const POLL_HOLD_MS = 20000;
const CONNECTED_WINDOW_MS = 35000;
const PAIR_TTL_MS = 120000;
const MAX_PANE_TOKENS = 5;
const ADDRESS_RE = /^[A-Za-z]{1,3}[1-9][0-9]{0,6}(:[A-Za-z]{1,3}[1-9][0-9]{0,6})?$/;
const BAD_SHEET_RE = /[\u0000-\u001f:\\/?*\[\]]/;

function safeEqual(a, b) {
  const aa = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
function json(res, status, body, extra = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "pragma": "no-cache", "x-content-type-options": "nosniff", ...extra });
  res.end(JSON.stringify(body));
}
async function readJson(req, limit = 200 * 1024 * 1024) {
  let total = 0; const chunks = [];
  for await (const chunk of req) { total += chunk.length; if (total > limit) throw new Error("body-too-large"); chunks.push(chunk); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}
function bearerOk(req, token) {
  const auth = req.headers.authorization || "";
  return auth.startsWith("Bearer ") && safeEqual(auth.slice(7), token);
}
function cellOk(v) {
  return v === null || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= 32767);
}

/** Valide la liste d'opérations envoyée par le Studio. */
export function validateOps(ops) {
  if (!Array.isArray(ops) || ops.length === 0) return { ok: false, message: "Aucune opération à exécuter." };
  if (ops.length > MAX_OPS) return { ok: false, message: `Trop d'opérations (maximum ${MAX_OPS}).` };
  const clean = []; let cells = 0;
  for (const op of ops) {
    if (!op || (op.op !== "read" && op.op !== "write")) return { ok: false, message: "Opération inconnue." };
    if (typeof op.address !== "string" || !ADDRESS_RE.test(op.address)) return { ok: false, message: "Adresse de cellule invalide." };
    const sheet = op.sheet === null || op.sheet === undefined ? null : op.sheet;
    if (sheet !== null && (typeof sheet !== "string" || sheet.length < 1 || sheet.length > 64 || BAD_SHEET_RE.test(sheet))) return { ok: false, message: "Nom de feuille invalide." };
    const item = { op: op.op, sheet, address: op.address.toUpperCase() };
    if (op.op === "write") {
      if (!Array.isArray(op.values) || op.values.length === 0 || !op.values.every(row => Array.isArray(row) && row.length > 0 && row.every(cellOk))) return { ok: false, message: "Valeurs à écrire invalides." };
      cells += op.values.reduce((n, row) => n + row.length, 0);
      if (cells > MAX_CELLS) return { ok: false, message: `Trop de cellules (maximum ${MAX_CELLS}).` };
      item.values = op.values;
    }
    clean.push(item);
  }
  return { ok: true, ops: clean };
}

export function createExcelRelay({ token, workbook = null }) {
  const queue = [];            // jobs pas encore remis au volet
  const waiters = [];          // requêtes de long-polling en attente
  const pending = new Map();   // id -> { resolve, timer, job }
  let lastPollAt = 0;
  let nextId = 1;

  // ---------- appairage du volet Excel (jeton propre au volet, durable) ----------
  const tokenFile = process.env.BERKIOS_EXCEL_PANE_TOKEN_FILE || path.join(os.homedir(), ".berkios", "excel-pane-tokens.json");
  const sha = (value) => createHash("sha256").update(String(value), "utf8").digest("hex");
  function loadPaneHashes() {
    try {
      const raw = JSON.parse(readFileSync(tokenFile, "utf8").replace(/^\uFEFF/, ""));
      return Array.isArray(raw.tokens) ? raw.tokens.filter(t => typeof t?.hash === "string" && /^[0-9a-f]{64}$/.test(t.hash)).slice(-MAX_PANE_TOKENS) : [];
    } catch { return []; }
  }
  function savePaneHashes() {
    try {
      mkdirSync(path.dirname(tokenFile), { recursive: true });
      writeFileSync(tokenFile, JSON.stringify({ tokens: paneHashes }, null, 2), { mode: 0o600 });
    } catch { /* écriture impossible : l'appairage ne vaudra que pour cette session */ }
  }
  let paneHashes = loadPaneHashes();
  /** Jeton de session du Bridge OU jeton de volet appairé (seul son empreinte est conservée sur disque). */
  function paneAuthOk(req) {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return false;
    const presented = auth.slice(7);
    if (safeEqual(presented, token)) return true;
    const digest = sha(presented); let ok = false;
    for (const entry of paneHashes) if (safeEqual(entry.hash, digest)) ok = true;
    return ok;
  }
  let pairing = null; // { id, code, state: pending|approved|denied|expired|delivered, expiresAt, token }
  const pairRequests = [];
  function currentPairing() {
    if (pairing && Date.now() > pairing.expiresAt) {
      if (pairing.state === "pending") pairing.state = "expired";
      if (pairing.state === "approved") { pairing.state = "expired"; pairing.token = null; }
    }
    return pairing;
  }
  function requestPairing() {
    const now = Date.now();
    while (pairRequests.length && now - pairRequests[0] > 60000) pairRequests.shift();
    if (pairRequests.length >= 5) return null;
    pairRequests.push(now);
    pairing = { id: randomBytes(16).toString("hex"), code: String(randomInt(0, 1000000)).padStart(6, "0"), state: "pending", expiresAt: now + PAIR_TTL_MS, token: null };
    return pairing;
  }

  const isConnected = () => waiters.length > 0 || Date.now() - lastPollAt < CONNECTED_WINDOW_MS;

  function flush() {
    while (queue.length && waiters.length) {
      const w = waiters.shift(); clearTimeout(w.timer);
      const job = queue.shift(); job.delivered = true;
      json(w.res, 200, { job: { id: job.id, ops: job.ops } });
    }
  }

  function execute(ops) {
    return new Promise(resolve => {
      const id = String(nextId++);
      const job = { id, ops, delivered: false };
      const timer = setTimeout(() => {
        pending.delete(id);
        const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1);
        resolve({ status: 504, body: { ok: false, error: "excel_pane_timeout", message: "Le volet Excel n'a pas répondu à temps. Vérifiez qu'Excel est ouvert et que le volet BERKIOS est affiché." } });
      }, EXEC_TIMEOUT_MS);
      pending.set(id, { resolve, timer, job });
      queue.push(job); flush();
    });
  }

  async function handleStudioRequest(req, res, url, cors = {}) {
    if (!bearerOk(req, token)) return json(res, 401, { error: "unauthorized" }, cors);
    if (req.method === "GET" && url.pathname === "/api/excel/status") {
      const p = currentPairing();
      const waiting = p && p.state === "pending" ? { id: p.id, code: p.code, expiresIn: Math.max(0, Math.round((p.expiresAt - Date.now()) / 1000)) } : null;
      return json(res, 200, { ok: true, connected: isConnected(), lastSeen: lastPollAt || null, pairing: waiting, local: workbook ? workbook.describe() : null, localReady: workbook ? workbook.ready() : false }, cors);
    }
    if (req.method === "POST" && (url.pathname === "/api/excel/pairing/approve" || url.pathname === "/api/excel/pairing/deny")) {
      let body;
      try { body = await readJson(req, 4096); } catch { return json(res, 400, { ok: false, error: "invalid_request" }, cors); }
      const p = currentPairing();
      if (!p || p.state !== "pending" || !safeEqual(p.id, String(body?.id || "")) || !safeEqual(p.code, String(body?.code || ""))) return json(res, 409, { ok: false, error: "pairing_not_pending", message: "Aucune demande d'appairage correspondante." }, cors);
      if (url.pathname.endsWith("/deny")) { p.state = "denied"; return json(res, 200, { ok: true }, cors); }
      const paneToken = randomBytes(32).toString("hex");
      paneHashes = [...paneHashes, { hash: sha(paneToken), createdAt: new Date().toISOString() }].slice(-MAX_PANE_TOKENS);
      savePaneHashes();
      p.state = "approved"; p.token = paneToken; p.expiresAt = Date.now() + PAIR_TTL_MS;
      return json(res, 200, { ok: true }, cors);
    }
    if (workbook && url.pathname.startsWith("/api/excel/workbook/")) return workbook.handle({ req, res, url, cors, json, readJson });
    if (req.method === "POST" && url.pathname === "/api/excel/pairing/revoke-all") {
      paneHashes = []; savePaneHashes(); pairing = null;
      return json(res, 200, { ok: true }, cors);
    }
    if (req.method === "POST" && url.pathname === "/api/excel/exec") {
      let body;
      try { body = await readJson(req); } catch (e) { return json(res, e?.message === "body-too-large" ? 413 : 400, { ok: false, error: "invalid_request" }, cors); }
      const checked = validateOps(body?.ops);
      if (!checked.ok) return json(res, 400, { ok: false, error: "invalid_operations", message: checked.message }, cors);
      const transport = workbook?.describe()?.transport;
      if (workbook?.ready() && (transport === "file" || (transport === "auto" && !isConnected()))) {
        try { return json(res, 200, { ok: true, results: await workbook.execLocal(checked.ops) }, cors); }
        catch (e) { return json(res, e?.code === "workbook_not_linked" ? 409 : 502, { ok: false, error: e?.code || "workbook_error", message: e?.message || "Erreur de lecture du classeur lié." }, cors); }
      }
      if (!isConnected()) return json(res, 503, { ok: false, error: "excel_pane_not_connected", message: "Aucun volet BERKIOS n'est connecté à Excel. Ouvrez le complément dans Excel (Insertion > Mes compléments)." }, cors);
      const out = await execute(checked.ops);
      return json(res, out.status, out.body, cors);
    }
    return json(res, 404, { error: "not_found" }, cors);
  }

  // ---------- côté volet Excel (HTTPS) ----------
  function handlePoll(req, res) {
    lastPollAt = Date.now();
    const job = queue.shift();
    if (job) { job.delivered = true; return json(res, 200, { job: { id: job.id, ops: job.ops } }); }
    const waiter = { res, timer: null };
    waiter.timer = setTimeout(() => {
      const i = waiters.indexOf(waiter); if (i >= 0) waiters.splice(i, 1);
      lastPollAt = Date.now();
      json(res, 200, { job: null });
    }, POLL_HOLD_MS);
    waiters.push(waiter);
    res.on("close", () => {
      clearTimeout(waiter.timer);
      const i = waiters.indexOf(waiter); if (i >= 0) waiters.splice(i, 1);
      lastPollAt = Date.now();
    });
  }

  async function handleResult(req, res) {
    let body;
    try { body = await readJson(req); } catch { return json(res, 400, { error: "invalid_json" }); }
    const entry = pending.get(String(body?.id));
    if (!entry) return json(res, 410, { error: "job_expired" });
    clearTimeout(entry.timer); pending.delete(String(body.id));
    if (body.ok !== true) {
      entry.resolve({ status: 502, body: { ok: false, error: "excel_error", message: typeof body.error === "string" ? body.error.slice(0, 500) : "Erreur Excel." } });
      return json(res, 200, { ok: true });
    }
    const raw = Array.isArray(body.results) ? body.results : [];
    const results = entry.job.ops.map((op, i) => {
      const r = raw[i] || {};
      if (op.op === "write") return { ok: true };
      const values = Array.isArray(r.values) ? r.values.map(row => Array.isArray(row) ? row.map(v => (cellOk(v) ? v : String(v))) : []) : [];
      return { address: typeof r.address === "string" ? r.address.slice(0, 200) : op.address, values };
    });
    entry.resolve({ status: 200, body: { ok: true, results } });
    return json(res, 200, { ok: true });
  }

  const STATIC = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/index.html": ["index.html", "text/html; charset=utf-8"],
    "/pane.js": ["pane.js", "application/javascript; charset=utf-8"],
    "/pane.css": ["pane.css", "text/css; charset=utf-8"],
    "/assets/icon-32.png": ["assets/icon-32.png", "image/png"],
    "/assets/icon-64.png": ["assets/icon-64.png", "image/png"],
  };

  function startPaneServer({ bridgeDir, log = console } = {}) {
    const port = Number(process.env.BERKIOS_EXCEL_PANE_PORT || 3443);
    const host = "127.0.0.1";
    const certDir = process.env.BERKIOS_EXCEL_CERT_DIR || path.join(os.homedir(), ".office-addin-dev-certs");
    const keyPath = path.join(certDir, "localhost.key");
    const certPath = path.join(certDir, "localhost.crt");
    const paneDir = path.resolve(bridgeDir || ".", "..", "office-addin", "pane");
    if (!existsSync(keyPath) || !existsSync(certPath)) {
      log.warn(`[Excel] Volet Excel désactivé : certificat HTTPS introuvable dans ${certDir}. Lancez install-addin-certs.bat puis relancez.`);
      return null;
    }
    const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
    const server = https.createServer({ key: readFileSync(keyPath), cert: readFileSync(certPath) }, async (req, res) => {
      try {
        if (!allowedHosts.has(String(req.headers.host || "").toLowerCase())) return json(res, 403, { error: "host_not_allowed" });
        const url = new URL(req.url || "/", `https://localhost:${port}`);
        if (req.method === "GET" && STATIC[url.pathname]) {
          const [file, type] = STATIC[url.pathname];
          const data = await readFile(path.join(paneDir, file));
          res.writeHead(200, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
          return res.end(data);
        }
        // Copie locale d'office.js (hors ligne) : office-addin/pane/vendor/office/** — voir scripts/vendor-office-js.mjs.
        if (req.method === "GET" && url.pathname.startsWith("/vendor/office/")) {
          const vendorRoot = path.join(paneDir, "vendor", "office");
          const target = path.resolve(vendorRoot, decodeURIComponent(url.pathname.slice("/vendor/office/".length)));
          if (!target.startsWith(vendorRoot + path.sep)) return json(res, 403, { error: "forbidden" });
          const ext = path.extname(target).toLowerCase();
          const types = { ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".html": "text/html; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
          if (!types[ext]) return json(res, 404, { error: "not_found" });
          try { const data = await readFile(target); res.writeHead(200, { "content-type": types[ext], "cache-control": "no-store", "x-content-type-options": "nosniff" }); return res.end(data); }
          catch { return json(res, 404, { error: "not_found" }); }
        }
        if (url.pathname.startsWith("/api/pane/pair/")) {
          // En-tête personnalisé obligatoire : une page web quelconque ne peut pas l'envoyer sans préalable CORS (refusé).
          if (req.headers["x-berkios-pane"] !== "1") return json(res, 403, { error: "header_required" });
          if (req.method === "POST" && url.pathname === "/api/pane/pair/request") {
            const p = requestPairing();
            if (!p) return json(res, 429, { error: "too_many_requests" });
            return json(res, 200, { id: p.id, code: p.code, expiresIn: Math.round(PAIR_TTL_MS / 1000) });
          }
          if (req.method === "GET" && url.pathname === "/api/pane/pair/status") {
            const p = currentPairing();
            if (!p || !safeEqual(p.id, String(url.searchParams.get("id") || ""))) return json(res, 404, { state: "unknown" });
            if (p.state === "approved") { const delivered = p.token; p.token = null; p.state = "delivered"; return json(res, 200, { state: "approved", token: delivered }); }
            return json(res, 200, { state: p.state });
          }
          return json(res, 404, { error: "not_found" });
        }
        if (url.pathname.startsWith("/api/pane/")) {
          if (!paneAuthOk(req)) return json(res, 401, { error: "unauthorized" });
          if (req.method === "GET" && url.pathname === "/api/pane/ping") return json(res, 200, { ok: true });
          if (req.method === "GET" && url.pathname === "/api/pane/poll") return handlePoll(req, res);
          if (req.method === "POST" && url.pathname === "/api/pane/result") return await handleResult(req, res);
        }
        return json(res, 404, { error: "not_found" });
      } catch (error) {
        if (!res.headersSent) json(res, 500, { error: "relay_failure" });
      }
    });
    server.on("error", (error) => log.warn(`[Excel] Serveur du volet indisponible sur le port ${port} : ${error?.message || error}`));
    server.listen(port, host, () => log.log(`[Excel] Volet Excel servi sur https://localhost:${port}/`));
    return server;
  }

  return { handleStudioRequest, startPaneServer, isConnected };
}
