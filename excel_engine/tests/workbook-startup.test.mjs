import test from 'node:test';
import assert from 'node:assert/strict';
import { detectWorkbookStartup } from '../src/workbook-startup.mjs';

test('détecte un UserForm ouvert depuis Workbook_Open', () => {
  const modules = [
    { name: 'ThisWorkbook', kind: 'document', source: 'Private Sub Workbook_Open()\n    frmMenu.Show\nEnd Sub' },
    { name: 'frmMenu', kind: 'form', source: 'Private Sub cmdQuitter_Click()\n    Unload Me\nEnd Sub' },
  ];
  const result = detectWorkbookStartup(modules, [{ name: 'frmMenu' }]);
  assert.equal(result.detected, true);
  assert.equal(result.entryPoint, 'workbook_open');
  assert.equal(result.target.kind, 'userform');
  assert.equal(result.target.name, 'frmMenu');
});

test('suit un appel de procédure depuis Auto_Open', () => {
  const modules = [
    { name: 'Module1', kind: 'standard', source: 'Sub Auto_Open()\n    LancerMenu\nEnd Sub\nSub LancerMenu()\n    frmAccueil.Show\nEnd Sub' },
    { name: 'frmAccueil', kind: 'form', source: '' },
  ];
  const result = detectWorkbookStartup(modules, [{ name: 'frmAccueil' }]);
  assert.equal(result.detected, true);
  assert.equal(result.entryPoint, 'auto_open');
  assert.equal(result.target.name, 'frmAccueil');
});

test('détecte une feuille activée et signale un démarrage non déterminé', () => {
  const modules = [{ name: 'ThisWorkbook', kind: 'document', source: 'Private Sub Workbook_Open()\n    ThisWorkbook.Worksheets("Factures").Activate\nEnd Sub' }];
  assert.equal(detectWorkbookStartup(modules, []).target.name, 'Factures');
  assert.equal(detectWorkbookStartup([], []).detected, false);
});
