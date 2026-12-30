import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkbookHost, matchesFilterValue } from '../src/excel-script-host.mjs';

// Feuille VENTE de FACTURE_AUTOMATISEE.xlsm : tableau VENTE en B9:J13, zone de recherche G6 (téléphone) au-dessus.
const cell = (value, type = 's') => ({ value, type });
function project() {
  return {
    excelWorkbook: { sheets: [
      { name: 'ACCUEIL', state: 'visible', cells: {} },
      { name: 'VENTE', state: 'visible', cells: {
        B9: cell('NUMERO'), C9: cell('DATE'), D9: cell('NUMERO TELEPHONE'), E9: cell('NOM DU CLIENT'),
        B10: cell(1, 'n'), D10: cell(977084826, 'n'), E10: cell('Alice'),
        B11: cell(2, 'n'), D11: cell(836751072, 'n'), E11: cell('Bob'),
        B12: cell(3, 'n'), D12: cell(808910982, 'n'), E12: cell('Chloé'),
        B13: cell(4, 'n'),
      } },
    ] },
    excelPackage: { inventory: { sheets: [{ name: 'VENTE', features: { tables: [{ name: 'VENTE', ref: 'B9:E13' }] } }] } },
  };
}

test('table-filtrer : le filtre actif est exposé à l’affichage avec l’en-tête et le critère', () => {
  const wb = createWorkbookHost(project(), { activeSheet: 'VENTE' });
  assert.equal(wb.filterOfRange('VENTE', 'B9:E13'), null, 'aucun filtre au départ');
  wb.workbook('cell.write', ['G6', '836751072']);
  const critere = wb.workbook('cell.read', ['G6']);
  wb.workbook('table.filter-clear', ['VENTE']);
  wb.workbook('table.filter', ['VENTE', '3', critere]);
  const f = wb.filterOfRange('VENTE', 'B9:E13');
  assert.equal(f.header, 'NUMERO TELEPHONE');
  assert.equal(f.value, '836751072');
  assert.deepEqual(wb.visibleRows('VENTE'), [11]);
  // même résultat qu'avec les valeurs d'enregistrements : nombre numérique du tableau contre texte saisi
  const rows = [{ NUMERO: 1, 'NUMERO TELEPHONE': 977084826 }, { NUMERO: 2, 'NUMERO TELEPHONE': 836751072 }, { NUMERO: 3, 'NUMERO TELEPHONE': '808910982' }];
  assert.deepEqual(rows.filter(r => f.matches(r['NUMERO TELEPHONE'])).map(r => r.NUMERO), [2]);
  assert.equal(wb.filterOfRange('VENTE', 'B9').table, 'VENTE', 'la plage peut être réduite à la cellule d’en-tête');
  assert.equal(wb.filterOfRange('STOCK', 'B9:E13'), null, 'autre feuille : pas de filtre');
});

test('effacer le filtre réaffiche tout', () => {
  const wb = createWorkbookHost(project(), { activeSheet: 'VENTE' });
  wb.workbook('table.filter', ['VENTE', '3', '977084826']);
  assert.deepEqual(wb.visibleRows('VENTE'), [10]);
  wb.workbook('table.filter-clear', ['VENTE']);
  assert.equal(wb.filterOfRange('VENTE', 'B9:E13'), null);
  assert.deepEqual(wb.visibleRows('VENTE'), [10, 11, 12, 13]);
});

test('la feuille active décide d’où « Range("G6") » est lu', () => {
  const p = project(); p.excelWorkbook.sheets[1].cells.G6 = cell('808910982');
  const wb = createWorkbookHost(p, { activeSheet: 'ACCUEIL' });
  assert.equal(wb.workbook('cell.read', ['G6']), '', 'feuille active = ACCUEIL : G6 vide');
  wb.setActiveSheet('VENTE');
  assert.equal(wb.workbook('cell.read', ['G6']), '808910982');
});

test('critères : nombre/texte, casse, espaces, jokers, critère vide', () => {
  assert.equal(matchesFilterValue(977084826, ' 977084826 '), true);
  assert.equal(matchesFilterValue(977084826, '977 084 826'), true);
  assert.equal(matchesFilterValue('Alice', 'alice'), true);
  assert.equal(matchesFilterValue('Alice', 'Bob'), false);
  assert.equal(matchesFilterValue('Alice Dupont', 'ali*'), true);
  assert.equal(matchesFilterValue('Alice', 'Al?ce'), true);
  assert.equal(matchesFilterValue('Alice', 'A.i'), false, 'le point n’est pas un joker');
  assert.equal(matchesFilterValue('Alice', ''), true, 'critère vide : aucune ligne masquée');
  assert.equal(matchesFilterValue(null, '5'), false);
});
