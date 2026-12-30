// Modules d'application et CetteApplication (Studio).
// Un module = un fichier de code Core (.bk) qui gère un aspect de l'application (réseau, synchronisation, chemins…).
// CetteApplication = un fichier de code optionnel partagé par toutes les interfaces. Les deux sont facultatifs.
// Ne pas confondre avec une « interface » (écran) : voir docs/modules-application.md.
import type { BerkiosProject } from "./project.ts";

export type AppModuleTarget = "client" | "serveur" | "les-deux";
export const APP_MODULE_TARGETS: readonly AppModuleTarget[] = ["client", "serveur", "les-deux"];
export const APP_MODULE_TARGET_LABELS: Record<AppModuleTarget, string> = { client: "Client", serveur: "Serveur", "les-deux": "Client et serveur" };
export interface AppModuleTask { function: string; everyMs: number }
export interface AppModule {
  /** Identifiant stable (minuscules, chiffres, _) : nom du fichier `modules/<id>.bk` et référence des dépendances. */
  id: string;
  /** Nom affiché (et nom Core du module). */
  name: string;
  /** Code Core du module. */
  source: string;
  /** Identifiants des modules à démarrer avant celui-ci. */
  dependencies: string[];
  target: AppModuleTarget;
  /** Événement → fonction du module appelée avec la charge utile. */
  events: Record<string, string>;
  /** Fonctions rappelées périodiquement (≥ 100 ms). */
  tasks: AppModuleTask[];
}
export interface ApplicationFile { source: string }

export const MODULE_ID_PATTERN = /^[a-z][a-z0-9_]{0,47}$/;
export const MAX_APP_MODULES = 64;
export const MAX_MODULE_SOURCE = 200_000;
export const MIN_TASK_INTERVAL_MS = 100;
/** Procédures reconnues de CetteApplication (le nom anglais équivalent est aussi accepté par l'hôte). */
export const APPLICATION_HOOKS = ["configurerTheme", "auDemarrage", "quandPret", "surChangementReseau", "apresConnexion", "surErreur", "avantFermeture"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Identifiant de module dérivé d'un nom : « Gestion réseau » → « gestion_reseau ». */
export function moduleIdFromName(name: string, fallback = "module"): string {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const id = /^[a-z]/.test(base) ? base : base ? `m_${base}` : fallback;
  return id.slice(0, 48).replace(/_+$/, "") || fallback;
}
/** Nom Core valide (lettres, chiffres, _) tiré d'un nom affiché. */
function coreName(name: string): string {
  const cleaned = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  return cleaned || "Module";
}

export function moduleTemplate(name: string): string {
  return `module "${coreName(name)}"

# Module « ${name} » : code Core qui gère un aspect de l'application.
# Tout est facultatif. L'hôte appelle, s'ils existent :
#   initialiser()  avant le démarrage     demarrer()  une fois les dépendances prêtes     arreter()  à la fermeture
# Une fonction « publique » est appelable par les autres modules et par les interfaces.
# Les modules partagent un état (etat_notifier / etat_observer) et des événements (evenement_emettre).

fonction demarrer() -> Vide
  etat_notifier("${moduleIdFromName(name)}.pret", vrai)

publique fonction estPret() -> Bool
  soit e = etat_observer("${moduleIdFromName(name)}.pret")
  retourner e.exists == vrai
`;
}

export const APPLICATION_TEMPLATE = `module "CetteApplication"

# CetteApplication : le code que toutes les interfaces du projet partagent. Ce fichier est facultatif,
# et chaque procédure ci-dessous l'est aussi : l'hôte appelle seulement celles qui existent.
#
# Ordre : configurerTheme -> auDemarrage -> (modules, dans l'ordre de leurs dépendances) -> quandPret
#         ... surChangementReseau / apresConnexion / surErreur à l'occasion ... -> avantFermeture

fonction configurerTheme() -> Vide
  etat_notifier("theme.nom", "clair")

fonction auDemarrage() -> Vide
  etat_notifier("config.demarre", vrai)

fonction surErreur(erreur: Dictionnaire<Texte, Any>) -> Vide
  etat_notifier("interface.derniereErreur", erreur["message"])
`;

/* ───── Lecture défensive (fichiers .berkios.json) ───── */

function sanitizeTarget(v: unknown): AppModuleTarget { return (APP_MODULE_TARGETS as readonly unknown[]).includes(v) ? (v as AppModuleTarget) : "les-deux"; }

export function sanitizeAppModules(value: unknown): AppModule[] {
  if (!Array.isArray(value)) return [];
  const out: AppModule[] = []; const seen = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || out.length >= MAX_APP_MODULES) continue;
    const id = typeof raw.id === "string" ? raw.id : "";
    if (!MODULE_ID_PATTERN.test(id) || seen.has(id)) continue;
    seen.add(id);
    const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 60) : id;
    const events: Record<string, string> = {};
    if (isRecord(raw.events)) for (const [event, fn] of Object.entries(raw.events).slice(0, 64)) if (event.trim() && event.length <= 80 && typeof fn === "string" && fn.length <= 80) events[event] = fn;
    const tasks: AppModuleTask[] = [];
    if (Array.isArray(raw.tasks)) for (const t of raw.tasks.slice(0, 32)) if (isRecord(t) && typeof t.function === "string" && t.function.length <= 80 && Number.isFinite(Number(t.everyMs))) tasks.push({ function: t.function, everyMs: Math.min(86_400_000, Math.max(0, Math.round(Number(t.everyMs)))) });
    out.push({
      id, name, source: typeof raw.source === "string" ? raw.source.slice(0, MAX_MODULE_SOURCE) : "",
      dependencies: Array.isArray(raw.dependencies) ? [...new Set(raw.dependencies.filter((d): d is string => typeof d === "string" && d !== id))].slice(0, MAX_APP_MODULES) : [],
      target: sanitizeTarget(raw.target), events, tasks,
    });
  }
  return out;
}
export function sanitizeApplication(value: unknown): ApplicationFile | undefined {
  return isRecord(value) && typeof value.source === "string" ? { source: value.source.slice(0, MAX_MODULE_SOURCE) } : undefined;
}

/* ───── Opérations (mutent le projet, comme addInterface / renameInterface) ───── */

type Host = Pick<BerkiosProject, "appModules" | "application">;
export const appModulesOf = (p: Host): AppModule[] => p.appModules ?? [];

export function canAddAppModule(p: Host): { ok: true } | { ok: false; reason: string } {
  return appModulesOf(p).length >= MAX_APP_MODULES ? { ok: false, reason: `Un projet est limité à ${MAX_APP_MODULES} modules.` } : { ok: true };
}
export function addAppModule(p: Host, name: string, source?: string): AppModule {
  const clean = name.trim().slice(0, 60) || "Module";
  const used = new Set(appModulesOf(p).map((m) => m.id));
  const base = moduleIdFromName(clean); let id = base, n = 2;
  while (used.has(id)) { const suffix = `_${n++}`; id = base.slice(0, 48 - suffix.length) + suffix; }
  const module: AppModule = { id, name: clean, source: source ?? moduleTemplate(clean), dependencies: [], target: "les-deux", events: {}, tasks: [] };
  p.appModules = [...appModulesOf(p), module];
  return module;
}
/** Le nom affiché change ; l'identifiant (fichier, dépendances) reste stable. */
export function renameAppModule(p: Host, id: string, name: string): boolean {
  const m = appModulesOf(p).find((x) => x.id === id); const clean = name.trim().slice(0, 60);
  if (!m || !clean) return false;
  m.name = clean; return true;
}
export function deleteAppModule(p: Host, id: string): boolean {
  const list = appModulesOf(p);
  if (!list.some((m) => m.id === id)) return false;
  const rest = list.filter((m) => m.id !== id);
  for (const m of rest) m.dependencies = m.dependencies.filter((d) => d !== id);
  if (rest.length) p.appModules = rest; else delete p.appModules;
  return true;
}
export function setAppModuleSource(p: Host, id: string, source: string): boolean {
  const m = appModulesOf(p).find((x) => x.id === id);
  if (!m || source.length > MAX_MODULE_SOURCE) return false;
  m.source = source; return true;
}
export interface AppModuleSettings { dependencies: string[]; target: AppModuleTarget; events: Record<string, string>; tasks: AppModuleTask[] }
export function setAppModuleSettings(p: Host, id: string, s: AppModuleSettings): boolean {
  const list = appModulesOf(p); const m = list.find((x) => x.id === id);
  if (!m) return false;
  m.dependencies = [...new Set(s.dependencies)].filter((d) => d !== id && list.some((x) => x.id === d));
  m.target = sanitizeTarget(s.target); m.events = { ...s.events }; m.tasks = s.tasks.map((t) => ({ function: t.function, everyMs: t.everyMs }));
  return true;
}
export function ensureApplication(p: Host): ApplicationFile { if (!p.application) p.application = { source: APPLICATION_TEMPLATE }; return p.application; }
export function deleteApplication(p: Host): boolean { if (!p.application) return false; delete p.application; return true; }

/** Fichiers de code du projet, tels que le dossier de projet et le compilateur les attendent. */
export function appModuleFiles(p: Host): Record<string, string> {
  const files: Record<string, string> = {};
  for (const m of appModulesOf(p)) files[`modules/${m.id}.bk`] = m.source;
  if (p.application) files["CetteApplication.bk"] = p.application.source;
  return files;
}
/** Déclaration lisible par `loadProjectModules` du compilateur (`application` et `modules`). */
export function compilerManifest(p: Host): { application?: { entry: string }; modules: Array<{ id: string; entry: string; dependencies: string[]; target: AppModuleTarget; events: Record<string, string>; tasks: AppModuleTask[] }> } {
  return {
    ...(p.application ? { application: { entry: "CetteApplication.bk" } } : {}),
    modules: appModulesOf(p).map((m) => ({ id: m.id, entry: `modules/${m.id}.bk`, dependencies: m.dependencies, target: m.target, events: m.events, tasks: m.tasks })),
  };
}
