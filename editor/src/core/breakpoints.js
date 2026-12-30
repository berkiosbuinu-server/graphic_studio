// Points d'arrêt : décalage quand des lignes sont insérées ou supprimées avant eux (fonctions pures).

/**
 * `atLine` : insertion → ligne d'origine où le texte a été coupé ; suppression → ligne du curseur après suppression.
 * `delta`  : nombre de lignes ajoutées (>0) ou retirées (<0). Les points d'arrêt sur des lignes supprimées disparaissent.
 */
export function shiftBreakpoints(lines, atLine, delta) {
  const out = new Set();
  for (const l of lines) {
    if (delta > 0) out.add(l > atLine ? l + delta : l);
    else if (delta < 0) { if (l <= atLine) out.add(l); else if (l > atLine - delta) out.add(l + delta); }
    else out.add(l);
  }
  return out;
}

/** Map<fichier, Set<ligne>> ⇄ objet JSON { fichier: [lignes] } (stockage et débogueur). */
export const breakpointsToObject = (map) => Object.fromEntries([...map].filter(([, s]) => s.size).map(([f, s]) => [f, [...s].sort((a, b) => a - b)]));
export const breakpointsFromObject = (obj) => new Map(Object.entries(obj ?? {}).filter(([, v]) => Array.isArray(v)).map(([f, v]) => [f, new Set(v.filter(Number.isInteger))]));
export const breakpointList = (map) => [...map].flatMap(([file, s]) => [...s].map((line) => ({ file, line }))).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
