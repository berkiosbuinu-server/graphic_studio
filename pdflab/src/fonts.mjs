// pdfLab — polices : 14 polices standard PDF (métriques exactes), familles, largeur de texte
// (équivalent de reportlab.pdfbase.pdfmetrics). Les polices TrueType sont dans ttf.mjs.
import { PdfLabError } from "./utils.mjs";
import { STD_FONT_DATA } from "./fontdata.mjs";

/** Unicode → octet WinAnsi (cp1252). Les caractères hors jeu sont dégradés (accents retirés), sinon « ? ». */
const WIN_HIGH = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
const SPACE_LIKE = new Set([0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000]);
const FALLBACK = { 0x2212: "-", 0x2192: "->", 0x2190: "<-", 0x21d2: "=>", 0x2264: "<=", 0x2265: ">=", 0x2260: "!=", 0x2713: "v", 0x2714: "v", 0x2715: "x", 0x00a0: " ", 0x2010: "-", 0x2011: "-", 0x2012: "-", 0x2015: "-", 0x200b: "", 0x200c: "", 0x200d: "", 0xfeff: "", 0x2028: " ", 0x2029: " ", 0x25cf: "•", 0x25aa: "•", 0x2023: "•" };

export function unicodeToWinAnsi(text) {
  let out = "";
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) { out += String.fromCharCode(c); continue; }
    if (WIN_HIGH[c] !== undefined) { out += String.fromCharCode(WIN_HIGH[c]); continue; }
    if (SPACE_LIKE.has(c)) { out += " "; continue; }
    if (FALLBACK[c] !== undefined) { out += unicodeToWinAnsi(FALLBACK[c]); continue; }
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base !== ch && base.length && base.charCodeAt(0) < 0x80) { out += base; continue; }
    out += "?";
  }
  return out;
}

export class Font {
  constructor(name) { this.name = name; this.ascent = 750; this.descent = -250; this.bold = false; this.italic = false; this.family = name; }
  /** Largeur du texte en points pour la taille donnée. */
  stringWidth(text, size) { return this.measure(text) * size / 1000; }
  getAscentDescent(size) { return [this.ascent * size / 1000, this.descent * size / 1000]; }
}

export class StdFont extends Font {
  constructor(name) {
    super(name);
    const d = STD_FONT_DATA[name];
    if (!d) throw new PdfLabError(`Police standard inconnue : « ${name} ».`);
    this.w = d.w; this.ascent = d.asc; this.descent = d.desc;
    this.symbolic = name === "Symbol" || name === "ZapfDingbats";
    this.isStd = true;
    this.bold = /Bold/.test(name); this.italic = /Italic|Oblique/.test(name);
    this.family = name.split("-")[0].replace("Times", "Times-Roman");
  }
  encode(text) { return this.symbolic ? Array.from(String(text), (ch) => String.fromCharCode(ch.charCodeAt(0) & 255)).join("") : unicodeToWinAnsi(text); }
  /** Largeur en 1/1000 em. */
  measure(text) {
    const s = this.encode(text);
    let t = 0;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); t += c >= 32 ? this.w[c - 32] || 0 : 0; }
    return t;
  }
  charWidth(code) { return code >= 32 ? this.w[code - 32] || 0 : 0; }
  /** Opérande PDF pour Tj : chaîne littérale échappée. */
  textToPdf(text) { return pdfLiteral(this.encode(text)); }
  /** Crée l'objet police dans le document. */
  embed(doc) {
    const enc = this.symbolic ? "" : " /Encoding /WinAnsiEncoding";
    return doc.add(`<< /Type /Font /Subtype /Type1 /BaseFont /${this.name}${enc} >>`);
  }
}

export function pdfLiteral(bin) {
  let o = "(";
  for (let i = 0; i < bin.length; i++) {
    const c = bin.charCodeAt(i);
    if (c === 40 || c === 41 || c === 92) o += "\\" + String.fromCharCode(c);
    else if (c < 32 || c > 126) o += "\\" + c.toString(8).padStart(3, "0");
    else o += bin[i];
  }
  return o + ")";
}

const registry = new Map();      // nom → Font
const families = new Map();      // famille (minuscules) → { normal, bold, italic, boldItalic }
const aliases = new Map();       // nom minuscule → nom canonique

export const STANDARD_FONT_NAMES = Object.keys(STD_FONT_DATA);

function ensureStd(name) {
  if (!registry.has(name) && STD_FONT_DATA[name]) registry.set(name, new StdFont(name));
}

/** Enregistre une police personnalisée (TTFont). */
export function registerFont(font) {
  if (!(font instanceof Font)) throw new PdfLabError("registerFont attend un objet police (TTFont…).");
  registry.set(font.name, font);
  aliases.set(font.name.toLowerCase(), font.name);
}

/** Déclare une famille : registerFontFamily("DejaVu", { normal, bold, italic, boldItalic }) — noms de polices enregistrées. */
export function registerFontFamily(family, variants = {}) {
  const normal = variants.normal || family;
  const entry = { normal, bold: variants.bold || normal, italic: variants.italic || normal, boldItalic: variants.boldItalic || variants.bold || variants.italic || normal };
  families.set(String(family).toLowerCase(), entry);
  for (const n of new Set(Object.values(entry))) families.set(String(n).toLowerCase(), entry);
}

for (const [fam, n, b, i, bi] of [
  ["Helvetica", "Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"],
  ["Courier", "Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"],
  ["Times-Roman", "Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"],
]) registerFontFamily(fam, { normal: n, bold: b, italic: i, boldItalic: bi });
families.set("times", families.get("times-roman"));
families.set("arial", families.get("helvetica"));
families.set("sans-serif", families.get("helvetica"));
families.set("serif", families.get("times-roman"));
families.set("monospace", families.get("courier"));
for (const n of STANDARD_FONT_NAMES) aliases.set(n.toLowerCase(), n);
aliases.set("times", "Times-Roman"); aliases.set("arial", "Helvetica"); aliases.set("arial-bold", "Helvetica-Bold");

export function getFont(name) {
  let f = registry.get(name);
  if (f) return f;
  const canon = aliases.get(String(name).toLowerCase());
  if (canon) { ensureStd(canon); f = registry.get(canon); if (f) return f; }
  throw new PdfLabError(`Police inconnue : « ${name} ». Polices disponibles : ${getRegisteredFontNames().join(", ")}.`);
}
export function getRegisteredFontNames() { return [...new Set([...STANDARD_FONT_NAMES, ...registry.keys()])]; }
export function isFontRegistered(name) { try { getFont(name); return true; } catch { return false; } }

/** Largeur d'un texte (équivalent de pdfmetrics.stringWidth). */
export function stringWidth(text, fontName, fontSize) { return getFont(fontName).stringWidth(text, fontSize); }
export function getAscentDescent(fontName, fontSize) { return getFont(fontName).getAscentDescent(fontSize); }

/** Variante gras/italique d'une police (utilisée par <b> et <i> dans les paragraphes). */
export function fontVariant(fontName, bold, italic) {
  const fam = families.get(String(fontName).toLowerCase()) || families.get(getFont(fontName).family.toLowerCase());
  if (!fam) return fontName;
  const cur = getFont(fontName);
  const wantBold = bold === undefined ? cur.bold : bold, wantItalic = italic === undefined ? cur.italic : italic;
  const pick = wantBold && wantItalic ? fam.boldItalic : wantBold ? fam.bold : wantItalic ? fam.italic : fam.normal;
  return isFontRegistered(pick) ? pick : fontName;
}

export const pdfmetrics = { stringWidth, getFont, registerFont, registerFontFamily, getAscentDescent, getRegisteredFontNames, standardFonts: STANDARD_FONT_NAMES };
