#!/usr/bin/env node
/**
 * Benchmark reproductible du moteur de calcul BERKIOS Excel.
 *
 * Usage:
 *   node scripts/benchmark-calculation.mjs
 *   EXCEL_ROWS=10000 EXCEL_FORMULAS=2000 node scripts/benchmark-calculation.mjs
 *   EXCEL_ROWS=100000 EXCEL_FORMULAS=20000 node --max-old-space-size=8192 scripts/benchmark-calculation.mjs
 *
 * Les résultats sont une mesure du runtime actuel, pas une promesse de performance.
 */
import { performance } from 'node:perf_hooks';
import { recalculateWorkbook } from '../src/formula-runtime.mjs';

const ROWS = positiveInt(process.env.EXCEL_ROWS, 10_000);
const FORMULAS = positiveInt(process.env.EXCEL_FORMULAS, 2_000);
const c = value => ({ type: typeof value === 'number' ? 'n' : 's', value });
const formula = value => ({ type: 'n', value: { value: null, formula: value } });

const data = { name: 'Données', cells: {} };
data.cells.A1 = c('Produit');
data.cells.B1 = c('Montant');
for (let row = 2; row <= ROWS + 1; row++) {
  data.cells[`A${row}`] = c(`P${row % 100}`);
  data.cells[`B${row}`] = c(row % 37);
}
const results = { name: 'Résultats', cells: {} };
for (let i = 1; i <= FORMULAS; i++) {
  const row = i + 1;
  // 2 tests réalistes : agrégat conditionnel et recherche exacte.
  results.cells[`A${row}`] = formula(`=SUMIF(Données!$A$2:$A$${ROWS + 1},"P${i % 100}",Données!$B$2:$B$${ROWS + 1})`);
  results.cells[`B${row}`] = formula(`=VLOOKUP("P${i % 100}",Données!$A$2:$B$${ROWS + 1},2,FALSE)`);
}
const sheets = [data, results];
const heapBefore = process.memoryUsage().heapUsed;
const start = performance.now();
const diagnostics = recalculateWorkbook(sheets);
const elapsedMs = performance.now() - start;
const heapAfter = process.memoryUsage().heapUsed;
const first = results.cells.A2?.value?.calculatedValue;
const second = results.cells.B2?.value?.calculatedValue;
console.log(JSON.stringify({
  engine: 'BERKIOS Excel Engine',
  rows: ROWS,
  formulaPairs: FORMULAS,
  formulaCount: FORMULAS * 2,
  elapsedMs: Math.round(elapsedMs * 100) / 100,
  targetMs: 2000,
  targetMet: elapsedMs < 2000,
  heapDeltaMiB: Math.round((heapAfter - heapBefore) / 1024 / 1024 * 100) / 100,
  diagnostics: diagnostics.length,
  sample: { sumif: first, vlookup: second },
  node: process.version,
}, null, 2));

function positiveInt(raw, fallback) {
  const value = Number(raw ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Valeur invalide : ${raw}`);
  return value;
}
