import test from 'node:test';
import assert from 'node:assert/strict';
import { activateExcelSheet, getExcelCellView, validateExcelInput, updateExcelComponent, filterExcelTable, summarizeExcelTable } from '../src/components-runtime.mjs';

function project() {
  return { excelWorkbook: { sheets: [
    { name: 'Accueil', cells: { A1: { type: 'n', value: 10 }, B1: { type: 'n', value: { value: null, formula: '=A1*2' } } } },
    { name: 'Données', cells: { A1: { type: 's', value: 'ok' } } }
  ] }, excelTables: [{ name: 'Ventes', columns: [{ key: 'region' }, { key: 'amount' }], rows: [
    { row: 2, values: { region: 'Nord', amount: 10 } }, { row: 3, values: { region: 'Sud', amount: 20 } }, { row: 4, values: { region: 'Nord', amount: 5 } }
  ] }], events: [] };
}

test('activation feuille et vue formule/cellule', () => {
  const p = project();
  assert.equal(activateExcelSheet(p, 'Données').activeSheet, 'Données');
  assert.equal(getExcelCellView(p, 'Accueil', 'b1').formula, '=A1*2');
  assert.equal(getExcelCellView(p, 'Accueil', 'B1').value, 20);
});

test('validation de données liste et bornes numériques', () => {
  assert.equal(validateExcelInput('Nord', { type: 'list', values: ['Nord', 'Sud'] }).valid, true);
  assert.equal(validateExcelInput('Ouest', { type: 'list', values: ['Nord', 'Sud'] }).valid, false);
  assert.equal(validateExcelInput(11, { type: 'whole', min: 1, max: 10 }).valid, false);
});

test('composant modifiable synchronisé avec cellule liée', () => {
  const p = project(); const c = { id: 'input1', excelBinding: { sheet: 'Accueil', cell: 'A1', mode: 'two-way' }, excelValidation: { type: 'whole', min: 0, max: 50 }, props: {} };
  const result = updateExcelComponent(p, c, 12);
  assert.equal(result.status, 'ok'); assert.equal(getExcelCellView(p, 'Accueil', 'A1').value, 12); assert.equal(getExcelCellView(p, 'Accueil', 'B1').value, 24);
  assert.equal(updateExcelComponent(p, c, 99, { }).status, 'invalid');
});

test('filtre non destructif et agrégation de type TCD', () => {
  const p = project();
  assert.equal(filterExcelTable(p, 'Ventes', { region: 'Nord' }).visibleCount, 2);
  const summary = summarizeExcelTable(p, 'Ventes', { groupBy: 'region', valueField: 'amount', aggregate: 'sum' });
  assert.deepEqual(summary, [{ region: 'Nord', amount: 15 }, { region: 'Sud', amount: 20 }]);
  assert.equal(p.excelTables[0].rows.length, 3);
});
