// Modèle de projet en ligne de commande : manifeste `berkios.project.json` (compatible avec `berkios construire` / `berkios lancer`)
// + réglages propres à l'éditeur dans le bloc `editor`. Fonctions pures, sans accès disque ni DOM.

export const MANIFEST_FILE = "berkios.project.json";
export const ENGINES = Object.freeze({
  code: { id: "code", label: "BERKIOS CODE", short: "Code", description: "Langage déclaratif (DSL) : applications en ligne de commande décrites en langage naturel.", extension: ".bk" },
  core: { id: "core", label: "BERKIOS Core", short: "Core", description: "Langage généraliste typé : fonctions, types, listes, classes, modules.", extension: ".bks" },
});
export const SYNTAX_LANGUAGES = Object.freeze([
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "es", label: "Español", preview: true },
  { code: "sw", label: "Kiswahili", preview: true },
]);
export const EMULATOR_PROFILES = Object.freeze({
  windows: { id: "windows", label: "Windows 11", os: "Windows_NT", release: "10.0.22631", arch: "x64", user: "utilisateur", cpus: 8, memoryGb: 16, tmpdir: "C:\\Users\\utilisateur\\AppData\\Local\\Temp", pathSeparator: "\\" },
  linux: { id: "linux", label: "Linux (Ubuntu)", os: "Linux", release: "6.8.0-45-generic", arch: "x64", user: "utilisateur", cpus: 8, memoryGb: 16, tmpdir: "/tmp", pathSeparator: "/" },
  macos: { id: "macos", label: "macOS", os: "Darwin", release: "24.1.0", arch: "arm64", user: "utilisateur", cpus: 10, memoryGb: 16, tmpdir: "/var/folders/tmp", pathSeparator: "/" },
});

export const DEFAULT_EDITOR_SETTINGS = Object.freeze({
  run: { args: "", timeoutSec: 60 },
  emulator: { profile: "windows", columns: 100, rows: 28, env: {} },
  debug: { maxTrace: 20000, stopOnEntry: true },
  libraries: [],
});

const NAME_MAX = 80;
const VERSION_RE = /^\d+\.\d+(\.\d+)?$/;

/** Nom de dossier / d'application sûr : minuscules, sans accents, tirets. */
export function slugify(text, fallback = "mon-outil") {
  const s = String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return s || fallback;
}

/** Chemin relatif sûr : pas de chemin absolu, de lecteur Windows, de `..` ni de caractère de contrôle. */
export function isSafeRelativePath(p) {
  if (typeof p !== "string" || !p.trim() || p.length > 240) return false;
  if (/[\u0000-\u001f]/.test(p)) return false;
  const norm = p.replace(/\\/g, "/");
  if (norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) return false;
  return norm.split("/").every((part) => part !== ".." && part !== "." && part !== "");
}

export const engineOfPath = (p) => (/\.bks$/i.test(String(p)) ? "core" : /\.bk$/i.test(String(p)) ? "code" : null);
export const extensionOfEngine = (engine) => (engine === "core" ? ".bks" : ".bk");
export const defaultEntry = (engine) => `src/main${extensionOfEngine(engine)}`;

/** Manifeste par défaut. `language` est écrit à la fois dans `language` (build .bk) et `codeLanguage` (`berkios core --project`). */
export function defaultManifest({ name = "Mon outil", engine = "code", language = "fr", version = "1.0.0", author = "", description = "" } = {}) {
  const eng = ENGINES[engine] ? engine : "code";
  return {
    name: String(name).trim() || "Mon outil",
    version,
    description,
    author,
    entry: defaultEntry(eng),
    language,
    codeLanguage: language,
    resources: [],
    targets: ["json"],
    dependencies: {},
    editor: { kind: "cli", engine: eng, ...structuredClone(DEFAULT_EDITOR_SETTINGS) },
  };
}

/**
 * Valide et complète un manifeste lu sur disque ou saisi dans « Paramètres du projet ».
 * Les champs inconnus sont conservés. Retourne { manifest, problems } ; `problems` ne contient que des erreurs bloquantes
 * (`severity: "error"`) ou des avertissements (`"warning"`).
 */
export function normalizeManifest(raw, { knownLanguages = SYNTAX_LANGUAGES.map((l) => l.code) } = {}) {
  const problems = [];
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  if (raw !== undefined && raw !== null && src !== raw) problems.push({ severity: "error", field: "", message: "Le manifeste doit être un objet JSON." });
  const editorRaw = src.editor && typeof src.editor === "object" && !Array.isArray(src.editor) ? src.editor : {};

  const name = typeof src.name === "string" && src.name.trim() ? src.name.trim().slice(0, NAME_MAX) : "";
  if (!name) problems.push({ severity: "error", field: "name", message: "Le nom du projet est obligatoire." });
  if (typeof src.name === "string" && src.name.trim().length > NAME_MAX) problems.push({ severity: "warning", field: "name", message: `Nom tronqué à ${NAME_MAX} caractères.` });

  const version = typeof src.version === "string" && src.version.trim() ? src.version.trim() : "1.0.0";
  if (!VERSION_RE.test(version)) problems.push({ severity: "error", field: "version", message: "La version doit avoir la forme 1.0 ou 1.0.0." });

  let entry = typeof src.entry === "string" && src.entry.trim() ? src.entry.trim().replace(/\\/g, "/") : "";
  const engineFromEntry = entry ? engineOfPath(entry) : null;
  let engine = ENGINES[editorRaw.engine] ? editorRaw.engine : engineFromEntry || "code";
  if (!entry) entry = defaultEntry(engine);
  if (!isSafeRelativePath(entry)) { problems.push({ severity: "error", field: "entry", message: "Le fichier d'entrée doit être un chemin relatif à l'intérieur du projet." }); entry = defaultEntry(engine); }
  else if (!engineOfPath(entry)) problems.push({ severity: "error", field: "entry", message: "Le fichier d'entrée doit se terminer par .bk (BERKIOS CODE) ou .bks (BERKIOS Core)." });
  else if (engineOfPath(entry) !== engine) {
    // Le fichier d'entrée fait foi : c'est lui que `berkios lancer` exécute.
    problems.push({ severity: "warning", field: "entry", message: `Le moteur choisi (${ENGINES[engine].label}) ne correspond pas à l'extension de l'entrée ; le moteur ${ENGINES[engineOfPath(entry)].label} est utilisé.` });
    engine = engineOfPath(entry);
  }

  const wanted = src.codeLanguage ?? src.language;
  let language = typeof wanted === "string" ? wanted.trim().toLowerCase() : "";
  if (!language) language = "fr";
  if (!knownLanguages.includes(language)) { problems.push({ severity: "error", field: "language", message: `Langue de syntaxe inconnue : « ${language} ». Choix : ${knownLanguages.join(", ")}.` }); language = "fr"; }

  const dependencies = {};
  if (src.dependencies !== undefined && (typeof src.dependencies !== "object" || src.dependencies === null || Array.isArray(src.dependencies))) {
    problems.push({ severity: "error", field: "dependencies", message: "« dependencies » doit être un objet { nom: { path, version } }." });
  } else {
    for (const [dep, spec] of Object.entries(src.dependencies ?? {})) {
      if (!/^[a-zA-Z0-9._-]+$/.test(dep) || !spec || typeof spec.path !== "string" || !isSafeRelativePath(spec.path)) { problems.push({ severity: "error", field: `dependencies.${dep}`, message: `Dépendance « ${dep} » invalide : indiquez { "path": "libs/${dep}", "version": "1.0.0" }.` }); continue; }
      dependencies[dep] = { path: spec.path.replace(/\\/g, "/"), version: String(spec.version ?? "") };
    }
  }

  const resources = Array.isArray(src.resources) ? src.resources.filter((r) => isSafeRelativePath(r)) : [];
  if (Array.isArray(src.resources) && resources.length !== src.resources.length) problems.push({ severity: "warning", field: "resources", message: "Des ressources avec un chemin non sûr ont été ignorées." });

  const intIn = (v, min, max, dflt) => (Number.isInteger(v) && v >= min && v <= max ? v : dflt);
  const run = editorRaw.run ?? {}, emu = editorRaw.emulator ?? {}, dbg = editorRaw.debug ?? {};
  const env = {};
  for (const [k, v] of Object.entries(emu.env && typeof emu.env === "object" && !Array.isArray(emu.env) ? emu.env : {})) if (/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(k)) env[k] = String(v).slice(0, 500);
  const libraries = (Array.isArray(editorRaw.libraries) ? editorRaw.libraries : []).filter((l) => l && /^[a-z][a-z0-9_-]{1,39}$/.test(String(l.id))).map((l) => ({ id: String(l.id), version: String(l.version ?? "") }));

  const manifest = {
    ...src,
    name: name || "Mon outil",
    version,
    description: typeof src.description === "string" ? src.description.slice(0, 400) : "",
    author: typeof src.author === "string" ? src.author.slice(0, 80) : "",
    entry,
    language,
    codeLanguage: language,
    resources,
    targets: Array.isArray(src.targets) && src.targets.length ? src.targets : ["json"],
    dependencies,
    editor: {
      ...editorRaw,
      kind: "cli",
      engine,
      run: { args: typeof run.args === "string" ? run.args.slice(0, 2000) : "", timeoutSec: intIn(run.timeoutSec, 1, 600, DEFAULT_EDITOR_SETTINGS.run.timeoutSec) },
      emulator: { profile: EMULATOR_PROFILES[emu.profile] ? emu.profile : "windows", columns: intIn(emu.columns, 20, 400, 100), rows: intIn(emu.rows, 5, 200, 28), env },
      debug: { maxTrace: intIn(dbg.maxTrace, 100, 200000, 20000), stopOnEntry: dbg.stopOnEntry !== false },
      libraries,
    },
  };
  return { manifest, engine, problems, ok: !problems.some((p) => p.severity === "error") };
}

/** Sérialisation stable (indentation 2, saut de ligne final) : évite les diffs parasites dans Git. */
export const stringifyManifest = (manifest) => JSON.stringify(manifest, null, 2) + "\n";

/** Lit le texte d'un manifeste : { manifest, problems, ok } (JSON invalide → erreur claire, manifeste par défaut). */
export function parseManifestText(text) {
  let raw;
  try { raw = JSON.parse(String(text).replace(/^\uFEFF/, "")); }
  catch (e) { const r = normalizeManifest(defaultManifest()); return { ...r, ok: false, problems: [{ severity: "error", field: "", message: `JSON invalide dans ${MANIFEST_FILE} : ${e.message}` }, ...r.problems] }; }
  return normalizeManifest(raw);
}

/** Texte du fichier README.md d'un nouveau projet. */
export function readmeText({ name, engine, language }) {
  const run = engine === "core" ? "▶ Exécuter (F5) : exécute `main`." : "▶ Exécuter (F5) : lance une commande, ex. `saluer Alice --fort`.";
  return `# ${name}\n\nProjet en ligne de commande ${ENGINES[engine].label} (syntaxe : ${language}).\n\n- ${run}\n- 🐞 Déboguer (F6) : pas à pas, points d'arrêt, variables.\n- 🖥 Émuler (F7) : terminal émulé (Windows, Linux, macOS) sans toucher à votre machine.\n- 📦 Bibliothèques : installer depuis le catalogue BERKIOS.\n`;
}
