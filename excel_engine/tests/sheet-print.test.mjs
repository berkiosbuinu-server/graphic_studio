import test from 'node:test';
import assert from 'node:assert/strict';
import { translateVbaModule } from '../src/vba-component-translator.mjs';
import { createWorkbookHost } from '../src/excel-script-host.mjs';

// Code VBA de FACTURE_AUTOMATISEE.xlsm (impression et PDF de la feuille FACTURE).
const MODULE = `Attribute VB_Name = "Module1"
Sub impression()
ActiveSheet.PrintOut
MsgBox ("La facture est imprimée avec succès !"), vbInformation, "FACTURE AUTOMATISEE"
End Sub
Sub enregistrerenpdf()
ActiveSheet.ExportAsFixedFormat Type:=xlTypePDF, _
Filename:=ThisWorkbook.Path & "\\Facture N°" & Range("G7") & ".pdf"
MsgBox ("La facture est enregistrée avec succès !"), vbInformation, "FACTURE AUTOMATISEE"
End Sub
`;

const project = () => ({ excelWorkbook: { sheets: [
  { name: 'FACTURE', range: 'E2:G36', state: 'visible', cells: { G7: { value: 5, type: 'n' } }, print: { areas: ['$E$2:$G$36'], orientation: 'portrait' } },
  { name: 'STOCK', range: 'A1:B2', state: 'visible', cells: {} },
] } });

test('PrintOut est traduit en « feuille-imprimer » (et non plus en impression de toute la fenêtre)', () => {
  const r = translateVbaModule(MODULE, { moduleName: 'Module1', kind: 'standard', tables: new Set() });
  const text = JSON.stringify(r);
  assert.match(text, /feuille-imprimer/);
  assert.doesNotMatch(text, /"imprimer"/);
});

test('l’hôte imprime la feuille active avec sa zone d’impression', () => {
  const jobs = [];
  const wb = createWorkbookHost(project(), { activeSheet: 'FACTURE', printSheet: job => jobs.push(job) });
  wb.workbook('sheet.print', []);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].sheetName, 'FACTURE');
  assert.equal(jobs[0].area, 'E2:G36', 'zone d’impression sans « $ »');
  assert.deepEqual(wb.state.prints, [{ sheet: 'FACTURE', area: 'E2:G36' }]);
});

test('l’export PDF garde le nom de fichier (sans chemin) et la zone d’impression', () => {
  const jobs = [];
  const wb = createWorkbookHost(project(), { activeSheet: 'FACTURE', exportPdf: (file, sheet, job) => jobs.push({ file, job }) });
  wb.workbook('sheet.export-pdf', ['C:\\Dossier\\Facture N°5.pdf']);
  assert.equal(jobs[0].file, 'Facture N°5.pdf');
  assert.equal(jobs[0].job.area, 'E2:G36');
  assert.equal(wb.state.exports[0].file, 'Facture N°5.pdf');
});

test('sans zone d’impression, la plage utilisée de la feuille sert de repli', () => {
  const jobs = [];
  const wb = createWorkbookHost(project(), { activeSheet: 'STOCK', printSheet: job => jobs.push(job) });
  wb.workbook('sheet.print', []);
  assert.equal(jobs[0].area, 'A1:B2');
});

test('sans hôte d’impression, l’échec est explicite (pas de faux succès)', () => {
  const wb = createWorkbookHost(project(), { activeSheet: 'FACTURE' });
  assert.throws(() => wb.workbook('sheet.print', []), /Impression non prise en charge/);
  assert.throws(() => wb.workbook('sheet.export-pdf', ['x.pdf']), /Export PDF non pris en charge/);
});
