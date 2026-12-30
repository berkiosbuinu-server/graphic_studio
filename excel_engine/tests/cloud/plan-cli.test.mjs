import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

test('cloud:plan crée un mapping initial lorsqu’il est absent et génère le plan', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-cloud-plan-'));
  try {
    const reportPath = path.join(dir, 'analysis.json');
    const mappingPath = path.join(dir, 'mapping.json');
    const planPath = path.join(dir, 'plan.json');
    fs.writeFileSync(reportPath, JSON.stringify({
      format: 'berkios-excel-cloud-analysis', version: 1,
      tables: [{ id: 'sheet_1_factures', name: 'Factures', fields: [
        { sourceHeader: 'Numero', field: 'numero', excelColumn: 'A', inferredTypes: ['string'], nullable: false, primaryKeyCandidate: true },
        { sourceHeader: 'Montant', field: 'montant', excelColumn: 'B', inferredTypes: ['number'], nullable: true, primaryKeyCandidate: false }
      ] }]
    }));
    const cli = path.resolve('src/cloud/plan-cli.mjs');
    const result = spawnSync(process.execPath, [cli, reportPath, '--tenant', 'entreprise-001', '--mapping', mappingPath, '--out', planPath], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(mappingPath), true);
    assert.equal(fs.existsSync(planPath), true);
    const mapping = JSON.parse(fs.readFileSync(mappingPath, 'utf8'));
    const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
    assert.equal(mapping.sheet_1_factures.primaryKeyField, 'numero');
    assert.equal(plan.tables[0].primaryKey, 'numero');
    assert.match(plan.statements[1], /"montant" NUMERIC/);
    assert.match(result.stderr, /Mapping initial créé/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});


test('cloud:plan normalise les en-têtes Excel numériques en identifiants PostgreSQL valides', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-cloud-plan-numeric-'));
  try {
    const reportPath = path.join(dir, 'analysis.json');
    const mappingPath = path.join(dir, 'mapping.json');
    const planPath = path.join(dir, 'plan.json');
    fs.writeFileSync(reportPath, JSON.stringify({
      format: 'berkios-excel-cloud-analysis', version: 1,
      tables: [{ id: 'sheet_1_factures', name: 'Factures', fields: [
        { sourceHeader: '5', field: '5', excelColumn: 'A', inferredTypes: ['number'], nullable: true, primaryKeyCandidate: false },
        { sourceHeader: '2026', field: '2026', excelColumn: 'B', inferredTypes: ['number'], nullable: true, primaryKeyCandidate: false },
        { sourceHeader: 'Montant', field: 'montant', excelColumn: 'C', inferredTypes: ['number'], nullable: false, primaryKeyCandidate: false }
      ] }]
    }));
    const cli = path.resolve('src/cloud/plan-cli.mjs');
    const result = spawnSync(process.execPath, [cli, reportPath, '--tenant', 'entreprise-001', '--mapping', mappingPath, '--out', planPath], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const mapping = JSON.parse(fs.readFileSync(mappingPath, 'utf8'));
    const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
    assert.equal(mapping.sheet_1_factures.fields['5'].name, '5');
    assert.deepEqual(plan.tables[0].fields.map(field => field.name), ['col_5', 'col_2026', 'montant']);
    assert.match(plan.statements[1], /"col_5" NUMERIC/);
    assert.match(plan.statements[1], /"col_2026" NUMERIC/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
