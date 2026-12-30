// Coloration syntaxique ligne par ligne (BERKIOS CODE .bk et BERKIOS Core .bks). Invariant testé : la concaténation des jetons redonne la ligne.
import { getLexicon } from "./compiler.js";

const CORE_KEYWORDS = new Set([
  "import", "importer", "importar", "agiza", "module", "modulo", "moduli", "type", "tipo", "aina", "fn", "function", "fonction", "funcion", "función", "kazi",
  "let", "sea", "soit", "acha", "return", "retornar", "retourner", "rudisha", "print", "mostrar", "afficher", "onyesha", "if", "si", "ikiwa", "else", "sinon", "sino", "vinginevyo",
  "while", "mientras", "wakati", "tant", "que", "for", "pour", "para", "kwa", "in", "dans", "en", "ndani", "try", "essayer", "intentar", "jaribu", "catch", "capturer", "capturar", "kamata",
  "raise", "lever", "lanzar", "inua", "class", "classe", "clase", "darasa", "interface", "interfaz", "kiolesura", "as", "new", "static", "public", "private", "extends", "implements",
]);
const CONSTANTS = new Set(["true", "false", "vrai", "faux", "verdadero", "falso", "kweli", "uongo", "null", "nul", "nulo", "tupu"]);
const CORE_TYPES = new Set(["Int", "Float", "Text", "Bool", "List", "Map", "Any", "Void", "Result", "Error"]);

const codeWordCache = new Map();
/** Mots-clés BERKIOS CODE d'une langue : tous les mots des alias du lexique, hors mots vides. */
export function codeKeywords(language) {
  if (codeWordCache.has(language)) return codeWordCache.get(language);
  const set = new Set();
  const lex = getLexicon(language);
  const stop = new Set((lex?.raw?.stopwords ?? []).map((w) => String(w).toLocaleLowerCase()));
  for (const aliases of Object.values(lex?.raw?.words ?? {})) for (const alias of aliases) for (const w of String(alias).split(/\s+/)) { const lw = w.toLocaleLowerCase(); if (lw && !stop.has(lw)) set.add(lw); }
  codeWordCache.set(language, set);
  return set;
}

const TOKEN = /("(?:\\.|[^"\\])*"?|«[^»]*»?|'(?:\\.|[^'\\])*'?)|(\/\/.*|#.*)|(\d+(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_]*)|(\s+)|([^\s\p{L}\p{N}_"'«]+|.)/gu;

/** Jetons d'une ligne : [{ t: texte, c: classe }] avec c ∈ str | com | num | kw | con | typ | fn | op | "" */
export function highlightLine(line, engine = "code", language = "fr") {
  if (engine !== "code" && engine !== "core") return line ? [{ t: line, c: "" }] : []; // fichiers texte (json, md…) : pas de coloration
  const kw = engine === "core" ? CORE_KEYWORDS : codeKeywords(language);
  const out = [];
  let m, pos = 0;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(line)) !== null) {
    const [text, str, com, num, word, space] = m;
    let c = "";
    if (str) c = "str"; else if (com) c = "com"; else if (num) c = "num";
    else if (word) {
      const lw = word.toLocaleLowerCase();
      if (CONSTANTS.has(lw)) c = "con";
      else if (kw.has(lw)) c = "kw";
      else if (engine === "core" && (CORE_TYPES.has(word) || /^[A-ZÀ-Ý]/.test(word))) c = "typ";
      else if (engine === "core" && line[m.index + text.length] === "(") c = "fn";
    } else if (!space) c = "op";
    out.push({ t: text, c });
    pos = m.index + text.length;
  }
  if (pos < line.length) out.push({ t: line.slice(pos), c: "" });
  return out;
}
