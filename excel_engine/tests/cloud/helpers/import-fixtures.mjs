import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { analyzeExcelWorkbook } from '../../../src/cloud/analyzer.mjs';
import { buildCloudSchemaPlan } from '../../../src/cloud/cloud-engine.mjs';

/** Construit un classeur « forme SheetJS » (mêmes cellules {t,v,w,f} que `xlsx`). */
const letters = n => { let s = ''; for (n += 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
export const ERR = (text = '#N/A') => ({ t: 'e', v: 42, w: text });
export const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

function cell(value) {
  if (value === null || value === undefined) return null;
  if (value && value.t === 'e') return value;
  if (value instanceof Date) return { t: 'd', v: value };
  if (typeof value === 'number') return { t: 'n', v: value };
  if (typeof value === 'boolean') return { t: 'b', v: value };
  return { t: 's', v: String(value) };
}
export function makeWorkbook(sheets) {
  const Sheets = {};
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = {}; let maxCol = 0;
    rows.forEach((row, r) => row.forEach((value, c) => { const built = cell(value); if (built) { ws[`${letters(c)}${r + 1}`] = built; maxCol = Math.max(maxCol, c); } }));
    ws['!ref'] = `A1:${letters(maxCol)}${rows.length}`;
    Sheets[name] = ws;
  }
  return { SheetNames: Object.keys(sheets), Sheets, Workbook: { Sheets: Object.keys(sheets).map(name => ({ name, Hidden: 0 })), Names: [] } };
}
export function fakeXlsx(workbook) {
  const col = s => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  return { read: () => workbook, utils: {
    decode_range(ref) { const [a, b] = ref.split(':'); const p = x => { const m = /([A-Z]+)(\d+)/.exec(x); return { r: Number(m[2]) - 1, c: col(m[1]) }; }; return { s: p(a), e: p(b) }; },
    encode_cell({ r, c }) { return `${letters(c)}${r + 1}`; },
  } };
}

export const SCHOOL = {
  Classes: [['Code', 'Libellé'], ['6A', 'Sixième A'], ['6B', 'Sixième B'], ['5A', 'Cinquième A']],
  Élèves: [
    ['Matricule', 'Nom', 'Classe', 'Naissance', 'Boursier', 'Moyenne'],
    ['E001', 'Awa', '6A', D(2012, 3, 5), true, 14.5],            // 2  ok
    ['E002', 'Jean', '6B', D(2012, 7, 19), false, '12,5'],       // 3  ok (moyenne convertie)
    ['E003', 'Fatou', '5A', D(2011, 1, 1), 'oui', 16],           // 4  ok (booléen converti)
    ['E002', 'Jean', '6B', D(2012, 7, 19), false, 12.5],         // 5  doublon identique
    ['E004', 'Paul', '6A', D(2012, 1, 1), false, 'abc'],         // 6  type invalide
    [null, null, null, null, null, null],                        // 7  ligne vide
    ['E005', null, '6A', D(2012, 2, 2), false, 11],              // 8  nom obligatoire absent
    ['E006', 'Marie', '9Z', D(2012, 5, 5), false, 13],           // 9  classe inconnue (orpheline)
    ['E003', 'Fatou B', '5A', D(2011, 1, 1), false, 16],         // 10 conflit de clé
    ['e001', 'Awa bis', '6A', D(2012, 3, 5), false, 9],          // 11 quasi-doublon de E001 (avertissement)
    ['E007', 'Luc', '6B', D(2012, 6, 6), false, ERR()],          // 12 cellule en erreur
    ['E008', 'Zoé', '6B', '31/02/2012', false, 10],              // 13 date inexistante
    ['E009', 'Ibra', '6A', '05/03/2012', 'non', 10],             // 14 ok (date française convertie)
  ],
  Notes: [
    ['Matricule', 'Matière', 'Note'],
    ['E001', 'Maths', 15],   // 2 ok
    ['E001', 'Maths', 15],   // 3 contenu identique (avertissement, importée)
    ['E002', 'Français', 11],// 4 ok
    ['E004', 'Maths', 10],   // 5 parent rejeté
    ['E006', 'Maths', 9],    // 6 parent rejeté par cascade
    ['E099', 'Maths', 8],    // 7 parent inexistant
  ],
};

export const SCHOOL_MAPPING = {
  sheet_2_eleves: { primaryKeyField: 'matricule', fields: { nom: { nullable: false }, naissance: { type: 'DATE' }, boursier: { type: 'BOOLEAN' }, moyenne: { type: 'NUMERIC' } } },
  sheet_3_notes: { fields: { note: { type: 'NUMERIC' } } },
};
export const SCHOOL_RELATIONS = [
  { from: { source: 'sheet_2_eleves', field: 'classe' }, to: { source: 'sheet_1_classes' } },
  { from: { source: 'sheet_3_notes', field: 'matricule' }, to: { source: 'sheet_2_eleves' } },
];

/** Analyse + plan (comme le ferait le CLI) à partir d'un classeur en mémoire. */
export function prepare(sheets, { mapping = {}, tenant } = {}) {
  const workbook = makeWorkbook(sheets); const xlsx = fakeXlsx(workbook);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'berkios-import-')); const file = path.join(dir, 'classeur.xlsx');
  fs.writeFileSync(file, `classeur-test-${crypto.randomUUID()}`);
  const report = analyzeExcelWorkbook(file, { xlsx });
  const plan = buildCloudSchemaPlan(report, { tenantId: tenant || `t-${crypto.randomUUID().slice(0, 8)}`, mapping });
  return { workbook, xlsx, file, dir, report, plan, source: { workbook, workbookSha256: report.source.sha256 }, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

export function bigClients(count) {
  const rows = [['Id', 'Nom', 'Montant']];
  for (let i = 1; i <= count; i++) rows.push([`C${String(i).padStart(5, '0')}`, `Client ${i}`, i * 1.5]);
  return { Clients: rows };
}
