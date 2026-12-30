/** Adaptateur indépendant d'Excel entre le runtime du classeur et les composants BERKIOS.
 * Contrat volontairement explicite : aucune exécution de code provenant du classeur.
 */
import { readCell, writeCell, recalculateProject, saveBerkiosProject } from './standalone-runtime.mjs';

const CELL = /^[A-Za-z]{1,3}[1-9]\d{0,6}$/;

/**
 * Liaison cellule d'un composant sous ses deux formes : moteur `{sheet, cell, property, mode}` ou Studio
 * `{worksheet?, address}` (feuille absente = feuille active du projet). Retourne null si invalide
 * (plage `A1:B3` comprise : une liaison cellule unique est exigée) ; aucune adresse n'est inventée.
 */
export function normalizeBinding(binding, project = null) {
  if (!binding || typeof binding !== 'object') return null;
  const fallbackSheet = project?.excelWorkbook?.activeSheet ?? project?.excelWorkbook?.sheets?.[0]?.name ?? null;
  const sheet = typeof binding.sheet === 'string' && binding.sheet ? binding.sheet : typeof binding.worksheet === 'string' && binding.worksheet ? binding.worksheet : fallbackSheet;
  const cell = typeof binding.cell === 'string' && binding.cell ? binding.cell : typeof binding.address === 'string' ? binding.address.replace(/\$/g, '') : null;
  if (!sheet || !cell || !CELL.test(cell)) return null;
  return { sheet, cell: cell.toUpperCase(), property: typeof binding.property === 'string' && binding.property ? binding.property : 'value', mode: binding.mode || 'two-way' };
}

const SUPPORTED_ACTIONS = new Set(['excel-read', 'excel-write', 'excel-recalculate', 'excel-save']);

/** Lit la valeur d'une cellule et l'affecte à la propriété de présentation demandée. */
export function bindExcelComponent(project, component, binding = component?.excelBinding) {
  if (!component || typeof component !== 'object') throw new TypeError('Composant BERKIOS invalide.');
  const normalized = normalizeBinding(binding, project);
  if (!normalized) throw new Error('Liaison Excel attendue : { sheet, cell }.');
  const value = readCell(project, normalized.sheet, normalized.cell);
  component.props = { ...(component.props || {}), [normalized.property]: value };
  // La forme Studio {worksheet, address} est conservée telle quelle : seule la forme moteur est (ré)écrite.
  if (typeof binding.address !== 'string' || typeof binding.sheet === 'string') component.excelBinding = normalized;
  return value;
}

/** Applique une saisie utilisateur d'un composant à la cellule liée. */
export function updateExcelFromComponent(project, component, value) {
  const binding = normalizeBinding(component?.excelBinding, project);
  if (!binding || !['two-way', 'write'].includes(binding.mode)) {
    throw new Error('Ce composant ne possède pas de liaison Excel modifiable.');
  }
  const result = writeCell(project, binding.sheet, binding.cell, value);
  component.props = { ...(component.props || {}), [binding.property]: result };
  return result;
}

/** Exécute une action Excel autorisée; aucune commande arbitraire n'est interprétée. */
export function executeExcelAction(project, action, context = {}) {
  const type = typeof action === 'string' ? action : action?.type;
  if (!SUPPORTED_ACTIONS.has(type)) throw new Error(`Action Excel non autorisée : ${String(type)}`);
  if (type === 'excel-read') {
    const value = readCell(project, action.sheet, action.cell);
    if (context.component) {
      const property = action.property || context.component.excelBinding?.property || 'value';
      context.component.props = { ...(context.component.props || {}), [property]: value };
    }
    return value;
  }
  if (type === 'excel-write') {
    const value = writeCell(project, action.sheet, action.cell, action.value);
    if (context.component) bindExcelComponent(project, context.component, {
      sheet: action.sheet, cell: action.cell, property: action.property || 'value', mode: 'two-way'
    });
    return value;
  }
  if (type === 'excel-recalculate') return recalculateProject(project);
  if (type === 'excel-save') return saveBerkiosProject(project, action.path || undefined);
}

/** Synchronise une liste de composants au chargement ou après recalcul. */
export function refreshExcelBindings(project, components = []) {
  const results = [];
  for (const component of components) {
    if (!component?.excelBinding) continue;
    const componentId = component.id ?? component.name ?? null;
    if (!normalizeBinding(component.excelBinding, project)) { results.push({ componentId, skipped: true, reason: 'Liaison non exploitable (cellule unique et feuille connue requises).' }); continue; }
    results.push({ componentId, value: bindExcelComponent(project, component) });
  }
  return results;
}
