import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { quoteIdentifier as q } from './cloud-engine.mjs';
import { hashSecret, secretText, SENSITIVE_MODES, SECRET_MAX_LENGTH, normalizeScryptParams } from './secrets.mjs';

/**
 * Importation initiale des lignes d'un classeur Excel vers PostgreSQL (phase 3).
 *
 * Principes :
 *  - le classeur est lu, converti et validé EN MÉMOIRE avant toute écriture (scan déterministe) ;
 *  - seules les lignes valides sont écrites, par lots transactionnels ;
 *  - chaque lot écrit atomiquement les enregistrements ET leur correspondance ligne Excel ↔ PostgreSQL ;
 *  - l'état est donc toujours cohérent : un arrêt brutal (kill -9, coupure) laisse des lots entiers,
 *    et une relance reprend exactement après le dernier lot validé ;
 *  - rien n'est jamais écrasé : une clé déjà présente en base est rejetée, pas mise à jour.
 */

const require = createRequire(import.meta.url);
export const IMPORT_REPORT_FORMAT = 'berkios-excel-cloud-import-report';
export const IMPORT_TABLES = Object.freeze({ runs: '_berkios_import_runs', progress: '_berkios_import_progress', rowMap: '_berkios_row_map', issues: '_berkios_import_issues' });
const MAX_PARAMS = 60000; // limite du protocole PostgreSQL : 65535
const DEFAULT_BATCH_SIZE = 500;
const MAX_ISSUES_PER_TABLE_IN_REPORT = 500;

export class ImportError extends Error {
  constructor(code, message, extra = {}) { super(message); this.name = 'ImportError'; this.code = code; Object.assign(this, extra); }
}

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const isBlank = value => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
const pad = (n, size = 2) => String(n).padStart(size, '0');
const normalizeKey = value => String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase('fr').replace(/\s+/g, ' ');

/* ------------------------------------------------------------------ */
/* Conversion et validation des cellules                                */
/* ------------------------------------------------------------------ */

const TRUE_WORDS = new Set(['true', 'vrai', 'oui', 'yes', 'y', 'o', '1']);
const FALSE_WORDS = new Set(['false', 'faux', 'non', 'no', 'n', '0']);
const INT_LIMITS = { INTEGER: 2147483647, BIGINT: Number.MAX_SAFE_INTEGER };

function displayValue(cell) {
  if (!cell) return null;
  if (cell.v instanceof Date) return Number.isNaN(cell.v.getTime()) ? String(cell.w ?? '') : cell.v.toISOString();
  return cell.w ?? cell.v ?? null;
}
function isoDate(date) { return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`; }
function validCalendarDate(y, m, d) { const date = new Date(Date.UTC(y, m - 1, d)); return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d; }

function parseDateString(text) {
  const trimmed = text.trim();
  let match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed); // jj/mm/aaaa (usage français)
  if (match) {
    const [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
    return validCalendarDate(y, m, d) ? new Date(Date.UTC(y, m - 1, d)) : null;
  }
  match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(trimmed);
  if (!match || !validCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) return null;
  const iso = match[4] ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] || '00'}${match[7] || ''}${match[8] || 'Z'}` : `${match[1]}-${match[2]}-${match[3]}T00:00:00Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseNumberString(text) {
  let s = text.replace(/[\s  ]/g, '');
  if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
  else if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); // 1,234.56
  else if (/^[+-]?\d*,\d+$/.test(s)) s = s.replace(',', '.'); // 12,5
  return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) && Number.isFinite(Number(s)) ? s : null;
}

/**
 * Convertit une cellule SheetJS vers la valeur à insérer.
 * Retourne { value } ou { error: {code,message} } ; `coerced` signale un avertissement.
 */
export function convertCell(field, cell) {
  if (cell && cell.t === 'e') return { error: { code: 'CELL_ERROR', message: `Cellule en erreur Excel (${cell.w ?? cell.v}).` } };
  const raw = cell?.v;
  if (isBlank(raw)) return { value: null };
  const mismatch = expected => ({ error: { code: 'TYPE_MISMATCH', message: `Valeur « ${displayValue(cell)} » incompatible avec le type ${expected}.` } });
  switch (field.type) {
    case 'TEXT':
      if (typeof raw === 'string') return { value: raw };
      if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? mismatch('TEXT') : { value: raw.toISOString() };
      if (typeof raw === 'boolean') return { value: raw ? 'true' : 'false' };
      return { value: String(raw) };
    case 'NUMERIC': case 'INTEGER': case 'BIGINT': {
      let number; let coerced = false;
      if (typeof raw === 'number') number = raw;
      else if (typeof raw === 'string') { const parsed = parseNumberString(raw); if (parsed === null) return mismatch(field.type); number = Number(parsed); coerced = true; }
      else return mismatch(field.type);
      if (!Number.isFinite(number)) return mismatch(field.type);
      if (field.type !== 'NUMERIC') {
        if (!Number.isInteger(number)) return { error: { code: 'TYPE_MISMATCH', message: `Valeur « ${displayValue(cell)} » : entier attendu (${field.type}).` } };
        if (Math.abs(number) > INT_LIMITS[field.type]) return { error: { code: 'OUT_OF_RANGE', message: `Valeur « ${displayValue(cell)} » hors limites pour ${field.type}.` } };
      }
      return { value: String(number), coerced };
    }
    case 'BOOLEAN': {
      if (typeof raw === 'boolean') return { value: raw };
      const word = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim().toLocaleLowerCase('fr') : null;
      if (word !== null && TRUE_WORDS.has(word)) return { value: true, coerced: true };
      if (word !== null && FALSE_WORDS.has(word)) return { value: false, coerced: true };
      return mismatch('BOOLEAN');
    }
    case 'TIMESTAMPTZ': case 'DATE': {
      let date = null; let coerced = false;
      if (raw instanceof Date) date = Number.isNaN(raw.getTime()) ? null : raw;
      else if (typeof raw === 'string') { date = parseDateString(raw); coerced = true; }
      if (!date) return mismatch(field.type); // un nombre brut n'est pas deviné comme numéro de série Excel
      return { value: field.type === 'DATE' ? isoDate(date) : date.toISOString(), coerced };
    }
    case 'JSONB': {
      if (typeof raw !== 'string') return { value: JSON.stringify(raw), coerced: true };
      try { JSON.parse(raw); return { value: raw }; } catch { return mismatch('JSONB'); }
    }
    default: return mismatch(field.type);
  }
}

/* ------------------------------------------------------------------ */
/* Configuration                                                        */
/* ------------------------------------------------------------------ */

function planHash(plan) {
  return sha256(JSON.stringify({ schema: plan.schema, tables: plan.tables.map(t => ({ s: t.sourceId, t: t.table, pk: t.primaryKey, g: t.generatedPrimaryKey, f: t.fields.map(f => [f.name, f.type, f.nullable, f.excelColumn, Boolean(f.sensitive), ...(f.sensitiveMode && f.sensitiveMode !== 'reject' ? [f.sensitiveMode] : [])]) })) }));
}

/**
 * Relations entre feuilles. Format :
 *   [{ name?, from: { source, field }, to: { source, field? } }]
 * `source` = identifiant de feuille du plan (sourceId) ou nom de table ; `field` = nom de colonne ou en-tête Excel.
 * La cible est toujours la clé primaire de la table parent.
 */
export function normalizeRelations(plan, relations = []) {
  if (!Array.isArray(relations)) throw new ImportError('CONFIG', 'relations doit être un tableau.');
  const find = ref => {
    const t = plan.tables.find(x => x.sourceId === ref || x.table === ref || x.sourceSheet === ref);
    if (!t) throw new ImportError('CONFIG', `Relation : table inconnue « ${ref} ».`);
    return t;
  };
  const seen = new Set();
  return relations.map((rel, index) => {
    const child = find(rel?.from?.source); const parent = find(rel?.to?.source);
    const childField = child.fields.find(f => f.name === rel.from.field || f.sourceHeader === rel.from.field);
    if (!childField) throw new ImportError('CONFIG', `Relation : champ inconnu « ${rel.from.field} » dans ${child.table}.`);
    if (childField.sensitiveMode) throw new ImportError('CONFIG', `Relation : ${child.table}.${childField.name} est un champ protégé (${childField.sensitiveMode}) ; il ne peut pas porter une relation.`);
    const parentPk = parent.fields.find(f => f.name === parent.primaryKey);
    if (!parentPk) throw new ImportError('CONFIG', `Relation : la table ${parent.table} n'a pas de clé primaire issue d'Excel ; une relation ne peut cibler qu'une clé préservée.`);
    if (rel.to.field && rel.to.field !== parentPk.name && rel.to.field !== parentPk.sourceHeader) throw new ImportError('CONFIG', `Relation : la cible doit être la clé primaire de ${parent.table} (${parentPk.name}).`);
    if (childField.type !== parentPk.type) throw new ImportError('CONFIG', `Relation : types différents (${child.table}.${childField.name} ${childField.type} ≠ ${parent.table}.${parentPk.name} ${parentPk.type}).`);
    const name = rel.name || `${child.table}_${childField.name}_fkey`;
    if (seen.has(name)) throw new ImportError('CONFIG', `Relation en double : ${name}.`);
    seen.add(name);
    const constraint = name.length <= 63 ? name : `${name.slice(0, 50)}_${sha256(name).slice(0, 8)}`;
    q(constraint);
    return { name, constraint, index, childSource: child.sourceId, childTable: child.table, childField: childField.name, childPosition: child.fields.indexOf(childField), parentSource: parent.sourceId, parentTable: parent.table, parentField: parentPk.name };
  });
}

function loadXlsx(options) {
  if (options.xlsx) return options.xlsx;
  try { return require('xlsx'); } catch { throw new ImportError('DEPENDENCY', 'Dépendance absente : exécutez npm install dans excel_engine/.'); }
}

function openWorkbook(report, options) {
  if (options.workbook) {
    if (!options.workbookSha256 && !options.allowUnverifiedWorkbook) throw new ImportError('CONFIG', 'workbookSha256 est requis avec un classeur déjà chargé.');
    return { workbook: options.workbook, sha256: options.workbookSha256 || report.source.sha256, fileName: options.workbookName || report.source.fileName };
  }
  if (!options.workbookPath) throw new ImportError('CONFIG', 'workbookPath est requis.');
  const absolute = path.resolve(options.workbookPath);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) throw new ImportError('CONFIG', `Classeur introuvable : ${absolute}`);
  const buffer = fs.readFileSync(absolute);
  const XLSX = loadXlsx(options);
  const workbook = XLSX.read(buffer, { type: 'buffer', cellFormula: true, cellDates: true });
  return { workbook, sha256: sha256(buffer), fileName: path.basename(absolute) };
}

/* ------------------------------------------------------------------ */
/* Scan : lecture, conversion, doublons, relations (aucune écriture)    */
/* ------------------------------------------------------------------ */

function parseRangeEnd(range, fallback) {
  const match = /^[A-Z]+(\d+):[A-Z]+(\d+)$/.exec(String(range || ''));
  return match ? Number(match[2]) : fallback;
}

function scanTable(workbook, planTable, sourceTable, rowKey) {
  const ws = workbook.Sheets?.[planTable.sourceSheet];
  if (!ws) throw new ImportError('SHEET_MISSING', `Feuille introuvable dans le classeur : ${planTable.sourceSheet}`);
  const headerRow = sourceTable.headerRow;
  const endRow = parseRangeEnd(sourceTable.sourceRange, headerRow + sourceTable.dataRowCount);
  const fields = planTable.fields;
  const pkPosition = planTable.generatedPrimaryKey ? -1 : fields.findIndex(f => f.name === planTable.primaryKey);
  const result = { sourceId: planTable.sourceId, table: planTable.table, sheet: planTable.sourceSheet, accepted: [], issues: [], stats: { sourceRows: 0, emptyRows: 0, accepted: 0, rejected: 0, warnings: 0, formulaCells: 0, rejectedByCode: {}, warningsByCode: {} } };
  const issue = (severity, excelRow, code, message, extra = {}) => {
    result.issues.push({ sourceId: planTable.sourceId, sheet: planTable.sourceSheet, excelRow, severity, code, message, field: extra.field || '', raw: extra.raw });
  };
  const reject = (excelRow, code, message, extra) => issue('error', excelRow, code, message, extra);
  const seenKeys = new Map(); const nearKeys = new Map(); const contentHashes = new Map();

  for (let excelRow = headerRow + 1; excelRow <= endRow; excelRow++) {
    const cells = fields.map(f => ws[`${f.excelColumn}${excelRow}`]);
    if (cells.every(c => !c || isBlank(c.v))) { result.stats.emptyRows++; continue; }
    result.stats.sourceRows++;
    const raw = () => Object.fromEntries(fields.map((f, i) => [f.name, f.sensitive && !isBlank(cells[i]?.v) ? '[MASQUÉ — CHAMP SENSIBLE]' : displayValue(cells[i])]));
    const values = []; let hasError = false; const rowWarnings = [];
    fields.forEach((field, i) => {
      const cell = cells[i];
      if (field.sensitiveMode === 'discard') { values.push(null); return; }
      if (field.sensitiveMode === 'hash') {
        const text = isBlank(cell?.v) ? null : secretText(cell);
        if (text !== null && text.length > SECRET_MAX_LENGTH) { hasError = true; reject(excelRow, 'SECRET_TOO_LONG', `${field.sourceHeader} (${field.excelColumn}${excelRow}) : valeur sensible de plus de ${SECRET_MAX_LENGTH} caractères non importée.`, { field: field.name, raw: raw() }); values.push(null); return; }
        if (text === null && (!field.nullable)) { hasError = true; reject(excelRow, 'REQUIRED_VALUE_MISSING', `${field.sourceHeader} (${field.excelColumn}${excelRow}) : valeur obligatoire absente.`, { field: field.name, raw: raw() }); }
        values.push(text); // en clair, en mémoire seulement : haché juste avant l'écriture du lot
        return;
      }
      if (field.sensitive && !isBlank(cell?.v)) {
        hasError = true;
        reject(excelRow, 'SENSITIVE_FIELD_REQUIRES_TRANSFORM', `${field.sourceHeader} (${field.excelColumn}${excelRow}) : valeur sensible non importée. Configurez un traitement cryptographique applicatif avant toute persistance.`, { field: field.name, raw: raw() });
        values.push(null);
        return;
      }
      if (cell?.f) {
        result.stats.formulaCells++;
        if (cell.v === undefined) rowWarnings.push({ code: 'FORMULA_WITHOUT_CACHED_VALUE', message: `La formule de ${field.excelColumn}${excelRow} n'a pas de valeur calculée enregistrée ; elle est importée vide.`, field: field.name });
      }
      const converted = convertCell(field, cell);
      if (converted.error) { hasError = true; reject(excelRow, converted.error.code, `${field.sourceHeader} (${field.excelColumn}${excelRow}) : ${converted.error.message}`, { field: field.name, raw: raw() }); values.push(null); return; }
      if (converted.value === null && (!field.nullable || i === pkPosition)) {
        hasError = true;
        reject(excelRow, i === pkPosition ? 'PRIMARY_KEY_MISSING' : 'REQUIRED_VALUE_MISSING', `${field.sourceHeader} (${field.excelColumn}${excelRow}) : valeur obligatoire absente.`, { field: field.name, raw: raw() });
      }
      if (converted.coerced) rowWarnings.push({ code: 'VALUE_COERCED', message: `${field.sourceHeader} (${field.excelColumn}${excelRow}) : « ${displayValue(cell)} » converti en ${field.type}.`, field: field.name });
      values.push(converted.value);
    });
    if (hasError) continue;

    let recordKey = null;
    if (pkPosition >= 0) {
      recordKey = String(values[pkPosition]);
      if (typeof cells[pkPosition]?.v === 'string' && cells[pkPosition].v !== cells[pkPosition].v.trim()) {
        values[pkPosition] = String(values[pkPosition]).trim(); recordKey = values[pkPosition];
        rowWarnings.push({ code: 'PRIMARY_KEY_TRIMMED', message: 'Espaces superflus retirés de la clé primaire.', field: planTable.primaryKey });
      }
    }
    // Les valeurs protégées n'entrent jamais dans l'empreinte de ligne en clair : HMAC à clé éphémère (mémoire du scan).
    const hash = sha256(JSON.stringify(values.map((v, i) => fields[i].sensitiveMode === 'hash' && v !== null ? `hmac:${crypto.createHmac('sha256', rowKey).update(v).digest('hex')}` : v)));
    if (pkPosition >= 0) {
      const first = seenKeys.get(recordKey);
      if (first) {
        reject(excelRow, first.hash === hash ? 'DUPLICATE_ROW_IDENTICAL' : 'DUPLICATE_KEY_CONFLICT', first.hash === hash ? `Ligne identique à la ligne ${first.excelRow} (même clé « ${recordKey} »).` : `Clé « ${recordKey} » déjà utilisée à la ligne ${first.excelRow} avec des valeurs différentes ; la première ligne est conservée.`, { field: planTable.primaryKey, raw: raw() });
        continue;
      }
      const near = normalizeKey(recordKey); const nearFirst = nearKeys.get(near);
      if (nearFirst !== undefined) rowWarnings.push({ code: 'PRIMARY_KEY_NEAR_DUPLICATE', message: `Clé « ${recordKey} » presque identique à « ${nearFirst.key} » (ligne ${nearFirst.excelRow}) : casse, accents ou espaces.`, field: planTable.primaryKey });
      else nearKeys.set(near, { key: recordKey, excelRow });
      seenKeys.set(recordKey, { excelRow, hash });
    } else {
      const first = contentHashes.get(hash);
      if (first) {
        if (planTable.rejectIdenticalRows) { reject(excelRow, 'DUPLICATE_ROW_IDENTICAL', `Ligne identique à la ligne ${first}.`, { raw: raw() }); continue; }
        rowWarnings.push({ code: 'DUPLICATE_ROW_CONTENT', message: `Contenu identique à la ligne ${first} (importée quand même : aucune clé ne permet de les distinguer).` });
      } else contentHashes.set(hash, excelRow);
    }
    for (const w of rowWarnings) issue('warning', excelRow, w.code, w.message, { field: w.field });
    result.accepted.push({ excelRow, values, recordKey, hash });
  }
  // Clé générée alors qu'une colonne ressemble à un identifiant : les doublons n'ont pas pu être détectés par clé.
  result.notices = [];
  if (pkPosition < 0) {
    fields.forEach((field, position) => {
      if (!ID_LIKE_HEADER.test(field.sourceHeader)) return;
      const counts = new Map();
      for (const row of result.accepted) { const v = row.values[position]; if (v !== null) counts.set(v, (counts.get(v) || 0) + 1); }
      const duplicated = [...counts.values()].filter(n => n > 1);
      if (duplicated.length) result.notices.push({ code: 'GENERATED_KEY_WITH_REPEATED_IDENTIFIERS', field: field.name, distinctValuesRepeated: duplicated.length, rowsInvolved: duplicated.reduce((a, n) => a + n, 0), message: `La table utilise une clé générée, mais la colonne « ${field.sourceHeader} » ressemble à un identifiant et contient ${duplicated.length} valeur(s) répétée(s). Si elle doit être unique, déclarez-la comme clé primaire (mapping primaryKeyField) pour que les doublons soient détectés ; sinon ignorez cette remarque (colonne de référence vers une autre feuille, par exemple).` });
    });
  }
  return result;
}

function applyRelations(scans, relations, orphanPolicy) {
  const byId = new Map(scans.map(s => [s.sourceId, s]));
  const stats = relations.map(r => ({ name: r.name, child: r.childTable, field: r.childField, parent: r.parentTable, checked: 0, orphans: 0, enforceable: orphanPolicy === 'reject' }));
  let changed = true; let guard = 0;
  while (changed && guard++ < 1000) {
    changed = false;
    for (const [i, rel] of relations.entries()) {
      const child = byId.get(rel.childSource); const parent = byId.get(rel.parentSource);
      const parentKeys = new Set(parent.accepted.map(r => r.recordKey));
      const kept = [];
      for (const row of child.accepted) {
        const value = row.values[rel.childPosition];
        if (value === null) { kept.push(row); continue; }
        if (guard === 1) stats[i].checked++; // total initial ; les passes suivantes ne font que propager les rejets en cascade
        if (parentKeys.has(String(value))) { kept.push(row); continue; }
        stats[i].orphans++;
        const message = `${rel.childField} = « ${value} » ne correspond à aucune ligne importée de ${rel.parentTable}.`;
        if (orphanPolicy === 'warn') {
          if (!row.orphanWarned?.has(rel.name)) { (row.orphanWarned ||= new Set()).add(rel.name); child.issues.push({ sourceId: child.sourceId, sheet: child.sheet, excelRow: row.excelRow, severity: 'warning', code: 'ORPHAN_REFERENCE', message, field: rel.childField }); }
          kept.push(row);
        } else {
          child.issues.push({ sourceId: child.sourceId, sheet: child.sheet, excelRow: row.excelRow, severity: 'error', code: 'ORPHAN_REFERENCE', message, field: rel.childField, raw: Object.fromEntries(planFieldsOf(child).map((n, k) => [n, child.protectedFields?.[k] && row.values[k] !== null ? '[MASQUÉ — CHAMP SENSIBLE]' : row.values[k]])) });
          changed = true;
        }
      }
      child.accepted = kept;
    }
  }
  return stats;
}
const planFieldsOf = scan => scan.fieldNames;
const ID_LIKE_HEADER = /^(id|uuid|code|référence|reference|matricule|numero|numéro|n°|clé|cle)$/i;

function suggestRelations(scans, plan, declared) {
  const known = new Set(declared.map(r => `${r.childSource}.${r.childField}`));
  const suggestions = [];
  for (const parent of plan.tables) {
    const pk = parent.fields.find(f => f.name === parent.primaryKey);
    if (!pk || parent.generatedPrimaryKey) continue;
    const parentKeys = new Set(scans.find(s => s.sourceId === parent.sourceId).accepted.map(r => r.recordKey));
    for (const child of plan.tables) {
      if (child.sourceId === parent.sourceId) continue;
      child.fields.forEach((field, position) => {
        if (field.name !== pk.name || field.type !== pk.type || child.primaryKey === field.name || known.has(`${child.sourceId}.${field.name}`)) return;
        const values = scans.find(s => s.sourceId === child.sourceId).accepted.map(r => r.values[position]).filter(v => v !== null);
        if (!values.length) return;
        const matching = values.filter(v => parentKeys.has(String(v))).length;
        const coverage = matching / values.length;
        if (coverage >= 0.8) suggestions.push({ from: { source: child.sourceId, field: field.name }, to: { source: parent.sourceId }, coverage: Number(coverage.toFixed(4)), orphanValues: values.length - matching });
      });
    }
  }
  return suggestions;
}

/** Lecture + validation complète, sans aucune écriture. */
export function scanWorkbookForImport(plan, report, options = {}) {
  validateInputs(plan, report);
  const relations = normalizeRelations(plan, options.relations);
  const orphanPolicy = options.orphanPolicy || 'reject';
  if (!['reject', 'warn'].includes(orphanPolicy)) throw new ImportError('CONFIG', 'orphanPolicy doit valoir reject ou warn.');
  const opened = openWorkbook(report, options);
  if (!options.allowStaleReport && opened.sha256 !== report.source.sha256) {
    throw new ImportError('STALE_ANALYSIS', `Le classeur a changé depuis l'analyse (SHA-256 ${opened.sha256.slice(0, 12)}… ≠ ${report.source.sha256.slice(0, 12)}…). Relancez l'analyse et le plan : les lignes ne correspondraient plus.`);
  }
  const rejectIdenticalRows = Boolean(options.rejectIdenticalRows);
  const rowKey = crypto.randomBytes(32);
  const scans = plan.tables.map(planTable => {
    const sourceTable = report.tables.find(t => t.id === planTable.sourceId);
    if (!sourceTable) throw new ImportError('CONFIG', `Table source absente du rapport d'analyse : ${planTable.sourceId}`);
    const scan = scanTable(opened.workbook, { ...planTable, rejectIdenticalRows }, sourceTable, rowKey);
    scan.fieldNames = planTable.fields.map(f => f.name);
    scan.protectedFields = planTable.fields.map(f => Boolean(f.sensitive));
    return scan;
  });
  const relationStats = applyRelations(scans, relations, orphanPolicy);
  for (const scan of scans) {
    scan.stats.accepted = scan.accepted.length;
    scan.stats.rejected = new Set(scan.issues.filter(i => i.severity === 'error').map(i => i.excelRow)).size;
    for (const i of scan.issues) {
      const bucket = i.severity === 'error' ? scan.stats.rejectedByCode : scan.stats.warningsByCode;
      bucket[i.code] = (bucket[i.code] || 0) + 1;
    }
    scan.stats.warnings = scan.issues.filter(i => i.severity === 'warning').length;
  }
  return { scans, relations, relationStats, orphanPolicy, rejectIdenticalRows, workbook: { fileName: opened.fileName, sha256: opened.sha256 }, suggestions: suggestRelations(scans, plan, relations) };
}

function validateInputs(plan, report) {
  if (plan?.format !== 'berkios-excel-cloud-schema-plan') throw new ImportError('CONFIG', 'Plan Cloud Engine invalide.');
  for (const table of plan.tables || []) for (const field of table.fields || []) {
    if (field.sensitiveMode === undefined) continue;
    if (!SENSITIVE_MODES.includes(field.sensitiveMode)) throw new ImportError('CONFIG', `Plan : traitement sensible inconnu « ${field.sensitiveMode} » (${table.table}.${field.name}).`);
    if (field.sensitiveMode === 'hash' && field.type !== 'TEXT') throw new ImportError('CONFIG', `Plan : ${table.table}.${field.name} est haché, son type doit être TEXT.`);
    if (field.sensitiveMode !== 'reject' && field.name === table.primaryKey && !table.generatedPrimaryKey) throw new ImportError('CONFIG', `Plan : ${table.table}.${field.name} est protégé, il ne peut pas être la clé primaire.`);
    if (field.sensitiveMode === 'discard' && field.nullable === false) throw new ImportError('CONFIG', `Plan : ${table.table}.${field.name} est ignoré, sa colonne doit accepter NULL.`);
  }
  if (report?.format !== 'berkios-excel-cloud-analysis') throw new ImportError('CONFIG', 'Rapport d’analyse BERKIOS Excel invalide.');
}

/* ------------------------------------------------------------------ */
/* Écriture PostgreSQL                                                  */
/* ------------------------------------------------------------------ */

const bookkeepingDdl = schema => {
  const S = q(schema);
  const t = name => `${S}.${q(name)}`;
  return [
    `CREATE TABLE IF NOT EXISTS ${t(IMPORT_TABLES.runs)} (run_id UUID PRIMARY KEY, workbook_name TEXT, workbook_sha256 TEXT NOT NULL, plan_hash TEXT NOT NULL, options_hash TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 1, started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), finished_at TIMESTAMPTZ, error TEXT, report JSONB)`,
    `CREATE TABLE IF NOT EXISTS ${t(IMPORT_TABLES.progress)} (run_id UUID NOT NULL REFERENCES ${t(IMPORT_TABLES.runs)} (run_id) ON DELETE CASCADE, source_id TEXT NOT NULL, rows_planned INTEGER NOT NULL, rows_done INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', PRIMARY KEY (run_id, source_id))`,
    `CREATE TABLE IF NOT EXISTS ${t(IMPORT_TABLES.rowMap)} (source_id TEXT NOT NULL, excel_sheet TEXT NOT NULL, excel_row INTEGER NOT NULL, record_id TEXT NOT NULL, row_hash TEXT NOT NULL, run_id UUID NOT NULL, workbook_sha256 TEXT NOT NULL, imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (source_id, excel_row), UNIQUE (source_id, record_id))`,
    `CREATE TABLE IF NOT EXISTS ${t(IMPORT_TABLES.issues)} (run_id UUID NOT NULL REFERENCES ${t(IMPORT_TABLES.runs)} (run_id) ON DELETE CASCADE, source_id TEXT NOT NULL, excel_sheet TEXT NOT NULL, excel_row INTEGER NOT NULL, field TEXT NOT NULL DEFAULT '', code TEXT NOT NULL, severity TEXT NOT NULL, origin TEXT NOT NULL, message TEXT NOT NULL, raw JSONB, PRIMARY KEY (run_id, source_id, excel_row, code, field))`,
  ];
};

async function inTransaction(client, work) {
  await client.query('BEGIN');
  try { const result = await work(); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
}

async function insertIssues(client, schema, runId, origin, issues) {
  const target = `${q(schema)}.${q(IMPORT_TABLES.issues)}`;
  for (let i = 0; i < issues.length; i += 200) {
    const chunk = issues.slice(i, i + 200); const params = [];
    const rows = chunk.map(issue => {
      const base = params.length;
      params.push(runId, issue.sourceId, issue.sheet, issue.excelRow, issue.field || '', issue.code, issue.severity, origin, issue.message, issue.raw === undefined ? null : JSON.stringify(issue.raw));
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}::jsonb)`;
    });
    await client.query(`INSERT INTO ${target} (run_id, source_id, excel_sheet, excel_row, field, code, severity, origin, message, raw) VALUES ${rows.join(', ')} ON CONFLICT DO NOTHING`, params);
  }
}

/** Insère un lot ; renvoie les lignes réellement insérées avec leur identifiant PostgreSQL canonique. */
async function insertBatch(client, schema, planTable, batch) {
  const columns = [...(planTable.generatedPrimaryKey ? [{ name: 'id', type: 'UUID' }] : []), ...planTable.fields];
  const params = []; const valuesSql = batch.map((row, ord) => {
    const values = planTable.generatedPrimaryKey ? [row.recordKey, ...row.values] : row.values;
    const base = params.length; params.push(ord, ...values);
    return `($${base + 1}::INTEGER, ${values.map((_, c) => `$${base + c + 2}::${columns[c].type}`).join(', ')})`;
  });
  const names = columns.map((_, i) => `c${i}`);
  const pk = planTable.primaryKey; const pkIndex = columns.findIndex(c => c.name === pk);
  const sql = `WITH v (ord, ${names.join(', ')}) AS (VALUES ${valuesSql.join(', ')}), ins AS (INSERT INTO ${q(schema)}.${q(planTable.table)} (${columns.map(c => q(c.name)).join(', ')}) SELECT ${names.join(', ')} FROM v ON CONFLICT (${q(pk)}) DO NOTHING RETURNING ${q(pk)} AS k) SELECT v.ord, ins.k::text AS record_id FROM v JOIN ins ON ins.k = v.${names[pkIndex]}`;
  const result = await client.query(sql, params);
  return new Map(result.rows.map(r => [Number(r.ord), r.record_id]));
}

/** Remplace, pour le lot seul, les valeurs à hacher par leur empreinte scrypt. Les lignes d'origine ne sont pas modifiées. */
async function protectBatch(planTable, batch, params) {
  const positions = planTable.fields.map((f, i) => f.sensitiveMode === 'hash' ? i : -1).filter(i => i >= 0);
  if (!positions.length) return batch;
  return Promise.all(batch.map(async row => {
    const values = row.values.slice();
    for (const i of positions) if (values[i] !== null) values[i] = await hashSecret(values[i], params);
    return { ...row, values };
  }));
}

async function insertRowMap(client, schema, planTable, runId, sha, entries) {
  const target = `${q(schema)}.${q(IMPORT_TABLES.rowMap)}`;
  for (let i = 0; i < entries.length; i += 1000) {
    const chunk = entries.slice(i, i + 1000); const params = [];
    const rows = chunk.map(([row, recordId]) => {
      const base = params.length; params.push(planTable.sourceId, planTable.sourceSheet, row.excelRow, recordId, row.hash, runId, sha);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::uuid, $${base + 7})`;
    });
    await client.query(`INSERT INTO ${target} (source_id, excel_sheet, excel_row, record_id, row_hash, run_id, workbook_sha256) VALUES ${rows.join(', ')}`, params);
  }
}

const countBy = (items, key) => items.reduce((acc, item) => { acc[item[key]] = (acc[item[key]] || 0) + 1; return acc; }, {});

/**
 * Lance (ou reprend) l'importation initiale.
 *
 * @param pool    pool compatible `pg` (connect() → client.query / release)
 * @param plan    plan produit par buildCloudSchemaPlan (déjà provisionné)
 * @param report  rapport produit par analyzeExcelWorkbook (même classeur, même SHA-256)
 * @param options { workbookPath | workbook+workbookSha256, xlsx?, relations?, orphanPolicy?: 'reject'|'warn',
 *                  rejectIdenticalRows?, batchSize?, dryRun?, applyForeignKeys?, signal?, onProgress?, hooks? }
 */
export async function importExcelToPostgres(pool, plan, report, options = {}) {
  const startedAt = Date.now();
  const scan = scanWorkbookForImport(plan, report, options);
  const optionsHash = sha256(JSON.stringify({ relations: scan.relations.map(r => [r.name, r.childSource, r.childField, r.parentSource]), orphanPolicy: scan.orphanPolicy, rejectIdenticalRows: scan.rejectIdenticalRows }));
  const hash = planHash(plan);
  const scryptParams = normalizeScryptParams(options.secretHash);
  const common = { plan, scan, planHash: hash, optionsHash, scryptParams };

  if (options.dryRun) return buildReport({ ...common, status: 'dry_run', runId: null, attempts: 0, db: null, startedAt });
  if (!pool || typeof pool.connect !== 'function') throw new ImportError('CONFIG', 'Un pool PostgreSQL compatible est requis.');
  const batchSize = Math.max(1, Math.min(5000, Number.isInteger(options.batchSize) ? options.batchSize : DEFAULT_BATCH_SIZE));
  const schema = plan.schema; const S = q(schema);
  const runsTable = `${S}.${q(IMPORT_TABLES.runs)}`; const mapTable = `${S}.${q(IMPORT_TABLES.rowMap)}`; const progressTable = `${S}.${q(IMPORT_TABLES.progress)}`;

  const client = await pool.connect();
  let runId = null; let lockHeld = false;
  try {
    const lock = await client.query('SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked', [`berkios-import:${schema}`]);
    if (lock.rows[0]?.locked !== true && lock.rows[0]?.locked !== 't') throw new ImportError('IMPORT_IN_PROGRESS', `Une importation est déjà en cours pour le schéma ${schema}.`);
    lockHeld = true;
    const schemaExists = await client.query('SELECT 1 FROM information_schema.schemata WHERE schema_name = $1', [schema]);
    if (!schemaExists.rows.length) throw new ImportError('SCHEMA_MISSING', `Le schéma ${schema} n'existe pas : provisionnez d'abord le plan (provisionCloudSchema).`);
    await inTransaction(client, async () => { for (const statement of bookkeepingDdl(schema)) await client.query(statement); });

    // --- Nouvelle exécution ou reprise ---------------------------------------------------
    const latest = (await client.query(`SELECT run_id, workbook_sha256, plan_hash, options_hash, status, attempts, report FROM ${runsTable} ORDER BY started_at DESC LIMIT 1`)).rows[0];
    let attempts = 1; let resumed = false;
    if (latest) {
      const same = latest.workbook_sha256 === scan.workbook.sha256 && latest.plan_hash === hash && latest.options_hash === optionsHash;
      if (latest.status === 'completed') {
        if (same && latest.report) return { ...latest.report, alreadyCompleted: true };
        throw new ImportError('IMPORT_ALREADY_DONE', `Ce schéma a déjà reçu une importation initiale terminée (run ${latest.run_id}). La mise à jour d'un classeur modifié relève de la synchronisation, pas de l'importation initiale.`, { runId: latest.run_id });
      }
      if (!same) throw new ImportError('RESUME_MISMATCH', `Une importation interrompue existe (run ${latest.run_id}) mais classeur, plan ou options ont changé : relancez avec les mêmes fichiers pour la reprendre, ou supprimez le schéma pour repartir de zéro.`, { runId: latest.run_id });
      runId = latest.run_id; attempts = latest.attempts + 1; resumed = true;
      await client.query(`UPDATE ${runsTable} SET status = 'running', attempts = $2, updated_at = NOW(), error = NULL WHERE run_id = $1`, [runId, attempts]);
    } else {
      runId = crypto.randomUUID();
      await client.query(`INSERT INTO ${runsTable} (run_id, workbook_name, workbook_sha256, plan_hash, options_hash, status) VALUES ($1, $2, $3, $4, $5, 'running')`, [runId, scan.workbook.fileName, scan.workbook.sha256, hash, optionsHash]);
    }

    // --- Problèmes détectés par le scan (déterministes : réécrits à chaque reprise) -------
    const scanIssues = scan.scans.flatMap(s => s.issues);
    await inTransaction(client, async () => {
      await client.query(`DELETE FROM ${S}.${q(IMPORT_TABLES.issues)} WHERE run_id = $1 AND origin = 'scan'`, [runId]);
      await insertIssues(client, schema, runId, 'scan', scanIssues);
      for (const s of scan.scans) await client.query(`INSERT INTO ${progressTable} (run_id, source_id, rows_planned) VALUES ($1, $2, $3) ON CONFLICT (run_id, source_id) DO UPDATE SET rows_planned = EXCLUDED.rows_planned`, [runId, s.sourceId, s.accepted.length]);
    });

    // --- Écriture par lots ----------------------------------------------------------------
    const state = { importedThisAttempt: 0, previouslyImported: 0, insertConflicts: [], batches: 0, interrupted: null };
    outer: for (const s of scan.scans) {
      const planTable = plan.tables.find(t => t.sourceId === s.sourceId);
      const done = new Set((await client.query(`SELECT excel_row FROM ${mapTable} WHERE source_id = $1`, [s.sourceId])).rows.map(r => Number(r.excel_row)));
      state.previouslyImported += done.size;
      const pending = s.accepted.filter(r => !done.has(r.excelRow));
      if (planTable.generatedPrimaryKey) for (const row of pending) row.recordKey = row.recordKey || crypto.randomUUID();
      const columnCount = planTable.fields.length + (planTable.generatedPrimaryKey ? 1 : 0) + 1;
      const size = Math.max(1, Math.min(batchSize, Math.floor(MAX_PARAMS / columnCount)));
      let processed = 0;
      for (let i = 0; i < pending.length; i += size) {
        if (options.signal?.aborted) { state.interrupted = 'abort'; break outer; }
        if (options.stopAfterBatches !== undefined && state.batches >= options.stopAfterBatches) { state.interrupted = 'stopAfterBatches'; break outer; }
        const batch = pending.slice(i, i + size);
        const writable = await protectBatch(planTable, batch, scryptParams);
        await inTransaction(client, async () => {
          const inserted = await insertBatch(client, schema, planTable, writable);
          const entries = batch.map((row, ord) => [row, inserted.get(ord)]).filter(([, id]) => id !== undefined);
          const conflicts = batch.filter((_, ord) => !inserted.has(ord));
          await insertRowMap(client, schema, planTable, runId, scan.workbook.sha256, entries);
          const conflictIssues = conflicts.map(row => ({ sourceId: s.sourceId, sheet: s.sheet, excelRow: row.excelRow, severity: 'error', code: 'PRIMARY_KEY_EXISTS_IN_DATABASE', field: planTable.primaryKey, message: `La clé « ${row.recordKey} » existe déjà dans ${planTable.table} (donnée non issue de cet import) : ligne non importée, enregistrement existant conservé.`, raw: Object.fromEntries(planTable.fields.map((f, k) => [f.name, f.sensitive && row.values[k] !== null ? '[MASQUÉ — CHAMP SENSIBLE]' : row.values[k]])) }));
          await insertIssues(client, schema, runId, 'insert', conflictIssues);
          processed += batch.length;
          await client.query(`UPDATE ${progressTable} SET rows_done = $3, status = 'running' WHERE run_id = $1 AND source_id = $2`, [runId, s.sourceId, done.size + processed]);
          await client.query(`UPDATE ${runsTable} SET updated_at = NOW() WHERE run_id = $1`, [runId]);
          state.importedThisAttempt += entries.length; state.insertConflicts.push(...conflictIssues);
        });
        state.batches++;
        options.onProgress?.({ sourceId: s.sourceId, table: planTable.table, done: done.size + processed, total: s.accepted.length });
        if (options.hooks?.afterBatch) await options.hooks.afterBatch({ sourceId: s.sourceId, batches: state.batches });
      }
      await client.query(`UPDATE ${progressTable} SET status = 'done', rows_done = $3 WHERE run_id = $1 AND source_id = $2`, [runId, s.sourceId, done.size + processed]);
    }

    if (state.interrupted) {
      await client.query(`UPDATE ${runsTable} SET status = 'interrupted', updated_at = NOW() WHERE run_id = $1`, [runId]);
      const db = await collectDbFacts(client, schema, plan, scan, runId);
      return buildReport({ ...common, status: 'interrupted', runId, attempts, resumed, db, state, startedAt });
    }

    // --- Contrôle de cohérence puis clés étrangères -----------------------------------------
    const db = await collectDbFacts(client, schema, plan, scan, runId);
    const foreignKeys = options.applyForeignKeys === false ? [] : await applyForeignKeys(client, schema, scan);
    const failedChecks = db.verification.filter(v => !v.ok);
    const status = failedChecks.length ? 'failed' : 'completed';
    const finalReport = buildReport({ ...common, status, runId, attempts, resumed, db, state, foreignKeys, startedAt });
    await client.query(`UPDATE ${runsTable} SET status = $2, finished_at = NOW(), updated_at = NOW(), report = $3::jsonb, error = $4 WHERE run_id = $1`, [runId, status, JSON.stringify(finalReport), failedChecks.length ? 'Contrôle de cohérence en échec' : null]);
    return finalReport;
  } catch (error) {
    if (runId && !(error instanceof ImportError && ['IMPORT_IN_PROGRESS'].includes(error.code))) {
      await client.query(`UPDATE ${runsTable} SET status = 'failed', error = $2, updated_at = NOW() WHERE run_id = $1`, [runId, String(error.message).slice(0, 1000)]).catch(() => {});
      error.runId = runId; error.resumable = true;
    }
    throw error;
  } finally {
    if (lockHeld) await client.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [`berkios-import:${schema}`]).catch(() => {});
    client.release();
  }
}

async function collectDbFacts(client, schema, plan, scan, runId) {
  const S = q(schema); const mapTable = `${S}.${q(IMPORT_TABLES.rowMap)}`;
  const tables = {}; const verification = [];
  const conflictRows = await client.query(`SELECT source_id, COUNT(*)::int AS n FROM ${S}.${q(IMPORT_TABLES.issues)} WHERE run_id = $1 AND code = 'PRIMARY_KEY_EXISTS_IN_DATABASE' GROUP BY source_id`, [runId]);
  const conflictsBySource = Object.fromEntries(conflictRows.rows.map(r => [r.source_id, Number(r.n)]));
  for (const s of scan.scans) {
    const t = plan.tables.find(x => x.sourceId === s.sourceId);
    const mapped = Number((await client.query(`SELECT COUNT(*)::int AS n FROM ${mapTable} WHERE source_id = $1`, [s.sourceId])).rows[0].n);
    const present = Number((await client.query(`SELECT COUNT(*)::int AS n FROM ${S}.${q(t.table)} t JOIN ${mapTable} m ON m.source_id = $1 AND m.record_id = t.${q(t.primaryKey)}::text`, [s.sourceId])).rows[0].n);
    const total = Number((await client.query(`SELECT COUNT(*)::int AS n FROM ${S}.${q(t.table)}`)).rows[0].n);
    const conflicts = conflictsBySource[s.sourceId] || 0;
    tables[s.sourceId] = { mapped, present, total, conflicts };
    verification.push({ sourceId: s.sourceId, table: t.table, expected: s.accepted.length - conflicts, rowMapEntries: mapped, recordsMatchingRowMap: present, ok: mapped === present && mapped === s.accepted.length - conflicts });
  }
  return { tables, verification };
}

async function applyForeignKeys(client, schema, scan) {
  const out = [];
  const S = q(schema);
  for (const rel of scan.relations) {
    const entry = { name: rel.name, constraint: rel.constraint, child: rel.childTable, field: rel.childField, parent: rel.parentTable, status: 'applied' };
    if (scan.orphanPolicy !== 'reject') { entry.status = 'skipped'; entry.reason = 'orphanPolicy=warn : des références orphelines peuvent exister, la contrainte n’est pas posée.'; out.push(entry); continue; }
    const exists = await client.query('SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = $1 AND c.conname = $2', [schema, rel.constraint]);
    if (exists.rows.length) { entry.status = 'already_present'; out.push(entry); continue; }
    try {
      await inTransaction(client, () => client.query(`ALTER TABLE ${S}.${q(rel.childTable)} ADD CONSTRAINT ${q(rel.constraint)} FOREIGN KEY (${q(rel.childField)}) REFERENCES ${S}.${q(rel.parentTable)} (${q(rel.parentField)}) ON UPDATE CASCADE ON DELETE RESTRICT`));
    } catch (error) { entry.status = 'failed'; entry.reason = String(error.message).slice(0, 300); }
    out.push(entry);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Rapport                                                              */
/* ------------------------------------------------------------------ */

/** Résumé (sans aucune valeur) des champs protégés et de ce qui a été fait de leurs valeurs. */
function protectionSummary(plan, scan, status, params) {
  const fields = [];
  for (const table of plan.tables) {
    const s = scan.scans.find(x => x.sourceId === table.sourceId);
    table.fields.forEach((field, position) => {
      if (!field.sensitive) return;
      const mode = field.sensitiveMode || 'reject';
      const present = s.accepted.filter(r => r.values[position] !== null).length;
      const rejected = s.issues.filter(i => i.severity === 'error' && i.code === 'SENSITIVE_FIELD_REQUIRES_TRANSFORM' && i.field === field.name).length;
      fields.push({ table: table.table, field: field.name, sourceHeader: field.sourceHeader, mode, valuesProtected: mode === 'hash' ? present : 0, rowsRejected: mode === 'reject' ? rejected : 0 });
    });
  }
  const hashed = fields.some(f => f.mode === 'hash');
  return { fields, algorithm: hashed ? { name: 'scrypt', ...params, format: 'PHC ($scrypt$ln,r,p$sel$empreinte)', salt: '16 octets aléatoires par valeur' } : null, plaintextStored: false };
}

function buildReport({ plan, scan, planHash: hash, optionsHash, status, runId, attempts, resumed = false, db, state, foreignKeys = [], startedAt, scryptParams }) {
  const tables = scan.scans.map(s => {
    const facts = db?.tables[s.sourceId];
    const insertConflicts = facts?.conflicts || 0;
    const errors = s.issues.filter(i => i.severity === 'error'); const warnings = s.issues.filter(i => i.severity === 'warning');
    const sample = list => ({ items: list.slice(0, MAX_ISSUES_PER_TABLE_IN_REPORT).map(({ raw, ...rest }) => rest), truncated: list.length > MAX_ISSUES_PER_TABLE_IN_REPORT, total: list.length });
    return {
      sourceId: s.sourceId, sheet: s.sheet, table: s.table,
      rows: { read: s.stats.sourceRows, emptySkipped: s.stats.emptyRows, valid: s.accepted.length - insertConflicts, rejected: s.stats.rejected + insertConflicts, rejectedByCode: { ...s.stats.rejectedByCode, ...(insertConflicts ? { PRIMARY_KEY_EXISTS_IN_DATABASE: insertConflicts } : {}) }, warnings: s.stats.warnings, warningsByCode: s.stats.warningsByCode, formulaCellsFrozenAsValues: s.stats.formulaCells },
      imported: db ? { total: facts.mapped, rowMapEntries: facts.mapped, tableRowCount: facts.total } : null,
      rejected: sample(errors), warningDetails: sample(warnings), notices: s.notices,
    };
  });
  const sum = pick => tables.reduce((n, t) => n + pick(t), 0);
  const summary = { sheets: tables.length, rowsRead: sum(t => t.rows.read), rowsValid: sum(t => t.rows.valid), rowsRejected: sum(t => t.rows.rejected), rowsWarned: sum(t => t.rows.warnings), rowsImported: db ? sum(t => t.imported.total) : 0 };
  const rejectionsByCode = {};
  for (const t of tables) for (const [code, n] of Object.entries(t.rows.rejectedByCode)) rejectionsByCode[code] = (rejectionsByCode[code] || 0) + n;
  summary.rejectionsByCode = rejectionsByCode;
  return {
    format: IMPORT_REPORT_FORMAT, version: 1, status, runId, generatedAt: new Date().toISOString(), durationMs: Date.now() - startedAt,
    source: { fileName: scan.workbook.fileName, sha256: scan.workbook.sha256 },
    target: { schema: plan.schema, planHash: hash, optionsHash },
    run: { attempts, resumed, importedThisAttempt: state?.importedThisAttempt ?? 0, alreadyImportedBeforeThisAttempt: state?.previouslyImported ?? 0, batchesCommittedThisAttempt: state?.batches ?? 0, interruptedBy: state?.interrupted ?? null },
    summary, tables,
    protectedFields: protectionSummary(plan, scan, status, scryptParams),
    relations: { declared: scan.relationStats, orphanPolicy: scan.orphanPolicy, foreignKeys, suggestions: scan.suggestions },
    verification: status === 'interrupted' ? [] : (db?.verification ?? []),
    rowMapping: db ? { table: `${plan.schema}.${IMPORT_TABLES.rowMap}`, entries: sum(t => t.imported.total), description: 'Chaque enregistrement importé est relié à sa feuille et à sa ligne Excel (source_id, excel_row ↔ record_id) ; row_hash permet de détecter les écarts ultérieurs.' } : null,
    issuesTable: db ? `${plan.schema}.${IMPORT_TABLES.issues}` : null,
    notes: [
      'Les valeurs importées sont les valeurs calculées enregistrées dans le classeur ; les formules ne sont pas recréées en base.',
      'Dates : lues par le lecteur Excel puis interprétées en UTC.',
      ...(status === 'interrupted' ? ['Importation interrompue : relancez la même commande pour la reprendre après le dernier lot validé.'] : []),
    ],
  };
}

/** Rendu lisible (Markdown, en français) du rapport JSON. */
export function renderImportReportMarkdown(report) {
  const statusLabel = { completed: 'Terminée', dry_run: 'Simulation (aucune écriture)', interrupted: 'Interrompue (reprise possible)', failed: 'Échec du contrôle ou de l’écriture' }[report.status] || report.status;
  const lines = [`# Rapport d'importation Excel → PostgreSQL`, '', `- Statut : **${statusLabel}**`, `- Classeur : ${report.source.fileName} (SHA-256 ${report.source.sha256.slice(0, 16)}…)`, `- Schéma cible : \`${report.target.schema}\``, report.runId ? `- Exécution : \`${report.runId}\` — tentative n°${report.run.attempts}${report.run.resumed ? ' (reprise)' : ''}` : '- Exécution : aucune (simulation)', `- Durée : ${(report.durationMs / 1000).toFixed(1)} s`, '', '## Synthèse', '', `| Lignes lues | Valides | Rejetées | Avertissements | Importées |`, `|---:|---:|---:|---:|---:|`, `| ${report.summary.rowsRead} | ${report.summary.rowsValid} | ${report.summary.rowsRejected} | ${report.summary.rowsWarned} | ${report.summary.rowsImported} |`, '', '## Détail par feuille', '', '| Feuille | Table | Lues | Vides ignorées | Valides | Rejetées | Avert. | Importées |', '|---|---|---:|---:|---:|---:|---:|---:|'];
  for (const t of report.tables) lines.push(`| ${t.sheet} | \`${t.table}\` | ${t.rows.read} | ${t.rows.emptySkipped} | ${t.rows.valid} | ${t.rows.rejected} | ${t.rows.warnings} | ${t.imported ? t.imported.total : '—'} |`);
  if (report.protectedFields?.fields?.length) {
    lines.push('', '## Champs sensibles', '', '| Table | Champ | Traitement | Valeurs protégées | Lignes rejetées |', '|---|---|---|---|---|');
    const label = { hash: 'haché (scrypt)', discard: 'ignoré', reject: 'rejeté' };
    for (const f of report.protectedFields.fields) lines.push(`| \`${f.table}\` | \`${f.field}\` | ${label[f.mode] || f.mode} | ${f.valuesProtected} | ${f.rowsRejected} |`);
    lines.push('', 'Aucune valeur en clair n’est écrite en base ni dans ce rapport.');
  }
  if (Object.keys(report.summary.rejectionsByCode).length) {
    lines.push('', '## Rejets par motif', '', ...Object.entries(report.summary.rejectionsByCode).map(([code, n]) => `- \`${code}\` : ${n}`));
    lines.push('', '## Lignes rejetées (extrait)', '');
    for (const t of report.tables) { for (const i of t.rejected.items.slice(0, 20)) lines.push(`- ${t.sheet}, ligne ${i.excelRow} — \`${i.code}\` : ${i.message}`); if (t.rejected.total > 20) lines.push(`- … ${t.rejected.total - 20} autre(s) dans ${t.sheet} (liste complète : ${report.issuesTable || 'rapport JSON'}).`); }
  }
  const warned = report.tables.filter(t => t.rows.warnings);
  if (warned.length) { lines.push('', '## Avertissements (lignes importées mais à relire)', ''); for (const t of warned) lines.push(`- ${t.sheet} : ${Object.entries(t.rows.warningsByCode).map(([c, n]) => `${c} ×${n}`).join(', ')}`); }
  const noticed = report.tables.filter(t => t.notices?.length);
  if (noticed.length) { lines.push('', '## Remarques', ''); for (const t of noticed) for (const n of t.notices) lines.push(`- ${t.sheet} : ${n.message}`); }
  if (report.relations.declared.length || report.relations.suggestions.length) {
    lines.push('', '## Relations', '');
    for (const r of report.relations.declared) lines.push(`- ${r.child}.${r.field} → ${r.parent} : ${r.checked} référence(s) vérifiée(s), ${r.orphans} orpheline(s).`);
    for (const f of report.relations.foreignKeys) lines.push(`- Clé étrangère \`${f.constraint}\` : ${f.status}${f.reason ? ` (${f.reason})` : ''}`);
    for (const s of report.relations.suggestions) lines.push(`- Suggestion non appliquée : ${s.from.source}.${s.from.field} → ${s.to.source} (couverture ${(s.coverage * 100).toFixed(0)} %, ${s.orphanValues} valeur(s) sans parent).`);
  }
  if (report.verification.length) { lines.push('', '## Contrôle de cohérence', ''); for (const v of report.verification) lines.push(`- ${v.table} : ${v.ok ? 'OK' : 'ÉCART'} — attendu ${v.expected}, correspondances ${v.rowMapEntries}, enregistrements retrouvés ${v.recordsMatchingRowMap}.`); }
  if (report.rowMapping) lines.push('', '## Correspondance Excel ↔ PostgreSQL', '', `${report.rowMapping.entries} enregistrement(s) reliés à leur ligne Excel dans \`${report.rowMapping.table}\`.`);
  if (report.notes?.length) lines.push('', '## Notes', '', ...report.notes.map(n => `- ${n}`));
  return `${lines.join('\n')}\n`;
}

/* ------------------------------------------------------------------ */
/* Consultation de la correspondance Excel ↔ PostgreSQL                 */
/* ------------------------------------------------------------------ */

export function createRowMapLookup(pool, plan) {
  if (!pool || typeof pool.connect !== 'function') throw new ImportError('CONFIG', 'Un pool PostgreSQL compatible est requis.');
  const target = `${q(plan.schema)}.${q(IMPORT_TABLES.rowMap)}`;
  const run = async (sql, params) => { const client = await pool.connect(); try { return (await client.query(sql, params)).rows; } finally { client.release(); } };
  const shape = r => ({ sourceId: r.source_id, sheet: r.excel_sheet, excelRow: Number(r.excel_row), recordId: r.record_id, rowHash: r.row_hash, runId: r.run_id, importedAt: r.imported_at });
  return {
    async byExcelRow(sourceId, excelRow) { return (await run(`SELECT * FROM ${target} WHERE source_id = $1 AND excel_row = $2`, [sourceId, excelRow])).map(shape)[0] || null; },
    async byRecordId(sourceId, recordId) { return (await run(`SELECT * FROM ${target} WHERE source_id = $1 AND record_id = $2`, [sourceId, String(recordId)])).map(shape)[0] || null; },
  };
}
