/** Projet « Python uniquement » : le code vit dans l'éditeur, par portée (application, modules, interface, composant). */
import { componentPython, pyCodeScript, hasPyHandler } from "./programming-language.ts";

interface Scripted { name: string; script?: { language?: string; source: string; target?: string } }
interface Host {
  programming?: string; pyCode?: string; activeInterfaceId?: string;
  application?: { source: string }; modules?: { source: string }[];
  interfaces: { id: string; script?: { source: string }; widgets: Scripted[] }[];
  widgets: Scripted[];
}

const BERKIOS_LINE = /^\s*(quand|lorsque|fonction|when)\s/m;
const python = (source?: string) => (source && !BERKIOS_LINE.test(source) ? source : "");
const defines = (source: string, event: string) => new RegExp(`^def\\s+on_${event}\\s*\\(\\s*\\)`, "m").test(source);

export const pyTemplate = (scope: string, event?: string) =>
  `# Code Python ${scope}\n` + (event ? `def on_${event}():\n    pass\n` : "");

/** Script à exécuter pour un événement, ou null si aucun code ne le traite. Sans composant : événement d'interface. */
export function pythonEvent(project: Host, event: string, widget: Scripted | undefined, values: Record<string, string>): string | null {
  const iface = project.interfaces.find((i) => i.id === project.activeInterfaceId) ?? project.interfaces[0];
  const shared = [project.application?.source, ...(project.modules ?? []).map((m) => m.source)].map(python);
  const local = python(widget ? widget.script?.source : iface?.script?.source);
  const all = [...shared, python(iface?.script?.source), widget ? local : ""].filter(Boolean).join("\n");
  const direct = defines(local, event);
  if (!direct && !(widget && hasPyHandler(all, event, widget.name))) return null;
  const code = direct ? `${all}\non_${event}()` : all;
  return pyCodeScript(code, event, widget?.name ?? "", values, "python");
}

/** Ancien champ pyCode : les gestionnaires vont sur leur composant, le reste dans « Cette application ». */
export function migratePyCode(project: Host): void {
  if (project.programming !== "python" || !project.pyCode) return;
  let rest = project.pyCode;
  const records = [...project.interfaces.flatMap((i) => i.widgets), ...project.widgets];
  for (const name of new Set(records.map((w) => w.name))) {
    const own = componentPython(project.pyCode, name);
    if (!own) continue;
    for (const w of records.filter((r) => r.name === name && !r.script?.source.includes(own))) {
      w.script = { language: "fr", target: name, source: [w.script?.source, own].filter(Boolean).join("\n\n") + "\n" };
    }
    rest = rest.split(own).join("");
  }
  if (rest.trim()) if (!project.application?.source.includes(rest.trim())) project.application = { source: [project.application?.source, rest.trim()].filter(Boolean).join("\n\n") + "\n" };
  delete project.pyCode;
}
