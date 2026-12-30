import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeProject, generateFlutterProject } from '../generator.mjs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('le contrat Bridge accepte les composants Graphique et KPI et génère leur rendu Flutter', async () => {
  const project = {
    schemaVersion: '1.3', name: 'Dashboard KPI', mode: 'standalone', targets: ['windows'],
    canvas: { width: 900, height: 600, background: '#ffffff' },
    widgets: [
      { id: 'chart1', type: 'chart', name: 'ventes', text: 'Ventes', x: 0, y: 0, width: 400, height: 240, chartKind: 'bar', chartLabels: ['Jan', 'Fév'], chartValues: [10, 20] },
      { id: 'kpi1', type: 'kpi', name: 'ca', text: 'Chiffre d’affaires', x: 0, y: 250, width: 220, height: 120, kpiValue: 1200, kpiUnit: 'FC', kpiTrend: 3.5 }
    ]
  };
  const analysis = analyzeProject(project);
  assert.equal(analysis.ok, true, JSON.stringify(analysis.errors));
  assert.equal(analysis.warnings.some((warning) => warning.includes('Type de composant')), false);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-chart-kpi-'));
  try {
    await generateFlutterProject(project, dir);
    const dart = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    assert.match(dart, /case 'chart'/);
    assert.match(dart, /class _BerkiosChartPainter extends CustomPainter/);
    assert.match(dart, /if \(kind == 'pie'\)/);
    assert.match(dart, /if \(kind == 'line'\)/);
    assert.match(dart, /final minValue = safe\.reduce/);
    assert.match(dart, /final zeroY = minValue < 0/);
    assert.match(dart, /safe\[i\] >= 0 \? valueY : zeroY/);
    assert.match(dart, /case 'kpi'/);
    assert.match(dart, /Ventes/);
    assert.match(dart, /Chiffre d’affaires/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
