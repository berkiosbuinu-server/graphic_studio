import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateFlutterProject } from '../generator.mjs';

const project = () => ({
  schemaVersion: '1.3', name: 'Stock', mode: 'standalone', targets: ['windows'],
  dataModels: [{ id: 'prod', name: 'Produit', persistence: 'sqlite', fields: [{ name: 'nom', type: 'TEXT' }, { name: 'qte', type: 'INTEGER' }] }],
  widgets: [
    { id: 'grid', type: 'table', name: 'grid', componentId: 'data.datagrid', text: 'Grille', x: 0, y: 0, width: 400, height: 200, tableColumns: ['Réf', 'Nom'], tableRowsText: 'A1; Clavier\nA2; Souris' },
    { id: 'edit', type: 'table', name: 'edit', componentId: 'data.cellules.modifiables', text: 'Éditable', x: 0, y: 210, width: 400, height: 200, tableEditable: true, binding: { modelId: 'prod', field: 'nom' } },
    { id: 'excel-grid', type: 'table', name: 'excel_grid', componentId: 'data.excel.tableau.cellules', text: 'Stock', x: 0, y: 650, width: 600, height: 260, tableDisplayMode: 'excel', tablePagination: false, tableSearchable: false, tableSortable: false, binding: { modelId: 'prod', field: 'nom' } },
    { id: 'paged-grid', type: 'table', name: 'paged_grid', text: 'Paged', x: 0, y: 920, width: 600, height: 260, tablePagination: true, binding: { modelId: 'prod', field: 'nom' } },
    { id: 'btn', type: 'button', name: 'btn', text: 'OK', x: 0, y: 420, width: 100, height: 40 },
    { id: 'tip', type: 'panel', name: 'tip', componentId: 'layout.tooltip', text: 'Aide', options: ['Cliquez pour valider'], tooltipTargetId: 'btn', tooltipPlacement: 'bottom', x: 0, y: 470, width: 200, height: 44 },
    { id: 'tip2', type: 'panel', name: 'tip2', componentId: 'layout.tooltip', text: 'Info', options: ['Bulle propre'], x: 220, y: 470, width: 200, height: 44 },
    { id: 'pb', type: 'label', name: 'pb', componentId: 'layout.linearprogress', text: 'Avancement', progressValue: 35, progressShowLabel: true, x: 0, y: 520, width: 300, height: 30 },
    { id: 'pb2', type: 'label', name: 'pb2', componentId: 'display.progress.bar', text: 'Chargement', progressIndeterminate: true, x: 0, y: 560, width: 300, height: 30 },
    { id: 'kpi', type: 'kpi', name: 'kpi', componentId: 'layout.carte.donnees.unique', text: 'Stock', kpiDataModelId: 'prod', kpiField: 'qte', kpiAggregation: 'sum', x: 320, y: 0, width: 200, height: 100 },
  ],
});

test('génération Flutter : DataGrid, cellules modifiables, infobulles et progression', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-data-components-'));
  try {
    const result = await generateFlutterProject(project(), dir);
    assert.equal(result.analysis.ok, true, JSON.stringify(result.analysis.errors));
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    for (const re of [
      /_staticRecords\(table\)/, /final excelMode = table\['tableDisplayMode'\] == 'excel'/, /final showActions = showEditAction \|\| showDeleteAction;/, /final pagination = table\['tablePagination'\] == true;/, /RegExp\(r'\\r\?\\n'\)/, /RegExp\(r';\|\\t'\)/, /_tableCell\(context, iface, table, key, modelId, (?:record, field|record, columns\[fieldIndex\]),?(?:\s*isLastCell:)?/,
      /onFieldSubmitted: commit/, /_updateRecord\(modelId, recordId, \{field: value\}\)/,
      /IntrinsicColumnWidth\(\)/, /dataRowMaxHeight: tableRowMaxHeight/, /Text\(shown, softWrap:/, /maxLines: null/,
      /LinearProgressIndicator\(value: indeterminate \? null : percent \/ 100/, /_isProgressWidget\(w\)/,
      /Tooltip\(message: _tooltipText\(attachedTip\)/, /TooltipTriggerMode\.tap/, /_tooltipFor\(iface, id\)/, /join\('\\n'\)/,
      /\\"tableEditable\\":true/, /\\"tableRowsText\\":\\"A1; Clavier\\\\nA2; Souris\\"/, /\\"tableDisplayMode\\":\\"excel\\"/, /\\"tablePagination\\":true/, /\\"progressValue\\":35/, /\\"progressIndeterminate\\":true/, /\\"tooltipTargetId\\":\\"btn\\"/,
    ]) assert.match(main, re);
    // aucun saut de ligne réel dans une chaîne Dart simple générée par les nouveaux blocs
    for (const line of main.split('\n')) if (/RegExp\(r'[^']*$/.test(line) || /join\('$/.test(line)) assert.fail(`chaîne Dart coupée : ${line.slice(0, 80)}`);
    const stripped = main.replace(/'(?:\\.|[^'\\\n])*'/g, "''");
    for (const [open, close] of [['{', '}'], ['(', ')'], ['[', ']']]) assert.equal(stripped.split(open).length, stripped.split(close).length, `${open}${close} déséquilibrés`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
