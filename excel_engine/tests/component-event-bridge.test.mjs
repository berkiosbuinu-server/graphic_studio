import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertWorkbook } from '../src/converter.mjs';
import { enableExcelEvent } from '../src/event-runtime.mjs';
import { writeZip } from './fixtures/zip-writer.mjs';
import {
  linkExcelEventsToComponents, bindExcelEventToComponent, handleComponentEvent, collectInterfaceComponents,
  describeExcelEventLinks, resolveCellBinding, normalizeComponentName,
} from '../src/component-event-bridge.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const FRM = path.join(here, 'fixtures', 'frmClient.frm');

/* ------------------------------------------------------------------ import réel : UserForm + module VBA */
function fakeXlsx() {
  const wb = { SheetNames: ['Ventes'], Sheets: { Ventes: { '!ref': 'A1:B2', A1: { t: 'n', v: 2 }, B1: { t: 'n', v: 4, f: 'A1*2' } } }, Workbook: { Sheets: [{ name: 'Ventes', Hidden: 0 }] } };
  return { readFile: () => wb, utils: { encode_range: () => 'A1:B2' } };
}
function importProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-'));
  const main = path.join(dir, 'ventes.xlsx');
  fs.writeFileSync(main, writeZip({ 'xl/workbook.xml': '<workbook><sheets/></workbook>' }));
  const bas = path.join(dir, 'Module1.bas');
  fs.writeFileSync(bas, 'Private Sub btnInconnu_Click()\n  MsgBox "Salut"\nEnd Sub\n');
  const out = convertWorkbook(main, { xlsx: fakeXlsx(), write: false, userFormSources: [FRM], vbaSources: [bas] });
  fs.rmSync(dir, { recursive: true, force: true });
  return out.project;
}

test('import : l’événement d’un contrôle de UserForm est relié au composant généré, sans être activé', () => {
  const project = importProject();
  const form = project.interfaces.find(i => i.sourceForm === 'frmClient');
  assert.ok(form, 'l’interface du formulaire garde le nom VBA du UserForm');
  const click = project.events.find(e => e.formName === 'frmClient' && /enregistrer/i.test(e.name));
  assert.equal(click.componentBinding.status, 'resolved');
  assert.equal(click.componentId, form.widgets.find(w => w.type === 'button').id);
  assert.equal(click.status, 'needs_review', 'la résolution n’active jamais un événement');
  assert.equal(project.excelTranslation.eventLinks.resolved, 1);
});
test('import : un événement dont le contrôle n’existe pas reste non résolu, avec diagnostic (rien n’est deviné)', () => {
  const project = importProject();
  const orphan = project.events.find(e => /inconnu/i.test(e.name));
  assert.equal(orphan.componentBinding.status, 'unresolved');
  assert.equal(orphan.componentId, undefined);
  assert.equal(project.excelTranslation.eventLinks.unresolved, 1);
  assert.equal(project.excelTranslation.requiresReview, true);
});

/* ------------------------------------------------------------------ résolution */
const iface = (id, widgets, extra = {}) => ({ id, name: id, widgets: widgets.map(([name, type = 'button']) => ({ id: `${id}__${name}`, name, type, text: '', visible: true })), ...extra });
const ev = (over = {}) => ({ id: 'e1', name: 'x_Click', trigger: 'ui.click', status: 'needs_review', actions: [{ type: 'ui-message', message: 'ok' }], ...over });

test('normalizeComponentName suit la convention du générateur', () => {
  assert.equal(normalizeComponentName('btnEnregistrer'), 'btn_enregistrer');
  assert.equal(normalizeComponentName('Bouton Été'), 'bouton_ete');
});
test('résolution : unique, introuvable, ambiguë ; le formulaire restreint la recherche', () => {
  const interfaces = [iface('if_a', [['ok'], ['annuler']], { sourceForm: 'frmA' }), iface('if_b', [['ok']], { sourceForm: 'frmB' })];
  const project = { events: [ev({ id: '1', componentName: 'ok', formName: 'frmB' }), ev({ id: '2', componentName: 'ok' }), ev({ id: '3', componentName: 'absent' }), ev({ id: '4', trigger: 'application.start' })] };
  const r = linkExcelEventsToComponents(project, interfaces);
  assert.deepEqual([r.resolved, r.ambiguous, r.unresolved, r.skipped], [1, 1, 1, 1]);
  assert.equal(project.events[0].componentId, 'if_b__ok');
  assert.equal(project.events[1].componentBinding.status, 'ambiguous');
  assert.deepEqual(project.events[1].componentBinding.candidates, ['if_a__ok', 'if_b__ok']);
  assert.equal(project.events[1].componentId, undefined);
  assert.deepEqual(r.diagnostics.map(d => d.code), ['EXCEL_EVENT_COMPONENT_AMBIGUOUS', 'EXCEL_EVENT_COMPONENT_UNRESOLVED']);
  assert.deepEqual(linkExcelEventsToComponents(project, interfaces).resolved, 1, 'idempotent');
});
test('association manuelle d’un événement ambigu ; refus d’un composant ou d’un événement inconnu', () => {
  const interfaces = [iface('if_a', [['ok']]), iface('if_b', [['ok']])];
  const project = { events: [ev({ componentName: 'ok' }), ev({ id: 'start', trigger: 'application.start' })] };
  linkExcelEventsToComponents(project, interfaces);
  bindExcelEventToComponent(project, 'e1', 'if_b__ok', interfaces);
  assert.deepEqual([project.events[0].componentId, project.events[0].componentBinding.manual, project.events[0].status], ['if_b__ok', true, 'needs_review']);
  assert.throws(() => bindExcelEventToComponent(project, 'e1', 'nope', interfaces), /Composant introuvable/);
  assert.throws(() => bindExcelEventToComponent(project, 'zzz', 'if_b__ok', interfaces), /Événement introuvable/);
  assert.throws(() => bindExcelEventToComponent(project, 'start', 'if_b__ok', interfaces), /Seuls les événements UI/);
});

/* ------------------------------------------------------------------ exécution depuis un composant */
function runtimeFixture() {
  const interfaces = [iface('if_frm', [['btn_valider'], ['lbl_statut', 'label'], ['txt_qte', 'input']], { sourceForm: 'frmVente' }), iface('if_autre', [['btn_valider']])];
  interfaces[0].widgets[2].excelBinding = { worksheet: 'Ventes', address: 'A1' }; // forme Studio
  const project = {
    excelWorkbook: { activeSheet: 'Ventes', sheets: [{ name: 'Ventes', cells: { A1: { type: 'n', value: 2 }, B1: { type: 'n', value: { value: null, formula: '=A1*10' } }, C1: { type: 's', value: '' } } }] },
    events: [
      ev({ id: 'valider', componentName: 'btn_valider', formName: 'frmVente', actions: [{ type: 'excel-write', sheet: 'Ventes', cell: 'C1', value: 'validé' }, { type: 'ui-set-property', componentName: 'lbl_statut', property: 'caption', value: 'Enregistré' }, { type: 'ui-message', message: 'Terminé' }] }),
      ev({ id: 'qte', trigger: 'ui.change', componentName: 'txt_qte', actions: [{ type: 'ui-set-property', componentName: 'lbl_statut', property: 'caption', value: 'Quantité modifiée' }] }),
    ],
  };
  linkExcelEventsToComponents(project, interfaces);
  return { project, interfaces };
}
const widget = (interfaces, id) => collectInterfaceComponents(interfaces).find(w => w.id === id);

test('un clic sur un composant n’exécute rien tant que l’événement n’est pas activé', () => {
  const { project, interfaces } = runtimeFixture();
  const r = handleComponentEvent(project, interfaces, { componentId: 'if_frm__btn_valider', event: 'click' });
  assert.deepEqual(r.pending, ['valider']);
  assert.deepEqual(r.changes, []);
  assert.deepEqual(r.messages, []);
  assert.equal(project.excelWorkbook.sheets[0].cells.C1.value, '');
});
test('un clic sur un composant déclenche l’événement activé : cellule, composant cible et message', () => {
  const { project, interfaces } = runtimeFixture();
  enableExcelEvent(project, 'valider');
  const r = handleComponentEvent(project, interfaces, { componentId: 'if_frm__btn_valider', event: 'click' });
  assert.equal(r.status, 'ok');
  assert.equal(project.excelWorkbook.sheets[0].cells.C1.value, 'validé');
  assert.equal(widget(interfaces, 'if_frm__lbl_statut').text, 'Enregistré');
  assert.deepEqual(r.changes.filter(c => c.property === 'text'), [{ componentId: 'if_frm__lbl_statut', property: 'text', from: '', to: 'Enregistré' }]);
  assert.deepEqual(r.messages, ['Terminé']);
});
test('le même nom de bouton dans une autre interface ne déclenche pas l’événement', () => {
  const { project, interfaces } = runtimeFixture();
  enableExcelEvent(project, 'valider');
  const r = handleComponentEvent(project, interfaces, { componentId: 'if_autre__btn_valider', event: 'click' });
  assert.equal(r.dispatches[0].matched, 0);
  assert.equal(widget(interfaces, 'if_frm__lbl_statut').text, '');
});
test('un changement de valeur écrit la cellule liée (liaison Studio), recalcule, puis déclenche ui.change', () => {
  const { project, interfaces } = runtimeFixture();
  enableExcelEvent(project, 'qte');
  const r = handleComponentEvent(project, interfaces, { componentId: 'if_frm__txt_qte', event: 'change', value: 5 });
  assert.equal(r.status, 'ok');
  assert.deepEqual([r.write.sheet, r.write.cell, r.write.previous, r.write.value], ['Ventes', 'A1', 2, 5]);
  assert.equal(project.excelWorkbook.sheets[0].cells.B1.value.calculatedValue, 50);
  assert.equal(widget(interfaces, 'if_frm__lbl_statut').text, 'Quantité modifiée');
  assert.deepEqual(widget(interfaces, 'if_frm__txt_qte').excelBinding, { worksheet: 'Ventes', address: 'A1' }, 'la forme Studio de la liaison est conservée');
  assert.equal(widget(interfaces, 'if_frm__txt_qte').props.value, 5);
});
test('un changement sans liaison cellule ou une interaction inconnue ne plantent pas', () => {
  const { project, interfaces } = runtimeFixture();
  const r = handleComponentEvent(project, interfaces, { componentId: 'if_frm__btn_valider', event: 'change', value: 1 });
  assert.equal(r.status, 'ok');
  assert.equal(handleComponentEvent(project, interfaces, { componentId: 'if_frm__btn_valider', event: 'hover' }).status, 'ignored');
  assert.throws(() => handleComponentEvent(project, interfaces, { componentId: 'fantome', event: 'click' }), /Composant introuvable/);
});
test('une liaison en plage ou sans feuille connue est ignorée, jamais devinée', () => {
  assert.equal(resolveCellBinding({ excelBinding: { address: 'A1:B3' } }, { excelWorkbook: { sheets: [{ name: 'S' }] } }), null);
  assert.equal(resolveCellBinding({ excelBinding: { address: 'b2' } }), null);
  assert.deepEqual(resolveCellBinding({ excelBinding: { address: '$b$2' } }, { excelWorkbook: { sheets: [{ name: 'S' }] } }), { sheet: 'S', cell: 'B2', property: 'value', mode: 'two-way' });
  const { project, interfaces } = runtimeFixture();
  widget(interfaces, 'if_frm__txt_qte').excelBinding = { worksheet: 'Ventes', address: 'A1:B3' };
  assert.equal(handleComponentEvent(project, interfaces, { componentId: 'if_frm__txt_qte', event: 'change', value: 9 }).write, null);
  assert.equal(project.excelWorkbook.sheets[0].cells.A1.value, 2, 'aucune écriture');
});
test('describeExcelEventLinks indique ce qui peut être activé', () => {
  const { project } = runtimeFixture();
  project.events.push(ev({ id: 'orphelin', componentName: 'fantome' }), ev({ id: 'vide', trigger: 'application.start', actions: [] }));
  linkExcelEventsToComponents(project, [iface('if_x', [])]);
  const byId = Object.fromEntries(describeExcelEventLinks(project).map(d => [d.id, d]));
  assert.equal(byId.orphelin.activatable, false);
  assert.equal(byId.orphelin.component, 'unresolved');
  assert.equal(byId.vide.activatable, false);
  assert.equal(byId.vide.component, 'not-applicable');
});
