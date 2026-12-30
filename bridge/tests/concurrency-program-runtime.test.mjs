import test from 'node:test';
import assert from 'node:assert/strict';
import { runConcurrencyProgram } from '../concurrency-program-runtime.mjs';

test('programme .berkios : exécute des étapes et résout les références typées', async () => {
  const result = await runConcurrencyProgram({
    formatVersion: 1, kind: 'berkios-concurrency-program', name: 'test',
    steps: [
      { id: 'job', command: 'async-executer', args: ['somme', [[4, 5, 6]]] },
      { id: 'answer', command: 'await-resultat', args: ['${job.taskId}', 2000] },
      { id: 'count', command: 'atomique-incrementer', args: ['test-concurrency-program', 2] },
    ],
  });
  assert.equal(result.variables.answer.value, 15);
  assert.equal(result.variables.count.value, 2);
  assert.equal(result.results.length, 3);
});

test('programme .berkios : refuse les commandes hors liste blanche', async () => {
  await assert.rejects(runConcurrencyProgram({
    formatVersion: 1, kind: 'berkios-concurrency-program',
    steps: [{ id: 'x', command: 'shell', args: ['echo bad'] }],
  }), /non autorisée/);
});

test('programme .berkios : refuse les références inconnues et les identifiants dupliqués', async () => {
  await assert.rejects(runConcurrencyProgram({ formatVersion: 1, kind: 'berkios-concurrency-program', steps: [{ id: 'x', command: 'await-resultat', args: ['${absent.taskId}'] }] }), /Référence inconnue/);
  await assert.rejects(runConcurrencyProgram({ formatVersion: 1, kind: 'berkios-concurrency-program', steps: [{ id: 'x', command: 'atomique-incrementer', args: ['dup'] }, { id: 'x', command: 'atomique-incrementer', args: ['dup'] }] }), /dupliqué/);
});
