/**
 * REGISTRE UNIQUE des fonctions Excel prises en charge par BERKIOS.
 *
 * Chaque entrée porte à la fois :
 *   - ses métadonnées (nom Excel, nom BERKIOS français, catégorie, arité) ;
 *   - son implémentation exécutable.
 *
 * Le traducteur (formula-translator), le moteur de calcul (formula-runtime) et le
 * Studio lisent tous ce registre. Une fonction ne peut donc pas être « reconnue »
 * sans être exécutable : il n'existe pas de liste parallèle à tenir à jour.
 * Les fonctions Excel connues mais volontairement non exécutables figurent dans
 * KNOWN_UNSUPPORTED et sont signalées comme telles.
 */
import {
  ERR, FormulaError, RangeValue, isError, isRange, asRange, scalar,
  toNumber, toText, toBool, norm, compareValues, makeCriteria, wildcardRegExp,
  dateToSerial, serialToDate, serialToYmd, serialWeekday, toSerial, isoToSerial, FormulaUnsupportedError,
} from './formula-values.mjs';

/** @typedef {{ excel:string, fr:string, category:string, min:number, max:number, lazy:boolean, ranges:(number[]|'*'), rawErrors:boolean, volatile:boolean, doc:string, impl:Function }} FunctionSpec */
const FUNCTIONS = new Map();

function def(excel, fr, category, doc, spec, impl) {
  FUNCTIONS.set(excel, {
    excel, fr, category, doc,
    min: spec.min ?? 0, max: spec.max ?? Infinity,
    lazy: Boolean(spec.lazy), ranges: spec.ranges ?? [], rawErrors: Boolean(spec.rawErrors), volatile: Boolean(spec.volatile),
    impl,
  });
}

/* ------------------------------------------------------------------ utilitaires */
const num = v => toNumber(scalar(v));
const text = v => toText(scalar(v));
const intArg = v => { const n = num(v); return isError(n) ? n : Math.trunc(n); };
const firstError = (...values) => values.find(isError);

/** Rassemble les nombres des arguments (plages : nombres seuls ; scalaires : coercition stricte). */
function collectNumbers(args, { ignoreNested = false, ignoreHidden = false, filteredOut = false } = {}) {
  const out = [];
  for (const a of args) {
    if (isRange(a)) {
      for (let r = 0; r < a.rowCount; r++) {
        if ((ignoreHidden && a.meta.rowHidden?.[r]) || (filteredOut && a.meta.rowFiltered?.[r])) continue;
        for (let c = 0; c < a.colCount; c++) {
          if (ignoreNested && a.meta.nested?.[r]?.[c]) continue;
          const v = a.rows[r][c];
          if (isError(v)) return v;
          if (typeof v === 'number') out.push(v);
        }
      }
    } else {
      if (isError(a)) return a;
      if (a === null || a === undefined) { out.push(0); continue; }
      const n = toNumber(a);
      if (isError(n)) return n;
      out.push(n);
    }
  }
  return out;
}
const sum = xs => norm(xs.reduce((a, b) => a + b, 0));
function variance(xs, sample) {
  const n = xs.length;
  if (n < (sample ? 2 : 1)) return ERR.DIV0;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  return norm(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (sample ? n - 1 : n));
}

/** Arrondi « Excel » : demi éloigné de zéro, insensible aux erreurs binaires (1.005 → 1.01). */
function roundTo(x, digits, mode) {
  const p = 10 ** digits;
  const scaled = Number((Math.abs(x) * p).toPrecision(15));
  const fn = mode === 'up' ? Math.ceil : mode === 'down' ? Math.floor : v => Math.floor(v + 0.5);
  return Math.sign(x) * norm(fn(scaled) / p);
}

/* ------------------------------------------------------------------ mathématiques */
def('SUM', 'somme', 'math', 'Somme des nombres.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const xs = collectNumbers(args); return isError(xs) ? xs : sum(xs);
});
def('AVERAGE', 'moyenne', 'math', 'Moyenne arithmétique.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const xs = collectNumbers(args); if (isError(xs)) return xs; return xs.length ? norm(xs.reduce((a, b) => a + b, 0) / xs.length) : ERR.DIV0;
});
def('MIN', 'minimum', 'math', 'Plus petit nombre.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const xs = collectNumbers(args); return isError(xs) ? xs : xs.length ? Math.min(...xs) : 0;
});
def('MAX', 'maximum', 'math', 'Plus grand nombre.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const xs = collectNumbers(args); return isError(xs) ? xs : xs.length ? Math.max(...xs) : 0;
});
def('COUNT', 'compter', 'math', 'Nombre de cellules numériques.', { min: 1, ranges: '*', rawErrors: true }, args => {
  let n = 0;
  for (const a of args) {
    if (isRange(a)) n += a.flat().filter(v => typeof v === 'number').length;
    else if (typeof a === 'number' || typeof a === 'boolean' || (typeof a === 'string' && !isError(toNumber(a)))) n++;
  }
  return n;
});
def('COUNTA', 'compter_non_vides', 'math', 'Nombre de cellules non vides.', { min: 1, ranges: '*', rawErrors: true }, args => {
  let n = 0;
  for (const a of args) n += isRange(a) ? a.flat().filter(v => v !== null && v !== undefined).length : 1;
  return n;
});
def('COUNTBLANK', 'compter_vide', 'math', 'Nombre de cellules vides.', { min: 1, max: 1, ranges: '*', rawErrors: true }, ([a]) =>
  asRange(a).flat().filter(v => v === null || v === undefined || v === '').length);
def('ABS', 'absolu', 'math', 'Valeur absolue.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); return isError(n) ? n : Math.abs(n); });
def('SQRT', 'racine', 'math', 'Racine carrée.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); return isError(n) ? n : n < 0 ? ERR.NUM : norm(Math.sqrt(n)); });
def('POWER', 'puissance', 'math', 'Puissance.', { min: 2, max: 2 }, ([a, b]) => {
  const x = toNumber(a), y = toNumber(b); const e = firstError(x, y); if (e) return e;
  if (x === 0 && y === 0) return ERR.NUM;
  if (x === 0 && y < 0) return ERR.DIV0;
  const r = x ** y; return Number.isFinite(r) ? norm(r) : ERR.NUM;
});
def('MOD', 'reste', 'math', 'Reste de la division (signe du diviseur).', { min: 2, max: 2 }, ([a, b]) => {
  const n = toNumber(a), d = toNumber(b); const e = firstError(n, d); if (e) return e;
  if (d === 0) return ERR.DIV0;
  return norm(n - d * Math.floor(n / d));
});
def('INT', 'partie_entiere', 'math', 'Arrondit à l’entier inférieur.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); return isError(n) ? n : Math.floor(norm(n)); });
def('TRUNC', 'tronquer', 'math', 'Tronque un nombre.', { min: 1, max: 2 }, ([x, d]) => {
  const n = toNumber(x), digits = d === undefined ? 0 : toNumber(d); const e = firstError(n, digits); if (e) return e;
  return roundTo(n, Math.trunc(digits), 'down');
});
def('ROUND', 'arrondir', 'math', 'Arrondit au nombre de décimales donné.', { min: 2, max: 2 }, ([x, d]) => {
  const n = toNumber(x), digits = toNumber(d); const e = firstError(n, digits); if (e) return e;
  return roundTo(n, Math.trunc(digits), 'half');
});
def('ROUNDUP', 'arrondir_sup', 'math', 'Arrondit en s’éloignant de zéro.', { min: 2, max: 2 }, ([x, d]) => {
  const n = toNumber(x), digits = toNumber(d); const e = firstError(n, digits); if (e) return e;
  return roundTo(n, Math.trunc(digits), 'up');
});
def('ROUNDDOWN', 'arrondir_inf', 'math', 'Arrondit en se rapprochant de zéro.', { min: 2, max: 2 }, ([x, d]) => {
  const n = toNumber(x), digits = toNumber(d); const e = firstError(n, digits); if (e) return e;
  return roundTo(n, Math.trunc(digits), 'down');
});
def('CEILING', 'plafond', 'math', 'Arrondit au multiple supérieur.', { min: 2, max: 2 }, ([x, s]) => {
  const n = toNumber(x), sig = toNumber(s); const e = firstError(n, sig); if (e) return e;
  if (sig === 0) return 0;
  if (n > 0 && sig < 0) return ERR.NUM;
  return norm(Math.ceil(norm(n / sig)) * sig);
});
def('FLOOR', 'plancher', 'math', 'Arrondit au multiple inférieur.', { min: 2, max: 2 }, ([x, s]) => {
  const n = toNumber(x), sig = toNumber(s); const e = firstError(n, sig); if (e) return e;
  if (sig === 0) return ERR.DIV0;
  if (n > 0 && sig < 0) return ERR.NUM;
  return norm(Math.floor(norm(n / sig)) * sig);
});
def('SIGN', 'signe', 'math', 'Signe d’un nombre.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); return isError(n) ? n : Math.sign(n); });
def('PRODUCT', 'produit', 'math', 'Produit des nombres.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const xs = collectNumbers(args); return isError(xs) ? xs : xs.length ? norm(xs.reduce((a, b) => a * b, 1)) : 0;
});
def('SUMPRODUCT', 'somme_produit', 'math', 'Somme des produits de matrices de même taille.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const arrays = args.map(asRange);
  const [{ rowCount, colCount }] = arrays;
  if (arrays.some(a => a.rowCount !== rowCount || a.colCount !== colCount)) return ERR.VALUE;
  let total = 0;
  for (let r = 0; r < rowCount; r++) for (let c = 0; c < colCount; c++) {
    let p = 1;
    for (const a of arrays) { const v = a.rows[r][c]; if (isError(v)) return v; p *= typeof v === 'number' ? v : 0; }
    total += p;
  }
  return norm(total);
});
def('MEDIAN', 'mediane', 'math', 'Médiane.', { min: 1, ranges: '*', rawErrors: true }, args => {
  const xs = collectNumbers(args); if (isError(xs)) return xs; if (!xs.length) return ERR.NUM;
  xs.sort((a, b) => a - b); const m = xs.length >> 1; return xs.length % 2 ? xs[m] : norm((xs[m - 1] + xs[m]) / 2);
});
const nth = (name, fr, pick) => def(name, fr, 'math', `${name === 'LARGE' ? 'k-ième plus grande' : 'k-ième plus petite'} valeur.`, { min: 2, max: 2, ranges: [0], rawErrors: true }, ([a, k]) => {
  const xs = collectNumbers([a]); const kk = toNumber(scalar(k)); const e = firstError(xs, kk); if (e) return e;
  const i = Math.ceil(kk); if (i < 1 || i > xs.length) return ERR.NUM;
  return pick(xs.sort((p, q) => p - q), i);
});
nth('LARGE', 'grande_valeur', (xs, i) => xs[xs.length - i]);
nth('SMALL', 'petite_valeur', (xs, i) => xs[i - 1]);
def('LN', 'ln', 'math', 'Logarithme népérien.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); return isError(n) ? n : n <= 0 ? ERR.NUM : norm(Math.log(n)); });
def('LOG10', 'log10', 'math', 'Logarithme décimal.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); return isError(n) ? n : n <= 0 ? ERR.NUM : norm(Math.log10(n)); });
def('LOG', 'log', 'math', 'Logarithme en base donnée (10 par défaut).', { min: 1, max: 2 }, ([x, b]) => {
  const n = toNumber(x), base = b === undefined ? 10 : toNumber(b); const e = firstError(n, base); if (e) return e;
  if (n <= 0 || base <= 0) return ERR.NUM; if (base === 1) return ERR.DIV0;
  return norm(Math.log(n) / Math.log(base));
});
def('EXP', 'exp', 'math', 'e à la puissance x.', { min: 1, max: 1 }, ([x]) => { const n = toNumber(x); if (isError(n)) return n; const r = Math.exp(n); return Number.isFinite(r) ? norm(r) : ERR.NUM; });
def('PI', 'pi', 'math', 'Valeur de π.', { min: 0, max: 0 }, () => Math.PI);

/* ------------------------------------------------------------------ conditions et agrégats conditionnels */
// Index exact réutilisable tant que le RangeValue est conservé par le cache de plages.
const exactValueIndexes = new WeakMap();
const exactVectorIndexes = new WeakMap();
function indexKey(value) {
  if (value === null || value === undefined || value === '') return 'blank:';
  if (typeof value === 'number') return `num:${value}`;
  if (typeof value === 'boolean') return `bool:${value}`;
  return `text:${String(value).toLocaleLowerCase()}`;
}
function exactIndex(range) {
  let cached = exactValueIndexes.get(range); if (cached) return cached;
  const map = new Map();
  for (let r = 0; r < range.rowCount; r++) for (let c = 0; c < range.colCount; c++) {
    const key = indexKey(range.rows[r][c]); if (!map.has(key)) map.set(key, []); map.get(key).push([r, c]);
  }
  cached = { map }; exactValueIndexes.set(range, cached); return cached;
}
function exactVectorIndex(range, byRow) {
  let cache = exactVectorIndexes.get(range); if (!cache) { cache = new Map(); exactVectorIndexes.set(range, cache); }
  const direction = byRow ? 'row' : 'column'; if (cache.has(direction)) return cache.get(direction);
  const map = new Map(); const length = byRow ? range.colCount : range.rowCount;
  for (let i = 0; i < length; i++) { const value = byRow ? range.rows[0][i] : range.rows[i][0]; const key = indexKey(value); if (!map.has(key)) map.set(key, []); map.get(key).push(i); }
  cache.set(direction, map); return map;
}
function indexedExactHits(range, criterion, test) {
  if (typeof criterion === 'string' && /^(<=|>=|<>|=|<|>)/.test(criterion)) return null;
  if (typeof criterion === 'string' && /[*?~]/.test(criterion)) return null;
  // L'index ne distingue pas 5 de "5" : les critères numériques ou booléens passent par le test complet.
  if (typeof criterion !== 'string' || criterion.trim() === '' || Number.isFinite(Number(criterion)) || /^(true|false|vrai|faux)$/i.test(criterion)) return null;
  const candidates = exactIndex(range).map.get(indexKey(criterion)) || [];
  return candidates.filter(([r, c]) => test(range.rows[r][c]));
}

function criteriaPairs(args, startIndex) {
  const pairs = [];
  for (let i = startIndex; i < args.length; i += 2) {
    const range = args[i]; if (!isRange(range)) return ERR.VALUE;
    pairs.push({ range, test: makeCriteria(scalar(args[i + 1])) });
  }
  if (pairs.some(p => p.range.rowCount !== pairs[0].range.rowCount || p.range.colCount !== pairs[0].range.colCount)) return ERR.VALUE;
  return pairs;
}
/** Retourne les positions [r,c] qui satisfont tous les critères. */
function matchingCells(pairs) {
  const { rowCount, colCount } = pairs[0].range; const hits = [];
  for (let r = 0; r < rowCount; r++) for (let c = 0; c < colCount; c++) {
    if (pairs.every(p => p.test(p.range.rows[r][c]))) hits.push([r, c]);
  }
  return hits;
}
function valuesAt(valueRange, hits) {
  const out = [];
  for (const [r, c] of hits) {
    const v = valueRange.get(r, c);
    if (isError(v)) return v;
    if (typeof v === 'number') out.push(v);
  }
  return out;
}
def('SUMIF', 'somme_si', 'conditional', 'Somme des cellules qui répondent à un critère.', { min: 2, max: 3, ranges: [0, 2], rawErrors: true }, args => {
  const pairs = criteriaPairs([args[0], args[1]], 0); if (isError(pairs)) return pairs;
  const indexed = indexedExactHits(pairs[0].range, scalar(args[1]), pairs[0].test);
  const hits = indexed ?? matchingCells(pairs);
  const xs = valuesAt(args[2] ? asRange(args[2]) : pairs[0].range, hits); return isError(xs) ? xs : sum(xs);
});
def('SUMIFS', 'somme_si_ens', 'conditional', 'Somme avec plusieurs critères.', { min: 3, ranges: '*', rawErrors: true }, args => {
  if (args.length % 2 === 0 || !isRange(args[0])) return ERR.VALUE;
  const pairs = criteriaPairs(args, 1); if (isError(pairs)) return pairs;
  if (args[0].rowCount !== pairs[0].range.rowCount || args[0].colCount !== pairs[0].range.colCount) return ERR.VALUE;
  const xs = valuesAt(args[0], matchingCells(pairs)); return isError(xs) ? xs : sum(xs);
});
def('COUNTIF', 'compter_si', 'conditional', 'Nombre de cellules qui répondent à un critère.', { min: 2, max: 2, ranges: [0], rawErrors: true }, args => {
  const pairs = criteriaPairs(args, 0); if (isError(pairs)) return pairs;
  const indexed = indexedExactHits(pairs[0].range, scalar(args[1]), pairs[0].test);
  return (indexed ?? matchingCells(pairs)).length;
});
def('COUNTIFS', 'compter_si_ens', 'conditional', 'Nombre de cellules avec plusieurs critères.', { min: 2, ranges: '*', rawErrors: true }, args => {
  if (args.length % 2) return ERR.VALUE;
  const pairs = criteriaPairs(args, 0); return isError(pairs) ? pairs : matchingCells(pairs).length;
});
def('AVERAGEIF', 'moyenne_si', 'conditional', 'Moyenne des cellules qui répondent à un critère.', { min: 2, max: 3, ranges: [0, 2], rawErrors: true }, args => {
  const pairs = criteriaPairs([args[0], args[1]], 0); if (isError(pairs)) return pairs;
  const xs = valuesAt(args[2] ? asRange(args[2]) : pairs[0].range, matchingCells(pairs));
  return isError(xs) ? xs : xs.length ? norm(xs.reduce((a, b) => a + b, 0) / xs.length) : ERR.DIV0;
});
def('AVERAGEIFS', 'moyenne_si_ens', 'conditional', 'Moyenne avec plusieurs critères.', { min: 3, ranges: '*', rawErrors: true }, args => {
  if (args.length % 2 === 0 || !isRange(args[0])) return ERR.VALUE;
  const pairs = criteriaPairs(args, 1); if (isError(pairs)) return pairs;
  const xs = valuesAt(args[0], matchingCells(pairs));
  return isError(xs) ? xs : xs.length ? norm(xs.reduce((a, b) => a + b, 0) / xs.length) : ERR.DIV0;
});
for (const [excel, fr, pick] of [['MAXIFS', 'maximum_si_ens', Math.max], ['MINIFS', 'minimum_si_ens', Math.min]]) {
  def(excel, fr, 'conditional', `${excel === 'MAXIFS' ? 'Maximum' : 'Minimum'} avec critères.`, { min: 3, ranges: '*', rawErrors: true }, args => {
    if (args.length % 2 === 0 || !isRange(args[0])) return ERR.VALUE;
    const pairs = criteriaPairs(args, 1); if (isError(pairs)) return pairs;
    const xs = valuesAt(args[0], matchingCells(pairs)); return isError(xs) ? xs : xs.length ? pick(...xs) : 0;
  });
}
const SUBTOTAL_KINDS = {
  1: xs => (xs.length ? norm(xs.reduce((a, b) => a + b, 0) / xs.length) : ERR.DIV0),
  2: xs => xs.length, 4: xs => (xs.length ? Math.max(...xs) : 0), 5: xs => (xs.length ? Math.min(...xs) : 0),
  6: xs => (xs.length ? norm(xs.reduce((a, b) => a * b, 1)) : 0), 7: xs => (xs.length < 2 ? ERR.DIV0 : norm(Math.sqrt(variance(xs, true)))),
  8: xs => (xs.length < 1 ? ERR.DIV0 : norm(Math.sqrt(variance(xs, false)))), 9: xs => sum(xs),
  10: xs => variance(xs, true), 11: xs => variance(xs, false),
};
def('SUBTOTAL', 'sous_total', 'conditional', 'Sous-total (1-11 ou 101-111) ; ignore les autres SOUS.TOTAL imbriqués.', { min: 2, ranges: '*', rawErrors: true }, ([code, ...refs]) => {
  const k = toNumber(scalar(code)); if (isError(k)) return k;
  const kind = Math.trunc(k), base = kind > 100 ? kind - 100 : kind;
  if (!(base >= 1 && base <= 11) || (kind > 11 && kind < 101) || kind > 111) return ERR.VALUE;
  const ignoreHidden = kind > 100; // 101-111 excluent toute ligne masquée ; 1-11 seulement les lignes filtrées
  if (base === 3) {
    let n = 0;
    for (const a of refs) {
      if (!isRange(a)) { n++; continue; }
      for (let r = 0; r < a.rowCount; r++) { if ((ignoreHidden && a.meta.rowHidden?.[r]) || a.meta.rowFiltered?.[r]) continue; for (let c = 0; c < a.colCount; c++) { if (!a.meta.nested?.[r]?.[c] && a.rows[r][c] !== null && a.rows[r][c] !== undefined) n++; } }
    }
    return n;
  }
  const xs = collectNumbers(refs, { ignoreNested: true, ignoreHidden, filteredOut: true });
  return isError(xs) ? xs : SUBTOTAL_KINDS[base](xs);
});

/* ------------------------------------------------------------------ logique */
const thunkValue = t => scalar(t());
def('IF', 'si', 'logic', 'Test conditionnel.', { min: 2, max: 3, lazy: true }, ([cond, yes, no]) => {
  const c = toBool(thunkValue(cond)); if (isError(c)) return c;
  if (c) return yes ? (thunkValue(yes) ?? 0) : true;
  return no ? (thunkValue(no) ?? 0) : false;
});
def('IFS', 'si_ens', 'logic', 'Premier test vrai parmi plusieurs.', { min: 2, lazy: true }, thunks => {
  if (thunks.length % 2) return ERR.NA;
  for (let i = 0; i < thunks.length; i += 2) {
    const c = toBool(thunkValue(thunks[i])); if (isError(c)) return c;
    if (c) return thunkValue(thunks[i + 1]) ?? 0;
  }
  return ERR.NA;
});
def('SWITCH', 'selon_valeur', 'logic', 'Compare une valeur à une liste.', { min: 3, lazy: true }, thunks => {
  const key = thunkValue(thunks[0]); if (isError(key)) return key;
  const pairs = Math.floor((thunks.length - 1) / 2);
  for (let i = 0; i < pairs; i++) {
    const candidate = thunkValue(thunks[1 + 2 * i]);
    if (!isError(candidate) && compareValues(key, candidate) === 0) return thunkValue(thunks[2 + 2 * i]) ?? 0;
  }
  return thunks.length % 2 === 0 ? thunkValue(thunks.at(-1)) ?? 0 : ERR.NA;
});
def('CHOOSE', 'choisir', 'logic', 'Choisit une valeur par son rang.', { min: 2, lazy: true }, thunks => {
  const i = toNumber(thunkValue(thunks[0])); if (isError(i)) return i;
  const k = Math.trunc(i); if (k < 1 || k >= thunks.length) return ERR.VALUE;
  return thunks[k]();
});
const logicalValues = args => {
  const out = [];
  for (const a of args) {
    if (isRange(a)) { for (const v of a.flat()) { if (isError(v)) return v; if (typeof v === 'boolean') out.push(v); else if (typeof v === 'number') out.push(v !== 0); } }
    else { const b = toBool(a); if (isError(b)) return b; out.push(b); }
  }
  return out.length ? out : ERR.VALUE;
};
def('AND', 'et', 'logic', 'Vrai si tous les arguments sont vrais.', { min: 1, ranges: '*', rawErrors: true }, args => { const v = logicalValues(args); return isError(v) ? v : v.every(Boolean); });
def('OR', 'ou', 'logic', 'Vrai si au moins un argument est vrai.', { min: 1, ranges: '*', rawErrors: true }, args => { const v = logicalValues(args); return isError(v) ? v : v.some(Boolean); });
def('XOR', 'ou_exclusif', 'logic', 'OU exclusif.', { min: 1, ranges: '*', rawErrors: true }, args => { const v = logicalValues(args); return isError(v) ? v : v.filter(Boolean).length % 2 === 1; });
def('NOT', 'non', 'logic', 'Inverse un booléen.', { min: 1, max: 1 }, ([x]) => { const b = toBool(x); return isError(b) ? b : !b; });
def('IFERROR', 'si_erreur', 'logic', 'Valeur de remplacement en cas d’erreur.', { min: 2, max: 2, lazy: true }, ([v, alt]) => { const r = thunkValue(v); return isError(r) ? thunkValue(alt) ?? 0 : r; });
def('IFNA', 'si_nd', 'logic', 'Valeur de remplacement si #N/A.', { min: 2, max: 2, lazy: true }, ([v, alt]) => { const r = thunkValue(v); return isError(r) && r.code === '#N/A' ? thunkValue(alt) ?? 0 : r; });
def('NA', 'nd', 'logic', 'Retourne #N/A.', { min: 0, max: 0 }, () => ERR.NA);
def('ISBLANK', 'est_vide', 'logic', 'Cellule vide ?', { min: 1, max: 1, rawErrors: true }, ([v]) => scalar(v) === null || scalar(v) === undefined);
def('ISNUMBER', 'est_nombre', 'logic', 'Valeur numérique ?', { min: 1, max: 1, rawErrors: true }, ([v]) => typeof scalar(v) === 'number');
def('ISTEXT', 'est_texte', 'logic', 'Valeur textuelle ?', { min: 1, max: 1, rawErrors: true }, ([v]) => typeof scalar(v) === 'string');
def('ISLOGICAL', 'est_logique', 'logic', 'Valeur booléenne ?', { min: 1, max: 1, rawErrors: true }, ([v]) => typeof scalar(v) === 'boolean');
def('ISERROR', 'est_erreur', 'logic', 'Valeur d’erreur ?', { min: 1, max: 1, rawErrors: true }, ([v]) => isError(scalar(v)));
def('ISERR', 'est_err', 'logic', 'Erreur autre que #N/A ?', { min: 1, max: 1, rawErrors: true }, ([v]) => { const x = scalar(v); return isError(x) && x.code !== '#N/A'; });
def('ISNA', 'est_nd', 'logic', 'Valeur #N/A ?', { min: 1, max: 1, rawErrors: true }, ([v]) => { const x = scalar(v); return isError(x) && x.code === '#N/A'; });

/* ------------------------------------------------------------------ texte */
def('CONCATENATE', 'concatener', 'text', 'Assemble des textes.', { min: 1, rawErrors: false }, args => args.map(toText).join(''));
def('CONCAT', 'concat', 'text', 'Assemble des textes et des plages.', { min: 1, ranges: '*' }, args => {
  let out = '';
  for (const a of args) for (const v of isRange(a) ? a.flat() : [a]) { if (isError(v)) return v; out += toText(v); }
  return out;
});
def('TEXTJOIN', 'joindre_texte', 'text', 'Assemble avec séparateur.', { min: 3, ranges: '*' }, ([delim, ignoreEmpty, ...items]) => {
  const d = toText(scalar(delim)); const skip = toBool(scalar(ignoreEmpty)); const e = firstError(d, skip); if (e) return e;
  const parts = [];
  for (const a of items) for (const v of isRange(a) ? a.flat() : [a]) {
    if (isError(v)) return v; const t = toText(v); if (skip && t === '') continue; parts.push(t);
  }
  return parts.join(d);
});
def('LEFT', 'gauche', 'text', 'Premiers caractères.', { min: 1, max: 2 }, ([t, n]) => {
  const k = n === undefined ? 1 : toNumber(n); if (isError(k)) return k; if (k < 0) return ERR.VALUE; return toText(t).slice(0, Math.trunc(k));
});
def('RIGHT', 'droite', 'text', 'Derniers caractères.', { min: 1, max: 2 }, ([t, n]) => {
  const k = n === undefined ? 1 : toNumber(n); if (isError(k)) return k; if (k < 0) return ERR.VALUE;
  const s = toText(t); return Math.trunc(k) === 0 ? '' : s.slice(-Math.trunc(k));
});
def('MID', 'milieu', 'text', 'Caractères à partir d’une position.', { min: 3, max: 3 }, ([t, start, len]) => {
  const a = toNumber(start), b = toNumber(len); const e = firstError(a, b); if (e) return e;
  if (a < 1 || b < 0) return ERR.VALUE; return toText(t).substr(Math.trunc(a) - 1, Math.trunc(b));
});
def('LEN', 'longueur', 'text', 'Nombre de caractères.', { min: 1, max: 1 }, ([t]) => toText(t).length);
def('UPPER', 'majuscule', 'text', 'Met en majuscules.', { min: 1, max: 1 }, ([t]) => toText(t).toUpperCase());
def('LOWER', 'minuscule', 'text', 'Met en minuscules.', { min: 1, max: 1 }, ([t]) => toText(t).toLowerCase());
def('PROPER', 'nom_propre', 'text', 'Majuscule initiale de chaque mot.', { min: 1, max: 1 }, ([t]) =>
  toText(t).toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase()));
def('CHAR', 'car', 'text', 'Caractère du jeu ANSI Windows-1252 (1-255).', { min: 1, max: 1 }, ([n]) => {
  const k = intArg(n); if (isError(k)) return k; if (k < 1 || k > 255) return ERR.VALUE;
  return new TextDecoder('windows-1252').decode(Uint8Array.of(k));
});
def('TRIM', 'supprimer_espaces', 'text', 'Supprime les espaces superflus.', { min: 1, max: 1 }, ([t]) => toText(t).replace(/ +/g, ' ').replace(/^ | $/g, ''));
def('SUBSTITUTE', 'substituer', 'text', 'Remplace un texte (sensible à la casse).', { min: 3, max: 4 }, ([t, oldText, newText, which]) => {
  const s = toText(t), from = toText(oldText), to = toText(newText); const e = firstError(s, from, to); if (e) return e;
  if (from === '') return s;
  if (which === undefined) return s.split(from).join(to);
  const n = toNumber(which); if (isError(n)) return n; if (n < 1) return ERR.VALUE;
  let idx = -1, from_ = 0;
  for (let i = 0; i < n; i++) { idx = s.indexOf(from, from_); if (idx < 0) return s; from_ = idx + from.length; }
  return s.slice(0, idx) + to + s.slice(idx + from.length);
});
def('REPLACE', 'remplacer', 'text', 'Remplace des caractères par position.', { min: 4, max: 4 }, ([t, start, count, newText]) => {
  const s = toText(t), a = toNumber(start), b = toNumber(count), r = toText(newText); const e = firstError(s, a, b, r); if (e) return e;
  if (a < 1 || b < 0) return ERR.VALUE; return s.slice(0, Math.trunc(a) - 1) + r + s.slice(Math.trunc(a) - 1 + Math.trunc(b));
});
function findIn(needle, hay, start, { insensitive, wildcards }) {
  const from = toNumber(start === undefined ? 1 : start); if (isError(from)) return from;
  if (from < 1 || from > hay.length + 1) return ERR.VALUE;
  const h = insensitive ? hay.toLowerCase() : hay, n = insensitive ? needle.toLowerCase() : needle;
  let idx;
  if (wildcards && /[*?~]/.test(n)) {
    let src = '';
    for (let i = 0; i < n.length; i++) { const ch = n[i]; if (ch === '~' && i + 1 < n.length) src += n[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); else if (ch === '*') src += '[\\s\\S]*'; else if (ch === '?') src += '[\\s\\S]'; else src += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    const m = new RegExp(src, 'i').exec(h.slice(Math.trunc(from) - 1)); idx = m ? m.index + Math.trunc(from) - 1 : -1;
  } else idx = h.indexOf(n, Math.trunc(from) - 1);
  return idx < 0 ? ERR.VALUE : idx + 1;
}
def('FIND', 'trouver', 'text', 'Position d’un texte (sensible à la casse).', { min: 2, max: 3 }, ([n, h, s]) => {
  const a = toText(n), b = toText(h); const e = firstError(a, b); return e || findIn(a, b, s, { insensitive: false, wildcards: false });
});
def('SEARCH', 'chercher', 'text', 'Position d’un texte (insensible à la casse, jokers).', { min: 2, max: 3 }, ([n, h, s]) => {
  const a = toText(n), b = toText(h); const e = firstError(a, b); return e || findIn(a, b, s, { insensitive: true, wildcards: true });
});
def('REPT', 'repeter_texte', 'text', 'Répète un texte.', { min: 2, max: 2 }, ([t, n]) => {
  const s = toText(t), k = toNumber(n); const e = firstError(s, k); if (e) return e;
  if (k < 0 || s.length * Math.trunc(k) > 32767) return ERR.VALUE; return s.repeat(Math.trunc(k));
});
def('EXACT', 'identique', 'text', 'Compare deux textes (sensible à la casse).', { min: 2, max: 2 }, ([a, b]) => toText(a) === toText(b));
def('VALUE', 'valeur', 'text', 'Convertit un texte en nombre.', { min: 1, max: 1 }, ([t]) => {
  if (typeof t === 'string') { const d = isoToSerial(t); if (d !== null) return d; }
  return toNumber(t);
});

/* TEXT : sous-ensemble documenté. Tout format non reconnu lève une erreur « non pris en charge ». */
const DATE_FORMAT_TOKEN = /yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|[^A-Za-z]+/gi;
function formatDate(serial, fmt) {
  const d = serialToDate(serial), ymd = serialToYmd(serial);
  const tokens = fmt.match(DATE_FORMAT_TOKEN) ?? [];
  if (tokens.join('') !== fmt) throw new FormulaUnsupportedError('Format de date de TEXT non pris en charge.', { reason: 'text-format' });
  const lower = tokens.map(t => t.toLowerCase());
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const hasAmPm = lower.includes('am/pm');
  let out = '';
  lower.forEach((t, i) => {
    const prev = lower.slice(0, i).reverse().find(x => /^[a-z]/.test(x)), next = lower.slice(i + 1).find(x => /^[a-z]/.test(x));
    const isMinute = (t === 'm' || t === 'mm') && (prev === 'h' || prev === 'hh' || next === 's' || next === 'ss');
    switch (isMinute ? 'min' : t) {
      case 'yyyy': out += pad(ymd.y, 4); break; case 'yy': out += pad(ymd.y % 100); break;
      case 'mm': out += pad(ymd.m); break; case 'm': out += ymd.m; break;
      case 'dd': out += pad(ymd.d); break; case 'd': out += ymd.d; break;
      case 'hh': out += pad(hasAmPm ? (d.getUTCHours() % 12 || 12) : d.getUTCHours()); break;
      case 'h': out += hasAmPm ? (d.getUTCHours() % 12 || 12) : d.getUTCHours(); break;
      case 'min': out += t === 'mm' ? pad(d.getUTCMinutes()) : d.getUTCMinutes(); break;
      case 'ss': out += pad(d.getUTCSeconds()); break; case 's': out += d.getUTCSeconds(); break;
      case 'am/pm': out += d.getUTCHours() < 12 ? 'AM' : 'PM'; break;
      case 'mmm': case 'mmmm': case 'ddd': case 'dddd':
        throw new FormulaUnsupportedError('Les noms de mois et de jours dépendent de la langue d’Excel : format de TEXT non pris en charge.', { reason: 'text-format' });
      default: out += tokens[i];
    }
  });
  return out;
}
function formatNumber(value, fmt) {
  const first = fmt.search(/[0#]/);
  if (first < 0) throw new FormulaUnsupportedError('Format de nombre de TEXT non pris en charge.', { reason: 'text-format' });
  let last = first;
  for (let i = fmt.length - 1; i >= 0; i--) if (/[0#.,]/.test(fmt[i])) { last = i; break; }
  const core = fmt.slice(first, last + 1);
  if (!/^[0#,]*(?:\.[0#]*)?$/.test(core)) throw new FormulaUnsupportedError('Format de nombre de TEXT non pris en charge.', { reason: 'text-format' });
  const unquote = s => s.replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1');
  const prefix = unquote(fmt.slice(0, first)), suffixRaw = fmt.slice(last + 1);
  const percent = (fmt.match(/%/g) ?? []).length;
  const suffix = unquote(suffixRaw);
  const [intPart, decPart = ''] = core.split('.');
  const minInt = (intPart.match(/0/g) ?? []).length, decMax = decPart.length, decMin = (decPart.match(/0/g) ?? []).length;
  const grouping = intPart.includes(',');
  const scaled = value * 100 ** percent;
  const rounded = roundTo(Math.abs(scaled), decMax, 'half');
  let [i, f = ''] = rounded.toFixed(decMax).split('.');
  while (f.length > decMin && f.endsWith('0')) f = f.slice(0, -1);
  i = i.padStart(minInt, '0');
  if (minInt === 0 && /^0+$/.test(i) && f.length) i = '';
  if (grouping) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = scaled < 0 && rounded !== 0 ? '-' : '';
  return `${sign}${prefix}${i}${f ? `.${f}` : ''}${suffix.replace(/%/g, '')}${percent ? '%'.repeat(percent) : ''}`;
}
def('TEXT', 'texte', 'text', 'Formate un nombre ou une date (sous-ensemble : 0, #, séparateurs, %, dates numériques).', { min: 2, max: 2 }, ([v, f]) => {
  const value = scalar(v), fmt = toText(scalar(f)); if (isError(value)) return value; if (isError(fmt)) return fmt;
  if (fmt.includes(';')) throw new FormulaUnsupportedError('Formats TEXT à sections multiples non pris en charge.', { reason: 'text-format' });
  if (typeof value === 'string') { const n = toNumber(value); if (isError(n)) return value; return TEXT_FORMAT(n, fmt); }
  return TEXT_FORMAT(toNumber(value), fmt);
});
function TEXT_FORMAT(n, fmt) {
  if (/[ymdhs]/i.test(fmt.replace(/"[^"]*"/g, '')) && !/[0#]/.test(fmt)) return formatDate(n, fmt);
  return formatNumber(n, fmt);
}

/* ------------------------------------------------------------------ recherche et référence */
const vectorOf = r => (r.rowCount === 1 ? r.rows[0] : r.colCount === 1 ? r.rows.map(row => row[0]) : null);
const isBlankValue = v => v === null || v === undefined;
/**
 * Position (0-based) d'une valeur dans un vecteur, ou -1.
 * mode 0 : exact ; 1 : plus grande valeur <= ; -1 : plus petite valeur >= ; wildcards pour les textes en mode exact.
 */
function locate(vec, key, mode, { wildcards = true, last = false } = {}) {
  const sameKind = v => typeof v === typeof key && !isError(v);
  if (mode === 0) {
    let test;
    if (wildcards && typeof key === 'string' && /[*?~]/.test(key)) { const re = wildcardRegExp(key); test = v => typeof v === 'string' && re.test(v); }
    else test = v => sameKind(v) && compareValues(v, key) === 0;
    const range = vec.map((_, i) => i); if (last) range.reverse();
    for (const i of range) if (!isBlankValue(vec[i]) && test(vec[i])) return i;
    return -1;
  }
  let best = -1;
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i]; if (isBlankValue(v) || !sameKind(v)) continue;
    const c = compareValues(v, key);
    if (mode === 1) { if (c <= 0) { if (best < 0 || compareValues(v, vec[best]) >= 0) best = i; } }
    else if (c >= 0) { if (best < 0 || compareValues(v, vec[best]) <= 0) best = i; }
  }
  return best;
}
def('MATCH', 'equivalent', 'lookup', 'Position d’une valeur dans une plage.', { min: 2, max: 3, ranges: [1], rawErrors: true }, ([key, arr, type]) => {
  const k = scalar(key); if (isError(k)) return k;
  const t = type === undefined ? 1 : toNumber(scalar(type)); if (isError(t)) return t;
  const vec = vectorOf(asRange(arr)); if (!vec) return ERR.NA;
  const i = locate(vec, k, Math.sign(t), { wildcards: t === 0 }); return i < 0 ? ERR.NA : i + 1;
});
def('INDEX', 'index', 'lookup', 'Valeur à l’intersection d’une ligne et d’une colonne.', { min: 2, max: 3, ranges: [0], rawErrors: true }, ([arr, row, col]) => {
  const a = asRange(arr); const rr = intArg(row); const cc = col === undefined ? undefined : intArg(col); const e = firstError(rr, cc); if (e) return e;
  let r = rr, c = cc;
  if (c === undefined) { if (a.rowCount === 1) { c = r; r = 1; } else c = a.colCount === 1 ? 1 : 0; }
  if (r < 0 || c < 0) return ERR.VALUE;
  if (r > a.rowCount || c > a.colCount) return ERR.REF;
  if (r === 0 && c === 0) return a;
  if (r === 0) return new RangeValue(a.rows.map(row2 => [row2[c - 1]]));
  if (c === 0) return new RangeValue([a.rows[r - 1]]);
  return a.rows[r - 1][c - 1] ?? null;
});
function tableLookup(key, table, index, approximate, byRow) {
  const k = scalar(key); if (isError(k)) return k;
  const t = asRange(table); const n = intArg(index); if (isError(n)) return n;
  const approx = approximate === undefined ? true : toBool(scalar(approximate)); if (isError(approx)) return approx;
  const limit = byRow ? t.rowCount : t.colCount;
  if (n < 1) return ERR.VALUE; if (n > limit) return ERR.REF;
  const vec = byRow ? t.rows[0] : t.rows.map(row => row[0]);
  let i = -1;
  if (!approx && typeof k === 'string' && /[*?~]/.test(k)) {
    const test = makeCriteria(k); i = vec.findIndex(v => typeof v === 'string' && test(v));
  } else if (!approx) {
    const candidates = exactVectorIndex(t, byRow).get(indexKey(k)) || [];
    for (const candidateIndex of candidates) {
      const candidate = vec[candidateIndex];
      if (compareValues(candidate, k) === 0) { i = candidateIndex; break; }
    }
  } else i = locate(vec, k, 1);
  if (i < 0) return ERR.NA;
  return (byRow ? t.rows[n - 1][i] : t.rows[i][n - 1]) ?? null;
}
def('VLOOKUP', 'recherche_verticale', 'lookup', 'Recherche verticale dans la première colonne.', { min: 3, max: 4, ranges: [1], rawErrors: true }, ([k, t, i, a]) => tableLookup(k, t, i, a, false));
def('HLOOKUP', 'recherche_horizontale', 'lookup', 'Recherche horizontale dans la première ligne.', { min: 3, max: 4, ranges: [1], rawErrors: true }, ([k, t, i, a]) => tableLookup(k, t, i, a, true));
def('XLOOKUP', 'recherche_x', 'lookup', 'Recherche moderne (mode exact, approché, jokers ; sens de recherche).', { min: 3, max: 6, ranges: [1, 2], rawErrors: true }, ([key, lookupArr, returnArr, ifNotFound, matchMode, searchMode]) => {
  const k = scalar(key); if (isError(k)) return k;
  const look = asRange(lookupArr), ret = asRange(returnArr), vec = vectorOf(look); if (!vec) return ERR.VALUE;
  const mm = matchMode === undefined ? 0 : intArg(matchMode), sm = searchMode === undefined ? 1 : intArg(searchMode); const e = firstError(mm, sm); if (e) return e;
  if (![0, -1, 1, 2].includes(mm) || ![1, -1, 2, -2].includes(sm)) return ERR.VALUE;
  const vertical = look.colCount === 1;
  if ((vertical ? ret.rowCount : ret.colCount) !== vec.length) return ERR.VALUE;
  const mode = mm === -1 ? 1 : mm === 1 ? -1 : 0; // XLOOKUP -1 = exact ou plus petit ; locate(1) = plus grande valeur <=
  const i = locate(vec, k, mode, { wildcards: mm === 2, last: sm < 0 });
  if (i < 0) return ifNotFound === undefined ? ERR.NA : scalar(ifNotFound);
  if (vertical) return ret.colCount === 1 ? (ret.rows[i][0] ?? null) : new RangeValue([ret.rows[i]]);
  return ret.rowCount === 1 ? (ret.rows[0][i] ?? null) : new RangeValue(ret.rows.map(row => [row[i]]));
});
def('ROWS', 'lignes', 'lookup', 'Nombre de lignes.', { min: 1, max: 1, ranges: '*', rawErrors: true }, ([a]) => asRange(a).rowCount);
def('COLUMNS', 'colonnes', 'lookup', 'Nombre de colonnes.', { min: 1, max: 1, ranges: '*', rawErrors: true }, ([a]) => asRange(a).colCount);

/* ------------------------------------------------------------------ dates et heures (système 1900) */
const nowSerial = (ctx, withTime) => {
  const d = ctx.now();
  const utc = withTime ? Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) : Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return dateToSerial(utc);
};
def('TODAY', 'aujourdhui', 'date', 'Date du jour.', { min: 0, max: 0, volatile: true }, (_a, ctx) => nowSerial(ctx, false));
def('NOW', 'maintenant', 'date', 'Date et heure actuelles.', { min: 0, max: 0, volatile: true }, (_a, ctx) => nowSerial(ctx, true));
def('DATE', 'date', 'date', 'Construit une date.', { min: 3, max: 3 }, ([y, m, d]) => {
  const yy = intArg(y), mm = intArg(m), dd = intArg(d); const e = firstError(yy, mm, dd); if (e) return e;
  const year = yy >= 0 && yy < 1900 ? yy + 1900 : yy;
  if (year < 1900 || year > 9999) return ERR.NUM;
  const s = dateToSerial(Date.UTC(year, mm - 1, dd)); return s < 0 ? ERR.NUM : s;
});
const datePart = (name, fr, pick) => def(name, fr, 'date', `${name} d’une date.`, { min: 1, max: 1 }, ([v]) => {
  const s = toSerial(v); if (isError(s)) return s; if (s < 0) return ERR.NUM; return pick(serialToYmd(s));
});
datePart('YEAR', 'annee', d => d.y);
datePart('MONTH', 'mois', d => d.m);
datePart('DAY', 'jour', d => d.d);
def('HOUR', 'heure', 'date', 'Heure d’une valeur de temps.', { min: 1, max: 1 }, ([v]) => { const s = toSerial(v); if (isError(s)) return s; return Math.floor(Math.round((s - Math.floor(s)) * 86400) / 3600) % 24; });
def('MINUTE', 'minute', 'date', 'Minute d’une valeur de temps.', { min: 1, max: 1 }, ([v]) => { const s = toSerial(v); if (isError(s)) return s; return Math.floor(Math.round((s - Math.floor(s)) * 86400) / 60) % 60; });
def('SECOND', 'seconde', 'date', 'Seconde d’une valeur de temps.', { min: 1, max: 1 }, ([v]) => { const s = toSerial(v); if (isError(s)) return s; return Math.round((s - Math.floor(s)) * 86400) % 60; });
def('TIME', 'temps', 'date', 'Construit une heure.', { min: 3, max: 3 }, ([h, m, s]) => {
  const hh = intArg(h), mm = intArg(m), ss = intArg(s); const e = firstError(hh, mm, ss); if (e) return e;
  const total = hh * 3600 + mm * 60 + ss; if (total < 0) return ERR.NUM; return norm((total % 86400) / 86400);
});
def('WEEKDAY', 'jour_semaine', 'date', 'Jour de la semaine.', { min: 1, max: 2 }, ([v, t]) => {
  const s = toSerial(v), type = t === undefined ? 1 : intArg(t); const e = firstError(s, type); if (e) return e; if (s < 0) return ERR.NUM;
  const dow = serialWeekday(s); // 0 = dimanche (série 1 = dimanche, comme Excel)
  if (type === 1) return dow + 1; if (type === 2) return ((dow + 6) % 7) + 1; if (type === 3) return (dow + 6) % 7; return ERR.NUM;
});
function addMonths(serial, months) {
  const d = serialToDate(serial); const y = d.getUTCFullYear(), m = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return { y, m, lastDay, day: Math.min(d.getUTCDate(), lastDay) };
}
def('EDATE', 'date_decalee', 'date', 'Date décalée de n mois.', { min: 2, max: 2 }, ([v, n]) => {
  const s = toSerial(v), k = intArg(n); const e = firstError(s, k); if (e) return e; if (s < 0) return ERR.NUM;
  const { y, m, day } = addMonths(Math.floor(s), k); return dateToSerial(Date.UTC(y, m, day));
});
def('EOMONTH', 'fin_mois', 'date', 'Dernier jour du mois, décalé de n mois.', { min: 2, max: 2 }, ([v, n]) => {
  const s = toSerial(v), k = intArg(n); const e = firstError(s, k); if (e) return e; if (s < 0) return ERR.NUM;
  const { y, m, lastDay } = addMonths(Math.floor(s), k); return dateToSerial(Date.UTC(y, m, lastDay));
});
def('DAYS', 'jours', 'date', 'Nombre de jours entre deux dates.', { min: 2, max: 2 }, ([end, start]) => {
  const a = toSerial(end), b = toSerial(start); const e = firstError(a, b); return e || Math.trunc(a) - Math.trunc(b);
});
def('DATEVALUE', 'valeur_date', 'date', 'Convertit un texte ISO (AAAA-MM-JJ) en date.', { min: 1, max: 1 }, ([t]) => { const s = isoToSerial(toText(t)); return s === null ? ERR.VALUE : Math.floor(s); });

/* ------------------------------------------------------------------ API publique du registre */
/** Fonctions Excel connues mais volontairement non exécutables : toujours signalées, jamais devinées. */
export const KNOWN_UNSUPPORTED = new Map([
  ['FILTER', 'tableaux dynamiques (déversement)'], ['SORT', 'tableaux dynamiques (déversement)'], ['SORTBY', 'tableaux dynamiques (déversement)'],
  ['UNIQUE', 'tableaux dynamiques (déversement)'], ['SEQUENCE', 'tableaux dynamiques (déversement)'], ['TEXTSPLIT', 'tableaux dynamiques (déversement)'],
  ['LET', 'noms locaux de formule'], ['LAMBDA', 'fonctions anonymes'], ['MAP', 'fonctions anonymes'], ['REDUCE', 'fonctions anonymes'],
  ['INDIRECT', 'référence construite dynamiquement (dépendances non analysables)'], ['OFFSET', 'référence construite dynamiquement (dépendances non analysables)'],
  ['RAND', 'résultat non déterministe'], ['RANDBETWEEN', 'résultat non déterministe'], ['XMATCH', 'non encore implémentée'],
  ['ROW', 'dépend de la position de la cellule'], ['COLUMN', 'dépend de la position de la cellule'], ['CELL', 'dépend du contexte Excel'],
  ['HYPERLINK', 'effet de bord'], ['WEBSERVICE', 'accès réseau'], ['DATEDIF', 'non encore implémentée'], ['LOOKUP', 'non encore implémentée'],
]);

export const getFunction = name => FUNCTIONS.get(String(name).toUpperCase());
export const isExecutableFunction = name => FUNCTIONS.has(String(name).toUpperCase());
export const frenchName = name => FUNCTIONS.get(String(name).toUpperCase())?.fr ?? null;
/** Noms Excel des fonctions exécutables, triés. */
export const executableFunctionNames = () => [...FUNCTIONS.keys()].sort();
/** Catalogue sérialisable (sans implémentation) pour le Studio, la documentation et les tests. */
export function functionCatalog() {
  return [...FUNCTIONS.values()].map(({ impl, ranges, ...meta }) => meta).sort((a, b) => a.excel.localeCompare(b.excel));
}
export { FormulaError };
