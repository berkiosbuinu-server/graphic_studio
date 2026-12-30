import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUserForm } from '../src/userform-parser.mjs';
import { generateInterfaces } from '../src/interface-generator.mjs';

test('reconstruit la fenêtre, les champs, la liste et les boutons d’un .frm exporté', () => {
  const source = `
Begin VB.UserForm frmFacture
   Caption = "Nouvelle facture"
   ClientHeight = 3000
   ClientWidth = 5000
   Begin MSForms.TextBox txtClient
      Caption = ""
      Left = 120
      Top = 240
      Width = 900
      Height = 240
      TabIndex = 0
   End
   Begin MSForms.ComboBox cboModePaiement
      Caption = "Mode de paiement"
      Left = 120
      Top = 600
      Width = 1200
      Height = 240
      TabIndex = 1
   End
   Begin MSForms.ListBox lstArticles
      Left = 120
      Top = 900
      Width = 2400
      Height = 800
      TabIndex = 2
   End
   Begin MSForms.CommandButton cmdValider
      Caption = "Valider"
      Left = 120
      Top = 1800
      Width = 900
      Height = 300
      TabIndex = 3
   End
End
Private Sub cmdValider_Click()
    Unload Me
End Sub
`;
  const form = parseUserForm(source, 'frmFacture.frm');
  assert.equal(form.ok, true);
  assert.equal(form.name, 'frmFacture');
  assert.equal(form.caption, 'Nouvelle facture');
  assert.ok(form.width > 0 && form.height > 0);
  assert.deepEqual(form.controls.map(control => control.type), ['TextBox', 'ComboBox', 'ListBox', 'CommandButton']);
  assert.equal(form.controls[3].caption, 'Valider');
  assert.match(form.handlers.cmdvalider_click, /Unload Me/);
});


test('préserve PasswordChar et propriétés des champs MSForms à l’import', () => {
  const parsed = parseUserForm(`Begin VB.UserForm frmConnexion
    Caption = "Connexion"
    ClientWidth = 4200
    ClientHeight = 2400
    Begin MSForms.TextBox txtMotDePasse
      PasswordChar = "*"
      MaxLength = 32
      Left = 120
      Top = 360
      Width = 1400
      Height = 240
    End
  End`);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.controls[0].design.passwordChar, '*');
  assert.equal(parsed.controls[0].maxLength, 32);
  const generated = generateInterfaces({ sheets: [], userForms: [parsed] });
  const password = generated.interfaces[0].widgets.find(w => w.name === 'txt_mot_de_passe');
  assert.equal(password.inputKind, 'password');
  assert.equal(password.maxLength, 32);
  assert.equal(generated.interfaces[0].kind, 'modal');
});
