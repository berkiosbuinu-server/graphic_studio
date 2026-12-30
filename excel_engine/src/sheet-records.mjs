/**
 * CRUD des enregistrements d'un modèle directement dans la feuille Excel convertie (v0.7.197).
 *
 * En mode Excel, le classeur est la source de vérité : un modèle issu d'une feuille (même nom) lit ses lignes
 * dans la feuille, et chaque ajout / modification / suppression est écrit dans les cellules, puis les formules
 * sont recalculées et `excelTables` est reconstruit. Rien n'est exécuté : seules les cellules sont modifiées.
 *
 * Identifiant d'enregistrement : `row:<n>` (numéro de ligne Excel). Il reste valable tant qu'aucune ligne
 * n'est insérée ou supprimée au-dessus ; l'appelant doit relire la liste après chaque suppression.
 *
 * Comportement « tableau Excel » :
 *  - ajout : écrit sous la dernière ligne de données ; les formules des colonnes non saisies sont recopiées
 *    (références relatives décalées) ; les plages des formules qui se terminent sur l'ancienne dernière ligne
 *    (SOMME(D2:D10)…, y compris depuis d'autres feuilles) sont étendues à la nouvelle ligne ; une ligne de total
 *    située juste dessous est repoussée ;
 *  - suppression : la ligne est retirée et celles du dessous remontent ; les références sont ajustées comme Excel.
 */
import { recalculateWorkbook } from './formula-runtime.mjs';

/** Identique à sanitizeId de interface-generator.mjs (copié pour garder ce module sans dépendance). */
function sanitizeId(value, fallback = 'champ') {
  const s = String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (!s) return fallback;
  return /^[0-9]/.test(s) ? `c_${s}` : s;
}

const HEADER_SCAN_ROWS = 60;
const MAX_TABLE_ROWS = 10000;
const FOOTER_LABEL = /^\s*(total|sous[- ]?total|somme|moyenne|sum|average)\b/i;

/* ------------------------------------------------------------------ adresses */

export function colIndex(letters) { return [...String(letters).toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0); }
export function colName(n) { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
function parseAddress(address) { const m = /^([A-Z]+)(\d+)$/i.exec(address); return m ? { c: colIndex(m[1]), r: Number(m[2]) } : null; }
const addr = (c, r) => `${colName(c)}${r}`;

function isBlank(v) { return v === null || v === undefined || v === ''; }
/** Valeur affichable d'une cellule : valeur calculée si formule, sinon valeur brute. */
function plainValue(cell) {
  const v = cell?.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) return v.calculatedValue ?? v.value ?? null;
  return v ?? null;
}
function formulaOf(cell) {
  const v = cell?.value;
  return v && typeof v === 'object' && typeof v.formula === 'string' && v.formula.trim().startsWith('=') ? v.formula : null;
}
function cellRows(sheet) {
  const rows = new Map();
  for (const [address, cell] of Object.entries(sheet.cells || {})) {
    const p = parseAddress(address);
    if (!p) continue;
    if (isBlank(plainValue(cell)) && !formulaOf(cell)) continue;
    if (!rows.has(p.r)) rows.set(p.r, new Map());
    rows.get(p.r).set(p.c, cell);
  }
  return rows;
}

/* ------------------------------------------------------------------ résolution feuille ↔ modèle */

/**
 * Détecte la ligne d'en-têtes d'une feuille : une ligne de ≥ 2 textes (sans formule). `accept(nom)` filtre les colonnes retenues ;
 * `firstMatch` prend la première ligne qui convient (feuille sans modèle), sinon celle qui retient le plus de colonnes.
 * Les noms de champs sont ceux que l'import dérive des en-têtes (sanitizeId, doublons suffixés).
 */
function detectHeader(sheet, accept, firstMatch = false) {
  const rows = cellRows(sheet);
  let best = null;
  for (const r of [...rows.keys()].filter((n) => n <= HEADER_SCAN_ROWS).sort((a, b) => a - b)) {
    const cells = [...rows.get(r).entries()].sort((a, b) => a[0] - b[0]);
    if (cells.length < 2 || !cells.every(([, c]) => !formulaOf(c) && typeof plainValue(c) === 'string')) continue;
    const used = new Set();
    const columns = [];
    cells.forEach(([col, cell], idx) => {
      const header = String(plainValue(cell));
      let name = sanitizeId(header);
      while (used.has(name)) name = `${name}_${idx + 1}`;
      used.add(name);
      if (accept(name)) columns.push({ field: name, col, header });
    });
    if (columns.length && (!best || (!firstMatch && columns.length > best.columns.length))) {
      best = { headerRow: r, columns, span: { from: cells[0][0], to: cells[cells.length - 1][0] } };
      if (firstMatch) break;
    }
  }
  return best;
}

/**
 * Retrouve la feuille, la ligne d'en-têtes et la colonne de chaque champ d'un modèle.
 * @returns {null | { sheet, headerRow, columns: Array<{field:string, col:number, header:string}>, span:{from:number,to:number} }}
 */
export function resolveSheetModel(project, model) {
  const sheets = project?.excelWorkbook?.sheets;
  if (!Array.isArray(sheets) || !model?.fields?.length) return null;
  const sheet = sheets.find((s) => s.name === model.name) || sheets.find((s) => sanitizeId(s.name, 'modele') === model.id);
  if (!sheet) return null;
  const fieldNames = new Set(model.fields.map((f) => f.name));
  const best = detectHeader(sheet, (name) => fieldNames.has(name));
  return best ? { sheet, ...best } : null;
}

/**
 * Lien « feuille » sans modèle : toutes les colonnes de la première ligne d'en-têtes (feuille quelconque, même avec formules
 * dans les lignes de données). Sert aux commandes BERKIOS CODE `enregistrement-*`.
 */
export function resolveSheetLink(project, sheetName) {
  const sheets = project?.excelWorkbook?.sheets;
  if (!Array.isArray(sheets)) throw new Error('Projet sans classeur importé (excelWorkbook.sheets).');
  const wanted = String(sheetName ?? '').trim().toLowerCase();
  const sheet = sheets.find((s) => s.name.toLowerCase() === wanted);
  if (!sheet) throw new Error(`Feuille introuvable : « ${sheetName} ».`);
  const best = detectHeader(sheet, () => true, true);
  if (!best) throw new Error(`Aucune ligne d'en-têtes (au moins deux titres de colonnes) dans la feuille « ${sheet.name} ».`);
  return { sheet, ...best };
}

/** Colonne d'un lien d'après un titre d'en-tête (sans tenir compte de la casse ni des accents), un nom de champ, une lettre « B » ou un numéro à partir de 1. */
export function columnOfLink(link, ref) {
  const s = String(ref ?? '').trim();
  const key = sanitizeId(s, '');
  const byName = link.columns.find((c) => c.field === key || c.header.trim().toLowerCase() === s.toLowerCase());
  if (byName) return byName;
  let col = null;
  if (/^\d+$/.test(s)) col = link.span.from + Number(s) - 1;
  else if (/^[A-Za-z]{1,3}$/.test(s)) col = colIndex(s);
  const byIndex = col !== null ? link.columns.find((c) => c.col === col) : null;
  if (byIndex) return byIndex;
  throw new Error(`Colonne « ${ref} » introuvable dans la feuille « ${link.sheet.name} » (colonnes : ${link.columns.map((c) => c.header).join(', ')}).`);
}

/** Bloc contigu de lignes de données sous l'en-tête : s'arrête à la première ligne vide ou à une ligne de total. */
function dataBlock(link) {
  const rows = cellRows(link.sheet);
  const { headerRow, span } = link;
  const data = [];
  let footerRow = null;
  for (let r = headerRow + 1; r <= headerRow + MAX_TABLE_ROWS; r++) {
    const row = rows.get(r);
    const inSpan = row ? [...row.entries()].filter(([c]) => c >= span.from && c <= span.to).sort((a, b) => a[0] - b[0]) : [];
    const first = inSpan.find(([, c]) => !isBlank(plainValue(c)) && !formulaOf(c));
    if (!first) break; // ligne vide, ou ne contenant que des formules (ligne vidée) : fin du bloc de données
    if (typeof plainValue(first[1]) === 'string' && FOOTER_LABEL.test(plainValue(first[1])) && inSpan.some(([, c]) => formulaOf(c))) { footerRow = r; break; }
    data.push(r);
  }
  return { rows: data, last: data.length ? data[data.length - 1] : headerRow, footerRow };
}

/* ------------------------------------------------------------------ lecture */

function valueOf(cell) {
  const v = plainValue(cell);
  return v instanceof Date ? v.toISOString().slice(0, 10) : v;
}

/** Enregistrements d'un lien (feuille) : [{ id: 'row:5', values, updatedAt }]. */
function listByLink(link) {
  return dataBlock(link).rows.map((r) => {
    const values = {};
    for (const { field, col } of link.columns) {
      const v = valueOf(link.sheet.cells[addr(col, r)]);
      if (!isBlank(v)) values[field] = v;
    }
    return { id: `row:${r}`, values, updatedAt: '' };
  });
}

/** Enregistrements d'un modèle lus dans la feuille : [{ id: 'row:5', values, updatedAt }]. */
export function listSheetRecords(project, model) {
  const link = resolveSheetModel(project, model);
  if (!link) throw new Error(`Aucune feuille du classeur ne correspond au modèle « ${model?.name ?? '?'} ».`);
  return listByLink(link);
}

/** Numéro de la prochaine ligne libre (sous la dernière ligne de données) et nombre d'enregistrements d'une feuille. */
export function nextRowOfLink(link) {
  const block = dataBlock(link);
  return { nextRow: block.last + 1, count: block.rows.length, headerRow: link.headerRow };
}

/* ------------------------------------------------------------------ doublons et champs uniques */

/** Champs d'identification d'un utilisateur / contact : uniques par nature quand le modèle décrit des personnes ou des comptes. */
const PERSON_MODEL = /utilisateur|user|membre|compte|account|client|employ|personnel|agent|eleve|etudiant|contact|adherent|patient/i;
const PERSON_KEY = /^(login|username|identifiant|matricule|email|mail|courriel)$/;
const normKey = (v) => String(v instanceof Date ? v.toISOString().slice(0, 10) : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Champs dont la valeur ne peut pas se répéter : clé primaire, champs marqués `unique: true`, et — faute de mieux — les champs
 * d'identification (login, e-mail, matricule…) d'un modèle de personnes/comptes. `unique: false` désactive la règle pour un champ.
 */
export function uniqueFieldNames(model) {
  const out = [];
  for (const f of model?.fields ?? []) {
    if (f.unique === false || f.type === 'AUTONUMBER') continue;
    if (f.primaryKey === true || f.unique === true) { out.push(f.name); continue; }
    const person = PERSON_MODEL.test(`${model.id ?? ''} ${model.name ?? ''}`);
    if (person && PERSON_KEY.test(String(f.name).toLowerCase())) out.push(f.name);
  }
  return out;
}

const headerOf = (link, field) => link?.columns?.find((c) => c.field === field)?.header ?? field;

/**
 * Premier enregistrement qui entre en conflit avec `values` (hors `ignoreId`) : { field, value, id, row, message } ou null.
 * Sans champ unique, une ligne strictement identique (au moins deux valeurs) est aussi un doublon.
 */
export function findDuplicate(uniqueFields, values, records, ignoreId = null, link = null) {
  const rowOf = (id) => Number(/^row:(\d+)$/.exec(String(id))?.[1] ?? NaN);
  for (const field of uniqueFields) {
    const v = values[field];
    if (isBlank(v) || (typeof v === 'string' && !v.trim())) continue;
    const key = normKey(v);
    const hit = records.find((r) => r.id !== ignoreId && !isBlank(r.values[field]) && normKey(r.values[field]) === key);
    if (hit) {
      const row = rowOf(hit.id);
      return { field, value: v, id: hit.id, row, message: `Doublon : « ${headerOf(link, field)} » = « ${String(v).trim()} » existe déjà${Number.isFinite(row) ? ` (ligne ${row})` : ''}.` };
    }
  }
  if (!uniqueFields.length) {
    const given = Object.entries(values).filter(([, v]) => !isBlank(v) && !(typeof v === 'string' && !v.trim()));
    if (given.length >= 2) {
      const hit = records.find((r) => r.id !== ignoreId && given.every(([k, v]) => !isBlank(r.values[k]) && normKey(r.values[k]) === normKey(v)));
      if (hit) {
        const row = rowOf(hit.id);
        return { field: given[0][0], value: given[0][1], id: hit.id, row, message: `Doublon : cette ligne existe déjà${Number.isFinite(row) ? ` (ligne ${row})` : ''}.` };
      }
    }
  }
  return null;
}

/** Retire les espaces autour des textes ; les textes vides deviennent « vides ». */
function cleanValues(values) {
  const out = {};
  for (const [k, v] of Object.entries(values ?? {})) out[k] = typeof v === 'string' ? v.trim() : v;
  return out;
}

export class DuplicateError extends Error {
  constructor(duplicate) { super(duplicate.message); this.name = 'DuplicateError'; this.code = 'DUPLICATE'; this.duplicate = duplicate; }
}

/* ------------------------------------------------------------------ références de formules */

const REF = /(?<![\w.$'!])((?:'[^']+'|[A-Za-z_][A-Za-z0-9_.]*)!)?(\$?)([A-Z]{1,3})(\$?)(\d+)(?::(\$?)([A-Z]{1,3})(\$?)(\d+))?(?![\w(!])/g;

function mapOutsideStrings(formula, fn) {
  return String(formula).split(/("(?:[^"]|"")*")/).map((part, i) => (i % 2 ? part : fn(part))).join('');
}
function sheetOfPrefix(prefix, current) {
  if (!prefix) return current;
  const name = prefix.slice(0, -1);
  return name.startsWith("'") ? name.slice(1, -1).replace(/''/g, "'") : name;
}

/**
 * Réécrit les références d'une formule. `visit({ sheet, start:{col,row,absRow}, end|null })` retourne soit
 * `{ start:row, end:row|null }` (nouvelles lignes), soit `null` pour une référence détruite (#REF!), soit `undefined` pour ne rien changer.
 */
function rewriteRefs(formula, currentSheet, visit) {
  return mapOutsideStrings(formula, (text) => text.replace(REF, (whole, prefix, ca, cl, ra, rn, ca2, cl2, ra2, rn2) => {
    const sheet = sheetOfPrefix(prefix, currentSheet);
    const out = visit({
      sheet,
      start: { row: Number(rn), absRow: ra === '$' },
      end: rn2 ? { row: Number(rn2), absRow: ra2 === '$' } : null,
    });
    if (out === undefined) return whole;
    if (out === null) return '#REF!';
    return `${prefix || ''}${ca}${cl}${ra}${out.start}${out.end != null ? `:${ca2}${cl2}${ra2}${out.end}` : ''}`;
  }));
}

function setFormula(cell, formula) {
  const { calculatedValue, ...old } = cell.value && typeof cell.value === 'object' ? cell.value : {};
  cell.value = { ...old, formula, value: null, translated: { source: formula, berkios: formula.slice(1), status: 'runtime' } };
}

/** Applique `visit` à toutes les formules (cellules et noms définis) du classeur ; `currentSheet` = feuille propriétaire. */
function rewriteWorkbookFormulas(project, visit) {
  for (const sheet of project.excelWorkbook.sheets) {
    for (const cell of Object.values(sheet.cells || {})) {
      const f = formulaOf(cell);
      if (!f) continue;
      const next = rewriteRefs(f, sheet.name, visit);
      if (next !== f) setFormula(cell, next);
    }
  }
  for (const name of project.excelWorkbook.definedNames || []) {
    if (typeof name?.formula === 'string') name.formula = rewriteRefs(name.formula, '', visit);
  }
}

/** Formule recopiée vers le bas de `delta` lignes : les lignes relatives (sans $) suivent. */
export function fillDownFormula(formula, delta) {
  return rewriteRefs(formula, '', ({ start, end }) => ({
    start: start.absRow ? start.row : start.row + delta,
    end: end ? (end.absRow ? end.row : end.row + delta) : null,
  }));
}

/* ------------------------------------------------------------------ insertion / suppression de lignes */

function moveRows(sheet, fromRow, delta) {
  const moved = {};
  for (const [address, cell] of Object.entries(sheet.cells)) {
    const p = parseAddress(address);
    if (p && p.r >= fromRow) { moved[addr(p.c, p.r + delta)] = cell; delete sheet.cells[address]; }
  }
  Object.assign(sheet.cells, moved);
}
function touchRange(sheet) {
  let maxC = 1; let maxR = 1;
  for (const a of Object.keys(sheet.cells)) { const p = parseAddress(a); if (p) { maxC = Math.max(maxC, p.c); maxR = Math.max(maxR, p.r); } }
  sheet.range = `A1:${addr(maxC, maxR)}`;
}

/** Insère une ligne vide en `at` : les lignes ≥ at descendent d'une ligne, les références suivent. */
export function insertRow(project, sheetName, at) {
  const sheet = findSheet(project, sheetName);
  moveRows(sheet, at, 1);
  rewriteWorkbookFormulas(project, ({ sheet: s, start, end }) => {
    if (s !== sheetName) return undefined;
    return { start: start.row >= at ? start.row + 1 : start.row, end: end ? (end.row >= at ? end.row + 1 : end.row) : null };
  });
  touchRange(sheet);
}

/** Supprime la ligne `at` : les lignes du dessous remontent, les références sont ajustées comme dans Excel. */
export function deleteRow(project, sheetName, at) {
  const sheet = findSheet(project, sheetName);
  for (const address of Object.keys(sheet.cells)) { if (parseAddress(address)?.r === at) delete sheet.cells[address]; }
  moveRows(sheet, at + 1, -1);
  rewriteWorkbookFormulas(project, ({ sheet: s, start, end }) => {
    if (s !== sheetName) return undefined;
    if (!end) return start.row === at ? null : { start: start.row > at ? start.row - 1 : start.row, end: null };
    if (start.row === at && end.row === at) return null;
    const ns = start.row > at ? start.row - 1 : start.row;
    const ne = end.row >= at ? end.row - 1 : end.row;
    return { start: ns, end: ne };
  });
  touchRange(sheet);
}

/** Les plages qui se terminent sur `oldLast` (et commencent avant ou sur elle) s'étendent à `newLast`. */
function extendRangesEndingAt(project, sheetName, oldLast, newLast, firstDataRow) {
  rewriteWorkbookFormulas(project, ({ sheet: s, start, end }) => {
    // Plage verticale (ou plage d'une seule ligne qui commence à la première ligne de données) : jamais B10:C10 d'une ligne ordinaire.
    if (s !== sheetName || !end || end.row !== oldLast || start.row > oldLast || (start.row === end.row && start.row !== firstDataRow)) return undefined;
    return { start: start.row, end: newLast };
  });
}

/* ------------------------------------------------------------------ écriture de cellules */

function findSheet(project, name) {
  const sheet = project?.excelWorkbook?.sheets?.find((s) => s.name === name);
  if (!sheet) throw new Error(`Feuille introuvable : ${name}`);
  return sheet;
}

function writeValue(sheet, address, value, template) {
  const old = sheet.cells[address] || (template ? { ...template, value: null, comment: [], hyperlink: null } : {});
  if (isBlank(value)) { sheet.cells[address] = { ...old, type: 'z', value: null }; return; }
  const asDate = old.type === 'd' && typeof value === 'string';
  const type = typeof value === 'number' ? 'n' : typeof value === 'boolean' ? 'b' : asDate ? 'd' : 's';
  sheet.cells[address] = { ...old, type, value };
}

/** Recalcule le classeur et reconstruit la représentation tabulaire (`excelTables`) de la feuille. */
export function refreshSheetTable(project, sheetName) {
  const workbook = project.excelWorkbook;
  const diagnostics = recalculateWorkbook(workbook.sheets, { definedNames: workbook.definedNames || [], externalWorkbooks: workbook.externalWorkbooks || [] });
  if (!Array.isArray(project.excelTables)) return diagnostics;
  for (const sheet of workbook.sheets) {
    if (sheetName && sheet.name !== sheetName) continue;
    const table = project.excelTables.find((t) => t.name === sheet.name);
    if (!table) continue;
    let maxC = 0; let maxR = 0;
    for (const a of Object.keys(sheet.cells)) { const p = parseAddress(a); if (p) { maxC = Math.max(maxC, p.c); maxR = Math.max(maxR, p.r); } }
    table.sourceRange = sheet.range;
    table.columns = Array.from({ length: maxC }, (_, i) => ({ key: `col${i + 1}`, label: colName(i + 1) }));
    table.rows = [];
    for (let r = 1; r <= Math.min(maxR, MAX_TABLE_ROWS); r++) {
      const values = {};
      for (let c = 1; c <= maxC; c++) { const cell = sheet.cells[addr(c, r)]; if (cell) values[`col${c}`] = plainValue(cell); }
      table.rows.push({ row: r, values });
    }
  }
  return diagnostics;
}

function requireLink(project, model) {
  const link = resolveSheetModel(project, model);
  if (!link) throw new Error(`Aucune feuille du classeur ne correspond au modèle « ${model?.name ?? '?'} ».`);
  return link;
}
function rowOfId(id) {
  const m = /^row:(\d+)$/.exec(String(id));
  if (!m) throw new Error('Identifiant d’enregistrement invalide.');
  return Number(m[1]);
}

/**
 * Ajoute une ligne : vérifie qu'il y a quelque chose à écrire et qu'aucun doublon n'existe (`unique` = champs uniques),
 * écrit sous la dernière ligne de données puis recalcule.
 */
function createByLink(project, link, rawValues, unique) {
  const values = cleanValues(rawValues);
  const { sheet, headerRow, span, columns } = link;
  const known = new Set(columns.map((c) => c.field));
  for (const k of Object.keys(values)) if (!known.has(k)) throw new Error(`Colonne « ${k} » introuvable dans la feuille « ${sheet.name} ».`);
  if (columns.every((c) => isBlank(values[c.field]))) throw new Error('Aucune valeur à enregistrer : renseignez au moins un champ.');
  const duplicate = unique ? findDuplicate(unique, values, listByLink(link), null, link) : null; // unique = null : aucun contrôle (écriture brute)
  if (duplicate) throw new DuplicateError(duplicate);
  const block = dataBlock(link);
  const last = block.last;
  const at = last + 1;
  if (block.footerRow !== null) insertRow(project, sheet.name, block.footerRow); // la ligne de total descend d'un cran
  if (last > headerRow) extendRangesEndingAt(project, sheet.name, last, at, headerRow + 1);
  const given = new Map(columns.map((c) => [c.col, c.field]));
  for (let c = span.from; c <= span.to; c++) {
    const field = given.get(c);
    const above = last > headerRow ? sheet.cells[addr(c, last)] : null;
    const template = above ? { type: above.type, numberFormat: above.numberFormat ?? null, style: above.style ?? null } : null;
    if (field && !isBlank(values[field])) { writeValue(sheet, addr(c, at), values[field], template); continue; }
    const f = formulaOf(above);
    if (f) { sheet.cells[addr(c, at)] = { ...(template || {}), comment: [], hyperlink: null, value: null }; setFormula(sheet.cells[addr(c, at)], fillDownFormula(f, at - last)); continue; }
    if (template) sheet.cells[addr(c, at)] = { ...template, type: 'z', value: null, comment: [], hyperlink: null };
  }
  touchRange(sheet);
  refreshSheetTable(project, sheet.name);
  const created = listByLink(link).find((r) => r.id === `row:${at}`);
  return { ...(created || { id: `row:${at}`, values: {}, updatedAt: '' }), row: at, next: nextRowOfLink(link).nextRow };
}

function updateByLink(project, link, id, rawValues, unique) {
  const values = cleanValues(rawValues);
  const row = rowOfId(id);
  const records = listByLink(link);
  const current = records.find((r) => r.id === `row:${row}`);
  if (!current) throw new Error('L’enregistrement n’existe plus.');
  const known = new Set(link.columns.map((c) => c.field));
  for (const k of Object.keys(values)) if (!known.has(k)) throw new Error(`Colonne « ${k} » introuvable dans la feuille « ${link.sheet.name} ».`);
  const duplicate = unique ? findDuplicate(unique, { ...current.values, ...values }, records, current.id, link) : null;
  if (duplicate) throw new DuplicateError(duplicate);
  for (const { field, col } of link.columns) {
    if (!Object.prototype.hasOwnProperty.call(values, field)) continue;
    writeValue(link.sheet, addr(col, row), values[field]);
  }
  refreshSheetTable(project, link.sheet.name);
}

function deleteByLink(project, link, id) {
  const row = rowOfId(id);
  const block = dataBlock(link);
  if (!block.rows.includes(row)) throw new Error('L’enregistrement n’existe plus.');
  if (block.rows.length === 1) {
    for (let c = link.span.from; c <= link.span.to; c++) {
      const cell = link.sheet.cells[addr(c, row)];
      if (cell && !formulaOf(cell)) link.sheet.cells[addr(c, row)] = { ...cell, type: 'z', value: null };
    }
  } else deleteRow(project, link.sheet.name, row);
  refreshSheetTable(project, link.sheet.name);
}

/**
 * Ajoute une ligne dans la feuille du modèle. Refuse une ligne vide et les doublons (clé primaire, champs `unique`, identifiants de comptes).
 * @returns {{ id:string, values:object, updatedAt:string, row:number, next:number }} `next` = ligne où sera écrit l'enregistrement suivant.
 */
export function createSheetRecord(project, model, values) {
  return createByLink(project, requireLink(project, model), values, uniqueFieldNames(model));
}

/** Modifie les champs fournis d'une ligne (les autres cellules, formules comprises, sont conservées) ; refuse de créer un doublon. */
export function updateSheetRecord(project, model, id, values) {
  updateByLink(project, requireLink(project, model), id, values, uniqueFieldNames(model));
}

/** Supprime la ligne. Si c'est la seule ligne de données, ses cellules sont vidées (les plages des formules restent valides). */
export function deleteSheetRecord(project, model, id) {
  deleteByLink(project, requireLink(project, model), id);
}

/** Prochaine ligne libre, nombre d'enregistrements et champs uniques d'un modèle lié à une feuille. */
export function sheetRecordInfo(project, model) {
  const link = requireLink(project, model);
  return { ...nextRowOfLink(link), sheet: link.sheet.name, unique: uniqueFieldNames(model) };
}

/* ------------------------------------------------------------------ CRUD par feuille (sans modèle) */

/** Convertit des paires « colonne, valeur » en valeurs indexées par champ. */
function pairsToValues(link, pairs) {
  if (pairs.length % 2 !== 0) throw new Error('Les colonnes et leurs valeurs vont par paires : « Colonne » valeur.');
  const values = {};
  for (let i = 0; i < pairs.length; i += 2) values[columnOfLink(link, pairs[i]).field] = pairs[i + 1];
  return values;
}
const textOf = (v) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
/** Les valeurs saisies sous forme de texte (« 12 », « 3,5 ») sont écrites comme des nombres, comme le ferait Excel. */
function typedValues(values) {
  const out = {};
  for (const [k, v] of Object.entries(values)) {
    const t = typeof v === 'string' ? v.trim() : v;
    out[k] = typeof t === 'string' && /^-?\d+(?:[.,]\d+)?$/.test(t) && !/^0\d/.test(t) ? Number(t.replace(',', '.')) : t;
  }
  return out;
}

/**
 * Ajoute une ligne dans la feuille `sheetName` (colonnes désignées par leur titre). `unique` : colonnes dont la valeur ne doit pas déjà exister
 * (sinon DuplicateError) ; sans `unique`, aucune vérification de doublon (une ligne identique est acceptée, comme dans Excel).
 * @returns {number} numéro de la ligne créée.
 */
export function appendSheetRow(project, sheetName, pairs, { unique = [] } = {}) {
  const link = resolveSheetLink(project, sheetName);
  const values = typedValues(pairsToValues(link, pairs));
  return createByLink(project, link, values, unique.length ? unique.map((c) => columnOfLink(link, c).field) : null).row;
}

/** Numéro de la première ligne dont toutes les colonnes données égalent les valeurs (casse, accents et espaces ignorés), ou null. */
export function findSheetRow(project, sheetName, pairs) {
  const link = resolveSheetLink(project, sheetName);
  const values = pairsToValues(link, pairs);
  const hit = listByLink(link).find((r) => Object.entries(values).every(([k, v]) => normKey(textOf(r.values[k])) === normKey(textOf(v))));
  return hit ? rowOfId(hit.id) : null;
}

export function updateSheetRow(project, sheetName, row, pairs, { unique = [] } = {}) {
  const link = resolveSheetLink(project, sheetName);
  updateByLink(project, link, `row:${Number(row)}`, typedValues(pairsToValues(link, pairs)), unique.length ? unique.map((c) => columnOfLink(link, c).field) : null);
}

export function deleteSheetRow(project, sheetName, row) {
  deleteByLink(project, resolveSheetLink(project, sheetName), `row:${Number(row)}`);
}

export function sheetRowInfo(project, sheetName) {
  return nextRowOfLink(resolveSheetLink(project, sheetName));
}
