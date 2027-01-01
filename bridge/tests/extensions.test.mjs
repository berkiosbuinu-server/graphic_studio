import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { generateFlutterProject } from '../generator.mjs';
import { loadExtensionRegistry, resolveProjectExtensions, validateExtensionManifest } from '../extensions.mjs';

const project = {
  schemaVersion: '1.2', mode: 'standalone', name: 'Extension test', targets: ['windows'],
  widgets: [{ id: 'title', type: 'label', text: 'Hello', x: 0, y: 0, width: 200, height: 40 }],
};

test('valide le format de manifeste et refuse une version incorrecte', () => {
  const valid = { format: 'berkios-extension/1', id: 'demo.widget', version: '1.0.0', targets: { flutter: { dependencies: { demo_package: '^1.2.0' }, widgetTypes: ['demo'] } } };
  assert.equal(validateExtensionManifest(valid).ok, true);
  assert.equal(validateExtensionManifest({ ...valid, version: 'latest' }).ok, false);
});

test('le registre découvre le lecteur PDF depuis son manifeste', async () => {
  const registry = await loadExtensionRegistry();
  assert.ok(registry.some(extension => extension.id === 'pdf.viewer'));
  const resolved = resolveProjectExtensions({ ...project, widgets: [{ id: 'pdf', type: 'pdf-reader' }] }, registry);
  assert.deepEqual(resolved.dependencies, { file_picker: '^10.3.7', pdfrx: '^2.6.5' });
  assert.deepEqual(resolved.extensions.map(extension => extension.id), ['pdf.viewer']);
});

test('génère un berkios.lock stable et ne verrouille que les extensions utilisées', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-extension-lock-'));
  try {
    await generateFlutterProject(project, dir);
    const lock = JSON.parse(await readFile(path.join(dir, 'berkios.lock'), 'utf8'));
    assert.equal(lock.format, 'berkios-lock/1');
    assert.deepEqual(lock.extensions, []);
    assert.deepEqual(lock.dependencies, {});
    const pdfProject = { ...project, widgets: [{ id: 'pdf', type: 'pdfreader', x: 0, y: 0, width: 400, height: 300 }] };
    await generateFlutterProject(pdfProject, dir);
    const pdfLock = JSON.parse(await readFile(path.join(dir, 'berkios.lock'), 'utf8'));
    assert.equal(pdfLock.extensions.length, 1);
    assert.equal(pdfLock.extensions[0].id, 'pdf.viewer');
    assert.match(pdfLock.extensions[0].sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(pdfLock.dependencies, { file_picker: '^10.3.7', pdfrx: '^2.6.5' });
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test('le générateur charge le rendu PDF depuis son adaptateur et non depuis un cas codé en dur', async () => {
  const generator = await readFile(new URL('../generator.mjs', import.meta.url), 'utf8');
  const adapter = await readFile(new URL('../extensions/pdf.viewer/flutter/adapter.dart', import.meta.url), 'utf8');
  const manifest = JSON.parse(await readFile(new URL('../extensions/pdf.viewer/berkios-extension.json', import.meta.url), 'utf8'));
  assert.doesNotMatch(generator, /class BerkiosPdfReader extends StatefulWidget/);
  // FilePicker fait désormais partie du runtime fichiers de base ; il n'est pas lié à l'adaptateur PDF.
  assert.match(adapter, /class BerkiosPdfReader extends StatefulWidget/);
  assert.equal(manifest.targets.flutter.dartAdapterFile, 'flutter/adapter.dart');
  assert.equal(manifest.targets.flutter.renderers[0].constructor, 'BerkiosPdfReader');
});

test('les scripts de build respectent pubspec.lock et les mises à jour restent explicites', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-dependency-lock-'));
  try {
    await generateFlutterProject(project, dir);
    const windows = await readFile(path.join(dir, 'build-windows.bat'), 'utf8');
    const android = await readFile(path.join(dir, 'build-android.bat'), 'utf8');
    const shell = await readFile(path.join(dir, 'build-windows.sh'), 'utf8');
    const updateBat = await readFile(path.join(dir, 'update-dependencies.bat'), 'utf8');
    const updateShell = await readFile(path.join(dir, 'update-dependencies.sh'), 'utf8');
    assert.match(windows, /flutter pub get --enforce-lockfile/);
    assert.match(android, /flutter pub get --enforce-lockfile/);
    assert.match(shell, /flutter pub get --enforce-lockfile/);
    assert.match(updateBat, /flutter pub upgrade/);
    assert.match(updateShell, /flutter pub upgrade/);
    assert.match(updateBat, /choice \/M/);
    assert.match(updateShell, /read answer/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test('berkios.lock est vérifié avant build et détecte un manifeste modifié', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-lock-verify-'));
  try {
    const pdfProject = JSON.parse(await readFile(new URL('../../examples/Library/pdfreader/05-lecteur-pdf-natif.berkios.json', import.meta.url), 'utf8'));
    await generateFlutterProject(pdfProject, dir);
    const runVerifier = () => spawnSync(process.execPath, [path.join(dir, 'verify-berkios-lock.mjs')], { cwd: dir, encoding: 'utf8' });
    let result = runVerifier();
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /1 extension\(s\), 1 fichier\(s\) d’adaptateur vérifié\(s\), 2 dépendance\(s\)/);
    const adapterPath = path.join(dir, 'berkios-extensions', 'pdf.viewer', 'flutter', 'adapter.dart');
    const adapterSource = await readFile(adapterPath, 'utf8');
    await (await import('node:fs/promises')).writeFile(adapterPath, adapterSource + '\n// modification non autorisée\n');
    result = runVerifier();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /empreinte de l’adaptateur modifiée/);
    await (await import('node:fs/promises')).writeFile(adapterPath, adapterSource);
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    assert.equal((pubspec.match(/^  file_picker:/gm) || []).length, 1, 'file_picker ne doit pas être déclaré deux fois');
    assert.match(pubspec, /^  file_picker: \^10\.3\.7$/m);
    const manifestPath = path.join(dir, 'berkios-extensions', 'pdf.viewer', 'berkios-extension.json');
    const manifest = await readFile(manifestPath, 'utf8');
    await (await import('node:fs/promises')).writeFile(manifestPath, manifest.replace('Lecteur PDF natif', 'Manifeste altéré'));
    result = runVerifier();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /empreinte du manifeste modifiée/);
    const windows = await readFile(path.join(dir, 'build-windows.bat'), 'utf8');
    const android = await readFile(path.join(dir, 'build-android.bat'), 'utf8');
    const shell = await readFile(path.join(dir, 'build-windows.sh'), 'utf8');
    assert.match(windows, /verify-berkios-lock\.mjs/);
    assert.match(android, /verify-berkios-lock\.mjs/);
    assert.match(shell, /verify-berkios-lock\.mjs/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
