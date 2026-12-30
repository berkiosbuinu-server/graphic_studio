// Exécution d'un projet (BERKIOS CODE ou Core) dans un environnement isolé, avec enregistrement optionnel d'une trace pour le débogueur.
// Aucun accès DOM ni disque : s'exécute indifféremment dans un Worker, dans la page ou sous Node (tests).
import { compile, parseCore, checkCore, runCore, runCli } from "./compiler.js";
import { createSystemInfo, createVirtualSystemCommand } from "./emulator.js";
import { snapshot } from "./values.js";

const dirname = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
export function resolveProjectPath(from, spec) {
  const parts = [...(spec.startsWith("/") ? [] : dirname(from).split("/").filter(Boolean)), ...spec.split("/")];
  const out = [];
  for (const part of parts) { if (part === "" || part === ".") continue; if (part === "..") out.pop(); else out.push(part); }
  return out.join("/");
}

const resolverFor = (files) => (spec, from) => {
  const base = resolveProjectPath(from ?? "", spec);
  for (const cand of [base, `${base}.bks`]) if (Object.hasOwn(files, cand)) return { filename: cand, source: files[cand] };
  return null;
};

class TraceLimit extends Error {}

/** Parcourt les instructions imbriquées d'un corps de fonction. */
function walk(list, meta, map) {
  if (!Array.isArray(list)) return;
  for (const s of list) {
    if (!s || typeof s !== "object") continue;
    map.set(s, meta);
    for (const key of ["then", "else", "body", "catch", "finally"]) if (Array.isArray(s[key])) walk(s[key], meta, map);
  }
}

/** Index instruction → { file, fn } : permet au débogueur de savoir dans quel fichier et quelle fonction on se trouve. */
export function buildStatementIndex(program, files, entry, language) {
  const fileOf = new Map(); // "fn:nom" / "ty:nom" → fichier
  const noImports = (spec) => ({ filename: `∅${spec}`, source: "" });
  const names = Object.keys(files).filter((f) => f.endsWith(".bks")).sort((a, b) => (a === entry) - (b === entry));
  for (const f of names) {
    try {
      const own = parseCore(files[f], { language, filename: f, resolveImport: noImports });
      for (const fn of own.functions ?? []) fileOf.set(`fn:${fn.name}`, f);
      for (const t of own.types ?? []) fileOf.set(`ty:${t.name}`, f);
    } catch { /* fichier invalide : ignoré, l'erreur sera remontée par l'analyse */ }
  }
  const map = new WeakMap();
  for (const fn of program.functions ?? []) walk(fn.body, { file: fileOf.get(`fn:${fn.name}`) ?? entry, fn: fn.name }, map);
  for (const t of program.types ?? []) {
    const file = fileOf.get(`ty:${t.name}`) ?? entry;
    const methods = [...(t.methods ?? []), ...(t.staticMethods ?? [])];
    for (const m of methods) walk(m.body, { file, fn: `${t.name}.${m.name}` }, map);
    if (t.ctor?.body) walk(t.ctor.body, { file, fn: `${t.name}.constructor` }, map);
    for (const p of t.props ?? []) { walk(p.getter, { file, fn: `${t.name}.${p.name}` }, map); walk(p.setter?.body, { file, fn: `${t.name}.${p.name}` }, map); }
  }
  return map;
}

const HIDDEN = new Set(["super", "this"]);
const snapEnv = (env) => {
  const vars = [];
  for (const [k, v] of env) if (!k.startsWith("%") && !HIDDEN.has(k)) vars.push([k, snapshot(v)]);
  return vars;
};
const snapScope = (scope) => {
  const seen = new Set(), vars = [];
  for (let s = scope; s; s = s.parent) for (const [k, v] of s.vars) if (!seen.has(k)) { seen.add(k); vars.push([k, snapshot(v?.value ?? v)]); }
  return vars.reverse();
};

/**
 * Exécute le projet.
 * req : { engine, files, entry, language, argv?, emulator?: {profile, env, columns}, debug?, maxTrace?, maxSteps? }
 * sinks : { out(text), err(text) } appelés ligne par ligne.
 * Retourne { ok, exitCode, durationMs, steps, diagnostics, error, trace, output }.
 */
export function executeProgram(req, sinks = {}) {
  const t0 = Date.now();
  const { engine, files, entry, language = "fr", argv = [], debug = false } = req;
  const maxTrace = req.maxTrace ?? 20000;
  const output = []; // toujours conservé : la trace référence sa longueur
  const emit = (stream, text) => { output.push({ stream, text }); (stream === "err" ? sinks.err : sinks.out)?.(text); };
  const result = { ok: false, exitCode: null, durationMs: 0, steps: 0, diagnostics: [], error: null, trace: null, output };
  const finish = () => { result.durationMs = Date.now() - t0; return result; };

  if (!Object.hasOwn(files ?? {}, entry)) { result.error = { code: "E_NO_ENTRY", message: `Fichier d'entrée introuvable : ${entry}`, file: entry, line: 0 }; return finish(); }

  const entries = [], fileTable = [];
  const fileIndex = (f) => { let i = fileTable.indexOf(f); if (i < 0) { i = fileTable.length; fileTable.push(f); } return i; };
  let last = { file: entry, line: 0, fn: null };
  const record = (file, fn, line, kind, depth, vars) => {
    last = { file, line, fn };
    result.steps++;
    if (!debug) return;
    if (entries.length >= maxTrace) throw new TraceLimit();
    entries.push({ f: fileIndex(file), l: line, d: depth, k: kind, fn, o: output.length, v: vars() });
  };

  try {
    if (engine === "core") {
      let program;
      try {
        program = parseCore(files[entry], { language, filename: entry, resolveImport: resolverFor(files) });
        checkCore(program);
      } catch (e) {
        result.error = { code: e.code ?? "E_CORE", message: e.message, file: entry, line: e.line ?? 0, col: e.col ?? 0, phase: "compile" };
        return finish();
      }
      const index = buildStatementIndex(program, files, entry, language);
      const emu = req.emulator ?? {};
      const code = runCore(program, {
        out: (s) => emit("out", String(s)),
        maxSteps: req.maxSteps ?? 1_000_000,
        systemInfo: createSystemInfo(emu.profile),
        systemCommand: createVirtualSystemCommand(emu.profile, { env: emu.env }),
        onStep: (s, env, depth) => { const m = index.get(s) ?? { file: entry, fn: "principal" }; record(m.file, m.fn, s.line ?? 0, s.k, depth, () => snapEnv(env)); },
      });
      result.exitCode = Number.isInteger(code) ? code : 0;
    } else {
      const c = compile(files[entry], { language, debug: true });
      if (!c.ok) {
        result.diagnostics = c.diagnostics.map((d) => ({ file: entry, severity: "error", line: d.line ?? 0, col: d.col ?? 0, code: d.code, message: d.message }));
        const d = result.diagnostics[0];
        result.error = { code: d?.code ?? "E_COMPILE", message: d?.message ?? "Compilation impossible", file: entry, line: d?.line ?? 0, col: d?.col ?? 0, phase: "compile" };
        return finish();
      }
      if (!c.cli) { result.error = { code: "E_NOT_CLI", message: "Cette application a une interface : l'éditeur exécute les applications de type « commande ». Utilisez l'aperçu du Studio pour les interfaces.", file: entry, line: 0, phase: "compile" }; return finish(); }
      const fnName = c.cli.commands.length === 1 ? c.cli.commands[0].id : null;
      result.exitCode = runCli(c.cli, argv, {
        out: (s) => emit("out", String(s)), err: (s) => emit("err", String(s)),
        onStep: (st, scope) => record(entry, fnName ?? "commande", st.line ?? 0, st.k, 0, () => snapScope(scope)),
      });
    }
    result.ok = result.exitCode === 0;
  } catch (e) {
    if (e instanceof TraceLimit) {
      result.truncated = true;
      result.error = { code: "TRACE_LIMIT", message: `Trace de débogage limitée à ${maxTrace} étapes : le programme a été interrompu. Augmentez « Étapes de trace » dans les paramètres du projet.`, file: last.file, line: last.line, phase: "debug" };
    } else {
      result.error = { code: e.code ?? "E_RUNTIME", message: e.message ?? String(e), file: last.file, line: last.line, phase: "run" };
      result.exitCode = 1;
    }
  }
  if (debug) result.trace = { files: fileTable, entries, output, truncated: !!result.truncated };
  if (result.error && result.error.phase === "run") emit("err", `${result.error.file}:${result.error.line} — ${result.error.message}`);
  return finish();
}
