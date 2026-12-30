// Exécution des modules dans le Studio (Aperçu) : même hôte que le compilateur, alimenté par les fichiers du projet.
import { parseCore, checkCore, createApplicationHost, type ApplicationHost, type CoreProgram } from "../core-engine.mjs";
import { appModulesOf, type AppModule } from "./app-modules.ts";
import type { BerkiosProject } from "./project.ts";

type Host = Pick<BerkiosProject, "appModules" | "application">;

function parseModule(source: string, filename: string, modules: AppModule[]): CoreProgram {
  const program = parseCore(source, {
    filename,
    resolveImport: (specifier) => {
      const id = specifier.split("/").pop()?.replace(/\.bk$/, "") ?? "";
      const target = modules.find((m) => m.id === id);
      return target ? { filename: `modules/${target.id}.bk`, source: target.source } : null;
    },
  });
  checkCore(program);
  return program;
}

/** Démarre l'application du projet (modules + CetteApplication). Retourne null si le projet n'a ni module ni CetteApplication. */
export async function startProjectApplication(p: Host, options: { target?: "client" | "serveur"; commands?: (command: string, args: unknown[]) => unknown | Promise<unknown>; log?: (entry: unknown) => void } = {}): Promise<ApplicationHost | null> {
  const modules = appModulesOf(p);
  if (!modules.length && !p.application) return null;
  const coreModules = modules.map((m) => ({ id: m.id, program: parseModule(m.source, `modules/${m.id}.bk`, modules), dependencies: m.dependencies, target: m.target, events: m.events, tasks: m.tasks }));
  const application = p.application ? { program: parseModule(p.application.source, "CetteApplication.bk", modules) } : null;
  const host = createApplicationHost({ modules: coreModules, application, target: options.target ?? "client", commands: options.commands ?? null, log: options.log });
  await host.start();
  return host;
}

/** « module.fonction » → { module, function }. */
export function parseModuleCall(value: string): { module: string; function: string } | null {
  const m = /^([a-z][a-z0-9_]*)\.([A-Za-zÀ-ÿ_][\wÀ-ÿ]*)$/.exec(value.trim());
  return m ? { module: m[1], function: m[2] } : null;
}

/** Appel venant d'une interface : seules les fonctions `publique` sont accessibles. Les commandes de la plateforme peuvent être asynchrones. */
export async function callModuleFromInterface(host: ApplicationHost | null, target: string, args: unknown[] = []): Promise<unknown> {
  if (!host) throw new Error("Aucun module n'est démarré dans cet aperçu.");
  const call = parseModuleCall(target);
  if (!call) throw new Error(`Appel de module invalide : « ${target} » (attendu : module.fonction).`);
  return host.callAsync(call.module, call.function, args);
}
