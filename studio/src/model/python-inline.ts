/**
 * Python « en ligne » : le code Python s'écrit directement parmi les commandes BERKIOS, sans marqueur « python: ».
 *
 *   quand clic:
 *       import pandas as pd                      ← Python
 *       $fichier = "ventes.csv"                  ← BERKIOS
 *       df = pd.read_csv($fichier)               ← Python (« $fichier » est remplacé par sa valeur)
 *       total = df["montant"].sum()              ← Python (« total » devient aussi « $total »)
 *       message "Total : {$total}"               ← BERKIOS
 *
 * Module pur (aucun accès au DOM ni au Bridge) : il décide seulement si une ligne est du Python et où s'arrête le bloc.
 * L'ancien bloc explicite « python: » reste accepté.
 */

export interface InlinePythonContext {
  /** Vrai si le mot (minuscules) est une commande BERKIOS, une commande de bibliothèque ou une fonction déclarée. */
  isBerkiosWord(word: string): boolean;
  /** Noms déjà affectés par du Python dans ce script : « nom = valeur » reste alors du Python. */
  pythonNames: Set<string>;
}

const IDENT = "[A-Za-z_][A-Za-z0-9_]*";
const KEYWORD_BLOCK = new RegExp(`^(?:for\\s+.+\\s+in\\s+.+|while\\s+.+|with\\s+.+|if\\s+.+|elif\\s+.+|except(?:\\s+.*)?|try|else|finally|(?:async\\s+)?def\\s+${IDENT}\\s*\\(.*\\)\\s*(?:->\\s*.+)?|class\\s+${IDENT}\\s*(?:\\(.*\\))?)\\s*:\\s*$`);
const CONTINUATION_KEYWORD = /^(?:elif\b.*|else|except\b.*|finally)\s*:\s*$/;
const IMPORT_LINE = new RegExp(`^(?:import\\s+${IDENT}(?:\\.${IDENT})*(?:\\s+as\\s+${IDENT})?(?:\\s*,\\s*${IDENT}(?:\\.${IDENT})*(?:\\s+as\\s+${IDENT})?)*|from\\s+\\.*${IDENT}?(?:\\.${IDENT})*\\s+import\\s+.+)\\s*$`);
const DEF_LINE = new RegExp(`^(?:async\\s+)?def\\s+${IDENT}\\s*\\(`);
const DECORATOR = new RegExp(`^@${IDENT}`);
const BARE_STATEMENT = /^(?:pass|break|continue|raise(?:\s+.+)?|assert\s+.+|del\s+.+|global\s+.+|nonlocal\s+.+|yield(?:\s+.+)?|await\s+.+)$/;
const CALL_LINE = new RegExp(`^(${IDENT}(?:\\.${IDENT})*)\\s*\\(`);
/** Cible d'une affectation Python : nom, attribut, indice ou tuple — jamais une variable BERKIOS (« $x »). */
const ASSIGN = new RegExp(`^(${IDENT}(?:\\s*(?:\\.${IDENT}|\\[[^\\]]*\\]))*(?:\\s*,\\s*${IDENT}(?:\\s*(?:\\.${IDENT}|\\[[^\\]]*\\]))*)*)\\s*(=|\\+=|-=|\\*=|/=|//=|%=|\\*\\*=|\\|=|&=|:=)(?!=)\\s*(.*)$`);
const PYTHON_VALUE = new RegExp(`^(?:"""|''')|${IDENT}(?:\\.${IDENT})*\\(|\\[|\\{|\\bNone\\b|\\bTrue\\b|\\bFalse\\b|\\b[fFrRbB]["']|\\blambda\\b|\\bnot\\s|\\s(?:and|or|in|is)\\s|\\*\\*|\\/\\/|^\\(`);

/** Prochain état d'analyse d'une ligne : parenthèses ouvertes et chaîne triple en cours (pour les appels sur plusieurs lignes). */
export interface ScanState { depth: number; triple: string | null }
export function scanPythonLine(line: string, state: ScanState): ScanState {
  let depth = state.depth; let triple = state.triple;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (triple) { if (line.startsWith(triple, i)) { triple = null; i += 2; } continue; }
    if (ch === "#") break;
    if (ch === '"' || ch === "'") {
      if (line.startsWith(ch.repeat(3), i)) { triple = ch.repeat(3); i += 2; continue; }
      for (i++; i < line.length && line[i] !== ch; i++) if (line[i] === "\\") i++;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
  }
  return { depth, triple };
}

/** Vrai pour « message.info(...) » : seule forme à parenthèses du langage BERKIOS. */
const isBerkiosParenForm = (head: string) => /^message\./i.test(head);

const OPERAND = `[-+~]?\\s*\\(*\\s*(?:\\d+(?:\\.\\d+)?|"[^"]*"|'[^']*'|${IDENT}(?:\\.${IDENT})*)\\s*\\)*`;
const OPERATOR = `\\s*(?:\\*\\*|//|==|!=|<=|>=|[-+*/%<>])\\s*`;
/** « x * 2 », « (a + b) / 2 » : un calcul sur des noms sans « $ », propre à Python. */
const CALCULATION = new RegExp(`^${OPERAND}(?:${OPERATOR}${OPERAND})+\\s*(?:#.*)?$`);
const startsWithCommand = (value: string, ctx: InlinePythonContext) => ctx.isBerkiosWord((/^[A-Za-z_][\w.-]*/.exec(value)?.[0] ?? "").toLowerCase());

/** Script composé uniquement d'affectations « nom = valeur » ou « nom = autre_nom » : Python seul. */
function onlyAssignments(lines: string[], ctx: InlinePythonContext): boolean {
  return lines.every((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return true;
    if (/^\s/.test(line)) return false;
    if (LITERAL_ASSIGN.test(t)) return true;
    const m = ASSIGN.exec(t);
    return Boolean(m && m[2] === "=" && (CALCULATION.test(m[3]) || /^[A-Za-z_]\w*$/.test(m[3])) && !startsWithCommand(m[3], ctx));
  });
}

/**
 * Cette ligne (déjà sans indentation) est-elle du Python ?
 * @param sticky vrai si la ligne suit immédiatement du Python : les affectations simples (« n = 3 ») restent alors du Python.
 */
export function isPythonStart(raw: string, ctx: InlinePythonContext, sticky = false): boolean {
  if (!raw || raw.startsWith("$")) return false; // « $x = … » est une affectation BERKIOS
  if (IMPORT_LINE.test(raw) || DEF_LINE.test(raw) || DECORATOR.test(raw)) return true;
  if (KEYWORD_BLOCK.test(raw)) return true;
  if (BARE_STATEMENT.test(raw) && sticky) return true;
  const call = CALL_LINE.exec(raw);
  if (call) {
    const head = call[1];
    if (isBerkiosParenForm(head)) return false;
    if (!head.includes(".") && ctx.isBerkiosWord(head.toLowerCase()) && !isPythonBuiltinCall(head)) return false;
    return true;
  }
  const assign = ASSIGN.exec(raw);
  if (assign) {
    const target = assign[1]; const op = assign[2]; const value = assign[3];
    const root = target.split(/[\s.\[,]/)[0];
    if (/^\s*$/.test(value) && op === "=") return false;
    if (op !== "=") return true;                                  // +=, -=, := … n'existent pas en BERKIOS
    if (/[.\[,]/.test(target)) return true;                      // df["a"] = …, obj.champ = …, a, b = …
    if (ctx.pythonNames.has(root)) return true;                  // déjà affecté par du Python
    if (CALCULATION.test(value) && !startsWithCommand(value, ctx)) return true;
    if (PYTHON_VALUE.test(value)) return true;                  // appel, liste, dictionnaire, None, f"…", lambda…
    if (sticky && !ctx.isBerkiosWord(root.toLowerCase())) return true;
  }
  return false;
}
/** print(…), map(…) : noms à la fois builtins Python et commandes BERKIOS ; en forme « f(…) » c'est du Python. */
function isPythonBuiltinCall(head: string): boolean { return /^(print|map|range|set|open|input|filter|sorted|list|dict|len|str|int|float|min|max|sum|abs|round|zip|enumerate|type|isinstance|getattr|setattr|hasattr|format|repr|json|exec|eval)$/.test(head); }

/** Noms affectés par une ligne Python (pour « nom = valeur » ultérieur). */
export function assignedNames(raw: string): string[] {
  const m = ASSIGN.exec(raw);
  if (m && m[2] === "=") return m[1].split(",").map((x) => x.trim().split(/[\s.\[]/)[0]).filter(Boolean);
  const loop = /^for\s+(.+?)\s+in\s/.exec(raw);
  if (loop) return loop[1].replace(/[()]/g, "").split(",").map((x) => x.trim()).filter((x) => /^[A-Za-z_]\w*$/.test(x));
  const d = new RegExp(`^(?:async\\s+)?def\\s+(${IDENT})`).exec(raw);
  return d ? [d[1]] : [];
}

const leading = (line: string) => line.match(/^[ \t]*/)![0].replace(/\t/g, "    ").length;
const strip = (line: string, n: number) => {
  const expanded = line.replace(/^[ \t]*/, (ws) => ws.replace(/\t/g, "    "));
  return expanded.trim() ? expanded.slice(Math.min(n, leading(line))) : "";
};

export interface InlineBlock { code: string; endIndex: number; names: string[] }

const LITERAL_ASSIGN = /^[A-Za-z_]\w*\s*=\s*(?:-?\d+(?:\.\d+)?|"[^"]*"|'[^']*'|True|False|None)\s*(?:#.*)?$/;
/** « x = 4 » suivi (au même niveau) d'une ligne sûrement Python : tout le bloc est du Python. */
function leadsToPython(lines: string[], start: number, ctx: InlinePythonContext): boolean {
  if (!LITERAL_ASSIGN.test(lines[start].trim())) return false;
  if (onlyAssignments(lines, ctx)) return true;
  const base = leading(lines[start]);
  for (let j = start + 1; j < lines.length; j++) {
    const t = lines[j].trim();
    if (!t || t.startsWith("#")) continue;
    if (leading(lines[j]) !== base) return false;
    if (!LITERAL_ASSIGN.test(t)) return isPythonStart(t, ctx);
  }
  return false;
}

/** Vrai si « class X: » a un corps Python (et non des « champ / methode » BERKIOS). */
export function isPythonClass(lines: string[], index: number): boolean {
  if (!/^class\s+\w+\s*(?:\([^)]*\))?\s*:\s*$/.test(lines[index].trim())) return false;
  const body = lines.slice(index + 1).find((l) => l.trim() && !l.trim().startsWith("#"))?.trim() ?? "";
  return /^(?:(?:async\s+)?def\s+\w+\s*\(|pass$|@|"""|\x27\x27\x27|[A-Za-z_]\w*\s*[=:])/.test(body);
}

/** Lignes Python d'un script (index à partir de 0) et indicateur « Python seul ». */
export function findPythonLines(source: string, isBerkiosWord: (word: string) => boolean): { lines: Set<number>; pure: boolean } {
  const all = source.split("\n").map((l) => l.replace(/\r$/, ""));
  const ctx: InlinePythonContext = { isBerkiosWord, pythonNames: new Set() };
  const found = new Set<number>();
  let other = 0;
  for (let i = 0; i < all.length; i++) {
    const t = all[i].trim();
    if (!t || t.startsWith("#")) continue;
    const block = collectInlinePython(all, i, ctx);
    if (!block) { other++; continue; }
    for (let k = i; k < block.endIndex; k++) found.add(k);
    i = block.endIndex - 1;
  }
  return { lines: found, pure: found.size > 0 && other === 0 };
}

/**
 * Lit le bloc Python qui commence à la ligne `start`. Il continue tant que les lignes suivantes sont :
 *  - plus indentées que la première (corps d'un if / for / def / class) ou à l'intérieur de parenthèses ouvertes ;
 *  - au même niveau et elles-mêmes du Python (les instructions voisines partagent le même bloc).
 * Une commande BERKIOS au même niveau termine le bloc.
 */
export function collectInlinePython(lines: string[], start: number, ctx: InlinePythonContext): InlineBlock | null {
  const first = lines[start].trim();
  if (!isPythonStart(first, ctx) && !leadsToPython(lines, start, ctx)) return null;
  const base = leading(lines[start]);
  const body: string[] = []; const names: string[] = [];
  let state: ScanState = { depth: 0, triple: null };
  let j = start;
  for (; j < lines.length; j++) {
    const line = lines[j]; const t = line.trim();
    const inside = state.depth > 0 || state.triple !== null;
    if (j > start && !inside) {
      if (!t) { body.push(""); continue; }
      const indent = leading(line);
      if (indent < base) break;
      if (t.startsWith("#") && indent >= base) { body.push(strip(line, base)); continue; }
      if (indent === base && !(isPythonStart(t, ctx, true) || CONTINUATION_KEYWORD.test(t))) break;
    }
    body.push(strip(line, base));
    for (const n of assignedNames(t)) { names.push(n); ctx.pythonNames.add(n); }
    state = scanPythonLine(line, state);
  }
  while (body.length && body[body.length - 1] === "") body.pop();
  return { code: body.join("\n"), endIndex: j, names };
}

/**
 * Remplace les variables BERKIOS « $nom » du code Python par leur valeur littérale (nombre, texte JSON).
 * Les chaînes et commentaires Python sont laissés tels quels : « "$nom" » reste du texte.
 * `read` retourne la valeur courante, ou undefined si la variable n'existe pas.
 */
export function substituteBerkiosVariables(code: string, read: (name: string) => string | undefined): string {
  let out = ""; let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "#") { const e = code.indexOf("\n", i); const stop = e < 0 ? code.length : e; out += code.slice(i, stop); i = stop; continue; }
    if (ch === '"' || ch === "'") {
      const q = code.startsWith(ch.repeat(3), i) ? ch.repeat(3) : ch;
      let k = i + q.length;
      while (k < code.length && !code.startsWith(q, k)) { if (code[k] === "\\") k++; if (q.length === 1 && code[k] === "\n") break; k++; }
      k = Math.min(code.length, k + q.length);
      const literal = code.slice(i, k);
      // f"…{$nom}…" : dans les accolades d'une f-string, $nom est remplacé aussi.
      out += /(?:^|[^\w])[fF][rRbB]?$|(?:^|[^\w])[rR][fF]$/.test(out.slice(-3)) ? substituteInFString(literal, q, read) : literal;
      i = k; continue;
    }
    if (ch === "$" && !/[\w$]/.test(out[out.length - 1] || "")) {
      const m = /^\$([\p{L}_][\p{L}\p{N}_]*)/u.exec(code.slice(i, i + 80));
      if (m) {
        const value = read(`$${m[1]}`);
        out += value === undefined ? "None" : pythonLiteral(value);
        i += m[0].length; continue;
      }
    }
    out += ch; i++;
  }
  return out;
}
/** Nombre sans zéro initial → littéral numérique ; true/false → booléen ; le reste → chaîne JSON. */
export function pythonLiteral(value: string): string {
  const v = value.trim();
  if (/^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,15})?$/.test(v)) return v;
  if (v === "true") return "True";
  if (v === "false") return "False";
  return JSON.stringify(value);
}

/** Remplace $nom dans les expressions {…} d'une f-string ; les textes sont écrits avec l'autre type de guillemets. */
function substituteInFString(literal: string, quote: string, read: (name: string) => string | undefined): string {
  const inner = quote[0] === '"' ? "'" : '"';
  let out = ""; let depth = 0;
  for (let i = 0; i < literal.length; i++) {
    const ch = literal[i];
    if (ch === "{" && literal[i + 1] === "{" && depth === 0) { out += "{{"; i++; continue; }
    if (ch === "}" && literal[i + 1] === "}" && depth === 0) { out += "}}"; i++; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    if (ch === "$" && depth > 0) {
      const m = /^\$([\p{L}_][\p{L}\p{N}_]*)/u.exec(literal.slice(i, i + 80));
      if (m) {
        const value = read(`$${m[1]}`);
        const lit = value === undefined ? "None" : pythonLiteral(value);
        out += lit.startsWith('"') ? inner + value!.replace(/\\/g, "\\\\").split(inner).join("\\" + inner) + inner : lit;
        i += m[0].length - 1; continue;
      }
    }
    out += ch;
  }
  return out;
}
