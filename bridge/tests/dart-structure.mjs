// Contrôle structurel minimal du Dart généré (Flutter n'est pas disponible dans la CI de l'archive) :
// délimiteurs équilibrés hors chaînes et commentaires. Ce n'est PAS un compilateur : `flutter analyze` reste nécessaire.
export function checkDartStructure(source) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  let i = 0, line = 1;
  const fail = (message) => ({ ok: false, message: `${message} (ligne ${line})` });
  while (i < source.length) {
    const c = source[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === "/" && source[i + 1] === "/") { while (i < source.length && source[i] !== "\n") i++; continue; }
    if (c === "/" && source[i + 1] === "*") { const end = source.indexOf("*/", i + 2); if (end < 0) return fail("commentaire non terminé"); for (const ch of source.slice(i, end)) if (ch === "\n") line++; i = end + 2; continue; }
    if (c === "'" || c === '"') {
      const triple = source.startsWith(c.repeat(3), i);
      const quote = triple ? c.repeat(3) : c;
      const raw = source[i - 1] === "r";
      i += quote.length;
      let closed = false;
      while (i < source.length) {
        if (!raw && source[i] === "\\") { if (source[i + 1] === "\n") line++; i += 2; continue; }
        if (source.startsWith(quote, i)) { i += quote.length; closed = true; break; }
        if (source[i] === "\n") { if (!triple) return fail("chaîne non terminée"); line++; }
        i++;
      }
      if (!closed) return fail("chaîne non terminée");
      continue;
    }
    if (c === "(" || c === "[" || c === "{") stack.push({ c, line });
    else if (c === ")" || c === "]" || c === "}") {
      const top = stack.pop();
      if (!top || top.c !== pairs[c]) return fail(`« ${c} » inattendu`);
    }
    i++;
  }
  if (stack.length) return { ok: false, message: `« ${stack[stack.length - 1].c} » ouvert ligne ${stack[stack.length - 1].line} jamais fermé` };
  return { ok: true };
}

// Portée des méthodes privées : une méthode « _nom(...) » appelée dans une classe doit être déclarée dans CETTE classe (ou au niveau du fichier).
// Dart ne partage pas les membres privés entre classes : `_num` défini dans le canevas de jeu mais appelé dans l'application ne compile pas
// (erreur « The method '_num' isn't defined for the type … »). Contrôle heuristique, ce n'est pas un compilateur : `flutter analyze` reste nécessaire.
function maskDart(src) {
  let out = ""; let i = 0; const n = src.length; const blank = (s) => s.replace(/[^\n]/g, " ");
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { let j = src.indexOf("\n", i); if (j < 0) j = n; out += " ".repeat(j - i); i = j; continue; }
    if (c === "/" && src[i + 1] === "*") { let j = src.indexOf("*/", i + 2); j = j < 0 ? n : j + 2; out += blank(src.slice(i, j)); i = j; continue; }
    if (c === "'" || c === '"') {
      const raw = i > 0 && src[i - 1] === "r"; const q = src.startsWith(c.repeat(3), i) ? c.repeat(3) : c; let j = i + q.length;
      while (j < n) { if (!raw && src[j] === "\\") { j += 2; continue; } if (src.startsWith(q, j)) { j += q.length; break; } j++; }
      out += blank(src.slice(i, j)); i = j; continue;
    }
    out += c; i++;
  }
  return out;
}
function memberNames(body) {
  const names = new Set(); let d = 0, p = 0, buf = "";
  const grab = (header) => {
    let h = header.trim(); if (!h) return; h = h.split("=>")[0];
    const eq = h.indexOf("="); const call = /(\w+)\s*\(/.exec(h);
    if (call && (eq < 0 || call.index < eq)) names.add(call[1]);
    const field = /(\w+)\s*(?:=|;|$)/.exec(h.replace(/\n/g, " ").replace(/=.*$/s, "")); if (field) names.add(field[1]);   // champ, y compris de type fonction
    for (const t of h.matchAll(/\b(?:final|var|late)\s+[\w<>?,\s]*?\b(\w+)\s*(?:=|;|$)/g)) names.add(t[1]);
  };
  for (const ch of body) {
    if (ch === "(") p++; else if (ch === ")") p--;
    if (p === 0 && ch === "{") { if (d === 1) { grab(buf); buf = ""; } d++; if (d === 1) buf = ""; continue; }
    if (p === 0 && ch === "}") { d--; if (d === 1) buf = ""; continue; }
    if (d === 1) { buf += ch; if (p === 0 && ch === ";") { grab(buf); buf = ""; } }
  }
  return names;
}
/** @returns {{ok: true} | {ok: false, problems: string[]}} */
export function checkPrivateCallScope(source) {
  const m = maskDart(source); const classes = []; let depth = 0, par = 0, start = null, name = null;
  for (const mo of m.matchAll(/[{}()]|\b(?:abstract\s+|final\s+|base\s+)*(?:class|mixin)\s+(\w+)/g)) {
    const t = mo[0];
    if (t === "(") par++; else if (t === ")") par--;
    else if (t === "{") depth++;
    else if (t === "}") { depth--; if (depth === 0 && start !== null) { classes.push({ name, start, end: mo.index + 1 }); start = null; } }
    else if (depth === 0 && par === 0) { name = mo[1]; start = mo.index; }
  }
  const top = new Set(classes.map((c) => c.name));
  for (const mo of m.matchAll(/^[\w<>?,\[\] ]*\b(_[A-Za-z]\w*)\s*\(/gm)) if (!classes.some((c) => c.start <= mo.index && mo.index < c.end)) top.add(mo[1]);
  const declared = new Map(classes.map((c) => [c.name, memberNames(m.slice(c.start, c.end))]));
  const problems = [];
  for (const c of classes) {
    const body = m.slice(c.start, c.end); const seen = new Map();
    for (const call of body.matchAll(/(?<![.\w$])(_[A-Za-z]\w*)\s*\(/g)) {
      const id = call[1]; if (declared.get(c.name).has(id) || top.has(id)) continue;
      const line = m.slice(0, c.start + call.index).split("\n").length; if (!seen.has(id)) seen.set(id, []); seen.get(id).push(line);
    }
    for (const [id, lines] of seen) {
      const owners = classes.filter((o) => declared.get(o.name).has(id)).map((o) => o.name);
      problems.push(`${c.name} : ${id}() appelé ligne ${lines[0]} (${lines.length} appel(s)) mais déclaré seulement dans ${owners.length ? owners.join(", ") : "aucune classe"}`);
    }
  }
  return problems.length ? { ok: false, problems } : { ok: true };
}
