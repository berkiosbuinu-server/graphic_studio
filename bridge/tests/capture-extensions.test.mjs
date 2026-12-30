import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateFlutterProject } from '../generator.mjs';
import { loadExtensionRegistry, validateExtensionManifest } from '../extensions.mjs';

const project = () => ({
  schemaVersion: '1.3', name: 'Caisse', mode: 'standalone', targets: ['windows', 'android'],
  dataModels: [{ id: 'ventes', name: 'Ventes', persistence: 'sqlite', fields: [{ name: 'ref', type: 'TEXT' }, { name: 'montant', type: 'DECIMAL' }] }],
  widgets: [
    { id: 'code', type: 'input', name: 'code', text: 'Code', x: 10, y: 10, width: 200, height: 40 },
    { id: 'qr', type: 'qrscanner', name: 'qr', text: 'Scanner', x: 10, y: 60, width: 340, height: 360, captureTargetId: 'code', captureContinuous: true, captureFacing: 'back' },
    { id: 'cam', type: 'camera', name: 'cam', text: 'Photo', x: 360, y: 60, width: 340, height: 380, captureTargetId: 'code', captureFacing: 'front' },
    { id: 'tbl', type: 'table', name: 'tbl', text: 'Ventes', x: 10, y: 450, width: 400, height: 200, binding: { modelId: 'ventes', field: 'ref' } },
    { id: 'rec', type: 'audiorecorder', name: 'rec', text: 'Notes vocales', x: 420, y: 450, width: 360, height: 280, captureModelId: 'ventes' },
  ],
});

test('manifestes de capture valides et rendus avec hôte', async () => {
  const registry = await loadExtensionRegistry();
  for (const id of ['capture.qr', 'capture.camera', 'capture.audio']) {
    const manifest = registry.find((item) => item.id === id);
    assert.ok(manifest, id);
    assert.equal(manifest.targets.flutter.renderers[0].host, true);
  }
  const bad = validateExtensionManifest({ format: 'berkios-extension/1', id: 'x.y', version: '1.0.0', targets: { flutter: { renderers: [{ constructor: 'Bad Name', widgetTypes: ['a'] }] } } });
  assert.equal(bad.ok, false);
});

test('génération Flutter : QR, caméra et notes vocales natifs avec leurs dépendances', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-capture-'));
  try {
    const result = await generateFlutterProject(project(), dir);
    assert.equal(result.analysis.ok, true, JSON.stringify(result.analysis.errors));
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    for (const re of [
      /class BerkiosHost/, /class BerkiosQrScanner/, /class BerkiosCameraCapture/, /class BerkiosAudioRecorder/,
      /case ["']qrscanner["']:\s*\n\s*content = BerkiosQrScanner\(key: ValueKey\(key\), config: Map<String, dynamic>\.from\(w\), host: _berkiosHost\(context, iface, w\)\)/,
      /case ["']camera["']:/, /case ["']audiorecorder["']:/,
      /berkiosDescribeScan/, /berkiosGs1Ok/, /MobileScanner\(controller/, /ImagePicker\(\)\.pickImage/, /AudioRecorder\(\)/, /DeviceFileSource/,
      /tableSelectedRecords\[modelId\] = record\['id'\]\.toString\(\)/, /showCheckboxColumn: false/,
      /\\"captureTargetId\\":\\"code\\"/, /\\"captureContinuous\\":true/, /\\"captureModelId\\":\\"ventes\\"/,
    ]) assert.match(main, re);
    for (const re of [/mobile_scanner: \^5\.2\.3/, /image_picker: \^1\.1\.2/, /record: \^5\.1\.2/, /audioplayers: \^6\.1\.0/]) assert.match(pubspec, re);
    assert.match(main, /import ["']package:mobile_scanner\/mobile_scanner\.dart["'];/);
    const stripped = main.replace(/'(?:\\.|[^'\\\n])*'/g, "''");
    for (const [open, close] of [['{', '}'], ['(', ')'], ['[', ']']]) assert.equal(stripped.split(open).length, stripped.split(close).length, `${open}${close} déséquilibrés`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('sans composant QR, les extensions restent absentes mais le runtime média de base est inclus', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-nocapture-'));
  try {
    const p = project(); p.widgets = p.widgets.filter((w) => w.type === 'input' || w.type === 'table');
    await generateFlutterProject(p, dir);
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    assert.doesNotMatch(pubspec, /mobile_scanner:/);
    for (const name of ['image_picker', 'record', 'audioplayers', 'image']) assert.match(pubspec, new RegExp(`${name}:`));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
