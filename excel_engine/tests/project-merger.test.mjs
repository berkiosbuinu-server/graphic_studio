import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeBerkiosProject } from '../src/project-merger.mjs';

function generated() {
  return { name: 'Excel importé', description: 'Classeur', interfaces: [{ id: 'ventes', name: 'Ventes', widgets: [{ id: 'title', type: 'label' }] }], dataModels: [{ id: 'ventes', fields: [] }], events: [], excelImport: { sourceFile: 'ventes.xlsx' } };
}

test('fusionne un projet BERKIOS historique avec canvas/widgets sans remplacer les interfaces Excel', () => {
  const result = mergeBerkiosProject(generated(), {
    name: 'Projet existant', canvas: { width: 900, height: 600 },
    widgets: [{ id: 'title', type: 'button', text: 'Ouvrir' }, { id: 'save', type: 'button' }],
    dataModels: [{ id: 'clients', fields: [{ name: 'nom', type: 'TEXT' }] }],
    events: [{ id: 'click1', name: 'Click', trigger: 'onClick' }],
  }, '/tmp/projet.berkios.json');
  assert.equal(result.interfaces.length, 2);
  assert.equal(result.interfaces[0].name, 'Ventes');
  assert.equal(result.interfaces[1].name, 'Projet existant');
  assert.notEqual(result.interfaces[0].widgets[0].id, result.interfaces[1].widgets[0].id);
  assert.equal(result.dataModels.length, 2);
  assert.equal(result.events[0].sourceProject, 'projet.berkios.json');
  assert.equal(result.excelImport.mergedProject.widgetsAdded, 2);
});

test('ajoute les interfaces existantes et évite les collisions d’identifiants', () => {
  const result = mergeBerkiosProject(generated(), {
    name: 'Projet moderne', interfaces: [{ id: 'ventes', name: 'Écran existant', widgets: [{ id: 'title' }] }],
  });
  assert.equal(result.interfaces.length, 2);
  assert.notEqual(result.interfaces[0].id, result.interfaces[1].id);
  assert.notEqual(result.interfaces[0].widgets[0].id, result.interfaces[1].widgets[0].id);
});
