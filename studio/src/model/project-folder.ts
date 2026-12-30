// Projet en dossier (v0.7.166) : un projet BERKIOS = un dossier de petits fichiers.
// Vocabulaire (v0.7.297) : une « interface » est un écran (interfaces/<nom>.interface.json) ; un « module » est un fichier de code Core
// (modules/<id>.bk) ; CetteApplication.bk est le code partagé. Le format 2.0 (interfaces rangées dans modules/*.module.json) reste lisible.
// Format SOURCE multi-fichiers ⇄ projet unique (.berkios.json) utilisé par le Studio, le Bridge et le runtime.
// Le Bridge n'est pas modifié : il continue de recevoir le projet assemblé.
import { parseProject, serializeProject, type BerkiosInterface, type BerkiosProject, type CodeLanguage, type InterfaceContract, type ParseResult } from "./project.ts";
import { appModuleFiles, compilerManifest, sanitizeAppModules, sanitizeApplication, type AppModuleTarget, type AppModuleTask } from "./app-modules.ts";

export const FOLDER_FORMAT = "BERKIOS_PROJECT" as const;
export const FOLDER_FORMAT_VERSION = "2.1" as const;
/** Ancienne version : les interfaces étaient appelées « modules » (modules/*.module.json). */
export const LEGACY_FOLDER_FORMAT_VERSION = "2.0" as const;
export type ProjectFiles = Record<string, string>;

/** Une interface (écran) du dossier de projet. */
export interface InterfaceEntry {
  id: string; name: string; kind: BerkiosInterface["kind"];
  /** Fichier de l'interface (composants, canevas, disposition). */
  file: string;
  /** Fichier de code BERKIOS CODE de l'interface, s'il existe. */
  scriptFile?: string;
  widgets: number;
  /** Contrat public de l'interface (copie lisible du contrat stocké dans son fichier). */
  contract?: InterfaceContract;
  /** Interfaces (ids) que celle-ci peut ouvrir ou afficher. */
  dependsOn: string[];
}
/** Un module de code. Les champs `id`, `entry`, `dependencies`, `target`, `events`, `tasks` sont ceux que lit `loadProjectModules` du compilateur. */
export interface ModuleEntry { id: string; name: string; entry: string; dependencies: string[]; target: AppModuleTarget; events: Record<string, string>; tasks: AppModuleTask[] }
export interface FolderManifest {
  format: typeof FOLDER_FORMAT; formatVersion: typeof FOLDER_FORMAT_VERSION;
  name: string; appVersion: string; schemaVersion: string;
  mainInterfaceId?: string; activeInterfaceId: string;
  settings: string; interfaces: InterfaceEntry[];
  /** Modules de code (facultatifs). */
  modules: ModuleEntry[];
  /** CetteApplication (facultatif). */
  application?: { entry: string };
  data: { models: string[]; relations?: string };
  libraries: string[]; extras: string[];
}

export function slugify(value: string, fallback = "interface"): string {
  const s = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return s || fallback;
}
function uniqueSlug(base: string, used: Set<string>): string {
  let slug = base, n = 2;
  while (used.has(slug)) slug = `${base}-${n++}`;
  used.add(slug);
  return slug;
}
const json = (value: unknown) => JSON.stringify(value, null, 2);
const EXTRA_KEYS = ["excelImport", "excelWorkbook", "excelPackage", "excelTranslation", "excelTables", "events", "procedures"] as const;

/** Ids d'interfaces ciblés par un composant (boutons, événements) — lecture structurelle, sans exécuter de code. */
function targetsOf(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) { for (const item of value) targetsOf(item, out); return; }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "targetInterfaceId" && typeof child === "string" && child) out.add(child);
    else targetsOf(child, out);
  }
}

export interface InterfaceEdge { from: string; to: string }
export interface InterfaceGraph { edges: InterfaceEdge[]; missing: InterfaceEdge[]; unreachable: string[] }

/** Liens entre interfaces : qui ouvre qui, cibles introuvables, interfaces jamais atteignables depuis l'entrée. */
export function interfaceGraph(project: BerkiosProject): InterfaceGraph {
  const ids = new Set(project.interfaces.map((i) => i.id));
  const edges: InterfaceEdge[] = [], missing: InterfaceEdge[] = [];
  for (const iface of project.interfaces) {
    const targets = new Set<string>();
    targetsOf(iface.widgets, targets);
    if (iface.contentDefaultInterfaceId) targets.add(iface.contentDefaultInterfaceId);
    for (const to of targets) (ids.has(to) ? edges : missing).push({ from: iface.id, to });
  }
  const main = project.mainInterfaceId && ids.has(project.mainInterfaceId) ? project.mainInterfaceId : project.interfaces[0]?.id;
  const seen = new Set<string>(main ? [main] : []);
  const queue = main ? [main] : [];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of edges) if (e.from === cur && !seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
  }
  return { edges, missing, unreachable: project.interfaces.filter((i) => !seen.has(i.id)).map((i) => i.id) };
}

/** Projet unique → dossier de fichiers (clé = chemin relatif, valeur = contenu texte). */
export function splitProject(input: BerkiosProject): ProjectFiles {
  const project = JSON.parse(serializeProject(input)) as BerkiosProject;
  const files: ProjectFiles = {};
  const graph = interfaceGraph(project);
  const used = new Set<string>();
  const interfaces: InterfaceEntry[] = project.interfaces.map((iface) => {
    const slug = uniqueSlug(slugify(iface.name), used);
    const { script, ...rest } = iface;
    const file = `interfaces/${slug}.interface.json`;
    const entry: InterfaceEntry = {
      id: iface.id, name: iface.name, kind: iface.kind, file, widgets: iface.widgets.length,
      ...(iface.contract ? { contract: iface.contract } : {}),
      dependsOn: graph.edges.filter((e) => e.from === iface.id).map((e) => e.to).filter((v, i, a) => a.indexOf(v) === i),
    };
    if (script?.source) {
      entry.scriptFile = `interfaces/${slug}.bk`;
      files[entry.scriptFile] = script.source;
      files[file] = json({ ...rest, scriptLanguage: script.language });
    } else files[file] = json(rest);
    return entry;
  });

  const modelFiles: string[] = []; const usedModels = new Set<string>();
  for (const model of project.dataModels || []) {
    const path = `data/models/${uniqueSlug(slugify(model.name, "modele"), usedModels)}.model.json`;
    files[path] = json(model); modelFiles.push(path);
  }
  let relations: string | undefined;
  if ((project.dataRelations || []).length || (project.relationLayout || []).length) {
    relations = "data/relations.json";
    files[relations] = json({ relations: project.dataRelations || [], layout: project.relationLayout || [] });
  }
  const libFiles: string[] = []; const usedLibs = new Set<string>();
  for (const lib of project.libraries || []) {
    const path = `libraries/${uniqueSlug(slugify(lib.id, "bibliotheque"), usedLibs)}.bkl.json`;
    files[path] = json(lib); libFiles.push(path);
  }
  const extras: string[] = [];
  for (const key of EXTRA_KEYS) if (project[key] !== undefined) { const path = `excel/${key}.json`; files[path] = json(project[key]); extras.push(path); }

  const { interfaces: _i, canvas: _c, widgets: _w, layout: _l, dataModels: _dm, dataRelations: _dr, relationLayout: _rl, libraries: _lb, appModules: _am, application: _ap, ...settings } = project as unknown as Record<string, unknown>;
  for (const key of EXTRA_KEYS) delete settings[key];
  delete settings.pyCode;
  if (project.pyCode) files["pyCode/main.py"] = project.pyCode;
  files["project.json"] = json(settings);

  // Modules de code et CetteApplication : un fichier .bk chacun, déclarés comme le compilateur les attend.
  Object.assign(files, appModuleFiles(project));
  const code = compilerManifest(project);
  const moduleEntries: ModuleEntry[] = code.modules.map((m, i) => ({ ...m, name: project.appModules![i].name }));

  const manifest: FolderManifest = {
    format: FOLDER_FORMAT, formatVersion: FOLDER_FORMAT_VERSION, name: project.name, appVersion: project.appVersion || "1.0.0",
    schemaVersion: project.schemaVersion, ...(project.mainInterfaceId ? { mainInterfaceId: project.mainInterfaceId } : {}), activeInterfaceId: project.activeInterfaceId,
    settings: "project.json", interfaces, modules: moduleEntries, ...(code.application ? { application: code.application } : {}), data: { models: modelFiles, ...(relations ? { relations } : {}) }, libraries: libFiles, extras,
  };
  // Dossier Python du projet : noms des composants, régénérés à chaque enregistrement.
  if (project.programming === "python" || project.programming === "both") {
    const names = project.interfaces.flatMap((i) => i.widgets.map((w) => w.name)).filter((n, i, a) => a.indexOf(n) === i);
    files["pyCode/composants.py"] = `"""Généré par BERKIOS Studio : ne pas modifier."""\nCOMPOSANTS = ${JSON.stringify(names, null, 2)}\n`;
  }
  return { "manifest.json": json(manifest), ...files };
}

function readJson(files: ProjectFiles, path: string): unknown {
  const text = files[path];
  if (typeof text !== "string") throw new Error(`Fichier manquant : ${path}`);
  try { return JSON.parse(text); } catch { throw new Error(`JSON invalide : ${path}`); }
}

/** Dossier de fichiers → projet unique validé par le parseur habituel. Les erreurs nomment le fichier fautif. */
export function assembleProject(files: ProjectFiles): ParseResult {
  try {
    const manifest = readJson(files, "manifest.json") as FolderManifest;
    const legacy = (manifest as { formatVersion?: string })?.formatVersion === LEGACY_FOLDER_FORMAT_VERSION;
    // 2.0 : les interfaces étaient listées sous « modules » ; 2.1 : sous « interfaces », et « modules » = code.
    const interfaceEntries = (legacy ? (manifest as unknown as { modules?: InterfaceEntry[] }).modules : manifest?.interfaces) as InterfaceEntry[] | undefined;
    if (manifest?.format !== FOLDER_FORMAT || (!legacy && manifest.formatVersion !== FOLDER_FORMAT_VERSION) || !Array.isArray(interfaceEntries)) return { ok: false, error: "manifest.json invalide ou version de dossier non prise en charge." };
    if (interfaceEntries.length === 0) return { ok: false, error: "Le projet ne contient aucune interface." };
    const settings = readJson(files, manifest.settings || "project.json") as Record<string, unknown>;
    const interfaces = interfaceEntries.map((m) => {
      const iface = readJson(files, m.file) as Record<string, unknown>;
      const { scriptLanguage, ...rest } = iface;
      if (iface.id !== m.id) throw new Error(`${m.file} : l'identifiant ne correspond pas au manifeste.`);
      if (m.scriptFile) {
        if (typeof files[m.scriptFile] !== "string") throw new Error(`Fichier manquant : ${m.scriptFile}`);
        return { ...rest, script: { language: (scriptLanguage as CodeLanguage) || "fr", source: files[m.scriptFile] } };
      }
      return rest;
    });
    const active = (interfaces.find((i) => i.id === manifest.activeInterfaceId) || interfaces[0]) as Record<string, unknown>;
    const full: Record<string, unknown> = {
      ...settings, ...(files["pyCode/main.py"] ? { pyCode: files["pyCode/main.py"] } : {}), interfaces, activeInterfaceId: active.id, canvas: active.canvas, widgets: active.widgets,
      layout: active.layout ?? settings.layout ?? { mode: "absolute" },
      dataModels: (manifest.data?.models || []).map((p) => readJson(files, p)),
      libraries: (manifest.libraries || []).map((p) => readJson(files, p)),
    };
    if (manifest.data?.relations) {
      const rel = readJson(files, manifest.data.relations) as { relations?: unknown[]; layout?: unknown[] };
      if (rel.relations?.length) full.dataRelations = rel.relations;
      if (rel.layout?.length) full.relationLayout = rel.layout;
    }
    if (!legacy) {
      const entries = Array.isArray(manifest.modules) ? manifest.modules : [];
      const sources = entries.map((m) => { if (typeof files[m.entry] !== "string") throw new Error(`Fichier manquant : ${m.entry}`); return { ...m, source: files[m.entry] }; });
      const modules = sanitizeAppModules(sources);
      if (modules.length) full.appModules = modules;
      if (manifest.application) {
        if (typeof files[manifest.application.entry] !== "string") throw new Error(`Fichier manquant : ${manifest.application.entry}`);
        const application = sanitizeApplication({ source: files[manifest.application.entry] });
        if (application) full.application = application;
      }
    }
    for (const path of manifest.extras || []) full[path.replace(/^excel\//, "").replace(/\.json$/, "")] = readJson(files, path);
    if (manifest.mainInterfaceId) full.mainInterfaceId = manifest.mainInterfaceId;
    return parseProject(full);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Dossier de projet illisible." };
  }
}

/** @deprecated Ancien nom (avant v0.7.297) : voir `interfaceGraph`. */
export const moduleGraph = interfaceGraph;
