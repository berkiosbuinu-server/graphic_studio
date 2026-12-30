/**
 * Styles de cellules lus directement dans le paquet OOXML (v0.7.244).
 *
 * SheetJS (édition communautaire) ne renvoie ni la police, ni l'alignement, ni les couleurs des cellules, et ignore
 * les cellules vides simplement colorées — or ce sont elles qui dessinent les bandeaux et fonds d'une interface Excel.
 * Ce module relit `xl/styles.xml` et les attributs `s` des cellules/lignes de la feuille, en texte pur (sans
 * dépendance, utilisable dans le navigateur). Aucune formule ni macro n'est évaluée.
 */
import { resolveColor, parseCellAddress } from './sheet-layout.mjs';

/** Index de couleurs « indexed » les plus courants (0-15) ; 64 = texte automatique, 65 = fond automatique. */
const INDEXED = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff'];

function attributesOf(text) {
  const out = {};
  for (const match of String(text).matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[match[1]] = match[2];
  return out;
}

function colorOf(attrs, palette) {
  if (!attrs) return null;
  const tint = Number(attrs.tint) || 0;
  if (attrs.rgb) return resolveColor(attrs.rgb, palette, tint);
  if (attrs.theme !== undefined) return resolveColor(Number(attrs.theme), palette, tint);
  if (attrs.indexed !== undefined) { const index = Number(attrs.indexed); return index === 64 ? '#000000' : index === 65 ? '#ffffff' : (INDEXED[index] ?? null); }
  return null;
}

/** Style de trait OOXML → rendu CSS (épaisseur en px, style de trait). */
const BORDER_LOOK = {
  thin: [1, 'solid'], medium: [2, 'solid'], thick: [3, 'solid'], hair: [1, 'dotted'], dotted: [1, 'dotted'],
  dashed: [1, 'dashed'], mediumDashed: [2, 'dashed'], dashDot: [1, 'dashed'], dashDotDot: [1, 'dashed'],
  mediumDashDot: [2, 'dashed'], mediumDashDotDot: [2, 'dashed'], slantDashDot: [2, 'dashed'], double: [3, 'double'],
};
/** @returns {{ width:number, style:'solid'|'dashed'|'dotted'|'double', color:string }|null} */
export function borderLook(side) {
  if (!side?.style || side.style === 'none') return null;
  const [width, style] = BORDER_LOOK[side.style] ?? [1, 'solid'];
  return { width, style, color: side.color || '#000000' };
}

const block = (xml, tag) => new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? '';

/** Formats numériques intégrés dont le rendu diffère du format « Standard » (dates, pourcentages, milliers). */
const BUILTIN_FORMATS = { 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 22: 'dd/mm/yyyy hh:mm', 2: '0.00', 1: '0' };

/**
 * @returns {{ xfs: Array<{ font: object, fill: object, border: object, locked: boolean, alignment: object, numberFormat: string|null }> }}
 *   Un élément par style de cellule (`cellXfs`), indexé par l'attribut `s` des cellules.
 */
export function parseStyles(stylesXml, palette = null) {
  const xml = String(stylesXml ?? '');
  const fonts = [...block(xml, 'fonts').matchAll(/<font\b[^>]*?(?:\/>|>([\s\S]*?)<\/font>)/g)].map((m) => {
    const body = m[1] ?? '';
    const bold = /<b(?:\s+val="([^"]*)")?\s*\/>/.exec(body);
    const italic = /<i(?:\s+val="([^"]*)")?\s*\/>/.exec(body);
    const sz = Number(/<sz\s+val="([\d.]+)"/.exec(body)?.[1]);
    return {
      name: /<name\s+val="([^"]*)"/.exec(body)?.[1] ?? null,
      sz: Number.isFinite(sz) && sz > 0 ? sz : null,
      bold: Boolean(bold) && (bold[1] === undefined || bold[1] === '1' || bold[1] === 'true'),
      italic: Boolean(italic) && (italic[1] === undefined || italic[1] === '1' || italic[1] === 'true'),
      underline: /<u(?:\s+val="(?!none)[^"]*")?\s*\/>/.test(body),
      colorHex: colorOf(attributesOf(/<color\b([^>]*)\/?>/.exec(body)?.[1] ?? ''), palette),
    };
  });
  const fills = [...block(xml, 'fills').matchAll(/<fill\b[^>]*?(?:\/>|>([\s\S]*?)<\/fill>)/g)].map((m) => {
    const body = m[1] ?? '';
    const pattern = /<patternFill\b([^>]*?)(?:\/>|>([\s\S]*?)<\/patternFill>)/.exec(body);
    const patternType = attributesOf(pattern?.[1] ?? '').patternType ?? null;
    return { patternType, fgHex: patternType === 'solid' ? colorOf(attributesOf(/<fgColor\b([^>]*)\/?>/.exec(pattern?.[2] ?? '')?.[1] ?? ''), palette) : null };
  });
  const borders = [...block(xml, 'borders').matchAll(/<border\b[^>]*?(?:\/>|>([\s\S]*?)<\/border>)/g)].map((m) => {
    const body = m[1] ?? '';
    const out = {};
    for (const side of ['left', 'right', 'top', 'bottom']) {
      const node = new RegExp(`<${side}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${side}>)`).exec(body);
      const style = node ? attributesOf(node[1]).style : null;
      if (style && style !== 'none') {
        const color = colorOf(attributesOf(/<color\b([^>]*)\/?>/.exec(node[2] ?? '')?.[1] ?? ''), palette) ?? '#000000';
        const look = borderLook({ style, color });
        out[side] = { style, color, width: look.width, css: look.style };
      }
    }
    return out;
  });
  const customFormats = new Map([...block(xml, 'numFmts').matchAll(/<numFmt\b([^>]*?)\/?>/g)].map((m) => { const a = attributesOf(m[1]); return [a.numFmtId, a.formatCode]; }));
  const xfs = [...block(xml, 'cellXfs').matchAll(/<xf\b([^>]*?)(?:\/>|>([\s\S]*?)<\/xf>)/g)].map((m) => {
    const a = attributesOf(m[1]);
    const alignment = attributesOf(/<alignment\b([^>]*?)\/?>/.exec(m[2] ?? '')?.[1] ?? '');
    const protection = attributesOf(/<protection\b([^>]*?)\/?>/.exec(m[2] ?? '')?.[1] ?? '');
    return {
      font: fonts[Number(a.fontId)] ?? {},
      border: borders[Number(a.borderId)] ?? {},
      // Cellule déverrouillée (`locked="0"`) : dans une feuille protégée, c'est la zone où l'utilisateur saisit.
      locked: !(protection.locked === '0' || protection.locked === 'false'),
      fill: fills[Number(a.fillId)] ?? { patternType: null, fgHex: null },
      alignment: { horizontal: alignment.horizontal ?? null, vertical: alignment.vertical ?? null, wrapText: alignment.wrapText === '1' || alignment.wrapText === 'true', indent: Number(alignment.indent) || 0 },
      numberFormat: customFormats.get(a.numFmtId) ?? BUILTIN_FORMATS[a.numFmtId] ?? null,
    };
  });
  return { xfs };
}

/** Attribut `s` (index de style) de chaque cellule déclarée dans la feuille, y compris les cellules vides. */
export function readCellStyleIndexes(sheetXml) {
  const out = new Map();
  const xml = String(sheetXml ?? '');
  const start = xml.indexOf('<sheetData');
  if (start < 0) return out;
  for (const match of xml.slice(start).matchAll(/<c\s([^>]*?)\/?>/g)) {
    const a = attributesOf(match[1]);
    if (a.r && a.s !== undefined && a.s !== '0') out.set(a.r, Number(a.s));
  }
  return out;
}

/** Style de ligne (`<row s=".." customFormat="1">`) : il colore toute la ligne, même sans cellule déclarée. */
export function readRowStyleIndexes(sheetXml) {
  const out = new Map();
  const xml = String(sheetXml ?? '');
  const start = xml.indexOf('<sheetData');
  if (start < 0) return out;
  for (const match of xml.slice(start).matchAll(/<row\s([^>]*?)\/?>/g)) {
    const a = attributesOf(match[1]);
    if (a.r && a.s !== undefined && (a.customFormat === '1' || a.customFormat === 'true') && a.s !== '0') out.set(Number(a.r), Number(a.s));
  }
  return out;
}

/** Style par défaut d'une colonne (`<col style="..">`) : il colore la colonne entière, comme un fond d'interface. */
export function readColumnStyleIndexes(sheetXml) {
  const out = [];
  const colsBlock = /<cols\b[^>]*>([\s\S]*?)<\/cols>/.exec(String(sheetXml ?? ''))?.[1] ?? '';
  for (const match of colsBlock.matchAll(/<col\s([^>]*?)\/?>/g)) {
    const a = attributesOf(match[1]);
    if (a.style !== undefined && a.style !== '0' && Number(a.min) >= 1) out.push({ min: Number(a.min), max: Number(a.max), style: Number(a.style) });
  }
  return out;
}

const columnLetters = (n) => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const isWhite = (hex) => !hex || /^#f{6}$/i.test(hex);
const PLAIN_FONT = (font) => ({ name: font.name ?? null, sz: font.sz ?? null, bold: Boolean(font.bold), italic: Boolean(font.italic), underline: Boolean(font.underline), colorHex: font.colorHex ?? null });
const hasBorder = (border) => Boolean(border && (border.left || border.right || border.top || border.bottom));
/** Feuille protégée (`<sheetProtection sheet="1">`) : seules les cellules déverrouillées y sont modifiables. */
export function isSheetProtected(sheetXml) { return /<sheetProtection\b[^>]*\bsheet="(?:1|true)"/.test(String(sheetXml ?? '')); }

/**
 * Applique les styles lus dans le paquet aux cellules d'une feuille déjà lue par SheetJS.
 *   - `cell.style` est complété (police, couleur, fond, alignement, bordures, verrouillage) ;
 *   - `blankFills` : cellules vides à fond coloré seul (absentes de SheetJS) ;
 *   - `blankCells` : cellules vides À BORDURES ou DÉVERROUILLÉES (cases de saisie, filets pointillés, cadres) ;
 *   - `rowBands` : lignes entières colorées via un style de ligne.
 * @returns {{ styled: number, sheetProtected: boolean, blankFills: Array<{address:string, to:string, fill:string}>, blankCells: Array<{address:string, border?:object, unlocked?:boolean, inputCandidate?:boolean, fill?:string, alignment?:object, font?:object, numberFormat?:string|null}>, rowBands: Array<{row:number, fill:string}>, colBands: Array<{min:number, max:number, fill:string}> }}
 */
export function applyPackageStyles(sheet, sheetXml, styles) {
  const indexes = readCellStyleIndexes(sheetXml);
  const result = { styled: 0, sheetProtected: isSheetProtected(sheetXml), blankFills: [], blankCells: [], rowBands: [], colBands: [] };
  const blanks = [];
  // Une zone de recherche Excel peut être une cellule vide, blanche et verrouillée
  // (ex. les champs G6 et I6 de FACTURE AUTOMATISEE.xlsm), placée juste au-dessus
  // d'un tableau et pilotée par les macros des boutons. Elle ne doit pas disparaître
  // sous prétexte qu'Excel la marque « locked ».
  const populatedRows = new Map();
  for (const [address] of Object.entries(sheet.cells || {})) {
    const pos = parseCellAddress(address);
    if (pos) populatedRows.set(pos.row, (populatedRows.get(pos.row) || 0) + 1);
  }
  const tableHeaderRows = [...populatedRows.entries()]
    .filter(([, count]) => count >= 4)
    .map(([row]) => row);
  const toolbarRows = new Set();
  for (const headerRow of tableHeaderRows) {
    for (let row = Math.max(1, headerRow - 4); row < headerRow; row++) toolbarRows.add(row);
  }
  for (const [address, index] of indexes) {
    const xf = styles.xfs[index];
    if (!xf) continue;
    const cell = sheet.cells?.[address];
    const bordered = hasBorder(xf.border);
    const unlocked = xf.locked === false;
    if (cell) {
      cell.style = { ...(cell.style && typeof cell.style === 'object' ? cell.style : {}), font: { ...(cell.style?.font ?? {}), ...PLAIN_FONT(xf.font) }, fill: { ...(cell.style?.fill ?? {}), patternType: xf.fill.patternType, fgHex: xf.fill.fgHex }, alignment: { ...(cell.style?.alignment ?? {}), ...xf.alignment }, ...(bordered ? { border: xf.border } : {}), ...(unlocked ? { locked: false } : {}) };
      if (!cell.numberFormat && xf.numberFormat) cell.numberFormat = xf.numberFormat;
      result.styled++;
    } else if (bordered || unlocked || (xf.fill.patternType === 'solid' && isWhite(xf.fill.fgHex) && toolbarRows.has(parseCellAddress(address)?.row))) {
      const toolbarInputCandidate = !bordered && !unlocked && xf.fill.patternType === 'solid' && isWhite(xf.fill.fgHex) && toolbarRows.has(parseCellAddress(address)?.row);
      if (result.blankCells.length < 20000) result.blankCells.push({ address, ...(bordered ? { border: xf.border } : {}), ...(unlocked ? { unlocked: true } : {}), ...(toolbarInputCandidate ? { inputCandidate: true } : {}), ...(xf.fill.patternType === 'solid' && !isWhite(xf.fill.fgHex) ? { fill: xf.fill.fgHex } : {}), alignment: xf.alignment, font: PLAIN_FONT(xf.font), numberFormat: xf.numberFormat ?? null });
    } else if (xf.fill.patternType === 'solid' && !isWhite(xf.fill.fgHex)) {
      const pos = parseCellAddress(address);
      if (pos) blanks.push({ ...pos, fill: xf.fill.fgHex });
    }
  }
  // Suites horizontales de cellules vides de même couleur → un seul enregistrement { address, to, fill }.
  blanks.sort((a, b) => a.row - b.row || a.col - b.col);
  for (const blank of blanks) {
    const last = result.blankFills[result.blankFills.length - 1];
    if (last && last.fill === blank.fill && last.row === blank.row && last.endCol + 1 === blank.col) { last.endCol = blank.col; last.to = `${columnLetters(blank.col)}${blank.row}`; continue; }
    result.blankFills.push({ address: `${columnLetters(blank.col)}${blank.row}`, to: `${columnLetters(blank.col)}${blank.row}`, fill: blank.fill, row: blank.row, endCol: blank.col });
  }
  for (const run of result.blankFills) { delete run.row; delete run.endCol; }
  for (const [row, index] of readRowStyleIndexes(sheetXml)) {
    const xf = styles.xfs[index];
    if (xf?.fill.patternType === 'solid' && !isWhite(xf.fill.fgHex)) result.rowBands.push({ row, fill: xf.fill.fgHex });
  }
  for (const range of readColumnStyleIndexes(sheetXml)) {
    const xf = styles.xfs[range.style];
    if (xf?.fill.patternType === 'solid' && !isWhite(xf.fill.fgHex)) result.colBands.push({ min: range.min, max: range.max, fill: xf.fill.fgHex });
  }
  return result;
}

/**
 * Range le résultat de `applyPackageStyles` dans le modèle de feuille (un seul endroit pour le CLI, le desktop et le Studio).
 */
export function attachPackageStyles(sheet, applied) {
  if (!sheet || !applied) return sheet;
  if (applied.blankFills?.length) sheet.blankFills = applied.blankFills.slice(0, 20000);
  if (applied.blankCells?.length) sheet.blankCells = applied.blankCells.slice(0, 20000);
  if (applied.rowBands?.length) sheet.rowBands = applied.rowBands;
  if (applied.colBands?.length) sheet.colBands = applied.colBands;
  if (applied.sheetProtected) sheet.protected = true;
  return sheet;
}
