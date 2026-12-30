import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => readFile(path.join(root, name), 'utf8');

test('Desktop Flutter : le runtime Python est lancé une fois en mode session et les appels sont sérialisés', async () => {
  const generator = await read('bridge/generator.mjs');
  const worker = await read('bridge/python-build.mjs');
  assert.match(generator, /<String>\['--session'\]/);
  assert.match(generator, /StreamIterator<String>/);
  assert.match(generator, /_berkiosPythonQueue/);
  assert.match(worker, /while True:/);
  assert.match(worker, /sys\.stdin\.readline\(\)/);
  assert.match(worker, /exec\(compile\(code/);
});

test('Android et Web conservent un namespace Python partagé entre les appels', async () => {
  const android = await read('bridge/templates/python-engine-1.4/android/app/src/main/python/berkios_runtime.py');
  const web = await read('bridge/templates/python-engine-1.4/web/berkios_python_runtime.js');
  assert.match(android, /_NAMESPACE = \{"__name__": "__main__"\}/);
  assert.match(android, /exec\(compile\(code.*namespace, namespace\)/s);
  assert.match(web, /globals\(\)\.setdefault\("__berkios_session_ns"/);
  assert.match(web, /exec\(compile\(_src.*_ns, _ns\)/s);
});

test('l’analyseur Dart reconnaît les formes Python inline et réexporte les scalaires', async () => {
  const dart = await read('bridge/runtime/berkios_script.dart');
  assert.match(dart, /bool isInlinePythonStart\(/);
  assert.match(dart, /'inline'/);
  assert.match(dart, /result\['exports'\]/);
  assert.match(dart, /_substitutePythonVariables\(/);
});
