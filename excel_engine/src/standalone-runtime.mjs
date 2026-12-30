/** Runtime autonome des projets importés d'Excel. Aucune dépendance à Excel ou à SheetJS.
 * Les données, formules et formats sont intégrés au .berkios.json lors de l'import.
 */
import fs from 'node:fs';
import path from 'node:path';
import { recalculateWorkbook } from './formula-runtime.mjs';
import { snapshotSheets, normalizeLinkedSheets, findExternalWorkbook } from './external-links.mjs';

/**
 * Ouvre un projet converti. `options.linkedProjects` ({ 'Budget.xlsx': './budget.berkios.json' }) rafraîchit
 * à l'ouverture les classeurs liés depuis d'autres projets BERKIOS : des classeurs qui se référençaient
 * deviennent des applications qui se lisent mutuellement, sans Excel. Les chemins sont ceux que l'on fournit :
 * le chemin d'origine du lien Excel n'est jamais suivi.
 */
export function loadBerkiosProject(filePath, options = {}) {
  const project = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!project || !Array.isArray(project.excelWorkbook?.sheets)) {
    throw new Error('Ce projet ne contient pas de classeur Excel converti (excelWorkbook.sheets).');
  }
  project.runtime = { ...(project.runtime || {}), engine: 'berkios-excel-runtime', version: '0.2.0', independentOfExcel: true };
  project._berkiosSourcePath = path.resolve(filePath);
  for (const [link, projectPath] of Object.entries(options.linkedProjects || {})) {
    // Le projet lié est recalculé avant lecture : un fichier enregistré sans valeurs calculées ne doit pas être lu comme vide.
    const linked = JSON.parse(fs.readFileSync(projectPath, 'utf8'));
    if (!Array.isArray(linked.excelWorkbook?.sheets)) throw new Error(`Le projet lié ${path.basename(projectPath)} ne contient pas de classeur converti (excelWorkbook.sheets).`);
    recalculateWorkbook(linked.excelWorkbook.sheets, calculationOptions(linked));
    applyExternalLink(project, link, snapshotSheets(linked.excelWorkbook.sheets), 'linked-project', path.basename(projectPath));
  }
  recalculateWorkbook(project.excelWorkbook.sheets, calculationOptions(project));
  return project;
}

/** Liste les classeurs liés du projet et l'origine de leurs valeurs (cache Excel, classeur lié, projet lié, saisie). */
export function listExternalLinks(project) {
  return (project.excelWorkbook?.externalWorkbooks || []).map(w => ({ index: w.index, fileName: w.fileName, target: w.target ?? null, source: w.source, updatedAt: w.updatedAt ?? null, linkedFile: w.linkedFile ?? null, sheets: (w.sheetNames || w.sheets?.map(s => s.name) || []) }));
}

function applyExternalLink(project, link, sheets, source, linkedFile) {
  const workbooks = (project.excelWorkbook.externalWorkbooks ||= []);
  const workbook = findExternalWorkbook(workbooks, link);
  if (!workbook) throw new Error(`Classeur lié introuvable : ${link}. Liens connus : ${workbooks.map(w => w.fileName).join(', ') || '(aucun)'}.`);
  Object.assign(workbook, { source, updatedAt: new Date().toISOString(), sheetNames: sheets.map(s => s.name), sheets });
  if (linkedFile) workbook.linkedFile = linkedFile; else delete workbook.linkedFile;
  return workbook;
}

/**
 * « Mettre à jour les liens » : remplace les valeurs d'un classeur lié, recalcule les formules dépendantes.
 * `data` : { Feuille: { A1: 10, B2: 'x' } } ou un tableau de feuilles { name, cells }. `link` : index (1), nom (« Budget.xlsx ») ou chemin.
 */
export function updateExternalLink(project, link, data) {
  applyExternalLink(project, link, normalizeLinkedSheets(data), 'manual');
  return recalculateProject(project);
}

/** Met à jour un classeur lié depuis un autre projet BERKIOS déjà converti (déjà chargé en mémoire). */
export function updateExternalLinkFromProject(project, link, otherProject) {
  if (!Array.isArray(otherProject?.excelWorkbook?.sheets)) throw new Error('Le projet lié ne contient pas de classeur converti (excelWorkbook.sheets).');
  applyExternalLink(project, link, snapshotSheets(otherProject.excelWorkbook.sheets), 'linked-project', otherProject.name || null);
  return recalculateProject(project);
}

export function readCell(project, sheetName, address) {
  const sheet = findSheet(project, sheetName);
  const cell = sheet.cells?.[String(address).toUpperCase()];
  if (!cell) return null;
  const value = cell.value;
  if (value && typeof value === 'object' && 'calculatedValue' in value) return value.calculatedValue;
  if (value && typeof value === 'object' && 'value' in value) return value.value;
  return value ?? null;
}

export function writeCell(project, sheetName, address, value) {
  const sheet = findSheet(project, sheetName);
  const key = String(address).toUpperCase();
  const old = sheet.cells[key];
  if (typeof value === 'string' && value.startsWith('=')) {
    sheet.cells[key] = { ...(old || {}), type: 'n', value: { value: null, formula: value, translated: { source: value, berkios: value.slice(1), status: 'runtime' } } };
  } else {
    sheet.cells[key] = { ...(old || {}), type: typeof value === 'number' ? 'n' : typeof value === 'boolean' ? 'b' : 's', value };
  }
  recalculateWorkbook(project.excelWorkbook.sheets, calculationOptions(project));
  refreshTables(project);
  return readCell(project, sheetName, key);
}

export function recalculateProject(project) {
  const diagnostics = recalculateWorkbook(project.excelWorkbook.sheets, calculationOptions(project));
  refreshTables(project);
  project.excelTranslation = project.excelTranslation || {};
  project.excelTranslation.runtimeDiagnostics = diagnostics;
  return diagnostics;
}

export function saveBerkiosProject(project, outputPath = project._berkiosSourcePath) {
  if (!outputPath) throw new Error('Chemin de sauvegarde manquant.');
  const serializable = { ...project };
  delete serializable._berkiosSourcePath;
  serializable.runtime = { ...(serializable.runtime || {}), engine: 'berkios-excel-runtime', version: '0.2.0', independentOfExcel: true };
  fs.writeFileSync(outputPath, JSON.stringify(serializable, null, 2) + '\n', 'utf8');
  project._berkiosSourcePath = path.resolve(outputPath);
  return outputPath;
}

/** Les noms définis du classeur importé alimentent le moteur de formules. */
function calculationOptions(project) {
  return { definedNames: project.excelWorkbook?.definedNames || [], externalWorkbooks: project.excelWorkbook?.externalWorkbooks || [] };
}
function findSheet(project, sheetName) {
  const sheet = project?.excelWorkbook?.sheets?.find(s => s.name === sheetName);
  if (!sheet) throw new Error(`Feuille introuvable : ${sheetName}`);
  return sheet;
}
function refreshTables(project) {
  if (!Array.isArray(project.excelTables)) return;
  for (const table of project.excelTables) {
    const sheet = project.excelWorkbook.sheets.find(s => s.name === table.name);
    if (!sheet) continue;
    for (const row of table.rows || []) {
      for (const col of table.columns || []) {
        const address = `${col.label}${row.row}`;
        const cell = sheet.cells[address];
        if (!cell) { delete row.values[col.key]; continue; }
        const v = cell.value;
        row.values[col.key] = v && typeof v === 'object' && 'calculatedValue' in v ? v.calculatedValue : v && typeof v === 'object' && 'value' in v ? v.value : v;
      }
    }
  }
}
