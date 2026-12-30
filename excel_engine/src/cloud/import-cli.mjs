#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { importExcelToPostgres, renderImportReportMarkdown } from './importer.mjs';

const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const has = name => args.includes(name);
const workbookPath = args.find((a, i) => !a.startsWith('--') && !['--analysis', '--plan', '--relations', '--database-url', '--report-out', '--markdown-out', '--batch-size', '--orphans'].includes(args[i - 1]));

if (!workbookPath || has('--help') || has('-h') || !flag('--analysis') || !flag('--plan')) {
  console.log(`Usage: node src/cloud/import-cli.mjs <classeur.xlsx> --analysis rapport.cloud-analysis.json --plan plan.cloud-plan.json
       [--dry-run | --database-url postgres://…  (ou variable DATABASE_URL)]
       [--relations relations.json] [--orphans reject|warn] [--reject-identical-rows]
       [--batch-size 500] [--report-out rapport-import.json] [--markdown-out rapport-import.md] [--strict]

  --dry-run   lit et valide le classeur, détecte doublons et données invalides, n'écrit rien et ne se connecte pas.
  Relancer la même commande après une interruption reprend l'importation après le dernier lot validé.
  --strict    code de sortie 4 si des lignes ont été rejetées.`);
  process.exit(workbookPath ? 0 : 2);
}

const read = file => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
let pool = null;
try {
  const report = read(flag('--analysis')); const plan = read(flag('--plan'));
  let relations = [];
  if (flag('--relations')) {
    const relationsPath = path.resolve(flag('--relations'));
    if (fs.existsSync(relationsPath)) {
      relations = read(relationsPath);
      if (!Array.isArray(relations)) throw new Error('Le fichier relations doit contenir un tableau JSON.');
    } else {
      fs.mkdirSync(path.dirname(relationsPath), { recursive: true });
      fs.writeFileSync(relationsPath, '[]\n', 'utf8');
      console.warn(`Fichier de relations initialisé : ${relationsPath} (aucune relation déclarée).`);
      console.warn('Le dry-run signalera les relations candidates à examiner.');
    }
  }
  const options = { workbookPath, relations, orphanPolicy: flag('--orphans') || 'reject', rejectIdenticalRows: has('--reject-identical-rows'), dryRun: has('--dry-run') };
  if (flag('--batch-size')) options.batchSize = Number(flag('--batch-size'));
  if (!options.dryRun) {
    const url = flag('--database-url') || process.env.DATABASE_URL;
    if (!url) throw new Error('--database-url (ou DATABASE_URL) est requis, ou utilisez --dry-run.');
    let pg; try { pg = await import('pg'); } catch { throw new Error('Le paquet « pg » est requis pour se connecter à PostgreSQL : npm install pg (il n’est pas une dépendance d’Excel Engine).'); }
    pool = new (pg.default?.Pool || pg.Pool)({ connectionString: url, max: 2 });
    options.onProgress = ({ table, done, total }) => process.stderr.write(`\r${table} : ${done}/${total}   `);
  }
  const result = await importExcelToPostgres(pool, plan, report, options);
  if (!options.dryRun) process.stderr.write('\n');
  const jsonOut = path.resolve(flag('--report-out') || `${workbookPath}.import-report.json`);
  fs.writeFileSync(jsonOut, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  const mdOut = path.resolve(flag('--markdown-out') || jsonOut.replace(/\.json$/, '.md'));
  fs.writeFileSync(mdOut, renderImportReportMarkdown(result), 'utf8');
  const s = result.summary;
  console.log(`Statut : ${result.status}${result.alreadyCompleted ? ' (déjà terminée, rien à faire)' : ''}`);
  console.log(`Lignes lues ${s.rowsRead} · valides ${s.rowsValid} · rejetées ${s.rowsRejected} · avertissements ${s.rowsWarned} · importées ${s.rowsImported}`);
  console.log(`Rapport : ${jsonOut}\n         ${mdOut}`);
  if (result.status === 'interrupted') { console.log('Importation interrompue : relancez la même commande pour la reprendre.'); process.exitCode = 3; }
  else if (result.status === 'failed') { console.error('Contrôle de cohérence en échec : voir le rapport.'); process.exitCode = 3; }
  else if (has('--strict') && s.rowsRejected) process.exitCode = 4;
} catch (error) {
  console.error(`Importation impossible : ${error.message}`);
  if (error.resumable) console.error(`L'état est conservé (run ${error.runId}) : corrigez la cause puis relancez la même commande pour reprendre.`);
  process.exitCode = error.code === 'IMPORT_IN_PROGRESS' ? 5 : 1;
} finally { if (pool?.end) await pool.end().catch(() => {}); }
