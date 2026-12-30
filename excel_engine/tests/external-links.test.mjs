import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeZip, externalLinkParts } from './fixtures/zip-writer.mjs';
import { readZipEntries } from '../src/zip-reader.mjs';
import { parseExternalLinkEntries, readExternalLinks, externalFileName, findExternalWorkbook, snapshotSheets } from '../src/external-links.mjs';
import { parseFormula } from '../src/formula-parser.mjs';
import { recalculateWorkbook, evaluateFormulaDetailed, formulaCapabilities } from '../src/formula-runtime.mjs';
import { translateFormula } from '../src/formula-translator.mjs';
import { loadBerkiosProject, readCell, writeCell, saveBerkiosProject, listExternalLinks, updateExternalLink, updateExternalLinkFromProject } from '../src/standalone-runtime.mjs';
import { convertWorkbook } from '../src/converter.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-links-'));
const cell = (r, v, t) => `<cell r="${r}"${t ? ` t="${t}"` : ''}><v>${v}</v></cell>`;
const entriesOf = parts => readZipEntries(writeZip(parts));

/* ------------------------------------------------------------------ analyseur */
test('les références de classeur externe sont analysées sous toutes leurs formes', () => {
  const ref = f => parseFormula(f);
  assert.deepEqual({ ...ref('=[1]Feuil1!B2') }, { t: 'ref', sheet: 'Feuil1', book: '1', kind: 'cell', c1: 2, c2: 2, r1: 2, r2: 2 });
  assert.equal(ref("='[2]Ma feuille'!$C$4").book, '2');
  assert.equal(ref("='[2]Ma feuille'!$C$4").sheet, 'Ma feuille');
  assert.equal(ref("='C:\\Données\\[Budget 2026.xlsx]Détail'!A1").book, 'Budget 2026.xlsx');
  assert.equal(ref('=[Budget.xlsx]Data!A:A').kind, 'col');
  assert.equal(ref('=SUM([1]Data!A1:B3)').args[0].kind, 'range');
  assert.equal(ref('=[1]Data!A1:B3').book, '1');
  assert.equal(ref('=Data!A1').book, null);
  assert.equal(ref('=[0]Data!A1').book, null, '[0] désigne le classeur courant');
  assert.equal(ref('=[1]!MonNom').book, '1');
  assert.throws(() => parseFormula('=Table1[Col]'), /inattendu/);
});

/* ------------------------------------------------------------------ lecture du fichier */
test('lit le cache des liens externes dans l’ordre de <externalReferences>, pas dans l’ordre des fichiers', () => {
  const parts = externalLinkParts([
    { target: 'file:///C:\\Données\\Budget%202026.xlsx', sheets: [{ name: 'Data', cells: cell('A1', 10) + cell('B1', 'Bonjour &amp; merci', 'str') + cell('C1', 1, 'b') + cell('D1', '#N/A', 'e') + '<cell r="E1"/>' }, { name: 'Vide', cells: null, refreshError: true }] },
    { target: 'Stock.xlsx', sheets: [{ name: 'S1', cells: cell('A1', 5) }] },
  ]);
  // On inverse l'ordre dans workbook.xml : le [1] est la première entrée citée, quel que soit le numéro du fichier externalLinkN.xml.
  parts['xl/workbook.xml'] = parts['xl/workbook.xml'].replace(/<externalReferences>.*<\/externalReferences>/, '<externalReferences><externalReference r:id="rId12"/><externalReference r:id="rId11"/></externalReferences>');
  const { workbooks, diagnostics } = parseExternalLinkEntries(entriesOf(parts));
  assert.deepEqual(diagnostics, []);
  assert.equal(workbooks.length, 2);
  assert.equal(workbooks[0].index, 1);
  assert.equal(workbooks[0].fileName, 'Stock.xlsx', 'le [1] est la première entrée de <externalReferences> (rId12 → externalLink2)');
  assert.equal(workbooks[1].fileName, 'Budget 2026.xlsx');
  assert.equal(workbooks[1].target, 'file:///C:\\Données\\Budget%202026.xlsx');
  const data = workbooks[1].sheets[0].cells;
  assert.deepEqual(data.A1, { value: 10, type: 'n' });
  assert.deepEqual(data.B1, { value: 'Bonjour & merci', type: 's' });
  assert.deepEqual(data.C1, { value: true, type: 'b' });
  assert.deepEqual(data.D1, { value: '#N/A', type: 'e' });
  assert.equal(data.E1, undefined, 'une cellule vide du cache reste vide');
  assert.deepEqual(workbooks[1].refreshErrorSheets, ['Vide']);
  assert.equal(workbooks[1].source, 'excel-cache');
});

test('les liens DDE/OLE sont ignorés avec un diagnostic, jamais interprétés', () => {
  const { workbooks, diagnostics } = parseExternalLinkEntries(entriesOf(externalLinkParts([{ target: 'x', sheets: [{ name: 'S', cells: null }] }], { kind: 'dde' })));
  assert.equal(workbooks.length, 0);
  assert.equal(diagnostics[0].code, 'EXTERNAL_LINK_KIND_UNSUPPORTED');
});

test('readExternalLinks lit un .xlsx réel ; .xls et archives invalides sont signalés', () => {
  const dir = tmp();
  const file = path.join(dir, 'classeur.xlsx');
  fs.writeFileSync(file, writeZip(externalLinkParts([{ target: 'Budget.xlsx', sheets: [{ name: 'Data', cells: cell('A1', 3) }] }])));
  assert.equal(readExternalLinks(file).workbooks[0].fileName, 'Budget.xlsx');
  assert.equal(readExternalLinks(path.join(dir, 'ancien.xls')).diagnostics[0].code, 'EXTERNAL_LINK_XLS_NOT_READ');
  fs.writeFileSync(path.join(dir, 'faux.xlsx'), 'ceci n’est pas un zip');
  assert.throws(() => readExternalLinks(path.join(dir, 'faux.xlsx')), /ZIP invalide/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('nom de fichier et résolution par index, nom, chemin', () => {
  assert.equal(externalFileName('file:///C:/Mes%20docs/Budget.xlsx'), 'Budget.xlsx');
  assert.equal(externalFileName('\\\\serveur\\partage\\Stock.xlsx'), 'Stock.xlsx');
  assert.equal(externalFileName('https://exemple.org/x/Plan.xlsx?v=2'), 'Plan.xlsx');
  const list = [{ index: 1, fileName: 'Budget.xlsx' }, { index: 2, fileName: 'Stock.xlsx' }];
  assert.equal(findExternalWorkbook(list, '2').fileName, 'Stock.xlsx');
  assert.equal(findExternalWorkbook(list, 'budget.XLSX').index, 1);
  assert.equal(findExternalWorkbook(list, 'C:\\x\\Budget.xlsx').index, 1);
  assert.equal(findExternalWorkbook(list, '9'), undefined);
});

/* ------------------------------------------------------------------ moteur de calcul */
const external = (sheets, extra = {}) => ({ index: 1, id: 'external_1', fileName: 'Budget.xlsx', source: 'excel-cache', sheetNames: Object.keys(sheets), sheets: Object.entries(sheets).map(([name, cells]) => ({ name, cells: Object.fromEntries(Object.entries(cells).map(([a, v]) => [a, typeof v === 'object' ? v : { value: v, type: typeof v === 'number' ? 'n' : 's' }])) })), ...extra });
const formula = (f, value = null) => ({ type: 'n', value: { value, formula: f } });
const calc = (cells, externals, sheetName = 'Synthese') => { const sheets = [{ name: sheetName, cells }]; const diagnostics = recalculateWorkbook(sheets, { externalWorkbooks: externals }); return { sheets, diagnostics, get: a => sheets[0].cells[a].value }; };

test('une formule lit les valeurs du classeur lié, cellule, plage, colonne entière, texte, booléen', () => {
  const ext = [external({ Data: { A1: 10, A2: 20, A3: 30, B1: 'x', B2: { value: true, type: 'b' }, 'C1': { value: '#N/A', type: 'e' } }, 'Ma feuille': { A1: 7 } })];
  const r = calc({
    A1: formula('=[1]Data!A2*2'), A2: formula('=SUM([1]Data!A1:A3)'), A3: formula('=SUM([1]Data!A:A)'),
    A4: formula("='[1]Ma feuille'!A1+1"), A5: formula('=[Budget.xlsx]Data!B1&"!"'), A6: formula('=[1]Data!B2'),
    A7: formula('=[1]Data!C1'), A8: formula('=[1]Data!Z9+1'), A9: formula('=[1]DATA!a1'),
  }, ext);
  const v = a => r.get(a).calculatedValue;
  assert.equal(v('A1'), 40); assert.equal(v('A2'), 60); assert.equal(v('A3'), 60);
  assert.equal(v('A4'), 8); assert.equal(v('A5'), 'x!'); assert.equal(v('A6'), true);
  assert.equal(v('A7'), '#N/A'); assert.equal(r.get('A7').calculationError, '#N/A');
  assert.equal(v('A8'), 1, 'cellule absente du classeur lié = vide');
  assert.equal(v('A9'), 10, 'noms de feuille insensibles à la casse');
  assert.deepEqual(r.diagnostics, []);
  assert.ok(Object.values(r.sheets[0].cells).every(c => c.value.calculationStatus === 'calculated'));
});

test('une feuille locale du même nom que la feuille externe ne se confond pas avec elle (et ne crée pas de circularité)', () => {
  const ext = [external({ Synthese: { A1: 100 } })];
  const r = calc({ A1: formula('=[1]Synthese!A1+1'), A2: formula('=A1*2') }, ext);
  assert.equal(r.get('A1').calculatedValue, 101);
  assert.equal(r.get('A2').calculatedValue, 202);
  assert.deepEqual(r.diagnostics, []);
});

test('classeur ou feuille liée absent : needs_review explicite, les dépendants gardent la valeur Excel', () => {
  const r = calc({
    A1: formula('=[2]Data!A1', 55), A2: formula('=A1+1'),
    A3: formula('=[1]Inconnue!A1', 9), A4: formula('=[1]!MonNom', 4),
  }, [external({ Data: { A1: 1 } })]);
  assert.equal(r.get('A1').calculationStatus, 'needs_review');
  assert.equal(r.get('A1').calculationDiagnostic.reason, 'external-workbook-missing');
  assert.match(r.get('A1').calculationDiagnostic.message, /\[2\]/);
  assert.equal(r.get('A3').calculationDiagnostic.reason, 'external-sheet-missing');
  assert.equal(r.get('A4').calculationDiagnostic.reason, 'external-name');
  assert.equal(r.get('A2').calculatedValue, 56, 'dépendance vers une cellule non calculable : valeur Excel importée');
  assert.deepEqual(r.diagnostics.map(d => d.cell).sort(), ['A1', 'A3', 'A4']);
});

test('sans classeur lié du tout, rien ne plante et aucune valeur n’est inventée', () => {
  const r = calc({ A1: formula('=[1]Data!A1', 12) }, undefined);
  assert.equal(r.get('A1').calculationStatus, 'needs_review');
  assert.equal(evaluateFormulaDetailed('=[1]Data!A1', [{ name: 'S', cells: {} }]).unsupported.reason, 'external-workbook-missing');
});

test('mettre à jour le classeur lié change le résultat ; evaluateFormulaDetailed reçoit les liens', () => {
  const ext = [external({ Data: { A1: 1 } })];
  assert.equal(evaluateFormulaDetailed('=[1]Data!A1+1', [{ name: 'S', cells: {} }], { externalWorkbooks: ext }).value, 2);
  ext[0].sheets[0].cells.A1.value = 41;
  assert.equal(evaluateFormulaDetailed('=[1]Data!A1+1', [{ name: 'S', cells: {} }], { externalWorkbooks: ext }).value, 42);
});

test('les capacités annoncent les classeurs liés sans prétendre plus', () => {
  const caps = formulaCapabilities();
  assert.ok(caps.references.some(r => /classeur lié/.test(r)));
  assert.ok(!caps.limits.includes('pas de classeurs liés'));
  assert.ok(caps.limits.some(l => /classeurs liés/.test(l) && /sans noms définis/.test(l)));
});

/* ------------------------------------------------------------------ traducteur */
test('le traducteur reconnaît les références externes et signale toujours les références structurées', () => {
  const t = translateFormula("=SUM('[2]Données'!B1:B9)+[1]Data!A1");
  assert.equal(t.status, 'translated'); assert.equal(t.executable, true);
  assert.deepEqual(t.externalWorkbooks.sort(), ['1', '2']);
  assert.deepEqual(t.diagnostics, []);
  const s = translateFormula('=Table1[Col]');
  assert.equal(s.status, 'needs_review'); assert.equal(s.executable, false);
  assert.ok(s.diagnostics.some(d => d.code === 'FORMULA_SPECIAL_REFERENCE'));
  assert.equal(translateFormula('=A1+1').externalWorkbooks, undefined);
});

/* ------------------------------------------------------------------ runtime autonome */
function projectFile(dir, name, sheets, externalWorkbooks) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify({ name, schemaVersion: '1.3', excelWorkbook: { sheets, ...(externalWorkbooks ? { externalWorkbooks } : {}) }, excelTables: [] }));
  return file;
}
test('runtime autonome : lecture du cache, mise à jour des liens, sauvegarde, réouverture', () => {
  const dir = tmp();
  const file = projectFile(dir, 'synthese.berkios.json', [{ name: 'Synthese', cells: { A1: { value: 5 }, B1: formula('=[1]Data!A1+A1') } }], [external({ Data: { A1: 100 } })]);
  const app = loadBerkiosProject(file);
  assert.equal(readCell(app, 'Synthese', 'B1'), 105);
  assert.deepEqual(listExternalLinks(app).map(l => [l.fileName, l.source, l.sheets]), [['Budget.xlsx', 'excel-cache', ['Data']]]);
  writeCell(app, 'Synthese', 'A1', 6);
  assert.equal(readCell(app, 'Synthese', 'B1'), 106, 'écrire une cellule locale recalcule avec les valeurs liées');
  assert.deepEqual(updateExternalLink(app, 'Budget.xlsx', { Data: { A1: 200 } }), []);
  assert.equal(readCell(app, 'Synthese', 'B1'), 206);
  assert.equal(listExternalLinks(app)[0].source, 'manual');
  assert.ok(listExternalLinks(app)[0].updatedAt);
  assert.throws(() => updateExternalLink(app, 'Inconnu.xlsx', {}), /Liens connus : Budget\.xlsx/);
  saveBerkiosProject(app);
  assert.equal(readCell(loadBerkiosProject(file), 'Synthese', 'B1'), 206, 'les valeurs liées survivent à la sauvegarde');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('runtime autonome : deux projets se lisent mutuellement, sans Excel ni chemin d’origine', () => {
  const dir = tmp();
  // Le projet « budget » calcule un total ; le projet « synthèse » le lit via un lien dont la cible d'origine n'existe plus.
  const budget = projectFile(dir, 'budget.berkios.json', [{ name: 'Data', cells: { A1: { value: 10 }, A2: { value: 15 }, A3: formula('=SUM(A1:A2)') } }]);
  const synthese = projectFile(dir, 'synthese.berkios.json',
    [{ name: 'Synthese', cells: { A1: formula('=[1]Data!A3*2', 999) } }],
    [{ ...external({ Data: { A3: 1 } }), target: 'file:///Z:\\disparu\\Budget.xlsx' }]);
  const app = loadBerkiosProject(synthese, { linkedProjects: { 'Budget.xlsx': budget } });
  assert.equal(readCell(app, 'Synthese', 'A1'), 50, 'valeur CALCULÉE du projet lié (25), pas le cache ni le chemin d’origine');
  assert.equal(listExternalLinks(app)[0].source, 'linked-project');
  assert.equal(listExternalLinks(app)[0].linkedFile, 'budget.berkios.json');
  // Mise à jour depuis un projet déjà chargé en mémoire.
  const other = loadBerkiosProject(budget);
  writeCell(other, 'Data', 'A1', 20);
  updateExternalLinkFromProject(app, 1, other);
  assert.equal(readCell(app, 'Synthese', 'A1'), 70);
  assert.throws(() => updateExternalLinkFromProject(app, 1, { name: 'vide' }), /classeur converti/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('snapshotSheets conserve la valeur calculée, ignore les cellules vides', () => {
  const [s] = snapshotSheets([{ name: 'D', cells: { A1: { value: 3 }, A2: { value: { value: 1, formula: '=A1', calculatedValue: 9, calculationStatus: 'calculated' } }, A3: { value: '' }, A4: { value: '#REF!' }, A5: { value: 'txt' } } }]);
  assert.deepEqual(s.cells, { A1: { value: 3, type: 'n' }, A2: { value: 9, type: 'n' }, A4: { value: '#REF!', type: 'e' }, A5: { value: 'txt', type: 's' } });
});

/* ------------------------------------------------------------------ import complet (bibliothèque xlsx injectée) */
// Faux SheetJS : reproduit la forme documentée de wb.Sheets / cell.f. Il ne remplace PAS un essai avec un vrai classeur Excel.
function fakeXlsx(workbooks) {
  return {
    readFile: file => { const wb = workbooks[path.basename(file)]; if (!wb) throw new Error(`classeur inattendu : ${file}`); return wb; },
    utils: { encode_range: () => 'A1:A1' },
  };
}
const sheetJs = cells => ({ SheetNames: ['Synthese'], Sheets: { Synthese: { '!ref': 'A1:B3', ...cells } }, Workbook: { Sheets: [{ name: 'Synthese', Hidden: 0 }] } });

test('import : cache Excel utilisé, puis classeur lié fourni à l’import (valeurs plus récentes), bilan et diagnostics', () => {
  const dir = tmp();
  const main = path.join(dir, 'synthese.xlsx');
  fs.writeFileSync(main, writeZip(externalLinkParts([{ target: 'file:///C:\\Données\\Budget.xlsx', sheets: [{ name: 'Data', cells: cell('B2', 10) }] }, { target: 'Absent.xlsx', sheets: [{ name: 'X', cells: cell('A1', 1) }] }])));
  const linkedFile = path.join(dir, 'Budget.xlsx');
  const stray = path.join(dir, 'Autre.xlsx');
  const lib = fakeXlsx({
    'synthese.xlsx': sheetJs({ A1: { t: 's', v: 'Total' }, B1: { t: 'n', v: 20, f: '[1]Data!B2*2' }, B2: { t: 'n', v: 1, f: '[2]X!A1' }, B3: { t: 'n', v: 7, f: '[3]Nulle!A1' } }),
    'Budget.xlsx': { SheetNames: ['Data'], Sheets: { Data: { '!ref': 'A1:B2', B2: { t: 'n', v: 50 } } } },
    'Autre.xlsx': { SheetNames: ['Z'], Sheets: { Z: { '!ref': 'A1:A1', A1: { t: 'n', v: 1 } } } },
  });
  // 1) cache seul
  const cached = convertWorkbook(main, { xlsx: lib, write: false });
  const b1 = cached.project.excelWorkbook.sheets[0].cells.B1.value;
  assert.equal(b1.calculatedValue, 20, 'cache : 10 × 2');
  assert.equal(cached.project.excelWorkbook.externalWorkbooks.length, 2);
  const codes = cached.project.excelTranslation.runtimeDiagnostics ?? cached.project.excelTranslation.diagnostics.map(d => d.code);
  assert.ok(cached.project.excelTranslation.diagnostics.some(d => d.code === 'EXTERNAL_LINK_CACHED' && /Budget\.xlsx/.test(d.message)));
  assert.ok(cached.project.excelTranslation.diagnostics.some(d => d.code === 'EXTERNAL_LINK_UNRESOLVED' && /\[3\]/.test(d.message)));
  assert.ok(codes.length > 0);
  assert.equal(cached.project.excelTranslation.externalLinks.unresolved[0].token, '3');
  assert.equal(cached.project.excelImport.propertiesPreserved.includes('external-links'), true);
  assert.equal(b1.translated.externalWorkbooks[0], '1');
  // 2) classeur lié fourni : valeur 50 → 100, source « linked-file », plus de diagnostic « cache » pour ce lien.
  const live = convertWorkbook(main, { xlsx: lib, write: false, linkedWorkbooks: [linkedFile, stray] });
  assert.equal(live.project.excelWorkbook.sheets[0].cells.B1.value.calculatedValue, 100);
  const budget = live.project.excelWorkbook.externalWorkbooks.find(w => w.fileName === 'Budget.xlsx');
  assert.equal(budget.source, 'linked-file'); assert.equal(budget.index, 1);
  assert.ok(!live.project.excelTranslation.diagnostics.some(d => d.code === 'EXTERNAL_LINK_CACHED' && /Budget\.xlsx/.test(d.message)));
  assert.ok(live.project.excelTranslation.diagnostics.some(d => d.code === 'EXTERNAL_LINK_UNUSED_FILE' && /Autre\.xlsx/.test(d.message)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('import : un classeur sans lien produit exactement le même projet qu’avant (pas de champs ajoutés)', () => {
  const dir = tmp();
  const main = path.join(dir, 'simple.xlsx');
  fs.writeFileSync(main, writeZip({ 'xl/workbook.xml': '<workbook><sheets/></workbook>' }));
  const out = convertWorkbook(main, { xlsx: fakeXlsx({ 'simple.xlsx': sheetJs({ A1: { t: 'n', v: 1 }, B1: { t: 'n', v: 2, f: 'A1+1' } }) }), write: false });
  assert.equal(out.project.excelWorkbook.externalWorkbooks, undefined);
  assert.equal(out.project.excelTranslation.externalLinks, undefined);
  assert.equal(out.project.excelImport.propertiesPreserved.includes('external-links'), false);
  assert.equal(out.project.excelWorkbook.sheets[0].cells.B1.value.calculatedValue, 2);
  assert.equal(fs.existsSync(path.join(dir, 'simple.berkios.json')), false, 'write:false n’écrit rien');
  fs.rmSync(dir, { recursive: true, force: true });
});
