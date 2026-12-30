import test from 'node:test';
import assert from 'node:assert/strict';
import { bindRuntimeMacros } from '../src/runtime-macro-binding.mjs';

test('binds original VBA entry points without generating scripts', () => {
  const project = {
    excelTranslation: { macros: [{ sourceFile: 'ModuleStock.bas', name: 'ModuleStock', source: 'Public Sub EnregistrerProduit()\nEnd Sub' }] },
    interfaces: [{ id: 'stock', widgets: [{ id: 'save', name: 'Enregistrer', excelDrawing: { macro: 'ModuleStock.EnregistrerProduit' } }] }],
    events: [{ name: 'Workbook_Open', trigger: 'load' }],
  };
  const result = bindRuntimeMacros(project);
  assert.equal(result.procedures, 1);
  assert.deepEqual(project.interfaces[0].widgets[0].runtimeAction, {
    engine: 'berkios-excel-runtime', type: 'macro', entry: 'ModuleStock.EnregistrerProduit',
  });
  assert.equal(project.interfaces[0].widgets[0].script, undefined);
  assert.equal(project.runApp.execution.transpileVba, false);
  assert.equal(project.runApp.vba.modules[0].source.includes('Sub EnregistrerProduit'), true);
});


test('binds workbook and sheet events to their original VBA procedure', () => {
  const project = {
    excelTranslation: { macros: [{
      sourceFile: 'ThisWorkbook.cls',
      moduleName: 'ThisWorkbook',
      source: 'Private Sub Workbook_Open()\\nEnd Sub',
    }] },
    interfaces: [],
    events: [{ name: 'Workbook_Open', trigger: 'load', sourceFile: 'ThisWorkbook.cls' }],
  };
  const result = bindRuntimeMacros(project);
  assert.equal(result.eventBindings.length, 1);
  assert.deepEqual(project.events[0].runtimeAction, {
    engine: 'berkios-excel-runtime', type: 'macro', entry: 'ThisWorkbook.Workbook_Open',
  });
  assert.equal(project.events[0].executionMode, 'runtime');
});
