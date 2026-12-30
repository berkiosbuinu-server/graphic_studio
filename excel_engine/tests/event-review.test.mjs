import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEventReview, setExcelEventState, setExcelProcedureState, associateExcelEvent, describeAction } from '../src/event-review.mjs';
import { linkExcelEventsToComponents, handleComponentEvent } from '../src/component-event-bridge.mjs';

const iface = (id, names) => ({ id, name: id.toUpperCase(), widgets: names.map(n => ({ id: `${id}__${n}`, name: n, type: 'button', text: '', visible: true })) });
function fixture() {
  const interfaces = [iface('a', ['ok', 'annuler']), iface('b', ['ok'])];
  const project = {
    interfaces, excelWorkbook: { sheets: [{ name: 'S', cells: { C1: { type: 's', value: '' } } }] },
    procedures: [{ name: 'Init', status: 'needs_review', actions: [{ type: 'excel-write', sheet: 'S', cell: 'C1', value: 'x' }] }, { name: 'Vide', status: 'needs_review', actions: [] }],
    events: [
      { id: 'e1', name: 'ok_Click', trigger: 'ui.click', componentName: 'ok', status: 'needs_review', actions: [{ type: 'ui-message', message: 'salut' }] },
      { id: 'e2', name: 'annuler_Click', trigger: 'ui.click', componentName: 'annuler', status: 'needs_review', actions: [{ type: 'run-procedure', name: 'Init' }] },
      { id: 'e3', name: 'Workbook_Open', trigger: 'application.start', status: 'needs_review', actions: [{ type: 'excel-write', sheet: 'S', cell: 'C1', value: 'ouvert' }] },
      { id: 'e4', name: 'x_Click', trigger: 'ui.click', componentName: 'absent', status: 'needs_review', actions: [{ type: 'ui-message', message: 'x' }] },
      { id: 'e5', name: 'vide', trigger: 'application.start', status: 'needs_review', actions: [] },
    ],
  };
  linkExcelEventsToComponents(project, interfaces);
  return project;
}
const row = (r, id) => r.events.find(e => e.id === id);

test('la revue indique, par événement, cible, actions, code BERKIOS et possibilité d’activation', () => {
  const p = fixture(); const r = buildEventReview(p, p);
  assert.equal(r.summary.events, 5); assert.equal(r.summary.needsReview, 5);
  assert.equal(row(r, 'e1').componentStatus, 'ambiguous'); assert.equal(row(r, 'e1').canEnable, false);
  assert.match(row(r, 'e1').blockedReason, /composant/);
  assert.equal(row(r, 'e2').componentStatus, 'resolved'); assert.equal(row(r, 'e2').canEnable, true);
  assert.deepEqual(row(r, 'e2').actions, ['Appeler la procédure Init']);
  assert.match(row(r, 'e3').code, /^quand chargement/); assert.equal(row(r, 'e3').canEnable, true);
  assert.equal(row(r, 'e4').componentStatus, 'unresolved');
  assert.equal(row(r, 'e5').canEnable, false); assert.match(row(r, 'e5').blockedReason, /Aucune action/);
  assert.equal(r.procedures.find(x => x.name === 'Vide').canEnable, false);
  assert.ok(row(r, 'e4').componentOptions.some(o => o.label === 'A › ok'));
});

test('activation : refusée sans composant résolu, acceptée sinon, désactivable', () => {
  const p = fixture();
  assert.throws(() => setExcelEventState(p, 'e1', 'enabled'), /composant/);
  assert.throws(() => setExcelEventState(p, 'e5', 'enabled'), /au moins une action/);
  assert.equal(setExcelEventState(p, 'e3', 'enabled').status, 'enabled');
  assert.equal(buildEventReview(p, p).summary.enabled, 1);
  assert.equal(setExcelEventState(p, 'e3', 'disabled').status, 'disabled');
  assert.equal(buildEventReview(p, p).summary.disabled, 1);
  assert.throws(() => setExcelEventState(p, 'zzz', 'enabled'), /introuvable/);
  assert.throws(() => setExcelEventState(p, 'e3', 'autre'), /inconnu/);
});

test('association manuelle d’un événement ambigu puis activation ; un événement activé repasse à valider si sa cible change', () => {
  const p = fixture();
  associateExcelEvent(p, 'e1', 'b__ok', p);
  assert.equal(row(buildEventReview(p, p), 'e1').componentStatus, 'resolved');
  setExcelEventState(p, 'e1', 'enabled');
  associateExcelEvent(p, 'e1', 'a__ok', p);
  assert.equal(p.events[0].status, 'needs_review');
});

test('procédure : activation requise pour que run-procedure s’exécute (de bout en bout)', () => {
  const p = fixture();
  setExcelEventState(p, 'e2', 'enabled');
  let r = handleComponentEvent(p, p, { componentId: 'a__annuler', event: 'click' });
  assert.equal(p.excelWorkbook.sheets[0].cells.C1.value, '', 'procédure non activée : rien n’est écrit');
  setExcelProcedureState(p, 'Init', 'enabled');
  r = handleComponentEvent(p, p, { componentId: 'a__annuler', event: 'click' });
  assert.equal(p.excelWorkbook.sheets[0].cells.C1.value, 'x');
  assert.throws(() => setExcelProcedureState(p, 'Vide', 'enabled'), /au moins une action/);
});

test('describeAction signale une action non autorisée', () => {
  assert.match(describeAction({ type: 'shell' }), /^⚠ shell/);
  assert.equal(describeAction({ type: 'excel-recalculate' }), 'Recalculer le classeur');
});
