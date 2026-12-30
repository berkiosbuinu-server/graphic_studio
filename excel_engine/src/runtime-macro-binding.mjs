/**
 * Liaisons d'exécution RunApp : les procédures VBA restent du code source.
 * Ce module n'importe aucun transpileur et ne génère aucun script Dart/BERKIOS CODE.
 */
const sourceModules = project => (project.excelTranslation?.macros || [])
  .filter(m => typeof m.source === "string")
  .map(m => ({
    module: String(m.moduleName || m.sourceFile || m.name || "").replace(/\.[^.]+$/, ""),
    sourceFile: m.sourceFile || m.name || "",
    source: m.source,
    kind: /\.frm$/i.test(m.sourceFile || m.name || "") ? "form" : "module",
  }));

function procedures(modules) {
  const out = [];
  for (const module of modules) {
    const re = /^\s*(?:(?:Public|Private|Friend)\s+)?(?:Static\s+)?(Sub|Function)\s+([A-Za-z_][A-Za-z0-9_]*)/gim;
    for (const match of module.source.matchAll(re)) {
      out.push({ module: module.module, name: match[2], kind: match[1].toLowerCase(), entry: `${module.module}.${match[2]}` });
    }
  }
  return out;
}

export function bindRuntimeMacros(project) {
  const modules = sourceModules(project);
  const entries = procedures(modules);
  const diagnostics = [];
  const bindings = [];

  for (const iface of project.interfaces || []) {
    for (const widget of iface.widgets || []) {
      const drawing = widget.excelDrawing;
      if (!drawing?.macro) continue;
      const raw = String(drawing.macro).trim().replace(/^'[^']*'!/, "").replace(/^\[[^\]]+\]!/, "");
      const parts = raw.split(".");
      const name = parts.pop();
      const module = parts.pop();
      const candidates = entries.filter(p => p.name.toLowerCase() === name.toLowerCase() &&
        (!module || p.module.toLowerCase() === module.toLowerCase()));
      if (candidates.length !== 1) {
        diagnostics.push({ severity: "warning", code: candidates.length ? "RUNAPP_MACRO_AMBIGUOUS" : "RUNAPP_MACRO_NOT_FOUND", interface: iface.id, widget: widget.id, macro: raw });
        continue;
      }
      const entry = candidates[0].entry;
      widget.runtimeAction = { engine: "berkios-excel-runtime", type: "macro", entry };
      bindings.push({ interface: iface.id, widget: widget.id, trigger: "click", entry, source: "vba-original" });
    }
  }

  const eventBindings = [];
  for (const event of project.events || []) {
    const procName = String(event.name || "");
    const sourceHint = String(event.sourceFile || "").replace(/\.[^.]+$/, "").toLowerCase();
    const candidates = entries.filter(p => p.name.toLowerCase() === procName.toLowerCase() &&
      (!sourceHint || p.module.toLowerCase() === sourceHint));
    if (candidates.length !== 1) {
      if (candidates.length > 1) diagnostics.push({ severity: "warning", code: "RUNAPP_EVENT_AMBIGUOUS", event: procName, sourceFile: event.sourceFile || null });
      continue;
    }
    const entry = candidates[0].entry;
    event.runtimeAction = { engine: "berkios-excel-runtime", type: "macro", entry };
    event.executionMode = "runtime";
    const iface = (project.interfaces || []).find(i =>
      i.id === event.componentBinding?.interfaceId || i.id === event.interfaceId);
    const widget = iface?.widgets?.find(w => w.id === event.componentId);
    if (widget) {
      widget.runtimeEvents ||= [];
      widget.runtimeEvents.push({ trigger: event.trigger, entry, source: "vba-original" });
    }
    eventBindings.push({ event: event.name, entry, component: event.componentName || null, form: event.formName || null });
  }

  project.runApp = {
    format: "berkios.runapp",
    formatVersion: 1,
    runtime: { engine: "berkios-excel-runtime", protocol: "1.0", mode: "hybrid" },
    execution: { preserveVba: true, preserveFormulas: true, preserveEvents: true, transpileVba: false },
    vba: { modules, procedures: entries, bindings, events: eventBindings },
    diagnostics,
  };
  return { modules: modules.length, procedures: entries.length, bindings, eventBindings, diagnostics };
}
