import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCloudSchemaPlan, provisionCloudSchema, createCloudRepository } from '../../src/cloud/cloud-engine.mjs';

const report = {
  format: 'berkios-excel-cloud-analysis', version: 1,
  tables: [{ id: 'sheet_1_eleves', name: 'Élèves', fields: [
    { sourceHeader: 'Matricule', field: 'matricule', excelColumn: 'A', inferredTypes: ['string'], nullable: false, primaryKeyCandidate: true },
    { sourceHeader: 'Nom', field: 'nom', excelColumn: 'B', inferredTypes: ['string'], nullable: false, primaryKeyCandidate: false },
    { sourceHeader: 'Age', field: 'age', excelColumn: 'C', inferredTypes: ['number'], nullable: true, primaryKeyCandidate: false },
  ] }],
};

test('construit un plan SQL typé et un schéma tenant déterministe', () => {
  const a = buildCloudSchemaPlan(report, { tenantId: 'ecole-1' });
  const b = buildCloudSchemaPlan(report, { tenantId: 'ecole-1' });
  assert.equal(a.schema, b.schema);
  assert.match(a.schema, /^bk_ecole_1_[a-f0-9]{10}$/);
  assert.match(a.statements[1], /"matricule" TEXT PRIMARY KEY/);
  assert.match(a.statements[1], /"age" NUMERIC/);
  assert.match(a.statements[1], /"_berkios_version" BIGINT/);
});

test('refuse les mappings SQL ambigus ou dangereux', () => {
  assert.throws(() => buildCloudSchemaPlan(report), /Identifiant d’entreprise requis/);
  assert.throws(() => buildCloudSchemaPlan(report, { schema: 'public' }), /Schéma PostgreSQL invalide/);
  assert.throws(() => buildCloudSchemaPlan(report, { schema: 'tenant;DROP' }), /invalide/);
  assert.throws(() => buildCloudSchemaPlan(report, { tenantId: 'mapping-test', mapping: { sheet_1_eleves: { fields: { nom: { name: 'matricule' } } } } }), /doublon/);
  assert.throws(() => buildCloudSchemaPlan(report, { tenantId: 'mapping-test', mapping: { sheet_1_eleves: { fields: { nom: { type: 'VARCHAR(20)' } } } } }), /non autorisé/);
});

test('provisionne dans une transaction et rollback en cas d’échec', async () => {
  const calls = []; let fail = false;
  const pool = { async connect() { return { async query(sql) { calls.push(sql); if (fail && sql.startsWith('CREATE TABLE')) throw new Error('ddl failed'); return { rows: [] }; }, release() { calls.push('RELEASE'); } }; } };
  const plan = buildCloudSchemaPlan(report, { tenantId: 'ecole-2' });
  const result = await provisionCloudSchema(pool, plan);
  assert.equal(result.tablesCreated, 1);
  assert.equal(calls[0], 'BEGIN'); assert.equal(calls.at(-2), 'COMMIT');
  calls.length = 0; fail = true;
  await assert.rejects(() => provisionCloudSchema(pool, plan), /ddl failed/);
  assert.equal(calls.at(-2), 'ROLLBACK'); assert.equal(calls.at(-1), 'RELEASE');
});

test('le repository applique un contrôle optimiste de version', async () => {
  const plan = buildCloudSchemaPlan(report, { tenantId: 'ecole-3' });
  const calls = [];
  const pool = { async connect() { return { async query(sql, params) { calls.push({ sql, params }); if (sql.startsWith('UPDATE')) return { rowCount: 0, rows: [] }; return { rowCount: 1, rows: [{ _berkios_version: 4 }] }; }, release() {} }; } };
  const repo = createCloudRepository(pool, plan);
  await assert.rejects(() => repo.update('sheet_1_eleves', 'E001', 3, { nom: 'Awa' }), error => error.code === 'CONFLICT');
  assert.match(calls[0].sql, /"_berkios_version" = \$3/);
  assert.deepEqual(calls[0].params, ['Awa', 'E001', 3]);
  await assert.rejects(() => repo.insert('sheet_1_eleves', { nom: 'Awa', admin: true }), /Champ non autorisé/);
});

test('liste avec filtres paramétrés et supprime avec contrôle de version', async () => {
  const plan = buildCloudSchemaPlan(report, { tenantId: 'ecole-4' });
  const calls = [];
  const pool = { async connect() { return { async query(sql, params) { calls.push({ sql, params }); if (sql.startsWith('SELECT COUNT')) return { rows: [{ total: '1' }] }; if (sql.startsWith('SELECT *')) return { rows: [{ matricule: 'E001' }] }; return { rowCount: 1, rows: [{ matricule: 'E001' }] }; }, release() {} }; } };
  const repo = createCloudRepository(pool, plan);
  const page = await repo.list('sheet_1_eleves', { filters: { nom: 'Awa' }, limit: 20, offset: 0 });
  assert.equal(page.total, 1);
  assert.deepEqual(calls[0].params, ['Awa']);
  assert.match(calls[1].sql, /LIMIT \$2 OFFSET \$3/);
  const deleted = await repo.delete('sheet_1_eleves', 'E001', 2);
  assert.equal(deleted.matricule, 'E001');
  assert.deepEqual(calls[2].params, ['E001', 2]);
});

test('respecte les types PostgreSQL recommandés pour les données sensibles et identifiants', () => {
  const enriched = { ...report, tables: [{ ...report.tables[0], fields: [
    { sourceHeader: 'Téléphone', field: 'telephone', excelColumn: 'A', inferredTypes: ['number'], recommendedPostgresType: 'TEXT', nullable: false },
    { sourceHeader: 'Mot de passe', field: 'mot_de_passe', excelColumn: 'B', inferredTypes: ['number'], recommendedPostgresType: 'TEXT', sensitive: true, nullable: false },
    { sourceHeader: 'Montant', field: 'montant', excelColumn: 'C', inferredTypes: ['number'], recommendedPostgresType: 'NUMERIC', nullable: false },
  ] }] };
  const plan = buildCloudSchemaPlan(enriched, { tenantId: 'types-test' });
  assert.match(plan.statements[1], /"telephone" TEXT/);
  assert.match(plan.statements[1], /"mot_de_passe" TEXT/);
  assert.match(plan.statements[1], /"montant" NUMERIC/);
});
