import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadBerkiosProject, readCell, writeCell, saveBerkiosProject, recalculateProject } from '../src/standalone-runtime.mjs';

test('un projet converti se modifie, recalcule et se sauvegarde sans Excel', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-excel-'));
  const file = path.join(dir, 'demo.berkios.json');
  const project = { schemaVersion: '1.2', excelWorkbook: { sheets: [{ name: 'Stock', range: 'A1:B2', cells: { A1: { value: 7 }, A2: { value: 5 }, B1: { value: { value: null, formula: '=SUM(A1:A2)' } } } }] }, excelTables: [] };
  fs.writeFileSync(file, JSON.stringify(project));
  const loaded = loadBerkiosProject(file);
  assert.equal(loaded.runtime.independentOfExcel, true);
  assert.equal(readCell(loaded, 'Stock', 'B1'), 12);
  writeCell(loaded, 'Stock', 'A1', 10);
  assert.equal(readCell(loaded, 'Stock', 'B1'), 15);
  assert.deepEqual(recalculateProject(loaded), []);
  saveBerkiosProject(loaded);
  const reopened = loadBerkiosProject(file);
  assert.equal(readCell(reopened, 'Stock', 'B1'), 15);
  fs.rmSync(dir, { recursive: true, force: true });
});
