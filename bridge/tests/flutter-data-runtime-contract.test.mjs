import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const runtimePath = resolve(import.meta.dirname, '../../runtime_flutter/lib/data_command_runtime.dart');
const source = await readFile(runtimePath, 'utf8');

test('Flutter data runtime exposes the seven table commands', () => {
  for (const command of ['tableau-creer','tableau-ligne','tableau-colonne','tableau-trier-par-colonne','tableau-filtrer','tableau-agreger','tableau-pivoter']) {
    assert.ok(source.includes(`case '${command}'`), `missing ${command}`);
  }
});

test('Flutter data runtime exposes persistent storage and explicit host adapters', () => {
  for (const command of ['stocker','charger','oublier']) assert.ok(source.includes(`case '${command}'`), `missing ${command}`);
  assert.ok(source.includes('abstract interface class BerkiosSqlAdapter'));
  assert.ok(source.includes('abstract interface class BerkiosMediaAdapter'));
  assert.ok(source.includes('UnsupportedError'));
});

test('Flutter data runtime uses JSON file persistence and validates table inputs', () => {
  assert.ok(source.includes('jsonDecode'));
  assert.ok(source.includes('jsonEncode'));
  assert.ok(source.includes('create(recursive: true)'));
  assert.ok(source.includes('La liste des valeurs doit correspondre au nombre de lignes.'));
});

test('Flutter generated runtime wires native media operations and required packages', async () => {
  const generatorPath = resolve(import.meta.dirname, '../generator.mjs');
  const generator = await readFile(generatorPath, 'utf8');
  for (const token of ['_BerkiosGeneratedMediaAdapter', 'FilePicker.platform.pickFiles', '_picker.pickImage', 'img.copyResize', 'img.encodeJpg', 'AudioPlayer()', 'AudioRecorder()', 'image_picker: ^1.1.2', 'audioplayers: ^6.1.0', 'record: ^5.2.1', 'image: ^4.5.4']) {
    assert.ok(generator.includes(token), `missing native media integration: ${token}`);
  }
  assert.match(generator, /media: _BerkiosGeneratedMediaAdapter\(\)/);
});
