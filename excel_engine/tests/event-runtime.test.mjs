import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchExcelEvent, enableExcelEvent } from '../src/event-runtime.mjs';

function fixture() {
  return {
    excelWorkbook: { sheets: [{ name: 'Ventes', cells: { A1: { value: 2 }, A2: { value: 5 }, B1: { value: { value: null, formula: '=SUM(A1:A2)' } } } }] },
    excelTables: [],
    events: [{ id: 'change-total', trigger: 'sheet.change', sheet: 'Ventes', status: 'enabled', actions: [{ type: 'excel-recalculate' }] }]
  };
}

test('déclenche un événement déclaré et recalcule les formules', () => {
  const project = fixture();
  const result = dispatchExcelEvent(project, 'sheet.change', { sheet: 'Ventes' }, { recalculateAfterEvent: true });
  assert.equal(result.matched, 1);
  assert.equal(result.results[0].status, 'dispatched');
  assert.equal(project.excelWorkbook.sheets[0].cells.B1.value.calculatedValue, 7);
});

test('ne lance pas les événements non validés et refuse les déclencheurs arbitraires', () => {
  const project = fixture();
  project.events[0].status = 'needs_review';
  const result = dispatchExcelEvent(project, 'sheet.change', { sheet: 'Ventes' });
  assert.equal(result.results[0].status, 'needs_review');
  assert.throws(() => dispatchExcelEvent(project, 'javascript.eval', {}), /non autorisé/);
});

test('activation exige des actions explicitement autorisées', () => {
  const project = fixture();
  project.events.push({ id: 'unsafe', trigger: 'ui.click', status: 'needs_review', actions: [{ type: 'run-vba', code: 'danger' }] });
  assert.throws(() => enableExcelEvent(project, 'unsafe'), /actions BERKIOS autorisées/);
  assert.deepEqual(enableExcelEvent(project, 'change-total'), { id: 'change-total', status: 'enabled' });
});

test('un événement UI validé peut modifier une propriété autorisée du contrôle cible', () => {
  const project = { events: [{ id: 'save-click', trigger: 'ui.click', componentName: 'cmd_save', formName: 'frmClient', status: 'enabled', actions: [
    { type: 'ui-set-property', componentName: 'lbl_status', property: 'caption', value: 'Enregistré' },
    { type: 'ui-set-property', componentName: 'txt_code', property: 'value', value: 123 },
  ] }] };
  const components = [
    { id: 'if_frm_client__lbl_status', name: 'lbl_status', text: '' },
    { id: 'if_frm_client__txt_code', name: 'txt_code', props: { value: '' } },
  ];
  const result = dispatchExcelEvent(project, 'ui.click', { componentName: 'cmd_save', formName: 'frmClient' }, { components });
  assert.equal(result.results[0].status, 'dispatched');
  assert.equal(components[0].text, 'Enregistré');
  assert.equal(components[1].props.value, 123);
});

test('les événements UI rejettent une propriété non autorisée', () => {
  const project = { events: [{ id: 'bad', trigger: 'ui.click', status: 'enabled', actions: [{ type: 'ui-set-property', componentName: 'x', property: '__proto__', value: 'x' }] }] };
  const result = dispatchExcelEvent(project, 'ui.click', {}, { components: [{ name: 'x' }] });
  assert.equal(result.results[0].actions[0].status, 'rejected');
});
