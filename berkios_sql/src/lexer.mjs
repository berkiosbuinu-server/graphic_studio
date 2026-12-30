const WORD = /[\p{L}_][\p{L}\p{N}_]*/uy;
const NUMBER = /\d+(?:\.\d+)?/y;
const PUNCT = new Set([";", "(", ")", ",", "*", ".", "="]);
const OPERATORS = [">=", "<=", "<>", "!=", ">", "<"];
export function tokenize(source) {
  const out = []; let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (source.startsWith("--", i)) {
      const end = source.indexOf("\n", i + 2);
      i = end < 0 ? source.length : end + 1;
      continue;
    }
    if (source.startsWith("/*", i)) {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) throw new SyntaxError("Commentaire multi-ligne non terminé.");
      i = end + 2;
      continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    const op = OPERATORS.find(value => source.startsWith(value, i));
    if (op) { out.push({ type: "operator", value: op }); i += op.length; continue; }
    if (PUNCT.has(c)) { out.push({ type: c, value: c }); i++; continue; }
    if (c === '"' || c === "'") {
      const q = c; let value = ""; i++;
      while (i < source.length) {
        if (source[i] === q && source[i + 1] === q) { value += q; i += 2; continue; }
        if (source[i] === q) break;
        if (source[i] === "\\" && i + 1 < source.length) { i++; value += source[i++]; }
        else value += source[i++];
      }
      if (source[i] !== q) throw new SyntaxError("Chaîne non terminée.");
      i++; out.push({ type: "string", value }); continue;
    }
    WORD.lastIndex = i; const w = WORD.exec(source);
    if (w) { out.push({ type: "word", value: w[0] }); i = WORD.lastIndex; continue; }
    NUMBER.lastIndex = i; const n = NUMBER.exec(source);
    if (n) { out.push({ type: "number", value: n[0] }); i = NUMBER.lastIndex; continue; }
    throw new SyntaxError(`Caractère inattendu à la position ${i}: ${c}`);
  }
  return out;
}
