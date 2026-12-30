// pdfLab — unités et formats de page (équivalent de reportlab.lib.units et reportlab.lib.pagesizes)
// Toutes les longueurs sont en points PDF (1/72 pouce).
export const inch = 72;
export const cm = inch / 2.54;
export const mm = cm * 0.1;
export const pica = inch / 6;
export const point = 1;
export const toLength = (value, unit = point) => value * unit;

export const A0 = [2380, 3368];
export const A1 = [1684, 2380];
export const A2 = [1190, 1684];
export const A3 = [842, 1190];
export const A4 = [595.2755905511812, 841.8897637795277];
export const A5 = [419.5275590551181, 595.2755905511812];
export const A6 = [297.6377952755906, 419.5275590551181];
export const B4 = [708.6614173228347, 1000.6299212598426];
export const B5 = [498.89763779527556, 708.6614173228347];
export const LETTER = [612, 792];
export const letter = LETTER;
export const LEGAL = [612, 1008];
export const legal = LEGAL;
export const ELEVENSEVENTEEN = [792, 1224];
export const TABLOID = ELEVENSEVENTEEN;

/** Renvoie le format en orientation paysage (largeur ≥ hauteur). */
export function landscape(pagesize) { const [w, h] = pagesize; return w >= h ? [w, h] : [h, w]; }
/** Renvoie le format en orientation portrait (hauteur ≥ largeur). */
export function portrait(pagesize) { const [w, h] = pagesize; return h >= w ? [w, h] : [h, w]; }

export const PAGE_SIZES = { A0, A1, A2, A3, A4, A5, A6, B4, B5, LETTER, LEGAL, TABLOID };
/** « A4 », "letter", "A4 paysage"… → [largeur, hauteur]. */
export function resolvePageSize(spec) {
  if (Array.isArray(spec) && spec.length === 2) return [Number(spec[0]), Number(spec[1])];
  const s = String(spec || "A4").trim();
  const m = /^(\S+)(?:\s+(landscape|paysage|portrait))?$/i.exec(s);
  const base = PAGE_SIZES[(m ? m[1] : s).toUpperCase()] || A4;
  const o = m && m[2] ? m[2].toLowerCase() : "";
  return o === "landscape" || o === "paysage" ? landscape(base) : o === "portrait" ? portrait(base) : base.slice();
}
