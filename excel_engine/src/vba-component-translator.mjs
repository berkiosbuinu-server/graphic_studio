/**
 * Traducteur VBA → code de composant BERKIOS CODE (v0.7.245).
 *
 * Contrairement à `vba-translator.mjs` (candidat « procédural » pour le compilateur), ce module produit du code que le Studio et
 * l'interpréteur Dart exécutent déjà : fonctions (`fonction macro_x`), `si "$a" = valeur alors macro_y`, `message.erreur …`, et les
 * commandes « Classeur Excel » (cellule-*, table-*, feuille-*, application-*). Le VBA n'est jamais exécuté.
 *
 * Principes :
 *  - un `If … Else … End If` devient une condition simple suivie de fonctions auxiliaires (le langage n'a que « si … alors <commande> ») ;
 *  - un `Exit Sub` imbriqué passe par une variable drapeau `$sortie_<macro>` testée après chaque appel auxiliaire ;
 *  - les variables objet (`ListObject`, `ListRow`, `Range`) sont résolues à la traduction (tableau) ou portent une adresse / un identifiant de ligne ;
 *  - toute instruction non reconnue est conservée en commentaire `# VBA non traduit` ET signalée (diagnostic « error ») : jamais devinée.
 */

// ───────────────────────── Découpage en lignes logiques ─────────────────────────
function stripComment(line) {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inStr = !inStr;
    else if (ch === "'" && !inStr) return line.slice(0, i);
  }
  return line;
}
function logicalLines(source) {
  const raw = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  const out = []; let buffer = null, start = 0;
  raw.forEach((line, i) => {
    let text = stripComment(line).replace(/\s+$/, '');
    if (buffer !== null) { buffer += ' ' + text.trim(); } else { buffer = text.trim(); start = i + 1; }
    if (/\s_$/.test(buffer)) { buffer = buffer.slice(0, -1).trimEnd(); return; }
    if (buffer) out.push({ text: buffer, line: start });
    buffer = null;
  });
  return out;
}

// ───────────────────────── Expressions VBA ─────────────────────────
function tokenize(src) {
  const t = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let s = ''; i++; while (i < src.length) { if (src[i] === '"') { if (src[i + 1] === '"') { s += '"'; i += 2; continue; } break; } s += src[i++]; } i++; t.push({ k: 'str', v: s }); continue; }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] || ''))) { let n = ''; while (i < src.length && /[\d.]/.test(src[i])) n += src[i++]; t.push({ k: 'num', v: Number(n) }); continue; }
    if (/[\p{L}_]/u.test(ch)) { let id = ''; while (i < src.length && /[\p{L}\p{N}_]/u.test(src[i])) id += src[i++]; t.push({ k: 'id', v: id }); continue; }
    if (ch === ':' && src[i + 1] === '=') { t.push({ k: 'op', v: ':=' }); i += 2; continue; }
    if ((ch === '<' || ch === '>') && (src[i + 1] === '=' || (ch === '<' && src[i + 1] === '>'))) { t.push({ k: 'op', v: ch + src[i + 1] }); i += 2; continue; }
    if (ch === '[') { let s = ''; i++; while (i < src.length && src[i] !== ']') s += src[i++]; i++; t.push({ k: 'id', v: '[' + s + ']' }); continue; }
    t.push({ k: 'op', v: ch }); i++;
  }
  return t;
}
const KW = (tok, w) => tok && tok.k === 'id' && tok.v.toLowerCase() === w;
class Parser {
  constructor(src) { this.t = tokenize(src); this.i = 0; }
  peek() { return this.t[this.i]; }
  next() { return this.t[this.i++]; }
  eof() { return this.i >= this.t.length; }
  isOp(v) { const p = this.peek(); return p && p.k === 'op' && p.v === v; }
  or() { let l = this.and(); while (KW(this.peek(), 'or')) { this.next(); l = { t: 'bin', op: 'or', l, r: this.and() }; } return l; }
  and() { let l = this.not(); while (KW(this.peek(), 'and')) { this.next(); l = { t: 'bin', op: 'and', l, r: this.not() }; } return l; }
  not() { if (KW(this.peek(), 'not')) { this.next(); return { t: 'not', e: this.not() }; } return this.cmp(); }
  cmp() {
    let l = this.concat();
    for (;;) {
      const p = this.peek();
      if (KW(p, 'is')) { this.next(); let neg = false; if (KW(this.peek(), 'not')) { this.next(); neg = true; } const r = this.concat(); l = { t: 'is', l, r, neg }; continue; }
      if (p && p.k === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(p.v)) { this.next(); l = { t: 'bin', op: p.v, l, r: this.concat() }; continue; }
      return l;
    }
  }
  concat() { let l = this.add(); while (this.isOp('&')) { this.next(); l = { t: 'cat', l, r: this.add() }; } return l; }
  add() { let l = this.mul(); while (this.isOp('+') || this.isOp('-')) { const op = this.next().v; l = { t: 'bin', op, l, r: this.mul() }; } return l; }
  mul() { let l = this.unary(); while (this.isOp('*') || this.isOp('/') || KW(this.peek(), 'mod')) { const op = this.next().v.toLowerCase(); l = { t: 'bin', op, l, r: this.unary() }; } return l; }
  unary() { if (this.isOp('-')) { this.next(); return { t: 'bin', op: '-', l: { t: 'num', v: 0 }, r: this.unary() }; } return this.postfix(); }
  primary() {
    const p = this.next();
    if (!p) throw new Error('Expression incomplète.');
    if (p.k === 'str') return { t: 'str', v: p.v };
    if (p.k === 'num') return { t: 'num', v: p.v };
    if (p.k === 'id') return { t: 'id', v: p.v };
    if (p.k === 'op' && p.v === '(') { const e = this.or(); if (!this.isOp(')')) throw new Error('Parenthèse fermante attendue.'); this.next(); return { t: 'paren', e }; }
    if (p.k === 'op' && p.v === '.') return { t: 'id', v: 'With' }; // « .Prop » dans With : non pris en charge, signalé plus loin
    throw new Error(`Élément inattendu « ${p.v} ».`);
  }
  args(close) {
    const list = [];
    if (this.isOp(close)) { this.next(); return list; }
    for (;;) {
      if (this.isOp(',')) { this.next(); list.push(null); continue; }
      const a = this.peek(), b = this.t[this.i + 1];
      if (a && a.k === 'id' && b && b.k === 'op' && b.v === ':=') { this.i += 2; list.push({ named: a.v.toLowerCase(), e: this.or() }); } else list.push(this.or());
      if (this.isOp(',')) { this.next(); continue; }
      if (this.isOp(close)) { this.next(); return list; }
      throw new Error('« , » ou « ) » attendu.');
    }
  }
  postfix() {
    let e = this.primary();
    for (;;) {
      if (this.isOp('.')) { this.next(); const n = this.next(); if (!n || n.k !== 'id') throw new Error('Nom de membre attendu après « . ».'); e = { t: 'member', o: e, n: n.v }; continue; }
      if (this.isOp('(') && (e.t === 'id' || e.t === 'member' || e.t === 'call')) { this.next(); e = { t: 'call', f: e, a: this.args(')') }; continue; }
      return e;
    }
  }
}
const parseExpr = src => { const p = new Parser(src); const e = p.or(); if (!p.eof()) throw new Error(`Texte inattendu « ${p.peek().v} ».`); return e; };
/** Découpe « a, b, c:=d » au niveau 0 (hors parenthèses / chaînes). */
function splitTop(src) {
  const parts = []; let depth = 0, inStr = false, cur = '';
  for (const ch of src) {
    if (ch === '"') inStr = !inStr;
    if (!inStr) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; } }
    cur += ch;
  }
  parts.push(cur); return parts.map(s => s.trim());
}

// ───────────────────────── Génération ─────────────────────────
const q = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
const NEG = { '=': '!=', '!=': '=', '<': '>=', '>=': '<', '>': '<=', '<=': '>' };
const VBA_OP = { '=': '=', '<>': '!=', '<': '<', '>': '>', '<=': '<=', '>=': '>=' };
const lc = s => String(s).toLowerCase();
export const macroFunctionName = name => `macro_${lc(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`;

export const CONSTANTS = { true: 'true', false: 'false', vbcrlf: '\n', vbnewline: '\n', vbtab: '\t', xlwhole: 'whole', xlascending: 'croissant', xldescending: 'decroissant', xlyes: 'yes', xltypepdf: 'pdf',
  xlsheetvisible: 'visible', xlsheethidden: 'masquee', xlsheetveryhidden: 'tres-masquee', vbinformation: 'info', vbcritical: 'erreur', vbexclamation: 'avertir', vbquestion: 'info', vbokonly: 'modal' };

/**
 * @param {string} source module VBA
 * @param {object} ctx { moduleName, kind: 'standard'|'document'|'form', formName, sheetName(name)→nom d'interface, sheetInterface(name)→id de la page de la feuille (ajoute « aller »), formTarget(name)→id interface,
 *                       tables:Set<string> (noms de tableaux, minuscules), controls:Map<minuscule→nom du composant> (UserForm) }
 */
export function translateVbaModule(source, ctx = {}) {
  const lines = logicalLines(source);
  const procedures = [];
  const moduleDiagnostics = [];
  // Noms de contrôles : clé exacte en minuscules, ou sans « _ » (le Studio génère command_button1 pour CommandButton1).
  const ctrlMap = ctx.controls || new Map();
  const ctrl = { has: n => ctrlMap.has(n) || ctrlMap.has(n.replace(/_/g, '')), get: n => ctrlMap.get(n) ?? ctrlMap.get(n.replace(/_/g, '')) };
  const tables = ctx.tables || new Set();
  let current = null;

  const diag = (sev, code, message, line, src) => { (current?.diagnostics || moduleDiagnostics).push({ severity: sev, code, message, line, source: src }); };

  // 1) repérage des procédures
  for (let n = 0; n < lines.length; n++) {
    const m = /^(?:(Public|Private|Friend)\s+)?(?:Static\s+)?(Sub|Function)\s+([\p{L}_][\p{L}\p{N}_]*)\s*(?:\(([^)]*)\))?(?:\s+As\s+\w+)?$/iu.exec(lines[n].text);
    if (!m) continue;
    let end = n + 1; while (end < lines.length && !new RegExp(`^End\\s+${m[2]}$`, 'i').test(lines[end].text)) end++;
    procedures.push({ name: m[3], kind: lc(m[2]), params: (m[4] || '').split(',').map(s => s.trim()).filter(Boolean).map(s => s.replace(/^(ByVal|ByRef|Optional)\s+/i, '').split(/\s+/)[0]), line: lines[n].line, body: lines.slice(n + 1, end), helpers: [], diagnostics: [], complete: true });
    n = end;
  }

  const eventOf = proc => {
    const n = lc(proc.name);
    if (ctx.kind === 'document' && n === 'workbook_open') return { scope: 'interface', event: 'load', target: 'main' };
    if (ctx.kind === 'document' && n === 'workbook_beforeclose') return { scope: 'interface', event: 'close', target: 'main' };
    if (ctx.kind === 'form' && n === 'userform_initialize') return { scope: 'interface', event: 'load', target: 'form' };
    if (ctx.kind === 'form' && n === 'userform_queryclose') return { scope: 'interface', event: 'close', target: 'form' };
    const m = /^([\p{L}\p{N}_]+)_(click|change|dblclick|enter|exit)$/iu.exec(proc.name);
    if (m && ctx.kind === 'form' && ctrl.has(lc(m[1]))) return { scope: 'component', event: { click: 'click', change: 'change' }[lc(m[2])] || null, control: ctrl.get(lc(m[1])), vbaEvent: m[2] };
    return null;
  };

  for (const proc of procedures) {
    current = proc;
    const fn = macroFunctionName(proc.name);
    proc.fnName = fn; proc.event = eventOf(proc);
    const vars = new Map();        // nom minuscule → { type, alias? }
    const locals = new Set();
    let temp = 0, helperCount = 0, usesExit = false, exitCount = 0;
    const exitVar = `$sortie_${fn}`;
    const tmp = () => { const v = `$t${++temp}_${fn}`; locals.add(v); return v; };
    // paramètres d'événement : QueryClose(Cancel, CloseMode) → $modefermeture
    const paramMap = new Map();
    if (proc.event?.event === 'close' && lc(proc.name) === 'userform_queryclose') { if (proc.params[1]) paramMap.set(lc(proc.params[1]), '$modefermeture'); if (proc.params[0]) paramMap.set(lc(proc.params[0]), '$annulerfermeture'); }
    if (proc.event?.event === 'close' && lc(proc.name) === 'workbook_beforeclose' && proc.params[0]) paramMap.set(lc(proc.params[0]), '$annulerfermeture');

    const fail = (stmt, why) => { proc.complete = false; diag('error', 'VBA_NOT_TRANSLATED', why || 'Instruction VBA sans équivalent BERKIOS.', stmt.line, stmt.text); return [`# VBA non traduit (ligne ${stmt.line}) : ${stmt.text.replace(/\s+/g, ' ')}`]; };

    // ── évaluation d'une expression en valeur BERKIOS ──
    class Unsupported extends Error {}
    const bad = m => { throw new Unsupported(m); };
    const strArg = e => { if (e.t === 'str') return e.v; if (e.t === 'paren') return strArg(e.e); bad('Argument texte littéral attendu.'); };
    const isId = (e, name) => e.t === 'id' && lc(e.v) === name;

    // renvoie { pre: [lignes], ref: jeton BERKIOS, kind?: 'range'|'text'|'num' }
    const ev = (e, pre) => {
      switch (e.t) {
        case 'paren': return ev(e.e, pre);
        case 'str': return { ref: q(e.v), lit: e.v };
        case 'num': return { ref: String(e.v), lit: String(e.v), num: true };
        case 'id': {
          const n = lc(e.v);
          if (paramMap.has(n)) return { ref: paramMap.get(n) };
          if (vars.has(n)) { const v = vars.get(n); if (v.table) return { table: v.table }; return { ref: `$${n}`, type: v.type }; }
          if (ctrl.has(n)) return { ref: ctrl.get(n) };
          if (n === 'date') { const t = tmp(); pre.push(`aujourdhui ${q(t)}`); return { ref: t }; }
          if (Object.hasOwn(CONSTANTS, n)) return { ref: q(CONSTANTS[n]), lit: CONSTANTS[n], constant: true };
          bad(`Identifiant « ${e.v} » inconnu (variable non déclarée ou objet non pris en charge).`);
        }
        case 'cat': { const parts = []; const flat = x => (x.t === 'cat' ? [...flat(x.l), ...flat(x.r)] : [x]); for (const x of flat(e)) parts.push(ev(x, pre).ref); const t = tmp(); pre.push(`concatener ${q(t)} ${parts.map(p => p.startsWith('$') ? q(p) : p).join(' ')}`); return { ref: t }; }
        case 'bin': {
          if (['+', '-', '*', '/', 'mod'].includes(e.op)) {
            const side = x => { const r = ev(x, pre); return r.ref.startsWith('$') ? `{${r.ref}}` : r.lit !== undefined ? r.lit : `{${r.ref}}`; };
            const t = tmp(); pre.push(`evaluer ${q(`${side(e.l)} ${e.op === 'mod' ? '%' : e.op} ${side(e.r)}`)} ${q(t)}`); return { ref: t, num: true };
          }
          bad('Comparaison utilisée comme valeur : non prise en charge.');
        }
        case 'member': case 'call': return evObject(e, pre);
        default: bad('Expression non prise en charge.');
      }
    };
    const cellRef = (sheet, cell) => (sheet ? `${sheet}!${cell}` : cell);
    // Sheets("X") / Worksheets("X") / ActiveSheet / ThisWorkbook.Sheets("X")
    const sheetOf = e => {
      if (isId(e, 'activesheet')) return { name: null };
      if (e.t === 'member' && lc(e.n) === 'sheets' || e.t === 'member' && lc(e.n) === 'worksheets') return sheetOf(e.o);
      if (e.t === 'call' && e.f.t === 'id' && ['sheets', 'worksheets'].includes(lc(e.f.v))) return { name: strArg(e.a[0]) };
      if (e.t === 'call' && e.f.t === 'member' && ['sheets', 'worksheets'].includes(lc(e.f.n))) return { name: strArg(e.a[0]) };
      return undefined;
    };
    const tableOfObj = e => {   // ListObjects("X"), Tableau (alias), Range("X") dont X est un tableau
      if (e.t === 'id' && vars.get(lc(e.v))?.table) return vars.get(lc(e.v)).table;
      if (e.t === 'call' && e.f.t === 'member' && lc(e.f.n) === 'listobjects') return strArg(e.a[0]);
      if (e.t === 'call' && e.f.t === 'id' && lc(e.f.v) === 'range' && e.a[0]) { const n = strArg(e.a[0]); if (tables.has(lc(n))) return n; }
      return undefined;
    };
    // Range("VENTE[NUMERO]") → { table, column }
    const structured = e => { if (e.t === 'call' && e.f.t === 'id' && lc(e.f.v) === 'range' && e.a[0] && e.a[0].t === 'str') { const m = /^([^[\]]+)\[([^\]]+)\]$/.exec(e.a[0].v); if (m) return { table: m[1], column: m[2] }; } return undefined; };
    // adresse d'une plage / cellule en valeur BERKIOS (littéral « G7 » ou variable)
    const rangeRef = (e, pre) => {
      if (e.t === 'call' && e.f.t === 'id' && lc(e.f.v) === 'range') return { text: strArg(e.a[0]), sheet: null };
      if (e.t === 'call' && e.f.t === 'member' && lc(e.f.n) === 'range') { const s = sheetOf(e.f.o); if (s) return { text: strArg(e.a[0]), sheet: s.name }; }
      if (e.t === 'call' && e.f.t === 'id' && lc(e.f.v) === 'cells') { const r = e.a.map(a => (a && a.t === 'num' ? a.v : bad('Cells(ligne, colonne) : nombres littéraux attendus.'))); const L = n => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; }; return { text: `${L(r[1])}${r[0]}`, sheet: null }; }
      if (e.t === 'call' && e.f.t === 'member' && lc(e.f.n) === 'cells') { const s = sheetOf(e.f.o); if (s) { const r = e.a.map(a => a.v); const L = n => { let t = ''; while (n > 0) { t = String.fromCharCode(65 + ((n - 1) % 26)) + t; n = Math.floor((n - 1) / 26); } return t; }; return { text: `${L(r[1])}${r[0]}`, sheet: s.name }; } }
      if (e.t === 'id' && vars.get(lc(e.v))?.type === 'range') return { variable: `$${lc(e.v)}` };
      if (e.t === 'member' && lc(e.n) === 'value') return rangeRef(e.o, pre);
      if (e.t === 'call' && e.f.t === 'member' && lc(e.f.n) === 'offset') {
        const base = rangeRef(e.f.o, pre); if (!base) return undefined;
        const off = e.a.map(a => (a && a.t === 'num' ? a.v : 0));
        const t = tmp(); pre.push(`cellule-decaler ${base.variable ? q(base.variable) : q(cellRef(base.sheet, base.text))} ${off[0] ?? 0} ${off[1] ?? 0} ${q(t)}`);
        return { variable: t };
      }
      return undefined;
    };
    const refToken = r => (r.variable ? q(r.variable) : q(cellRef(r.sheet, r.text)));
    // valeur d'objet : Range(...).Value, Trim(x), UCase(x), WorksheetFunction.X(...), InputBox, Find…
    const evObject = (e, pre) => {
      // x.Value / x.Text
      if (e.t === 'member' && ['value', 'text'].includes(lc(e.n))) {
        if (e.o.t === 'id' && ctrl.has(lc(e.o.v))) return { ref: ctrl.get(lc(e.o.v)) };
        const r = rangeRef(e.o, pre); if (r) { const t = tmp(); pre.push(`cellule-lire ${refToken(r)} ${q(t)}`); return { ref: t }; }
        bad('Propriété .Value d\'un objet non pris en charge.');
      }
      if (e.t === 'member' && lc(e.n) === 'path' && isId(e.o, 'thisworkbook')) { const t = tmp(); pre.push(`classeur-chemin ${q(t)}`); return { ref: t }; }
      if (e.t === 'call' && e.f.t === 'id') {
        const fnm = lc(e.f.v);
        if (['trim', 'ucase', 'lcase'].includes(fnm)) { const inner = ev(e.a[0], pre); const t = tmp(); pre.push(`copier ${valueToken(inner)} ${q(t)}`); pre.push(`${{ trim: 'nettoyer', ucase: 'majuscules', lcase: 'minuscules' }[fnm]} ${q(t)}`); return { ref: t }; }
        if (fnm === 'inputbox') { const prompt = ev(e.a[0], pre); const title = e.a[1] ? ev(e.a[1], pre) : null; const t = tmp(); pre.push(`message.demander ${msgText(prompt)}${title ? ` titre ${msgText(title)}` : ''} ${q(t)}`); return { ref: t }; }
        if (['cstr', 'str'].includes(fnm)) return ev(e.a[0], pre);
      }
      if (e.t === 'call' && e.f.t === 'member' && isId(e.f.o, 'worksheetfunction')) {
        const fnm = lc(e.f.n); const map = { count: 'table-compter', max: 'table-maximum', min: 'table-minimum', sum: 'table-somme', average: 'table-moyenne' };
        const s = map[fnm] && structured(e.a[0]);
        if (s) { const t = tmp(); pre.push(`${map[fnm]} ${q(s.table)} ${q(s.column)} ${q(t)}`); return { ref: t, num: true }; }
        bad(`WorksheetFunction.${e.f.n} : seules les colonnes de tableau « Tableau[Colonne] » sont prises en charge.`);
      }
      // Find : Range("T[COL]").Find(what, Lookat:=xlWhole)  /  Tableau.ListColumns("COL").DataBodyRange.Find(What:=…)
      if (e.t === 'call' && e.f.t === 'member' && lc(e.f.n) === 'find') {
        let table, column; const s = structured(e.f.o);
        if (s) ({ table, column } = s);
        else if (e.f.o.t === 'member' && lc(e.f.o.n) === 'databodyrange' && e.f.o.o.t === 'call' && e.f.o.o.f.t === 'member' && lc(e.f.o.o.f.n) === 'listcolumns') { table = tableOfObj(e.f.o.o.f.o); column = strArg(e.f.o.o.a[0]); }
        if (!table || !column) bad('Find : seules les recherches dans une colonne de tableau sont prises en charge.');
        const positional = e.a.find(a => a && !a.named); const namedWhat = e.a.find(a => a && a.named === 'what'); const whatExpr = positional || namedWhat?.e; if (!whatExpr) bad('Find : valeur recherchée manquante.');
        const lookat = e.a.find(a => a && a.named === 'lookat'); if (lookat && !(lookat.e.t === 'id' && lc(lookat.e.v) === 'xlwhole')) bad('Find : seule la correspondance complète (Lookat:=xlWhole) est prise en charge.');
        if (!lookat) diag('warning', 'VBA_FIND_LOOKAT', 'Find sans Lookat:=xlWhole : traduit en correspondance complète (la valeur par défaut d\'Excel est « partielle »).', current.line, '');
        const val = ev(whatExpr, pre); const t = tmp();
        pre.push(`table-chercher ${q(table)} ${q(column)} ${valueToken(val)} ${q(t)}`);
        return { ref: t, type: 'range' };
      }
      const r = rangeRef(e, pre); if (r) { const t = tmp(); pre.push(`cellule-lire ${refToken(r)} ${q(t)}`); return { ref: t }; }
      bad('Expression objet non prise en charge.');
    };
    const msgText = r => (r.lit !== undefined && !r.num ? q(r.lit) : r.ref.startsWith('$') ? q(`{${r.ref}}`) : r.num ? q(r.lit) : q(`{${r.ref}}`));
    const valueToken = r => (r.ref.startsWith('$') ? q(r.ref) : r.ref);

    // ── conditions : renvoie { pre, test: {left, op, right} } pour une comparaison simple ──
    const simpleCondition = (e, pre) => {
      if (e.t === 'paren') return simpleCondition(e.e, pre);
      if (e.t === 'not') { const c = simpleCondition(e.e, pre); return { ...c, op: NEG[c.op] }; }
      if (e.t === 'is') {
        if (!isId(e.r, 'nothing')) bad('« Is » : seule la comparaison avec Nothing est prise en charge.');
        const l = ev(e.l, pre); return { left: l.ref, op: e.neg ? '!=' : '=', right: q('') };
      }
      if (e.t === 'bin' && VBA_OP[e.op]) {
        const l = ev(e.l, pre), r = ev(e.r, pre);
        let left = l.ref;
        if (l.lit !== undefined) { const t = tmp(); pre.push(`copier ${l.ref} ${q(t)}`); left = t; }   // « si » compare une cible, pas un littéral
        return { left, op: VBA_OP[e.op], right: r.ref };
      }
      bad('Condition non prise en charge (comparaison simple, Is Nothing ou Not attendus).');
    };
    const condStatement = (c, then) => `si ${q(c.left)} ${c.op} ${c.right} alors ${then}`;

    // ── instructions ──
    const stmt = (s, out, depth) => {
      const t = s.text; let m;
      if ((m = /^Dim\s+(.+)$/i.exec(t)) || (m = /^Static\s+(.+)$/i.exec(t))) {
        for (const part of splitTop(m[1])) { const dm = /^([\p{L}_][\p{L}\p{N}_]*)\s+As\s+(New\s+)?([\p{L}\p{N}_.]+)/iu.exec(part) || /^([\p{L}_][\p{L}\p{N}_]*)$/u.exec(part); if (!dm) { out.push(...fail(s, 'Déclaration Dim non reconnue.')); continue; }
          const type = lc(dm[3] || 'variant'); const name = lc(dm[1]); vars.set(name, { type: type === 'range' ? 'range' : type === 'listobject' ? 'listobject' : type === 'listrow' ? 'listrow' : type }); if (!['listobject'].includes(type)) locals.add(`$${name}`); }
        return;
      }
      if (/^Option\s+/i.test(t)) return;
      if (/^On\s+Error\b/i.test(t)) { out.push(...fail(s, '« On Error » : la gestion d\'erreurs VBA n\'a pas d\'équivalent ; adapter manuellement.')); return; }
      if (/^Exit\s+Sub$/i.test(t) || /^Exit\s+Function$/i.test(t)) {
        if (depth > 0) { usesExit = true; exitCount++; out.push(`copier "1" ${q(exitVar)}`); }
        out.push('quitter'); return;
      }
      const known = n => procedures.some(p => lc(p.name) === lc(n)) || (ctx.externalProcedures?.has(lc(n)) ?? false);
      if ((m = /^Call\s+([\p{L}_][\p{L}\p{N}_]*)$/iu.exec(t)) || ((m = /^([\p{L}_][\p{L}\p{N}_]*)$/u.exec(t)) && known(m[1]))) {
        if (!known(m[1])) { out.push(...fail(s, `Procédure « ${m[1]} » introuvable (ni dans ce module, ni dans les autres modules importés).`)); return; }
        out.push(macroFunctionName(m[1])); return;
      }
      if ((m = /^Unload\s+Me$/i.exec(t))) { out.push('interface-fermer'); return; }
      if ((m = /^([\p{L}_][\p{L}\p{N}_]*)\.Show(?:\s+.*)?$/iu.exec(t))) {
        const target = ctx.formTarget?.(m[1]); if (!target) { out.push(...fail(s, `UserForm « ${m[1]} » introuvable parmi les interfaces.`)); return; }
        out.push(`aller ${q(target)}`); return;
      }
      if ((m = /^MsgBox\b\s*(.*)$/i.exec(t))) {
        const parts = splitTop(m[1].replace(/^\((.*)\)$/s, (w, inner) => (splitTop(inner).length === 1 ? inner : w)));
        const pre = []; const text = ev(parseExpr(parts[0]), pre);
        let type = 'modal'; let title = null;
        if (parts[1]) { const b = ev(parseExpr(parts[1]), pre); if (b.constant && ['info', 'erreur', 'avertir', 'modal'].includes(b.lit)) type = b.lit; else if (b.lit !== undefined && b.constant === undefined) type = 'modal'; }
        if (parts[2]) title = ev(parseExpr(parts[2]), pre);
        out.push(...pre, `message.${type === 'modal' ? 'modal' : type} ${msgText(text)}${type === 'modal' ? '' : ' modal'}${title ? ` titre ${msgText(title)}` : ''}`); return;
      }
      if ((m = /^Application\.Quit$/i.exec(t))) { if (ctx.beforeCloseFn) out.push(ctx.beforeCloseFn); out.push('application-quitter'); return; }
      if ((m = /^ThisWorkbook\.Save$/i.exec(t))) { out.push('classeur-enregistrer'); return; }
      if ((m = /^Application\.ExecuteExcel4Macro\s+(.+)$/i.exec(t))) {
        const arg = strArg(parseExpr(m[1]));
        const sm = /^SHOW\.TOOLBAR\(\s*"Ribbon"\s*,\s*(true|false)\s*\)$/i.exec(arg);
        if (sm) { out.push(`application-option "ruban" ${lc(sm[1])}`); return; }
        out.push(...fail(s, `Macro Excel 4 « ${arg} » sans équivalent.`)); return;
      }
      if ((m = /^Application\.Speech\.Speak\s*(.+)$/i.exec(t))) { const pre = []; const parts = splitTop(m[1].replace(/^\((.*)\)\s*(,.*)?$/s, (w, a, b) => a + (b || ''))); const r = ev(parseExpr(parts[0]), pre); out.push(...pre, `dire ${msgText(r)}`); return; }
      if ((m = /^Application\.(Visible|DisplayFormulaBar|DisplayStatusBar)\s*=\s*(.+)$/i.exec(t))) {
        const v = lc(m[2].trim()); if (v !== 'true' && v !== 'false') { out.push(...fail(s, 'Valeur booléenne littérale attendue.')); return; }
        out.push(lc(m[1]) === 'visible' ? `application-visible ${v}` : `application-option ${q(lc(m[1]) === 'displayformulabar' ? 'barre-formule' : 'barre-etat')} ${v}`); return;
      }
      // Sheets("X").Activate / .Visible = …
      if ((m = /^(.+?)\.Activate$/i.exec(t))) { const sh = sheetOf(parseExpr(m[1])); if (sh && sh.name) { out.push(`feuille-activer ${q(ctx.sheetName?.(sh.name) ?? sh.name)}`); const page = ctx.sheetInterface?.(sh.name); if (page) out.push(`aller ${q(page)}`); return; } }
      if ((m = /^(.+?)\.Visible\s*=\s*(.+)$/i.exec(t))) {
        const sh = sheetOf(parseExpr(m[1])); if (sh?.name) { const pre = []; const v = ev(parseExpr(m[2]), pre); out.push(...pre, `feuille-visibilite ${q(sh.name)} ${v.lit !== undefined ? v.lit : q(v.ref)}`); return; }
      }
      if ((m = /^ActiveSheet\.PrintOut/i.exec(t))) { out.push('feuille-imprimer'); return; }
      if ((m = /^ActiveSheet\.ExportAsFixedFormat\s+(.+)$/i.exec(t))) {
        const args = splitTop(m[1]); const named = {}; args.forEach((a, i) => { const nm = /^([\p{L}]+)\s*:=\s*(.+)$/su.exec(a); if (nm) named[lc(nm[1])] = nm[2]; else if (i === 0) named.type = a; else if (i === 1) named.filename = a; });
        if (lc(named.type || '') !== 'xltypepdf') { out.push(...fail(s, 'ExportAsFixedFormat : seul xlTypePDF est pris en charge.')); return; }
        if (!named.filename) { out.push(...fail(s, 'ExportAsFixedFormat sans Filename.')); return; }
        const pre = []; const f = ev(parseExpr(named.filename), pre); out.push(...pre, `feuille-exporter-pdf ${valueToken(f)}`); return;
      }
      // Range(...).ClearContents / .Select / .EntireRow.Delete
      if ((m = /^(.+?)\.ClearContents$/i.exec(t))) { const r = rangeRef(parseExpr(m[1]), out); if (r) { out.push(`cellule-vider ${refToken(r)}`); return; } }
      if ((m = /^(.+?)\.Select$/i.exec(t))) { const r = rangeRef(parseExpr(m[1]), out); if (r) { out.push(`cellule-selectionner ${refToken(r)}`); return; } }
      if ((m = /^(.+?)\.EntireRow\.Delete$/i.exec(t))) { const r = rangeRef(parseExpr(m[1]), out); if (r) { out.push(`ligne-supprimer ${refToken(r)}`); return; } }
      // tri / filtre
      if ((m = /^(.+?)\.Sort\s+(.+)$/i.exec(t))) {
        const table = tableOfObj(parseExpr(m[1])); const args = splitTop(m[2]);
        if (table) { const pre = []; const key = rangeRef(parseExpr(args[0]), pre); const order = args[1] ? lc(args[1].replace(/\s/g, '')) : 'xlascending'; if (!key?.text) { out.push(...fail(s, 'Sort : clé de tri littérale (Range("B9")) attendue.')); return; }
          out.push(`table-trier ${q(table)} ${q(key.text)} ${order === 'xldescending' ? 'decroissant' : 'croissant'}`); return; }
      }
      if ((m = /^(.+?)\.AutoFilter\.ShowAllData$/i.exec(t))) { const table = tableOfObj(parseExpr(m[1])); if (table) { out.push(`table-filtre-effacer ${q(table)}`); return; } }
      if ((m = /^(.+?)\.AutoFilter\s+(.+)$/i.exec(t))) {
        const table = tableOfObj(parseExpr(m[1])); const args = splitTop(m[2]);
        if (table && args.length >= 2) { const pre = []; const crit = ev(parseExpr(args[1]), pre); out.push(...pre, `table-filtrer ${q(table)} ${Number(args[0])} ${valueToken(crit)}`); return; }
      }
      // Set v = …
      if ((m = /^Set\s+([\p{L}_][\p{L}\p{N}_]*)\s*=\s*(.+)$/iu.exec(t))) {
        const name = lc(m[1]); const rhs = parseExpr(m[2]); const pre = [];
        const table = tableOfObj(rhs);
        if (table && (rhs.t === 'call' && rhs.f.t === 'member' && lc(rhs.f.n) === 'listobjects')) { vars.set(name, { type: 'listobject', table }); return; }
        if (rhs.t === 'member' && lc(rhs.n) === 'add' && rhs.o.t === 'member' && lc(rhs.o.n) === 'listrows') {
          const tb = tableOfObj(rhs.o.o); if (!tb) { out.push(...fail(s, 'ListRows.Add : tableau introuvable.')); return; }
          vars.set(name, { type: 'listrow', table: undefined, of: tb }); locals.add(`$${name}`); out.push(`table-ligne-ajouter ${q(tb)} ${q(`$${name}`)}`); return;
        }
        const r = ev(rhs, pre); vars.set(name, { type: vars.get(name)?.type || 'range' }); locals.add(`$${name}`);
        out.push(...pre, `copier ${valueToken(r)} ${q(`$${name}`)}`); return;
      }
      // Ligne.Range(1, 2) = valeur
      if ((m = /^([\p{L}_][\p{L}\p{N}_]*)\.Range\(\s*1\s*,\s*(\d+)\s*\)(?:\.Value)?\s*=\s*(.+)$/iu.exec(t)) && vars.get(lc(m[1]))?.type === 'listrow') {
        const pre = []; const v = ev(parseExpr(m[3]), pre); out.push(...pre, `table-cellule-ecrire ${q(vars.get(lc(m[1])).of)} ${q(`$${lc(m[1])}`)} ${m[2]} ${valueToken(v)}`); return;
      }
      // Range("G7")[.Value] = valeur   |   variable = valeur
      if ((m = /^(.+?)\s*=\s*(.+)$/s.exec(t)) && !/^(If|ElseIf|For|Do|While|Select)\b/i.test(t)) {
        const lhsSrc = m[1].trim();
        if (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(lhsSrc) && (vars.has(lc(lhsSrc)) || paramMap.has(lc(lhsSrc)))) {
          const pre = []; const r = ev(parseExpr(m[2]), pre);
          if (r.ref && /^\$[\p{L}_]/u.test(valueToken(r).replace(/"/g, ''))) { /* ok */ }
          const target = paramMap.get(lc(lhsSrc)) || `$${lc(lhsSrc)}`;
          // InputBox : le résultat de message.demander est déjà dans une variable temporaire → copie.
          out.push(...pre, `copier ${valueToken(r)} ${q(target)}`); return;
        }
        let lhs; try { lhs = parseExpr(lhsSrc); } catch { lhs = null; }
        if (lhs) {
          const target = rangeRef(lhs.t === 'member' && lc(lhs.n) === 'value' ? lhs.o : lhs, out);
          if (target) {
            if (target.variable) { out.push(...fail(s, 'Écriture dans une cellule désignée par une variable objet : non prise en charge.')); return; }
            const pre = []; const v = ev(parseExpr(m[2]), pre); out.push(...pre, `cellule-ecrire ${refToken(target)} ${valueToken(v)}`); return;
          }
        }
      }
      out.push(...fail(s));
    };

    // ── blocs If … End If → fonctions auxiliaires ──
    const parseBlock = (stmts, i, endWords) => {
      const body = [];
      while (i < stmts.length) {
        const t = stmts[i].text;
        if (endWords.some(w => new RegExp(`^${w}\\b`, 'i').test(t))) return { body, i };
        if (/^If\b.*\bThen$/i.test(t)) {
          const node = { kind: 'if', line: stmts[i].line, text: t, branches: [], else: null };
          let cond = t.replace(/^If\s+/i, '').replace(/\s+Then$/i, ''); i++;
          for (;;) {
            const r = parseBlock(stmts, i, ['ElseIf', 'Else', 'End\\s+If']); node.branches.push({ cond, body: r.body, line: stmts[i - 1].line }); i = r.i;
            const tt = stmts[i]?.text || '';
            if (/^ElseIf\b/i.test(tt)) { cond = tt.replace(/^ElseIf\s+/i, '').replace(/\s+Then$/i, ''); i++; continue; }
            if (/^Else$/i.test(tt)) { const e = parseBlock(stmts, i + 1, ['End\\s+If']); node.else = e.body; i = e.i; }
            if (!/^End\s+If$/i.test(stmts[i]?.text || '')) throw new Error(`Bloc If ligne ${node.line} non terminé.`);
            i++; break;
          }
          body.push(node); continue;
        }
        const single = /^If\s+(.+?)\s+Then\s+(.+)$/i.exec(t);
        if (single) { body.push({ kind: 'if', line: stmts[i].line, text: t, branches: [{ cond: single[1], body: [{ kind: 'stmt', text: single[2], line: stmts[i].line }] }], else: null }); i++; continue; }
        if (/^(For|Do|While|Select\s+Case|With)\b/i.test(t)) { body.push({ kind: 'stmt', text: t, line: stmts[i].line, unsupportedBlock: true }); i++; continue; }
        body.push({ kind: 'stmt', text: t, line: stmts[i].line }); i++;
      }
      return { body, i };
    };

    const emitBlock = (nodes, out, depth) => {
      for (const node of nodes) {
        if (node.kind === 'stmt') {
          if (node.unsupportedBlock) { out.push(...fail(node, 'Structure de contrôle VBA (For/Do/While/Select/With) sans traduction automatique ; réécrire avec repeter / pour-chaque / pendant-que.')); continue; }
          try { stmt(node, out, depth); } catch (error) { out.push(...fail(node, error.message)); }
          continue;
        }
        // if
        try {
          const addHelper = (lines, suffix) => { const name = `${fn}_${suffix}${++helperCount}`; proc.helpers.push({ fnName: name, lines }); return name; };
          const exitsBefore = exitCount;
          // Chaîne If / ElseIf / Else : un drapeau local indique qu'une branche a déjà été exécutée.
          const chain = node.branches.length > 1 || Boolean(node.else);
          const flag = chain ? tmp() : null;
          if (chain) out.push(`copier "0" ${q(flag)}`);
          for (const br of node.branches) {
            const pre = []; const c = simpleCondition(parseExpr(br.cond), pre);
            const thenLines = chain ? [`copier "1" ${q(flag)}`] : []; emitBlock(br.body, thenLines, depth + 1);
            const thenName = addHelper(thenLines, 'alors');
            if (!chain) out.push(...pre, condStatement(c, thenName));
            else out.push(`si ${q(flag)} = 0 alors ${addHelper([...pre, condStatement(c, thenName)], 'test')}`);
          }
          if (node.else) { const lines = []; emitBlock(node.else, lines, depth + 1); out.push(`si ${q(flag)} = 0 alors ${addHelper(lines, 'sinon')}`); }
          if (exitCount > exitsBefore) out.push(`si ${q(exitVar)} = 1 alors quitter`);
        } catch (error) { out.push(...fail(node, error.message)); }
      }
    };

    // corps de la procédure
    const out = [];
    try {
      const parsed = parseBlock(proc.body, 0, []);
      emitBlock(parsed.body, out, 0);
    } catch (error) { diag('error', 'VBA_BLOCK_ERROR', error.message, proc.line, ''); proc.complete = false; }
    proc.code = usesExit ? [`copier "0" ${q(exitVar)}`, ...out] : out; proc.locals = [...locals, ...(usesExit ? [exitVar] : [])]; proc.exitVar = usesExit ? exitVar : null;
  }
  return { procedures: procedures.map(p => ({ name: p.name, fnName: p.fnName, kind: p.kind, params: p.params, line: p.line, event: p.event, locals: p.locals, exitVar: p.exitVar, code: p.code, helpers: p.helpers, diagnostics: p.diagnostics, complete: p.complete })), diagnostics: moduleDiagnostics };
}
