// Routes /api/editor/* du Bridge : support de BERKIOS Editor (éditeur des applications en ligne de commande).
//   - fichiers d'un projet, strictement confinés aux dossiers « ouverts » (choisis par l'utilisateur ou créés par l'éditeur) ;
//   - exécution réelle : `berkios run <projet> [args]` dans un processus enfant, sortie lue par appels répétés, arrêt possible.
// Ce module n'ouvre aucun port : server.mjs lui délègue les requêtes déjà authentifiées (jeton Bearer) et il reste testable seul.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_FILE = 2 * 1024 * 1024;
const MAX_TREE = 3000;
const MAX_NEW_PROJECT = 1024 * 1024;
const MAX_OUTPUT = 1024 * 1024;
const HIDDEN_DIRS = new Set([".git", "node_modules"]);
const SECRET_ENV = /^(BERKIOS_BRIDGE_TOKEN|BERKIOS_ACCOUNT_.*|BERKIOS_PACKAGE_PUBLISH_TOKEN)$/;

export const EDITOR_ROUTES = Object.freeze([
  "/api/editor/info", "/api/editor/project/pick", "/api/editor/project/open", "/api/editor/project/create", "/api/editor/project/close",
  "/api/editor/fs/tree", "/api/editor/fs/read", "/api/editor/fs/write", "/api/editor/fs/create", "/api/editor/fs/rename", "/api/editor/fs/delete",
  "/api/editor/run/start", "/api/editor/run/poll", "/api/editor/run/stop",
]);

class EditorError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new EditorError(status, code, message); };

const isSafeRel = (p) => {
  if (typeof p !== "string" || !p || p.length > 240 || /[\u0000-\u001f]/.test(p)) return false;
  const n = p.replace(/\\/g, "/");
  if (n.startsWith("/") || /^[A-Za-z]:/.test(n)) return false;
  return n.split("/").every((x) => x && x !== "." && x !== "..");
};
const within = (root, target) => target === root || target.startsWith(root + path.sep);
const folderName = (name) => String(name ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60);
const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };

export function createEditorService({
  compilerBin,                       // chemin de compiler/bin/berkios.mjs
  pickFolder = async () => ({ path: null }),
  nodePath = process.execPath,
  maxSessions = 4,
  now = () => Date.now(),
} = {}) {
  const roots = new Map();           // chemin réel → true
  const sessions = new Map();

  /** Valide un dossier existant et retourne son chemin réel (sans l'ouvrir). */
  async function resolveDir(dir) {
    if (typeof dir !== "string" || !path.isAbsolute(dir)) fail(400, "invalid_root", "Le dossier du projet doit être un chemin absolu.");
    let real;
    try { real = await realpath(dir); } catch { fail(404, "root_not_found", "Dossier introuvable."); }
    const st = await stat(real);
    if (!st.isDirectory()) fail(400, "root_not_directory", "Ce chemin n'est pas un dossier.");
    if (path.parse(real).root === real) fail(400, "root_too_broad", "Choisissez un dossier de projet, pas la racine d'un disque.");
    return real;
  }
  async function openRoot(dir) { const real = await resolveDir(dir); roots.set(real, true); return real; }
  async function rootOf(body) {
    let real;
    try { real = await realpath(String(body?.root ?? "")); } catch { fail(404, "root_not_found", "Dossier de projet introuvable."); }
    if (!roots.has(real)) fail(403, "root_not_open", "Ce dossier n'est pas ouvert dans l'éditeur.");
    return real;
  }
  /** Chemin absolu d'un fichier du projet ; refuse `..`, chemins absolus et sorties par lien symbolique. */
  async function inRoot(root, rel, { mustExist = false } = {}) {
    if (!isSafeRel(rel)) fail(400, "invalid_path", `Chemin non autorisé : ${String(rel).slice(0, 80)}`);
    const abs = path.join(root, ...rel.replace(/\\/g, "/").split("/"));
    let probe = abs;
    while (!(await exists(probe))) { const up = path.dirname(probe); if (up === probe) break; probe = up; }
    const realProbe = await realpath(probe);
    if (!within(root, realProbe)) fail(403, "outside_root", "Ce chemin sort du dossier du projet.");
    if (mustExist && !(await exists(abs))) fail(404, "not_found", `Fichier introuvable : ${rel}`);
    return abs;
  }

  async function tree(root) {
    const out = []; let truncated = false;
    const walk = async (dir, prefix) => {
      let entries;
      try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
      entries.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
      for (const e of entries) {
        if (out.length >= MAX_TREE) { truncated = true; return; }
        if (e.isSymbolicLink()) continue;
        const rel = prefix ? `${prefix}/${e.name}` : e.name;
        if (e.isDirectory()) { if (HIDDEN_DIRS.has(e.name)) continue; out.push({ path: rel, type: "dir" }); await walk(path.join(dir, e.name), rel); }
        else if (e.isFile()) { const s = await stat(path.join(dir, e.name)); out.push({ path: rel, type: "file", size: s.size }); }
      }
    };
    await walk(root, "");
    return { entries: out, truncated };
  }

  // ---------- exécution réelle ----------
  const cleanArgs = (args) => {
    if (args === undefined) return [];
    if (!Array.isArray(args) || args.length > 100 || args.some((a) => typeof a !== "string" || a.length > 4000 || a.includes("\u0000"))) fail(400, "invalid_args", "Arguments invalides (liste de textes, 100 maximum).");
    return args;
  };
  function startSession(root, args, timeoutSec) {
    for (const [id, s] of sessions) if (s.status !== "running" && now() - s.endedAt > 300_000) sessions.delete(id);
    if ([...sessions.values()].filter((s) => s.status === "running").length >= maxSessions) fail(429, "too_many_sessions", `Déjà ${maxSessions} exécutions en cours : arrêtez-en une.`);
    if (!compilerBin) fail(503, "compiler_missing", "Compilateur BERKIOS introuvable côté Bridge.");
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !SECRET_ENV.test(k)));
    const child = spawn(nodePath, [compilerBin, "run", root, ...args], { cwd: root, env: { ...env, NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const id = randomBytes(9).toString("hex");
    const s = { id, child, events: [], seq: 0, bytes: 0, status: "running", exitCode: null, startedAt: now(), endedAt: 0, waiters: new Set(), timer: null, killTimer: null };
    const push = (stream, text) => {
      if (!text) return;
      s.bytes += Buffer.byteLength(text);
      if (s.bytes > MAX_OUTPUT) { if (s.status === "running" && !s.truncated) { s.truncated = true; s.events.push({ seq: ++s.seq, stream: "err", text: "\n[sortie tronquée : limite de 1 Mo atteinte, exécution arrêtée]\n" }); stop(s, "killed"); } wake(s); return; }
      s.events.push({ seq: ++s.seq, stream, text }); wake(s);
    };
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
    child.stdout.on("data", (t) => push("out", t)); child.stderr.on("data", (t) => push("err", t));
    child.on("error", (e) => { push("err", `Impossible de lancer le processus : ${e.message}\n`); end(s, "exited", 1); });
    child.on("close", (code) => end(s, s.pendingStatus ?? "exited", code));
    s.timer = setTimeout(() => { push("err", `\n[délai de ${timeoutSec} s dépassé : exécution arrêtée]\n`); stop(s, "timeout"); }, timeoutSec * 1000);
    s.timer.unref?.();
    sessions.set(id, s);
    return s;
  }
  function wake(s) { for (const w of s.waiters) w(); s.waiters.clear(); }
  function end(s, status, code) {
    if (s.status !== "running") return;
    clearTimeout(s.timer); clearTimeout(s.killTimer);
    s.status = status; s.exitCode = Number.isInteger(code) ? code : null; s.endedAt = now(); wake(s);
  }
  function stop(s, status) {
    if (s.status !== "running") return;
    s.pendingStatus = status;
    try { s.child.kill("SIGTERM"); } catch { /* déjà terminé */ }
    s.killTimer = setTimeout(() => { try { s.child.kill("SIGKILL"); } catch { /* idem */ } end(s, status, null); }, 1500);
    s.killTimer.unref?.();
  }

  const handlers = {
    async "/api/editor/info"() {
      return { service: "BERKIOS Editor", compilerAvailable: Boolean(compilerBin && (await exists(compilerBin))), openProjects: roots.size, runningSessions: [...sessions.values()].filter((s) => s.status === "running").length, limits: { maxFileBytes: MAX_FILE, maxOutputBytes: MAX_OUTPUT, maxSessions } };
    },
    async "/api/editor/project/pick"(body) {
      const initial = typeof body?.initial === "string" && path.isAbsolute(body.initial) ? body.initial : undefined;
      const picked = await pickFolder({ title: "BERKIOS Editor — Ouvrir un dossier de projet", initial });
      if (!picked?.path) return { path: null, cancelled: true };
      return { path: await openRoot(picked.path) };
    },
    async "/api/editor/project/open"(body) { return { path: await openRoot(body?.root) }; },
    async "/api/editor/project/close"(body) { const r = await rootOf(body); roots.delete(r); for (const s of sessions.values()) if (s.root === r) stop(s, "killed"); return { closed: true }; },
    async "/api/editor/project/create"(body) {
      const parent = await resolveDir(body?.parent); // le dossier parent n'est pas un projet : seul le dossier créé est ouvert
      const name = folderName(body?.name);
      if (!name) fail(400, "invalid_name", "Nom de dossier invalide.");
      const files = body?.files;
      if (!files || typeof files !== "object" || Array.isArray(files) || !Object.keys(files).length) fail(400, "invalid_files", "Aucun fichier à créer.");
      let total = 0;
      for (const [rel, content] of Object.entries(files)) { if (!isSafeRel(rel) || typeof content !== "string") fail(400, "invalid_files", `Fichier invalide : ${rel}`); total += Buffer.byteLength(content); }
      if (total > MAX_NEW_PROJECT) fail(413, "too_large", "Gabarit trop volumineux.");
      const dir = path.join(parent, name);
      if (await exists(dir)) { const entries = await readdir(dir); if (entries.length) fail(409, "exists", `Le dossier « ${name} » existe déjà et n'est pas vide.`); }
      await mkdir(dir, { recursive: true });
      for (const [rel, content] of Object.entries(files)) { const abs = path.join(dir, ...rel.split("/")); await mkdir(path.dirname(abs), { recursive: true }); await writeFile(abs, content, "utf8"); }
      return { root: await openRoot(dir), name };
    },
    async "/api/editor/fs/tree"(body) { return tree(await rootOf(body)); },
    async "/api/editor/fs/read"(body) {
      const root = await rootOf(body); const abs = await inRoot(root, body.path, { mustExist: true });
      const st = await stat(abs);
      if (!st.isFile()) fail(400, "not_a_file", "Ce chemin n'est pas un fichier.");
      if (st.size > MAX_FILE) fail(413, "too_large", `Fichier trop volumineux pour l'éditeur (${st.size} octets ; maximum ${MAX_FILE}).`);
      const buf = await readFile(abs);
      if (buf.includes(0)) fail(415, "binary", "Fichier binaire : l'éditeur n'ouvre que du texte.");
      return { content: buf.toString("utf8").replace(/^\uFEFF/, ""), mtimeMs: st.mtimeMs, size: st.size };
    },
    async "/api/editor/fs/write"(body) {
      const root = await rootOf(body); const abs = await inRoot(root, body.path);
      if (typeof body.content !== "string") fail(400, "invalid_content", "Contenu texte attendu.");
      if (Buffer.byteLength(body.content) > MAX_FILE) fail(413, "too_large", "Contenu trop volumineux.");
      if (Number.isFinite(body.expectedMtimeMs) && (await exists(abs))) {
        const cur = await stat(abs);
        if (Math.abs(cur.mtimeMs - body.expectedMtimeMs) > 1) fail(409, "conflict", "Le fichier a été modifié sur le disque depuis son ouverture.");
      }
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, body.content, "utf8");
      const st = await stat(abs);
      return { mtimeMs: st.mtimeMs, size: st.size };
    },
    async "/api/editor/fs/create"(body) {
      const root = await rootOf(body); const abs = await inRoot(root, body.path);
      if (await exists(abs)) fail(409, "exists", "Ce nom existe déjà.");
      if (body.kind === "dir") await mkdir(abs, { recursive: true });
      else { await mkdir(path.dirname(abs), { recursive: true }); await writeFile(abs, typeof body.content === "string" ? body.content : "", "utf8"); }
      return { created: true };
    },
    async "/api/editor/fs/rename"(body) {
      const root = await rootOf(body); const from = await inRoot(root, body.from, { mustExist: true }); const to = await inRoot(root, body.to);
      if (await exists(to)) fail(409, "exists", "La destination existe déjà.");
      await mkdir(path.dirname(to), { recursive: true });
      await rename(from, to);
      return { renamed: true };
    },
    async "/api/editor/fs/delete"(body) {
      const root = await rootOf(body); const abs = await inRoot(root, body.path, { mustExist: true });
      if (abs === root) fail(400, "invalid_path", "Impossible de supprimer le dossier du projet.");
      await rm(abs, { recursive: true, force: false });
      return { deleted: true };
    },
    async "/api/editor/run/start"(body) {
      const root = await rootOf(body);
      if (!(await exists(path.join(root, "berkios.project.json")))) fail(400, "no_manifest", "Aucun berkios.project.json dans ce dossier.");
      const timeoutSec = Number.isInteger(body.timeoutSec) && body.timeoutSec >= 1 && body.timeoutSec <= 600 ? body.timeoutSec : 60;
      const s = startSession(root, cleanArgs(body.args), timeoutSec);
      s.root = root;
      return { sessionId: s.id, startedAt: s.startedAt };
    },
    async "/api/editor/run/poll"(body) {
      const s = sessions.get(String(body?.sessionId));
      if (!s) fail(404, "no_session", "Session d'exécution inconnue ou expirée.");
      const cursor = Number.isInteger(body.cursor) && body.cursor >= 0 ? body.cursor : 0;
      const waitMs = Number.isInteger(body.waitMs) ? Math.min(Math.max(body.waitMs, 0), 2000) : 0;
      if (waitMs && s.status === "running" && s.seq <= cursor) await new Promise((resolve) => { const t = setTimeout(() => { s.waiters.delete(resolve); resolve(); }, waitMs); t.unref?.(); s.waiters.add(() => { clearTimeout(t); resolve(); }); });
      return { events: s.events.filter((e) => e.seq > cursor), cursor: s.seq, status: s.status, exitCode: s.exitCode, durationMs: (s.endedAt || now()) - s.startedAt };
    },
    async "/api/editor/run/stop"(body) {
      const s = sessions.get(String(body?.sessionId));
      if (!s) fail(404, "no_session", "Session d'exécution inconnue ou expirée.");
      stop(s, "killed");
      return { stopping: s.status === "running" };
    },
  };

  return {
    owns: (pathname) => Object.hasOwn(handlers, pathname),
    /** Traite une requête déjà authentifiée. Retourne toujours { status, body }. */
    async handle(pathname, body) {
      try { return { status: 200, body: await handlers[pathname](body ?? {}) }; }
      catch (e) {
        if (e instanceof EditorError) return { status: e.status, body: { error: e.code, message: e.message } };
        return { status: 500, body: { error: "editor_failed", message: e instanceof Error ? e.message : "Erreur inconnue" } };
      }
    },
    dispose() { for (const s of sessions.values()) { clearTimeout(s.timer); clearTimeout(s.killTimer); try { s.child.kill("SIGKILL"); } catch { /* ok */ } } sessions.clear(); roots.clear(); },
  };
}
