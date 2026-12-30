import test from 'node:test';
import assert from 'node:assert/strict';
import { translateVba } from '../src/vba-translator.mjs';

test('normalise les instructions séparées par deux-points et les commentaires inline', () => {
  const result = translateVba(`Private Sub Test()\n Dim total As Long: total = 4 ' commentaire\n MsgBox "A:B"\nEnd Sub`);
  assert.match(result.berkios, /soit total = vide/);
  assert.match(result.berkios, /definir total = 4/);
  assert.match(result.berkios, /afficher "A:B"/);
  assert.equal(result.diagnostics.some(d => d.source?.includes('commentaire')), false);
});

test('reconstruit une instruction VBA continuée sur plusieurs lignes', () => {
  const result = translateVba(`Private Sub Test()\n If 1 = 1 Then _\n  MsgBox "ok"\nEnd Sub`);
  assert.match(result.berkios, /si 1 = 1/);
  assert.match(result.berkios, /afficher "ok"/);
});

test('reconnaît For Each et conserve un diagnostic de validation', () => {
  const result = translateVba(`Private Sub Test()\n For Each item In Range("A1:A3")\n  Debug.Print item\n Next item\nEnd Sub`);
  assert.match(result.berkios, /pour chaque item dans Range\("A1:A3"\)/);
  assert.ok(result.diagnostics.some(d => d.code === 'VBA_FOREACH_REVIEW'));
  assert.match(result.berkios, /fin pour/);
});

test('ne coupe pas les deux-points contenus dans une chaîne', () => {
  const result = translateVba(`Private Sub Test()\n MsgBox "Facture: payée"\nEnd Sub`);
  assert.match(result.berkios, /afficher "Facture: payée"/);
});

test('convertit les actions simples d’un If monoligne', () => {
  const result = translateVba(`Private Sub Test()\n If total > 0 Then MsgBox "OK"\nEnd Sub`);
  assert.match(result.berkios, /si total > 0 alors afficher "OK"/);
});

test('signale les affectations de propriétés objet pour validation', () => {
  const result = translateVba(`Private Sub Test()\n TextBox1.Value = "Facture"\nEnd Sub`);
  assert.match(result.berkios, /definir_propriete TextBox1.Value = "Facture"/);
  assert.ok(result.diagnostics.some(d => d.code === 'VBA_OBJECT_PROPERTY_REVIEW'));
});
