// Construit l'éditeur : aucune dépendance npm, aucun bundler.
//   1. vendor/compiler/  ← copie des modules du compilateur BERKIOS qui fonctionnent dans un navigateur
//                          (on part de compiler/src/browser.mjs et on suit les imports relatifs ; un import « node: » fait échouer la copie) ;
//   2. dist/             ← site statique (index.html, src/, styles/, vendor/) que Tauri embarque et que le Bridge peut servir.
// Options : --vendor-only (étape 1 seulement : utilisée par `npm test`).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const editorRoot = path.join(here, "..");
const compilerRoot = path.resolve(process.env.BERKIOS_COMPILER_DIR || path.join(editorRoot, "..", "compiler"));
const vendorRoot = path.join(editorRoot, "vendor", "compiler");
const distRoot = path.join(editorRoot, "dist");

// Seules les instructions situées en début de ligne comptent : du code minifié peut contenir le mot « import » dans une
// expression régulière ou une chaîne (ex. core-language.mjs), ce qui n'est pas un import.
const FROM_RE = /^[ \t]*(?:import|export)\s*[\w*$,\s{}]*?\s*from\s*["']([^"'\n]+)["']/gm;
const SIDE_EFFECT_RE = /^[ \t]*import\s*["']([^"'\n]+)["']/gm;

/** Spécificateurs d'import statiques d'un module (fonction pure, testée). */
export function importSpecifiers(source) {
  const found = new Set();
  const text = String(source);
  for (const m of text.matchAll(FROM_RE)) found.add(m[1]);
  for (const m of text.matchAll(SIDE_EFFECT_RE)) found.add(m[1]);
  return [...found];
}

/** Liste (chemins relatifs à `root`) des fichiers nécessaires à browser.mjs. Lève une erreur si un import n'est pas utilisable dans un navigateur. */
export function collectBrowserModules(root = compilerRoot, entry = "src/browser.mjs") {
  const seen = new Set();
  const problems = [];
  const visit = (rel) => {
    if (seen.has(rel)) return;
    const abs = path.join(root, rel);
    if (!existsSync(abs)) { problems.push(`fichier introuvable : ${rel}`); return; }
    seen.add(rel);
    if (!/\.m?js$/.test(rel)) return; // JSON et autres : copiés tels quels
    for (const spec of importSpecifiers(readFileSync(abs, "utf8"))) {
      if (spec.startsWith("node:")) { problems.push(`${rel} importe « ${spec} » (module Node.js : inutilisable dans un navigateur)`); continue; }
      if (!spec.startsWith(".")) { problems.push(`${rel} importe « ${spec} » (dépendance non relative)`); continue; }
      visit(path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)));
    }
  };
  visit(entry);
  if (problems.length) throw new Error("Le compilateur n'est pas vendorisable :\n  - " + problems.join("\n  - "));
  return [...seen].sort();
}

export function vendorCompiler() {
  const files = collectBrowserModules();
  rmSync(vendorRoot, { recursive: true, force: true });
  for (const rel of files) {
    const dest = path.join(vendorRoot, rel);
    mkdirSync(path.dirname(dest), { recursive: true });
    cpSync(path.join(compilerRoot, rel), dest);
  }
  return files;
}

export function buildAll() {
  const files = vendorCompiler();
  rmSync(distRoot, { recursive: true, force: true });
  mkdirSync(distRoot, { recursive: true });
  for (const item of ["index.html", "src", "styles", "vendor"]) cpSync(path.join(editorRoot, item), path.join(distRoot, item), { recursive: true });
  const versionFile = path.join(editorRoot, "..", "VERSION.txt");
  const version = existsSync(versionFile) ? readFileSync(versionFile, "utf8").trim() : "dev";
  writeFileSync(path.join(distRoot, "build-info.json"), JSON.stringify({ name: "BERKIOS Editor", version, vendoredCompilerFiles: files.length }, null, 2) + "\n");
  return { files, distRoot };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes("--vendor-only")) {
      const files = vendorCompiler();
      console.log(`✓ compilateur vendorisé : ${files.length} fichiers → vendor/compiler/`);
    } else {
      const { files, distRoot: out } = buildAll();
      console.log(`✓ éditeur construit : ${out} (compilateur : ${files.length} fichiers)`);
    }
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
}
