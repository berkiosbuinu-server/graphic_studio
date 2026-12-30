// pdfLab — modèles de document (équivalent de reportlab.platypus.doctemplate) : Frame, PageTemplate, BaseDocTemplate,
// SimpleDocTemplate, TableOfContents. Le moteur répartit les « flowables » dans les cadres, page après page.
import { PdfLabError, LayoutError, fmt } from "./utils.mjs";
import { toColor, colors } from "./colors.mjs";
import { A4, inch, resolvePageSize } from "./units.mjs";
import { Canvas } from "./canvas.mjs";
import { getFont } from "./fonts.mjs";
import { Flowable, PageBreak, FrameBreak, CondPageBreak, NextPageTemplate, Indenter, ActionFlowable, KeepTogether } from "./flowables.mjs";
import { Paragraph } from "./paragraph.mjs";
import { ParagraphStyle, getSampleStyleSheet } from "./styles.mjs";

const FUZZ = 1e-6 + 0.01;
const isControl = (f) => f instanceof PageBreak || f instanceof FrameBreak || f instanceof CondPageBreak || f instanceof NextPageTemplate || f instanceof Indenter || f instanceof ActionFlowable;

export class Frame {
  constructor(x1, y1, width, height, { leftPadding = 6, bottomPadding = 6, rightPadding = 6, topPadding = 6, id = null, showBoundary = 0 } = {}) {
    Object.assign(this, { _x1: x1, _y1: y1, _width: width, _height: height, _leftPadding: leftPadding, _bottomPadding: bottomPadding, _rightPadding: rightPadding, _topPadding: topPadding, id, showBoundary });
    this._geom();
    this._reset();
  }
  _geom() {
    this._x1p = this._x1 + this._leftPadding; this._y1p = this._y1 + this._bottomPadding;
    this._aW = this._width - this._leftPadding - this._rightPadding; this._aH = this._height - this._bottomPadding - this._topPadding;
  }
  _reset() { this._y = this._y1 + this._height - this._topPadding; this._atTop = true; this._prevASpace = 0; this.leftExtra = 0; this.rightExtra = 0; }
  get availableWidth() { return this._aW - this.leftExtra - this.rightExtra; }
  get availableHeight() { return this._y - this._y1p; }
  _spaceBefore(f) { return this._atTop ? 0 : Math.max(f.getSpaceBefore() - this._prevASpace, 0); }
  /** Place le flowable s'il tient ; renvoie true si dessiné. */
  add(f, canv, trySplit = false) {
    const s = this._spaceBefore(f), aW = this.availableWidth, avail = this._y - this._y1p - s;
    if (avail <= 0) return false;
    const [w, h] = f.wrapOn(canv, aW, avail);
    const bottom = this._y - s - h;
    if (bottom < this._y1p - FUZZ) {
      if (!trySplit && (h > this._aH + FUZZ || w > aW + FUZZ) && this._atTop && !f.split) throw new LayoutError(`Élément trop grand (${fmt(w)} × ${fmt(h)}) pour le cadre (${fmt(aW)} × ${fmt(this._aH)}).`);
      return false;
    }
    f.drawOn(canv, this._x1p + this.leftExtra, bottom, aW - w);
    this._lastTop = this._y - s; this._lastBottom = bottom;
    this._y = bottom - f.getSpaceAfter(); this._prevASpace = f.getSpaceAfter(); this._atTop = false;
    return true;
  }
  split(f, canv) {
    const s = this._spaceBefore(f), aW = this.availableWidth, avail = this._y - this._y1p - s;
    if (avail <= 0) return [];
    f.wrapOn(canv, aW, avail);
    return f.split(aW, avail) || [];
  }
  drawBoundary(canv) {
    canv.saveState(); canv.setStrokeColor(colors.red); canv.setLineWidth(0.5); canv.rect(this._x1, this._y1, this._width, this._height, 1, 0);
    canv.setStrokeColor(colors.lightgrey); canv.rect(this._x1p, this._y1p, this._aW, this._aH, 1, 0); canv.restoreState();
  }
}

export class PageTemplate {
  constructor(id = null, frames = [], onPage = null, onPageEnd = null, pagesize = null, autoNextPageTemplate = null) {
    this.id = id; this.frames = Array.isArray(frames) ? frames : [frames]; this.onPage = onPage; this.onPageEnd = onPageEnd;
    this.pagesize = pagesize ? resolvePageSize(pagesize) : null; this.autoNextPageTemplate = autoNextPageTemplate;
  }
}

function flatten(list, out = []) { for (const x of list) { if (Array.isArray(x)) flatten(x, out); else if (x) out.push(x); } return out; }

export class BaseDocTemplate {
  constructor(filename = "document.pdf", options = {}) {
    const o = { pagesize: A4, leftMargin: inch, rightMargin: inch, topMargin: inch, bottomMargin: inch, showBoundary: 0, allowSplitting: true, ...options };
    this.filename = filename; this.pagesize = resolvePageSize(o.pagesize);
    this.leftMargin = o.leftMargin; this.rightMargin = o.rightMargin; this.topMargin = o.topMargin; this.bottomMargin = o.bottomMargin;
    this.showBoundary = o.showBoundary; this.allowSplitting = o.allowSplitting; this.autoOutline = !!o.autoOutline;
    this.title = o.title || ""; this.author = o.author || ""; this.subject = o.subject || ""; this.creator = o.creator || ""; this.keywords = o.keywords || "";
    this.encrypt = o.encrypt || null; this.invariant = !!o.invariant; this.pageCompression = o.pageCompression ?? true; this.pageTemplates = [];
    this.page = 0; this._listeners = []; this._tocs = [];
    if (o.pageTemplates) this.addPageTemplates(o.pageTemplates);
    this._userHooks = { afterFlowable: o.afterFlowable, afterPage: o.afterPage, beforePage: o.beforePage };
  }
  get width() { return this.pagesize[0] - this.leftMargin - this.rightMargin; }
  get height() { return this.pagesize[1] - this.topMargin - this.bottomMargin; }
  addPageTemplates(t) { for (const x of Array.isArray(t) ? t : [t]) this.pageTemplates.push(x); return this; }
  // crochets surchargeables
  beforeDocument() {} afterDocument() {} beforePage() {} afterPage() {}
  afterFlowable(flowable) {}
  /** Signale un événement (ex. « TOCEntry ») aux sommaires. */
  notify(kind, payload) { for (const t of this._tocs) t.notify(kind, payload); }

  _openPage() {
    const doc = this, canv = this.canv;
    doc.page++;
    const pt = doc._pickTemplate();
    doc.pageTemplate = pt; doc._frameIndex = 0; doc._count = 0;
    canv.setPageSize(pt.pagesize || doc.pagesize);
    for (const f of pt.frames) f._reset();
    doc._pageOpen = true;
    doc.beforePage(); if (doc._userHooks.beforePage) doc._userHooks.beforePage(canv, doc);
    if (pt.onPage) pt.onPage(canv, doc);
    if (doc.showBoundary || pt.frames.some((f) => f.showBoundary)) for (const f of pt.frames) if (doc.showBoundary || f.showBoundary) f.drawBoundary(canv);
    if (pt.autoNextPageTemplate && !doc._nextPT) doc._nextPT = pt.autoNextPageTemplate;
  }
  _pickTemplate() {
    const list = this.pageTemplates; if (!list.length) throw new PdfLabError("Aucun PageTemplate défini.");
    if (this._nextPT !== undefined && this._nextPT !== null) {
      const want = this._nextPT; this._nextPT = null;
      const t = typeof want === "number" ? list[want] : list.find((p) => p.id === want);
      if (!t) throw new PdfLabError(`PageTemplate « ${want} » introuvable.`);
      return t;
    }
    return this.page === 1 || !this.pageTemplate ? list[0] : this.pageTemplate;
  }
  _closePage() {
    if (!this._pageOpen) return;
    const doc = this, pt = doc.pageTemplate;
    doc.afterPage(); if (doc._userHooks.afterPage) doc._userHooks.afterPage(doc.canv, doc);
    if (pt.onPageEnd) pt.onPageEnd(doc.canv, doc);
    doc.canv.showPage(); doc._pageOpen = false;
  }
  _newPage() { this._closePage(); this._openPage(); }
  get frame() { return this.pageTemplate.frames[this._frameIndex]; }
  _nextFrame() { if (this._frameIndex + 1 < this.pageTemplate.frames.length) this._frameIndex++; else this._newPage(); }

  _groupKeepWithNext(story) {
    const out = [];
    for (let i = 0; i < story.length; i++) {
      const f = story[i];
      if (f.keepWithNext && i + 1 < story.length) {
        const group = [f]; let j = i;
        while (story[j].keepWithNext && j + 1 < story.length) { group.push(story[++j]); }
        out.push(new KeepTogether(group)); i = j;
      } else out.push(f);
    }
    return out;
  }

  /** Construit le PDF et renvoie ses octets (Uint8Array). */
  build(flowables, onFirstPage = null, onLaterPages = null, canvasmaker = Canvas) {
    if (!this.pageTemplates.length) throw new PdfLabError("build() : aucun PageTemplate.");
    this._buildHooks = { onFirstPage, onLaterPages };
    const story = this._groupKeepWithNext(flatten(Array.isArray(flowables) ? flowables : [flowables]));
    const canv = new canvasmaker(this.filename, { pagesize: this.pagesize, pageCompression: this.pageCompression, invariant: this.invariant, encrypt: this.encrypt, title: this.title, author: this.author, subject: this.subject, creator: this.creator });
    this.canv = canv; this.page = 0; this._pageOpen = false; this._nextPT = null; this.pageTemplate = null;
    if (this.title) canv.setTitle(this.title); if (this.author) canv.setAuthor(this.author); if (this.subject) canv.setSubject(this.subject);
    if (this.keywords) canv.setKeywords(this.keywords); if (this.creator) canv.setCreator(this.creator);
    this.beforeDocument();
    this._openPage();
    while (story.length) this._handle(story.shift(), story);
    if (this._pageOpen) this._closePage();
    this.afterDocument();
    return canv.save();
  }

  _handle(f, story) {
    const doc = this;
    if (f instanceof NextPageTemplate) { doc._nextPT = f.pt; return; }
    if (f instanceof Indenter) { doc.frame.leftExtra += f.left; doc.frame.rightExtra += f.right; return; }
    if (f instanceof ActionFlowable) { f.action(doc.canv, doc); return; }
    if (f instanceof PageBreak) { if (doc._count > 0 || !doc.frame._atTop) doc._newPage(); return; }
    if (f instanceof FrameBreak) { if (!doc.frame._atTop) doc._nextFrame(); return; }
    if (f instanceof CondPageBreak) { if (!doc.frame._atTop && doc.frame.availableHeight < f.height) doc._nextFrame(); return; }
    for (let guard = 0; guard < 10000; guard++) {
      const frame = doc.frame;
      if (frame.add(f, doc.canv)) { doc._count++; doc._after(f, frame); return; }
      const S = doc.allowSplitting ? frame.split(f, doc.canv) : [];
      if (S.length) {
        if (isControl(S[0])) { story.unshift(...S); return; }
        const first = S[0];
        if (frame.add(first, doc.canv, true)) { doc._count++; doc._after(first, frame); story.unshift(...S.slice(1)); doc._nextFrame(); return; }
      }
      if (frame._atTop) {
        const [w, h] = f.wrapOn(doc.canv, frame.availableWidth, 1e9);
        if (h === 0 && w === 0) return;
        throw new LayoutError(`Élément « ${f.constructor.name} » trop grand pour la page ${doc.page} (${fmt(w)} × ${fmt(h)} pour un cadre de ${fmt(frame.availableWidth)} × ${fmt(frame._aH)}).`);
      }
      doc._nextFrame();
    }
    throw new LayoutError("Mise en page impossible (boucle).");
  }
  _after(f, frame) {
    this._lastFlowableTop = frame._lastTop;
    if (this.autoOutline) {
      const paras = f instanceof Paragraph ? [f] : f instanceof KeepTogether ? f._content.filter((x) => x instanceof Paragraph) : [];
      for (const p of paras) {
        const m = /^Heading([1-6])$/.exec((p.style && p.style.name) || "");
        if (!m) continue;
        this._hseq = (this._hseq || 0) + 1;
        const key = `h${this._hseq}_p${this.page}`, text = p.getPlainText(), lvl = Number(m[1]) - 1;
        this.canv.bookmarkHorizontal(key, frame._x1p, frame._lastTop, null); this.canv.addOutlineEntry(text, key, lvl, false);
        this.notify("TOCEntry", [lvl, text, this.page, key]);
      }
    }
    this.afterFlowable(f); if (this._userHooks.afterFlowable) this._userHooks.afterFlowable(f, this);
  }
  /** Génère plusieurs passes (sommaire) jusqu'à stabilité, puis renvoie les octets du PDF. */
  multiBuild(flowables, maxPasses = 4, ...args) {
    const story = flatten(Array.isArray(flowables) ? flowables : [flowables]);
    this._tocs = story.filter((f) => f instanceof TableOfContents);
    let bytes = null, prev = null;
    for (let pass = 0; pass < maxPasses; pass++) {
      for (const t of this._tocs) t.beginPass();
      this._hseq = 0;
      const copy = story.map((f) => f);
      bytes = this.build(copy, ...args);
      const sig = JSON.stringify(this._tocs.map((t) => t._next));
      for (const t of this._tocs) t.endPass();
      if (sig === prev) break; prev = sig;
    }
    return bytes;
  }
}

export class SimpleDocTemplate extends BaseDocTemplate {
  constructor(filename = "document.pdf", options = {}) {
    super(filename, options);
    this._simple = true;
  }
  build(flowables, onFirstPage = null, onLaterPages = null, canvasmaker = Canvas) {
    if (!this.pageTemplates.length) {
      const mk = () => [new Frame(this.leftMargin, this.bottomMargin, this.pagesize[0] - this.leftMargin - this.rightMargin, this.pagesize[1] - this.topMargin - this.bottomMargin, { id: "normal" })];
      this._autoTemplates = true;
      this.pageTemplates = [new PageTemplate("First", mk(), (c, d) => onFirstPage && onFirstPage(c, d), null, null, "Later"), new PageTemplate("Later", mk(), (c, d) => onLaterPages && onLaterPages(c, d))];
    } else if (this._autoTemplates) { const [first, later] = this.pageTemplates; first.onPage = (c, d) => onFirstPage && onFirstPage(c, d); later.onPage = (c, d) => onLaterPages && onLaterPages(c, d); }
    return super.build(flowables, onFirstPage, onLaterPages, canvasmaker);
  }
}

/** Ligne de sommaire : texte, points de conduite, numéro de page (cliquable). */
class TOCLine extends Flowable {
  constructor(text, page, key, style, indent) { super(); Object.assign(this, { text, page, key, style, indent }); }
  getSpaceBefore() { return this.style.spaceBefore || 0; } getSpaceAfter() { return this.style.spaceAfter || 0; }
  wrap(aw) { this.width = aw; this.height = this.style.leading; return [aw, this.height]; }
  draw() {
    const c = this.canv, s = this.style, f = getFont(s.fontName), pg = String(this.page), pw = f.stringWidth(pg, s.fontSize), W = this.width;
    c.setFont(s.fontName, s.fontSize); c.setFillColor(s.textColor);
    const [asc] = f.getAscentDescent(s.fontSize), y = this.height - asc - (this.height - s.fontSize) / 2 + 1;
    let t = this.text; const maxW = W - this.indent - pw - 18;
    while (t.length > 1 && f.stringWidth(t, s.fontSize) > maxW) t = t.slice(0, -1);
    if (t !== this.text) t = t.slice(0, -1) + "…";
    c.drawString(this.indent, y, t); c.drawRightString(W, y, pg);
    const tw = f.stringWidth(t, s.fontSize), dot = f.stringWidth(". ", s.fontSize);
    let x = this.indent + tw + 6; const end = W - pw - 6;
    const dots = []; for (; x + dot < end; x += dot) dots.push(". ");
    if (dots.length) { c.setFillColor(colors.grey); c.drawString(end - dot * dots.length, y, dots.join("")); }
    if (this.key) c.linkRect("", this.key, [0, 0, W, this.height], true);
  }
}

/** Sommaire : à utiliser avec doc.multiBuild(story) ; les titres Heading1–6 y sont ajoutés si doc.autoOutline est actif. */
export class TableOfContents extends Flowable {
  constructor({ levelStyles = null, title = null } = {}) {
    super(); this.entries = []; this._next = [];
    const base = getSampleStyleSheet().Normal;
    this.levelStyles = levelStyles || [0, 1, 2].map((i) => base.clone({ fontSize: i === 0 ? 11 : 10, leading: i === 0 ? 17 : 15, fontName: i === 0 ? "Helvetica-Bold" : "Helvetica", leftIndent: 0 }, "TOC" + i));
    this.isTOC = true;
  }
  beginPass() { this._next = []; }
  endPass() { this.entries = this._next; }
  notify(kind, payload) { if (kind === "TOCEntry") this._next.push(payload); }
  _lines() { return this.entries.map(([lvl, text, page, key]) => new TOCLine(text, page, key, this.levelStyles[Math.min(lvl, this.levelStyles.length - 1)], 14 * lvl)); }
  wrap(aw, ah) { this._ls = this._lines(); let h = 0; for (const l of this._ls) h += l.wrapOn(this.canv, aw, ah)[1]; this.width = aw; this.height = h; return [aw, h]; }
  split(aw, ah) {
    this.wrap(aw, ah); if (this.height <= ah) return [];
    let h = 0, k = 0; while (k < this._ls.length && h + this._ls[k].style.leading <= ah) { h += this._ls[k].style.leading; k++; }
    if (k === 0 || k >= this._ls.length) return [];
    return [...this._ls.slice(0, k), ...this._ls.slice(k)].reduce((acc, l, i) => (i === 0 ? [[l]] : (i < k ? (acc[0].push(l), acc) : (acc[1] = acc[1] || [], acc[1].push(l), acc))), []).map((arr) => new KeepTogetherLines(arr));
  }
  draw() { let y = this.height; for (const l of this._ls) { y -= l.height; l.drawOn(this.canv, 0, y); } }
}
class KeepTogetherLines extends Flowable {
  constructor(lines) { super(); this.lines = lines; }
  wrap(aw) { let h = 0; for (const l of this.lines) h += l.wrapOn(this.canv, aw, 1e9)[1]; this.width = aw; this.height = h; return [aw, h]; }
  draw() { let y = this.height; for (const l of this.lines) { y -= l.height; l.drawOn(this.canv, 0, y); } }
}
