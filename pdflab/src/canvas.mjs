// pdfLab — Canvas (équivalent de reportlab.pdfgen.canvas.Canvas) : dessin page par page, repère PDF (origine en bas à gauche).
import { PdfLabError, fmt, latin1Bytes, toRad, isNum } from "./utils.mjs";
import { Color, CMYKColor, toColor, colors } from "./colors.mjs";
import { A4, resolvePageSize } from "./units.mjs";
import { getFont, fontVariant, getRegisteredFontNames } from "./fonts.mjs";
import { Encryption } from "./encrypt.mjs";
import { PDFDoc, pdfName, pdfTextString, pdfDate } from "./pdfcore.mjs";
import { loadImage } from "./images.mjs";
import { downloadPdf, printPdf, openPdf, pdfToBlob, pdfToDataUri } from "./browser.mjs";
import { base64Encode } from "./utils.mjs";

export const FILL_NON_ZERO = 0;
export const FILL_EVEN_ODD = 1;
export const PRODUCER = "pdfLab 1.0 (compatible ReportLab) — BERKIOS";

function bezierArcPoints(x1, y1, x2, y2, startAng = 0, extent = 90) {
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
  const n = Math.max(1, Math.ceil(Math.abs(extent) / 90)), frag = extent / n;
  const segs = [];
  for (let i = 0; i < n; i++) {
    const t0 = toRad(startAng + i * frag), t1 = toRad(startAng + (i + 1) * frag), k = (4 / 3) * Math.tan((t1 - t0) / 4);
    segs.push([
      cx + rx * Math.cos(t0), cy + ry * Math.sin(t0),
      cx + rx * (Math.cos(t0) - k * Math.sin(t0)), cy + ry * (Math.sin(t0) + k * Math.cos(t0)),
      cx + rx * (Math.cos(t1) + k * Math.sin(t1)), cy + ry * (Math.sin(t1) - k * Math.cos(t1)),
      cx + rx * Math.cos(t1), cy + ry * Math.sin(t1),
    ]);
  }
  return segs;
}
export { bezierArcPoints as bezierArc };

const KAPPA = 0.5522847498307936;

/** Chemin vectoriel réutilisable (canvas.beginPath()). */
export class PDFPathObject {
  constructor() { this.code = []; this._started = false; this._x = 0; this._y = 0; }
  moveTo(x, y) { this.code.push(`${fmt(x)} ${fmt(y)} m`); this._started = true; this._x = x; this._y = y; return this; }
  lineTo(x, y) { if (!this._started) return this.moveTo(x, y); this.code.push(`${fmt(x)} ${fmt(y)} l`); this._x = x; this._y = y; return this; }
  curveTo(x1, y1, x2, y2, x3, y3) { this.code.push(`${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)} c`); this._x = x3; this._y = y3; this._started = true; return this; }
  close() { this.code.push("h"); return this; }
  rect(x, y, w, h) { this.code.push(`${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re`); this._started = true; return this; }
  arc(x1, y1, x2, y2, startAng = 0, extent = 90) { return this._arc(x1, y1, x2, y2, startAng, extent, false); }
  arcTo(x1, y1, x2, y2, startAng = 0, extent = 90) { return this._arc(x1, y1, x2, y2, startAng, extent, true); }
  _arc(x1, y1, x2, y2, startAng, extent, connect) {
    const segs = bezierArcPoints(x1, y1, x2, y2, startAng, extent);
    if (connect && this._started) this.lineTo(segs[0][0], segs[0][1]); else this.moveTo(segs[0][0], segs[0][1]);
    for (const s of segs) this.curveTo(s[2], s[3], s[4], s[5], s[6], s[7]);
    return this;
  }
  ellipse(x, y, width, height) { return this._ellipse(x, y, x + width, y + height); }
  _ellipse(x1, y1, x2, y2) {
    const segs = bezierArcPoints(x1, y1, x2, y2, 0, 360);
    this.moveTo(segs[0][0], segs[0][1]);
    for (const s of segs) this.curveTo(s[2], s[3], s[4], s[5], s[6], s[7]);
    return this.close();
  }
  circle(xc, yc, r) { return this._ellipse(xc - r, yc - r, xc + r, yc + r); }
  roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    const k = r * (1 - KAPPA), x2 = x + w, y2 = y + h;
    this.moveTo(x + r, y).lineTo(x2 - r, y).curveTo(x2 - k, y, x2, y + k, x2, y + r).lineTo(x2, y2 - r)
      .curveTo(x2, y2 - k, x2 - k, y2, x2 - r, y2).lineTo(x + r, y2).curveTo(x + k, y2, x, y2 - k, x, y2 - r)
      .lineTo(x, y + r).curveTo(x, y + k, x + k, y, x + r, y);
    return this.close();
  }
  getCode() { return this.code.join("\n"); }
}

/** Objet texte (canvas.beginText()) : plusieurs lignes avec police, interligne et espacement communs. */
export class PDFTextObject {
  constructor(canvas, x = 0, y = 0) {
    this._canvas = canvas; this._code = ["BT"]; this._fontname = canvas._fontname; this._fontsize = canvas._fontsize; this._leading = canvas._leading;
    this._x0 = x; this._y0 = y; this._x = x; this._y = y;
    this._code.push(`1 0 0 1 ${fmt(x)} ${fmt(y)} Tm`);
    this._code.push(`${canvas._fontKey(this._fontname)} ${fmt(this._fontsize)} Tf ${fmt(this._leading)} TL`);
    this._font = getFont(this._fontname);
  }
  setTextOrigin(x, y) { this._x0 = this._x = x; this._y0 = this._y = y; this._code.push(`1 0 0 1 ${fmt(x)} ${fmt(y)} Tm`); return this; }
  setTextTransform(a, b, c, d, e, f) { this._x0 = this._x = e; this._y0 = this._y = f; this._code.push(`${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(d)} ${fmt(e)} ${fmt(f)} Tm`); return this; }
  getCursor() { return [this._x, this._y]; }
  getStartOfLine() { return [this._x0, this._y0]; }
  getX() { return this._x; }
  getY() { return this._y; }
  /** Démarre une ligne décalée de (dx, dy) par rapport au début de la ligne courante (dy > 0 = vers le bas, comme ReportLab). */
  moveCursor(dx, dy) { this._x = this._x0 = this._x0 + dx; this._y = this._y0 = this._y0 - dy; this._code.push(`${fmt(dx)} ${fmt(-dy)} Td`); return this; }
  setFont(name, size, leading = null) {
    this._font = getFont(name); this._fontname = name; this._fontsize = size; this._leading = leading ?? size * 1.2;
    this._code.push(`${this._canvas._fontKey(name)} ${fmt(size)} Tf ${fmt(this._leading)} TL`); return this;
  }
  setLeading(l) { this._leading = l; this._code.push(`${fmt(l)} TL`); return this; }
  setCharSpace(v) { this._code.push(`${fmt(v)} Tc`); return this; }
  setWordSpace(v) { this._code.push(`${fmt(v)} Tw`); return this; }
  setHorizScale(percent) { this._code.push(`${fmt(percent)} Tz`); return this; }
  setTextRenderMode(m) { this._code.push(`${m} Tr`); return this; }
  setRise(r) { this._code.push(`${fmt(r)} Ts`); return this; }
  setFillColor(c) { this._code.push(this._canvas._colorOp(toColor(c), false)); return this; }
  setStrokeColor(c) { this._code.push(this._canvas._colorOp(toColor(c), true)); return this; }
  setFillColorRGB(r, g, b) { return this.setFillColor(new Color(r, g, b)); }
  setFillGray(g) { return this.setFillColor(new Color(g, g, g)); }
  /** Écrit du texte sans changer de ligne. */
  textOut(text) { this._code.push(`${this._font.textToPdf(text)} Tj`); this._x += this._font.stringWidth(text, this._fontsize); return this; }
  /** Écrit une ligne puis passe à la suivante. */
  textLine(text = "") { this._code.push(`${this._font.textToPdf(text)} Tj T*`); this._x = this._x0; this._y -= this._leading; return this; }
  /** Plusieurs lignes (texte avec \n ou tableau). */
  textLines(lines, trim = true) {
    const arr = Array.isArray(lines) ? lines : String(lines).split(/\r\n|\r|\n/);
    for (const l of arr) this.textLine(trim ? l.replace(/\s+$/, "") : l);
    return this;
  }
  getCode() { return this._code.join("\n") + "\nET"; }
}

export class Canvas {
  /**
   * new Canvas("fichier.pdf", { pagesize: A4, pageCompression: true, invariant: false, title, author… })
   * Le nom de fichier sert au téléchargement ; save() renvoie toujours les octets (Uint8Array).
   */
  constructor(filename = "document.pdf", options = {}) {
    if (filename && typeof filename === "object") { options = filename; filename = options.filename || "document.pdf"; }
    this.filename = filename;
    this._pagesize = resolvePageSize(options.pagesize || A4);
    this._pageCompression = options.pageCompression ?? options.compress ?? true;
    this._invariant = !!options.invariant;
    this._doc = new PDFDoc({ compress: this._pageCompression, encryption: options.encrypt ? (options.encrypt instanceof Encryption ? options.encrypt : new Encryption({ ...options.encrypt, id: options.invariant ? Uint8Array.from({ length: 16 }, (_, i) => i * 17) : undefined })) : null });
    this._pages = []; this._code = []; this._annots = []; this._fieldNames = new Set(); this._rotation = 0;
    this._fontKeys = new Map(); this._imageKeys = new Map(); this._gsKeys = new Map(); this._fontsUsed = new Map();
    this._dests = new Map(); this._outline = []; this._viewerPrefs = {}; this._pageMode = null;
    this._info = { Producer: PRODUCER, Creator: options.creator || "pdfLab", Title: options.title || "", Author: options.author || "", Subject: options.subject || "", Keywords: "" };
    this._pageNumber = 1; this._ctm = [1, 0, 0, 1, 0, 0]; this._stack = []; this._saved = false;
    this._fontname = options.initialFontName || "Helvetica"; this._fontsize = options.initialFontSize || 12; this._leading = options.initialLeading || this._fontsize * 1.2;
    this._fill = colors.black; this._stroke = colors.black; this._fillAlpha = 1; this._strokeAlpha = 1;
    this._lineWidth = 1; this._lineCap = 0; this._lineJoin = 0; this._dash = null; this._miter = 10;
    this._started = false; this._pageHasContent = false;
    getFont(this._fontname);
  }

  // ———— ressources ————
  _fontKey(name) {
    getFont(name);
    if (!this._fontKeys.has(name)) this._fontKeys.set(name, "F" + (this._fontKeys.size + 1));
    return "/" + this._fontKeys.get(name);
  }
  _emit(line) { this._code.push(line); this._pageHasContent = true; }
  _colorOp(c, stroke) {
    if (c instanceof CMYKColor) return `${fmt(c.cyan)} ${fmt(c.magenta)} ${fmt(c.yellow)} ${fmt(c.black)} ${stroke ? "K" : "k"}`;
    if (c.red === c.green && c.green === c.blue) return `${fmt(c.red)} ${stroke ? "G" : "g"}`;
    return `${fmt(c.red)} ${fmt(c.green)} ${fmt(c.blue)} ${stroke ? "RG" : "rg"}`;
  }
  _gsOp(fa, sa) {
    const key = `${fmt(fa)}_${fmt(sa)}`;
    if (!this._gsKeys.has(key)) this._gsKeys.set(key, { name: "GS" + (this._gsKeys.size + 1), fa, sa });
    return `/${this._gsKeys.get(key).name} gs`;
  }
  _applyAlpha() { this._emit(this._gsOp(this._fillAlpha, this._strokeAlpha)); }

  // ———— état graphique ————
  saveState() {
    this._stack.push({ ctm: this._ctm.slice(), fill: this._fill, stroke: this._stroke, fa: this._fillAlpha, sa: this._strokeAlpha, lw: this._lineWidth, lc: this._lineCap, lj: this._lineJoin, dash: this._dash, fn: this._fontname, fs: this._fontsize, ld: this._leading });
    this._emit("q"); return this;
  }
  restoreState() {
    const s = this._stack.pop();
    if (!s) throw new PdfLabError("restoreState() sans saveState() correspondant.");
    this._ctm = s.ctm; this._fill = s.fill; this._stroke = s.stroke; this._fillAlpha = s.fa; this._strokeAlpha = s.sa; this._lineWidth = s.lw; this._lineCap = s.lc; this._lineJoin = s.lj; this._dash = s.dash; this._fontname = s.fn; this._fontsize = s.fs; this._leading = s.ld;
    this._emit("Q"); return this;
  }
  setFont(name, size, leading = null) {
    getFont(name); this._fontname = name; this._fontsize = size; this._leading = leading ?? size * 1.2; return this;
  }
  setFontSize(size, leading = null) { this._fontsize = size; this._leading = leading ?? size * 1.2; return this; }
  /** Applique le gras/italique à la police courante (si la famille le permet). */
  setFontStyle(bold, italic) { this._fontname = fontVariant(this._fontname, bold, italic); return this; }
  getAvailableFonts() { return getRegisteredFontNames(); }
  setFillColor(c, alpha) {
    const col = toColor(c); this._fill = col; this._emit(this._colorOp(col, false));
    const a = alpha ?? col.alpha;
    if (a !== undefined && a !== this._fillAlpha) { this._fillAlpha = a; this._applyAlpha(); }
    return this;
  }
  setStrokeColor(c, alpha) {
    const col = toColor(c); this._stroke = col; this._emit(this._colorOp(col, true));
    const a = alpha ?? col.alpha;
    if (a !== undefined && a !== this._strokeAlpha) { this._strokeAlpha = a; this._applyAlpha(); }
    return this;
  }
  setFillColorRGB(r, g, b, alpha) { return this.setFillColor(new Color(r, g, b), alpha); }
  setStrokeColorRGB(r, g, b, alpha) { return this.setStrokeColor(new Color(r, g, b), alpha); }
  setFillColorCMYK(c, m, y, k, alpha) { return this.setFillColor(new CMYKColor(c, m, y, k), alpha); }
  setStrokeColorCMYK(c, m, y, k, alpha) { return this.setStrokeColor(new CMYKColor(c, m, y, k), alpha); }
  setFillGray(g, alpha) { return this.setFillColor(new Color(g, g, g), alpha); }
  setStrokeGray(g, alpha) { return this.setStrokeColor(new Color(g, g, g), alpha); }
  setFillAlpha(a) { this._fillAlpha = a; this._applyAlpha(); return this; }
  setStrokeAlpha(a) { this._strokeAlpha = a; this._applyAlpha(); return this; }
  setLineWidth(w) { this._lineWidth = w; this._emit(`${fmt(w)} w`); return this; }
  setLineCap(v) { this._lineCap = v; this._emit(`${v} J`); return this; }
  setLineJoin(v) { this._lineJoin = v; this._emit(`${v} j`); return this; }
  setMiterLimit(v) { this._miter = v; this._emit(`${fmt(v)} M`); return this; }
  /** setDash(3, 2) · setDash([6, 3], 0) · setDash([]) = trait plein. */
  setDash(array = [], phase = 0) {
    let arr = array;
    if (isNum(array)) arr = isNum(phase) && arguments.length > 1 ? [array, phase] : [array, array];
    const ph = Array.isArray(array) ? phase : 0;
    this._dash = arr.length ? arr : null;
    this._emit(`[${arr.map(fmt).join(" ")}] ${fmt(ph)} d`); return this;
  }
  setFillOverprint() { return this; }

  // ———— transformations ————
  transform(a, b, c, d, e, f) {
    const m = this._ctm;
    this._ctm = [a * m[0] + b * m[2], a * m[1] + b * m[3], c * m[0] + d * m[2], c * m[1] + d * m[3], e * m[0] + f * m[2] + m[4], e * m[1] + f * m[3] + m[5]];
    this._emit(`${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(d)} ${fmt(e)} ${fmt(f)} cm`); return this;
  }
  translate(dx, dy) { return this.transform(1, 0, 0, 1, dx, dy); }
  scale(x, y = x) { return this.transform(x, 0, 0, y, 0, 0); }
  /** Rotation en degrés, sens trigonométrique. */
  rotate(theta) { const c = Math.cos(toRad(theta)), s = Math.sin(toRad(theta)); return this.transform(c, s, -s, c, 0, 0); }
  skew(alpha, beta) { return this.transform(1, Math.tan(toRad(alpha)), Math.tan(toRad(beta)), 1, 0, 0); }
  _abs(x, y) { const m = this._ctm; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }

  // ———— formes ————
  _paint(stroke = 1, fill = 0, mode = FILL_NON_ZERO, close = false) {
    const eo = mode === FILL_EVEN_ODD ? "*" : "";
    let op;
    if (stroke && fill) op = close ? `b${eo}` : `B${eo}`;
    else if (stroke) op = close ? "s" : "S";
    else if (fill) op = `f${eo}`;
    else op = "n";
    this._emit(op);
  }
  line(x1, y1, x2, y2) { this._emit(`${fmt(x1)} ${fmt(y1)} m ${fmt(x2)} ${fmt(y2)} l S`); return this; }
  lines(list) { for (const l of list) this.line(l[0], l[1], l[2], l[3]); return this; }
  rect(x, y, width, height, stroke = 1, fill = 0) { this._emit(`${fmt(x)} ${fmt(y)} ${fmt(width)} ${fmt(height)} re`); this._paint(stroke, fill); return this; }
  roundRect(x, y, width, height, radius, stroke = 1, fill = 0) { const p = new PDFPathObject().roundRect(x, y, width, height, radius); this._emit(p.getCode()); this._paint(stroke, fill); return this; }
  circle(xc, yc, r, stroke = 1, fill = 0) { const p = new PDFPathObject().circle(xc, yc, r); this._emit(p.getCode()); this._paint(stroke, fill); return this; }
  ellipse(x1, y1, x2, y2, stroke = 1, fill = 0) { const p = new PDFPathObject()._ellipse(x1, y1, x2, y2); this._emit(p.getCode()); this._paint(stroke, fill); return this; }
  arc(x1, y1, x2, y2, startAng = 0, extent = 90) { const p = new PDFPathObject().arc(x1, y1, x2, y2, startAng, extent); this._emit(p.getCode()); this._paint(1, 0); return this; }
  wedge(x1, y1, x2, y2, startAng, extent, stroke = 1, fill = 0) {
    const p = new PDFPathObject(); const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    p.moveTo(cx, cy); p.arcTo(x1, y1, x2, y2, startAng, extent); p.close();
    this._emit(p.getCode()); this._paint(stroke, fill); return this;
  }
  bezier(x1, y1, x2, y2, x3, y3, x4, y4) { this._emit(`${fmt(x1)} ${fmt(y1)} m ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)} ${fmt(x4)} ${fmt(y4)} c S`); return this; }
  grid(xlist, ylist) {
    const y0 = ylist[0], y1 = ylist[ylist.length - 1], x0 = xlist[0], x1 = xlist[xlist.length - 1];
    for (const x of xlist) this.line(x, y0, x, y1);
    for (const y of ylist) this.line(x0, y, x1, y);
    return this;
  }
  beginPath() { return new PDFPathObject(); }
  drawPath(path, stroke = 1, fill = 0, fillMode = FILL_NON_ZERO) { this._emit(path.getCode()); this._paint(stroke, fill, fillMode); return this; }
  clipPath(path, stroke = 1, fill = 0, fillMode = FILL_NON_ZERO) {
    this._emit(path.getCode()); this._emit(fillMode === FILL_EVEN_ODD ? "W*" : "W"); this._paint(stroke, fill, fillMode); return this;
  }

  // ———— texte ————
  stringWidth(text, fontName = this._fontname, fontSize = this._fontsize) { return getFont(fontName).stringWidth(text, fontSize); }
  _text(x, y, text, { mode = null, charSpace = 0, wordSpace = 0 } = {}) {
    const f = getFont(this._fontname), t = String(text);
    let s = `BT ${this._fontKey(this._fontname)} ${fmt(this._fontsize)} Tf ${fmt(x)} ${fmt(y)} Td`;
    if (charSpace) s += ` ${fmt(charSpace)} Tc`;
    if (wordSpace) s += ` ${fmt(wordSpace)} Tw`;
    if (mode !== null) s += ` ${mode} Tr`;
    s += ` ${f.textToPdf(t)} Tj`;
    if (mode !== null) s += " 0 Tr";
    s += " ET";
    this._emit(s);
  }
  drawString(x, y, text, options = {}) { this._text(x, y, text, options); return this; }
  drawRightString(x, y, text, options = {}) { return this.drawString(x - this._measure(text, options), y, text, options); }
  drawCentredString(x, y, text, options = {}) { return this.drawString(x - this._measure(text, options) / 2, y, text, options); }
  /** Aligne le texte sur un caractère pivot (par défaut le point décimal). */
  drawAlignedString(x, y, text, pivotChar = ".", options = {}) {
    const i = String(text).indexOf(pivotChar);
    const left = i >= 0 ? String(text).slice(0, i) : String(text);
    return this.drawString(x - this._measure(left, options), y, text, options);
  }
  _measure(text, { charSpace = 0 } = {}) { return this.stringWidth(text) + charSpace * String(text).length; }
  beginText(x = 0, y = 0) { return new PDFTextObject(this, x, y); }
  drawText(textobject) { this._emit(textobject.getCode()); return this; }

  // ———— images ————
  /** drawImage(image, x, y, width?, height?, { preserveAspectRatio, anchor }) — image : octets JPEG/PNG, data URL, PdfImage. */
  drawImage(image, x, y, width = null, height = null, options = {}) {
    if (width && typeof width === "object") { options = width; width = null; }
    const img = loadImage(image);
    let w = width ?? img.width, h = height ?? img.height;
    if (width != null && height == null) h = (w * img.height) / img.width;
    if (height != null && width == null) w = (h * img.width) / img.height;
    if (options.preserveAspectRatio && width != null && height != null) {
      const s = Math.min(width / img.width, height / img.height), nw = img.width * s, nh = img.height * s, a = (options.anchor || "c").toLowerCase();
      const dx = a.includes("w") ? 0 : a.includes("e") ? width - nw : (width - nw) / 2, dy = a.includes("s") ? 0 : a.includes("n") ? height - nh : (height - nh) / 2;
      x += dx; y += dy; w = nw; h = nh;
    }
    if (!this._imageKeys.has(img)) this._imageKeys.set(img, "Im" + (this._imageKeys.size + 1));
    this._emit(`q ${fmt(w)} 0 0 ${fmt(h)} ${fmt(x)} ${fmt(y)} cm /${this._imageKeys.get(img)} Do Q`);
    return [w, h];
  }
  drawInlineImage(image, x, y, width = null, height = null, options = {}) { return this.drawImage(image, x, y, width, height, options); }

  // ———— liens, signets, plan ————
  _rect(rect, relative) {
    let [x1, y1, x2, y2] = rect;
    if (relative) { const a = this._abs(x1, y1), b = this._abs(x2, y2); [x1, y1, x2, y2] = [a[0], a[1], b[0], b[1]]; }
    return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
  }
  _linkBorder(thickness, color, dash) {
    let s = `/Border [0 0 ${fmt(thickness || 0)}${dash ? ` [${dash.map(fmt).join(" ")}]` : ""}]`;
    if (color && thickness) { const c = toColor(color); s += ` /C [${fmt(c.red)} ${fmt(c.green)} ${fmt(c.blue)}]`; }
    return s;
  }
  // ---- Formulaires (AcroForm) : champs interactifs remplissables dans le lecteur PDF ----
  _field(kind, name, rect, o) {
    name = String(name || ""); if (!name) throw new PdfLabError("Un champ de formulaire doit avoir un nom.");
    if (this._fieldNames.has(name)) throw new PdfLabError(`Champ de formulaire en double : « ${name} ».`);
    this._fieldNames.add(name); this._annots.push({ kind: "field", ftype: kind, name, rect: this._rect(rect, true), o }); this._pageHasContent = true; return this;
  }
  /** Champ texte : textField("nom", [x1, y1, x2, y2], { value, multiline, maxLen, fontSize, readOnly, required, tooltip }). */
  textField(name, rect, o = {}) { return this._field("Tx", name, rect, o); }
  /** Case à cocher : checkBox("accepte", [x1, y1, x2, y2], { checked, readOnly, required, tooltip }). */
  checkBox(name, rect, o = {}) { return this._field("Cb", name, rect, o); }
  /** Liste déroulante : comboBox("pays", [x1, y1, x2, y2], ["France", "Bénin"], { value }). */
  comboBox(name, rect, options, o = {}) { return this._field("Ch", name, rect, { ...o, options: options.map(String) }); }
  _writeField(doc, a, pageN, fields, helv) {
    const o = a.o, r = a.rect.map(fmt).join(" "), [x1, y1, x2, y2] = a.rect, w = x2 - x1, h = y2 - y1;
    const txt = (v) => (/^[\x00-\xff]*$/.test(v) ? `(${v.replace(/[\\()]/g, "\\$&").replace(/\r/g, "\\r").replace(/\n/g, "\\n")})` : "<FEFF" + Array.from(v, (c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("") + ">");
    let ff = (o.readOnly ? 1 : 0) | (o.required ? 2 : 0);
    const common = `/Type /Annot /Subtype /Widget /Rect [${r}] /P ${pageN} 0 R /T ${txt(a.name)} /F 4${o.tooltip ? ` /TU ${txt(String(o.tooltip))}` : ""} /MK << /BC [0.4 0.4 0.4] /BG [0.96 0.97 1]${a.ftype === "Cb" ? " /CA (4)" : ""} >> /BS << /W 1 /S /S >>`;
    const fs = o.fontSize ?? 0, da = `/DA (/Helv ${fs} Tf 0 g)`;
    let n;
    const frame = `0.96 0.97 1 rg 0 0 ${fmt(w)} ${fmt(h)} re f 0.4 0.4 0.4 RG 1 w 0.5 0.5 ${fmt(w - 1)} ${fmt(h - 1)} re S`;
    const textAP = (v) => { // apparence statique : fond, bordure et texte (Latin-1) — les lecteurs la régénèrent à la saisie
      const size = fs || Math.min(11, Math.max(6, h - 6)), lines = String(v ?? "").split(/\r?\n/), lat = (t) => t.replace(/[^\x00-\xff]/g, "?").replace(/[\\()]/g, "\\$&");
      const body = o.multiline ? lines.map((l, k) => `1 0 0 1 3 ${fmt(h - 3 - size * (k + 1) + size * 0.2)} Tm (${lat(l)}) Tj`).join("\n") : `1 0 0 1 3 ${fmt((h - size) / 2 + size * 0.22)} Tm (${lat(lines[0] || "")}) Tj`;
      return doc.addStream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fmt(w)} ${fmt(h)}] /Resources << /Font << /Helv ${helv} 0 R >> >>`, latin1Bytes(`${frame}\n/Tx BMC q 2 2 ${fmt(w - 4)} ${fmt(h - 4)} re W n BT /Helv ${fmt(size)} Tf 0 g\n${body}\nET Q EMC`));
    };
    if (a.ftype === "Tx") {
      if (o.multiline) ff |= 4096;
      n = doc.add(`<< ${common} /FT /Tx /Ff ${ff} ${da}${o.value !== undefined && o.value !== "" ? ` /V ${txt(String(o.value))}` : ""}${o.maxLen ? ` /MaxLen ${o.maxLen | 0}` : ""} /AP << /N ${textAP(o.value)} 0 R >> >>`);
    } else if (a.ftype === "Ch") {
      ff |= 131072; const opts = o.options.map(txt).join(" ");
      n = doc.add(`<< ${common} /FT /Ch /Ff ${ff} ${da} /Opt [${opts}]${o.value ? ` /V ${txt(String(o.value))}` : ""} /AP << /N ${textAP(o.value)} 0 R >> >>`);
    } else {
      const on = doc.addStream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fmt(w)} ${fmt(h)}]`, latin1Bytes(`q 0.4 0.4 0.4 RG 1 w 0.5 0.5 ${fmt(w - 1)} ${fmt(h - 1)} re S 0 0 0 RG ${fmt(Math.max(1.2, w / 9))} w ${fmt(w * 0.2)} ${fmt(h * 0.5)} m ${fmt(w * 0.42)} ${fmt(h * 0.25)} l ${fmt(w * 0.8)} ${fmt(h * 0.78)} l S Q`));
      const off = doc.addStream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fmt(w)} ${fmt(h)}]`, latin1Bytes(`q 0.4 0.4 0.4 RG 1 w 0.5 0.5 ${fmt(w - 1)} ${fmt(h - 1)} re S Q`));
      n = doc.add(`<< ${common} /FT /Btn /Ff ${ff} ${da} /V /${o.checked ? "Yes" : "Off"} /AS /${o.checked ? "Yes" : "Off"} /AP << /N << /Yes ${on} 0 R /Off ${off} 0 R >> >> >>`);
    }
    fields.push(n); return n;
  }
  /** Lien vers une adresse web : linkURL("https://…", [x1, y1, x2, y2]). */
  linkURL(url, rect, relative = false, thickness = 0, color = null, dashArray = null) {
    this._annots.push({ kind: "uri", url: String(url), rect: this._rect(rect, relative), border: this._linkBorder(thickness, color, dashArray) }); return this;
  }
  linkAbsolute(contents, destinationname, rect, options = {}) { return this.linkRect(contents, destinationname, rect, false, options.thickness, options.color, options.dashArray); }
  /** Lien interne vers un signet créé avec bookmarkPage(). */
  linkRect(contents, destinationname, rect, relative = false, thickness = 0, color = null, dashArray = null) {
    this._annots.push({ kind: "dest", dest: String(destinationname), rect: this._rect(rect, relative), border: this._linkBorder(thickness, color, dashArray), contents }); return this;
  }
  /** Crée une destination nommée sur la page courante. fit : Fit, FitH, FitV, FitR, XYZ… */
  bookmarkPage(key, fit = "Fit", left = null, top = null, bottom = null, right = null, zoom = null) {
    this._dests.set(String(key), { page: this._pages.length, fit, left, top, bottom, right, zoom }); return key;
  }
  /** Destination à la hauteur donnée (repère courant). */
  bookmarkHorizontal(key, relativeX, relativeY, zoom = null) {
    const [ax, ay] = this._abs(relativeX, relativeY);
    this._dests.set(String(key), { page: this._pages.length, fit: "XYZ", left: ax, top: ay, zoom }); return key;
  }
  /** Entrée du plan (signets du lecteur PDF) ; level : 0 = racine, +1 au plus par rapport à la précédente. */
  addOutlineEntry(title, key, level = 0, closed = false) {
    const prev = this._outline.length ? this._outline[this._outline.length - 1].level : -1;
    if (level > prev + 1) level = prev + 1;
    this._outline.push({ title: String(title), key: String(key), level: Math.max(0, level), closed });
    return this;
  }
  showOutline() { this._pageMode = "UseOutlines"; return this; }
  setViewerPreference(name, value) { this._viewerPrefs[name] = value; return this; }
  showFullScreen0() { this._pageMode = "FullScreen"; return this; }

  // ———— métadonnées / pages ————
  setTitle(v) { this._info.Title = v ?? ""; return this; }
  setAuthor(v) { this._info.Author = v ?? ""; return this; }
  setSubject(v) { this._info.Subject = v ?? ""; return this; }
  setCreator(v) { this._info.Creator = v ?? ""; return this; }
  setProducer(v) { this._info.Producer = v ?? ""; return this; }
  setKeywords(v) { this._info.Keywords = Array.isArray(v) ? v.join(", ") : v ?? ""; return this; }
  setPageCompression(c = true) { this._pageCompression = !!c; this._doc.compress = !!c; return this; }
  setPageSize(size) { this._pagesize = resolvePageSize(size); return this; }
  setPageRotation(deg) { this._rotation = ((Math.round(deg / 90) * 90) % 360 + 360) % 360; return this; }
  getPageNumber() { return this._pageNumber; }
  get pagesize() { return this._pagesize; }
  get width() { return this._pagesize[0]; }
  get height() { return this._pagesize[1]; }

  _preamble() {
    const out = [];
    out.push(this._colorOp(this._fill, false), this._colorOp(this._stroke, true));
    if (this._lineWidth !== 1) out.push(`${fmt(this._lineWidth)} w`);
    if (this._lineCap) out.push(`${this._lineCap} J`);
    if (this._lineJoin) out.push(`${this._lineJoin} j`);
    if (this._dash) out.push(`[${this._dash.map(fmt).join(" ")}] 0 d`);
    if (this._fillAlpha !== 1 || this._strokeAlpha !== 1) out.push(this._gsOp(this._fillAlpha, this._strokeAlpha));
    return out;
  }
  /** Termine la page courante et en commence une nouvelle. */
  showPage() {
    while (this._stack.length) this.restoreState();
    this._pages.push({ code: this._code.join("\n"), size: this._pagesize.slice(), rotate: this._rotation, annots: this._annots });
    this._code = []; this._annots = []; this._pageNumber++; this._ctm = [1, 0, 0, 1, 0, 0]; this._pageHasContent = false;
    this._code.push(...this._preamble());
    return this;
  }

  // ———— sérialisation ————
  /** Assemble le PDF et renvoie ses octets (Uint8Array). Peut être appelé une seule fois par contenu. */
  save() {
    if (this._pageHasContent || this._pages.length === 0 || this._annots.length) this.showPage();
    else if (this._stack.length) this.restoreState();
    const doc = new PDFDoc({ compress: this._pageCompression, encryption: this._doc.encryption });
    const catalogN = doc.reserve(), pagesN = doc.reserve(), infoN = doc.reserve();
    const pageNs = this._pages.map(() => doc.reserve());
    const fontRes = [...this._fontKeys].map(([name, key]) => `/${key} ${getFont(name).embed(doc)} 0 R`).join(" ");
    const imgRes = [...this._imageKeys].map(([img, key]) => `/${key} ${img.embed(doc)} 0 R`).join(" ");
    const gsRes = [...this._gsKeys.values()].map((g) => `/${g.name} << /Type /ExtGState /ca ${fmt(g.fa)} /CA ${fmt(g.sa)} >>`).join(" ");
    const resN = doc.add(`<< /ProcSet [/PDF /Text /ImageB /ImageC /ImageI] /Font << ${fontRes} >>${imgRes ? ` /XObject << ${imgRes} >>` : ""}${gsRes ? ` /ExtGState << ${gsRes} >>` : ""} >>`);
    const destArray = (d) => {
      const pn = pageNs[Math.min(d.page, pageNs.length - 1)];
      const n = (v) => (v === null || v === undefined ? "null" : fmt(v));
      const fit = d.fit || "Fit";
      if (fit === "XYZ") return `[${pn} 0 R /XYZ ${n(d.left)} ${n(d.top)} ${n(d.zoom)}]`;
      if (fit === "FitH" || fit === "FitBH") return `[${pn} 0 R /${fit} ${n(d.top)}]`;
      if (fit === "FitV" || fit === "FitBV") return `[${pn} 0 R /${fit} ${n(d.left)}]`;
      if (fit === "FitR") return `[${pn} 0 R /FitR ${n(d.left)} ${n(d.bottom)} ${n(d.right)} ${n(d.top)}]`;
      return `[${pn} 0 R /${fit}]`;
    };
    const fields = [], zadb = this._pages.some((p) => p.annots.some((a) => a.kind === "field")) ? doc.add("<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>") : 0, helv = this._pages.some((p) => p.annots.some((a) => a.kind === "field")) ? doc.add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>") : 0;
    this._pages.forEach((pg, i) => {
      const contents = doc.addStream("", latin1Bytes(pg.code));
      const annotNs = pg.annots.map((a) => {
        if (a.kind === "field") return this._writeField(doc, a, pageNs[i], fields, helv);
        if (a.kind === "uri") return doc.add(`<< /Type /Annot /Subtype /Link /Rect [${a.rect.map(fmt).join(" ")}] ${a.border} /A << /S /URI /URI (${a.url.replace(/[\\()]/g, "\\$&")}) >> >>`);
        const d = this._dests.get(a.dest);
        if (!d) return null;
        return doc.add(`<< /Type /Annot /Subtype /Link /Rect [${a.rect.map(fmt).join(" ")}] ${a.border} /Dest ${destArray(d)} >>`);
      }).filter(Boolean);
      doc.set(pageNs[i], `<< /Type /Page /Parent ${pagesN} 0 R /MediaBox [0 0 ${fmt(pg.size[0])} ${fmt(pg.size[1])}] /Resources ${resN} 0 R /Contents ${contents} 0 R${pg.rotate ? ` /Rotate ${pg.rotate}` : ""}${annotNs.length ? ` /Annots [${annotNs.map((n) => n + " 0 R").join(" ")}]` : ""} >>`);
    });
    doc.set(pagesN, `<< /Type /Pages /Count ${pageNs.length} /Kids [${pageNs.map((n) => n + " 0 R").join(" ")}] >>`);
    // plan (outlines)
    let outlinesN = null;
    if (this._outline.length) {
      outlinesN = doc.reserve();
      const nodes = this._outline.map((o) => ({ ...o, n: doc.reserve(), children: [] }));
      const roots = [], stackN = [];
      for (const nd of nodes) {
        while (stackN.length && stackN[stackN.length - 1].level >= nd.level) stackN.pop();
        if (stackN.length) { stackN[stackN.length - 1].children.push(nd); nd.parent = stackN[stackN.length - 1]; } else { roots.push(nd); nd.parent = null; }
        stackN.push(nd);
      }
      const countOpen = (nd) => nd.children.reduce((s, c) => s + 1 + (c.closed ? 0 : countOpen(c)), 0);
      const write = (list, parentN) => {
        list.forEach((nd, i) => {
          const d = this._dests.get(nd.key);
          const dest = d ? ` /Dest ${destArray(d)}` : "";
          const cnt = nd.children.length ? ` /First ${nd.children[0].n} 0 R /Last ${nd.children[nd.children.length - 1].n} 0 R /Count ${nd.closed ? -nd.children.length : countOpen(nd)}` : "";
          doc.set(nd.n, `<< /Title ${pdfTextString(nd.title)} /Parent ${parentN} 0 R${i > 0 ? ` /Prev ${list[i - 1].n} 0 R` : ""}${i < list.length - 1 ? ` /Next ${list[i + 1].n} 0 R` : ""}${dest}${cnt} >>`);
          write(nd.children, nd.n);
        });
      };
      write(roots, outlinesN);
      doc.set(outlinesN, `<< /Type /Outlines /First ${roots[0].n} 0 R /Last ${roots[roots.length - 1].n} 0 R /Count ${nodes.length} >>`);
    }
    const prefs = Object.entries(this._viewerPrefs).map(([k, v]) => `${pdfName(k)} ${typeof v === "boolean" ? v : typeof v === "number" ? fmt(v) : pdfName(v)}`).join(" ");
    const mode = this._pageMode || (outlinesN && this._outline.length ? "UseOutlines" : null);
    doc.set(catalogN, `<< /Type /Catalog /Pages ${pagesN} 0 R${outlinesN ? ` /Outlines ${outlinesN} 0 R` : ""}${mode ? ` /PageMode /${mode}` : ""}${prefs ? ` /ViewerPreferences << ${prefs} >>` : ""}${fields.length ? ` /AcroForm << /Fields [${fields.map((n) => n + " 0 R").join(" ")}] /DA (/Helv 0 Tf 0 g) /DR << /Font << /Helv ${helv} 0 R /ZaDb ${zadb} 0 R >> >> >>` : ""} >>`);
    const date = this._invariant ? "D:20000101000000Z" : pdfDate(new Date());
    const infoEntries = Object.entries(this._info).filter(([, v]) => v !== "").map(([k, v]) => `/${k} ${pdfTextString(v)}`).join(" ");
    doc.set(infoN, `<< ${infoEntries} /CreationDate (${date}) /ModDate (${date}) >>`);
    return doc.serialize(catalogN, infoN, this._invariant ? "00112233445566778899AABBCCDDEEFF" : undefined);
  }
  getBytes() { return this.save(); }
  output() { return this.save(); }
  toBase64() { return base64Encode(this.save()); }
  toDataUri() { return pdfToDataUri(this.save()); }
  toBlob() { return pdfToBlob(this.save()); }
  /** Navigateur : télécharge le PDF. */
  download(filename = this.filename) { return downloadPdf(this.save(), filename); }
  /** Navigateur : ouvre la boîte d'impression. */
  print() { return printPdf(this.save()); }
  /** Navigateur : ouvre le PDF dans un nouvel onglet. */
  open() { return openPdf(this.save()); }
  /** Node : écrit le fichier sur le disque. */
  async saveFile(path = this.filename) { const fs = await import("node:fs/promises"); await fs.writeFile(path, this.save()); return path; }
}
