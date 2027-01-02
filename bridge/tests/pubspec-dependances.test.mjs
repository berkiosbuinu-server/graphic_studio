import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateFlutterProject, dedupePubspecDependencies } from '../generator.mjs';

const project = JSON.parse(await readFile(new URL('../../examples/berkios-code/1.3/calculatrice-scientifique.berkios.json', import.meta.url), 'utf8'));

const names = pubspec => pubspec.split(/^dependencies:\n/m)[1].split(/^\S/m)[0]
  .split('\n').filter(line => /^  \S/.test(line)).map(line => line.trim().split(':')[0]);

test('le pubspec.yaml généré ne déclare chaque paquet qu’une fois', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'bk-pubspec-'));
  try {
    await generateFlutterProject(project, dir);
    const list = names(await readFile(path.join(dir, 'pubspec.yaml'), 'utf8'));
    assert.ok(list.includes('crypto'));
    assert.deepEqual(list, [...new Set(list)]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('la contrainte écrite en dernier (extension) est conservée', () => {
  const out = dedupePubspecDependencies('dependencies:\n  flutter:\n    sdk: flutter\n  http: ^1.2.2\n  http: ^1.3.0\ndev_dependencies:\n  x: 1\n');
  assert.equal(out, 'dependencies:\n  flutter:\n    sdk: flutter\n  http: ^1.3.0\ndev_dependencies:\n  x: 1\n');
});
