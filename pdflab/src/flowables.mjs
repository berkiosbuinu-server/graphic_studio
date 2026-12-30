// pdfLab — éléments de mise en page (équivalent de reportlab.platypus.flowables) : Flowable, Spacer, sauts, KeepTogether, HRFlowable, Image…
import { PdfLabError, LayoutError, fmt } from "./utils.mjs";
import { toColor, colors } from "./colors.mjs";
import { loadImage } from "./images.mjs";
import { getFont } from "./fonts.mjs";
import { ParagraphStyle, getSampleStyleSheet } from "./styles.mjs";

/** Classe de base : surcharger wrap(availW, availH) → [largeur, hauteur] et draw() (origine en bas à gauche). */
export class Flowable {
  constructor() { this.width = 0; this.height = 0; this.hAlign = "LEFT"; this.vAlign = "BOTTOM"; this.spaceBefore = 0; this.spaceAfter = 0; this.keepWithNext = false; this.canv = null; }
  wrap(availWidth, availHeight) { return [this.width, this.height]; }
  draw() {}
  split(availWidth, availHeight) { return []; }
  getSpaceBefore() { return this.spaceBefore || 0; }
  getSpaceAfter() { return this.spaceAfter || 0; }
  minWidth() { return this.width || 0; }
  wrapOn(canv, availWidth, availHeight) { this.canv = canv; const r = this.wrap(availWidth, availHeight); this._wrapped = r; return r; }
  drawOn(canv, x, y, _sW = 0) {
    this.canv = canv;
    if (_sW) {
      const a = String(this.hAlign || "LEFT").toUpperCase();
      if (a === "CENTER" || a === "CENTRE") x += _sW / 2; else if (a === "RIGHT") x += _sW;
    }
    canv.saveState(); canv.translate(x, y); this.draw(); canv.restoreState();
  }
}

export class Spacer extends Flowable {
  constructor(width = 0, height = 0) { super(); this.width = width; this.height = height; }
  wrap(aw, ah) { return [this.width, this.height]; }
}

export class PageBreak extends Flowable { wrap() { return [0, 0]; } }
export class PageBreakIfNotEmpty extends PageBreak {}
export class FrameBreak extends Flowable { wrap() { return [0, 0]; } }
/** Saute de page si la hauteur restante dans le cadre est inférieure à `height`. */
export class CondPageBreak extends Flowable { constructor(height) { super(); this.height = height; } wrap() { return [0, 0]; } }
/** Change le modèle de page à partir de la page suivante. */
export class NextPageTemplate extends Flowable { constructor(pt) { super(); this.pt = pt; } wrap() { return [0, 0]; } }
/** Décale le cadre à gauche/à droite : Indenter(12) … Indenter(-12). */
export class Indenter extends Flowable { constructor(left = 0, right = 0) { super(); this.left = left; this.right = right; } wrap() { return [0, 0]; } }
/** Fonction exécutée au moment du rendu (ex. signet, plan) : new AnchorFlowable((canv, doc) => …). */
export class ActionFlowable extends Flowable { constructor(action) { super(); this.action = action; } wrap() { return [0, 0]; } }

/** Place le contenu sur une seule page si possible (sinon saut de page préalable). */
export class KeepTogether extends Flowable {
  constructor(flowables, maxHeight = null) { super(); this._content = (Array.isArray(flowables) ? flowables : [flowables]).filter(Boolean); this.maxHeight = maxHeight; }
  _measure(aw, ah) {
    let h = 0, w = 0, prev = 0; const items = [];
    this._content.forEach((f, i) => {
      const [fw, fh] = f.wrapOn(this.canv, aw, 1e9);
      const sb = i === 0 ? 0 : Math.max(f.getSpaceBefore() - prev, 0);
      h += sb; items.push({ f, y: h, fw, fh }); h += fh; prev = f.getSpaceAfter(); w = Math.max(w, fw);
    });
    return { w, h, items };
  }
  wrap(aw, ah) { const m = this._measure(aw, ah); this._m = m; this.width = m.w; this.height = m.h; return [m.w, m.h]; }
  split(aw, ah) {
    const m = this._measure(aw, ah);
    if (m.h <= ah || (this.maxHeight && m.h > this.maxHeight)) return m.h <= ah ? [] : [...this._content];
    return [new CondPageBreak(m.h), ...this._content];
  }
  draw() {
    const m = this._m, H = this.height;
    for (const it of m.items) it.f.drawOn(this.canv, 0, H - it.y - it.fh, m.w - it.fw);
  }
}

export class HRFlowable extends Flowable {
  constructor({ width = "80%", thickness = 1, lineCap = "round", color = colors.lightgrey, spaceBefore = 1, spaceAfter = 1, hAlign = "CENTER", vAlign = "BOTTOM", dash = null } = {}) {
    super(); Object.assign(this, { widthSpec: width, thickness, lineCap, color: toColor(color), spaceBefore, spaceAfter, hAlign, vAlign, dash });
  }
  wrap(aw) {
    const w = typeof this.widthSpec === "string" && this.widthSpec.endsWith("%") ? (aw * parseFloat(this.widthSpec)) / 100 : Number(this.widthSpec);
    this.width = w; this.height = this.thickness; return [w, this.thickness];
  }
  draw() {
    const c = this.canv; c.saveState(); c.setLineWidth(this.thickness); c.setLineCap({ butt: 0, round: 1, square: 2 }[this.lineCap] ?? 1);
    c.setStrokeColor(this.color); if (this.dash) c.setDash(this.dash);
    const y = this.thickness / 2; c.line(0, y, this.width, y); c.restoreState();
  }
}

/**
 * Image(source, width?, height?, { kind: "direct" | "proportional" | "bound", hAlign })
 * source : octets JPEG/PNG, data URL ou PdfImage. « bound » réduit l'image pour qu'elle tienne dans le cadre.
 */
export class Image extends Flowable {
  constructor(source, width = null, height = null, options = {}) {
    super();
    if (width && typeof width === "object") { options = width; width = null; }
    this.img = loadImage(source);
    this.kind = options.kind || "direct"; this.hAlign = options.hAlign || "CENTER";
    let w = width, h = height; const ar = this.img.width / this.img.height;
    if (this.kind === "proportional" || this.kind === "bound") { if (w != null && h == null) h = w / ar; else if (h != null && w == null) w = h * ar; else if (w != null && h != null) { const s = Math.min(w / this.img.width, h / this.img.height); w = this.img.width * s; h = this.img.height * s; } }
    this.drawWidth = w ?? this.img.width; this.drawHeight = h ?? this.img.height;
    if (w != null && h == null) this.drawHeight = w / ar; if (h != null && w == null) this.drawWidth = h * ar;
    this._w0 = this.drawWidth; this._h0 = this.drawHeight;
    if (options.spaceBefore !== undefined) this.spaceBefore = options.spaceBefore; if (options.spaceAfter !== undefined) this.spaceAfter = options.spaceAfter;
  }
  wrap(aw, ah) {
    let w = this._w0, h = this._h0;
    if (this.kind === "bound") { const s = Math.min(1, aw / w, ah / h); w *= s; h *= s; }
    this.drawWidth = w; this.drawHeight = h; this.width = w; this.height = h; return [w, h];
  }
  draw() { this.canv.drawImage(this.img, 0, 0, this.drawWidth, this.drawHeight); }
}

/** Texte préformaté (espaces et retours à la ligne respectés, police à chasse fixe conseillée). */
export class Preformatted extends Flowable {
  constructor(text, style = null, bulletText = null, dedent = 0, maxLineLength = null) {
    super();
    this.style = style || getSampleStyleSheet().Code;
    let lines = String(text).replace(/\t/g, "    ").split(/\r\n|\r|\n/);
    while (lines.length && !lines[0].trim()) lines.shift(); while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (dedent) lines = lines.map((l) => l.slice(dedent));
    if (maxLineLength) lines = lines.flatMap((l) => { const o = []; for (let i = 0; i < Math.max(1, l.length); i += maxLineLength) o.push(l.slice(i, i + maxLineLength)); return o; });
    this.lines = lines; this.bulletText = bulletText;
  }
  getSpaceBefore() { return this.style.spaceBefore; }
  getSpaceAfter() { return this.style.spaceAfter; }
  wrap(aw) {
    const s = this.style; this._aw = aw;
    this.width = aw - s.leftIndent - s.rightIndent; this.height = this.lines.length * s.leading + 2 * (s.borderPadding || 0);
    return [aw, this.height];
  }
  split(aw, ah) {
    const s = this.style, bp = 2 * (s.borderPadding || 0), n = Math.floor((ah - bp) / s.leading);
    if (n <= 0 || n >= this.lines.length) return [];
    const mk = (lines, st) => { const p = new Preformatted("", st); p.lines = lines; return p; };
    return [mk(this.lines.slice(0, n), this.style), mk(this.lines.slice(n), this.style.clone({ spaceBefore: 0 }))];
  }
  draw() {
    const c = this.canv, s = this.style, bp = s.borderPadding || 0, H = this.height, w = this._aw - s.leftIndent - s.rightIndent;
    if (s.backColor || (s.borderWidth && s.borderColor)) {
      c.saveState();
      if (s.backColor) c.setFillColor(s.backColor);
      if (s.borderWidth && s.borderColor) { c.setStrokeColor(s.borderColor); c.setLineWidth(s.borderWidth); }
      const r = s.borderRadius || 0, x = s.leftIndent - bp;
      if (r) c.roundRect(x, 0, w + 2 * bp, H, r, s.borderWidth && s.borderColor ? 1 : 0, s.backColor ? 1 : 0); else c.rect(x, 0, w + 2 * bp, H, s.borderWidth && s.borderColor ? 1 : 0, s.backColor ? 1 : 0);
      c.restoreState();
    }
    c.setFont(s.fontName, s.fontSize, s.leading); c.setFillColor(s.textColor);
    const f = getFont(s.fontName); const [asc] = f.getAscentDescent(s.fontSize);
    let y = H - bp - asc;
    for (const l of this.lines) { c.drawString(s.leftIndent, y, l); y -= s.leading; }
  }
}
export class XPreformatted extends Preformatted {}

export class DrawingFlowable extends Flowable {
  /** Flowable dessiné par une fonction : new DrawingFlowable(largeur, hauteur, (canvas, largeur, hauteur) => { … }) */
  constructor(width, height, fn) { super(); this.width = width; this.height = height; this.fn = fn; }
  wrap() { return [this.width, this.height]; }
  draw() { this.fn(this.canv, this.width, this.height); }
}
