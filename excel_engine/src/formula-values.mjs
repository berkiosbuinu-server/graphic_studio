/**
 * Modèle de valeurs du moteur de formules BERKIOS : erreurs Excel, plages,
 * conversions de types et critères (SUMIF, COUNTIF…). Module pur, sans E/S,
 * utilisable dans Node et dans le navigateur (Studio).
 */

/** Valeur d'erreur Excel (#DIV/0!, #N/A…). C'est une valeur, pas une exception. */
export class FormulaError {
  constructor(code) { this.code = code; }
  toString() { return this.code; }
}
export const ERR = Object.freeze({
  NULL: new FormulaError('#NULL!'),
  DIV0: new FormulaError('#DIV/0!'),
  VALUE: new FormulaError('#VALUE!'),
  REF: new FormulaError('#REF!'),
  NAME: new FormulaError('#NAME?'),
  NUM: new FormulaError('#NUM!'),
  NA: new FormulaError('#N/A'),
});
const ERROR_BY_CODE = new Map(Object.values(ERR).map(e => [e.code, e]));
/** Codes d'erreur binaires du format xlsx (cellule de type « e »). */
const ERROR_BY_XLSX_CODE = new Map([[0x00, ERR.NULL], [0x07, ERR.DIV0], [0x0F, ERR.VALUE], [0x17, ERR.REF], [0x1D, ERR.NAME], [0x24, ERR.NUM], [0x2A, ERR.NA]]);
export const isError = v => v instanceof FormulaError;
export function errorFromCode(code) { return ERROR_BY_CODE.get(String(code).toUpperCase()) ?? null; }
export function errorFromXlsx(raw) {
  if (typeof raw === 'string') return errorFromCode(raw);
  return ERROR_BY_XLSX_CODE.get(raw) ?? null;
}

/** Erreurs d'évaluation qui ne sont PAS des valeurs Excel : la formule est à revoir. */
export class FormulaUnsupportedError extends Error {
  constructor(message, details = {}) { super(message); this.name = 'FormulaUnsupportedError'; this.code = 'FORMULA_RUNTIME_UNSUPPORTED'; Object.assign(this, details); }
}
export class FormulaSyntaxError extends Error {
  constructor(message) { super(message); this.name = 'FormulaSyntaxError'; this.code = 'FORMULA_RUNTIME_SYNTAX'; }
}
export class FormulaArgumentError extends Error {
  constructor(message) { super(message); this.name = 'FormulaArgumentError'; this.code = 'FORMULA_RUNTIME_ARGUMENTS'; }
}
export class FormulaCircularError extends Error {
  constructor(message) { super(message); this.name = 'FormulaCircularError'; this.code = 'FORMULA_CIRCULAR_REFERENCE'; }
}
export class FormulaDependencyError extends Error {
  constructor(message) { super(message); this.name = 'FormulaDependencyError'; this.code = 'FORMULA_RUNTIME_DEPENDENCY'; }
}

/** Plage rectangulaire de valeurs (tableau de lignes). Sert aussi de tableau matriciel. */
export class RangeValue {
  constructor(rows, meta = {}) {
    this.rows = rows;
    this.rowCount = rows.length;
    this.colCount = rows.length ? rows[0].length : 0;
    this.meta = meta; // { nested: bool[][] (cellules SUBTOTAL), rowHidden: bool[] }
  }
  get size() { return this.rowCount * this.colCount; }
  get(r, c) { return this.rows[r]?.[c]; }
  flat() { return this.rows.flat(); }
  map(fn) { return new RangeValue(this.rows.map((row, r) => row.map((v, c) => fn(v, r, c)))); }
}
export const isRange = v => v instanceof RangeValue;
export function asRange(v) { return isRange(v) ? v : new RangeValue([[v ?? null]]); }
/** Contexte scalaire : une plage d'une seule cellule se réduit à sa valeur. */
export function scalar(v) {
  if (!isRange(v)) return v;
  if (v.size === 1) return v.rows[0][0];
  throw new FormulaUnsupportedError('Résultat matriciel (déversement ou intersection implicite) non pris en charge.', { reason: 'array-result' });
}

/* ------------------------------------------------------------------ conversions */
const NUMERIC_STRING = /^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?\s*%?\s*$/;
/** Arrondit à 15 chiffres significatifs, comme l'affichage et les comparaisons d'Excel. */
export function norm(n) { return Number.isFinite(n) ? Number(n.toPrecision(15)) : n; }

export function toNumber(v) {
  if (isError(v)) return v;
  if (typeof v === 'number') return v;
  if (v === null || v === undefined || v === '') return typeof v === 'string' ? ERR.VALUE : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    if (!NUMERIC_STRING.test(v)) return ERR.VALUE;
    const t = v.trim();
    return t.endsWith('%') ? Number(t.slice(0, -1)) / 100 : Number(t);
  }
  return ERR.VALUE;
}
export function toText(v) {
  if (isError(v)) return v;
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return numberToText(v);
  return String(v);
}
export function numberToText(n) {
  const x = norm(n);
  if (Number.isInteger(x) && Math.abs(x) < 1e21) return String(x);
  return String(x);
}
export function toBool(v) {
  if (isError(v)) return v;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') {
    if (/^true$/i.test(v)) return true;
    if (/^false$/i.test(v)) return false;
  }
  return ERR.VALUE;
}

/** Ordre de comparaison Excel : nombres < texte < booléens ; texte insensible à la casse. */
export function compareValues(a, b) {
  const rank = v => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : typeof v === 'boolean' ? 2 : -1);
  if (a === null || a === undefined) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
  if (b === null || b === undefined) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
  const ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra < rb ? -1 : 1;
  if (ra === 1) { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }
  if (ra === 0) { const x = norm(a), y = norm(b); return x < y ? -1 : x > y ? 1 : 0; }
  return a === b ? 0 : (a ? 1 : -1);
}

/* ------------------------------------------------------------------ dates (système 1900) */
const DAY_MS = 86400000;
const EPOCH_1900 = Date.UTC(1899, 11, 30);
/** Numéro de série Excel d'une date UTC (le faux 29/02/1900 d'Excel est reproduit). */
export function dateToSerial(d) {
  const t = d instanceof Date ? d.getTime() : Number(d);
  const days = (t - EPOCH_1900) / DAY_MS;
  return days < 61 ? days - 1 : days; // avant le 01/03/1900 Excel est décalé d'un jour
}
export function serialToDate(serial) {
  const s = Math.floor(serial);
  const days = s < 61 ? s + 1 : s;
  return new Date(EPOCH_1900 + days * DAY_MS + Math.round((serial - s) * DAY_MS));
}
/**
 * Année / mois / jour d'un numéro de série, avec les particularités du système 1900 d'Excel :
 * le série 0 est « 00/01/1900 » et le série 60 est le faux « 29/02/1900 » (1900 n'était pas bissextile).
 */
export function serialToYmd(serial) {
  const s = Math.floor(serial);
  if (s === 0) return { y: 1900, m: 1, d: 0 };
  if (s === 60) return { y: 1900, m: 2, d: 29 };
  const d = serialToDate(serial);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
/** Jour de la semaine (0 = dimanche) selon Excel : le série 1 est un dimanche, y compris avant le 01/03/1900. */
export function serialWeekday(serial) {
  return (((Math.floor(serial) - 1) % 7) + 7) % 7;
}
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z)?)?$/;
export function isoToSerial(text) {
  const m = ISO_DATE.exec(String(text).trim());
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  return Number.isNaN(t) ? null : dateToSerial(t);
}
/** Convertit un argument « date » : nombre, texte ISO ou booléen/blanc. */
export function toSerial(v) {
  if (isError(v)) return v;
  if (typeof v === 'string') { const s = isoToSerial(v); if (s !== null) return s; }
  return toNumber(v);
}

/* ------------------------------------------------------------------ critères (SUMIF, COUNTIF…) */
export function wildcardRegExp(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '~' && i + 1 < pattern.length) { out += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); continue; }
    if (ch === '*') out += '[\\s\\S]*';
    else if (ch === '?') out += '[\\s\\S]';
    else out += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`, 'i');
}
const isBlank = v => v === null || v === undefined || v === '';
const numericOf = v => (typeof v === 'number' ? v : typeof v === 'string' && NUMERIC_STRING.test(v) ? Number(v.trim().replace(/%$/, '')) / (v.trim().endsWith('%') ? 100 : 1) : null);

/** Construit le prédicat d'un critère Excel : 5, ">=10", "<>fin", "a*", "" … */
export function makeCriteria(criterion) {
  if (isError(criterion)) return v => isError(v) && v.code === criterion.code;
  if (typeof criterion === 'boolean') return v => v === criterion;
  if (typeof criterion === 'number') return v => { const n = numericOf(v); return n !== null && typeof v !== 'boolean' && norm(n) === norm(criterion); };
  if (criterion === null || criterion === undefined) return v => typeof v === 'number' && v === 0;
  const text = String(criterion);
  const m = /^(>=|<=|<>|>|<|=)?([\s\S]*)$/.exec(text);
  const op = m[1] || '=';
  const operand = m[2];
  if (operand === '') {
    if (op === '=') return v => isBlank(v);
    if (op === '<>') return v => !isBlank(v);
    return () => false;
  }
  if (/^(true|false)$/i.test(operand) && (op === '=' || op === '<>')) {
    const want = /^true$/i.test(operand);
    return op === '=' ? v => v === want : v => v !== want;
  }
  if (/^#(N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!)$/i.test(operand)) {
    const code = operand.toUpperCase();
    return op === '<>' ? v => !(isError(v) && v.code === code) : v => isError(v) && v.code === code;
  }
  const num = NUMERIC_STRING.test(operand) ? numericOf(operand) : null;
  if (num !== null) {
    const test = { '=': (a, b) => a === b, '<>': (a, b) => a !== b, '>': (a, b) => a > b, '<': (a, b) => a < b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b }[op];
    const textual = op === '=' || op === '<>'; // seule l'égalité rapproche un texte numérique ("5") d'un nombre
    return v => {
      const n = typeof v === 'boolean' ? null : textual ? numericOf(v) : (typeof v === 'number' ? v : null);
      if (n === null) return op === '<>'; // le texte non numérique est « différent » d'un nombre
      return test(norm(n), norm(num));
    };
  }
  if (op === '=' || op === '<>') {
    const re = wildcardRegExp(operand);
    return op === '='
      ? v => typeof v === 'string' && re.test(v)
      : v => !(typeof v === 'string' && re.test(v));
  }
  const target = operand.toLowerCase();
  const cmp = { '>': c => c > 0, '<': c => c < 0, '>=': c => c >= 0, '<=': c => c <= 0 }[op];
  return v => typeof v === 'string' && cmp(v.toLowerCase() < target ? -1 : v.toLowerCase() > target ? 1 : 0);
}
