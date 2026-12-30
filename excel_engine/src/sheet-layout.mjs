/**
 * Géométrie réelle des feuilles Excel (v0.7.244).
 *
 * Excel ancre les images, formes et groupes sur des cellules (`from` / `to` + décalages en EMU). Pour poser chaque
 * composant « à sa place » il faut donc connaître les VRAIES largeurs de colonnes et hauteurs de lignes de la feuille :
 * l'ancienne grille fictive (64 × 24 px) décalait tout objet dès qu'une colonne était élargie, masquée ou qu'une ligne
 * avait une hauteur personnalisée.
 *
 * Module pur, sans dépendance (ni `node:*`) : utilisable dans le Studio web, le desktop et le CLI. Rien n'est exécuté ;
 * les parties XML sont seulement lues comme du texte.
 *
 * Conversions (police par défaut Calibri 11, « largeur du chiffre » = 7 px, comme Excel) :
 *   - largeur stockée (`<col width>`) → pixels : arrondi(largeur × 7) — la valeur stockée inclut déjà le remplissage ;
 *   - hauteur de ligne en points → pixels : points × 96 / 72 ;
 *   - EMU → pixels : EMU / 9525.
 */

export const EMU_PER_PX = 9525;
export const NAVIGATION_MODES = Object.freeze(['auto', 'manual']);
const MAX_DIGIT_WIDTH = 7;
const MAX_COLUMN = 16384;

/** Mode de navigation demandé à l'import : « auto » (barre latérale générée) ou « manual » (interface telle qu'importée). */
export function normalizeNavigationMode(value, fallback = 'auto') {
  const text = String(value ?? '').trim().toLowerCase();
  if (['manual', 'manuel', 'manuelle', 'none', 'aucune', 'sans-barre'].includes(text)) return 'manual';
  if (['auto', 'automatique', 'sidebar', 'barre'].includes(text)) return 'auto';
  return fallback;
}

export const columnWidthToPx = (width) => Math.round(Number(width) * MAX_DIGIT_WIDTH);
export const pointsToPx = (points) => Math.round(Number(points) * 96 / 72 * 100) / 100;

function attributesOf(text) {
  const out = {};
  for (const match of String(text).matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[match[1]] = match[2];
  return out;
}
const flag = (value) => value === '1' || value === 'true';

/**
 * Lit, dans le XML d'une feuille, ce qui détermine ses dimensions : `sheetFormatPr`, `cols` et les lignes qui
 * s'écartent de la hauteur par défaut. Le résultat est sérialisable (conservé tel quel dans le projet).
 */
export function parseSheetGeometry(sheetXml) {
  const xml = String(sheetXml ?? '');
  const format = attributesOf(/<sheetFormatPr\b([^>]*)>/.exec(xml)?.[1] ?? '');
  const defaultRowPt = Number(format.defaultRowHeight) > 0 ? Number(format.defaultRowHeight) : 15;
  let defaultColPx;
  if (format.defaultColWidth !== undefined && format.defaultColWidth !== '') defaultColPx = columnWidthToPx(format.defaultColWidth);
  else {
    // Sans largeur par défaut explicite, Excel arrondit « baseColWidth × 7 + 5 » au multiple de 8 px supérieur.
    const base = Number(format.baseColWidth) > 0 ? Number(format.baseColWidth) : 8;
    defaultColPx = Math.ceil((base * MAX_DIGIT_WIDTH + 5) / 8) * 8;
  }
  const cols = [];
  const colsBlock = /<cols\b[^>]*>([\s\S]*?)<\/cols>/.exec(xml)?.[1] ?? '';
  for (const match of colsBlock.matchAll(/<col\s([^>]*?)\/?>/g)) {
    const a = attributesOf(match[1]);
    const min = Number(a.min), max = Number(a.max);
    if (!(min >= 1) || !(max >= min)) continue;
    const hidden = flag(a.hidden);
    const px = a.width !== undefined ? columnWidthToPx(a.width) : defaultColPx;
    cols.push({ min, max: Math.min(max, MAX_COLUMN), px: hidden ? 0 : px, hidden });
  }
  const rows = [];
  const rowsStart = xml.indexOf('<sheetData');
  const sheetData = rowsStart >= 0 ? xml.slice(rowsStart) : '';
  for (const match of sheetData.matchAll(/<row\s([^>]*?)\/?>/g)) {
    const a = attributesOf(match[1]);
    const r = Number(a.r);
    if (!(r >= 1)) continue;
    const hidden = flag(a.hidden);
    if (a.ht === undefined && !hidden) continue; // hauteur par défaut : rien à retenir
    rows.push({ r, px: hidden ? 0 : (a.ht !== undefined ? pointsToPx(a.ht) : pointsToPx(defaultRowPt)), hidden });
  }
  const view = attributesOf(/<sheetView\b([^>]*)>/.exec(xml)?.[1] ?? '');
  return {
    defaultColPx, defaultRowPx: pointsToPx(defaultRowPt), defaultRowsHidden: flag(format.zeroHeight),
    cols, rows,
    zoomScale: Number(view.zoomScale) > 0 ? Number(view.zoomScale) : 100,
    showGridLines: view.showGridLines !== '0',
  };
}

/**
 * Axes cumulés d'une feuille. Les indices sont ceux d'OOXML pour les ancrages : colonnes et lignes à partir de 0.
 *   left(c) : abscisse (px) du bord gauche de la colonne c ; top(r) : ordonnée du bord haut de la ligne r.
 */
export function createAxes(geometry) {
  const g = geometry ?? {};
  const defaultCol = Number.isFinite(g.defaultColPx) ? g.defaultColPx : 64;
  const defaultRow = g.defaultRowsHidden ? 0 : (Number.isFinite(g.defaultRowPx) ? g.defaultRowPx : 20);
  const colRanges = [...(g.cols ?? [])].sort((a, b) => a.min - b.min);
  const rowList = [...(g.rows ?? [])].sort((a, b) => a.r - b.r);
  const colWidth = (c) => { for (const range of colRanges) if (c + 1 >= range.min && c + 1 <= range.max) return range.px; return defaultCol; };
  const rowHeight = (r) => {
    let lo = 0, hi = rowList.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; const row = rowList[mid]; if (row.r === r + 1) return row.px; if (row.r < r + 1) lo = mid + 1; else hi = mid - 1; }
    return defaultRow;
  };
  const left = (c) => {
    if (c <= 0) return 0;
    let sum = c * defaultCol;
    for (const range of colRanges) {
      const overlap = Math.min(range.max, c) - range.min + 1;
      if (overlap > 0) sum += (range.px - defaultCol) * overlap;
    }
    return sum;
  };
  const top = (r) => {
    if (r <= 0) return 0;
    let sum = r * defaultRow;
    for (const row of rowList) { if (row.r > r) break; sum += row.px - defaultRow; }
    return sum;
  };
  return { left, top, colWidth, rowHeight, geometry: g };
}

/** Axes de repli (grille 64 × 20 px d'Excel par défaut) quand la feuille n'expose pas sa géométrie. */
export function defaultAxes() { return createAxes({ defaultColPx: 64, defaultRowPx: 20, cols: [], rows: [] }); }

const toPx = (emu) => (Number(emu) || 0) / EMU_PER_PX;

/**
 * Rectangle (px, relatif au coin haut-gauche de la feuille) d'un objet de dessin.
 * `twoCellAnchor` : bords calculés depuis les deux cellules d'ancrage ; `oneCellAnchor` : coin + dimensions ;
 * `absoluteAnchor` : position et dimensions absolues. À défaut, on retombe sur la transformation locale (EMU).
 */
export function anchorToRect(object, axes) {
  const from = object?.from, to = object?.to;
  const size = object?.extent ?? (object?.localTransform?.cx ? { cx: object.localTransform.cx, cy: object.localTransform.cy } : null);
  let x = 0, y = 0, width = null, height = null;
  if (object?.anchorType === 'absoluteAnchor' && object.position) {
    x = toPx(object.position.x); y = toPx(object.position.y);
  } else if (from) {
    x = axes.left(from.col) + toPx(from.colOff);
    y = axes.top(from.row) + toPx(from.rowOff);
  }
  if (object?.anchorType === 'twoCellAnchor' && from && to) {
    const x2 = axes.left(to.col) + toPx(to.colOff);
    const y2 = axes.top(to.row) + toPx(to.rowOff);
    if (x2 - x > 0) width = x2 - x;
    if (y2 - y > 0) height = y2 - y;
  }
  if (width === null && size?.cx) width = toPx(size.cx);
  if (height === null && size?.cy) height = toPx(size.cy);
  if (width === null) width = axes.colWidth(from?.col ?? 0) || 64;
  if (height === null) height = axes.rowHeight(from?.row ?? 0) || 20;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, width: Math.max(1, Math.round(width * 100) / 100), height: Math.max(1, Math.round(height * 100) / 100) };
}

export function columnIndex(letters) { return [...String(letters).toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); }
export function parseCellAddress(address) {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(String(address ?? '').trim());
  return m ? { col: columnIndex(m[1]), row: Number(m[2]) } : null;
}
/** « B6:H86 » → rectangle en px. */
export function rangeToRect(range, axes) {
  const [a, b = a] = String(range).split(':');
  const p1 = parseCellAddress(a), p2 = parseCellAddress(b);
  if (!p1 || !p2) return null;
  const c1 = Math.min(p1.col, p2.col), c2 = Math.max(p1.col, p2.col), r1 = Math.min(p1.row, p2.row), r2 = Math.max(p1.row, p2.row);
  const x = axes.left(c1 - 1), y = axes.top(r1 - 1);
  return { x, y, width: axes.left(c2) - x, height: axes.top(r2) - y };
}

/* ------------------------------------------------------------------ actions des boutons dessinés */

const fold = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const singular = (text) => text.replace(/s$/, '');

/** `[0]!Module4.demandermotdepasse` → `{ module: 'Module4', procedure: 'demandermotdepasse' }`. */
export function parseMacroReference(macro) {
  const raw = String(macro ?? '').trim();
  if (!raw) return null;
  const withoutBook = raw.replace(/^'?\[[^\]]*\][^!]*!/, '').replace(/^.*!/, '');
  const parts = withoutBook.split('.');
  const procedure = parts.pop();
  return procedure ? { raw, module: parts.join('.') || null, procedure } : null;
}

const SELECT_SHEET = /(?:Worksheets|Sheets)\(\s*"([^"]+)"\s*\)\s*\.\s*(?:Select|Activate)\b/gi;
const SELECT_CODENAME = /^\s*(\w+)\s*\.\s*(?:Select|Activate)\b/gim;
const SHOW_FORM = /\b(\w+)\s*\.\s*Show\b/gi;
const GUARD = /\b(InputBox|motdepasse|password|mdp)\b/i;
const CALL = /^\s*(?:Call\s+)?([A-Za-z_]\w*)\s*(?:\(\s*\))?\s*$/gim;

/**
 * Cible de navigation d'une macro de bouton, sans exécuter le VBA.
 *   1. corps de la procédure (si fourni) : `Sheets("X").Select/Activate`, `X.Activate`, `frm.Show`, un niveau d'appels imbriqués ;
 *   2. à défaut de code lu : le nom de la procédure égale (au singulier/pluriel près) le nom d'une feuille.
 * Une procédure protégée par saisie de mot de passe n'est jamais câblée automatiquement : la cible reste « candidate ».
 *
 * @param {string} macro référence OOXML de la macro
 * @param {{ sheets: Map<string,string>, forms?: Map<string,string>, procedures?: Map<string,string> }} context
 *        `sheets` : nom de feuille (minuscules) → id d'interface ; `forms` : nom d'UserForm (minuscules) → id ;
 *        `procedures` : nom de procédure (minuscules) → corps VBA.
 */
export function resolveMacroTarget(macro, context) {
  const ref = parseMacroReference(macro);
  if (!ref) return null;
  const sheets = context.sheets ?? new Map(), forms = context.forms ?? new Map(), procedures = context.procedures ?? new Map();
  const find = (map, name) => { if (map.has(String(name).toLowerCase())) return map.get(String(name).toLowerCase()); const key = fold(name); for (const [k, v] of map) if (fold(k) === key) return v; return undefined; };
  const body = procedures.get(ref.procedure.toLowerCase());
  const analyse = (source, depth, seen) => {
    let guarded = GUARD.test(source), target = null, via = null;
    for (const m of source.matchAll(SELECT_SHEET)) { const id = find(sheets, m[1]); if (id) { target = { kind: 'sheet', id, name: m[1] }; via = 'vba-sheet-select'; break; } }
    if (!target) for (const m of source.matchAll(SHOW_FORM)) { const id = find(forms, m[1]); if (id) { target = { kind: 'userform', id, name: m[1] }; via = 'vba-userform-show'; break; } }
    if (!target) for (const m of source.matchAll(SELECT_CODENAME)) { const id = find(sheets, m[1]); if (id) { target = { kind: 'sheet', id, name: m[1] }; via = 'vba-sheet-codename'; break; } }
    if (!target && depth < 2) {
      for (const m of source.matchAll(CALL)) {
        const callee = m[1].toLowerCase();
        if (seen.has(callee) || !procedures.has(callee)) continue;
        seen.add(callee);
        const nested = analyse(procedures.get(callee), depth + 1, seen);
        if (nested.guarded) guarded = true;
        if (nested.target) { target = nested.target; via = `${nested.via}-via-appel`; break; }
      }
    }
    return { target, via, guarded };
  };
  if (body !== undefined) {
    const found = analyse(body, 0, new Set([ref.procedure.toLowerCase()]));
    if (!found.target) return { macro: ref.raw, procedure: ref.procedure, status: 'none', via: 'vba-body', guarded: found.guarded };
    return { macro: ref.raw, procedure: ref.procedure, target: found.target, via: found.via, guarded: found.guarded, status: found.guarded ? 'needs_review' : 'resolved' };
  }
  // Sans code lisible, un nom de procédure évoquant un mot de passe vaut protection : jamais câblée automatiquement.
  if (/motdepasse|password|mdp|login|connexion/i.test(ref.procedure)) return { macro: ref.raw, procedure: ref.procedure, status: 'needs_review', via: 'macro-name', guarded: true };
  const key = singular(fold(ref.procedure));
  for (const [name, id] of sheets) if (singular(fold(name)) === key) return { macro: ref.raw, procedure: ref.procedure, target: { kind: 'sheet', id, name }, via: 'macro-name', guarded: false, status: 'inferred' };
  for (const [name, id] of forms) if (singular(fold(name)) === key) return { macro: ref.raw, procedure: ref.procedure, target: { kind: 'userform', id, name }, via: 'macro-name', guarded: false, status: 'inferred' };
  return { macro: ref.raw, procedure: ref.procedure, status: 'none', via: 'unknown', guarded: false };
}

/* ------------------------------------------------------------------ couleurs du thème */

const THEME_ORDER = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
/** Palette du thème (`xl/theme/theme1.xml`) dans l'ordre des index « theme » d'Excel (0 = fond clair, 1 = texte sombre, …). */
export function parseThemePalette(themeXml) {
  const scheme = /<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/.exec(String(themeXml ?? ''))?.[0];
  if (!scheme) return null;
  const palette = THEME_ORDER.map((name) => {
    const block = new RegExp(`<a:${name}>([\\s\\S]*?)</a:${name}>`).exec(scheme)?.[1] ?? '';
    const hex = /<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/.exec(block)?.[1] ?? /<a:sysClr\b[^>]*lastClr="([0-9A-Fa-f]{6})"/.exec(block)?.[1];
    return hex ? `#${hex.toLowerCase()}` : null;
  });
  return palette.some(Boolean) ? palette : null;
}

/** Applique la teinte d'Excel (-1 … 1) : approximation en RVB (éclaircit vers le blanc, assombrit vers le noir). */
export function applyTint(hex, tint) {
  const t = Number(tint) || 0;
  if (!t || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mapped = channels.map((v) => Math.round(t < 0 ? v * (1 + t) : v * (1 - t) + 255 * t));
  return `#${mapped.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

/** Couleur SheetJS (`{ rgb }` ARGB/RVB, ou index de thème) → « #rrggbb » ; `null` si indéterminée. */
export function resolveColor(color, palette, tint = 0) {
  if (color === null || color === undefined) return null;
  if (typeof color === 'string') {
    const hex = color.replace(/^#/, '');
    if (/^[0-9a-f]{8}$/i.test(hex)) return applyTint(`#${hex.slice(2).toLowerCase()}`, tint);
    if (/^[0-9a-f]{6}$/i.test(hex)) return applyTint(`#${hex.toLowerCase()}`, tint);
    return null;
  }
  if (typeof color === 'number' && palette?.[color]) return applyTint(palette[color], tint);
  return null;
}

const SCHEME_INDEX = { lt1: 0, bg1: 0, dk1: 1, tx1: 1, lt2: 2, bg2: 2, dk2: 3, tx2: 3, accent1: 4, accent2: 5, accent3: 6, accent4: 7, accent5: 8, accent6: 9, hlink: 10, folHlink: 11 };

/**
 * Texte d'une forme de dessin (`a:rPr`) → style de composant BERKIOS.
 * @param {{ sz?:number|null, bold?:boolean, italic?:boolean, underline?:boolean, rgb?:string|null, scheme?:string|null, font?:string|null, align?:string|null }|null} textStyle
 */
export function textStyleToWidgetStyle(textStyle, palette) {
  if (!textStyle) return {};
  const out = {};
  if (Number(textStyle.sz) > 0) out.fontSize = Math.round(Number(textStyle.sz) / 100 * 4 / 3);
  if (textStyle.bold) out.fontWeight = 'bold';
  if (textStyle.italic) out.fontStyle = 'italic';
  if (textStyle.underline) out.textDecoration = 'underline';
  if (textStyle.font && !/^\+/.test(textStyle.font)) out.fontFamily = textStyle.font;
  const color = textStyle.rgb ? resolveColor(textStyle.rgb, palette) : (textStyle.scheme in SCHEME_INDEX ? resolveColor(SCHEME_INDEX[textStyle.scheme], palette) : null);
  if (color) out.color = color;
  if (textStyle.align === 'ctr') out.align = 'center'; else if (textStyle.align === 'r') out.align = 'right';
  return out;
}
