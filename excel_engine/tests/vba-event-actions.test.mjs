import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVbaEventActions } from '../src/vba-event-actions.mjs';
import { dispatchExcelEvent, enableExcelEvent } from '../src/event-runtime.mjs';

test('extrait seulement les écritures littérales qualifiées par une feuille et le recalcul', () => {
  const events = extractVbaEventActions(`Private Sub Workbook_Open()\n  Worksheets("Ventes").Range("B2").Value = 42\n  Application.Calculate\nEnd Sub`);
  assert.equal(events.length, 1);
  assert.equal(events[0].trigger, 'application.start');
  assert.deepEqual(events[0].actions, [
    { type: 'excel-write', sheet: 'Ventes', cell: 'B2', value: 42 },
    { type: 'excel-recalculate' },
  ]);
  assert.equal(events[0].status, 'needs_review');
});

test('laisse les écritures dynamiques ou sur feuille implicite en revue manuelle', () => {
  const events = extractVbaEventActions(`Private Sub Worksheet_Change(ByVal Target As Range)\n  Range("A1").Value = Target.Value\nEnd Sub`);
  assert.equal(events[0].actions.length, 0);
  assert.equal(events[0].diagnostics[0].code, 'VBA_EVENT_IMPLICIT_SHEET');
});

test('les actions extraites restent en attente de validation explicite avant exécution', () => {
  const project = {
    excelWorkbook: { sheets: [{ name: 'Ventes', cells: { B2: { value: 0 } } }] },
    events: [{ id: 'open', trigger: 'application.start', status: 'needs_review', actions: [{ type: 'excel-write', sheet: 'Ventes', cell: 'B2', value: 42 }] }],
  };
  assert.equal(dispatchExcelEvent(project, 'application.start').results[0].status, 'needs_review');
  enableExcelEvent(project, 'open');
  dispatchExcelEvent(project, 'application.start');
  assert.equal(project.excelWorkbook.sheets[0].cells.B2.value, 42);
});

test('refuse l’activation d’un événement sans action', () => {
  const project = { events: [{ id: 'empty', trigger: 'ui.click', status: 'needs_review', actions: [] }] };
  assert.throws(() => enableExcelEvent(project, 'empty'), /au moins une action/);
});

test('traduit une affectation littérale de propriété UserForm sans exécuter du VBA', () => {
  const events = extractVbaEventActions(`Private Sub cmdSave_Click()\n  Me.lblStatus.Caption = "Enregistré"\n  Me.txtCode.Value = 123\nEnd Sub`);
  assert.equal(events.length, 1);
  assert.equal(events[0].trigger, 'ui.click');
  assert.deepEqual(events[0].actions, [
    { type: 'ui-set-property', componentName: 'lbl_status', property: 'caption', value: 'Enregistré' },
    { type: 'ui-set-property', componentName: 'txt_code', property: 'value', value: 123 },
  ]);
});

test('refuse une affectation dynamique de propriété UserForm', () => {
  const events = extractVbaEventActions(`Private Sub cmdSave_Click()\n  Me.lblStatus.Caption = Me.txtName.Value\nEnd Sub`);
  assert.equal(events[0].actions.length, 0);
  assert.equal(events[0].diagnostics[0].code, 'VBA_EVENT_UI_DYNAMIC_PROPERTY');
});

test('reconnaît les événements UserForm et les événements de contrôles au-delà de Click/Change', () => {
  const events = extractVbaEventActions(`Private Sub UserForm_Initialize()\n  Me.txtName.Value = "Nouveau"\nEnd Sub\nPrivate Sub txtName_BeforeUpdate(ByVal Cancel As MSForms.ReturnBoolean)\n  Cancel = (Me.txtName.Value = "")\nEnd Sub`);
  assert.equal(events.length, 2);
  assert.equal(events[0].trigger, 'ui.initialize');
  assert.equal(events[1].trigger, 'ui.change');
  assert.equal(events[1].diagnostics[0].code, 'VBA_EVENT_STATEMENT_NOT_MAPPED');
  assert.equal(events[1].diagnostics[0].source, 'Cancel = (Me.txtName.Value = "")');
});

test('ne laisse plus disparaître silencieusement une instruction d’événement non prise en charge', () => {
  const events = extractVbaEventActions(`Private Sub cmdSave_Click()\n  Call EnregistrerFacture(Me.txtNumero.Value)\nEnd Sub`);
  assert.equal(events.length, 1);
  assert.equal(events[0].diagnostics.length, 1);
  assert.equal(events[0].diagnostics[0].code, 'VBA_EVENT_STATEMENT_NOT_MAPPED');
});
