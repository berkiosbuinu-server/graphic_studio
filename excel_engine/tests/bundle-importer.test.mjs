import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectExcelBundle } from '../src/bundle-importer.mjs';

function tempDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-bundle-')); }
function writeBundle(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, content);
  }
}

test('le manifeste d’exemple référence les fichiers existants', () => {
  const manifest = new URL('../../examples/excel/1.2/05-manifeste-import-classeur.json', import.meta.url);
  const result = inspectExcelBundle(manifest.pathname);
  assert.equal(result.workbook.role, 'workbook');
  assert.ok(result.files.some(f => f.role === 'vba-module' && f.exists));
  assert.equal(result.diagnostics.length, 0);
});

test('refuse un chemin qui sort du bundle', () => {
  const root = tempDir();
  writeBundle(root, { 'bundle.json': JSON.stringify({ format: 'berkios-excel-bundle', version: 1, files: [{ role: 'workbook', path: '../outside.xlsx', required: true }] }) });
  assert.throws(() => inspectExcelBundle(path.join(root, 'bundle.json')), /sortant du dossier/);
});

test('refuse un manifeste sans classeur existant', () => {
  const root = tempDir();
  writeBundle(root, { 'bundle.json': JSON.stringify({ format: 'berkios-excel-bundle', version: 1, files: [{ role: 'workbook', path: 'missing.xlsx', required: true }] }) });
  assert.throws(() => inspectExcelBundle(path.join(root, 'bundle.json')), /absent/);
});

test('signale un fichier VBA facultatif manquant', () => {
  const root = tempDir();
  writeBundle(root, {
    'workbook.xlsx': 'dummy',
    'bundle.json': JSON.stringify({ format: 'berkios-excel-bundle', version: 1, files: [{ role: 'workbook', path: 'workbook.xlsx', required: true }, { role: 'vba-module', path: 'missing.bas', required: false }] })
  });
  const result = inspectExcelBundle(path.join(root, 'bundle.json'));
  assert.equal(result.diagnostics[0].severity, 'warning');
  assert.equal(result.diagnostics[0].code, 'BUNDLE_OPTIONAL_FILE_MISSING');
});
