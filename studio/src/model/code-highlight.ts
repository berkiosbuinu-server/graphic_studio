/**
 * Coloration syntaxique et aides d'édition de BERKIOS CODE (éditeur du Studio).
 *
 * Module pur (aucune dépendance DOM) : il transforme le texte source en HTML coloré, ligne par ligne.
 * Deux modes :
 *  - « script » : code d'un composant ou d'une interface (quand clic, fonction, commandes…) ;
 *  - « bk »     : fichier projet .bk (application, interface, bouton, quand on clique…).
 * La reconnaissance des commandes est injectée (isCommand) pour rester synchronisée avec le moteur d'exécution.
 */

import { findPythonLines, scanPythonLine as scanState, type ScanState } from "./python-inline.ts";

export type CodeMode = "script" | "bk";

export interface HighlightContext {
  mode: CodeMode;
  /** Vrai si le mot (en minuscules) est une commande intégrée ou de bibliothèque. */
  isCommand(word: string): boolean;
  /** Noms (en minuscules) des fonctions déclarées dans le code ou héritées de l'interface. */
  functions: ReadonlySet<string>;
}

export interface CodeLineMark { line: number; message: string; severity?: "error" | "warning" }

export type TokenClass = "comment" | "string" | "interp" | "var" | "num" | "kw" | "event" | "cmd" | "fn" | "op" | "const" | "type" | "color";
export interface CodeSpan { text: string; cls?: TokenClass }

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Mots structurels du code de composant (hors commandes). */
const SCRIPT_KEYWORDS = new Set(["quand", "when", "fonction", "function", "fn", "local", "locale", "alors", "then", "sinon", "else", "fois", "times", "dans", "in", "avec", "with", "toutes", "chaque", "every"]);
/** Mots de déclaration orientée objet (sans accents). Colorés seulement sur une ligne qui commence par l'un d'eux : « nouveau », « lire »… restent des commandes ailleurs. */
const OOP_WORDS = new Set(["classe", "class", "interface", "interfaz", "kiolesura", "herite", "extends", "etend", "inherits", "implemente", "implements", "champ", "field", "attribut", "attribute", "methode", "method", "constructeur", "constructor", "propriete", "property", "abstraite", "abstract", "prive", "private", "protege", "protected", "public", "statique", "static"]);
const OOP_NAME_AFTER = new Set(["classe", "class", "interface", "interfaz", "kiolesura", "herite", "extends", "etend", "inherits", "implemente", "implements"]);
const OOP_MEMBER_AFTER = new Set(["methode", "method", "propriete", "property"]);
const BRANCH_WORDS = new Set(["alors", "then", "sinon", "else"]);
const REPEAT_WORDS = new Set(["repeter", "répéter", "repeat"]);
const FUNCTION_WORDS = new Set(["fonction", "function", "fn"]);
const SCRIPT_EVENTS = new Set(["click", "clic", "change", "changement", "submit", "soumettre", "load", "chargement", "focus", "blur", "close", "fermeture"]);
const SCRIPT_CONSTANTS = new Set(["vrai", "faux", "true", "false"]);
const OPERATORS = new Set(["=", "!=", "<", "<=", ">", ">=", "==", "+", "-", "*", "/", "%"]);

/** Mots-clés du langage .bk (lexiques fr + en du compilateur, sans accents, en minuscules). */
const BK_KEYWORDS = new Set<string>([
  "action", "affichage", "afficher", "alignement", "alignment", "alors", "and", "appeler", "application",
  "argument", "arreter", "auteur", "author", "avec", "background", "basculer", "bold", "bordure", "by", "cacher",
  "call", "cell", "cellule", "clear", "clicked", "clique", "close", "code", "colonnes", "color", "columns",
  "command", "commande", "comme", "couleur", "create", "creer", "dans", "default", "defaut", "definir",
  "deplacer", "description", "different", "display", "disposition", "ecran", "ecrire", "edition", "egal",
  "envoyer", "equal", "erreur", "error", "est", "et", "excel", "exit", "fenetre", "fermer", "feuille", "fixe",
  "fixed", "fois", "fond", "form", "format", "formulaire", "frameless", "full", "fullscreen", "gras",
  "greater", "hauteur", "height", "hide", "if", "inferieur", "interface", "is", "language",
  "langue", "largeur", "layout", "less", "lire", "maximale", "maximise", "maximisee", "maximized",
  "maximum", "message", "minimale", "minimum", "model", "modele", "montrer", "move", "native", "not",
  "obligatoire", "on", "open", "option", "or", "otherwise", "ou", "ouvrir", "par", "pas", "plateforme",
  "plateformes", "platform", "platforms", "plein", "position", "print", "quand", "read", "redimensionnable",
  "redimensionner", "regle", "repeat", "repeter", "required", "resizable", "resize", "rule", "sans", "screen",
  "set", "sheet", "show", "si", "sinon", "size", "source", "submit", "superieur", "sur", "taille", "text",
  "texte", "than", "theme", "then", "times", "title", "titre", "toggle", "type", "unique",
  "version", "vider", "when", "width", "window", "with", "write"
]);
const BK_TYPES = new Set<string>([
  "amount", "attention", "avertissement", "bandeau", "banner", "boolean", "booleen", "bouton", "boutons",
  "button", "buttons", "case", "center", "centre", "champ", "checkbox", "clair", "cocher", "colonne", "column",
  "confirm", "confirmation", "confirmer", "courriel", "danger", "dark", "date", "decimal", "demande", "dialog",
  "dialogue", "drawer", "droite", "email", "entier", "etiquette", "field", "gauche", "heure", "info",
  "information", "input", "label", "left", "light", "ligne", "modal", "modale", "montant", "no", "nombre", "non",
  "notification", "number", "oui", "page", "panel", "panneau", "phone", "prompt", "reussite", "right", "row",
  "saisie", "sombre", "succes", "success", "table", "tableau", "telephone", "time", "tiroir", "toast", "url",
  "warning", "whole", "yes"
]);
const BK_VALUES = new Set<string>([
  "false", "faux", "true", "vrai"
]);
/** Mots qui ouvrent un bloc indenté dans un fichier .bk (sans accents). */
const BK_BLOCK_WORDS = new Set(["application", "modele", "interface", "regle", "commande", "fenetre", "bouton", "etiquette", "champ", "tableau", "panneau", "model", "rule", "command", "window", "button", "label", "field", "checkbox", "table", "panel"]);

const WORD = /^[\p{L}_][\p{L}\p{N}_.-]*/u;
const VARIABLE = /^\$[\p{L}_][\p{L}\p{N}_]*/u;
const NUMBER = /^\d+(?:[.,]\d+)?(?:ms|s|px|%)?/u;
const COLOR = /^#[0-9a-fA-F]{3,8}\b/;
const CLOSERS: Record<string, string> = { "\"": "\"", "'": "'", "“": "”", "«": "»" };

const PYTHON_KEYWORDS = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" "));
const PYTHON_BUILTINS = new Set("abs all any ascii bin bool breakpoint bytearray bytes callable chr classmethod compile complex delattr dict dir divmod enumerate eval filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip".split(" "));
/** Détecte une instruction Python dans un script hybride BERKIOS/Python. */
function isPythonLine(source: string): boolean {
  const t = source.trim();
  if (!t || t.startsWith("#")) return false;
  return /^(?:from\s+[\w.]+\s+import\b|import\s+[\w.*]+|(?:async\s+)?def\s+\w+\s*\(|class\s+\w+(?:\s*\(|\s*:)|(?:async\s+)?for\s+.+\s+in\s+.+:|while\s+.+:|if\s+.+:|elif\s+.+:|else\s*:|try\s*:|except\b.*:|finally\s*:|with\s+.+:|return(?:\s|$)|yield(?:\s|$)|raise(?:\s|$)|pass\s*$|break\s*$|continue\s*$|assert\s+|global\s+|nonlocal\s+|print\s*\(|(?:[A-Za-z_]\w*(?:\s*\[[^\]]+\])?(?:\s*,\s*[A-Za-z_]\w*)*)\s*(?:\+=|-=|\*=|\/=|\/\/=|%=|\*\*=|=)(?!=)|(?:[A-Za-z_]\w*\s*\([^)]*\)|[A-Za-z_]\w*\s*\[[^\]]+\])\s*$)/.test(t);
}
function scanPythonLine(line: string): CodeSpan[] {
  const out: CodeSpan[] = [];
  const re = /(\s+|#[^\n]*|(?:r|u|b|f|fr|rf)?(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_]\w*\b|==|!=|<=|>=|:=|\*\*|\/\/|->|[+\-*/%=<>!&|^~]+)/g;
  let at = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) });
    const token = m[0]; let cls: TokenClass | undefined;
    if (/^\s+$/.test(token)) cls = undefined;
    else if (token.startsWith("#")) cls = "comment";
    else if (/^(?:[rubf]{0,2})["']/.test(token)) cls = "string";
    else if (/^\d/.test(token)) cls = "num";
    else if (/^[A-Za-z_]\w*$/.test(token)) cls = PYTHON_KEYWORDS.has(token) ? "kw" : PYTHON_BUILTINS.has(token) ? "fn" : undefined;
    else if (/^(?:==|!=|<=|>=|:=|\*\*|\/\/|->|[+\-*/%=<>!&|^~]+)$/.test(token)) cls = "op";
    out.push(cls ? { text: token, cls } : { text: token }); at = re.lastIndex;
  }
  if (at < line.length) out.push({ text: line.slice(at) });
  return out;
}

/** Découpe une ligne en segments colorés. L'indentation et les espaces restent des segments sans classe. */
export function scanLine(line: string, ctx: HighlightContext): CodeSpan[] {
  if (ctx.mode === "script" && isPythonLine(line)) return scanPythonLine(line);
  const out: CodeSpan[] = [];
  const push = (text: string, cls?: TokenClass) => { if (text) out.push(cls ? { text, cls } : { text }); };
  const trimmed = line.trimStart();
  if ((trimmed.startsWith("#") && !COLOR.test(trimmed)) || trimmed.startsWith("//")) {
    push(line.slice(0, line.length - trimmed.length));
    push(trimmed, "comment");
    return out;
  }

  const script = ctx.mode === "script";
  let i = 0;
  let wordIndex = 0;
  let prevWord = "";
  let expectCommand = script;
  let afterFunction = false;
  let repeatHeader = false;
  const firstWord = script ? WORD.exec(trimmed)?.[0] : undefined;
  const oopLine = Boolean(firstWord) && OOP_WORDS.has(norm(firstWord!));
  while (i < line.length) {
    const rest = line.slice(i);
    const ch = line[i];
    if (/\s/.test(ch)) {
      let j = i;
      while (j < line.length && /\s/.test(line[j])) j++;
      push(line.slice(i, j)); i = j; continue;
    }
    if (CLOSERS[ch]) { // chaîne : les interpolations {$variable} sont colorées à part
      const close = CLOSERS[ch];
      let j = i + 1;
      while (j < line.length && line[j] !== close) j += line[j] === "\\" && j + 1 < line.length ? 2 : 1;
      const end = Math.min(line.length, j + 1);
      const body = line.slice(i, end);
      let k = 0;
      const re = /\{[^{}]*\}/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(body))) { push(body.slice(k, m.index), "string"); push(m[0], "interp"); k = m.index + m[0].length; }
      push(body.slice(k), "string");
      i = end; wordIndex++; expectCommand = false; prevWord = ""; continue;
    }
    const color = COLOR.exec(rest);
    if (color) { push(color[0], "color"); i += color[0].length; wordIndex++; continue; }
    const variable = VARIABLE.exec(rest);
    if (variable) { push(variable[0], "var"); i += variable[0].length; wordIndex++; expectCommand = false; prevWord = ""; continue; }
    const number = NUMBER.exec(rest);
    if (number && (i === 0 || !/[\p{L}\p{N}_]/u.test(line[i - 1]))) {
      push(number[0], "num"); i += number[0].length; wordIndex++;
      if (repeatHeader) expectCommand = true; // « repeter 3 commande … » (le mot « fois » est facultatif)
      continue;
    }
    const word = WORD.exec(rest);
    if (word) {
      const text = word[0];
      const lower = text.toLocaleLowerCase();
      let cls: TokenClass | undefined;
      if (!script) {
        const n = norm(text);
        cls = BK_KEYWORDS.has(n) ? "kw" : BK_TYPES.has(n) ? "type" : BK_VALUES.has(n) ? "const" : undefined;
      } else if (afterFunction) {
        cls = "fn"; afterFunction = false;
      } else if (prevWord === "quand" || prevWord === "when") {
        cls = SCRIPT_EVENTS.has(lower) || lower.startsWith("touche") || lower.startsWith("key") ? "event" : undefined;
      } else if (oopLine && OOP_WORDS.has(norm(lower))) {
        cls = "kw";
      } else if (oopLine && OOP_NAME_AFTER.has(norm(prevWord))) {
        cls = "type";
      } else if (oopLine && OOP_MEMBER_AFTER.has(norm(prevWord))) {
        cls = "fn";
      } else if (SCRIPT_KEYWORDS.has(lower)) {
        cls = "kw";
      } else if (expectCommand && (ctx.functions.has(lower) || ctx.isCommand(lower))) {
        cls = ctx.isCommand(lower) ? "cmd" : "fn";
      } else if (SCRIPT_CONSTANTS.has(lower)) {
        cls = "const";
      } else if (ctx.functions.has(lower) && (prevWord === "appeler" || prevWord === "call")) {
        cls = "fn";
      }
      if (script) {
        if (FUNCTION_WORDS.has(lower) && wordIndex === 0) afterFunction = true;
        if (BRANCH_WORDS.has(lower)) expectCommand = true;
        else if (repeatHeader && (lower === "fois" || lower === "times")) expectCommand = true;
        else if (REPEAT_WORDS.has(lower)) { repeatHeader = true; expectCommand = false; }
        else { if (cls === "cmd" || cls === "fn") repeatHeader = false; expectCommand = false; }
      }
      push(text, cls); i += text.length; wordIndex++; prevWord = lower; continue;
    }
    // opérateurs et ponctuation
    let j = i + 1;
    while (j < line.length && !/[\s"'“«$\p{L}\p{N}_]/u.test(line[j])) j++;
    const symbol = line.slice(i, j);
    if (OPERATORS.has(symbol)) {
      push(symbol, "op");
      if (script && symbol === "=" && wordIndex === 1) expectCommand = true; // « $x = commande args »
      prevWord = symbol;
    } else push(symbol);
    i = j; wordIndex++;
  }
  return out;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
export const escapeHtml = (text: string) => text.replace(/[&<>]/g, (c) => ESCAPES[c]);

export function spansToHtml(spans: readonly CodeSpan[]): string {
  return spans.map((s) => (s.cls ? `<span class="tk-${s.cls}">${escapeHtml(s.text)}</span>` : escapeHtml(s.text))).join("");
}

/**
 * HTML complet : une ligne = un bloc <span class="hl-line">. `marks` ajoute hl-error / hl-warning sur la ligne fautive.
 * Une ligne vide contient un espace de largeur nulle pour garder sa hauteur.
 */
export function highlightCode(source: string, ctx: HighlightContext, marks: readonly CodeLineMark[] = []): string {
  const severity = new Map<number, "error" | "warning">();
  for (const m of marks) if (severity.get(m.line) !== "error") severity.set(m.line, m.severity === "warning" ? "warning" : "error");
  const python = ctx.mode === "script" ? findPythonLines(source, (w) => ctx.functions.has(w) || ctx.isCommand(w)).lines : new Set<number>();
  let state: ScanState = { depth: 0, triple: null };
  return source.split("\n").map((raw, index) => {
    const line = raw.replace(/\r$/, "");
    const cls = severity.get(index + 1);
    let spans: CodeSpan[];
    if (python.has(index)) {
      const open = state.triple;
      const next = scanState(line, state);
      if (open) {
        const end = line.indexOf(open);
        spans = end < 0 ? [{ text: line, cls: "string" }] : [{ text: line.slice(0, end + 3), cls: "string" }, ...scanPythonLine(line.slice(end + 3))];
      } else {
        const at = next.triple ? line.indexOf(next.triple) : -1;
        spans = at >= 0 ? [...scanPythonLine(line.slice(0, at)), { text: line.slice(at), cls: "string" }] : scanPythonLine(line);
      }
      state = next;
    } else spans = scanLine(line, ctx);
    const html = line ? spansToHtml(spans) : "\u200b";
    return `<span class="hl-line${cls ? ` hl-${cls}` : ""}">${html}</span>`;
  }).join("");
}

/** Faut-il ajouter un niveau d'indentation après cette ligne (touche Entrée) ? */
export function opensBlock(line: string, mode: CodeMode): boolean {
  const t = line.trim();
  if (!t || t.startsWith("#") || t.startsWith("//")) return false;
  if (t.endsWith(":")) return true;
  if (mode === "script") return /^(quand|when|fonction|function|fn|toutes\s+les|chaque|every)(\s|$)/iu.test(t);
  const first = norm(t.split(/\s+/)[0]);
  return BK_BLOCK_WORDS.has(first) && !/\bquand on clique\b/iu.test(t) && !t.includes(" : ");
}

/** Bascule le commentaire « # » sur les lignes données et retourne les nouvelles lignes. */
export function toggleComment(lines: readonly string[]): string[] {
  const filled = lines.filter((l) => l.trim());
  const allCommented = filled.length > 0 && filled.every((l) => /^\s*(#|\/\/)/.test(l));
  if (allCommented) return lines.map((l) => l.replace(/^(\s*)(?:#|\/\/) ?/, "$1"));
  const at = filled.length ? Math.min(...filled.map((l) => l.length - l.trimStart().length)) : 0;
  return lines.map((l) => (l.trim() ? `${l.slice(0, at)}# ${l.slice(at)}` : l));
}
