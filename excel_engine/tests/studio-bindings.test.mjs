import test from 'node:test';
import assert from 'node:assert/strict';
import { bindExcelComponent, updateExcelFromComponent, executeExcelAction, refreshExcelBindings } from '../src/studio-bindings.mjs';
import { recalculateProject } from '../src/standalone-runtime.mjs';

function fixture() {
  return { excelWorkbook: { sheets: [{ name: 'Ventes', cells: { A1: { value: 4 }, A2: { value: 3 }, B1: { value: { value: null, formula: '=SUM(A1:A2)' } } } }] }, excelTables: [] };
}

test('lie un composant à une cellule et synchronise la saisie', () => {
  const project = fixture();
  const field = { id: 'quantite', props: {}, excelBinding: { sheet: 'Ventes', cell: 'A1', property: 'value', mode: 'two-way' } };
  assert.equal(bindExcelComponent(project, field), 4);
  assert.equal(field.props.value, 4);
  assert.equal(updateExcelFromComponent(project, field, 9), 9);
  assert.equal(field.props.value, 9);
  assert.equal(executeExcelAction(project, { type: 'excel-read', sheet: 'Ventes', cell: 'B1' }), 12);
});

test('rafraîchit toutes les liaisons et refuse une action arbitraire', () => {
  const project = fixture();
  recalculateProject(project);
  const label = { id: 'total', props: {}, excelBinding: { sheet: 'Ventes', cell: 'B1', property: 'text', mode: 'read' } };
  const result = refreshExcelBindings(project, [label]);
  assert.equal(result[0].value, 7);
  assert.equal(label.props.text, 7);
  assert.throws(() => executeExcelAction(project, { type: 'run-vba', code: 'anything' }), /non autorisée/);
  assert.throws(() => updateExcelFromComponent(project, label, 1), /modifiable/);
});
