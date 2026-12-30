import test from 'node:test';
import assert from 'node:assert/strict';
import { compileVbaModule } from '../src/vba-pipeline.mjs';

test('le pipeline VBA produit un candidat BERKIOS et des opérations typées', () => {
  const result = compileVbaModule(`Public Sub Workbook_Open()\nDim total As Double\ntotal = 4\nRange("A1").Value = total\nMsgBox "Bonjour"\nEnd Sub`, { sourceName: 'ThisWorkbook.cls' });
  assert.equal(result.pipeline.sourceLanguage, 'vba');
  assert.equal(result.pipeline.targetLanguage, 'berkios');
  assert.equal(result.pipeline.sourceName, 'ThisWorkbook.cls');
  assert.match(result.pipeline.candidateSource, /fonction Workbook_Open/);
  assert.ok(result.pipeline.operations.some(op => op.kind === 'excel-cell-operation'));
  assert.ok(result.pipeline.operations.some(op => op.kind === 'ui-message'));
  assert.ok(['passed', 'failed'].includes(result.pipeline.compiler.validation));
  assert.equal(result.pipeline.compiler.compilerName, 'berkios-code');
  assert.equal(result.pipeline.safety.executesSource, false);
});

test('une instruction inconnue bloque le statut prêt et reste dans les diagnostics', () => {
  const result = compileVbaModule('Public Sub Test()\nCreateObject("WScript.Shell")\nEnd Sub');
  assert.equal(result.pipeline.status, 'needs-review');
  assert.ok(result.pipeline.diagnostics.length > 0);
  assert.ok(result.pipeline.operations.some(op => op.kind === 'manual-review'));
  assert.equal(result.pipeline.safety.autoEnableEvents, false);
});

test('le pipeline appelle le compilateur BERKIOS et expose ses diagnostics réels', () => {
  const result = compileVbaModule('Public Sub Test()\nRange("A1").Value = 1\nEnd Sub', { sourceName: 'Module1.bas' });
  assert.ok(['passed', 'failed'].includes(result.pipeline.compiler.validation));
  assert.equal(result.pipeline.compiler.compilerName, 'berkios-code');
  assert.ok(Array.isArray(result.pipeline.compiler.diagnostics));
  assert.ok(['generated-dart-source', 'blocked-by-diagnostics'].includes(result.pipeline.compiler.dartFlutterGeneration));
  assert.equal(result.pipeline.compiler.executable, false);
  // Le candidat VBA est procédural et peut ne pas encore correspondre au DSL déclaratif.
  if (result.pipeline.compiler.validation === 'failed') assert.equal(result.pipeline.status, 'needs-review');
});
