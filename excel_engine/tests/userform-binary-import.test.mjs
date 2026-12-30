import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeBinaryUserForms } from '../src/userform-binary-import.mjs';
import { generateInterfaces } from '../src/interface-generator.mjs';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'facture-userform1');
const read = name => new Uint8Array(fs.readFileSync(path.join(fixtures, name)));
const CODE = 'Private Sub CommandButton1_Click()\n  MsgBox "Connexion"\nEnd Sub\n';

/** Forme d'extraction produite par readVbaProject() pour FACTURE_AUTOMATISEE.xlsm (flux réels d'Excel). */
function factureExtraction(overrides = {}) {
  return {
    ok: true,
    project: { name: 'VBAProject', codepage: 1252 },
    modules: [{ name: 'UserForm1', kind: 'form', source: CODE, hasCode: true, designerPresent: true }],
    designers: [
      { formName: 'UserForm1', path: 'VBA/UserForm1/f', content: read('UserForm1.f.bin') },
      { formName: 'UserForm1', path: 'VBA/UserForm1/o', content: read('UserForm1.o.bin') },
      { formName: 'UserForm1', path: 'VBA/UserForm1/\u0003VBFrame', content: read('UserForm1.VBFrame.bin') },
    ],
    ...overrides,
  };
}

test('décode UserForm1 directement depuis les flux de vbaProject.bin (sans Excel)', () => {
  const { forms, summary } = decodeBinaryUserForms(factureExtraction());
  const form = forms.get('userform1');
  assert.ok(form?.parsed, 'le formulaire doit être reconstruit');
  assert.equal(form.complete, true);
  assert.deepEqual(summary, [{ name: 'UserForm1', decoded: true, complete: true, controlsRebuilt: 5, controlsSkipped: 0 }]);
  assert.equal(form.parsed.caption.trim(), "CONNEXION D'UTILISATEUR");
  assert.deepEqual(form.parsed.controls.map(c => [c.type, c.name]), [
    ['Label', 'Label1'], ['Label', 'Label2'], ['TextBox', 'NOM'], ['TextBox', 'MOTDEPASSE'], ['CommandButton', 'CommandButton1'],
  ]);
  const button = form.parsed.controls.find(c => c.name === 'CommandButton1');
  assert.equal(button.caption, 'SE CONNECTER');
  assert.ok(button.width > 0 && button.height > 0, 'dimensions décodées');
  assert.ok(form.parsed.handlers.commandbutton1_click, 'le code-behind est conservé');
  assert.equal(form.parsed.origin, 'vbaProject.bin');
});

test('le formulaire décodé devient une interface BERKIOS avec ses widgets', () => {
  const { forms } = decodeBinaryUserForms(factureExtraction());
  const generated = generateInterfaces({ sheets: [], userForms: [forms.get('userform1').parsed] });
  const iface = generated.interfaces.find(item => item.sourceForm === 'UserForm1');
  assert.ok(iface, 'interface UserForm1 générée');
  const types = iface.widgets.map(w => w.type).sort();
  assert.deepEqual(types, ['button', 'input', 'input', 'label', 'label']);
  assert.ok(iface.widgets.every(w => w.width > 0 && w.height > 0));
});

test('un contrôle de classe non vérifiée : formulaire partiel, jamais déclaré complet', () => {
  const extraction = factureExtraction();
  const f = extraction.designers[0].content.slice();
  // CommandButton1 : ClsidCacheIndex 17 -> 99 (même mutation que les tests du décodeur).
  const at = [...f].findIndex((b, i) => b === 0x11 && f[i + 1] === 0x00 && f[i + 2] === 0x43 && f[i + 3] === 0x6f);
  assert.ok(at >= 0, 'site CommandButton1 introuvable dans la fixture');
  f[at] = 99;
  const result = decodeBinaryUserForms({ ...extraction, designers: [{ ...extraction.designers[0], content: f }, extraction.designers[1], extraction.designers[2]] });
  const form = result.forms.get('userform1');
  assert.equal(form.complete, false);
  assert.deepEqual(form.skipped.map(c => c.name), ['CommandButton1']);
  assert.deepEqual(form.parsed.controls.map(c => c.name), ['Label1', 'Label2', 'NOM', 'MOTDEPASSE']);
  assert.ok(result.diagnostics.some(d => d.code === 'OFORMS_CONTROLS_NOT_RECONSTRUCTED' && d.form === 'UserForm1'));
  assert.ok(result.diagnostics.some(d => d.code === 'OFORMS_CLASS_UNVERIFIED'));
});

test('sans designer binaire : aucun formulaire, aucun diagnostic', () => {
  const result = decodeBinaryUserForms({ ok: true, modules: [], designers: [], project: {} });
  assert.equal(result.forms.size, 0);
  assert.deepEqual(result.diagnostics, []);
});

test('flux illisibles : diagnostic explicite, pas d’exception', () => {
  const result = decodeBinaryUserForms(factureExtraction({
    designers: [{ formName: 'UserForm1', path: 'VBA/UserForm1/f', content: new Uint8Array([1, 2, 3]) }],
  }));
  const form = result.forms.get('userform1');
  assert.equal(form.complete, false);
  assert.ok(result.diagnostics.some(d => d.severity === 'warning' && d.form === 'UserForm1'));
});
