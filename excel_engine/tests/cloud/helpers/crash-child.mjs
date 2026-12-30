// Processus enfant des tests de reprise : importe lentement puis se fait tuer (SIGKILL) par le test parent.
import fs from 'node:fs';
import { createMiniPool } from './mini-pg.mjs';
import { makeWorkbook, bigClients } from './import-fixtures.mjs';
import { importExcelToPostgres } from '../../../src/cloud/importer.mjs';

const { planFile, reportFile, rows, batchSize, delayMs, port } = JSON.parse(process.argv[2]);
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8')); const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
const pool = createMiniPool({ port });
await importExcelToPostgres(pool, plan, report, {
  workbook: makeWorkbook(bigClients(rows)), workbookSha256: report.source.sha256, batchSize,
  hooks: { afterBatch: async ({ batches }) => { process.stdout.write(`BATCH ${batches}\n`); await new Promise(r => setTimeout(r, delayMs)); } },
});
process.stdout.write('DONE\n');
await pool.end();
