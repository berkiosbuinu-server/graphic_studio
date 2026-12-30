import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStyles, applyPackageStyles, attachPackageStyles } from '../src/sheet-styles.mjs';
import { createAxes, parseSheetGeometry, textStyleToWidgetStyle } from '../src/sheet-layout.mjs';
import { generateInterfaces } from '../src/interface-generator.mjs';
import { decodeBinaryUserForms } from '../src/userform-binary-import.mjs';

const STYLES = `<styleSheet><fonts><font><sz val="11"/><name val="Calibri"/></font></fonts><fills><fill><patternFill patternType="none"/></fill></fills>
<borders><border><left/><right/><top/><bottom/></border>
<border><left/><right/><top/><bottom style="mediumDashed"><color rgb="FF000000"/></bottom></border>
<border><left style="thin"><color indexed="64"/></left><right style="thin"><color indexed="64"/></right><top style="thin"><color indexed="64"/></top><bottom style="thin"><color indexed="64"/></bottom></border></borders>
<cellXfs count="4"><xf fontId="0" fillId="0" borderId="0"/><xf fontId="0" fillId="0" borderId="1" applyBorder="1"/>
<xf fontId="0" fillId="0" borderId="2" applyBorder="1" applyProtection="1"><protection locked="0"/></xf><xf numFmtId="14" fontId="0" fillId="0" borderId="2"><protection locked="0"/></xf></cellXfs></styleSheet>`;
const SHEET = `<worksheet><cols><col min="1" max="3" width="12" customWidth="1"/></cols><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="2"/></row><row r="2"><c r="A2" s="1"/><c r="B2" s="1"/><c r="C2" s="1"/></row>
<row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" s="3"/></row></sheetData><sheetProtection sheet="1"/></worksheet>`;

function build() {
  const sheet = { name: 'F', cells: { A1: { value: 'Nom du client' }, A3: { value: 'Date' } }, merges: [], state: 'visible' };
  const styles = parseStyles(STYLES, null);
  attachPackageStyles(sheet, applyPackageStyles(sheet, SHEET, styles));
  return { sheet, out: generateInterfaces({ sheets: [sheet], navigation: 'manual', layouts: { F: { axes: createAxes(parseSheetGeometry(SHEET)) } } }) };
}

test('styles : bordures, pointillés et cellules déverrouillées lus dans le paquet', () => {
  const { sheet } = build();
  assert.equal(sheet.protected, true);
  assert.deepEqual(sheet.blankCells.map(c => c.address), ['B1', 'A2', 'B2', 'C2', 'B3']);
  assert.equal(sheet.blankCells[0].unlocked, true);
  assert.equal(sheet.blankCells[1].border.bottom.css, 'dashed');
  assert.equal(sheet.blankCells[1].border.bottom.width, 2);
});

test('feuille manuelle : cellule déverrouillée à cadre → champ de saisie lié à sa cellule', () => {
  const { out } = build();
  const inputs = out.interfaces[0].widgets.filter(w => w.type === 'input');
  assert.equal(inputs.length, 2);
  assert.deepEqual(inputs[0].excelBinding, { address: 'B1', worksheet: 'F' });
  assert.equal(inputs[0].name, 'saisie_nom_du_client');
  assert.equal(inputs[0].text, ''); // libellé déjà affiché à gauche
  assert.equal(inputs[0].style.borderSides, 'trbl');
  assert.equal(inputs[1].inputKind, 'date');
});

test('feuille manuelle : filet pointillé = un seul composant sans le texte', () => {
  const { out } = build();
  const rules = out.interfaces[0].widgets.filter(w => /^cadre_/.test(w.name));
  assert.equal(rules.length, 1);
  assert.equal(rules[0].style.borderSides, 'b');
  assert.equal(rules[0].style.borderStyle, 'dashed');
  assert.ok(rules[0].width >= 3 * 80);
});

test('texte de forme : taille, gras, police et couleur du thème', () => {
  const palette = ['#ffffff', '#111111'];
  const style = textStyleToWidgetStyle({ sz: 1100, bold: true, scheme: 'tx1', font: 'Calibri', align: 'ctr' }, palette);
  assert.deepEqual(style, { fontSize: 15, fontWeight: 'bold', fontFamily: 'Calibri', color: '#111111', align: 'center' });
});

test('UserForm réel : thème (fond, image étirée, polices) transmis à l’interface', () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'facture-userform1');
  const read = n => new Uint8Array(fs.readFileSync(path.join(dir, n)));
  const result = decodeBinaryUserForms({ ok: true, project: { codepage: 1252 }, modules: [{ name: 'UserForm1', kind: 'form', source: '', designerPresent: true }],
    designers: [{ formName: 'UserForm1', path: 'VBA/UserForm1/f', content: read('UserForm1.f.bin') }, { formName: 'UserForm1', path: 'VBA/UserForm1/o', content: read('UserForm1.o.bin') }, { formName: 'UserForm1', path: 'VBA/UserForm1/\x03VBFrame', content: read('UserForm1.VBFrame.bin') }] });
  const parsed = result.forms.get('userform1').parsed;
  assert.equal(parsed.theme.backColor, '#f0f0f0');
  assert.equal(parsed.theme.picture.sizeMode, 'stretch');
  const iface = generateInterfaces({ sheets: [], userForms: [parsed], navigation: 'manual' }).interfaces[0];
  assert.match(iface.canvas.backgroundImage, /^data:image\/jpeg;base64,/);
  assert.equal(iface.canvas.backgroundSize, 'stretch');
  const title = iface.widgets.find(w => w.type === 'label');
  assert.equal(title.style.fontWeight, 'bold');
  assert.equal(title.style.fontFamily, 'Tahoma');
  assert.equal(title.style.fontSize, 19);
  assert.equal(title.style.background, '#f0f0f0'); // étiquette opaque par défaut dans MS Forms
  const field = iface.widgets.find(w => w.type === 'input');
  assert.equal(field.style.background, '#ffffff');
});
