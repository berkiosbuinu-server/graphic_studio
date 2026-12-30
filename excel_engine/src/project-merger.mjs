import fs from 'node:fs';
import path from 'node:path';

function uniqueId(base, used) {
  const clean = String(base || 'item').replace(/[^a-zA-Z0-9_-]/g, '_') || 'item';
  let candidate = clean, n = 2;
  while (used.has(candidate)) candidate = `${clean}_${n++}`;
  used.add(candidate);
  return candidate;
}

/**
 * Merge an existing BERKIOS project into an Excel-generated project without
 * replacing the workbook-derived interfaces. The existing project's screens
 * are appended and identifiers are made unique where needed.
 */
export function mergeBerkiosProject(generated, existing, sourcePath = 'associated-project.berkios.json') {
  if (!generated || typeof generated !== 'object' || !Array.isArray(generated.interfaces)) {
    throw new Error('Projet BERKIOS généré invalide : interfaces absentes.');
  }
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
    throw new Error('Projet BERKIOS associé invalide : objet JSON attendu.');
  }

  const result = structuredClone(generated);
  const sourceInterfaces = Array.isArray(existing.interfaces) && existing.interfaces.length
    ? existing.interfaces.map(i => structuredClone(i))
    : (Array.isArray(existing.widgets) || existing.canvas)
      ? [{
          id: existing.mainInterfaceId || existing.activeInterfaceId || 'interface_associee',
          name: existing.name || 'Interface associée',
          kind: 'page',
          canvas: structuredClone(existing.canvas || { width: 1280, height: 800, background: '#ffffff' }),
          widgets: structuredClone(existing.widgets || []),
          layout: structuredClone(existing.layout || { mode: 'absolute' }),
        }]
      : [];

  const interfaceIds = new Set(result.interfaces.map(i => String(i.id)));
  const widgetIds = new Set();
  for (const iface of result.interfaces) for (const widget of iface.widgets || []) if (widget.id) widgetIds.add(String(widget.id));
  const interfaceIdMap = new Map();
  const appended = sourceInterfaces.map((iface, index) => {
    const oldId = String(iface.id || `interface_associee_${index + 1}`);
    const newId = uniqueId(oldId, interfaceIds);
    interfaceIdMap.set(oldId, newId);
    iface.id = newId;
    const widgetIdMap = new Map();
    iface.widgets = (iface.widgets || []).map((widget, wi) => {
      const copy = { ...widget };
      const previousId = String(copy.id || `${newId}_widget_${wi + 1}`);
      copy.id = uniqueId(previousId, widgetIds);
      widgetIdMap.set(previousId, copy.id);
      return copy;
    });
    const rewriteRefs = value => {
      if (Array.isArray(value)) return value.map(rewriteRefs);
      if (!value || typeof value !== 'object') return typeof value === 'string' ? (widgetIdMap.get(value) || value) : value;
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, rewriteRefs(child)]));
    };
    iface.widgets = iface.widgets.map(rewriteRefs);
    return iface;
  });

  result.interfaces.push(...appended);
  const modelKeys = new Set((result.dataModels || []).map(m => String(m.id || m.name || '')));
  const appendedModels = [];
  for (const model of existing.dataModels || []) {
    const copy = structuredClone(model);
    const key = String(copy.id || copy.name || 'model');
    if (modelKeys.has(key)) {
      copy.id = uniqueId(key, modelKeys);
    } else modelKeys.add(key);
    appendedModels.push(copy);
  }
  result.dataModels = [...(result.dataModels || []), ...appendedModels];
  result.dataRelations = [...(result.dataRelations || []), ...(existing.dataRelations || []).map(r => structuredClone(r))];
  result.events = [...(result.events || []), ...(existing.events || []).map(e => ({ ...structuredClone(e), sourceProject: path.basename(sourcePath), status: e.status || 'needs_review' }))];

  result.excelImport = {
    ...(result.excelImport || {}),
    mergedProject: {
      sourceFile: path.basename(sourcePath),
      sourceName: existing.name || path.basename(sourcePath),
      interfacesAdded: appended.length,
      widgetsAdded: appended.reduce((n, i) => n + (i.widgets || []).length, 0),
      dataModelsAdded: appendedModels.length,
      note: 'Les interfaces Excel générées sont conservées. Les écrans du projet associé sont ajoutés séparément; vérifier les identifiants et les liaisons métier avant publication.',
    },
  };
  result.description = [result.description, `Projet associé fusionné : ${existing.name || path.basename(sourcePath)}.`].filter(Boolean).join(' ');
  result.updatedAt = new Date().toISOString();
  return result;
}

export function readBerkiosProject(projectPath) {
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(projectPath, 'utf8')); }
  catch (error) { throw new Error(`Impossible de lire le projet BERKIOS associé (${path.basename(projectPath)}) : ${error.message}`); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Le fichier associé ne contient pas un projet BERKIOS JSON valide.');
  return parsed;
}
