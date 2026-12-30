// Opérations d'édition pures (Entrée, Tab, Retour arrière, commentaire) : { value, start, end } → { from, to, text, selStart, selEnd } | null.
// Le composant applique le résultat via execCommand pour conserver la pile d'annulation du navigateur.
// BERKIOS impose 2 espaces par niveau et refuse les tabulations (E_TAB) : Tab insère donc toujours des espaces.
export const INDENT = "  ";

const lineStartOf = (v, i) => v.lastIndexOf("\n", i - 1) + 1;
const lineEndOf = (v, i) => { const j = v.indexOf("\n", i); return j < 0 ? v.length : j; };
const leading = (line) => /^[ ]*/.exec(line)[0];

/** Entrée : conserve l'indentation de la ligne courante ; un niveau de plus après une ligne qui se termine par « : ». */
export function onEnter({ value, start, end }) {
  const ls = lineStartOf(value, start);
  const before = value.slice(ls, start);
  let indent = leading(before);
  if (/:\s*$/.test(before)) indent += INDENT;
  const text = "\n" + indent;
  return { from: start, to: end, text, selStart: start + text.length, selEnd: start + text.length };
}

function transformLines({ value, start, end }, fn) {
  const from = lineStartOf(value, start);
  // Une sélection qui se termine en début de ligne n'inclut pas cette dernière ligne.
  const effEnd = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const to = lineEndOf(value, effEnd);
  const lines = value.slice(from, to).split("\n");
  const out = lines.map(fn);
  const text = out.map((o) => o.line).join("\n");
  const firstDelta = out[0].delta, totalDelta = out.reduce((a, o) => a + o.delta, 0);
  const selStart = Math.max(from, start + firstDelta);
  const selEnd = Math.max(selStart, end + totalDelta);
  return { from, to, text, selStart, selEnd };
}

/** Tab / Maj+Tab. Sans sélection multi-lignes : insère jusqu'au prochain multiple de 2 (ou retire un niveau avec Maj). */
export function onTab({ value, start, end }, shift = false) {
  const multi = value.slice(start, end).includes("\n");
  if (!shift && !multi) {
    const col = start - lineStartOf(value, start);
    const text = " ".repeat(INDENT.length - (col % INDENT.length));
    return { from: start, to: end, text, selStart: start + text.length, selEnd: start + text.length };
  }
  if (!shift) return transformLines({ value, start, end }, (line) => (line === "" ? { line, delta: 0 } : { line: INDENT + line, delta: INDENT.length }));
  return transformLines({ value, start, end }, (line) => {
    const n = Math.min(leading(line).length, INDENT.length);
    return { line: line.slice(n), delta: -n };
  });
}

/** Retour arrière dans l'indentation : supprime jusqu'au niveau précédent. Retourne null pour le comportement normal. */
export function onBackspace({ value, start, end }) {
  if (start !== end || start === 0) return null;
  const ls = lineStartOf(value, start), before = value.slice(ls, start);
  if (before.length === 0 || /[^ ]/.test(before)) return null;
  const n = before.length % INDENT.length || INDENT.length;
  return { from: start - n, to: start, text: "", selStart: start - n, selEnd: start - n };
}

/** Ctrl+/ : commente (« // ») ou décommente les lignes sélectionnées. */
export function toggleComment({ value, start, end }) {
  const from = lineStartOf(value, start);
  const effEnd = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const lines = value.slice(from, lineEndOf(value, effEnd)).split("\n");
  const code = lines.filter((l) => l.trim() !== "");
  if (!code.length) return null;
  const allCommented = code.every((l) => /^\s*\/\//.test(l));
  if (allCommented) {
    return transformLines({ value, start, end }, (line) => {
      const m = /^(\s*)\/\/ ?/.exec(line);
      return m ? { line: m[1] + line.slice(m[0].length), delta: -(m[0].length - m[1].length) } : { line, delta: 0 };
    });
  }
  const col = Math.min(...code.map((l) => leading(l).length));
  return transformLines({ value, start, end }, (line) => (line.trim() === "" ? { line, delta: 0 } : { line: line.slice(0, col) + "// " + line.slice(col), delta: 3 }));
}

/** Numéro de ligne (1-based) et colonne (1-based) d'un décalage. */
export function positionOf(value, offset) {
  const before = value.slice(0, offset);
  const line = before.split("\n").length;
  return { line, col: offset - (before.lastIndexOf("\n") + 1) + 1 };
}
/** Décalage d'une ligne / colonne (1-based), borné au texte. */
export function offsetOf(value, line, col = 1) {
  let off = 0;
  for (let i = 1; i < line; i++) { const j = value.indexOf("\n", off); if (j < 0) return value.length; off = j + 1; }
  return Math.min(off + Math.max(col - 1, 0), lineEndOf(value, off));
}
