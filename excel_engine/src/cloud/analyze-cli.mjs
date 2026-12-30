#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { analyzeExcelWorkbook } from './analyzer.mjs';

const args = process.argv.slice(2);
const input = args.find(a => !a.startsWith('--'));
if (!input || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node src/cloud/analyze-cli.mjs <classeur.xlsx|xlsm|xls> [--out rapport.json]');
  process.exit(input ? 0 : 2);
}
const outIndex = args.indexOf('--out');
const output = outIndex >= 0 ? path.resolve(args[outIndex + 1]) : `${path.resolve(input)}.cloud-analysis.json`;
try {
  const report = analyzeExcelWorkbook(input);
  fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`Analyse terminée : ${report.workbook.sheetCount} feuille(s), ${report.tables.length} table(s) candidate(s).`);
  console.log(`État : ${report.readiness.status}`);
  console.log(`Rapport : ${output}`);
  if (report.diagnostics.length) console.log(`Diagnostics : ${report.diagnostics.length} (voir le rapport).`);
} catch (error) {
  console.error(`Analyse impossible : ${error.message}`);
  process.exitCode = 1;
}
