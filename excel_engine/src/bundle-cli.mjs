#!/usr/bin/env node
import path from 'node:path';
import { importExcelBundle } from './bundle-importer.mjs';

const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node src/bundle-cli.mjs <manifest.json> [sortie.berkios.json]');
  console.log('Valide les fichiers associés puis importe le classeur. Les sources VBA sont analysées statiquement, jamais exécutées.');
  process.exit(args.length ? 0 : 2);
}
try {
  const [manifest, output] = args;
  const result = importExcelBundle(path.resolve(manifest), { output: output ? path.resolve(output) : undefined });
  console.log(`Projet créé : ${result.outputPath}`);
  console.log(`Fichiers associés : ${result.bundle.files} | modules VBA : ${result.bundle.vbaModules} | UserForms : ${result.bundle.userForms}`);
  console.log(`Feuilles : ${result.summary.sheets} | cellules : ${result.summary.cells} | formules : ${result.summary.formulas} | diagnostics : ${result.summary.diagnostics}`);
} catch (error) {
  console.error(`Échec de l'import du bundle : ${error.message}`);
  process.exitCode = 1;
}
