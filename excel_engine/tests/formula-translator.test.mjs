import test from 'node:test';
import assert from 'node:assert/strict';
import { translateFormula } from '../src/formula-translator.mjs';
import { translateVba } from '../src/vba-translator.mjs';

test('traduit les fonctions Excel courantes', () => {
  const r = translateFormula('=SUM(A1:A4)+IF(B1>0,ROUND(B1,2),0)');
  assert.match(r.berkios, /somme\(A1:A4\)/);
  assert.match(r.berkios, /si\(B1>0,arrondir\(B1,2\),0\)/);
  assert.equal(r.status, 'translated');
});
test('signale les fonctions inconnues', () => {
  const r = translateFormula('=WEIRD(A1)');
  assert.equal(r.status, 'needs_review');
  assert.equal(r.diagnostics[0].code, 'FORMULA_FUNCTION_UNSUPPORTED');
});
test('traduit un sous-ensemble VBA et signale les boucles', () => {
  const r = translateVba('Sub Bonjour()\nDim total As Double\nRange(\"A1\").Value = 5\nFor i = 1 To 3\nNext i\nEnd Sub');
  assert.match(r.berkios, /fonction Bonjour/);
  assert.match(r.berkios, /cellule \"A1\" = 5/);
  assert.ok(r.diagnostics.some(d => d.code === 'VBA_LOOP_REVIEW'));
});
test('détecte les événements Excel et traduit les boucles For simples', () => {
  const r = translateVba('Private Sub Worksheet_Change(ByVal Target As Range)\nDim i As Long\nFor i = 1 To 3\nRange("A1").Value = i\nNext i\nEnd Sub');
  assert.equal(r.events[0].type, 'sheet.change');
  assert.match(r.berkios, /pour i de 1 à 3/);
  assert.match(r.berkios, /fin pour/);
  assert.equal(r.status, 'needs_review');
});
test('refuse de prétendre exécuter du VBA et signale les appels non reconnus', () => {
  const r = translateVba('Sub Ouvrir()\nShell "cmd.exe"\nEnd Sub');
  assert.equal(r.execution.executable, false);
  assert.ok(r.diagnostics.some(d => d.code === 'VBA_UNSAFE_OR_CONTROL_FLOW'));
});
test('traduit les constructions VBA courantes et garde la traçabilité', () => {
  const r = translateVba(`Private Sub Valider_Click()\nDim montant As Double\nIf montant > 0 Then MsgBox "OK"\nSelect Case montant\nCase 1\nmontant = Round(montant, 2)\nCase Else\nmontant = Abs(montant)\nEnd Select\nEnd Sub`, { sourceName: 'Module1.bas' });
  assert.match(r.berkios, /si montant > 0 alors/);
  assert.match(r.berkios, /selon montant/);
  assert.match(r.berkios, /cas sinon/);
  assert.equal(r.sourceName, 'Module1.bas');
  assert.equal(r.dialect, 'berkios-source-fr');
  assert.ok(r.coverage.translatedLines > 0);
});
