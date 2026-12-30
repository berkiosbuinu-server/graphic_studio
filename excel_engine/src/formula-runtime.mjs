/**
 * Moteur de recalcul des formules Excel du runtime BERKIOS.
 *
 * - Aucun eval / Function : analyse syntaxique (formula-parser) puis évaluation d'AST.
 * - Les fonctions viennent du registre unique (function-registry) : tout ce que le
 *   traducteur reconnaît est exécutable ici, et inversement.
 * - Ordre de calcul par graphe de dépendances (parcours itératif, sans récursion
 *   profonde), détection des références circulaires, références inter-feuilles,
 *   plages A1:B2 / A:A / 1:1, noms définis, valeurs d'erreur Excel (#DIV/0!, #N/A…).
 * - Une formule qui ne peut pas être calculée n'est jamais devinée : elle reçoit le
 *   statut `needs_review` et un diagnostic explicite.
 *
 * Classeurs liés : une référence [1]Feuil1!A1 ou [Livre.xlsx]Feuil1!A1 lit les valeurs du classeur
 * lié embarqué dans `options.externalWorkbooks` (cache Excel, classeur lié fourni à l'import ou
 * valeurs mises à jour par le runtime). Si le classeur ou la feuille manque, la formule passe en
 * `needs_review` (raison `external-workbook-missing` / `external-sheet-missing`) et ses dépendants
 * utilisent la valeur calculée par Excel à l'import ; rien n'est jamais lu depuis le disque.
 *
 * Limites documentées : pas de déversement matriciel (résultat multi-cellules),
 * pas de noms définis ni de références 3D externes, système de dates 1900 uniquement.
 */
import { parseFormula, colLetters, walk, MAX_COL, MAX_ROW } from './formula-parser.mjs';
import {
  ERR, FormulaError, RangeValue, isError, isRange, scalar,
  toNumber, toText, norm, compareValues, errorFromXlsx, errorFromCode, isoToSerial, dateToSerial,
  FormulaUnsupportedError, FormulaSyntaxError, FormulaArgumentError, FormulaCircularError, FormulaDependencyError,
} from './formula-values.mjs';
import { getFunction, KNOWN_UNSUPPORTED, executableFunctionNames } from './function-registry.mjs';
import { findExternalWorkbook } from './external-links.mjs';

const MAX_RANGE_CELLS = 2_000_000;

/* ------------------------------------------------------------------ opérateurs */
function binaryOp(op, x, y) {
  if (isError(x)) return x;
  if (isError(y)) return y;
  switch (op) {
    case '&': return toText(x) + toText(y);
    case '=': return compareValues(x, y) === 0;
    case '<>': return compareValues(x, y) !== 0;
    case '<': return compareValues(x, y) < 0;
    case '>': return compareValues(x, y) > 0;
    case '<=': return compareValues(x, y) <= 0;
    case '>=': return compareValues(x, y) >= 0;
    default: break;
  }
  const a = toNumber(x), b = toNumber(y);
  if (isError(a)) return a;
  if (isError(b)) return b;
  let r;
  switch (op) {
    case '+': r = a + b; break;
    case '-': r = a - b; break;
    case '*': r = a * b; break;
    case '/': if (b === 0) return ERR.DIV0; r = a / b; break;
    case '^':
      if (a === 0 && b === 0) return ERR.NUM;
      if (a === 0 && b < 0) return ERR.DIV0;
      r = a ** b; break;
    default: throw new FormulaSyntaxError(`Opérateur non pris en charge : ${op}`);
  }
  return Number.isFinite(r) ? norm(r) : ERR.NUM;
}
/** Valeur d'une opérande pour la cellule (r, c), avec diffusion des vecteurs 1×N / N×1. */
function broadcastAt(v, r, c) {
  if (!isRange(v)) return v;
  const rr = v.rowCount === 1 ? 0 : r, cc = v.colCount === 1 ? 0 : c;
  if (rr >= v.rowCount || cc >= v.colCount) return ERR.NA;
  return v.rows[rr][cc];
}
function dimsOf(values) {
  let rows = 1, cols = 1;
  for (const v of values) if (isRange(v)) { rows = Math.max(rows, v.rowCount); cols = Math.max(cols, v.colCount); }
  return { rows, cols };
}
function elementwise(values, fn) {
  const { rows, cols } = dimsOf(values);
  const out = [];
  for (let r = 0; r < rows; r++) { const row = []; for (let c = 0; c < cols; c++) row.push(fn(values.map(v => broadcastAt(v, r, c)))); out.push(row); }
  return new RangeValue(out);
}

/* ------------------------------------------------------------------ cellules brutes */
const isFormulaObject = v => v && typeof v === 'object' && !(v instanceof Date) && typeof v.formula === 'string' && v.formula.trim().startsWith('=');
function rawCellValue(cell) {
  if (!cell) return null;
  let v = cell.value;
  if (cell.type === 'e') return errorFromXlsx(v) ?? ERR.VALUE;
  if (v instanceof Date) return dateToSerial(v.getTime());
  if (v && typeof v === 'object') {
    if ('value' in v) v = v.value;
    else if ('calculatedValue' in v) v = v.calculatedValue;
    else return null;
  }
  if (cell.type === 'd' && typeof v === 'string') return isoToSerial(v) ?? v;
  return v === undefined ? null : v;
}

/* ------------------------------------------------------------------ classeur en cours de calcul */
class Calculation {
  constructor(sheets, options = {}) {
    this.sheets = sheets;
    this.store = options.store !== false;
    const now = options.now;
    this.now = typeof now === 'function' ? now : () => (now instanceof Date ? now : new Date());
    this.byName = new Map(sheets.map((s, i) => [String(s.name ?? '').toLowerCase(), i]));
    this.externals = Array.isArray(options.externalWorkbooks) ? options.externalWorkbooks : [];
    this.externalSheets = new Map(); // classeur lié → Map nom de feuille (minuscules) → { sheet, used }
    this.names = new Map((options.definedNames || []).filter(n => n?.name && n?.formula).map(n => [String(n.name).toLowerCase(), n.formula]));
    this.nameAst = new Map();
    this.values = new Map();   // clé de cellule → valeur calculée
    this.failures = new Map(); // clé de cellule → erreur d'évaluation
    this.nodes = new Map();    // clé de cellule → nœud de formule
    this.nodesBySheet = sheets.map(() => []);
    this.usedRange = new Map();
    this.hidden = new Map();
    this.diagnostics = [];
    this.visiting = new Set();
    this.parseCache = new Map();
    // Cache de plages limité à une session de calcul : les formules réutilisant
    // exactement la même référence partagent les valeurs matérialisées. Une nouvelle
    // Calculation est créée à chaque recalcul complet, donc aucune écriture ne peut
    // laisser ce cache périmé entre deux sessions.
    this.rangeCache = new Map();
    this.indexFormulas();
  }

  key(si, col, row) { return `${si}:${col}:${row}`; }
  addressOf(col, row) { return `${colLetters(col)}${row}`; }

  indexFormulas() {
    this.sheets.forEach((sheet, si) => {
      for (const [address, cell] of Object.entries(sheet.cells || {})) {
        if (!isFormulaObject(cell?.value)) continue;
        const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(address); if (!m) continue;
        let col = 0; for (const ch of m[1].toUpperCase()) col = col * 26 + ch.charCodeAt(0) - 64;
        const node = { key: this.key(si, col, Number(m[2])), si, col, row: Number(m[2]), address: address.toUpperCase(), cell, formula: cell.value.formula, ast: null };
        this.nodes.set(node.key, node);
        this.nodesBySheet[si].push(node);
      }
    });
  }

  parse(formula) {
    if (!this.parseCache.has(formula)) {
      try { this.parseCache.set(formula, { ast: parseFormula(formula) }); } catch (error) { this.parseCache.set(formula, { error }); }
    }
    const entry = this.parseCache.get(formula);
    if (entry.error) throw entry.error;
    return entry.ast;
  }

  sheetIndex(name, current) { return name == null ? current : this.byName.get(String(name).toLowerCase()); }

  used(si) {
    if (!this.usedRange.has(si)) {
      let rows = 1, cols = 1;
      for (const address of Object.keys(this.sheets[si].cells || {})) {
        const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(address); if (!m) continue;
        let col = 0; for (const ch of m[1].toUpperCase()) col = col * 26 + ch.charCodeAt(0) - 64;
        cols = Math.max(cols, col); rows = Math.max(rows, Number(m[2]));
      }
      this.usedRange.set(si, { rows, cols });
    }
    return this.usedRange.get(si);
  }
  /** Lignes masquées par un filtre automatique (masquées ET comprises dans la plage du filtre). */
  filteredRows(si) {
    if (!this.filtered) this.filtered = new Map();
    if (!this.filtered.has(si)) {
      const set = new Set(), ref = this.sheets[si].autoFilter;
      const m = typeof ref === 'string' ? /\$?[A-Za-z]{1,3}\$?(\d+)(?::\$?[A-Za-z]{1,3}\$?(\d+))?/.exec(ref) : null;
      if (m) { const r1 = Number(m[1]), r2 = Number(m[2] ?? m[1]); for (const r of this.hiddenRows(si)) if (r >= r1 && r <= r2) set.add(r); }
      this.filtered.set(si, set);
    }
    return this.filtered.get(si);
  }
  hiddenRows(si) {
    if (!this.hidden.has(si)) this.hidden.set(si, new Set((this.sheets[si].rows || []).filter(r => r?.hidden).map(r => r.index)));
    return this.hidden.get(si);
  }

  /** Valeur d'une cellule ; calcule la formule à la demande si l'ordre statique l'a manquée. */
  cellValue(si, col, row) {
    const key = this.key(si, col, row);
    if (this.values.has(key)) return this.values.get(key);
    const node = this.nodes.get(key);
    if (node) {
      if (!this.failures.has(key)) this.evaluateNode(node);
      if (this.failures.has(key)) return this.fallbackValue(node, si);
      return this.values.get(key);
    }
    return rawCellValue(this.sheets[si].cells?.[this.addressOf(col, row)]);
  }

  /**
   * Cellule non calculable : si la cause est une fonction non exécutable et que le classeur importé
   * porte la valeur calculée par Excel, les dépendants l'utilisent (la cellule elle-même reste `needs_review`).
   * Dans tous les autres cas (circularité, syntaxe, arguments), les dépendants échouent à leur tour.
   */
  fallbackValue(node, si) {
    const error = this.failures.get(node.key);
    const cached = node.cell.value?.value;
    if (error?.code === 'FORMULA_RUNTIME_UNSUPPORTED' && cached !== null && cached !== undefined) {
      return typeof cached === 'string' && cached.startsWith('#') ? (errorFromCode(cached) ?? cached) : cached;
    }
    throw new FormulaDependencyError(`Dépend de ${this.sheets[si].name}!${node.address}, qui n’a pas pu être calculée.`);
  }

  /** Feuille d'un classeur lié (avec sa plage utilisée), ou une erreur d'évaluation explicite. */
  externalSheet(node) {
    const workbook = findExternalWorkbook(this.externals, node.book);
    if (!workbook) {
      throw new FormulaUnsupportedError(`Classeur lié [${node.book}] absent du projet : ajoutez-le à l’import (--linked) ou mettez le lien à jour.`, { reason: 'external-workbook-missing' });
    }
    if (!this.externalSheets.has(workbook)) {
      const map = new Map();
      for (const sheet of workbook.sheets || []) {
        let rows = 1, cols = 1;
        for (const address of Object.keys(sheet.cells || {})) {
          const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(address); if (!m) continue;
          let col = 0; for (const ch of m[1].toUpperCase()) col = col * 26 + ch.charCodeAt(0) - 64;
          cols = Math.max(cols, col); rows = Math.max(rows, Number(m[2]));
        }
        map.set(String(sheet.name ?? '').toLowerCase(), { sheet, used: { rows, cols } });
      }
      this.externalSheets.set(workbook, map);
    }
    const entry = this.externalSheets.get(workbook).get(String(node.sheet ?? '').toLowerCase());
    if (!entry) {
      throw new FormulaUnsupportedError(`Feuille « ${node.sheet} » absente du classeur lié ${workbook.fileName}.`, { reason: 'external-sheet-missing' });
    }
    return entry;
  }

  /** Plage d'un classeur lié : valeurs en lecture seule (jamais de formules dans le cache). */
  externalRange(node) {
    const { sheet, used } = this.externalSheet(node);
    const c1 = node.kind === 'row' ? 1 : node.c1, c2 = node.kind === 'row' ? used.cols : node.c2;
    const r1 = node.kind === 'col' ? 1 : node.r1, r2 = node.kind === 'col' ? used.rows : node.r2;
    if (c2 > MAX_COL || r2 > MAX_ROW) return ERR.REF;
    if ((c2 - c1 + 1) * (r2 - r1 + 1) > MAX_RANGE_CELLS) throw new FormulaUnsupportedError('Plage trop grande pour le recalcul local.', { reason: 'range-too-large' });
    const rows = [];
    for (let r = r1; r <= r2; r++) {
      const row = [];
      for (let c = c1; c <= c2; c++) row.push(rawCellValue(sheet.cells?.[this.addressOf(c, r)]));
      rows.push(row);
    }
    return new RangeValue(rows);
  }

  rangeOf(node, si) {
    const target = node.book !== null && node.book !== undefined
      ? `external:${node.book}:${node.sheet}`
      : this.sheetIndex(node.sheet, si);
    const cacheKey = `${target}:${node.kind}:${node.c1 ?? ''}:${node.r1 ?? ''}:${node.c2 ?? ''}:${node.r2 ?? ''}`;
    const cachedRange = this.rangeCache.get(cacheKey);
    if (cachedRange) return cachedRange;
    if (node.book !== null && node.book !== undefined) {
      const range = this.externalRange(node);
      if (isRange(range)) this.rangeCache.set(cacheKey, range);
      return range;
    }
    const targetIndex = target;
    if (targetIndex === undefined) return ERR.REF;
    const used = this.used(targetIndex);
    const c1 = node.kind === 'row' ? 1 : node.c1, c2 = node.kind === 'row' ? used.cols : node.c2;
    const r1 = node.kind === 'col' ? 1 : node.r1, r2 = node.kind === 'col' ? used.rows : node.r2;
    if (c2 > MAX_COL || r2 > MAX_ROW) return ERR.REF;
    if ((c2 - c1 + 1) * (r2 - r1 + 1) > MAX_RANGE_CELLS) throw new FormulaUnsupportedError('Plage trop grande pour le recalcul local.', { reason: 'range-too-large' });
    const rows = [], nested = [], hidden = this.hiddenRows(targetIndex), filtered = this.filteredRows(targetIndex), rowHidden = [], rowFiltered = [];
    const cells = this.sheets[targetIndex].cells || {};
    for (let r = r1; r <= r2; r++) {
      const row = [], nestedRow = [];
      for (let c = c1; c <= c2; c++) {
        row.push(this.cellValue(targetIndex, c, r));
        const raw = cells[this.addressOf(c, r)];
        nestedRow.push(isFormulaObject(raw?.value) && /SUBTOTAL\s*\(/i.test(raw.value.formula));
      }
      rows.push(row); nested.push(nestedRow); rowHidden.push(hidden.has(r)); rowFiltered.push(filtered.has(r));
    }
    const range = new RangeValue(rows, { nested, rowHidden, rowFiltered });
    this.rangeCache.set(cacheKey, range);
    return range;
  }

  resolveName(name, si) {
    const formula = this.names.get(String(name).toLowerCase());
    if (!formula) return ERR.NAME;
    if (!this.nameAst.has(name.toLowerCase())) this.nameAst.set(name.toLowerCase(), this.parse(String(formula).replace(/^=/, '')));
    return this.evaluate(this.nameAst.get(name.toLowerCase()), si);
  }

  /* -------------------------------------------------------------- évaluation de l'AST */
  evaluate(node, si) {
    switch (node.t) {
      case 'num': case 'str': case 'bool': return node.v;
      case 'err': return node.v;
      case 'empty': return null;
      case 'paren': return this.evaluate(node.x, si);
      case 'array': return new RangeValue(node.rows.map(row => row.map(cell => scalar(this.evaluate(cell, si)))));
      case 'ref': return this.rangeOf(node, si);
      case 'name':
        if (node.book !== null && node.book !== undefined) throw new FormulaUnsupportedError(`Nom défini « ${node.name} » d’un classeur lié : non pris en charge.`, { reason: 'external-name' });
        return this.resolveName(node.name, si);
      case 'un': {
        const v = this.evaluate(node.x, si);
        const apply = x => { if (node.op === '+') return x; const n = toNumber(x); return isError(n) ? n : -n; };
        return isRange(v) && v.size !== 1 ? elementwise([v], ([x]) => apply(x)) : apply(scalar(v));
      }
      case 'pct': {
        const v = this.evaluate(node.x, si);
        const apply = x => { const n = toNumber(x); return isError(n) ? n : norm(n / 100); };
        return isRange(v) && v.size !== 1 ? elementwise([v], ([x]) => apply(x)) : apply(scalar(v));
      }
      case 'bin': {
        const a = this.evaluate(node.l, si), b = this.evaluate(node.r, si);
        if ((isRange(a) && a.size !== 1) || (isRange(b) && b.size !== 1)) return elementwise([a, b], ([x, y]) => binaryOp(node.op, x, y));
        return binaryOp(node.op, scalar(a), scalar(b));
      }
      case 'call': return this.call(node, si);
      default: throw new FormulaSyntaxError('Nœud de formule inconnu.');
    }
  }

  call(node, si) {
    const spec = getFunction(node.name);
    if (!spec) {
      const why = KNOWN_UNSUPPORTED.get(node.name);
      throw new FormulaUnsupportedError(
        why ? `Fonction ${node.name} reconnue mais non exécutable par le runtime BERKIOS : ${why}.` : `Fonction ${node.name} non prise en charge par le recalcul local`,
        { function: node.name, reason: why ? 'known-not-executable' : 'unknown-function' });
    }
    if (node.args.length < spec.min || node.args.length > spec.max) {
      throw new FormulaArgumentError(`${node.name} : nombre d’arguments invalide (${node.args.length}, attendu ${spec.min}${spec.max === spec.min ? '' : `–${spec.max === Infinity ? 'n' : spec.max}`}).`);
    }
    // SUMIF / AVERAGEIF : la plage de somme est redimensionnée depuis sa première cellule, comme dans Excel.
    if ((node.name === 'SUMIF' || node.name === 'AVERAGEIF') && node.args.length === 3) {
      const [crit, , sumArg] = node.args;
      if (crit.t === 'ref' && crit.kind !== 'col' && crit.kind !== 'row' && sumArg.t === 'ref' && (sumArg.kind === 'cell' || sumArg.kind === 'range')) {
        node = { ...node, args: [crit, node.args[1], { ...sumArg, kind: 'range', c2: sumArg.c1 + (crit.c2 - crit.c1), r2: sumArg.r1 + (crit.r2 - crit.r1) }] };
      }
    }
    const ctx = { now: this.now };
    if (spec.lazy) return spec.impl(node.args.map(arg => () => this.evaluate(arg, si)), ctx);
    const values = node.args.map(arg => this.evaluate(arg, si));
    const isRaw = i => spec.ranges === '*' || spec.ranges.includes(i);
    const plain = [];
    for (let i = 0; i < values.length; i++) if (!isRaw(i)) plain.push(i);
    const multi = plain.some(i => isRange(values[i]) && values[i].size !== 1);
    if (!multi) {
      const args = values.map((v, i) => (isRaw(i) ? v : scalar(v)));
      if (!spec.rawErrors) { const e = plain.map(i => args[i]).find(isError); if (e) return e; }
      return spec.impl(args, ctx);
    }
    // Fonction scalaire appliquée à une plage : évaluation cellule par cellule (diffusion).
    const driven = plain.map(i => values[i]);
    const { rows, cols } = dimsOf(driven);
    const out = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const args = values.map((v, i) => (isRaw(i) ? v : broadcastAt(v, r, c)));
        const e = spec.rawErrors ? undefined : plain.map(i => args[i]).find(isError);
        const result = e ?? spec.impl(args, ctx);
        row.push(isRange(result) ? scalar(result) : result);
      }
      out.push(row);
    }
    return new RangeValue(out);
  }

  /* -------------------------------------------------------------- calcul d'une cellule */
  evaluateNode(node) {
    if (this.values.has(node.key) || this.failures.has(node.key)) return;
    if (this.visiting.has(node.key)) throw new FormulaCircularError('Référence circulaire.');
    this.visiting.add(node.key);
    try {
      node.ast ??= this.parse(node.formula);
      let v = scalar(this.evaluate(node.ast, node.si));
      if (v === null || v === undefined) v = 0;
      if (typeof v === 'number' && !Number.isFinite(v)) v = ERR.NUM;
      this.values.set(node.key, v);
      this.record(node, v);
    } catch (error) {
      // Une erreur inattendue (ex. pile saturée) ne doit jamais interrompre l'application hôte ni produire une valeur fausse.
      this.fail(node, error?.code?.startsWith?.('FORMULA_') ? error : Object.assign(new Error(`Erreur interne du recalcul : ${error?.message ?? error}`), { code: 'FORMULA_RUNTIME_INTERNAL' }));
    } finally { this.visiting.delete(node.key); }
  }

  record(node, v) {
    if (!this.store) return;
    const target = node.cell.value;
    if (isError(v)) { target.calculatedValue = v.code; target.calculationError = v.code; } else { target.calculatedValue = v; delete target.calculationError; }
    target.calculationStatus = 'calculated';
    delete target.calculationDiagnostic;
  }

  fail(node, error) {
    this.failures.set(node.key, error);
    const code = error.code;
    const message = error.reason === 'array-result' ? 'Résultat matriciel (déversement) non pris en charge par le recalcul local.' : error.message;
    // Contrat public : { code, cell, message, sheet } ; les détails vont dans calculationDiagnostic de la cellule.
    this.diagnostics.push({ code, cell: node.address, message, sheet: this.sheets[node.si].name });
    if (this.store) {
      node.cell.value.calculationStatus = 'needs_review';
      node.cell.value.calculationDiagnostic = { code, message, ...(error.function ? { function: error.function } : {}), ...(error.reason ? { reason: error.reason } : {}) };
    }
  }

  /** Cellules de formule dont dépend statiquement ce nœud. */
  dependencies(node) {
    if (node.deps) return node.deps;
    const deps = new Map();
    const addRef = (ref, si) => {
      if (ref.book !== null && ref.book !== undefined) return; // valeurs d'un classeur lié : aucune dépendance de formule locale
      const target = this.sheetIndex(ref.sheet, si); if (target === undefined) return;
      const used = this.used(target);
      const c1 = ref.kind === 'row' ? 1 : ref.c1, c2 = ref.kind === 'row' ? used.cols : ref.c2, r1 = ref.kind === 'col' ? 1 : ref.r1, r2 = ref.kind === 'col' ? used.rows : ref.r2;
      if (ref.kind === 'cell') { const n = this.nodes.get(this.key(target, c1, r1)); if (n) deps.set(n.key, n); return; }
      for (const n of this.nodesBySheet[target]) if (n.col >= c1 && n.col <= c2 && n.row >= r1 && n.row <= r2) deps.set(n.key, n);
    };
    const visitAst = (ast, si, seenNames) => walk(ast, n => {
      if (n.t === 'ref') addRef(n, si);
      else if (n.t === 'name' && (n.book === null || n.book === undefined) && !seenNames.has(n.name.toLowerCase())) {
        const formula = this.names.get(n.name.toLowerCase()); if (!formula) return;
        seenNames.add(n.name.toLowerCase());
        try { visitAst(this.parse(String(formula).replace(/^=/, '')), si, seenNames); } catch { /* signalé à l'évaluation */ }
      }
    });
    try { node.ast ??= this.parse(node.formula); visitAst(node.ast, node.si, new Set()); } catch { /* erreur de syntaxe : signalée à l'évaluation */ }
    node.deps = [...deps.values()];
    return node.deps;
  }

  /** Première fonction non exécutable d'une formule (prioritaire sur le diagnostic de référence circulaire). */
  unexecutableFunction(node) {
    let found = null;
    try {
      node.ast ??= this.parse(node.formula);
      walk(node.ast, n => {
        if (found || n.t !== 'call' || getFunction(n.name)) return;
        const why = KNOWN_UNSUPPORTED.get(n.name);
        found = new FormulaUnsupportedError(why ? `Fonction ${n.name} reconnue mais non exécutable par le runtime BERKIOS : ${why}.` : `Fonction ${n.name} non prise en charge par le recalcul local`, { function: n.name, reason: why ? 'known-not-executable' : 'unknown-function' });
      });
    } catch { /* la syntaxe est signalée à l'évaluation */ }
    return found;
  }

  /** Calcule toutes les formules dans l'ordre des dépendances (parcours en profondeur itératif). */
  computeAll() {
    const state = new Map(), order = [], cyclic = new Set();
    for (const start of this.nodes.values()) {
      if (state.get(start.key)) continue;
      state.set(start.key, 1);
      const stack = [{ node: start, deps: this.dependencies(start), i: 0 }];
      while (stack.length) {
        const frame = stack[stack.length - 1];
        if (frame.i < frame.deps.length) {
          const dep = frame.deps[frame.i++];
          const s = state.get(dep.key) || 0;
          if (s === 0) { state.set(dep.key, 1); stack.push({ node: dep, deps: this.dependencies(dep), i: 0 }); }
          else if (s === 1) { const at = stack.findIndex(f => f.node === dep); for (const f of stack.slice(at)) cyclic.add(f.node.key); }
        } else { state.set(frame.node.key, 2); order.push(frame.node); stack.pop(); }
      }
    }
    for (const node of order) {
      const blocker = cyclic.has(node.key) ? this.unexecutableFunction(node) : null;
      if (blocker) { this.fail(node, blocker); continue; }
      if (cyclic.has(node.key)) {
        this.fail(node, new FormulaCircularError('Référence circulaire : cette formule dépend d’elle-même.'));
        continue;
      }
      this.evaluateNode(node);
    }
    return this.diagnostics;
  }
}

/* ------------------------------------------------------------------ API publique */
/** Recalcule toutes les formules d'un classeur (liste de feuilles). Retourne les diagnostics. */
export function recalculateWorkbook(sheets, options = {}) {
  return new Calculation(sheets, options).computeAll();
}
/** Recalcule une feuille ; les références vers d'autres feuilles utilisent `workbook` si fourni. */
export function recalculateSheet(sheet, workbook = [sheet], options = {}) {
  const sheets = workbook.includes(sheet) ? workbook : [...workbook, sheet];
  return recalculateWorkbook(sheets, options).filter(d => d.sheet === sheet.name).map(({ sheet: _sheet, ...rest }) => rest);
}
/**
 * Évalue une formule sans modifier le classeur. Retourne { value, error, diagnostics }.
 * `value` est la valeur Excel (nombre, texte, booléen) ; `error` vaut « #N/A », « #DIV/0! »… si le résultat est une erreur Excel.
 * Si la formule est inexécutable, `unsupported` contient le diagnostic et `value` est undefined.
 */
export function evaluateFormulaDetailed(formula, sheets, options = {}) {
  const calc = new Calculation(sheets, { ...options, store: false });
  calc.computeAll();
  const current = typeof options.sheet === 'number' ? options.sheet : Math.max(0, sheets.findIndex(s => s.name === options.sheet));
  try {
    let v = scalar(calc.evaluate(parseFormula(formula), current));
    if (v === null || v === undefined) v = 0;
    return isError(v) ? { value: v.code, error: v.code, diagnostics: calc.diagnostics } : { value: v, error: null, diagnostics: calc.diagnostics };
  } catch (error) {
    if (!error?.code?.startsWith?.('FORMULA_')) throw error;
    return { value: undefined, error: null, unsupported: { code: error.code, message: error.message, ...(error.reason ? { reason: error.reason } : {}), ...(error.function ? { function: error.function } : {}) }, diagnostics: calc.diagnostics };
  }
}
/**
 * Évalue une formule isolée dans le contexte d'une feuille ; retourne la valeur
 * (les erreurs Excel sous forme de texte `#N/A`). Lève une erreur si la formule n'est pas exécutable.
 */
export function evaluateFormula(formula, sheet, workbook = [sheet], options = {}) {
  const sheets = workbook.includes(sheet) ? workbook : [...workbook, sheet];
  const r = evaluateFormulaDetailed(formula, sheets, { ...options, sheet: sheets.indexOf(sheet) });
  if (r.unsupported) throw Object.assign(new Error(r.unsupported.message), { code: r.unsupported.code, function: r.unsupported.function });
  return r.value;
}
/** Bilan honnête d'un classeur : combien de formules sont réellement recalculées, lesquelles restent à revoir. */
export function summarizeFormulaSupport(sheets) {
  let total = 0, calculated = 0, needsReview = 0;
  const unsupportedFunctions = new Set();
  for (const sheet of sheets) for (const cell of Object.values(sheet.cells || {})) {
    const v = cell?.value;
    if (!isFormulaObject(v)) continue;
    total++;
    if (v.calculationStatus === 'calculated') calculated++; else needsReview++;
    for (const d of v.translated?.diagnostics || []) if (d.function) unsupportedFunctions.add(String(d.function).toUpperCase());
    if (v.calculationDiagnostic?.function) unsupportedFunctions.add(String(v.calculationDiagnostic.function).toUpperCase());
  }
  return { total, calculated, needsReview, unsupportedFunctions: [...unsupportedFunctions].sort() };
}
/** Capacités exécutables du moteur : source de vérité pour la documentation, le Studio et les tests. */
export function formulaCapabilities() {
  return {
    engine: 'berkios-formula-runtime',
    functions: executableFunctionNames(),
    knownNotExecutable: [...KNOWN_UNSUPPORTED.entries()].map(([name, reason]) => ({ name, reason })).sort((a, b) => a.name.localeCompare(b.name)),
    operators: ['+', '-', '*', '/', '^', '&', '=', '<>', '<', '>', '<=', '>=', '%', 'unaire +/-'],
    references: ['A1', '$A$1', 'A1:B2', 'A:A', '1:1', 'Feuille!A1', "'Nom feuille'!A1:B2", 'noms définis', 'constantes matricielles {1,2;3,4}', '[1]Feuille!A1 (classeur lié)', "'[Livre.xlsx]Feuille'!A1:B2 (classeur lié)"],
    errors: Object.values(ERR).map(e => e.code),
    limits: ['pas de déversement matriciel dans une cellule', 'classeurs liés : lecture seule des valeurs embarquées, sans noms définis ni références 3D externes', 'système de dates 1900', 'noms de mois et de jours de TEXT non pris en charge'],
  };
}
export { FormulaError };
/** Noms Excel exécutables (même liste que le traducteur : le registre est la source unique). */
export const supportedRuntimeFunctions = executableFunctionNames();
