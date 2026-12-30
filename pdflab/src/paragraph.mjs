// pdfLab — Paragraph (équivalent de reportlab.platypus.paragraph) : mini-balisage XML, césure aux espaces, alignements, puces, liens.
import { PdfLabError, fmt } from "./utils.mjs";
import { toColor, colors } from "./colors.mjs";
import { getFont, fontVariant } from "./fonts.mjs";
import { Flowable, KeepTogether, Spacer } from "./flowables.mjs";
import { ParagraphStyle, getSampleStyleSheet, TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY } from "./styles.mjs";

const LATIN1 = "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml".split(" ");
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", trade: "™", oelig: "œ", OElig: "Œ", larr: "←", rarr: "→", check: "✓", infin: "∞", ne: "≠", le: "≤", ge: "≥" };
LATIN1.forEach((n, i) => { ENTITIES[n] = String.fromCharCode(160 + i); });

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (m, e) => {
    if (e[0] === "#") { const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(cp) ? String.fromCodePoint(cp) : m; }
    return ENTITIES[e] ?? m;
  });
}
export const escapeMarkup = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const attrs = (src) => { const o = {}; const re = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g; let m; while ((m = re.exec(src))) o[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? ""); return o; };

function transformText(t, mode) {
  if (!mode) return t;
  if (mode === "uppercase") return t.toUpperCase(); if (mode === "lowercase") return t.toLowerCase();
  if (mode === "capitalize") return t.replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  return t;
}

/** Analyse le balisage → liste de jetons { text, st } | { br } | { anchor }. */
function tokenize(markup, style) {
  const base = { fontName: style.fontName, fontSize: style.fontSize, color: style.textColor, underline: false, strike: false, rise: 0, link: null, back: null };
  const stack = [base], out = [];
  let st = base;
  const push = (patch) => { st = { ...st, ...patch }; stack.push(st); };
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)\s*(\/?)>/g;
  let last = 0, m; const src = String(markup ?? "");
  const text = (t) => { if (t) out.push({ t: "text", text: transformText(decodeEntities(t), style.textTransform), st }); };
  while ((m = re.exec(src))) {
    text(src.slice(last, m.index)); last = re.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    const closing = m[1] === "/", tag = m[2].toLowerCase(), self = m[4] === "/", at = attrs(m[3] || "");
    if (tag === "br") { if (!closing) out.push({ t: "br" }); continue; }
    if (closing) { if (stack.length > 1) { stack.pop(); st = stack[stack.length - 1]; } continue; }
    switch (tag) {
      case "b": case "strong": push({ fontName: fontVariant(st.fontName, true, undefined) }); break;
      case "i": case "em": push({ fontName: fontVariant(st.fontName, undefined, true) }); break;
      case "u": push({ underline: true }); break;
      case "strike": case "s": case "del": push({ strike: true }); break;
      case "super": case "sup": push({ rise: st.rise + st.fontSize * 0.35, fontSize: st.fontSize * 0.7 }); break;
      case "sub": push({ rise: st.rise - st.fontSize * 0.2, fontSize: st.fontSize * 0.7 }); break;
      case "font": case "span": {
        const patch = {};
        const face = at.name || at.face || at.fontname; if (face) patch.fontName = face;
        if (at.size) patch.fontSize = parseFloat(at.size) || st.fontSize;
        if (at.color || at.fg || at.fillcolor) patch.color = toColor(at.color || at.fg || at.fillcolor, st.color);
        if (at.backcolor || at.backcolour || at.bg) patch.back = toColor(at.backcolor || at.backcolour || at.bg, null);
        push(patch); break;
      }
      case "a": case "link": {
        if (at.name || at.id) out.push({ t: "anchor", name: at.name || at.id });
        if (at.href || at.destination) { const h = at.href || "#" + at.destination; push({ link: h, underline: st.underline, color: at.color ? toColor(at.color, st.color) : st.color }); } else push({});
        break;
      }
      case "para": case "p": case "div": push({}); break;
      default: push({}); // balise inconnue : ignorée
    }
    if (self && stack.length > 1) { stack.pop(); st = stack[stack.length - 1]; }
  }
  text(src.slice(last));
  return out;
}

function toWords(tokens) {
  const words = []; let cur = null;
  const finish = (space) => { if (cur) { cur.spaceAfter = space; words.push(cur); cur = null; } else if (space && words.length && !words[words.length - 1].br) words[words.length - 1].spaceAfter = true; };
  for (const tk of tokens) {
    if (tk.t === "br") { finish(false); words.push({ br: true, parts: [], spaceAfter: false }); }
    else if (tk.t === "anchor") { cur = cur || { parts: [], spaceAfter: false }; cur.parts.push({ anchor: tk.name, text: "" }); }
    else {
      for (const piece of tk.text.split(/([ \t\r\n\f]+)/)) {
        if (piece === "") continue;
        if (/^[ \t\r\n\f]+$/.test(piece)) finish(true);
        else { cur = cur || { parts: [], spaceAfter: false }; cur.parts.push({ text: piece, ...tk.st }); }
      }
    }
  }
  finish(false);
  return words;
}

const partWidth = (p) => (p.text ? getFont(p.fontName).stringWidth(p.text, p.fontSize) : 0);
function measureWord(w) {
  if (w.br) { w.width = 0; w.space = 0; return w; }
  w.width = 0; for (const p of w.parts) { p.width = partWidth(p); w.width += p.width; }
  const lp = [...w.parts].reverse().find((p) => p.text) || w.parts[w.parts.length - 1];
  w.space = w.spaceAfter && lp && lp.text !== undefined ? getFont(lp.fontName || "Helvetica").stringWidth(" ", lp.fontSize || 10) : 0;
  return w;
}
function splitWord(w, avail) {
  // coupe un mot trop long caractère par caractère
  const pieces = []; let cur = { parts: [], spaceAfter: false, width: 0 };
  for (const p of w.parts) {
    if (!p.text) { cur.parts.push(p); continue; }
    let buf = "";
    for (const ch of p.text) {
      const cw = getFont(p.fontName).stringWidth(ch, p.fontSize);
      const bw = buf ? getFont(p.fontName).stringWidth(buf, p.fontSize) : 0;
      if (cur.width + bw + cw > avail && (buf || cur.parts.some((x) => x.text))) {
        if (buf) { cur.parts.push({ ...p, text: buf }); cur.width += bw; buf = ""; }
        pieces.push(cur); cur = { parts: [], spaceAfter: false, width: 0 };
      }
      buf += ch;
    }
    if (buf) { cur.parts.push({ ...p, text: buf }); cur.width += getFont(p.fontName).stringWidth(buf, p.fontSize); }
  }
  if (cur.parts.length) pieces.push(cur);
  if (pieces.length) pieces[pieces.length - 1].spaceAfter = w.spaceAfter;
  return pieces.map((x) => { x.parts.forEach((p) => { if (p.text) p.width = partWidth(p); }); return measureWord(x); });
}

export class Paragraph extends Flowable {
  /** new Paragraph("Texte <b>gras</b>", style, bulletText?) */
  constructor(text, style = null, bulletText = null, options = {}) {
    super();
    this.style = style || getSampleStyleSheet().Normal;
    this.text = String(text ?? "");
    this.bulletText = bulletText;
    this.frags = null; this._lines = null; this._w = null; this._fixed = false;
    this.hAlign = "LEFT";
    this.caseSensitive = true;
    if (options.id) this.id = options.id;
  }
  get keepWithNext() { return !!this.style.keepWithNext; }
  set keepWithNext(v) { /* piloté par le style */ }
  getSpaceBefore() { return this.style.spaceBefore || 0; }
  getSpaceAfter() { return this.style.spaceAfter || 0; }
  _prepare() {
    if (this._words) return;
    this._words = toWords(tokenize(this.text, this.style)).map(measureWord);
  }
  /** Texte brut sans balises. */
  getPlainText() { this._prepare(); return this._words.map((w) => (w.br ? "\n" : w.parts.map((p) => p.text || "").join("") + (w.spaceAfter ? " " : ""))).join("").trim(); }
  minWidth() { this._prepare(); return Math.max(0, ...this._words.map((w) => w.width)) + this.style.leftIndent + this.style.rightIndent + 2 * (this.style.borderPadding || 0); }
  /** Largeur du paragraphe sur une seule ligne (sans retours forcés). */
  naturalWidth() { this._prepare(); let cur = 0, best = 0; for (const w of this._words) { if (w.br) { best = Math.max(best, cur); cur = 0; continue; } cur += w.width + w.space; } return Math.max(best, cur) + this.style.leftIndent + this.style.rightIndent + 2 * (this.style.borderPadding || 0); }

  _layout(availWidth) {
    this._prepare();
    const s = this.style, bp = s.borderPadding || 0;
    const full = Math.max(1, availWidth - s.leftIndent - s.rightIndent);
    const lines = []; let line = null;
    const startLine = () => { const idx = lines.length; const avail = Math.max(1, full - (idx === 0 ? s.firstLineIndent : 0)); line = { words: [], width: 0, avail, first: idx === 0, br: false, last: false }; lines.push(line); return line; };
    const queue = this._words.map((w) => w);
    let i = 0;
    while (i < queue.length) {
      const w = queue[i];
      if (w.br) { if (!line) startLine(); line.br = true; line = null; i++; continue; }
      if (!line) startLine();
      const gap = line.words.length ? line.words[line.words.length - 1].space : 0;
      if (line.words.length && line.width + gap + w.width > line.avail + 0.01) { line = null; continue; }
      if (!line.words.length && w.width > line.avail && s.splitLongWords) {
        const pieces = splitWord(w, line.avail);
        if (pieces.length > 1) { queue.splice(i, 1, ...pieces); continue; }
      }
      line.width += gap + w.width; line.words.push(w); i++;
    }
    if (!lines.length) startLine();
    // ligne vide créée par un <br/> final
    while (lines.length > 1 && !lines[lines.length - 1].words.length && !lines[lines.length - 2].br) lines.pop();
    lines.forEach((l, k) => { l.last = k === lines.length - 1 || l.br; l.isFinal = k === lines.length - 1; });
    // largeur effective du texte (sans l'espace final)
    for (const l of lines) {
      let a = 0, d = 0; for (const w of l.words) for (const p of w.parts) if (p.text) { const [pa, pd] = getFont(p.fontName).getAscentDescent(p.fontSize); a = Math.max(a, pa + (p.rise > 0 ? p.rise : 0)); d = Math.min(d, pd + (p.rise < 0 ? p.rise : 0)); }
      l.ascent = a || getFont(s.fontName).getAscentDescent(s.fontSize)[0]; l.descent = d;
    }
    return lines;
  }
  wrap(availWidth, availHeight) {
    const s = this.style, bp = s.borderPadding || 0;
    if (!(this._fixed && this._w === availWidth)) { if (this._fixed) { /* paragraphe issu d'un split : mêmes lignes */ } else { this._lines = this._layout(availWidth); } }
    this._w = availWidth;
    this.width = availWidth;
    this.height = this._lines.length * s.leading + 2 * bp;
    return [availWidth, this.height];
  }
  _derive(lines, styleOverrides = {}, withBullet = false) {
    const p = new Paragraph(this.text, Object.keys(styleOverrides).length ? this.style.clone(styleOverrides) : this.style, withBullet ? this.bulletText : null);
    p._words = this._words; p._lines = lines; p._fixed = true; p._w = this._w; p.hAlign = this.hAlign;
    return p;
  }
  split(availWidth, availHeight) {
    const s = this.style, bp = 2 * (s.borderPadding || 0);
    if (!this._lines || this._w !== availWidth) this.wrap(availWidth, availHeight);
    const total = this._lines.length;
    let n = Math.floor((availHeight - bp) / s.leading);
    if (n >= total || n <= 0) return [];
    if (n === 1 && !s.allowOrphans && total > 1) return [];
    if (!s.allowWidows && total - n === 1) n -= 1;
    if (n <= 0) return [];
    return [this._derive(this._lines.slice(0, n), {}, true), this._derive(this._lines.slice(n), { spaceBefore: 0 }, false)];
  }
  draw() {
    const c = this.canv, s = this.style, bp = s.borderPadding || 0, H = this.height, full = this._w - s.leftIndent - s.rightIndent;
    if (s.backColor || (s.borderWidth && s.borderColor)) {
      c.saveState();
      const stroke = s.borderWidth && s.borderColor ? 1 : 0;
      if (s.backColor) c.setFillColor(s.backColor);
      if (stroke) { c.setStrokeColor(s.borderColor); c.setLineWidth(s.borderWidth); }
      const x = s.leftIndent - bp, w = full + 2 * bp;
      if (s.borderRadius) c.roundRect(x, 0, w, H, s.borderRadius, stroke, s.backColor ? 1 : 0); else c.rect(x, 0, w, H, stroke, s.backColor ? 1 : 0);
      c.restoreState();
    }
    c.saveState();
    let top = H - bp;
    this._lines.forEach((line, idx) => {
      const baseY = top - (idx * s.leading) - Math.min(line.ascent, s.leading);
      const indent = s.leftIndent + (line.first ? s.firstLineIndent : 0);
      const avail = line.avail ?? full;
      let x = indent, extra = 0;
      const gaps = line.words.length - 1;
      const slack = avail - line.width;
      if (s.alignment === TA_CENTER) x += slack / 2;
      else if (s.alignment === TA_RIGHT) x += slack;
      else if (s.alignment === TA_JUSTIFY && gaps > 0 && (!line.last || (line.last && s.justifyLastLine && !line.br) || (line.br && s.justifyBreaks)) && slack > 0) extra = slack / gaps;
      if (idx === 0 && this.bulletText) {
        c.saveState();
        c.setFont(s.bulletFontName, s.bulletFontSize); c.setFillColor(s.bulletColor || s.textColor);
        const bw = c.stringWidth(this.bulletText, s.bulletFontName, s.bulletFontSize);
        const bx = s.bulletAnchor === "end" ? s.bulletIndent - bw : s.bulletIndent;
        c.drawString(bx, baseY, this.bulletText); c.restoreState();
      }
      this._drawLine(c, line, x, baseY, extra);
    });
    c.restoreState();
  }
  _drawLine(c, line, x0, y, extra) {
    const segs = [];
    const addSeg = (type, x1, x2, st, yy, th) => {
      const key = type + "|" + (st.k || "");
      const prev = [...segs].reverse().find((q) => q.key === key && q.y === yy && Math.abs(q.x2 - x1) < 0.6);
      if (prev) prev.x2 = x2; else segs.push({ key, type, x1, x2, st, y: yy, th });
    };
    let x = x0;
    line.words.forEach((w, wi) => {
      const spaceW = (w.space || 0) + extra;
      for (const p of w.parts) {
        if (p.anchor) { c.bookmarkHorizontal(p.anchor, x, y + this.style.fontSize, null); continue; }
        if (!p.text) continue;
        const pw = p.width;
        if (p.back) { c.saveState(); c.setFillColor(p.back); const [pa, pd] = getFont(p.fontName).getAscentDescent(p.fontSize); c.rect(x, y + pd, pw + (wi < line.words.length - 1 && w.spaceAfter ? spaceW : 0), pa - pd, 0, 1); c.restoreState(); }
        c.setFont(p.fontName, p.fontSize); c.setFillColor(p.color);
        c.drawString(x, y + p.rise, p.text);
        const th = Math.max(0.4, p.fontSize * (this.style.underlineWidth || 0.05));
        const reach = x + pw + (wi < line.words.length - 1 && w.spaceAfter && p === w.parts[w.parts.length - 1] ? spaceW : 0);
        if (p.underline) addSeg("u", x, reach, { k: p.color.css() }, y + p.rise - p.fontSize * 0.12, th);
        if (p.strike) addSeg("s", x, reach, { k: p.color.css() }, y + p.rise + p.fontSize * 0.3, th);
        if (p.link) { const [pa, pd] = getFont(p.fontName).getAscentDescent(p.fontSize); addSeg("l", x, reach, { k: p.link, link: p.link }, y + pd, pa - pd); }
        x += pw;
      }
      if (w.spaceAfter) x += spaceW;
    });
    for (const sg of segs) {
      if (sg.type === "l") {
        const rect = [sg.x1, sg.y, sg.x2, sg.y + sg.th];
        if (sg.st.link.startsWith("#")) c.linkRect("", sg.st.link.slice(1), rect, true); else c.linkURL(sg.st.link, rect, true);
      } else {
        c.saveState(); c.setLineWidth(sg.th); c.setStrokeColor(sg.st.k); c.line(sg.x1, sg.y, sg.x2, sg.y); c.restoreState();
      }
    }
  }
}

/** Liste à puces ou numérotée (équivalent simplifié de ListFlowable). */
export class ListFlowable extends Flowable {
  /**
   * new ListFlowable(["un", "deux", new Paragraph(…)], { bulletType: "bullet" | "1" | "a" | "A" | "i" | "I", start, leftIndent, bulletFontName, bulletFontSize, bulletColor, style })
   * Les éléments texte sont convertis en Paragraph ; un élément peut être un tableau [texte, sousListe].
   */
  constructor(items, options = {}) {
    super();
    const ss = getSampleStyleSheet();
    this.style = options.style || ss.Normal;
    this.bulletType = options.bulletType || "bullet"; this.start = options.start ?? (this.bulletType === "bullet" ? "•" : 1);
    this.leftIndent = options.leftIndent ?? 18; this.bulletFontName = options.bulletFontName || this.style.fontName; this.bulletFontSize = options.bulletFontSize || this.style.fontSize;
    this.bulletColor = options.bulletColor || null; this.bulletFormat = options.bulletFormat || null; this.spaceBetween = options.spaceBetween ?? 0;
    this.spaceBefore = options.spaceBefore ?? 0; this.spaceAfter = options.spaceAfter ?? 0;
    this.flowables = [];
    let n = typeof this.start === "number" ? this.start : 1;
    const label = (k) => {
      if (this.bulletFormat) return this.bulletFormat.replace("%s", this._fmtNum(k));
      if (this.bulletType === "bullet") return String(this.start);
      return this._fmtNum(k) + ".";
    };
    for (const it of items) {
      let content = it, sub = null;
      if (Array.isArray(it)) { content = it[0]; sub = it.slice(1); }
      const p = content instanceof Flowable ? content : new Paragraph(String(content), this.style.clone({ leftIndent: 0, firstLineIndent: 0, spaceBefore: this.spaceBetween }));
      this.flowables.push({ f: p, bullet: label(n) });
      if (sub) for (const sf of sub) this.flowables.push({ f: sf, bullet: null, nested: true });
      n++;
    }
  }
  _fmtNum(k) {
    const t = this.bulletType;
    if (t === "a") return String.fromCharCode(96 + ((k - 1) % 26) + 1); if (t === "A") return String.fromCharCode(64 + ((k - 1) % 26) + 1);
    if (t === "i" || t === "I") { const r = roman(k); return t === "i" ? r.toLowerCase() : r; }
    return String(k);
  }
  _build(aw) {
    const out = [];
    for (const it of this.flowables) {
      const f = it.f;
      const [w, h] = f.wrapOn(this.canv, aw - this.leftIndent, 1e9);
      out.push({ f, bullet: it.bullet, h, w });
    }
    return out;
  }
  wrap(aw, ah) {
    this._aw = aw; this._items = this._build(aw);
    let h = 0, prev = 0; this._items.forEach((it, i) => { const sb = i ? Math.max(it.f.getSpaceBefore() - prev, 0) : 0; it.y = h + sb; h += sb + it.h; prev = it.f.getSpaceAfter(); });
    this.width = aw; this.height = h; return [aw, h];
  }
  split(aw, ah) {
    this.wrap(aw, ah);
    if (this.height <= ah) return [];
    let k = 0; while (k < this._items.length && this._items[k].y + this._items[k].h <= ah) k++;
    if (k === 0 || k >= this._items.length) return [];
    const mk = (arr, startNum) => { const l = new ListFlowable([], { style: this.style, bulletType: this.bulletType, leftIndent: this.leftIndent, bulletFontName: this.bulletFontName, bulletFontSize: this.bulletFontSize, bulletColor: this.bulletColor, start: this.start, bulletFormat: this.bulletFormat }); l.flowables = arr; return l; };
    return [mk(this.flowables.slice(0, k)), mk(this.flowables.slice(k))];
  }
  draw() {
    const c = this.canv, H = this.height;
    for (const it of this._items) {
      const top = H - it.y; it.f.drawOn(c, this.leftIndent, top - it.h);
      if (it.bullet) {
        const st = it.f.style || this.style, [asc] = c.constructor ? [0] : [0];
        c.saveState(); c.setFont(this.bulletFontName, this.bulletFontSize); c.setFillColor(this.bulletColor || this.style.textColor);
        const a = getFont(this.bulletFontName).getAscentDescent(this.bulletFontSize)[0];
        const pad = (it.f.style && it.f.style.borderPadding) || 0;
        const y = top - pad - Math.min(it.f._lines ? it.f._lines[0].ascent : a, it.f.style ? it.f.style.leading : a);
        c.drawRightString(this.leftIndent - 4, y, it.bullet); c.restoreState();
      }
    }
  }
}
function roman(n) { const m = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]; let s = ""; for (const [v, r] of m) while (n >= v) { s += r; n -= v; } return s; }
