// Diagnostics d'un projet : erreurs de syntaxe / de types BERKIOS CODE et Core, ramenées à { file, line, col, severity, code, message }.
import { compile, parseCore, checkCore } from "./compiler.js";
import { describeCli } from "./cmdline.js";
import { resolveProjectPath } from "./executor.js";

const diag = (file, e, fallback = "E_SYNTAX") => ({ file, severity: e.severity ?? "error", line: e.line ?? 0, col: e.col ?? 0, code: e.code ?? fallback, message: e.message ?? String(e) });
const resolverFor = (files) => (spec, from) => {
  const base = resolveProjectPath(from ?? "", spec);
  for (const cand of [base, `${base}.bks`]) if (Object.hasOwn(files, cand)) return { filename: cand, source: files[cand] };
  return null;
};

/** Cherche, parmi les autres fichiers .bks, celui dont l'analyse seule produit la même erreur (erreur remontée depuis un import). */
function attribute(error, files, root, language) {
  for (const f of Object.keys(files)) {
    if (f === root || !f.endsWith(".bks")) continue;
    try {
      const own = parseCore(files[f], { language, filename: f, resolveImport: resolverFor(files) });
      checkCore(own); // erreurs de types/noms : même message et même ligne que l'erreur remontée par l'entrée
    } catch (e) { if (e.message === error.message && e.line === error.line) return f; }
  }
  return root;
}

/**
 * Analyse un fichier du projet.
 * `file` = fichier affiché ; `entry` = point d'entrée du projet (seul fichier soumis à la vérification complète en Core).
 */
export function analyzeFile({ files, file, entry, language = "fr" }) {
  const source = files[file];
  if (typeof source !== "string") return { ok: true, diagnostics: [], cli: null };
  if (file.endsWith(".bks")) {
    try {
      const program = parseCore(source, { language, filename: file, resolveImport: resolverFor(files) });
      if (file === entry) checkCore(program);
      return { ok: true, diagnostics: [], cli: null, program };
    } catch (e) {
      return { ok: false, diagnostics: [diag(attribute(e, files, file, language), e, "E_CORE")], cli: null };
    }
  }
  if (file.endsWith(".bk")) {
    const r = compile(source, { language });
    if (!r.ok) return { ok: false, diagnostics: r.diagnostics.map((d) => diag(file, d, "E_COMPILE")), cli: null };
    return { ok: true, diagnostics: [], cli: r.cli ? describeCli(r.cli) : null };
  }
  return { ok: true, diagnostics: [], cli: null };
}

/** Analyse complète du projet (tous les .bk / .bks), regroupée par fichier. */
export function analyzeProject({ files, entry, language = "fr" }) {
  const byFile = {}, all = [];
  let cli = null;
  for (const f of Object.keys(files).filter((n) => /\.bks?$/.test(n))) {
    const r = analyzeFile({ files, file: f, entry, language });
    for (const d of r.diagnostics) { (byFile[d.file] ??= []).push(d); all.push(d); }
    if (f === entry && r.cli) cli = r.cli;
  }
  return { ok: all.length === 0, diagnostics: all, byFile, cli };
}
