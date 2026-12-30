import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVbaEventActions } from '../src/vba-event-actions.mjs';
import { dispatchExcelEvent, enableExcelEvent, enableExcelProcedure, validateAction } from '../src/event-runtime.mjs';

const VBA = `Private Sub cmdValider_Click()
  Worksheets("Ventes").Range("B2").Value = 42
  Call Enregistrer
  MsgBox "Terminé", vbInformation
  Shell "cmd.exe"
End Sub
Public Sub Enregistrer()
  Worksheets("Ventes").Range("B3").Value = "ok"
  Application.Calculate
End Sub`;

function project() {
  const extracted = extractVbaEventActions(VBA, { includeProcedures: true });
  const event = extracted.find(e => e.trigger);
  const proc = extracted.find(e => !e.trigger);
  return {
    excelWorkbook: { sheets: [{ name: 'Ventes', cells: { B2: { value: 0 }, B3: { value: '' }, B4: { value: { value: null, formula: '=B2+1' } } } }] },
    events: [{ id: 'valider', trigger: event.trigger, componentName: 'cmd_valider', status: 'needs_review', actions: event.actions }],
    procedures: [{ name: proc.name, status: 'needs_review', actions: proc.actions }],
  };
}

test('un bouton VBA devient des actions BERKIOS : écriture, appel de procédure du module, message littéral', () => {
  const events = extractVbaEventActions(VBA);
  assert.equal(events.length, 1, 'sans includeProcedures, seuls les événements sont retournés');
  assert.deepEqual(events[0].actions, [
    { type: 'excel-write', sheet: 'Ventes', cell: 'B2', value: 42 },
    { type: 'run-procedure', name: 'Enregistrer' },
    { type: 'ui-message', message: 'Terminé' },
  ]);
  const all = extractVbaEventActions(VBA, { includeProcedures: true });
  assert.deepEqual(all.find(e => e.name === 'Enregistrer').actions, [
    { type: 'excel-write', sheet: 'Ventes', cell: 'B3', value: 'ok' }, { type: 'excel-recalculate' },
  ]);
});

test('un appel vers une procédure inconnue n’est jamais converti en action', () => {
  const [event] = extractVbaEventActions('Private Sub b_Click()\n  Call Inconnue\n  Supprimer\nEnd Sub');
  assert.deepEqual(event.actions, []);
});

test('rien ne s’exécute avant validation ; l’événement et la procédure doivent être activés', () => {
  const p = project();
  assert.equal(dispatchExcelEvent(p, 'ui.click', { componentName: 'cmd_valider' }).results[0].status, 'needs_review');
  enableExcelEvent(p, 'valider');
  const first = dispatchExcelEvent(p, 'ui.click', { componentName: 'cmd_valider' });
  const call = first.results[0].actions.find(a => a.type === 'run-procedure');
  assert.equal(call.status, 'rejected');
  assert.match(call.reason, /non activée/);
  assert.equal(p.excelWorkbook.sheets[0].cells.B3.value, '', 'la procédure non validée n’a rien écrit');
  enableExcelProcedure(p, 'enregistrer');
  const second = dispatchExcelEvent(p, 'ui.click', { componentName: 'cmd_valider' });
  assert.deepEqual(second.results[0].actions.map(a => a.status), ['ok', 'ok', 'ok']);
  assert.equal(second.results[0].actions[2].result.message, 'Terminé');
  assert.equal(p.excelWorkbook.sheets[0].cells.B3.value, 'ok');
  assert.equal(p.excelWorkbook.sheets[0].cells.B4.value.calculatedValue, 43);
});

test('les appels récursifs de procédures sont bornés', () => {
  const p = { procedures: [
    { name: 'A', status: 'enabled', actions: [{ type: 'run-procedure', name: 'B' }] },
    { name: 'B', status: 'enabled', actions: [{ type: 'run-procedure', name: 'A' }] },
  ], events: [{ id: 'e', trigger: 'ui.click', status: 'enabled', actions: [{ type: 'run-procedure', name: 'A' }] }] };
  const result = dispatchExcelEvent(p, 'ui.click');
  assert.match(JSON.stringify(result), /Profondeur maximale/);
});

test('une action invalide est refusée à la validation, à l’activation et à l’exécution', () => {
  const bad = [
    { type: 'run-vba', code: 'danger' },
    { type: 'excel-write', sheet: 'Ventes', cell: 'B2', value: { toString: 'x' } },
    { type: 'excel-write', sheet: 'Ventes', cell: 'B2; DROP', value: 1 },
    { type: 'excel-write', sheet: '', cell: 'B2', value: 1 },
    { type: 'run-procedure', name: 'a.b' },
    { type: 'ui-message', message: 42 },
  ];
  for (const action of bad) assert.notEqual(validateAction(action), null, JSON.stringify(action));
  const p = { excelWorkbook: { sheets: [{ name: 'Ventes', cells: { B2: { value: 0 } } }] }, events: [{ id: 'x', trigger: 'ui.click', status: 'needs_review', actions: bad }] };
  assert.throws(() => enableExcelEvent(p, 'x'), /valides/);
  p.events[0].status = 'enabled';
  const out = dispatchExcelEvent(p, 'ui.click').results[0].actions;
  assert.ok(out.every(a => a.status === 'rejected'));
  assert.equal(p.excelWorkbook.sheets[0].cells.B2.value, 0);
});

test('l’échec d’une action n’interrompt ni ne masque les autres actions', () => {
  const p = { excelWorkbook: { sheets: [{ name: 'Ventes', cells: { B2: { value: 0 } } }] }, events: [{ id: 'x', trigger: 'ui.click', status: 'enabled', actions: [
    { type: 'excel-write', sheet: 'Absente', cell: 'A1', value: 1 },
    { type: 'excel-write', sheet: 'Ventes', cell: 'B2', value: 5 },
  ] }] };
  const out = dispatchExcelEvent(p, 'ui.click').results[0].actions;
  assert.equal(out[0].status, 'error');
  assert.match(out[0].reason, /Feuille introuvable/);
  assert.equal(out[1].status, 'ok');
  assert.equal(p.excelWorkbook.sheets[0].cells.B2.value, 5);
});
