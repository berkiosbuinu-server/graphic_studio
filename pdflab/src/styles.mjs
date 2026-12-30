// pdfLab — styles de paragraphe et feuille de styles (équivalent de reportlab.lib.styles / reportlab.lib.enums)
import { toColor, colors } from "./colors.mjs";

export const TA_LEFT = 0;
export const TA_CENTER = 1;
export const TA_RIGHT = 2;
export const TA_JUSTIFY = 4;

const PARA_DEFAULTS = {
  fontName: "Helvetica", fontSize: 10, leading: 12, leftIndent: 0, rightIndent: 0, firstLineIndent: 0, alignment: TA_LEFT,
  spaceBefore: 0, spaceAfter: 0, bulletFontName: "Helvetica", bulletFontSize: 10, bulletIndent: 0, textColor: colors.black,
  backColor: null, wordWrap: null, borderWidth: 0, borderPadding: 0, borderColor: null, borderRadius: null,
  allowWidows: 1, allowOrphans: 0, textTransform: null, endDots: null, splitLongWords: 1, underlineWidth: 0.05, strikeWidth: 0.05,
  bulletAnchor: "start", justifyLastLine: 0, justifyBreaks: 0, keepWithNext: 0, outlineLevel: 0, bulletColor: null,
};

/**
 * Style de paragraphe. new ParagraphStyle("Nom", { parent: autreStyle, fontSize: 12, … })
 * Les propriétés non fournies sont héritées du parent (copiées à la création), sinon des valeurs par défaut.
 */
export class ParagraphStyle {
  constructor(name, parentOrProps = null, props = null) {
    let parent = null, own = {};
    if (parentOrProps instanceof ParagraphStyle) { parent = parentOrProps; own = props || {}; }
    else { own = { ...(parentOrProps || {}), ...(props || {}) }; parent = own.parent || null; delete own.parent; }
    const base = parent ? parent.toObject() : PARA_DEFAULTS;
    Object.assign(this, base);
    this.name = name; this.parent = parent;
    for (const [k, v] of Object.entries(own)) this[k] = v;
    if (own.leading === undefined && own.fontSize !== undefined) this.leading = own.fontSize * 1.2;
    if (own.bulletFontSize === undefined && own.fontSize !== undefined && !parent) this.bulletFontSize = own.fontSize;
    this.textColor = toColor(this.textColor, colors.black);
    if (this.backColor) this.backColor = toColor(this.backColor);
    if (this.borderColor) this.borderColor = toColor(this.borderColor);
    if (this.bulletColor) this.bulletColor = toColor(this.bulletColor);
  }
  toObject() { const o = {}; for (const k of Object.keys(PARA_DEFAULTS)) o[k] = this[k]; return o; }
  /** Copie avec modifications : style.clone({ alignment: TA_CENTER }). */
  clone(overrides = {}, name = this.name) { return new ParagraphStyle(name, this, overrides); }
  /** Alias ReportLab. */
  get alignmentName() { return ["left", "center", "right", "", "justify"][this.alignment] || "left"; }
}

export class StyleSheet1 {
  constructor() { Object.defineProperty(this, "byName", { value: {}, enumerable: false }); }
  add(style, alias = null) {
    this.byName[style.name] = style; this[style.name] = style;
    if (alias) { this.byName[alias] = style; this[alias] = style; }
    return this;
  }
  get(name) { const s = this.byName[name]; if (!s) throw new Error(`Style « ${name} » inconnu.`); return s; }
  has(name) { return name in this.byName; }
  names() { return Object.keys(this.byName); }
}

/** Feuille de styles standard : Normal, BodyText, Italic, Heading1–6, Title, Bullet, Definition, Code. */
export function getSampleStyleSheet() {
  const ss = new StyleSheet1();
  const normal = new ParagraphStyle("Normal", { fontName: "Helvetica", fontSize: 10, leading: 12 });
  ss.add(normal);
  ss.add(new ParagraphStyle("BodyText", normal, { spaceBefore: 6 }));
  ss.add(new ParagraphStyle("Italic", ss.BodyText, { fontName: "Helvetica-Oblique" }));
  ss.add(new ParagraphStyle("Heading1", normal, { fontName: "Helvetica-Bold", fontSize: 18, leading: 22, spaceAfter: 6, keepWithNext: 1, outlineLevel: 0 }), "h1");
  ss.add(new ParagraphStyle("Heading2", normal, { fontName: "Helvetica-Bold", fontSize: 14, leading: 18, spaceBefore: 12, spaceAfter: 6, keepWithNext: 1, outlineLevel: 1 }), "h2");
  ss.add(new ParagraphStyle("Heading3", normal, { fontName: "Helvetica-BoldOblique", fontSize: 12, leading: 14, spaceBefore: 12, spaceAfter: 6, keepWithNext: 1, outlineLevel: 2 }), "h3");
  ss.add(new ParagraphStyle("Heading4", normal, { fontName: "Helvetica-BoldOblique", fontSize: 10, leading: 12, spaceBefore: 10, spaceAfter: 4, keepWithNext: 1, outlineLevel: 3 }), "h4");
  ss.add(new ParagraphStyle("Heading5", normal, { fontName: "Helvetica-BoldOblique", fontSize: 9, leading: 10.8, spaceBefore: 8, spaceAfter: 4, keepWithNext: 1, outlineLevel: 4 }), "h5");
  ss.add(new ParagraphStyle("Heading6", normal, { fontName: "Helvetica-BoldOblique", fontSize: 7, leading: 8.4, spaceBefore: 6, spaceAfter: 2, keepWithNext: 1, outlineLevel: 5 }), "h6");
  ss.add(new ParagraphStyle("Title", normal, { fontName: "Helvetica-Bold", fontSize: 18, leading: 22, alignment: TA_CENTER, spaceAfter: 6 }));
  ss.add(new ParagraphStyle("Bullet", normal, { firstLineIndent: 0, spaceBefore: 3 }));
  ss.add(new ParagraphStyle("Definition", normal, { firstLineIndent: 0, leftIndent: 36, bulletIndent: 0, spaceBefore: 6, bulletFontName: "Helvetica-BoldOblique" }));
  ss.add(new ParagraphStyle("Code", normal, { fontName: "Courier", fontSize: 8, leading: 8.8, firstLineIndent: 0, leftIndent: 36 }));
  ss.add(new ParagraphStyle("UnorderedList", normal, { bulletFontName: "Helvetica" }));
  ss.add(new ParagraphStyle("OrderedList", normal, { bulletFontName: "Helvetica" }));
  return ss;
}

/** Racourci ReportLab : le style de tableau est une simple liste de commandes (voir tables.mjs). */
export class TableStyle {
  constructor(cmds = [], parent = null) { this._cmds = [...(parent ? parent._cmds : []), ...cmds]; }
  add(...cmd) { this._cmds.push(cmd); return this; }
  getCommands() { return this._cmds; }
}
