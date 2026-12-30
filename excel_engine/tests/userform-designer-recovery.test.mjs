import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectUserFormDesigners } from '../src/userform-designer-recovery.mjs';

test('récupère des indices sans présenter les chaînes binaires comme des contrôles décodés', () => {
  const text = 'UserForm\0Caption\0TextBox\0CommandButton\0Width\0Valider\0';
  const bytes = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) bytes[i * 2] = text.charCodeAt(i);
  const result = inspectUserFormDesigners([{ formName: 'frmFacture', path: 'VBA/frmFacture/f', content: bytes }], [{ name: 'frmFacture', kind: 'form', hasCode: true }]);
  assert.equal(result.status, 'evidence-extracted-controls-unverified');
  assert.equal(result.forms[0].name, 'frmFacture');
  assert.equal(result.forms[0].codeBehindPresent, true);
  assert.ok(result.forms[0].controlTypeHints.includes('TextBox'));
  assert.ok(result.forms[0].propertyHints.includes('Caption'));
  assert.equal(result.forms[0].reconstructionStatus, 'binary-designer-not-decoded');
});

test('signale explicitement l’absence de designer binaire', () => {
  const result = inspectUserFormDesigners([]);
  assert.equal(result.status, 'no-binary-designers');
  assert.equal(result.forms.length, 0);
});
