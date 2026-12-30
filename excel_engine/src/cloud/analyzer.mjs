import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadXlsx() {
  try { return require('xlsx'); }
  catch { throw new Error('Dépendance absente : exécutez npm install dans excel_engine/.'); }
}

const ID_HEADERS = /^(id|uuid|code|référence|reference|matricule|numero|numéro|n°|clé|cle|art|article|sku|identifiant)$/i;
const NORMALIZE = value => String(value ?? '').trim().toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

function isEmpty(value) { return value === null || value === undefined || String(value).trim() === ''; }
function columnName(n) { let s = ''; for (; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }
function countUnique(values) { return new Set(values.filter(v => !isEmpty(v)).map(v => v instanceof Date ? v.toISOString() : String(v))).size; }
function valueType(value) { return value instanceof Date ? 'date' : typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'string'; }
function recommendPostgresType(header, inferredTypes) {
  const key = NORMALIZE(header);
  // Identifiers, contact details and secrets are labels, not quantities. Keeping
  // them as TEXT preserves leading zeros, + prefixes and non-numeric characters.
  if (/(^|_)(telephone|tel|phone|mobile|portable|code_postal|postal_code|mot_de_passe|password|pass|iban|bic|compte|numero|num|matricule|code|sku|reference|ref)(_|$)/i.test(key)) return 'TEXT';
  if (inferredTypes.length === 1 && inferredTypes[0] === 'boolean') return 'BOOLEAN';
  if (inferredTypes.length === 1 && inferredTypes[0] === 'date') return 'TIMESTAMPTZ';
  if (inferredTypes.length === 1 && inferredTypes[0] === 'number') return 'NUMERIC';
  return 'TEXT';
}
function scoreHeader(row, followingRows) {
  const labels = row.values.filter(v => !isEmpty(v));
  if (labels.length < 2) return -1;
  const textLabels = labels.filter(v => typeof v === 'string' && String(v).trim().length > 0).length;
  const uniqueLabels = countUnique(labels);
  const next = followingRows.filter(item => item.row > row.row).slice(0, 12);
  if (!next.length) return -1;
  const populatedNext = next.filter(item => item.populated >= 2).length;
  const dataRatio = populatedNext / next.length;
  const headerRatio = textLabels / labels.length;
  const uniqueRatio = uniqueLabels / labels.length;
  // Prefer rows with text labels followed by consistently populated records.
  return labels.length * 1.5 + headerRatio * 4 + uniqueRatio * 2 + dataRatio * 5 - (row.populated < 2 ? 20 : 0);
}
function formulaReferences(formula) {
  const refs = new Set();
  // Capture qualified sheet references, including ranges. This is inventory only;
  // it deliberately does not attempt to evaluate Excel formula semantics.
  const qualified = /(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_. ]*))!\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/g;
  let match;
  while ((match = qualified.exec(formula))) refs.add(`${(match[1] || match[2]).replace(/''/g, "'").trim()}!${match[3]}${match[4]}${match[5] ? `:${match[5]}${match[6]}` : ''}`);
  return [...refs];
}

/**
 * Analyse structurelle d'un classeur Excel pour préparer sa projection vers PostgreSQL.
 * Aucune macro n'est exécutée et aucune donnée n'est envoyée sur un serveur.
 */
export function analyzeExcelWorkbook(inputPath, options = {}) {
  const absolute = path.resolve(inputPath);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) throw new Error(`Classeur introuvable : ${absolute}`);
  const ext = path.extname(absolute).toLowerCase();
  if (!['.xlsx', '.xlsm', '.xls'].includes(ext)) throw new Error('Format non pris en charge : utilisez .xlsx, .xlsm ou .xls.');
  const buffer = fs.readFileSync(absolute);
  const XLSX = options.xlsx || loadXlsx();
  const workbook = XLSX.read(buffer, { type: 'buffer', cellFormula: true, cellDates: true, bookVBA: true, bookFiles: true });
  const diagnostics = [];
  const tables = [];
  const allFormulas = [];
  const sheets = workbook.SheetNames.map((name, sheetIndex) => {
    const ws = workbook.Sheets[name];
    const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
    const populatedRows = [];
    const formulaCells = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const values = [];
      let populated = 0;
      for (let c = range.s.c; c <= range.e.c; c++) {
        const address = XLSX.utils.encode_cell({ r, c });
        const cell = ws[address];
        if (cell && !isEmpty(cell.v)) populated++;
        if (cell?.f) {
          const formula = `=${cell.f}`;
          const item = { sheet: name, cell: address, formula, references: formulaReferences(cell.f) };
          formulaCells.push(item); allFormulas.push(item);
        }
        values.push(cell?.v ?? null);
      }
      if (populated) populatedRows.push({ row: r + 1, values, populated });
    }

    // Evaluate several possible header rows instead of assuming the first populated row
    // is a data table. This avoids treating report titles and dashboard labels as headers.
    const candidates = populatedRows.slice(0, 40).map(row => ({ row: row.row, score: scoreHeader(row, populatedRows), populated: row.populated }))
      .filter(candidate => candidate.score >= 0).sort((a, b) => b.score - a.score);
    const headerCandidate = candidates[0];
    const header = headerCandidate ? populatedRows.find(row => row.row === headerCandidate.row) : null;
    let detectedTable = null;
    if (header && populatedRows.some(row => row.row > header.row && row.populated >= 2)) {
      const headerValues = header.values.map((v, i) => ({ value: isEmpty(v) ? `Colonne_${columnName(range.s.c + i + 1)}` : String(v).trim(), column: range.s.c + i }))
        .filter(item => !isEmpty(item.value));
      const dataRows = populatedRows.filter(row => row.row > header.row && row.populated >= 1);
      const fields = headerValues.map(item => {
        const values = dataRows.map(row => row.values[item.column - range.s.c] ?? null);
        const unique = countUnique(values);
        const nonEmpty = values.filter(v => !isEmpty(v));
        const samples = [...new Set(nonEmpty.map(valueType))];
        const semanticId = ID_HEADERS.test(item.value.trim());
        const sensitive = /(^|_)(mot_de_passe|password|pass|secret|token)(_|$)/i.test(NORMALIZE(item.value));
        const recommendedPostgresType = recommendPostgresType(item.value, samples);
        const fullyUnique = nonEmpty.length >= 2 && unique === nonEmpty.length;
        const candidate = fullyUnique && (semanticId || dataRows.length >= 10);
        return {
          excelColumn: columnName(item.column + 1), sourceHeader: item.value,
          field: NORMALIZE(item.value) || `colonne_${item.column + 1}`,
          nullable: nonEmpty.length !== values.length, inferredTypes: samples,
          nonEmptyCount: nonEmpty.length, uniqueCount: unique,
          primaryKeyCandidate: candidate,
          primaryKeyConfidence: candidate ? (semanticId ? 'high' : 'medium') : 'none',
          primaryKeyReason: candidate ? (semanticId ? 'semantic_header_and_unique_values' : 'unique_values_review_required') : null,
          recommendedPostgresType, sensitive,
          typeRecommendationReason: sensitive ? 'secret_should_be_stored_as_a_hash_or_protected_text' : recommendedPostgresType === 'TEXT' && samples.includes('number') ? 'identifier_or_contact_value_must_preserve_format' : 'inferred_from_cell_values',
        };
      });
      const endRow = dataRows.length ? Math.max(...dataRows.map(row => row.row)) : header.row;
      const startCol = Math.min(...headerValues.map(x => x.column)) + 1;
      const endCol = Math.max(...headerValues.map(x => x.column)) + 1;
      const tableId = `sheet_${sheetIndex + 1}_${NORMALIZE(name) || 'feuille'}`;
      detectedTable = {
        id: tableId, name, sourceRange: `${columnName(startCol)}${header.row}:${columnName(endCol)}${endRow}`,
        headerRow: header.row, headerConfidence: headerCandidate.score,
        dataRowCount: dataRows.length, fields,
      };
      tables.push(detectedTable);
      if (fields.some(f => !f.field)) diagnostics.push({ severity: 'warning', code: 'FIELD_NAME_EMPTY', sheet: name, message: 'Un ou plusieurs en-têtes nécessitent un nom de champ.' });
      const duplicates = fields.map(f => f.field).filter((f, i, a) => a.indexOf(f) !== i);
      if (duplicates.length) diagnostics.push({ severity: 'warning', code: 'DUPLICATE_FIELD_NAMES', sheet: name, fields: [...new Set(duplicates)], message: 'Des en-têtes produisent le même identifiant de champ ; une validation manuelle est requise.' });
      if (!fields.some(f => f.primaryKeyCandidate)) diagnostics.push({ severity: 'warning', code: 'PRIMARY_KEY_NOT_DETECTED', sheet: name, message: 'Aucune clé primaire candidate fiable : choisissez une clé ou demandez à BERKIOS de générer un identifiant.' });
      else if (!fields.some(f => f.primaryKeyConfidence === 'high')) diagnostics.push({ severity: 'info', code: 'PRIMARY_KEY_REVIEW', sheet: name, message: 'Une colonne unique est candidate à la clé primaire, mais son en-tête ne confirme pas explicitement son rôle.' });
    }
    const hidden = workbook.Workbook?.Sheets?.find(s => s.name === name)?.Hidden ?? 0;
    return { name, state: hidden === 0 ? 'visible' : hidden === 1 ? 'hidden' : 'veryHidden', usedRange: ws['!ref'] || null, populatedRowCount: populatedRows.length, formulaCount: formulaCells.length, formulas: formulaCells, headerCandidates: candidates.slice(0, 5), detectedTable };
  });

  const definedNames = (workbook.Workbook?.Names || []).map(n => ({
    name: n.Name, reference: n.Ref, sheetIndex: n.Sheet ?? null,
    broken: /#REF!/i.test(String(n.Ref || '')),
  }));
  const brokenNames = definedNames.filter(item => item.broken);
  for (const item of brokenNames) diagnostics.push({ severity: 'warning', code: 'BROKEN_DEFINED_NAME', name: item.name, reference: item.reference, message: `Le nom défini « ${item.name} » contient une référence #REF! et doit être corrigé dans Excel.` });

  const vbaPresent = ext === '.xlsm' && Boolean(workbook.vbaraw);
  if (ext === '.xlsm' && !vbaPresent) diagnostics.push({ severity: 'warning', code: 'VBA_PROJECT_NOT_EXPOSED', message: 'Le classeur est au format XLSM, mais le projet VBA n’a pas été exposé par le lecteur ; vérifier l’inventaire OOXML avant publication.' });
  if (!tables.length) diagnostics.push({ severity: 'warning', code: 'NO_STRUCTURED_DATA_DETECTED', message: 'Aucun tableau de données suffisamment identifiable ; une configuration manuelle sera nécessaire.' });
  const formulaDependencyIndex = allFormulas.map(item => ({ sheet: item.sheet, cell: item.cell, references: item.references }));
  const warnings = diagnostics.filter(item => item.severity === 'warning').length;
  return {
    format: 'berkios-excel-cloud-analysis', version: 2, analyzedAt: new Date().toISOString(),
    source: { fileName: path.basename(absolute), extension: ext, sizeBytes: buffer.length, sha256: crypto.createHash('sha256').update(buffer).digest('hex') },
    workbook: { sheetCount: sheets.length, definedNameCount: definedNames.length, vbaPresent, formulaCount: allFormulas.length, brokenDefinedNameCount: brokenNames.length, sheetNames: workbook.SheetNames },
    sheets, tables, definedNames, formulaDependencyIndex, diagnostics,
    readiness: {
      status: diagnostics.some(d => d.severity === 'error') ? 'blocked' : warnings ? 'review_required' : 'ready',
      requiresHumanMapping: diagnostics.some(d => ['PRIMARY_KEY_NOT_DETECTED', 'PRIMARY_KEY_REVIEW', 'DUPLICATE_FIELD_NAMES', 'NO_STRUCTURED_DATA_DETECTED', 'BROKEN_DEFINED_NAME'].includes(d.code)),
    },
    limitations: [
      'La détection des tableaux et des clés est assistée par heuristiques ; les correspondances doivent être validées avant création des tables PostgreSQL.',
      'Les dépendances de formules sont inventoriées statiquement ; elles ne constituent pas une exécution ni une preuve de compatibilité Excel.',
      'Les macros VBA sont détectées mais jamais exécutées par l’analyse Cloud.',
      'Aucune donnée n’est synchronisée et aucun backend distant n’est créé par cette phase.',
    ],
  };
}
