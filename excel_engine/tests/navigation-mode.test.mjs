import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInterfaces } from '../src/interface-generator.mjs';
import { createAxes, parseSheetGeometry } from '../src/sheet-layout.mjs';

const cell = (value, extra = {}) => ({ value, type: typeof value === 'number' ? 'n' : 's', numberFormat: null, ...extra });
const sheets = [
  { name: 'ACCUEIL', range: 'A1:B2', cells: { B2: cell('Bienvenue', { style: { font: { sz: 15, bold: true, colorHex: '#ffffff' }, fill: { patternType: 'solid', fgHex: '#17365d' }, alignment: { horizontal: 'center' } } }) }, merges: [], state: 'visible' },
  { name: 'STOCK', range: 'B6:D8', state: 'visible', cells: { B2: cell('NOTRE STOCK'), B6: cell('Code'), C6: cell('Produit'), D6: cell('Prix'), B7: cell('P1'), C7: cell('Riz'), D7: cell(12), B8: cell('P2'), C8: cell('Huile'), D8: cell(30) } },
  { name: 'ECRAN', range: 'A1:A1', cells: {}, blankFills: [{ address: 'A1', to: 'C1', fill: '#000000' }], rowBands: [{ row: 2, fill: '#dddddd' }], state: 'visible' },
];
const axes = createAxes(parseSheetGeometry('<sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="10"/></cols>'));
const layouts = { ACCUEIL: { axes }, STOCK: { axes }, ECRAN: { axes, hasDrawings: true, width: 500 } };

test('mode auto : barre latérale sur chaque feuille, contenu décalé', () => {
  const r = generateInterfaces({ sheets, layouts });
  assert.equal(r.navigation.mode, 'auto');
  for (const iface of r.interfaces) assert.ok(iface.widgets.some((w) => w.name === 'menu_lateral'), iface.id);
  assert.ok(r.interfaces.every((i) => i.navigation.mode === 'auto'));
});

test('mode auto : le contenu généré commence sous les dessins de l’en-tête', () => {
  const r = generateInterfaces({ sheets, layouts: { ...layouts, STOCK: { axes, reservedTop: 200 } } });
  const stock = r.interfaces.find((i) => i.id === 'if_stock');
  const content = stock.widgets.filter((w) => w.name !== 'menu_lateral' && !w.name.startsWith('nav_') && w.name !== 'menu_titre');
  assert.ok(Math.min(...content.map((w) => w.y)) >= 216);
});

test('mode manuel : ni barre, ni contenu injecté ; cellules et tableau à leur position réelle', () => {
  const r = generateInterfaces({ sheets, layouts, navigation: 'manual' });
  assert.equal(r.navigation.mode, 'manual');
  for (const iface of r.interfaces) {
    assert.ok(!iface.widgets.some((w) => w.name === 'menu_lateral' || w.name.startsWith('nav_') || w.name === 'enregistrer'), iface.id);
    assert.equal(iface.navigation.mode, 'manual');
  }
  const accueil = r.interfaces.find((i) => i.id === 'if_accueil');
  const label = accueil.widgets.find((w) => w.text === 'Bienvenue');
  assert.equal(label.x, 70); assert.equal(label.y, 20); // colonne B = 70 px (largeur 10), ligne 2 = 20 px
  assert.equal(label.style.background, '#17365d'); assert.equal(label.style.color, '#ffffff'); assert.equal(label.style.fontSize, 20);
  const stock = r.interfaces.find((i) => i.id === 'if_stock');
  const table = stock.widgets.find((w) => w.type === 'table');
  assert.equal(table.x, 70); assert.equal(table.y, 5 * 20); // ligne d'en-tête 6
  assert.equal(table.height, 3 * 20); assert.equal(table.excelRange.range, 'B6:D8');
  assert.ok(stock.widgets.some((w) => w.text === 'NOTRE STOCK' && w.y === 20), 'le titre hors tableau reste une cellule');
  assert.ok(!stock.widgets.some((w) => w.text === 'Riz'), 'les cellules du tableau ne sont pas dupliquées');
});

test('une feuille sans valeur mais décorée (fonds, dessins) reste une interface', () => {
  const manual = generateInterfaces({ sheets, layouts, navigation: 'manual' });
  const ecran = manual.interfaces.find((i) => i.id === 'if_ecran');
  assert.ok(ecran);
  assert.ok(ecran.widgets.some((w) => w.name.startsWith('bandeau_2_2') && w.style.background === '#dddddd'));
  assert.ok(ecran.widgets.some((w) => w.style.background === '#000000'));
  const auto = generateInterfaces({ sheets, layouts });
  assert.ok(auto.interfaces.some((i) => i.id === 'if_ecran'));
  assert.ok(!auto.diagnostics.some((d) => d.code === 'SHEET_EMPTY'));
});


test('le tableau natif importé expose le contrat Treeview éditable', () => {
  const treeSheet = {
    name: 'VENTE', range: 'A1:C3', state: 'visible',
    cells: {
      A1: cell('NUMERO'), B1: cell('CLIENT'), C1: cell('TOTAL'),
      A2: cell(1), B2: cell('Client A'), C2: cell(120),
      A3: cell(2), B3: cell('Client B'), C3: cell(240),
    },
  };
  const result = generateInterfaces({ sheets: [treeSheet], navigation: 'manual' });
  const table = result.interfaces[0].widgets.find(w => w.type === 'table');
  assert.ok(table);
  assert.equal(table.tableEditable, true);
  assert.equal(table.tablePresentation, 'treeview');
  assert.equal(table.tableSelection, 'row');
  assert.equal(table.tableCellEditing, true);
});
