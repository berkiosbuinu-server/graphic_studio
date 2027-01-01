import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateFlutterProject } from '../generator.mjs';

test('le lecteur PDF natif est intégré au générateur Flutter multiplateforme', async () => {
  const projectPath = new URL('../../examples/Library/pdfreader/05-lecteur-pdf-natif.berkios.json', import.meta.url);
  const project = JSON.parse(await readFile(projectPath, 'utf8'));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-pdf-reader-'));
  try {
    const result = await generateFlutterProject(project, dir);
    assert.equal(result.analysis.ok, true);
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    assert.match(main, /case ['\"]pdfreader['\"]:/);
    assert.match(main, /FilePicker\.platform\.pickFiles/);
    assert.match(main, /Uint8List\? _bytes/);
    assert.match(main, /PdfViewer\.file\(_path!/);
    assert.match(pubspec, /file_picker: \^10\.3\.7/);
    assert.match(pubspec, /pdfrx: \^2\.6\.5/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
