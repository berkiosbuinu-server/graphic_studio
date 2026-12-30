/**
 * Analyseur syntaxique des formules Excel (sans eval ni Function).
 * Produit un AST ; lève FormulaSyntaxError si la formule est invalide.
 *
 * Priorités (de la plus faible à la plus forte), comme Excel :
 *   comparaison  <  &  <  + -  <  * /  <  ^  <  moins/plus unaire  <  %
 * Conséquence connue : -2^2 vaut 4 dans Excel.
 */
import { FormulaSyntaxError, errorFromCode } from './formula-values.mjs';

export const MAX_COL = 16384; // XFD
export const MAX_ROW = 1048576;

export function colNumber(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n;
}
export function colLetters(n) {
  let s = '';
  while (n > 0) { const x = (n - 1) % 26; s = String.fromCharCode(65 + x) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
const CELL_RE = /^\$?([A-Za-z]{1,3})\$?(\d+)$/;
export function parseCellAddress(text) {
  const m = CELL_RE.exec(text);
  if (!m) return null;
  const col = colNumber(m[1]), row = Number(m[2]);
  if (col < 1 || col > MAX_COL || row < 1 || row > MAX_ROW) return null;
  return { col, row };
}

/* ------------------------------------------------------------------ analyse lexicale */
const ERROR_LITERAL = /^#(?:N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!)/i;
const NUMBER = /^(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/;
const IDENT = /^[A-Za-z_\\][A-Za-z0-9_.]*/;
const CELL_TOKEN = /^\$?[A-Za-z]{1,3}\$?\d+(?![A-Za-z0-9_.(])/;
const COL_RANGE = /^\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![A-Za-z0-9_.(])/;
const ROW_RANGE = /^\$?\d+:\$?\d+(?![A-Za-z0-9_.])/;

function tokenize(src) {
  const out = [];
  let i = 0;
  const rest = () => src.slice(i);
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    let m;
    if (ch === '"') {
      let j = i + 1, text = '';
      for (;;) {
        if (j >= src.length) throw new FormulaSyntaxError('Chaîne de texte non terminée.');
        if (src[j] === '"') { if (src[j + 1] === '"') { text += '"'; j += 2; continue; } break; }
        text += src[j++];
      }
      out.push({ t: 'str', v: text }); i = j + 1; continue;
    }
    if (ch === '#' && (m = ERROR_LITERAL.exec(rest()))) { out.push({ t: 'err', v: m[0].toUpperCase() }); i += m[0].length; continue; }
    // Préfixe de feuille : 'Nom feuille'! ou Nom! ; classeur externe : [1]Feuil1! ou '[1]Nom feuille'! ou 'C:\\dir\\[Livre.xlsx]Feuil1'!
    // (les crochets sont interdits dans un nom de feuille Excel : ils désignent donc toujours un classeur).
    let sheet = null, book = null;
    if (ch === "'") {
      let j = i + 1, name = '';
      for (;;) {
        if (j >= src.length) throw new FormulaSyntaxError('Nom de feuille non terminé.');
        if (src[j] === "'") { if (src[j + 1] === "'") { name += "'"; j += 2; continue; } break; }
        name += src[j++];
      }
      if (src[j + 1] !== '!') throw new FormulaSyntaxError('Nom de feuille entre apostrophes sans « ! ».');
      const external = /^(.*)\[([^\]]+)\](.*)$/.exec(name);
      if (external) { book = external[2]; sheet = external[3]; if (!sheet) throw new FormulaSyntaxError('Référence externe sans nom de feuille.'); } else sheet = name;
      i = j + 2;
    } else if ((m = /^\[([^\]]+)\]([A-Za-z_À-￿][A-Za-z0-9_.À-￿]*)!/.exec(rest()))) {
      book = m[1]; sheet = m[2]; i += m[0].length;
    } else if ((m = /^\[([^\]]+)\]!/.exec(rest()))) {
      // Nom défini d'un classeur externe : [1]!Nom (non exécutable, signalé à l'évaluation).
      const id = IDENT.exec(src.slice(i + m[0].length));
      if (!id) throw new FormulaSyntaxError('Nom défini externe attendu après « ! ».');
      out.push({ t: 'name', v: id[0], book: m[1] === '0' ? null : m[1] }); i += m[0].length + id[0].length; continue;
    } else if ((m = /^([A-Za-z_À-￿][A-Za-z0-9_.À-￿]*)!/.exec(rest()))) {
      sheet = m[1]; i += m[0].length;
    }
    if (book === '0') book = null; // [0] désigne le classeur courant
    const at = rest();
    if (sheet !== null || /^[$A-Za-z0-9_\\.]/.test(at)) {
      if ((m = COL_RANGE.exec(at))) {
        const [a, b] = m[0].split(':').map(s => s.replace('$', ''));
        out.push({ t: 'ref', sheet, book, kind: 'col', c1: colNumber(a), c2: colNumber(b) }); i += m[0].length; continue;
      }
      if ((m = ROW_RANGE.exec(at))) {
        const [a, b] = m[0].split(':').map(s => Number(s.replace('$', '')));
        out.push({ t: 'ref', sheet, book, kind: 'row', r1: a, r2: b }); i += m[0].length; continue;
      }
      if ((m = CELL_TOKEN.exec(at)) && parseCellAddress(m[0])) {
        const { col, row } = parseCellAddress(m[0]);
        out.push({ t: 'cell', sheet, book, col, row }); i += m[0].length; continue;
      }
    }
    if (sheet !== null) throw new FormulaSyntaxError('Référence de feuille invalide.');
    if ((m = NUMBER.exec(at))) { out.push({ t: 'num', v: Number(m[0]) }); i += m[0].length; continue; }
    if ((m = IDENT.exec(at))) {
      const after = src.slice(i + m[0].length).trimStart();
      out.push(after[0] === '(' ? { t: 'fn', v: m[0] } : { t: 'name', v: m[0] });
      i += m[0].length; continue;
    }
    const two = src.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>') { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/^&=<>(),;:%{}'.includes(ch)) { out.push({ t: 'op', v: ch }); i++; continue; }
    throw new FormulaSyntaxError(`Caractère inattendu « ${ch} ».`);
  }
  return out;
}

/* ------------------------------------------------------------------ analyse syntaxique */
export function parseFormula(formula) {
  const src = String(formula).trim().replace(/^=/, '');
  if (!src.trim()) throw new FormulaSyntaxError('Formule vide.');
  const tokens = tokenize(src);
  let p = 0;
  const peek = () => tokens[p];
  const isOp = v => tokens[p]?.t === 'op' && tokens[p].v === v;
  const expectOp = v => { if (!isOp(v)) throw new FormulaSyntaxError(`« ${v} » attendu.`); p++; };

  function comparison() {
    let l = concat();
    while (peek()?.t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(peek().v)) { const op = tokens[p++].v; l = { t: 'bin', op, l, r: concat() }; }
    return l;
  }
  function concat() {
    let l = additive();
    while (isOp('&')) { p++; l = { t: 'bin', op: '&', l, r: additive() }; }
    return l;
  }
  function additive() {
    let l = multiplicative();
    while (isOp('+') || isOp('-')) { const op = tokens[p++].v; l = { t: 'bin', op, l, r: multiplicative() }; }
    return l;
  }
  function multiplicative() {
    let l = power();
    while (isOp('*') || isOp('/')) { const op = tokens[p++].v; l = { t: 'bin', op, l, r: power() }; }
    return l;
  }
  function power() {
    let l = unary();
    while (isOp('^')) { p++; l = { t: 'bin', op: '^', l, r: unary() }; }
    return l;
  }
  function unary() {
    if (isOp('-') || isOp('+')) { const op = tokens[p++].v; return { t: 'un', op, x: unary() }; }
    return postfix();
  }
  function postfix() {
    let x = primary();
    while (isOp('%')) { p++; x = { t: 'pct', x }; }
    return x;
  }
  function primary() {
    const tok = tokens[p];
    if (!tok) throw new FormulaSyntaxError('Expression incomplète.');
    p++;
    switch (tok.t) {
      case 'num': return { t: 'num', v: tok.v };
      case 'str': return { t: 'str', v: tok.v };
      case 'err': return { t: 'err', v: errorFromCode(tok.v) };
      case 'ref': return tok;
      case 'cell': {
        if (isOp(':') && tokens[p + 1]?.t === 'cell') {
          p++; const b = tokens[p++];
          return { t: 'ref', sheet: tok.sheet, book: tok.book ?? null, kind: 'range', c1: Math.min(tok.col, b.col), c2: Math.max(tok.col, b.col), r1: Math.min(tok.row, b.row), r2: Math.max(tok.row, b.row) };
        }
        return { t: 'ref', sheet: tok.sheet, book: tok.book ?? null, kind: 'cell', c1: tok.col, c2: tok.col, r1: tok.row, r2: tok.row };
      }
      case 'name': {
        if (tok.book == null && /^TRUE$/i.test(tok.v)) return { t: 'bool', v: true };
        if (tok.book == null && /^FALSE$/i.test(tok.v)) return { t: 'bool', v: false };
        return { t: 'name', name: tok.v, book: tok.book ?? null };
      }
      case 'fn': {
        expectOp('(');
        const args = [];
        if (isOp(')')) { p++; return { t: 'call', name: tok.v.toUpperCase(), args }; }
        for (;;) {
          if (isOp(',') || isOp(';') || isOp(')')) args.push({ t: 'empty' }); else args.push(comparison());
          if (isOp(',') || isOp(';')) { p++; continue; }
          expectOp(')'); break;
        }
        return { t: 'call', name: tok.v.toUpperCase(), args };
      }
      case 'op': {
        if (tok.v === '(') { const e = comparison(); expectOp(')'); return { t: 'paren', x: e }; }
        if (tok.v === '{') {
          const rows = [[]];
          for (;;) {
            rows.at(-1).push(comparison());
            if (isOp(',')) { p++; continue; }
            if (isOp(';')) { p++; rows.push([]); continue; }
            expectOp('}'); break;
          }
          const width = rows[0].length;
          if (rows.some(r => r.length !== width)) throw new FormulaSyntaxError('Constante matricielle irrégulière.');
          return { t: 'array', rows };
        }
        throw new FormulaSyntaxError(`Opérateur inattendu « ${tok.v} ».`);
      }
      default: throw new FormulaSyntaxError('Expression invalide.');
    }
  }

  const ast = comparison();
  if (p < tokens.length) throw new FormulaSyntaxError(`Expression non entièrement comprise près de « ${tokens[p].v ?? tokens[p].t} ».`);
  return ast;
}

/** Parcourt l'AST (utile pour lister fonctions et références). */
export function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  switch (node.t) {
    case 'call': node.args.forEach(a => walk(a, visit)); break;
    case 'bin': walk(node.l, visit); walk(node.r, visit); break;
    case 'un': case 'pct': case 'paren': walk(node.x, visit); break;
    case 'array': node.rows.forEach(r => r.forEach(c => walk(c, visit))); break;
    default: break;
  }
}
export function collectFunctionNames(ast) {
  const names = new Set();
  walk(ast, n => { if (n.t === 'call') names.add(n.name); });
  return [...names];
}
