import test from 'node:test';
import assert from 'node:assert/strict';
import { createMiniPool } from './helpers/mini-pg.mjs';
import { prepare } from './helpers/import-fixtures.mjs';
import { provisionCloudSchema, buildCloudSchemaPlan } from '../../src/cloud/cloud-engine.mjs';
import { hashSecret, verifySecret, isSecretHash, secretText, DEFAULT_SCRYPT, normalizeScryptParams } from '../../src/cloud/secrets.mjs';
import { importExcelToPostgres, ImportError, renderImportReportMarkdown } from '../../src/cloud/importer.mjs';

const FAST = { ln: 10, r: 8, p: 1 }; // paramètres minimaux : uniquement pour les tests
const PORT = Number(process.env.BERKIOS_TEST_PG_PORT || 54329);
const pool = createMiniPool({ port: PORT });
let pgAvailable = true;
try { const c = await pool.connect(); await c.query('SELECT 1'); c.release(); } catch { pgAvailable = false; }
const pg = { skip: pgAvailable ? false : `PostgreSQL de test indisponible sur 127.0.0.1:${PORT}` };
test.after(async () => { await pool.end(); });
const q = async (sql, params) => { const c = await pool.connect(); try { return (await c.query(sql, params)).rows; } finally { c.release(); } };

const USERS = { Utilisateurs: [['Identifiant', 'Mot de passe', 'Rôle'], ['U001', 'Secret-Alpha-2026', 'admin'], ['U002', 'Secret-Beta-2026', 'user'], ['U003', null, 'user'], ['U004', 'Secret-Alpha-2026', 'user']] };
const mapping = mode => ({ sheet_1_utilisateurs: { primaryKeyField: 'identifiant', fields: { mot_de_passe: { sensitiveMode: mode } } } });

test('scrypt : hachage, vérification, sel unique, paramètres par défaut OWASP', async () => {
  const a = await hashSecret('motdepasse', FAST); const b = await hashSecret('motdepasse', FAST);
  assert.ok(isSecretHash(a)); assert.notEqual(a, b, 'sel aléatoire : deux empreintes du même secret diffèrent');
  assert.match(a, /^\$scrypt\$ln=10,r=8,p=1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.equal(a.includes('motdepasse'), false);
  assert.equal(await verifySecret('motdepasse', a), true);
  assert.equal(await verifySecret('motdepasse2', a), false);
  assert.equal(await verifySecret('motdepassé', a), false);
  assert.deepEqual(normalizeScryptParams(), { ln: 15, r: 8, p: 3 }); assert.deepEqual({ ...DEFAULT_SCRYPT }, { ln: 15, r: 8, p: 3 });
});

test('scrypt : entrées invalides et empreintes falsifiées', async () => {
  await assert.rejects(() => hashSecret('', FAST), TypeError);
  await assert.rejects(() => hashSecret('x'.repeat(1025), FAST), RangeError);
  assert.throws(() => normalizeScryptParams({ ln: 30 }), RangeError);
  assert.equal(await verifySecret('x', 'pas une empreinte'), false);
  assert.equal(await verifySecret('x', '$scrypt$ln=30,r=8,p=1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA'), false, 'paramètre gourmand refusé sans calcul');
  assert.equal(await verifySecret('x', '$scrypt$ln=10,r=8,p=1$AAAA$AAAA'), false);
  assert.equal(await verifySecret(null, await hashSecret('x', FAST)), false);
});

test('scrypt : la forme Unicode (NFKC) ne change pas la vérification', async () => {
  const h = await hashSecret('café', FAST);
  assert.equal(await verifySecret('café', h), true);
  assert.equal(secretText({ v: 1234 }), '1234'); assert.equal(secretText({ v: '' }), null); assert.equal(secretText(undefined), null);
});

test('plan : sensitiveMode hash force TEXT, discard force NULL, valeurs inconnues et clé primaire refusées', () => {
  const p = prepare(USERS);
  try {
    const hashed = buildCloudSchemaPlan(p.report, { tenantId: 't', mapping: mapping('hash') });
    const f = hashed.tables[0].fields.find(x => x.name === 'mot_de_passe');
    assert.equal(f.sensitiveMode, 'hash'); assert.equal(f.type, 'TEXT'); assert.equal(f.sensitive, true);
    assert.ok(hashed.warnings.some(w => /hach/.test(w)) && !hashed.warnings.some(w => /bloquées/.test(w)));
    const discarded = buildCloudSchemaPlan(p.report, { tenantId: 't', mapping: mapping('discard') });
    assert.equal(discarded.tables[0].fields.find(x => x.name === 'mot_de_passe').nullable, true);
    assert.equal(buildCloudSchemaPlan(p.report, { tenantId: 't', mapping: mapping('reject') }).tables[0].fields.find(x => x.name === 'mot_de_passe').sensitiveMode, undefined);
    assert.throws(() => buildCloudSchemaPlan(p.report, { tenantId: 't', mapping: mapping('chiffrer') }), /inconnu/);
    assert.throws(() => buildCloudSchemaPlan(p.report, { tenantId: 't', mapping: { sheet_1_utilisateurs: { primaryKeyField: 'mot_de_passe', fields: { mot_de_passe: { sensitiveMode: 'hash' } } } } }), /clé primaire/);
    assert.throws(() => buildCloudSchemaPlan(p.report, { tenantId: 't', mapping: { sheet_1_utilisateurs: { fields: { mot_de_passe: { sensitiveMode: 'hash', type: 'INTEGER' } } } } }), /TEXT/);
  } finally { p.cleanup(); }
});

test('simulation avec hachage : lignes valides, aucune valeur en clair dans le rapport, résumé des champs protégés', async () => {
  const p = prepare(USERS, { mapping: mapping('hash') });
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true, secretHash: FAST });
    assert.equal(rep.summary.rowsValid, 4); assert.equal(rep.summary.rowsRejected, 0);
    assert.deepEqual(rep.protectedFields.fields, [{ table: 'utilisateurs', field: 'mot_de_passe', sourceHeader: 'Mot de passe', mode: 'hash', valuesProtected: 3, rowsRejected: 0 }]);
    assert.equal(rep.protectedFields.algorithm.name, 'scrypt'); assert.equal(rep.protectedFields.plaintextStored, false);
    const text = JSON.stringify(rep) + renderImportReportMarkdown(rep);
    assert.equal(/Secret-(Alpha|Beta)/.test(text), false);
    assert.match(renderImportReportMarkdown(rep), /Champs sensibles/);
  } finally { p.cleanup(); }
});

test('mode ignorer : lignes valides, valeurs jamais lues dans le rapport', async () => {
  const p = prepare(USERS, { mapping: mapping('discard') });
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true });
    assert.equal(rep.summary.rowsValid, 4); assert.equal(rep.protectedFields.fields[0].mode, 'discard'); assert.equal(rep.protectedFields.algorithm, null);
  } finally { p.cleanup(); }
});

test('mode par défaut (rejeter) inchangé : mêmes rejets qu’avant', async () => {
  const p = prepare(USERS);
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true });
    assert.equal(rep.summary.rowsRejected, 3); assert.equal(rep.protectedFields.fields[0].mode, 'reject'); assert.equal(rep.protectedFields.fields[0].rowsRejected, 3);
  } finally { p.cleanup(); }
});

test('plan modifié à la main : mode invalide ou clé primaire hachée refusés à l’import', async () => {
  const p = prepare(USERS, { mapping: mapping('hash') });
  try {
    const bad = structuredClone(p.plan); bad.tables[0].fields.find(f => f.name === 'mot_de_passe').sensitiveMode = 'rot13';
    await assert.rejects(() => importExcelToPostgres(null, bad, p.report, { ...p.source, dryRun: true }), e => e instanceof ImportError && e.code === 'CONFIG');
    const pk = structuredClone(p.plan); pk.tables[0].primaryKey = 'mot_de_passe';
    await assert.rejects(() => importExcelToPostgres(null, pk, p.report, { ...p.source, dryRun: true }), e => e instanceof ImportError && /clé primaire/.test(e.message));
  } finally { p.cleanup(); }
});

test('valeur trop longue : ligne rejetée sans écho de la valeur', async () => {
  const long = 'x'.repeat(1100);
  const p = prepare({ Utilisateurs: [['Identifiant', 'Mot de passe'], ['U001', long], ['U002', 'ok']] }, { mapping: mapping('hash') });
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true });
    assert.deepEqual(rep.summary.rejectionsByCode, { SECRET_TOO_LONG: 1 }); assert.equal(JSON.stringify(rep).includes(long), false);
  } finally { p.cleanup(); }
});

test('importation réelle avec hachage : empreintes vérifiables, aucun clair en base, reprise correcte', pg, async () => {
  const p = prepare(USERS, { mapping: mapping('hash') });
  try {
    await provisionCloudSchema(pool, p.plan);
    const first = await importExcelToPostgres(pool, p.plan, p.report, { ...p.source, secretHash: FAST, batchSize: 2, stopAfterBatches: 1 });
    assert.equal(first.status, 'interrupted');
    const rep = await importExcelToPostgres(pool, p.plan, p.report, { ...p.source, secretHash: FAST, batchSize: 2 });
    assert.equal(rep.status, 'completed'); assert.equal(rep.summary.rowsImported, 4);
    const S = `"${p.plan.schema}"`;
    const rows = await q(`SELECT identifiant, mot_de_passe FROM ${S}."utilisateurs" ORDER BY identifiant`);
    assert.equal(rows.length, 4);
    assert.equal(await verifySecret('Secret-Alpha-2026', rows[0].mot_de_passe), true);
    assert.equal(await verifySecret('Secret-Beta-2026', rows[1].mot_de_passe), true);
    assert.equal(rows[2].mot_de_passe, null);
    assert.equal(await verifySecret('Secret-Alpha-2026', rows[3].mot_de_passe), true);
    assert.notEqual(rows[0].mot_de_passe, rows[3].mot_de_passe, 'même mot de passe, empreintes différentes (sel)');
    // Recherche du clair dans TOUT ce que l'import a écrit : tables de données, journal, plan, row-map, rapports.
    const dump = JSON.stringify({ tables: await Promise.all(['utilisateurs', '_berkios_row_map', '_berkios_import_issues', '_berkios_import_runs', '_berkios_import_progress'].map(t => q(`SELECT row_to_json(t)::text AS j FROM ${S}."${t}" t`).catch(() => []))), rep });
    assert.ok(dump.includes('U001') && dump.includes('$scrypt$'), 'le contrôle lit bien les données écrites');
    assert.equal(/Secret-(Alpha|Beta)/.test(dump), false, 'aucun mot de passe en clair en base ni dans le rapport');
  } finally { await q(`DROP SCHEMA IF EXISTS "${p.plan.schema}" CASCADE`); p.cleanup(); }
});

test('importation réelle en mode ignorer : colonne NULL partout', pg, async () => {
  const p = prepare(USERS, { mapping: mapping('discard') });
  try {
    await provisionCloudSchema(pool, p.plan);
    const rep = await importExcelToPostgres(pool, p.plan, p.report, { ...p.source });
    assert.equal(rep.status, 'completed');
    const rows = await q(`SELECT COUNT(*)::int AS n, COUNT(mot_de_passe)::int AS filled FROM "${p.plan.schema}"."utilisateurs"`);
    assert.deepEqual([rows[0].n, rows[0].filled], [4, 0]);
  } finally { await q(`DROP SCHEMA IF EXISTS "${p.plan.schema}" CASCADE`); p.cleanup(); }
});
