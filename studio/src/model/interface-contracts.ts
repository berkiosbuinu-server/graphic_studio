// Contrats entre interfaces (v0.7.167, renommé « interfaces » : une interface est un écran ; un « module » est un fichier de code).
// Vérifie que les appels d'une interface à une autre respectent le contrat de la cible.
import type { BerkiosProject } from "./project.ts";

export type ContractIssue = { level: "error" | "warning"; interfaceId: string; widgetName: string; message: string };

interface Call { interfaceId: string; widgetName: string; target: string; args: Record<string, unknown> }

function callsOf(project: BerkiosProject): Call[] {
  const calls: Call[] = [];
  for (const iface of project.interfaces) for (const w of iface.widgets) {
    const a = w.buttonAction;
    if (a?.targetInterfaceId && (a.type === "open-interface" || a.type === "navigate-content")) calls.push({ interfaceId: iface.id, widgetName: w.name, target: a.targetInterfaceId, args: (a.args || {}) as Record<string, unknown> });
    for (const ev of w.events || []) for (const act of ev.actions || []) {
      const t = act.targetInterfaceId;
      if (typeof t === "string" && t && (act.type === "open-interface" || act.type === "navigate-content")) calls.push({ interfaceId: iface.id, widgetName: w.name, target: t, args: (act.args && typeof act.args === "object" ? act.args : {}) as Record<string, unknown> });
    }
  }
  return calls;
}

export function validateContracts(project: BerkiosProject): ContractIssue[] {
  const issues: ContractIssue[] = [];
  const byId = new Map(project.interfaces.map((i) => [i.id, i]));
  for (const iface of project.interfaces) {
    const names = new Set<string>();
    for (const p of iface.contract?.params || []) {
      if (names.has(p.name)) issues.push({ level: "error", interfaceId: iface.id, widgetName: "", message: `Paramètre « ${p.name} » déclaré deux fois dans « ${iface.name} ».` });
      names.add(p.name);
    }
  }
  for (const call of callsOf(project)) {
    const target = byId.get(call.target);
    if (!target) { issues.push({ level: "error", interfaceId: call.interfaceId, widgetName: call.widgetName, message: `« ${call.widgetName} » cible une interface inexistante (${call.target}).` }); continue; }
    const params = target.contract?.params || [];
    const declared = new Set(params.map((p) => p.name));
    for (const key of Object.keys(call.args)) if (!declared.has(key)) issues.push({ level: "error", interfaceId: call.interfaceId, widgetName: call.widgetName, message: `« ${call.widgetName} » passe « ${key} » à « ${target.name} », qui ne le déclare pas.` });
    for (const p of params) if (p.required && p.default === undefined && !(p.name in call.args)) issues.push({ level: "error", interfaceId: call.interfaceId, widgetName: call.widgetName, message: `« ${call.widgetName} » n'indique pas le paramètre obligatoire « ${p.name} » de « ${target.name} ».` });
    for (const p of params) if (p.type === "number" && p.name in call.args && call.args[p.name] !== "" && !/\{/.test(String(call.args[p.name])) && Number.isNaN(Number(call.args[p.name]))) issues.push({ level: "warning", interfaceId: call.interfaceId, widgetName: call.widgetName, message: `« ${p.name} » attend un nombre, reçu « ${String(call.args[p.name])} ».` });
  }
  return issues;
}
