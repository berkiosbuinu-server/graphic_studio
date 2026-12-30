import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { translateFormula } from './formula-translator.mjs';
import { compileVbaModule } from './vba-pipeline.mjs';
import { extractVbaEventActions } from './vba-event-actions.mjs';
import { recalculateWorkbook, summarizeFormulaSupport } from './formula-runtime.mjs';
import { generateInterfaces } from './interface-generator.mjs';
import { parseUserForm } from './userform-parser.mjs';
import { inspectUserFormDesigners } from './userform-designer-recovery.mjs';
import { decodeBinaryUserForms } from './userform-binary-import.mjs';
import { linkExcelEventsToComponents } from './component-event-bridge.mjs';
import { readOoxmlPackage, buildCoverage, coverageDiagnostics } from './ooxml-reader.mjs';

/** Réglages d'impression d'une feuille lus dans l'inventaire OOXML (zone, titres, orientation, papier, mise à l'échelle). */
function printSetupOf(inventory, sheetName) {
  const sheet = inventory?.sheets?.find(x => x.name === sheetName);
  const p = sheet?.print;
  if (!p) return null;
  const out = {};
  if (p.areas?.length) out.areas = [...p.areas];
  if (p.titles?.length) out.titles = [...p.titles];
  if (p.pageSetup?.orientation) out.orientation = p.pageSetup.orientation;
  if (p.pageSetup?.paperSize) out.paperSize = p.pageSetup.paperSize;
  if (p.pageSetup?.scale) out.scale = p.pageSetup.scale;
  if (p.fitToPage) out.fitToPage = true;
  return Object.keys(out).length ? out : null;
}
import { readZipEntries } from './zip-reader.mjs';
import { readVbaProject } from './vba-project-reader.mjs';
import { readExternalLinks, snapshotSheets, findExternalWorkbook } from './external-links.mjs';

const require = createRequire(import.meta.url);
function loadXlsx() {
  try { return require('xlsx'); }
  catch { throw new Error('Dépendance absente : exécutez npm install dans excel_engine/.'); }
}

import { detectWorkbookStartup, extractProcedureBodies } from './workbook-startup.mjs';
import { bindVbaMacros } from './macro-binding.mjs';
import { bindRuntimeMacros } from './runtime-macro-binding.mjs';
import { createAxes, anchorToRect, normalizeNavigationMode, parseThemePalette, textStyleToWidgetStyle, resolveMacroTarget, parseMacroReference } from './sheet-layout.mjs';
import { parseStyles, applyPackageStyles, attachPackageStyles } from './sheet-styles.mjs';


function colIndex(address) { const m = address.match(/^[A-Z]+/i); return m ? [...m[0].toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0) : 0; }
function rowIndex(address) { const m = address.match(/\d+$/); return m ? Number(m[0]) : 0; }
function colName(n) { let s=''; while(n>0){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26)} return s; }
function cellToValue(cell, runtimeMode = true) {
  if (!cell) return null;
  if (cell.f) return runtimeMode ? { value: cell.v ?? null, formula: `=${cell.f}`, execution: 'excel-runtime' } : { value: cell.v ?? null, formula: `=${cell.f}`, translated: translateFormula(`=${cell.f}`) };
  return cell.v ?? null;
}
/** Nom du contrôle d'un événement : explicite (UserForm) ou déduit de `Bouton_Click` / `Zone_Change` d'un module. */
function componentNameOf(event) {
  if (event.componentName) return event.componentName;
  const trigger = event.trigger || event.type;
  if (trigger !== 'ui.click' && trigger !== 'ui.change') return null;
  const match = /^([A-Za-z_]\w*)_(Click|Change)$/i.exec(event.name || '');
  return match ? match[1].replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') : null;
}

export function convertWorkbook(inputPath, options = {}) {
  // RunApp : le VBA, les macros et les formules du classeur ne sont JAMAIS traduits en code BERKIOS.
  if (options.executionMode === 'legacy-translated' || options.translateVba === true)
    throw new Error('Traduction du VBA supprimée : le code importé est conservé tel quel et exécuté par le runtime RunApp (executionMode « runapp »).');
  const runtimeMode = true;
  const XLSX = options.xlsx || loadXlsx(); // `options.xlsx` : injection (tests) d'une bibliothèque compatible SheetJS
  const ext = path.extname(inputPath).toLowerCase();
  // Navigation entre interfaces : « auto » (barre latérale générée) ou « manual » (interface telle qu'importée, sans barre).
  const navigationMode = normalizeNavigationMode(options.navigation ?? options.navigationMode, 'auto');
  if (!['.xlsx','.xlsm','.xls'].includes(ext)) throw new Error('Format non pris en charge. Utilisez .xlsx, .xlsm ou .xls.');
  const wb = XLSX.readFile(inputPath, { cellFormula: true, cellStyles: true, bookVBA: true, cellDates: true });
  // Inventaire OOXML : ce que SheetJS ne lit pas (VBA, graphiques, dessins, ActiveX, impression…).
  // `options.xlsx` (tests) peut fournir un classeur sans fichier réel : pas d'archive à inventorier ni à conserver.
  let sourceBuffer = null;
  try { sourceBuffer = fs.readFileSync(inputPath); } catch (error) { if (!options.xlsx) throw error; }
  const packageDiagnostics = [];
  let packageInventory = null;
  let embeddedMedia = new Map();
  if (sourceBuffer && ext !== '.xls' && options.analyzePackage !== false) {
    try {
      packageInventory = readOoxmlPackage(sourceBuffer);
      // Les images référencées par les dessins sont embarquées dans les widgets BERKIOS :
      // l'application générée reste autonome et ne dépend pas du fichier XLSM d'origine.
      const mediaParts = new Set((packageInventory.media || []).map(item => item.part));
      embeddedMedia = readZipEntries(sourceBuffer, name => mediaParts.has(name));
    } catch (error) { packageDiagnostics.push({ severity: 'warning', code: 'OOXML_PACKAGE_UNREADABLE', message: `Inventaire du package OOXML impossible (${error.message}) ; objets graphiques, contrôles et mise en page non analysés.` }); }
  } else if (sourceBuffer && ext === '.xls') {
    packageDiagnostics.push({ severity: 'info', code: 'OOXML_NOT_AVAILABLE_XLS', message: 'Format binaire .xls : l’inventaire des graphiques, dessins et contrôles n’est disponible que pour .xlsx/.xlsm. Convertissez le classeur en .xlsx/.xlsm pour un import complet.' });
  }
  // Modules VBA : extraction statique de xl/vbaProject.bin (aucune exécution) → même chaîne que les .bas fournis.
  const vbaExtraction = { attempted: false, ok: false, modules: [], project: null, diagnostics: [] };
  if (packageInventory?.vbaProject && sourceBuffer && options.extractVba !== false) {
    vbaExtraction.attempted = true;
    try {
      const part = packageInventory.vbaProject.part;
      const bin = readZipEntries(sourceBuffer, name => name === part).get(part);
      Object.assign(vbaExtraction, readVbaProject(bin));
    } catch (error) {
      vbaExtraction.diagnostics.push({ severity: 'error', code: 'VBA_EXTRACTION_FAILED', message: `Extraction des modules VBA impossible (${error.message}).` });
    }
  }
  // Designers UserForm : décodage MS-OFORMS direct (sans Excel) des flux f/o/VBFrame de vbaProject.bin.
  const binaryForms = vbaExtraction.ok ? decodeBinaryUserForms(vbaExtraction) : { forms: new Map(), diagnostics: [], summary: [] };
  // « imported » seulement si rien n'est perdu : sinon la famille reste « inventoried » et l'archive d'origine est conservée.
  const vbaComplete = vbaExtraction.ok && !vbaExtraction.diagnostics.some(d => d.severity !== 'info') && !vbaExtraction.modules.some(m => m.designerPresent && !binaryForms.forms.get(String(m.name).toLowerCase())?.complete);
  const coverage = packageInventory ? buildCoverage(packageInventory, { vba: vbaComplete ? 'imported' : 'inventoried' }) : {};
  packageDiagnostics.push(...coverageDiagnostics(coverage).filter(d => d.family !== 'vba'));
  const sheets = wb.SheetNames.map(name => {
    const ws = wb.Sheets[name], range = ws['!ref'] || 'A1:A1';
    const cells = {};
    for (const address of Object.keys(ws)) {
      if (address.startsWith('!')) continue;
      const cell = ws[address];
      const style = cell.s && typeof cell.s === 'object' ? {
        font: cell.s.font ? { name: cell.s.font.name ?? null, sz: cell.s.font.sz ?? null, bold: Boolean(cell.s.font.bold), italic: Boolean(cell.s.font.italic), underline: cell.s.font.underline ?? false, color: cell.s.font.color?.rgb ?? cell.s.font.color?.theme ?? null } : null,
        fill: cell.s.fill ? { patternType: cell.s.fill.patternType ?? null, fgColor: cell.s.fill.fgColor?.rgb ?? cell.s.fill.fgColor?.theme ?? null, bgColor: cell.s.fill.bgColor?.rgb ?? cell.s.fill.bgColor?.theme ?? null } : null,
        alignment: cell.s.alignment ? { horizontal: cell.s.alignment.horizontal ?? null, vertical: cell.s.alignment.vertical ?? null, wrapText: Boolean(cell.s.alignment.wrapText), textRotation: cell.s.alignment.textRotation ?? 0 } : null,
        border: cell.s.border ? Object.fromEntries(['top','bottom','left','right'].filter(k => cell.s.border[k]).map(k => [k, { style: cell.s.border[k].style ?? null, color: cell.s.border[k].color?.rgb ?? null }])) : null,
        numFmt: cell.s.numFmt ?? null,
      } : null;
      cells[address] = {
        value: cellToValue(cell, runtimeMode), type: cell.t ?? 'z', numberFormat: cell.z ?? null,
        style, hyperlink: cell.l ? { target: cell.l.Target ?? null, tooltip: cell.l.Tooltip ?? null } : null,
        comment: Array.isArray(cell.c) ? cell.c.map(c => ({ author: c.a ?? null, text: c.t ?? '' })) : [],
      };
    }
    const hiddenFlag = wb.Workbook?.Sheets?.find(x => x.name === name)?.Hidden ?? 0;
    return {
      name, range, cells,
      state: hiddenFlag === 0 ? 'visible' : hiddenFlag === 1 ? 'hidden' : 'veryHidden',
      merges: (ws['!merges'] || []).map(m => XLSX.utils.encode_range(m)),
      // Preserve layout and sheet-level metadata when present in the source workbook.
      rows: (ws['!rows'] || []).map((row, index) => row ? ({ index: index + 1, height: row.hpt ?? row.hpx ?? null, hidden: Boolean(row.hidden), level: row.level ?? 0 }) : null).filter(Boolean),
      columns: (ws['!cols'] || []).map((col, index) => col ? ({ index: index + 1, width: col.wch ?? col.wpx ?? col.width ?? null, hidden: Boolean(col.hidden), level: col.level ?? 0 }) : null).filter(Boolean),
      autoFilter: ws['!autofilter']?.ref ?? null,
      sheetProperties: ws['!margins'] ? { margins: { ...ws['!margins'] } } : {},
      // Zone d'impression (ex. « E2:G36 »), orientation et papier : le moteur s'en sert pour imprimer / exporter en PDF la feuille.
      ...(printSetupOf(packageInventory, name) ? { print: printSetupOf(packageInventory, name) } : {}),
    };
  });
  const definedNames = (wb.Workbook?.Names || []).map(n => ({ name: n.Name, formula: n.Ref, sheet: n.Sheet }));
  // Classeurs liés : cache d'Excel (xl/externalLinks) puis classeurs liés fournis à l'import (valeurs plus récentes).
  const linkDiagnostics = [];
  let externalWorkbooks = [];
  try {
    const read = readExternalLinks(inputPath);
    externalWorkbooks = read.workbooks;
    linkDiagnostics.push(...read.diagnostics);
  } catch (error) {
    linkDiagnostics.push({ code: 'EXTERNAL_LINK_READ_FAILED', severity: 'warning', message: `Liens externes illisibles : ${error.message}` });
  }
  const importedAt = new Date().toISOString();
  for (const linkedPath of options.linkedWorkbooks || []) {
    const fileName = path.basename(linkedPath);
    const linked = convertWorkbook(linkedPath, { write: false, name: fileName, xlsx: options.xlsx });
    const snapshot = snapshotSheets(linked.project.excelWorkbook.sheets);
    const existing = externalWorkbooks.find(w => String(w.fileName).toLowerCase() === fileName.toLowerCase());
    if (existing) {
      Object.assign(existing, { source: 'linked-file', updatedAt: importedAt, linkedFile: fileName, sheetNames: snapshot.map(x => x.name), sheets: snapshot });
    } else {
      externalWorkbooks.push({ index: null, id: `external_file_${externalWorkbooks.length + 1}`, fileName, target: null, source: 'linked-file', updatedAt: importedAt, linkedFile: fileName, sheetNames: snapshot.map(x => x.name), sheets: snapshot, definedNames: [] });
      linkDiagnostics.push({ code: 'EXTERNAL_LINK_UNUSED_FILE', severity: 'info', message: `Le classeur lié fourni ${fileName} n’est référencé par aucune formule du classeur importé.` });
    }
  }
  const diagnostics = runtimeMode ? [] : recalculateWorkbook(sheets, { definedNames, externalWorkbooks });
  diagnostics.push(...linkDiagnostics, ...packageDiagnostics);
  const formulaSupport = summarizeFormulaSupport(sheets);
  for (const sheet of sheets) for (const [address, cell] of Object.entries(sheet.cells)) {
    if (cell.value && typeof cell.value === 'object' && cell.value.translated?.diagnostics?.length) {
      diagnostics.push(...cell.value.translated.diagnostics.map(d => ({ sheet: sheet.name, cell: address, ...d })));
    }
  }
  // Bilan des liens : quelles formules en dépendent, d'où viennent les valeurs, ce qui manque.
  const linkUsage = new Map();
  for (const sheet of sheets) for (const cell of Object.values(sheet.cells)) {
    for (const token of cell.value?.translated?.externalWorkbooks || []) linkUsage.set(token, (linkUsage.get(token) || 0) + 1);
  }
  const externalLinks = { workbooks: [], unresolved: [] };
  const formulasByWorkbook = new Map();
  for (const [token, formulas] of linkUsage) {
    const workbook = findExternalWorkbook(externalWorkbooks, token);
    if (workbook) formulasByWorkbook.set(workbook, (formulasByWorkbook.get(workbook) || 0) + formulas);
    else {
      externalLinks.unresolved.push({ token, formulas });
      diagnostics.push({ code: 'EXTERNAL_LINK_UNRESOLVED', severity: 'error', message: `${formulas} formule(s) utilisent le classeur lié [${token}], absent du fichier : leur valeur Excel d’origine est conservée mais ne sera pas recalculée. Fournissez-le avec --linked.` });
    }
  }
  for (const workbook of externalWorkbooks) {
    const formulas = formulasByWorkbook.get(workbook) || 0;
    externalLinks.workbooks.push({ index: workbook.index, fileName: workbook.fileName, target: workbook.target, source: workbook.source, sheets: workbook.sheetNames, formulas });
    if (workbook.source === 'excel-cache' && formulas > 0) {
      diagnostics.push({ code: 'EXTERNAL_LINK_CACHED', severity: 'info', message: `Classeur lié ${workbook.fileName} : valeurs issues du cache de la dernière mise à jour dans Excel (${formulas} formule(s)). Fournissez le classeur avec --linked pour intégrer des valeurs actuelles.` });
    }
    for (const name of workbook.refreshErrorSheets || []) {
      diagnostics.push({ code: 'EXTERNAL_LINK_REFRESH_ERROR', severity: 'warning', message: `Classeur lié ${workbook.fileName} : la dernière actualisation de la feuille « ${name} » avait échoué dans Excel ; le cache peut être incomplet.` });
    }
  }
  const macros = [];
  const translatedEvents = [];
  const procedures = [];
  // Un module VBA fourni ou extrait est inventorié ; le code source reste prioritaire pour RunApp.
  const addVbaModule = (source, fileName, extra = {}) => {
    const eventActions = extractVbaEventActions(source, { includeProcedures: true });
    if (runtimeMode) {
      // Inventaire uniquement : le texte VBA original est conservé et interprété par le runtime Rust.
      const eventNames = eventActions.filter(candidate => candidate.trigger);
      macros.push({
        name: fileName, sourceFile: fileName, source,
        procedures: eventActions.filter(candidate => !candidate.trigger).map(proc => ({ name: proc.name, sourceLine: proc.sourceLine })),
        events: eventNames.map(event => ({ name: event.name, trigger: event.trigger })),
        pipeline: { status: 'preserved-for-runtime', diagnostics: [] }, ...extra,
      });
      for (const proc of eventActions.filter(candidate => !candidate.trigger)) {
        procedures.push({ name: proc.name, status: 'runtime', sourceFile: fileName, sourceLine: proc.sourceLine });
      }
      translatedEvents.push(...eventNames.map(event => ({
        name: event.name, trigger: event.trigger, sourceFile: fileName,
        action: 'runapp-runtime', actions: [], actionDiagnostics: [],
      })));
      return;
    }
    const translated = compileVbaModule(source, { sourceName: fileName });
    macros.push({ name: fileName, sourceFile: fileName, source, ...translated, ...extra });
    // Procédures appelables (boutons, autres procédures) : candidates, jamais actives avant validation.
    for (const proc of eventActions.filter(candidate => !candidate.trigger)) {
      procedures.push({ name: proc.name, status: 'needs_review', actions: proc.actions, diagnostics: proc.diagnostics, sourceFile: fileName, sourceLine: proc.sourceLine });
    }
    translatedEvents.push(...translated.events.map(event => {
      const extracted = eventActions.find(candidate => candidate.name.toLowerCase() === event.name.toLowerCase());
      return { ...event, actions: extracted?.actions || [], actionDiagnostics: extracted?.diagnostics || [], sourceFile: fileName, action: 'vba-translated-review' };
    }));
    diagnostics.push(...translated.diagnostics.map(d => ({ sourceFile: fileName, ...d })));
  };
  const explicitModuleNames = new Set();
  for (const sourcePath of options.vbaSources || []) {
    explicitModuleNames.add(path.basename(sourcePath, path.extname(sourcePath)).toLowerCase());
    addVbaModule(fs.readFileSync(sourcePath, 'utf8'), path.basename(sourcePath));
  }
  let vbaSummary = null;
  if (vbaExtraction.attempted) {
    diagnostics.push(...vbaExtraction.diagnostics);
    if (vbaExtraction.ok) {
      let translatedCount = 0;
      for (const mod of vbaExtraction.modules) {
        if (!mod.hasCode) continue; // module de feuille vide : rien à traduire, pas de diagnostic
        if (explicitModuleNames.has(mod.name.toLowerCase())) {
          diagnostics.push({ severity: 'info', code: 'VBA_MODULE_SUPERSEDED_BY_SOURCE', module: mod.name, message: `Module « ${mod.name} » : la source fournie explicitement (--vba) remplace celle de vbaProject.bin.` });
          continue;
        }
        addVbaModule(mod.source, mod.fileName, { origin: 'vbaProject.bin', moduleName: mod.name, moduleKind: mod.kind });
        translatedCount++;
      }
      const userFormDesignerRecovery = inspectUserFormDesigners(vbaExtraction.designers || [], vbaExtraction.modules || []);
      vbaSummary = {
        origin: 'vbaProject.bin', projectName: vbaExtraction.project.name, encoding: vbaExtraction.project.encoding, locked: vbaExtraction.project.locked,
        userFormDesignerRecovery,
        userFormDecoding: binaryForms.summary,
        references: vbaExtraction.project.references.map(r => r.name || r.libid).filter(Boolean),
        modules: vbaExtraction.modules.map(m => ({ name: m.name, kind: m.kind, fileName: m.fileName, lines: m.source ? m.source.split('\n').length : 0, hasCode: m.hasCode, readOnly: m.readOnly, designerPresent: m.designerPresent, designerStreamCount: m.designerStreams?.length || 0 })),
        // Les flux binaires UserForms sont conservés dans le projet même si leur rendu visuel
        // n'est pas encore converti. Aucun contrôle ni code-behind ne doit être jeté.
        userFormDesignerAssets: (vbaExtraction.designers || []).map(asset => ({ formName: asset.formName, path: asset.path, contentBase64: Buffer.from(asset.content).toString('base64') })),
        translated: runtimeMode ? 0 : translatedCount, preserved: runtimeMode ? translatedCount : 0, complete: vbaComplete,
      };
      diagnostics.push(...binaryForms.diagnostics);
      const decodedForms = binaryForms.summary.filter(item => item.decoded);
      if (decodedForms.length) diagnostics.push({ severity: 'info', code: 'VBA_USERFORM_DESIGNERS_DECODED', message: `${decodedForms.length} UserForm(s) décodé(s) directement depuis vbaProject.bin (${decodedForms.reduce((n, item) => n + item.controlsRebuilt, 0)} contrôle(s) reconstruit(s)) ; aucun export Excel nécessaire.` });
      diagnostics.push({ severity: 'info', code: 'VBA_MODULES_EXTRACTED', message: runtimeMode
        ? `${vbaExtraction.modules.length} module(s) VBA inventoriés dans vbaProject.bin dont ${translatedCount} avec code ; les sources originales sont conservées pour Berkios RunApp, sans transpilation.`
        : `${vbaExtraction.modules.length} module(s) VBA lus dans vbaProject.bin dont ${translatedCount} contenant du code, traduits en candidats BERKIOS à valider ; aucun événement n’est activé automatiquement.` });
      const undecodedDesigners = userFormDesignerRecovery.forms.filter(form => !binaryForms.forms.get(String(form.name).toLowerCase())?.complete);
      if (undecodedDesigners.length) diagnostics.push({ severity: 'warning', code: 'VBA_USERFORM_DESIGNER_PARTIAL_RECOVERY', message: `${undecodedDesigners.length} designer(s) UserForm non décodé(s) entièrement (${undecodedDesigners.map(form => form.name).join(', ')}). Les contrôles non vérifiés restent à reconstruire ; aucune reconstruction visuelle complète n’est revendiquée pour eux.` });
    }
  }
  // UserForms exportés (.frm) : chacun devient une interface modale.
  const userForms = [];
  const userFormEvents = [];
  for (const sourcePath of options.userFormSources || []) {
    const parsed = parseUserForm(fs.readFileSync(sourcePath, 'utf8'), path.basename(sourcePath));
    diagnostics.push(...parsed.diagnostics.map(d => ({ sourceFile: path.basename(sourcePath), ...d })));
    if (parsed.ok) {
      userForms.push(parsed);
      const formEvents = extractVbaEventActions(parsed.code);
      for (const event of formEvents) {
        const match = /^([A-Za-z_]\w*)_(Click|Change)$/i.exec(event.name);
        userFormEvents.push({ ...event, formName: parsed.name, componentName: match ? match[1].replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') : null, sourceFile: path.basename(sourcePath), action: 'userform-event-review' });
      }
    }
  }
  // Chaque feuille devient une interface ; les feuilles de données deviennent des modèles SQLite + formulaires.
  // Les UserForms stockés dans vbaProject.bin n'ont pas forcément de .frm exporté.
  // Créer leur interface permet au moins de retrouver le point d'entrée et le code-behind.
  // Les contrôles binaires restent explicitement signalés comme à reconstruire.
  const importedFormNames = new Set(userForms.map(form => String(form.name).toLowerCase()));
  for (const module of vbaExtraction.modules || []) {
    if (module.kind !== 'form' || importedFormNames.has(String(module.name).toLowerCase())) continue;
    const decodedForm = binaryForms.forms.get(String(module.name).toLowerCase());
    if (decodedForm?.parsed) {
      userForms.push(decodedForm.parsed);
      importedFormNames.add(String(module.name).toLowerCase());
      diagnostics.push({ code: 'USERFORM_BINARY_INTERFACE_DECODED', severity: decodedForm.complete ? 'info' : 'warning', module: module.name,
        message: `UserForm « ${module.name} » reconstruit depuis le designer binaire : ${decodedForm.emitted.length} contrôle(s)${decodedForm.skipped.length ? `, ${decodedForm.skipped.length} non reconstruit(s)` : ''}.` });
      continue;
    }
    const handlers = Object.fromEntries(extractProcedureBodies(module.source));
    userForms.push({
      ok: true, name: module.name, caption: module.name, width: 480, height: 320,
      controls: [], handlers, code: module.source, origin: 'vbaProject.bin',
      designerPresent: Boolean(module.designerPresent),
      diagnostics: [{ code: 'USERFORM_DESIGNER_CONTROLS_PENDING', severity: 'warning', form: module.name,
        message: `Le UserForm « ${module.name} » a été récupéré depuis vbaProject.bin et son interface BERKIOS est créée, mais les contrôles/propriétés du designer binaire ne sont pas encore décodés.` }],
    });
    importedFormNames.add(String(module.name).toLowerCase());
    diagnostics.push({ code: 'USERFORM_BINARY_INTERFACE_CREATED', severity: 'warning', module: module.name,
      message: `UserForm « ${module.name} » récupéré depuis le projet VBA et ajouté aux interfaces BERKIOS. Contrôles, positions et propriétés restent à reconstruire depuis le designer binaire.` });
  }
  // Géométrie réelle de chaque feuille (largeurs de colonnes, hauteurs de lignes) et styles lus dans le paquet :
  // chaque image, groupe, tableau et cellule est posé à sa vraie position.
  const layouts = {};
  let drawingPalette = null;
  const placements = new Map(); // nom de feuille → [{ object, rect }]
  if (packageInventory && sourceBuffer) {
    let packageEntries = new Map();
    try {
      const sheetParts = new Set((packageInventory.sheets || []).map(item => item.part).filter(Boolean));
      packageEntries = readZipEntries(sourceBuffer, name => name === 'xl/styles.xml' || name === 'xl/theme/theme1.xml' || sheetParts.has(name), { maxEntryBytes: 128 * 1024 * 1024 });
    } catch (error) { diagnostics.push({ severity: 'warning', code: 'EXCEL_LAYOUT_PARTS_UNREADABLE', message: `Styles et dimensions des feuilles illisibles (${error.message}) ; positions approximatives.` }); }
    const palette = parseThemePalette(packageEntries.get('xl/theme/theme1.xml')?.toString('utf8'));
    drawingPalette = palette;
    const styles = packageEntries.has('xl/styles.xml') ? parseStyles(packageEntries.get('xl/styles.xml').toString('utf8'), palette) : null;
    for (const inv of packageInventory.sheets || []) {
      const axes = createAxes(inv.layout);
      const sheetModel = sheets.find(item => item.name === inv.name);
      const rects = (inv.objects || []).filter(object => !object.hidden).map(object => ({ object, rect: anchorToRect(object, axes) }));
      placements.set(inv.name, rects);
      if (sheetModel && styles && packageEntries.has(inv.part)) {
        const applied = applyPackageStyles(sheetModel, packageEntries.get(inv.part).toString('utf8'), styles);
        attachPackageStyles(sheetModel, applied);
      }
      layouts[inv.name] = {
        axes, hasDrawings: rects.length > 0,
        width: Math.max(0, ...rects.map(item => item.rect.x + item.rect.width)),
        height: Math.max(0, ...rects.map(item => item.rect.y + item.rect.height)),
        // Mode auto : le contenu généré commence sous les dessins de l'en-tête (boutons, titres), jamais dessus.
        reservedTop: Math.max(0, ...rects.filter(item => item.rect.y < 240).map(item => item.rect.y + item.rect.height)),
      };
    }
  }
  const generated = generateInterfaces({ sheets, userForms, navigation: navigationMode, layouts });
  diagnostics.push(...generated.diagnostics);
  diagnostics.push({ severity: 'info', code: 'EXCEL_NAVIGATION_MODE', message: navigationMode === 'manual'
    ? 'Navigation manuelle : aucune barre latérale injectée ; chaque feuille garde sa mise en page et la navigation vient des boutons dessinés dans le classeur.'
    : 'Navigation automatique : une barre latérale BERKIOS est ajoutée à chaque interface-feuille.' });
  // Les dessins OOXML contiennent souvent les véritables commandes de navigation et boutons
  // des classeurs métier. Les conserver dans l'inventaire ne suffit pas : on matérialise ici
  // leurs libellés dans l'interface BERKIOS, sans exécuter les macros Excel associées.
  let excelMediaRegistry = {};
  if (packageInventory) {
    const interfaceBySheet = new Map(generated.sheetInterfaces
      .filter(item => item.kind !== 'userform')
      .map(item => [String(item.source).replace(/^Feuille\s+/i, '').toLowerCase(), generated.interfaces.find(iface => iface.id === item.interface)]));
    let importedDrawingLabels = 0;
    const SIDEBAR_WIDTH = 224;
    const macroContext = { sheets: new Map(), forms: new Map(), procedures: new Map() };
    for (const item of generated.sheetInterfaces) {
      if (item.kind === 'userform') macroContext.forms.set(String(item.source).replace(/^UserForm\s+/i, '').toLowerCase(), item.interface);
      else macroContext.sheets.set(String(item.source).replace(/^Feuille\s+/i, '').toLowerCase(), item.interface);
    }
    for (const mod of vbaExtraction.modules || []) for (const [name, body] of extractProcedureBodies(mod.source)) macroContext.procedures.set(name, body);
    let macroBound = 0, macroReview = 0;
    // Registre central des médias : un seul blob par empreinte SHA-256,
    // réutilisable par plusieurs widgets et interfaces du même classeur.
    excelMediaRegistry = {};
    const mediaRefByPart = new Map();
    for (const [part, bytes] of embeddedMedia.entries()) {
      const extension = String(part).split('.').pop()?.toLowerCase() || 'bin';
      const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', svg: 'image/svg+xml', webp: 'image/webp' })[extension] || 'application/octet-stream';
      const hash = crypto.createHash('sha256').update(bytes).digest('hex');
      const assetId = `excel_asset_${hash.slice(0, 20)}`;
      if (!excelMediaRegistry[assetId]) excelMediaRegistry[assetId] = { id: assetId, sha256: hash, mime, extension, sizeBytes: bytes.length, sourceParts: [], data: `data:${mime};base64,${Buffer.from(bytes).toString('base64')}` };
      excelMediaRegistry[assetId].sourceParts.push(part);
      mediaRefByPart.set(part, assetId);
    }
    for (const sourceSheet of packageInventory.sheets || []) {
      const iface = interfaceBySheet.get(String(sourceSheet.name).toLowerCase());
      if (!iface) continue;
      // Un groupe Excel est une seule commande visuelle : ne pas séparer son image
      // et son libellé en widgets indépendants qui se chevauchent.
      const objects = sourceSheet.objects || [];
      const used = new Set(iface.widgets.map(widget => widget.name));
      for (const object of objects) {
        if (object.hidden) continue;
        const label = String(object.text || '').replace(/\s+/g, ' ').trim();
        if (object.kind === 'chart' || object.kind === 'smartart') continue;
        const flattenPictures = (entry) => entry?.kind === 'picture' ? [entry] : (entry?.members || []).flatMap(flattenPictures);
        const groupedPictures = object.kind === 'group' ? flattenPictures(object) : [];
        const pictureObject = object.kind === 'picture' ? object : groupedPictures[0] || null;
        if (!label && !pictureObject) continue;
        const displayLabel = label || String(object.description || object.name || 'Image Excel');
        const stem = String(object.name || displayLabel).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'objet_excel';
        let name = stem, suffix = 2;
        while (used.has(name)) name = `${stem}_${suffix++}`;
        used.add(name);
        const placed = (placements.get(sourceSheet.name) || []).find(item => item.object === object)?.rect;
        const fallback = createAxes(null);
        const rect = placed || anchorToRect(object, fallback);
        const offsetX = navigationMode === 'manual' ? 0 : SIDEBAR_WIDTH;
        const x = Math.round((rect.x + offsetX) * 100) / 100, y = rect.y, width = rect.width, height = rect.height;
        // Cible du bouton : libellé = nom de feuille, sinon macro liée (corps VBA lu statiquement, ou nom de procédure).
        const labelTarget = (sheets.find(sheet => sheet.name.toLowerCase() === label.toLowerCase()) && generated.sheetInterfaces.find(item => item.source.toLowerCase() === `feuille ${label.toLowerCase()}`));
        // Une macro de groupe est portée par ses membres (image / zone de texte) : on prend la première trouvée.
        const findMacro = (entry) => entry?.macro || (entry?.members || []).map(findMacro).find(Boolean) || null;
        const macroRef = findMacro(object);
        const macroResolution = macroRef ? resolveMacroTarget(macroRef, macroContext) : null;
        const guardedMacro = Boolean(macroResolution?.guarded);
        let target = labelTarget && !guardedMacro ? { interface: labelTarget.interface } : (macroResolution?.target && macroResolution.status !== 'needs_review' && macroResolution.status !== 'none' ? { interface: macroResolution.target.id } : null);
        const mediaPart = pictureObject?.media || null;
        const assetId = mediaPart ? mediaRefByPart.get(mediaPart) || null : null;
        const asset = assetId ? excelMediaRegistry[assetId] : null;
        const makeCompositeChild = (entry, parentBox = null, order = 0) => {
          const transform = entry.localTransform || {};
          const groupSpace = parentBox?.groupTransform || null;
          const scaleX = groupSpace?.childCx ? (parentBox.width / groupSpace.childCx) : 1 / 9525;
          const scaleY = groupSpace?.childCy ? (parentBox.height / groupSpace.childCy) : 1 / 9525;
          const childX = groupSpace ? ((Number(transform.x) - Number(groupSpace.childX || 0)) * scaleX) : Number(transform.x || 0) / 9525;
          const childY = groupSpace ? ((Number(transform.y) - Number(groupSpace.childY || 0)) * scaleY) : Number(transform.y || 0) / 9525;
          const childW = Number(transform.cx || 0) * scaleX;
          const childH = Number(transform.cy || 0) * scaleY;
          const childMedia = entry.media || null;
          const childAssetId = childMedia ? mediaRefByPart.get(childMedia) || null : null;
          const childAsset = childAssetId ? excelMediaRegistry[childAssetId] : null;
          const child = {
            kind: entry.kind, name: entry.name || null, text: String(entry.text || entry.description || '').trim(),
            x: childX, y: childY, width: childW, height: childH,
            zOrder: Number(entry.zOrder ?? order), rotation: Number(transform.rotation || 0),
            flipH: Boolean(transform.flipH), flipV: Boolean(transform.flipV),
            mediaPart: childMedia, assetId: childAssetId, imageData: childAsset?.data || null,
            macro: entry.macro || null, preset: entry.preset || null,
            ...(entry.textStyle ? { textStyle: textStyleToWidgetStyle(entry.textStyle, drawingPalette) } : {}),
          };
          if (entry.kind === 'group') {
            const groupBox = { width: childW, height: childH, groupTransform: entry.groupTransform };
            child.children = (entry.members || []).map((member, index) => makeCompositeChild(member, groupBox, index)).sort((a, b) => a.zOrder - b.zOrder);
          }
          return child;
        };
        const excelComposite = object.kind === 'group'
          ? (object.members || []).map((member, index) => makeCompositeChild(member, { width, height, groupTransform: object.groupTransform }, index)).sort((a, b) => a.zOrder - b.zOrder)
          : null;
        const widget = { id: `${iface.id}__${name}`, type: object.kind === 'group' || macroRef || object.kind === 'picture' ? 'button' : 'label', name, text: displayLabel.slice(0, 160), x, y, width, height, visible: true, locked: false, style: object.kind === 'group' || object.macro || pictureObject ? { background: 'transparent', color: '#1e293b', radius: 0, align: 'center' } : { color: '#1e293b', ...textStyleToWidgetStyle(object.textStyle, drawingPalette) }, excelDrawing: { kind: object.kind, name: object.name || null, macro: macroRef || null, drawing: object.drawing || null, mediaPart, assetId, imageData: asset?.data || null, groupName: object.kind === 'group' ? object.name || null : object.group || null, zOrder: Number(object.zOrder || 0), rotation: Number(object.localTransform?.rotation || 0), flipH: Boolean(object.localTransform?.flipH), flipV: Boolean(object.localTransform?.flipV), composite: excelComposite, sourceAnchor: { type: object.anchorType || null, from: object.from || null, to: object.to || null, position: object.position || null, extent: object.extent || null } } };
        if (macroResolution) widget.excelDrawing.macroBinding = { procedure: macroResolution.procedure, status: labelTarget && !guardedMacro ? 'resolved' : macroResolution.status, via: labelTarget && !guardedMacro ? 'label' : macroResolution.via, ...(macroResolution.target ? { target: macroResolution.target } : {}), ...(macroResolution.guarded ? { guarded: true } : {}) };
        if (target && target.interface === iface.id) target = null; // un bouton ne renvoie pas vers sa propre page
        if (target) { widget.buttonAction = { type: 'open-interface', targetInterfaceId: target.interface }; macroBound++; }
        else if (macroRef) macroReview++;
        iface.widgets.push(widget);
        importedDrawingLabels++;
      }
      if (iface.widgets.length) {
        iface.canvas.height = Math.max(iface.canvas.height || 800, ...iface.widgets.map(widget => widget.y + widget.height + 32));
        iface.canvas.width = Math.max(iface.canvas.width || 1280, ...iface.widgets.map(widget => widget.x + widget.width + 32));
      }
    }
    if (macroBound || macroReview) diagnostics.push({ severity: 'info', code: 'EXCEL_DRAWING_MACROS_LINKED', message: `${macroBound} bouton(s) de dessin relié(s) à une interface (navigation) ; ${macroReview} macro(s) conservée(s) sans action (à valider : ni exécutées, ni devinées).` });
    if (importedDrawingLabels) diagnostics.push({ severity: 'info', code: 'EXCEL_DRAWING_LABELS_IMPORTED', message: `${importedDrawingLabels} libellé(s) de formes et groupes de dessin ajoutés aux interfaces BERKIOS. Les macros associées restent désactivées et à valider.` });
  }
  // SheetJS preserves the binary VBA project for round-tripping but does not parse VBA source.
  if (wb.vbaraw && !vbaExtraction.ok) diagnostics.push({ code: 'VBA_BINARY_PRESENT', message: vbaExtraction.attempted ? 'Classeur avec projet VBA détecté, mais ses modules n’ont pas pu être extraits (voir les diagnostics VBA_*). Le binaire VBA est conservé dans le classeur d’origine ; fournissez les modules exportés avec --vba.' : 'Classeur avec projet VBA détecté. Le binaire VBA est conservé comme source à analyser ; l’extraction automatique des modules n’est disponible que pour .xlsm/.xlsx (non effectuée ici) : exportez les modules et fournissez-les avec --vba.' });
  const startupAnalysis = detectWorkbookStartup(vbaExtraction.modules || [], userForms);
  if (startupAnalysis.detected && startupAnalysis.target?.kind === 'userform') {
    const targetName = String(startupAnalysis.target.name).toLowerCase();
    const startupInterface = generated.interfaces.find(item => String(item.id).toLowerCase() === `if_${targetName.replace(/[^a-z0-9_]+/g, '_')}`)
      || generated.interfaces.find(item => String(item.source || '').toLowerCase() === `userform ${targetName}`)
      || generated.interfaces.find(item => String(item.label || '').toLowerCase() === targetName);
    if (startupInterface) generated.mainInterfaceId = startupInterface.id;
    else diagnostics.push({ severity: 'warning', code: 'EXCEL_STARTUP_INTERFACE_NOT_MATERIALIZED', message: `Le démarrage VBA ouvre « ${startupAnalysis.target.name} », mais l'interface correspondante n'a pas été trouvée parmi les interfaces générées.` });
  } else if (startupAnalysis.detected && startupAnalysis.target?.kind === 'worksheet') {
    const sheetInterface = generated.sheetInterfaces.find(item => String(item.source || '').replace(/^Feuille\s+/i, '').toLowerCase() === startupAnalysis.target.name.toLowerCase());
    if (sheetInterface) generated.mainInterfaceId = sheetInterface.interface;
  }
  if (vbaExtraction.attempted) diagnostics.push({ severity: 'info', code: 'EXCEL_WORKBOOK_STARTUP_ANALYZED', message: startupAnalysis.detected
    ? `Entrée de démarrage détectée (${startupAnalysis.entryPoint}) : ${startupAnalysis.target.kind} « ${startupAnalysis.target.name} ». Interface initiale proposée, à valider.`
    : 'Les événements de démarrage ont été analysés statiquement ; aucune interface de lancement certaine n’a été identifiée.' });
  const now = new Date().toISOString();
  const mainInterface = generated.interfaces.find(i => i.id === generated.mainInterfaceId) || generated.interfaces[0];
  // Archive d'origine : garantit qu'aucun élément non encore reproduit (VBA, ActiveX, graphiques…) n'est perdu.
  const original = { fileName: path.basename(inputPath), sizeBytes: sourceBuffer?.length ?? null, sha256: sourceBuffer ? crypto.createHash('sha256').update(sourceBuffer).digest('hex') : null, storage: 'none' };
  const pending = Object.entries(coverage).filter(([, v]) => v.status === 'inventoried').map(([key]) => key);
  // Le classeur d'origine est la source d'exécution RunApp : toujours conservé (intégré si <= limite, sinon fichier annexe).
  const embedLimit = options.maxEmbeddedOriginalBytes ?? 64 * 1024 * 1024;
  let preserveMode = options.preserveOriginal ?? 'auto';
  if (runtimeMode && (preserveMode === 'auto' || preserveMode === 'none')) preserveMode = sourceBuffer && sourceBuffer.length > embedLimit ? 'sidecar' : 'embed';
  const wantsCopy = Boolean(sourceBuffer) && (preserveMode === 'sidecar' || preserveMode === 'embed');
  const project = {
    schemaVersion: '1.3',
    mode: 'standalone',
    name: options.name || path.basename(inputPath, ext),
    description: 'Application générée par BERKIOS Excel Engine : une interface par feuille, un modèle de données par tableau. Vérifier les diagnostics avant production.',
    author: 'BERKIOS GRAPHIC Excel Engine',
    appVersion: '1.0.0', primaryLanguage: 'fr', codeLanguage: 'fr', availableLanguages: ['fr'], edition: 'free',
    targets: ['web', 'windows'],
    excelImport: { sourceFile: path.basename(inputPath), sourceFormat: ext, compatibility: 'Excel 2013+ / Microsoft 365', navigationMode, calculationMode: wb.Workbook?.CalcPr?.calcMode || 'auto', date1904: Boolean(wb.Workbook?.WBProps?.date1904), sheetNames: wb.SheetNames, ...(vbaSummary ? { vbaProject: vbaSummary } : {}), ...(vbaExtraction.attempted ? { startupAnalysis } : {}), original,
      propertiesPreserved: ['cell-values','formulas','number-formats','basic-cell-styles','hyperlinks','comments','merged-cells','hidden-sheets','row-heights','column-widths','auto-filters','defined-names', ...(externalWorkbooks.length ? ['external-links'] : []), ...(packageInventory ? ['ooxml-inventory'] : [])] },
    ...(packageInventory ? { excelPackage: { inventory: packageInventory, coverage } } : {}),
    excelWorkbook: { sheets, definedNames, ...(externalWorkbooks.length ? { externalWorkbooks } : {}) },
    // Représentation tabulaire indépendante de l'interface : le Studio peut afficher/éditer les lignes sans relire le classeur source.
    excelTables: sheets.map(sheet => {
      const addresses = Object.keys(sheet.cells);
      const maxCol = addresses.reduce((m, a) => Math.max(m, colIndex(a)), 0);
      const maxRow = addresses.reduce((m, a) => Math.max(m, rowIndex(a)), 0);
      const columns = Array.from({ length: maxCol }, (_, i) => ({ key: `col${i + 1}`, label: colName(i + 1) }));
      const rows = [];
      for (let row = 1; row <= Math.min(maxRow, 10000); row++) { const values = {}; for (let col = 1; col <= maxCol; col++) { const address = `${colName(col)}${row}`; const cell = sheet.cells[address]; if (cell) values[`col${col}`] = cell.value && typeof cell.value === 'object' && 'calculatedValue' in cell.value ? cell.value.calculatedValue : cell.value && typeof cell.value === 'object' && 'value' in cell.value ? cell.value.value : cell.value; } rows.push({ row, values }); }
      return { name: sheet.name, sourceRange: sheet.range, columns, rows, editable: true };
    }),
    excelTranslation: {
      formulaDialect: runtimeMode ? 'excel-native' : 'berkios-initial', formulaSupport, vbaPipeline: { version: 2, target: runtimeMode ? 'berkios-excel-runtime' : 'legacy-berkios-code', compilerValidation: runtimeMode ? 'runtime' : 'pending', macros: macros.map(m => ({ sourceFile: m.sourceFile, status: m.pipeline?.status ?? 'not-translated', procedureCount: m.procedures?.length ?? 0, eventCount: m.events?.length ?? 0, diagnostics: m.pipeline?.diagnostics?.length ?? 0 })) }, macros, diagnostics, requiresReview: diagnostics.length > 0,
      ...(externalWorkbooks.length || externalLinks.unresolved.length ? { externalLinks } : {}),
      sheetInterfaces: generated.sheetInterfaces, kpiMappings: generated.kpiMappings, assumptions: generated.assumptions, navigation: generated.navigation,
    },
    canvas: mainInterface.canvas,
    widgets: mainInterface.widgets,
    layout: { mode: 'absolute' },
    interfaces: generated.interfaces,
    activeInterfaceId: mainInterface.id,
    mainInterfaceId: mainInterface.id,
    dataModels: generated.dataModels,
    ...(generated.dataRelations.length ? { dataRelations: generated.dataRelations } : {}),
    createdAt: now, updatedAt: now,
    procedures,
    events: [...translatedEvents, ...userFormEvents].map((event, index) => ({ id: `excel-vba-event-${index + 1}`, name: event.name, trigger: event.trigger || event.type, ...(componentNameOf(event) ? { componentName: componentNameOf(event) } : {}), ...(event.formName ? { formName: event.formName } : {}), status: runtimeMode ? 'runtime-bound' : 'needs_review', actions: runtimeMode ? [] : (event.actions || []), sourceFile: event.sourceFile, sourceLine: event.sourceLine, diagnostics: event.actionDiagnostics || event.diagnostics || [], note: runtimeMode ? 'Événement conservé comme point d’entrée VBA original ; exécution déléguée à Berkios RunApp.' : (event.actions?.length ? 'Actions simples extraites statiquement; vérifier puis activer explicitement.' : 'Événement détecté, mais aucune action sûre n’a pu être extraite; compléter manuellement avant activation.') }))
  };
  // Bibliothèque de ressources Excel partagée par toutes les interfaces du projet.
  if (Object.keys(excelMediaRegistry || {}).length) project.excelMediaRegistry = excelMediaRegistry;
  // Relie chaque événement de contrôle (Bouton_Click, Zone_Change) au composant BERKIOS généré ; l'activation reste explicite.
  const eventLinks = linkExcelEventsToComponents(project, generated.interfaces);
  diagnostics.push(...eventLinks.diagnostics);
  if (eventLinks.resolved + eventLinks.unresolved + eventLinks.ambiguous > 0) {
    if (eventLinks.diagnostics.length) project.excelTranslation.requiresReview = true;
    project.excelTranslation.eventLinks = { resolved: eventLinks.resolved, unresolved: eventLinks.unresolved, ambiguous: eventLinks.ambiguous };
  }
  // Par défaut, les macros restent du VBA original et sont appelées par RunApp.
  // La traduction historique n'est accessible que par le mode explicitement demandé.
  if (runtimeMode && (project.excelTranslation.macros || []).some(m => typeof m.source === 'string')) {
    const bound = bindRuntimeMacros(project);
    project.excelTranslation.vbaExecution = 'berkios-excel-runtime';
    project.excelTranslation.vbaBindings = bound;
    if (bound.diagnostics.length) project.excelTranslation.requiresReview = true;
    diagnostics.push({ severity: bound.diagnostics.length ? 'warning' : 'info', code: 'EXCEL_VBA_BOUND_TO_RUNAPP_RUNTIME',
      message: `${bound.modules} module(s) VBA et ${bound.procedures} procédure(s) conservés sans traduction ; ${bound.bindings} liaison(s) de composants vers le runtime.` });
  } else if (false && (project.excelTranslation.macros || []).some(m => typeof m.source === 'string')) {
    const bound = bindVbaMacros(project);
    diagnostics.push({ severity: bound.summary.incomplete.length || bound.summary.unbound ? 'warning' : 'info', code: 'EXCEL_VBA_TRANSLATED_TO_COMPONENT_CODE', message: `${bound.summary.procedures} procédure(s) VBA traduite(s) en BERKIOS CODE (${bound.summary.complete} complète(s)) ; ${bound.summary.bindings} liaison(s) à des composants/interfaces.` });
  }
  const outputPath = options.output || inputPath.replace(/\.(xlsx|xlsm|xls)$/i, '.berkios.json');
  if (wantsCopy) {
    if (preserveMode === 'embed') {
      if (sourceBuffer.length <= (options.maxEmbeddedOriginalBytes ?? 64 * 1024 * 1024)) { original.storage = 'embedded-base64'; original.contentBase64 = sourceBuffer.toString('base64'); }
      else diagnostics.push({ severity: 'warning', code: 'ORIGINAL_TOO_LARGE_TO_EMBED', message: `Classeur d’origine trop volumineux pour être intégré au projet (${sourceBuffer.length} octets) ; utilisez le mode « sidecar ».` });
    } else if (options.write !== false) {
      const sidecar = `${outputPath.replace(/\.berkios\.json$/i, '')}.source${ext}`;
      fs.copyFileSync(inputPath, sidecar);
      original.storage = 'sidecar'; original.sidecarFile = path.basename(sidecar);
    }
    original.reason = 'Source d’exécution RunApp (VBA, macros et formules exécutés tels quels).';
  }
  if (options.write !== false) fs.writeFileSync(outputPath, JSON.stringify(project, null, 2) + '\n', 'utf8');
  return { outputPath, project, summary: { interfaces: generated.interfaces.length, models: generated.dataModels.length, sheets: sheets.length, cells: sheets.reduce((n,s)=>n+Object.keys(s.cells).length,0), formulas: sheets.reduce((n,s)=>n+Object.values(s.cells).filter(c=>c.value && typeof c.value==='object' && c.value.formula).length,0), diagnostics: diagnostics.length } };
}
