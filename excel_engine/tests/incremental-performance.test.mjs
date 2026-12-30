import test from 'node:test';
import assert from 'node:assert/strict';
import { IncrementalDependencyGraph } from '../src/incremental-dependency-graph.mjs';

test('rebuilds downstream dependency index and persists it', async () => {
  let saved;
  const adapter = { async write(k,v){ saved = structuredClone(v); }, async read(){ return saved; } };
  const graph = new IncrementalDependencyGraph(adapter);
  graph.setFormula('Sheet1','B1','=A1+1');
  graph.setFormula('Sheet1','C1','=B1*2');
  graph.setFormula('Other','A1','=Sheet1!C1+1');
  assert.deepEqual(new Set(graph.affectedBy('Sheet1','A1')), new Set(['sheet1!B1','sheet1!C1','other!A1']));
  await graph.save();
  const restored = await new IncrementalDependencyGraph(adapter).load();
  assert.deepEqual(new Set(restored.affectedBy('Sheet1','A1')), new Set(['sheet1!B1','sheet1!C1','other!A1']));
  restored.setFormula('Sheet1','B1','=D1');
  assert.deepEqual(new Set(restored.affectedBy('Sheet1','A1')), new Set());
  assert.deepEqual(new Set(restored.affectedBy('Sheet1','D1')), new Set(['sheet1!B1','sheet1!C1','other!A1']));
});
test('does not treat references inside string literals as dependencies', () => {
  const graph = new IncrementalDependencyGraph();
  graph.setFormula('S','B1','=IF(A1="C9",D1,0)');
  assert.deepEqual(new Set(graph.dependencies.get('s!B1')), new Set(['s!A1','s!D1']));
});
