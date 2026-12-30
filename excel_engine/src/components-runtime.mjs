/** Comportements de base pour les composants Excel ajoutés au Studio.
 * Runtime sûr : aucune macro ni expression JavaScript importée n'est exécutée.
 */
import { readCell, writeCell, recalculateProject } from './standalone-runtime.mjs';
import { refreshExcelBindings, normalizeBinding } from './studio-bindings.mjs';
import { dispatchExcelEvent } from './event-runtime.mjs';

export function activateExcelSheet(project, sheetName, components = []) {
  const sheet = project?.excelWorkbook?.sheets?.find(item => item.name === sheetName);
  if (!sheet) throw new Error(`Feuille introuvable : ${String(sheetName)}`);
  project.excelWorkbook.activeSheet = sheetName;
  const bindings = refreshExcelBindings(project, components);
  const events = dispatchExcelEvent(project, 'sheet.activate', { sheet: sheetName }, { components });
  return { activeSheet: sheetName, bindings, events };
}

export function getExcelCellView(project, sheetName, address) {
  const sheet = project?.excelWorkbook?.sheets?.find(item => item.name === sheetName);
  if (!sheet) throw new Error(`Feuille introuvable : ${String(sheetName)}`);
  recalculateProject(project);
  const key = String(address).toUpperCase().replace(/\$/g, '');
  const cell = sheet.cells?.[key] ?? null;
  const raw = cell?.value;
  const formula = raw && typeof raw === 'object' ? raw.formula ?? '' : '';
  return { sheet: sheetName, address: key, value: readCell(project, sheetName, key), formula, type: cell?.type ?? null, format: cell?.style ?? null };
}

/** Validation de données pour les composants liste/entrée. */
export function validateExcelInput(value, rule = {}) {
  const type = rule.type || 'any';
  if (type === 'list') {
    const choices = Array.isArray(rule.values) ? rule.values : [];
    return { valid: choices.some(choice => String(choice) === String(value)), message: 'Choisissez une valeur de la liste autorisée.' };
  }
  if (type === 'whole' || type === 'decimal') {
    const n = Number(value);
    if (!Number.isFinite(n) || (type === 'whole' && !Number.isInteger(n))) return { valid: false, message: 'Une valeur numérique valide est requise.' };
    if (rule.min != null && n < Number(rule.min)) return { valid: false, message: `La valeur doit être supérieure ou égale à ${rule.min}.` };
    if (rule.max != null && n > Number(rule.max)) return { valid: false, message: `La valeur doit être inférieure ou égale à ${rule.max}.` };
    return { valid: true, message: '' };
  }
  if (type === 'date') {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return { valid: false, message: 'Une date valide est requise.' };
    if (rule.min && date < new Date(rule.min)) return { valid: false, message: `La date doit être postérieure ou égale à ${rule.min}.` };
    if (rule.max && date > new Date(rule.max)) return { valid: false, message: `La date doit être antérieure ou égale à ${rule.max}.` };
    return { valid: true, message: '' };
  }
  if (type === 'textLength') {
    const length = String(value ?? '').length;
    const valid = (rule.min == null || length >= Number(rule.min)) && (rule.max == null || length <= Number(rule.max));
    return { valid, message: valid ? '' : 'La longueur du texte ne respecte pas les limites autorisées.' };
  }
  return { valid: true, message: '' };
}

/** Écrit une valeur d'interface dans sa cellule, puis recalcule et distribue les événements approuvés. */
export function updateExcelComponent(project, component, value, options = {}) {
  const binding = normalizeBinding(component?.excelBinding, project);
  if (!binding) throw new Error('Le composant doit définir excelBinding {sheet, cell}.');
  const validation = validateExcelInput(value, component.excelValidation || component.props?.excelValidation || {});
  if (!validation.valid) return { status: 'invalid', validation };
  const { sheet, cell, mode } = binding;
  if (!['two-way', 'write'].includes(mode)) throw new Error('La liaison Excel est en lecture seule.');
  const previous = readCell(project, sheet, cell);
  const result = writeCell(project, sheet, cell, value);
  recalculateProject(project);
  component.props = { ...(component.props || {}), [binding.property]: result };
  const components = options.components || [component];
  const changed = dispatchExcelEvent(project, 'sheet.change', { sheet, cell, componentId: component.id, componentName: component.name, ...(options.eventPayload || {}) }, { components, recalculateAfterEvent: true });
  const ui = dispatchExcelEvent(project, 'ui.change', { sheet, cell, componentId: component.id, componentName: component.name, ...(options.eventPayload || {}), value: result }, { components, recalculateAfterEvent: true });
  refreshExcelBindings(project, components);
  return { status: 'ok', previous, value: result, sheet, cell, events: [changed, ui] };
}

/** Filtre les lignes d'un tableau Excel sans détruire les données source. */
export function filterExcelTable(project, tableName, filters = {}) {
  const table = (project?.excelTables || []).find(item => item.name === tableName);
  if (!table) throw new Error(`Tableau Excel introuvable : ${String(tableName)}`);
  const rows = table.rows || [];
  const visibleRows = rows.filter(row => Object.entries(filters).every(([key, expected]) => {
    if (expected == null || expected === '') return true;
    const actual = row.values?.[key];
    if (Array.isArray(expected)) return expected.some(v => String(v) === String(actual));
    if (expected && typeof expected === 'object' && ('min' in expected || 'max' in expected)) {
      const n = Number(actual);
      return Number.isFinite(n) && (expected.min == null || n >= Number(expected.min)) && (expected.max == null || n <= Number(expected.max));
    }
    return String(actual ?? '').toLocaleLowerCase() === String(expected).toLocaleLowerCase();
  }));
  return { table: tableName, totalRows: rows.length, visibleCount: visibleRows.length, rows: visibleRows };
}

/** Calcul agrégé minimal pour un composant de tableau croisé dynamique. */
export function summarizeExcelTable(project, tableName, { groupBy, valueField, aggregate = 'sum' } = {}) {
  const filtered = filterExcelTable(project, tableName).rows;
  if (!groupBy || !valueField) throw new Error('groupBy et valueField sont requis.');
  if (!['sum', 'count', 'average', 'min', 'max'].includes(aggregate)) throw new Error(`Agrégation non prise en charge : ${aggregate}`);
  const groups = new Map();
  for (const row of filtered) {
    const key = String(row.values?.[groupBy] ?? '(vide)');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row.values?.[valueField]);
  }
  return [...groups.entries()].map(([key, values]) => {
    const nums = values.map(Number).filter(Number.isFinite);
    let result;
    if (aggregate === 'count') result = values.filter(v => v !== null && v !== undefined && v !== '').length;
    else if (aggregate === 'average') result = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    else if (aggregate === 'min') result = nums.length ? Math.min(...nums) : null;
    else if (aggregate === 'max') result = nums.length ? Math.max(...nums) : null;
    else result = nums.reduce((a, b) => a + b, 0);
    return { [groupBy]: key, [aggregate === 'count' ? 'count' : valueField]: result };
  });
}
