// BERKIOS GRAPHIC Studio — mise en forme PAR PARAGRAPHE de la zone de texte (retraits, alignement, espacements).
// Module sans DOM. Les retraits sont exprimés comme l'utilisateur les voit, depuis le bord gauche de la zone :
// « 1re ligne » et « lignes suivantes » (2e, 3e…). En CSS : margin-left = lignes suivantes,
// text-indent = 1re ligne − lignes suivantes.

export interface ParagraphFormat {
  /** cm depuis le bord gauche. */
  first: number;
  /** cm depuis le bord gauche (2e ligne et suivantes). */
  following: number;
  /** cm depuis le bord droit. */
  right: number;
  /** Espace avant / après, en points. */
  before: number;
  after: number;
}

const UNIT_CM: Record<string, number> = { cm: 1, mm: 0.1, in: 2.54, pt: 2.54 / 72, px: 2.54 / 96 };
const round = (n: number): number => Math.round(n * 100) / 100 || 0;

/** « 21.3pt », « 1cm »… vers des centimètres (0 si vide ou unité relative). */
export function lengthToCm(value: string): number {
  const m = /^\s*(-?(?:\d+(?:\.\d+)?|\.\d+))\s*(cm|mm|in|pt|px)?\s*$/i.exec(value || "");
  return m ? round(Number(m[1]) * UNIT_CM[(m[2] || "px").toLowerCase()]) : 0;
}

export function readParagraphFormat(style: { marginLeft: string; marginRight: string; marginTop: string; marginBottom: string; textIndent: string }): ParagraphFormat {
  const following = lengthToCm(style.marginLeft);
  const pt = (v: string) => round(lengthToCm(v) / UNIT_CM.pt);
  return { following, first: round(following + lengthToCm(style.textIndent)), right: lengthToCm(style.marginRight), before: pt(style.marginTop), after: pt(style.marginBottom) };
}

/** Propriétés CSS à poser pour les seuls réglages fournis (les autres restent inchangés). */
export function paragraphCss(current: ParagraphFormat, change: Partial<ParagraphFormat>): Record<string, string> {
  const f = { ...current, ...change };
  const limit = (n: number, min: number, max: number) => round(Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0)));
  const css: Record<string, string> = {};
  if (change.first !== undefined || change.following !== undefined) {
    const following = limit(f.following, 0, 15), first = limit(f.first, 0, 15);
    css["margin-left"] = `${following}cm`;
    css["text-indent"] = `${round(first - following)}cm`;
  }
  if (change.right !== undefined) css["margin-right"] = `${limit(f.right, 0, 15)}cm`;
  if (change.before !== undefined) css["margin-top"] = `${limit(f.before, 0, 200)}pt`;
  if (change.after !== undefined) css["margin-bottom"] = `${limit(f.after, 0, 200)}pt`;
  return css;
}
