import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeProject, generateFlutterProject } from '../generator.mjs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const base = () => ({
  schemaVersion: '1.3', name: 'Dashboard ventes', mode: 'standalone', targets: ['windows'],
  dataModels: [{ id: 'sales', name: 'Ventes', persistence: 'sqlite', fields: [
    { name: 'month', type: 'string' }, { name: 'amount', type: 'number' }
  ] }],
  widgets: [
    { id: 'chart-sales', type: 'chart', name: 'chartSales', text: 'Ventes par mois', chartKind: 'line', chartDataModelId: 'sales', chartLabelField: 'month', chartValueField: 'amount' },
    { id: 'kpi-total', type: 'kpi', name: 'totalSales', text: 'Total ventes', kpiDataModelId: 'sales', kpiField: 'amount', kpiAggregation: 'sum', kpiUnit: 'FC' }
  ]
});

test('contrat : graphiques et KPI peuvent référencer un modèle SQLite et des champs valides', () => {
  const result = analyzeProject(base());
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test('contrat : une source de graphique inconnue est refusée', () => {
  const project = base();
  project.widgets[0].chartDataModelId = 'missing';
  const result = analyzeProject(project);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /Modèle « missing » introuvable pour le graphique/);
});

test('contrat : les champs non numériques sont refusés pour les valeurs du graphique et le KPI', () => {
  const project = base();
  project.widgets[0].chartValueField = 'month';
  project.widgets[1].kpiField = 'month';
  const result = analyzeProject(project);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /doit être numérique/);
});

test('génération Flutter : le runtime relit les enregistrements et applique les agrégations KPI', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-data-chart-'));
  try {
    await generateFlutterProject(base(), dir);
    const dart = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    assert.match(dart, /future: _readRecords\(modelId\)/);
    assert.match(dart, /chartLabelField/);
    assert.match(dart, /chartValueField/);
    assert.match(dart, /'avg' => numbers\.reduce/);
    assert.match(dart, /'count'\)/);
    assert.match(dart, /Widget _chartCard/);
    assert.match(dart, /Widget _kpiCard/);
    assert.match(dart, /Actualiser les données/);
    assert.match(dart, /Widget _dataErrorCard/);
    assert.match(dart, /onRefresh: \(\) \{ if \(mounted\) setState/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('v0.7.117 : KPI/graphique acceptent les types numériques du Studio (INTEGER, DECIMAL, CURRENCY…)', () => {
  const project = base();
  project.dataModels[0].fields[1].type = 'DECIMAL';
  assert.equal(analyzeProject(project).ok, true);
  project.dataModels[0].fields[1].type = 'TEXT';
  assert.equal(analyzeProject(project).ok, false);
});

test('v0.7.117 : les colonnes configurées du tableau sont transmises à l’application Flutter', async () => {
  const project = base();
  project.widgets.push({ id: 'tbl', type: 'table', name: 'tbl', text: 'T', binding: { modelId: 'sales', field: 'amount' }, tableColumns: ['month'], tableSearchable: true, tableSortable: false });
  const out = await mkdtemp(path.join(os.tmpdir(), 'berkios-tbl-'));
  try {
    await generateFlutterProject(project, out);
    const dart = await readFile(path.join(out, 'lib', 'main.dart'), 'utf8');
    assert.match(dart, /\\"tableColumns\\":\[\\"month\\"\]/);
    assert.match(dart, /\\"tableSearchable\\":true/);
    assert.match(dart, /\\"tableSortable\\":false/);
  } finally { await rm(out, { recursive: true, force: true }); }
});

test('v0.7.117 : onglets, fenêtres modales et confirmations sont générés pour Flutter', async () => {
  const project = base();
  project.widgets.push(
    { id: 'tabs', type: 'panel', name: 'tabs', componentId: 'layout.tabscontainer', text: 'Fiche', options: ['A | un', 'B | deux'], activeTab: 1 },
    { id: 'vtabs', type: 'panel', name: 'vtabs', componentId: 'layout.panneau.onglets.verticaux', options: ['X', 'Y'] },
    { id: 'dlg', type: 'panel', name: 'dlg', componentId: 'layout.boite.dialogue.confirmation', text: 'Supprimer', options: ['Sûr ?', 'Oui', 'Non'], dialogOpen: false },
    { id: 'modal', type: 'panel', name: 'modal', componentId: 'layout.modaldialog', options: ['Corps'], dialogOpen: true },
    { id: 'inTab', type: 'label', name: 'inTab', text: 'Dans B', hostId: 'tabs', hostTab: 1 },
  );
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-containers-'));
  try {
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    for (const re of [/_isTabsWidget\(w\)/, /_isDialogWidget\(w\)/, /_hostedHidden\(iface, widgets, w\)/, /_layerOf\(widgets, w\)/, /tabSelection\[key\] = i/, /closeWith\(confirm \? 'submit' : 'blur'\)/, /\\"hostId\\":\\"tabs\\"/, /\\"dialogOpen\\":true/, /\\"activeTab\\":1/])
      assert.match(dart, re);
    assert.equal(analyzeProject(project).ok, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
