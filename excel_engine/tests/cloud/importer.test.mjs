import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createMiniPool } from './helpers/mini-pg.mjs';
import { prepare, makeWorkbook, bigClients, SCHOOL, SCHOOL_MAPPING, SCHOOL_RELATIONS } from './helpers/import-fixtures.mjs';
import { provisionCloudSchema } from '../../src/cloud/cloud-engine.mjs';
import { importExcelToPostgres, scanWorkbookForImport, convertCell, normalizeRelations, renderImportReportMarkdown, createRowMapLookup, ImportError } from '../../src/cloud/importer.mjs';

const PORT = Number(process.env.BERKIOS_TEST_PG_PORT || 54329);
const pool = createMiniPool({ port: PORT });
let pgAvailable = true;
try { const c = await pool.connect(); await c.query('SELECT 1'); c.release(); } catch { pgAvailable = false; }
const pg = { skip: pgAvailable ? false : `PostgreSQL de test indisponible sur 127.0.0.1:${PORT} (définir BERKIOS_TEST_PG_PORT)` };
test.after(async () => { await pool.end(); });

const q = async (sql, params) => { const c = await pool.connect(); try { return (await c.query(sql, params)).rows; } finally { c.release(); } };
async function school(opts = {}) {
  const p = prepare(SCHOOL, { mapping: SCHOOL_MAPPING });
  const options = { ...p.source, relations: SCHOOL_RELATIONS, ...opts };
  return { ...p, options, async provision() { await provisionCloudSchema(pool, p.plan); }, async drop() { await q(`DROP SCHEMA IF EXISTS "${p.plan.schema}" CASCADE`); p.cleanup(); } };
}
const tableOf = (rep, name) => rep.tables.find(t => t.table === name);

/* ------------------------------ sans base de données ------------------------------ */

test('convertCell : types, conversions françaises et erreurs', () => {
  const f = type => ({ type, name: 'x', sourceHeader: 'X', excelColumn: 'A' });
  const c = v => (typeof v === 'object' && v !== null && !(v instanceof Date) ? v : { t: typeof v === 'number' ? 'n' : v instanceof Date ? 'd' : typeof v === 'boolean' ? 'b' : 's', v });
  assert.deepEqual(convertCell(f('NUMERIC'), c('1 234,50')), { value: '1234.5', coerced: true });
  assert.deepEqual(convertCell(f('NUMERIC'), c('1.234,56')), { value: '1234.56', coerced: true });
  assert.equal(convertCell(f('NUMERIC'), c('12abc')).error.code, 'TYPE_MISMATCH');
  assert.equal(convertCell(f('INTEGER'), c(1.5)).error.code, 'TYPE_MISMATCH');
  assert.equal(convertCell(f('INTEGER'), c(3e9)).error.code, 'OUT_OF_RANGE');
  assert.deepEqual(convertCell(f('BOOLEAN'), c('Vrai')), { value: true, coerced: true });
  assert.equal(convertCell(f('BOOLEAN'), c('peut-être')).error.code, 'TYPE_MISMATCH');
  assert.deepEqual(convertCell(f('DATE'), c('05/03/2012')), { value: '2012-03-05', coerced: true });
  assert.equal(convertCell(f('DATE'), c('31/02/2012')).error.code, 'TYPE_MISMATCH');
  assert.equal(convertCell(f('DATE'), c(45000)).error.code, 'TYPE_MISMATCH', 'un nombre brut n’est pas deviné comme date');
  assert.equal(convertCell(f('TIMESTAMPTZ'), c(new Date(Date.UTC(2020, 0, 2, 3, 4, 5)))).value, '2020-01-02T03:04:05.000Z');
  assert.equal(convertCell(f('TEXT'), c(1001)).value, '1001');
  assert.equal(convertCell(f('TEXT'), { t: 'e', v: 42, w: '#REF!' }).error.code, 'CELL_ERROR');
  assert.deepEqual(convertCell(f('TEXT'), c('   ')), { value: null });
  assert.equal(convertCell(f('JSONB'), c('{oops')).error.code, 'TYPE_MISMATCH');
});

test('simulation : détecte doublons, valeurs invalides et orphelins en cascade sans toucher à la base', async () => {
  const p = prepare(SCHOOL, { mapping: SCHOOL_MAPPING });
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, relations: SCHOOL_RELATIONS, dryRun: true });
    assert.equal(rep.status, 'dry_run'); assert.equal(rep.runId, null);
    const eleves = tableOf(rep, 'eleves');
    assert.deepEqual([eleves.rows.read, eleves.rows.emptySkipped, eleves.rows.valid, eleves.rows.rejected], [12, 1, 5, 7]);
    assert.deepEqual(eleves.rows.rejectedByCode, { DUPLICATE_ROW_IDENTICAL: 1, TYPE_MISMATCH: 2, REQUIRED_VALUE_MISSING: 1, DUPLICATE_KEY_CONFLICT: 1, CELL_ERROR: 1, ORPHAN_REFERENCE: 1 });
    assert.equal(eleves.rejected.items.find(i => i.code === 'DUPLICATE_KEY_CONFLICT').excelRow, 10);
    assert.deepEqual(eleves.rows.warningsByCode, { VALUE_COERCED: 4, PRIMARY_KEY_NEAR_DUPLICATE: 1 });
    const notes = tableOf(rep, 'notes');
    assert.deepEqual([notes.rows.valid, notes.rows.rejected], [3, 3], 'E004 et E006 (rejetés) et E099 (inconnu) orphelinent leurs notes');
    assert.equal(notes.rows.warningsByCode.DUPLICATE_ROW_CONTENT, 1);
    assert.deepEqual(rep.tables.map(t => t.notices.length), [0, 0, 1], 'seule Notes (clé générée) a une colonne « Matricule » répétée');
    assert.equal(rep.summary.rowsRead, rep.summary.rowsValid + rep.summary.rowsRejected);
    assert.deepEqual(rep.relations.declared.map(r => [r.checked, r.orphans]), [[6, 1], [6, 3]]);
    assert.match(renderImportReportMarkdown(rep), /Simulation \(aucune écriture\)/);
  } finally { p.cleanup(); }
});

test('clé générée + colonne qui ressemble à un identifiant avec doublons : remarque explicite, pas de faux silence', async () => {
  const p = prepare({ Produits: [['Reference', 'Nom'], ['P1', 'Pomme'], ['P2', 'Poire'], ['P1', 'Pomme bis'], ['P3', 'Kiwi']] });
  try {
    assert.equal(p.plan.tables[0].generatedPrimaryKey, true, 'les doublons empêchent l’analyseur de proposer Reference comme clé');
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true });
    assert.equal(rep.tables[0].rows.rejected, 0, 'sans clé déclarée, rien ne peut être rejeté comme doublon…');
    assert.equal(rep.tables[0].notices.length, 1, '…mais le rapport le dit');
    assert.deepEqual([rep.tables[0].notices[0].field, rep.tables[0].notices[0].rowsInvolved], ['reference', 2]);
    assert.match(renderImportReportMarkdown(rep), /primaryKeyField/);
    // Une fois la clé déclarée dans le mapping, le doublon est rejeté.
    const fixed = prepare({ Produits: [['Reference', 'Nom'], ['P1', 'Pomme'], ['P2', 'Poire'], ['P1', 'Pomme bis'], ['P3', 'Kiwi']] }, { mapping: { sheet_1_produits: { primaryKeyField: 'reference' } } });
    const rep2 = await importExcelToPostgres(null, fixed.plan, fixed.report, { ...fixed.source, dryRun: true });
    assert.deepEqual(rep2.tables[0].rows.rejectedByCode, { DUPLICATE_KEY_CONFLICT: 1 });
    assert.equal(rep2.tables[0].notices.length, 0); fixed.cleanup();
  } finally { p.cleanup(); }
});

test('refuse un classeur différent de celui analysé (lignes qui ne correspondraient plus)', () => {
  const p = prepare(SCHOOL, { mapping: SCHOOL_MAPPING });
  try {
    assert.throws(() => scanWorkbookForImport(p.plan, p.report, { workbook: p.workbook, workbookSha256: 'f'.repeat(64), relations: SCHOOL_RELATIONS }), e => e.code === 'STALE_ANALYSIS');
    assert.throws(() => scanWorkbookForImport(p.plan, p.report, { workbook: makeWorkbook({}) , workbookSha256: p.report.source.sha256 }), e => e.code === 'SHEET_MISSING');
  } finally { p.cleanup(); }
});

test('valide la configuration des relations', () => {
  const p = prepare(SCHOOL, { mapping: SCHOOL_MAPPING });
  try {
    assert.throws(() => normalizeRelations(p.plan, [{ from: { source: 'nope', field: 'x' }, to: { source: 'sheet_1_classes' } }]), /table inconnue/);
    assert.throws(() => normalizeRelations(p.plan, [{ from: { source: 'sheet_2_eleves', field: 'zzz' }, to: { source: 'sheet_1_classes' } }]), /champ inconnu/);
    assert.throws(() => normalizeRelations(p.plan, [{ from: { source: 'sheet_2_eleves', field: 'moyenne' }, to: { source: 'sheet_1_classes' } }]), /types différents/);
    assert.throws(() => normalizeRelations(p.plan, [{ from: { source: 'sheet_2_eleves', field: 'classe' }, to: { source: 'sheet_3_notes' } }]), /clé primaire issue d'Excel/);
    assert.equal(normalizeRelations(p.plan, SCHOOL_RELATIONS).length, 2);
  } finally { p.cleanup(); }
});

test('suggère (sans l’appliquer) une relation non déclarée', async () => {
  const p = prepare({
    Familles: [['Code', 'Nom'], ['F1', 'Fruits'], ['F2', 'Légumes'], ['F3', 'Laitages']],
    Produits: [['Reference', 'Code', 'Prix'], ['P1', 'F1', 10], ['P2', 'F2', 20], ['P3', 'F1', 5], ['P4', 'F3', 7], ['P5', 'F2', 8]],
  });
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true });
    assert.equal(rep.relations.declared.length, 0);
    assert.equal(rep.relations.suggestions.length, 1);
    assert.deepEqual(rep.relations.suggestions[0], { from: { source: 'sheet_2_produits', field: 'code' }, to: { source: 'sheet_1_familles' }, coverage: 1, orphanValues: 0 });
  } finally { p.cleanup(); }
});

/* ------------------------------ PostgreSQL réel ------------------------------ */

test('importe sur PostgreSQL : identifiants, relations, rejets et correspondance Excel ↔ PostgreSQL', pg, async () => {
  const s = await school(); await s.provision();
  try {
    const rep = await importExcelToPostgres(pool, s.plan, s.report, s.options);
    assert.equal(rep.status, 'completed');
    const S = `"${s.plan.schema}"`;
    // Identifiants Excel préservés tels quels (clé primaire = matricule / code)
    assert.deepEqual((await q(`SELECT matricule FROM ${S}.eleves ORDER BY matricule`)).map(r => r.matricule), ['E001', 'E002', 'E003', 'E009', 'e001']);
    assert.deepEqual((await q(`SELECT code FROM ${S}.classes ORDER BY code`)).map(r => r.code), ['5A', '6A', '6B']);
    // Valeurs converties correctement
    const e002 = (await q(`SELECT moyenne::text AS m, naissance::text AS n, boursier FROM ${S}.eleves WHERE matricule = 'E002'`))[0];
    assert.deepEqual(e002, { m: '12.5', n: '2012-07-19', boursier: false });
    assert.equal((await q(`SELECT boursier FROM ${S}.eleves WHERE matricule = 'E003'`))[0].boursier, true);
    assert.equal((await q(`SELECT naissance::text AS n FROM ${S}.eleves WHERE matricule = 'E009'`))[0].n, '2012-03-05');
    // Les lignes rejetées ne sont pas en base
    assert.equal((await q(`SELECT COUNT(*)::int AS n FROM ${S}.eleves WHERE matricule IN ('E004','E005','E006','E007','E008')`))[0].n, 0);
    assert.equal((await q(`SELECT COUNT(*)::int AS n FROM ${S}.notes`))[0].n, 3);
    // Notes : clé générée (UUID) + relation vers eleves
    assert.match((await q(`SELECT id::text AS id FROM ${S}.notes LIMIT 1`))[0].id, /^[0-9a-f-]{36}$/);
    // Correspondance ligne Excel ↔ enregistrement
    const map = await q(`SELECT source_id, excel_sheet, excel_row, record_id FROM ${S}._berkios_row_map WHERE source_id = 'sheet_2_eleves' ORDER BY excel_row`);
    assert.deepEqual(map.map(m => [m.excel_row, m.record_id]), [[2, 'E001'], [3, 'E002'], [4, 'E003'], [11, 'e001'], [14, 'E009']]);
    assert.equal(map[0].excel_sheet, 'Élèves');
    const noteMap = await q(`SELECT m.excel_row, (n.matricule || '/' || n.matiere) AS what FROM ${S}._berkios_row_map m JOIN ${S}.notes n ON n.id::text = m.record_id WHERE m.source_id = 'sheet_3_notes' ORDER BY m.excel_row`);
    assert.deepEqual(noteMap.map(r => [r.excel_row, r.what]), [[2, 'E001/Maths'], [3, 'E001/Maths'], [4, 'E002/Français']]);
    const lookup = createRowMapLookup(pool, s.plan);
    assert.equal((await lookup.byExcelRow('sheet_2_eleves', 4)).recordId, 'E003');
    assert.equal((await lookup.byRecordId('sheet_2_eleves', 'E009')).excelRow, 14);
    assert.equal(await lookup.byExcelRow('sheet_2_eleves', 5), null, 'ligne rejetée : aucune correspondance');
    // Relations : clés étrangères posées, et réellement appliquées par PostgreSQL
    assert.deepEqual(rep.relations.foreignKeys.map(f => f.status), ['applied', 'applied']);
    await assert.rejects(() => q(`INSERT INTO ${S}.eleves (matricule, nom, classe, naissance, boursier, moyenne) VALUES ('X1', 'X', 'ZZ', '2012-01-01', false, 1)`), e => e.code === '23503');
    // Journal des problèmes persistant : toutes les lignes rejetées avec leur contenu d'origine
    const issues = await q(`SELECT excel_row, code, raw FROM ${S}._berkios_import_issues WHERE source_id = 'sheet_2_eleves' AND severity = 'error' ORDER BY excel_row`);
    assert.deepEqual(issues.map(i => [i.excel_row, i.code]), [[5, 'DUPLICATE_ROW_IDENTICAL'], [6, 'TYPE_MISMATCH'], [8, 'REQUIRED_VALUE_MISSING'], [9, 'ORPHAN_REFERENCE'], [10, 'DUPLICATE_KEY_CONFLICT'], [12, 'CELL_ERROR'], [13, 'TYPE_MISMATCH']]);
    assert.equal(issues[1].raw.moyenne, 'abc');
    // Rapport
    assert.equal(rep.summary.rowsImported, 11); assert.equal(rep.summary.rowsRejected, 10);
    assert.ok(rep.verification.every(v => v.ok));
    assert.equal(rep.rowMapping.entries, 11);
    assert.match(renderImportReportMarkdown(rep), /Terminée/);
  } finally { await s.drop(); }
});

test('rejouer une importation terminée est idempotent (aucune écriture, même rapport)', pg, async () => {
  const s = await school(); await s.provision();
  try {
    const first = await importExcelToPostgres(pool, s.plan, s.report, s.options);
    const before = await q(`SELECT (SELECT COUNT(*)::int FROM "${s.plan.schema}".eleves) AS e, (SELECT COUNT(*)::int FROM "${s.plan.schema}".notes) AS n, (SELECT COUNT(*)::int FROM "${s.plan.schema}"._berkios_row_map) AS m`);
    const again = await importExcelToPostgres(pool, s.plan, s.report, s.options);
    assert.equal(again.alreadyCompleted, true); assert.equal(again.runId, first.runId);
    assert.deepEqual(await q(`SELECT (SELECT COUNT(*)::int FROM "${s.plan.schema}".eleves) AS e, (SELECT COUNT(*)::int FROM "${s.plan.schema}".notes) AS n, (SELECT COUNT(*)::int FROM "${s.plan.schema}"._berkios_row_map) AS m`), before);
    // Un classeur modifié n'est pas une « importation initiale »
    const other = prepare({ ...SCHOOL, Classes: [...SCHOOL.Classes, ['4A', 'Quatrième A']] }, { mapping: SCHOOL_MAPPING, tenant: 'x' });
    await assert.rejects(() => importExcelToPostgres(pool, s.plan, other.report, { ...other.source, relations: SCHOOL_RELATIONS }), e => e.code === 'IMPORT_ALREADY_DONE');
    other.cleanup();
  } finally { await s.drop(); }
});

test('reprise après interruption propre : mêmes données qu’un import sans interruption, sans doublon', pg, async () => {
  const ref = await school(); await ref.provision();
  const s = await school(); await s.provision();
  try {
    await importExcelToPostgres(pool, ref.plan, ref.report, { ...ref.options, batchSize: 1000 });
    const part = await importExcelToPostgres(pool, s.plan, s.report, { ...s.options, batchSize: 2, stopAfterBatches: 3 });
    assert.equal(part.status, 'interrupted'); assert.equal(part.run.interruptedBy, 'stopAfterBatches');
    assert.equal(part.summary.rowsImported, 5, '3 lots validés (2+1 pour Classes, 2 pour Élèves), pas un de plus');
    assert.deepEqual(part.verification, []);
    const done = await importExcelToPostgres(pool, s.plan, s.report, { ...s.options, batchSize: 2 });
    assert.equal(done.status, 'completed'); assert.equal(done.run.attempts, 2); assert.equal(done.run.resumed, true);
    assert.equal(done.run.alreadyImportedBeforeThisAttempt, 5); assert.equal(done.run.importedThisAttempt, 6);
    assert.equal(done.runId, part.runId, 'même exécution reprise, pas une nouvelle');
    const dump = async x => ({
      eleves: await q(`SELECT matricule, nom, classe, naissance::text, boursier, moyenne::text FROM "${x.plan.schema}".eleves ORDER BY matricule`),
      classes: await q(`SELECT code, libelle FROM "${x.plan.schema}".classes ORDER BY code`),
      notes: await q(`SELECT matricule, matiere, note::text FROM "${x.plan.schema}".notes ORDER BY matricule, matiere, note`),
      map: (await q(`SELECT source_id, excel_row, row_hash FROM "${x.plan.schema}"._berkios_row_map ORDER BY source_id, excel_row`)),
      issues: (await q(`SELECT source_id, excel_row, code, field FROM "${x.plan.schema}"._berkios_import_issues WHERE severity = 'error' ORDER BY source_id, excel_row, code`)),
    });
    assert.deepEqual(await dump(s), await dump(ref));
    assert.equal((await q(`SELECT COUNT(*)::int AS n FROM "${s.plan.schema}"._berkios_import_runs`))[0].n, 1);
  } finally { await s.drop(); await ref.drop(); }
});

test('reprise après arrêt brutal (kill -9) en plein import', pg, async () => {
  const rows = 600; const p = prepare(bigClients(rows), { tenant: 'crash' });
  try {
    await provisionCloudSchema(pool, p.plan);
    const planFile = path.join(p.dir, 'plan.json'); const reportFile = path.join(p.dir, 'report.json');
    fs.writeFileSync(planFile, JSON.stringify(p.plan)); fs.writeFileSync(reportFile, JSON.stringify(p.report));
    const child = spawn(process.execPath, [path.resolve('tests/cloud/helpers/crash-child.mjs'), JSON.stringify({ planFile, reportFile, rows, batchSize: 25, delayMs: 120, port: PORT })], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = ''; const killed = new Promise((resolve, reject) => {
      child.stdout.on('data', chunk => { out += chunk; if (/BATCH 5\b/.test(out)) { child.kill('SIGKILL'); } });
      child.on('exit', (code, signal) => signal === 'SIGKILL' ? resolve() : reject(new Error(`enfant terminé sans être tué (code ${code}) : ${out}`)));
    });
    await killed;
    const S = `"${p.plan.schema}"`;
    const afterCrash = (await q(`SELECT COUNT(*)::int AS n FROM ${S}.clients`))[0].n;
    assert.ok(afterCrash >= 125 && afterCrash < rows, `import partiel attendu, obtenu ${afterCrash}`);
    assert.equal(afterCrash % 25, 0, 'seuls des lots entiers sont validés');
    assert.equal((await q(`SELECT COUNT(*)::int AS n FROM ${S}._berkios_row_map`))[0].n, afterCrash, 'chaque enregistrement a sa correspondance, même après un crash');
    assert.equal((await q(`SELECT status FROM ${S}._berkios_import_runs`))[0].status, 'running', 'le crash n’a pas pu écrire de statut');
    const done = await importExcelToPostgres(pool, p.plan, p.report, { ...p.source, workbook: makeWorkbook(bigClients(rows)), batchSize: 25 });
    assert.equal(done.status, 'completed'); assert.equal(done.run.resumed, true);
    assert.equal(done.run.alreadyImportedBeforeThisAttempt, afterCrash); assert.equal(done.run.importedThisAttempt, rows - afterCrash);
    assert.equal((await q(`SELECT COUNT(*)::int AS n, COUNT(DISTINCT id)::int AS d FROM ${S}.clients`))[0].n, rows);
    assert.equal((await q(`SELECT COUNT(DISTINCT record_id)::int AS d FROM ${S}._berkios_row_map`))[0].d, rows);
    assert.ok(done.verification.every(v => v.ok));
  } finally { await q(`DROP SCHEMA IF EXISTS "${p.plan.schema}" CASCADE`); p.cleanup(); }
});

test('une clé déjà présente en base est rejetée et jamais écrasée', pg, async () => {
  const s = await school(); await s.provision();
  try {
    await q(`INSERT INTO "${s.plan.schema}".classes (code, libelle) VALUES ('6A', 'MODIFIÉ PAR UN UTILISATEUR')`);
    const rep = await importExcelToPostgres(pool, s.plan, s.report, s.options);
    assert.equal(rep.status, 'completed');
    assert.equal((await q(`SELECT libelle FROM "${s.plan.schema}".classes WHERE code = '6A'`))[0].libelle, 'MODIFIÉ PAR UN UTILISATEUR');
    const classes = tableOf(rep, 'classes');
    assert.deepEqual(classes.rows.rejectedByCode, { PRIMARY_KEY_EXISTS_IN_DATABASE: 1 });
    assert.equal(classes.imported.total, 2); assert.equal(classes.rows.valid, 2);
    assert.ok(rep.verification.every(v => v.ok));
    assert.equal(await createRowMapLookup(pool, s.plan).byRecordId('sheet_1_classes', '6A'), null, 'pas de correspondance pour une ligne non importée');
  } finally { await s.drop(); }
});

test('verrou : deux importations simultanées du même schéma sont refusées', pg, async () => {
  const p = prepare(bigClients(100), { tenant: 'lock' });
  try {
    await provisionCloudSchema(pool, p.plan);
    let release; const gate = new Promise(r => { release = r; });
    let entered; const inside = new Promise(r => { entered = r; });
    const first = importExcelToPostgres(pool, p.plan, p.report, { ...p.source, workbook: makeWorkbook(bigClients(100)), batchSize: 50, hooks: { afterBatch: async () => { entered(); await gate; } } });
    await inside;
    await assert.rejects(() => importExcelToPostgres(pool, p.plan, p.report, { ...p.source, workbook: makeWorkbook(bigClients(100)) }), e => e.code === 'IMPORT_IN_PROGRESS');
    release(); assert.equal((await first).status, 'completed');
  } finally { await q(`DROP SCHEMA IF EXISTS "${p.plan.schema}" CASCADE`); p.cleanup(); }
});

test('reprise refusée si le plan ou les options ont changé', pg, async () => {
  const s = await school(); await s.provision();
  try {
    await importExcelToPostgres(pool, s.plan, s.report, { ...s.options, batchSize: 2, stopAfterBatches: 1 });
    await assert.rejects(() => importExcelToPostgres(pool, s.plan, s.report, { ...s.options, relations: [] }), e => e.code === 'RESUME_MISMATCH');
    const resumed = await importExcelToPostgres(pool, s.plan, s.report, s.options);
    assert.equal(resumed.status, 'completed');
  } finally { await s.drop(); }
});

test('orphanPolicy=warn : références orphelines importées, clé étrangère non posée et signalée', pg, async () => {
  const s = await school({ orphanPolicy: 'warn' }); await s.provision();
  try {
    const rep = await importExcelToPostgres(pool, s.plan, s.report, s.options);
    assert.equal(rep.status, 'completed');
    assert.equal(tableOf(rep, 'notes').rows.valid, 6, 'aucune note rejetée : les orphelins sont seulement signalés');
    assert.deepEqual(rep.relations.foreignKeys.map(f => f.status), ['skipped', 'skipped']);
    // E006 (classe inconnue) est gardé en mode warn : seules E004 (rejeté pour sa moyenne) et E099 (inconnu) sont orphelines.
    assert.equal(tableOf(rep, 'notes').rows.warningsByCode.ORPHAN_REFERENCE, 2);
    assert.equal(tableOf(rep, 'eleves').rows.warningsByCode.ORPHAN_REFERENCE, 1);
  } finally { await s.drop(); }
});

test('refuse d’importer si le schéma n’a pas été provisionné', pg, async () => {
  const s = await school();
  try { await assert.rejects(() => importExcelToPostgres(pool, s.plan, s.report, s.options), e => e instanceof ImportError && e.code === 'SCHEMA_MISSING'); }
  finally { s.cleanup(); }
});

test('bloque les mots de passe bruts et masque leur valeur dans le rapport de simulation', async () => {
  const secret = 'SuperSecret-2026';
  const p = prepare({ Utilisateurs: [['Identifiant', 'Mot de passe'], ['U001', secret], ['U002', null]] });
  try {
    const rep = await importExcelToPostgres(null, p.plan, p.report, { ...p.source, dryRun: true });
    assert.equal(rep.tables[0].rows.rejected, 1);
    assert.equal(rep.tables[0].rows.valid, 1);
    assert.equal(rep.tables[0].rows.rejectedByCode.SENSITIVE_FIELD_REQUIRES_TRANSFORM, 1);
    const serialized = JSON.stringify(rep);
    assert.equal(serialized.includes(secret), false, 'la valeur sensible ne doit apparaître nulle part dans le rapport');
    assert.equal(serialized.includes('raw'), false, 'le rapport public ne doit pas exposer les valeurs brutes');
    assert.ok(p.plan.warnings.some(w => /traitement sécurisé/.test(w)));
  } finally { p.cleanup(); }
});
