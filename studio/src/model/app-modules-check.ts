// Vérification des modules et de CetteApplication avec l'analyseur Core du compilateur (mêmes règles qu'à l'exécution).
import { parseCore, checkCore, resolveStartOrder, APPLICATION_HOOK_NAMES, type CoreProgram } from "../core-engine.mjs";
import { APPLICATION_HOOKS, MIN_TASK_INTERVAL_MS, appModulesOf, type AppModule, type ApplicationFile } from "./app-modules.ts";
import type { BerkiosProject } from "./project.ts";

export const APPLICATION_ID = "CetteApplication";
export interface ModuleIssue { level: "error" | "warning"; /** Identifiant du module, ou « CetteApplication ». */ moduleId: string; line?: number; col?: number; message: string }

type Host = Pick<BerkiosProject, "appModules" | "application">;

/** Les imports d'un module (`importer "./autre.bk"`) pointent vers un autre module du projet, par son identifiant. */
function importResolver(modules: AppModule[]) {
  return (specifier: string): { filename: string; source: string } | null => {
    const id = specifier.split("/").pop()?.replace(/\.bk$/, "") ?? "";
    const target = modules.find((m) => m.id === id);
    return target ? { filename: `modules/${target.id}.bk`, source: target.source } : null;
  };
}

function parse(source: string, filename: string, modules: AppModule[]): { program: CoreProgram } | { error: { message: string; line?: number; col?: number } } {
  try {
    const program = parseCore(source, { filename, resolveImport: importResolver(modules) });
    checkCore(program);
    return { program };
  } catch (e) {
    const err = e as { message?: string; line?: number; col?: number };
    return { error: { message: err.message || String(e), line: err.line, col: err.col } };
  }
}

/** Diagnostics d'un seul fichier de code (éditeur). */
export function checkModuleSource(source: string, id: string, p: Host): ModuleIssue[] {
  if (!source.trim()) return [{ level: "warning", moduleId: id, message: "Le fichier est vide." }];
  const result = parse(source, id === APPLICATION_ID ? "CetteApplication.bk" : `modules/${id}.bk`, appModulesOf(p));
  return "error" in result ? [{ level: "error", moduleId: id, ...result.error }] : [];
}

function knownFunctions(program: CoreProgram): Set<string> { return new Set(program.functions.filter((f) => !f.imported).map((f) => f.name)); }

/** Contrôle complet : code, dépendances, cycles, événements, tâches, cibles, procédures de CetteApplication. */
export function checkAppModules(p: Host): ModuleIssue[] {
  const issues: ModuleIssue[] = [];
  const modules = appModulesOf(p);
  const ids = new Set(modules.map((m) => m.id));
  const programs = new Map<string, CoreProgram>();
  for (const m of modules) {
    if (!m.source.trim()) { issues.push({ level: "error", moduleId: m.id, message: `Le module « ${m.name} » n'a pas de code : un module est un fichier de code.` }); continue; }
    const result = parse(m.source, `modules/${m.id}.bk`, modules);
    if ("error" in result) { issues.push({ level: "error", moduleId: m.id, ...result.error }); continue; }
    programs.set(m.id, result.program);
    const names = knownFunctions(result.program);
    for (const dep of m.dependencies) if (!ids.has(dep)) issues.push({ level: "error", moduleId: m.id, message: `« ${m.name} » dépend du module inconnu « ${dep} ».` });
    for (const [event, fn] of Object.entries(m.events)) if (!names.has(fn)) issues.push({ level: "error", moduleId: m.id, message: `« ${m.name} » écoute « ${event} » mais n'a pas de fonction « ${fn} ».` });
    for (const task of m.tasks) {
      if (!names.has(task.function)) issues.push({ level: "error", moduleId: m.id, message: `« ${m.name} » : la tâche « ${task.function} » n'existe pas dans le code.` });
      if (!(task.everyMs >= MIN_TASK_INTERVAL_MS)) issues.push({ level: "error", moduleId: m.id, message: `« ${m.name} » : l'intervalle de la tâche « ${task.function} » doit être d'au moins ${MIN_TASK_INTERVAL_MS} ms.` });
    }
  }
  if (!issues.some((i) => i.message.includes("dépend du module inconnu"))) {
    try { resolveStartOrder(modules); } catch (e) { issues.push({ level: "error", moduleId: modules[0]?.id ?? APPLICATION_ID, message: (e as Error).message }); }
  }
  for (const m of modules) {
    for (const dep of m.dependencies) {
      const d = modules.find((x) => x.id === dep);
      if (d && m.target !== "les-deux" && d.target !== "les-deux" && d.target !== m.target) issues.push({ level: "error", moduleId: m.id, message: `« ${m.name} » (${m.target}) dépend de « ${d.name} » (${d.target}) : ils ne tournent jamais ensemble.` });
    }
  }
  const app: ApplicationFile | undefined = p.application;
  if (app) {
    const result = parse(app.source, "CetteApplication.bk", modules);
    if ("error" in result) issues.push({ level: "error", moduleId: APPLICATION_ID, ...result.error });
    else {
      const recognised = new Set(Object.values(APPLICATION_HOOK_NAMES).flat());
      const hooks = result.program.functions.filter((f) => !f.imported);
      if (!hooks.some((f) => recognised.has(f.name))) issues.push({ level: "warning", moduleId: APPLICATION_ID, message: `CetteApplication ne définit aucune procédure reconnue (${APPLICATION_HOOKS.join(", ")}).` });
    }
  }
  return issues;
}
