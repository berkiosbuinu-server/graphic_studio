import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSheetGeometry, createAxes, anchorToRect, rangeToRect, resolveMacroTarget, parseMacroReference, normalizeNavigationMode, parseThemePalette, resolveColor } from '../src/sheet-layout.mjs';
import { parseStyles, applyPackageStyles } from '../src/sheet-styles.mjs';

const SHEET = `<worksheet><sheetViews><sheetView zoomScale="110"/></sheetViews><sheetFormatPr baseColWidth="10" defaultRowHeight="18.75"/>
<cols><col min="1" max="1" width="31.42578125" style="1" customWidth="1"/><col min="2" max="2" width="2.85546875" customWidth="1"/><col min="4" max="4" width="9" hidden="1"/></cols>
<sheetData><row r="1" ht="25.5" customHeight="1"/><row r="3" hidden="1"/><row r="4"><c r="E4" s="2"><v>1</v></c><c r="F4" s="2"/><c r="G4" s="2"/></row></sheetData></worksheet>`;

test('géométrie : largeurs de colonnes, hauteurs de lignes, colonnes et lignes masquées', () => {
  const g = parseSheetGeometry(SHEET);
  assert.equal(g.defaultColPx, 80); // baseColWidth 10 → (10×7+5) arrondi à 8 px
  assert.equal(g.defaultRowPx, 25); // 18,75 pt
  assert.equal(g.zoomScale, 110);
  const a = createAxes(g);
  assert.equal(a.colWidth(0), 220); // 31,43 × 7
  assert.equal(a.left(1), 220);
  assert.equal(a.left(3), 220 + 20 + 80);
  assert.equal(a.colWidth(3), 0); // colonne D masquée
  assert.equal(a.left(5), 220 + 20 + 80 + 0 + 80);
  assert.equal(a.top(1), 34); // ligne 1 : 25,5 pt
  assert.equal(a.rowHeight(2), 0); // ligne 3 masquée
  assert.equal(a.top(4), 34 + 25 + 0 + 25);
});

test('ancrages : twoCell, oneCell et absolute donnent la position réelle', () => {
  const a = createAxes(parseSheetGeometry(SHEET));
  const two = anchorToRect({ anchorType: 'twoCellAnchor', from: { col: 0, row: 1, colOff: 9525 * 10, rowOff: 0 }, to: { col: 0, row: 3, colOff: 9525 * 110, rowOff: 9525 * 5 } }, a);
  assert.deepEqual(two, { x: 10, y: 34, width: 100, height: 30 });
  const one = anchorToRect({ anchorType: 'oneCellAnchor', from: { col: 1, row: 0, colOff: 0, rowOff: 0 }, extent: { cx: 9525 * 64, cy: 9525 * 32 } }, a);
  assert.deepEqual(one, { x: 220, y: 0, width: 64, height: 32 });
  const abs = anchorToRect({ anchorType: 'absoluteAnchor', position: { x: 9525 * 5, y: 9525 * 6 }, extent: { cx: 9525 * 7, cy: 9525 * 8 } }, a);
  assert.deepEqual(abs, { x: 5, y: 6, width: 7, height: 8 });
  assert.deepEqual(rangeToRect('B1:B1', a), { x: 220, y: 0, width: 20, height: 34 });
});

test('mode de navigation : valeurs et alias', () => {
  assert.equal(normalizeNavigationMode('manual'), 'manual');
  assert.equal(normalizeNavigationMode('Manuel'), 'manual');
  assert.equal(normalizeNavigationMode('auto'), 'auto');
  assert.equal(normalizeNavigationMode(undefined), 'auto');
  assert.equal(normalizeNavigationMode('n’importe quoi', 'manual'), 'manual');
});

test('macros de boutons : corps VBA, appel imbriqué, nom de procédure, mot de passe', () => {
  const ctx = { sheets: new Map([['accueil', 'if_accueil'], ['stock', 'if_stock'], ['vente', 'if_vente']]), forms: new Map([['userform1', 'if_userform1']]),
    procedures: new Map([['stocks', 'Sheets("STOCK").Select'], ['direct', 'Call stocks'], ['ouvrir', 'UserForm1.Show'], ['vendre', 'x = InputBox("Mot de passe")\nSheets("VENTE").Select']]) };
  assert.equal(parseMacroReference('[0]!Module4.demandermotdepasse').procedure, 'demandermotdepasse');
  assert.equal(resolveMacroTarget('[0]!Stocks', ctx).target.id, 'if_stock');
  assert.equal(resolveMacroTarget('[0]!direct', ctx).target.id, 'if_stock');
  assert.equal(resolveMacroTarget('[0]!ouvrir', ctx).target.kind, 'userform');
  const guarded = resolveMacroTarget('[0]!vendre', ctx);
  assert.equal(guarded.status, 'needs_review'); assert.equal(guarded.guarded, true);
  // sans code lu : nom de procédure ≈ nom de feuille (singulier / pluriel)
  const byName = { sheets: ctx.sheets };
  assert.equal(resolveMacroTarget('[0]!accueil', byName).status, 'inferred');
  assert.equal(resolveMacroTarget('[0]!Ventes', byName).target.id, 'if_vente');
  assert.equal(resolveMacroTarget('[0]!Module4.demandermotdepasse', byName).guarded, true);
  assert.equal(resolveMacroTarget('[0]!validervente', byName).status, 'none');
});

test('styles du paquet : police, fond du thème, cellules vides colorées, bandeaux de ligne', () => {
  const theme = '<a:clrScheme><a:dk1><a:sysClr lastClr="000000"/></a:dk1><a:lt1><a:sysClr lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2></a:clrScheme>';
  const palette = parseThemePalette(theme);
  assert.deepEqual(palette.slice(0, 4), ['#ffffff', '#000000', '#e7e6e6', '#44546a']);
  assert.equal(resolveColor(1, palette), '#000000');
  assert.equal(resolveColor('FF1F4E78', palette), '#1f4e78');
  const styles = parseStyles(`<styleSheet><fonts><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="20"/><color theme="0"/><name val="Tahoma"/></font></fonts>
    <fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor theme="3"/></patternFill></fill></fills>
    <cellXfs><xf fontId="0" fillId="0"/><xf fontId="0" fillId="0"/><xf fontId="1" fillId="1"><alignment horizontal="center" wrapText="1"/></xf></cellXfs></styleSheet>`, palette);
  assert.equal(styles.xfs[2].font.bold, true); assert.equal(styles.xfs[2].font.sz, 20);
  assert.equal(styles.xfs[2].font.colorHex, '#ffffff'); assert.equal(styles.xfs[2].fill.fgHex, '#44546a');
  const sheet = { cells: { E4: { value: 'Titre', type: 's', numberFormat: null } } };
  const applied = applyPackageStyles(sheet, SHEET, styles);
  assert.equal(sheet.cells.E4.style.fill.fgHex, '#44546a');
  assert.deepEqual(applied.blankFills, [{ address: 'F4', to: 'G4', fill: '#44546a' }]); // suite horizontale compressée
});


test('cellules blanches verrouillées du bandeau au-dessus du tableau deviennent des champs de saisie', () => {
  const styles = parseStyles(`<styleSheet><fonts><font/><font/></fonts>
    <fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill></fills>
    <borders><border/></borders><cellXfs><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="1" borderId="0"/></cellXfs></styleSheet>`);
  const xml = `<worksheet><sheetData>
    <row r="6"><c r="G6" s="1"/><c r="I6" s="1"/></row>
    <row r="9"><c r="B9" s="0"><v>1</v></c><c r="C9" s="0"><v>2</v></c><c r="D9" s="0"><v>3</v></c><c r="E9" s="0"><v>4</v></c></row>
  </sheetData></worksheet>`;
  const sheet = { cells: { B9: { value: 'NUMERO' }, C9: { value: 'DATE' }, D9: { value: 'TELEPHONE' }, E9: { value: 'CLIENT' } } };
  const applied = applyPackageStyles(sheet, xml, styles);
  assert.deepEqual(applied.blankCells.map(c => c.address), ['G6', 'I6']);
  assert.ok(applied.blankCells.every(c => c.inputCandidate === true));
});
