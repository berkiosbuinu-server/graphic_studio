// pdfLab — Table (équivalent de reportlab.platypus.tables) : colonnes automatiques, fusions (SPAN), styles par plage,
// lignes de grille, alternance de fonds, découpe sur plusieurs pages avec répétition de l'en-tête.
import { PdfLabError, LayoutError, fmt } from "./utils.mjs";
import { toColor, colors } from "./colors.mjs";
import { getFont } from "./fonts.mjs";
import { Flowable } from "./flowables.mjs";
import { Paragraph } from "./paragraph.mjs";
import { TableStyle } from "./styles.mjs";

const DEFAULT_CELL = () => ({ fontName: "Helvetica", fontSize: 10, leading: 12, color: colors.black, align: "LEFT", valign: "BOTTOM", padL: 6, padR: 6, padT: 3, padB: 3, back: null });
const CAPS = { butt: 0, round: 1, square: 2 };

const isFlowable = (v) => v instanceof Flowable;
const normAlign = (a) => String(a ?? "LEFT").toUpperCase();

/** Table : new Table(data, { colWidths, rowHeights, style, repeatRows, hAlign }) — data = tableau de lignes ; cellule = texte, nombre, Flowable ou tableau de Flowables. */
export class Table extends Flowable {
  constructor(data, colWidthsOrOptions = null, rowHeights = null, options = {}) {
    super();
    let o = {};
    if (Array.isArray(colWidthsOrOptions) || typeof colWidthsOrOptions === "number") o = { colWidths: colWidthsOrOptions, rowHeights, ...options };
    else o = { ...(colWidthsOrOptions || {}), ...(rowHeights && !Array.isArray(rowHeights) ? rowHeights : {}) };
    if (!Array.isArray(data) || !data.length) throw new PdfLabError("Table : au moins une ligne de données est requise.");
    this._data = data.map((r) => (Array.isArray(r) ? r.slice() : [r]));
    this._nrows = this._data.length; this._ncols = Math.max(...this._data.map((r) => r.length));
    for (const r of this._data) while (r.length < this._ncols) r.push("");
    const nc = this._ncols, nr = this._nrows;
    this._colSpec = o.colWidths == null ? new Array(nc).fill(null) : Array.isArray(o.colWidths) ? o.colWidths.slice() : new Array(nc).fill(o.colWidths);
    while (this._colSpec.length < nc) this._colSpec.push(null);
    this._rowSpec = o.rowHeights == null ? new Array(nr).fill(null) : Array.isArray(o.rowHeights) ? o.rowHeights.slice() : new Array(nr).fill(o.rowHeights);
    while (this._rowSpec.length < nr) this._rowSpec.push(null);
    this.repeatRows = o.repeatRows ?? 0; this.splitByRow = o.splitByRow ?? 1; this.hAlign = o.hAlign || "CENTER"; this.vAlign = o.vAlign || "MIDDLE";
    this.spaceBefore = o.spaceBefore ?? 0; this.spaceAfter = o.spaceAfter ?? 0;
    this._cmds = [];
    this.setStyle(o.style || []);
  }
  setStyle(style) {
    const cmds = style instanceof TableStyle ? style.getCommands() : Array.isArray(style) ? style : [];
    for (const c of cmds) this._cmds.push(c);
    return this;
  }
  get data() { return this._data; }

  // ———— résolution des commandes ————
  _idx(v, n) { return v < 0 ? n + v : v; }
  _range(start, stop) {
    const c0 = this._idx(start[0], this._ncols), r0 = this._idx(start[1], this._nrows), c1 = this._idx(stop[0], this._ncols), r1 = this._idx(stop[1], this._nrows);
    return { c0: Math.max(0, Math.min(c0, c1)), c1: Math.min(this._ncols - 1, Math.max(c0, c1)), r0: Math.max(0, Math.min(r0, r1)), r1: Math.min(this._nrows - 1, Math.max(r0, r1)) };
  }
  _resolve() {
    const nr = this._nrows, nc = this._ncols;
    this._cs = Array.from({ length: nr }, () => Array.from({ length: nc }, DEFAULT_CELL));
    this._spans = []; this._backs = []; this._h = new Map(); this._v = new Map();
    const setLine = (map, key, line) => map.set(key, line);
    for (const cmd of this._cmds) {
      const [name0, start, stop, ...args] = cmd; const name = String(name0).toUpperCase();
      if (!start || !stop) throw new PdfLabError(`Commande de table « ${name0} » incomplète (début et fin de plage attendus).`);
      const { c0, c1, r0, r1 } = this._range(start, stop);
      const each = (fn) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(this._cs[r][c], r, c); };
      switch (name) {
        case "FONT": each((s) => { s.fontName = args[0] ?? s.fontName; if (args[1] != null) { s.fontSize = args[1]; s.leading = args[2] ?? args[1] * 1.2; } }); break;
        case "FONTNAME": case "FACE": each((s) => { s.fontName = args[0]; }); break;
        case "FONTSIZE": case "SIZE": each((s) => { s.fontSize = args[0]; if (!s._leadSet) s.leading = args[0] * 1.2; }); break;
        case "LEADING": each((s) => { s.leading = args[0]; s._leadSet = true; }); break;
        case "TEXTCOLOR": case "TEXTCOLOUR": each((s) => { s.color = toColor(args[0]); }); break;
        case "ALIGN": case "ALIGNMENT": each((s) => { s.align = normAlign(args[0]); }); break;
        case "VALIGN": each((s) => { s.valign = normAlign(args[0]); }); break;
        case "LEFTPADDING": each((s) => { s.padL = args[0]; }); break;
        case "RIGHTPADDING": each((s) => { s.padR = args[0]; }); break;
        case "TOPPADDING": each((s) => { s.padT = args[0]; }); break;
        case "BOTTOMPADDING": each((s) => { s.padB = args[0]; }); break;
        case "PADDING": each((s) => { s.padL = s.padR = s.padT = s.padB = args[0]; }); break;
        case "BACKGROUND": case "BACKCOLOR": case "BACKCOLOUR": each((s) => { s.back = args[0] == null ? null : toColor(args[0]); }); break;
        case "ROWBACKGROUNDS": { const cols = args[0]; for (let r = r0; r <= r1; r++) { const col = cols[(r - r0) % cols.length]; for (let c = c0; c <= c1; c++) this._cs[r][c].back = col == null ? null : toColor(col); } break; }
        case "COLBACKGROUNDS": { const cols = args[0]; for (let c = c0; c <= c1; c++) { const col = cols[(c - c0) % cols.length]; for (let r = r0; r <= r1; r++) this._cs[r][c].back = col == null ? null : toColor(col); } break; }
        case "SPAN": this._spans.push({ c0, c1, r0, r1 }); break;
        case "NOSPLIT": case "ROUNDEDCORNERS": case "VALIGNMENT": break;
        default: {
          if (!["GRID", "BOX", "OUTLINE", "INNERGRID", "LINEBELOW", "LINEABOVE", "LINEBEFORE", "LINEAFTER", "INNERGRIDLINES"].includes(name)) throw new PdfLabError(`Commande de table inconnue : « ${name0} ».`);
          const line = { w: args[0] ?? 1, color: toColor(args[1] ?? colors.black), cap: typeof args[2] === "string" ? CAPS[args[2]] ?? 1 : args[2] ?? 1, dash: args[3] || null };
          const H = (r, c) => setLine(this._h, r + "," + c, line), V = (c, r) => setLine(this._v, c + "," + r, line);
          if (name === "GRID" || name === "BOX" || name === "OUTLINE") {
            for (let c = c0; c <= c1; c++) { H(r0, c); H(r1 + 1, c); }
            for (let r = r0; r <= r1; r++) { V(c0, r); V(c1 + 1, r); }
          }
          if (name === "GRID" || name === "INNERGRID") {
            for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { if (r > r0) H(r, c); if (c > c0) V(c, r); }
          }
          if (name === "LINEABOVE") for (let c = c0; c <= c1; c++) H(r0, c);
          if (name === "LINEBELOW") for (let c = c0; c <= c1; c++) H(r1 + 1, c);
          if (name === "LINEBEFORE") for (let r = r0; r <= r1; r++) V(c0, r);
          if (name === "LINEAFTER") for (let r = r0; r <= r1; r++) V(c1 + 1, r);
        }
      }
    }
    // cartographie des fusions
    this._spanAt = new Map();
    for (const s of this._spans) for (let r = s.r0; r <= s.r1; r++) for (let c = s.c0; c <= s.c1; c++) this._spanAt.set(r + "," + c, s);
  }

  // ———— mesure ————
  _cellKind(v) { return isFlowable(v) ? "f" : Array.isArray(v) && v.length && v.every(isFlowable) ? "fl" : "t"; }
  _textLines(v) { return String(v ?? "").split(/\r\n|\r|\n/); }
  _measureCell(r, c, availW) {
    const v = this._data[r][c], s = this._cs[r][c], k = this._cellKind(v), iw = Math.max(1, availW - s.padL - s.padR);
    if (k === "t") {
      const lines = this._textLines(v), f = getFont(s.fontName);
      return { w: Math.max(0, ...lines.map((l) => f.stringWidth(l, s.fontSize))) + s.padL + s.padR, h: lines.length * s.leading + s.padT + s.padB, lines };
    }
    const list = k === "f" ? [v] : v; let h = 0, w = 0, prev = 0;
    list.forEach((f, i) => { const [fw, fh] = f.wrapOn(this.canv, iw, 1e9); const sb = i ? Math.max(f.getSpaceBefore() - prev, 0) : 0; h += sb + fh; w = Math.max(w, fw); prev = f.getSpaceAfter(); });
    return { w: w + s.padL + s.padR, h: h + s.padT + s.padB };
  }
  _naturalWidth(r, c) {
    const v = this._data[r][c], s = this._cs[r][c], k = this._cellKind(v);
    if (k === "t") return this._measureCell(r, c, 1e9).w;
    const list = k === "f" ? [v] : v;
    return Math.max(...list.map((f) => (f instanceof Paragraph ? f.naturalWidth() : f.minWidth ? Math.max(f.minWidth(), f.width || 0, (f.wrapOn(this.canv, 1e9, 1e9) || [0])[0]) : 0))) + s.padL + s.padR;
  }
  _minWidth(r, c) {
    const v = this._data[r][c], s = this._cs[r][c], k = this._cellKind(v);
    if (k === "t") return this._measureCell(r, c, 1e9).w;
    const list = k === "f" ? [v] : v;
    return Math.max(...list.map((f) => (f instanceof Paragraph ? f.minWidth() : f.minWidth ? f.minWidth() : 0))) + s.padL + s.padR;
  }
  wrap(availWidth, availHeight) {
    this._resolve();
    const nr = this._nrows, nc = this._ncols;
    // largeurs
    const nat = new Array(nc).fill(0), min = new Array(nc).fill(0);
    const widths = this._colSpec.map((w) => (typeof w === "string" && w.endsWith("%") ? (availWidth * parseFloat(w)) / 100 : w));
    for (let c = 0; c < nc; c++) if (widths[c] == null) {
      for (let r = 0; r < nr; r++) { if (this._spanAt.has(r + "," + c)) continue; nat[c] = Math.max(nat[c], this._naturalWidth(r, c)); min[c] = Math.max(min[c], this._minWidth(r, c)); }
    }
    const fixed = widths.reduce((a, w) => a + (w ?? 0), 0);
    const auto = widths.map((w, c) => (w == null ? c : -1)).filter((c) => c >= 0);
    if (auto.length) {
      const room = availWidth - fixed, natSum = auto.reduce((a, c) => a + nat[c], 0);
      if (natSum <= room) auto.forEach((c) => { widths[c] = nat[c]; });
      else {
        const minSum = auto.reduce((a, c) => a + Math.min(min[c], nat[c]), 0);
        if (minSum >= room) auto.forEach((c) => { widths[c] = Math.min(min[c], nat[c]) * (room / minSum); });
        else { const t = (room - minSum) / Math.max(1e-9, natSum - minSum); auto.forEach((c) => { const lo = Math.min(min[c], nat[c]); widths[c] = lo + (nat[c] - lo) * t; }); }
      }
    }
    this._cw = widths;
    // hauteurs
    const heights = this._rowSpec.map((h) => h);
    const need = new Array(nr).fill(0);
    const spanNeeds = [];
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const sp = this._spanAt.get(r + "," + c);
      if (sp && (sp.r0 !== r || sp.c0 !== c)) continue;
      const cw = sp ? widths.slice(sp.c0, sp.c1 + 1).reduce((a, b) => a + b, 0) : widths[c];
      const m = this._measureCell(r, c, cw);
      if (sp && sp.r1 > sp.r0) spanNeeds.push({ sp, h: m.h }); else need[r] = Math.max(need[r], m.h);
    }
    for (let r = 0; r < nr; r++) if (heights[r] == null) heights[r] = need[r];
    for (const { sp, h } of spanNeeds) { const cur = heights.slice(sp.r0, sp.r1 + 1).reduce((a, b) => a + b, 0); if (h > cur) heights[sp.r1] += h - cur; }
    // lignes fusionnées sur une seule rangée mais plus hautes que la ligne : déjà couvert par need[r]
    this._rh = heights;
    this.width = widths.reduce((a, b) => a + b, 0); this.height = heights.reduce((a, b) => a + b, 0);
    return [this.width, this.height];
  }

  // ———— découpe ————
  split(availWidth, availHeight) {
    if (!this.splitByRow) return [];
    if (!this._rh || this._availW !== availWidth) { this.wrap(availWidth, availHeight); this._availW = availWidth; }
    const rep = this.repeatRows, nr = this._nrows;
    let used = 0, n = 0;
    for (let r = 0; r < nr; r++) { if (used + this._rh[r] > availHeight + 0.01) break; used += this._rh[r]; n++; }
    if (n >= nr) return [];
    const crosses = (k) => this._spans.some((s) => s.r0 < k && s.r1 >= k);
    while (n > rep && crosses(n)) n--;
    if (n <= rep) return [];
    const head = Array.from({ length: rep }, (_, i) => i);
    const a = this._sub(Array.from({ length: n }, (_, i) => i));
    const b = this._sub([...head, ...Array.from({ length: nr - n }, (_, i) => n + i)]);
    return [a, b];
  }
  _sub(rows) {
    const t = Object.create(Table.prototype);
    Object.assign(t, { width: 0, height: 0, hAlign: this.hAlign, vAlign: this.vAlign, spaceBefore: this.spaceBefore, spaceAfter: this.spaceAfter, keepWithNext: false, canv: this.canv, repeatRows: this.repeatRows, splitByRow: this.splitByRow });
    t._data = rows.map((r) => this._data[r]); t._nrows = rows.length; t._ncols = this._ncols;
    t._colSpec = this._cw.slice(); t._rowSpec = rows.map((r) => this._rh[r]);
    const pos = new Map(rows.map((old, i) => [old, i]));
    t._cmds = [];
    for (const cmd of this._cmds) {
      const [name, start, stop, ...args] = cmd; const R = this._range(start, stop);
      const mapped = []; for (let r = R.r0; r <= R.r1; r++) if (pos.has(r)) mapped.push(pos.get(r));
      mapped.sort((x, y) => x - y);
      let i = 0;
      while (i < mapped.length) { let j = i; while (j + 1 < mapped.length && mapped[j + 1] === mapped[j] + 1) j++; t._cmds.push([name, [R.c0, mapped[i]], [R.c1, mapped[j]], ...args]); i = j + 1; }
    }
    return t;
  }

  // ———— dessin ————
  draw() {
    const c = this.canv, nr = this._nrows, nc = this._ncols, cw = this._cw, rh = this._rh, H = this.height;
    const xs = [0]; for (let i = 0; i < nc; i++) xs.push(xs[i] + cw[i]);
    const ys = [H]; for (let i = 0; i < nr; i++) ys.push(ys[i] - rh[i]);   // ys[r] = haut de la ligne r
    const box = (r, col) => { const sp = this._spanAt.get(r + "," + col); if (sp) return { r0: sp.r0, r1: sp.r1, c0: sp.c0, c1: sp.c1 }; return { r0: r, r1: r, c0: col, c1: col }; };
    // fonds
    for (let r = 0; r < nr; r++) for (let col = 0; col < nc; col++) {
      const sp = this._spanAt.get(r + "," + col); if (sp && (sp.r0 !== r || sp.c0 !== col)) continue;
      const s = this._cs[r][col]; if (!s.back) continue;
      const b = box(r, col);
      c.saveState(); c.setFillColor(s.back); c.rect(xs[b.c0], ys[b.r1 + 1], xs[b.c1 + 1] - xs[b.c0], ys[b.r0] - ys[b.r1 + 1], 0, 1); c.restoreState();
    }
    // contenus
    for (let r = 0; r < nr; r++) for (let col = 0; col < nc; col++) {
      const sp = this._spanAt.get(r + "," + col); if (sp && (sp.r0 !== r || sp.c0 !== col)) continue;
      const v = this._data[r][col]; if (v === null || v === undefined || v === "") continue;
      const s = this._cs[r][col], b = box(r, col), x0 = xs[b.c0], x1 = xs[b.c1 + 1], yTop = ys[b.r0], yBot = ys[b.r1 + 1];
      const innerW = x1 - x0 - s.padL - s.padR, innerH = yTop - yBot - s.padT - s.padB;
      const k = this._cellKind(v);
      if (k === "t") {
        const lines = this._textLines(v), f = getFont(s.fontName), [asc, desc] = f.getAscentDescent(s.fontSize);
        const blockH = lines.length * s.leading;
        const off = s.valign === "TOP" ? 0 : s.valign === "MIDDLE" ? (innerH - blockH) / 2 : innerH - blockH;
        const top = yTop - s.padT - Math.max(0, off);
        c.saveState(); c.setFont(s.fontName, s.fontSize, s.leading); c.setFillColor(s.color);
        lines.forEach((ln, i) => {
          const lineTop = top - i * s.leading, base = lineTop - (s.leading - (asc - desc)) / 2 - asc;
          const w = f.stringWidth(ln, s.fontSize);
          let x = x0 + s.padL;
          if (s.align === "CENTER" || s.align === "CENTRE") x += (innerW - w) / 2; else if (s.align === "RIGHT" || s.align === "DECIMAL") x += innerW - w;
          c.drawString(x, base, ln);
        });
        c.restoreState();
      } else {
        const list = k === "f" ? [v] : v; let total = 0, prev = 0;
        const items = list.map((f, i) => { const [fw, fh] = f.wrapOn(c, innerW, 1e9); const sb = i ? Math.max(f.getSpaceBefore() - prev, 0) : 0; const it = { f, fw, fh, sb, y: total + sb }; total += sb + fh; prev = f.getSpaceAfter(); return it; });
        const off = s.valign === "TOP" ? 0 : s.valign === "MIDDLE" ? (innerH - total) / 2 : innerH - total;
        const top = yTop - s.padT - Math.max(0, off);
        for (const it of items) {
          let x = x0 + s.padL;
          const a = s.align; if (a === "CENTER" || a === "CENTRE") x += (innerW - it.fw) / 2; else if (a === "RIGHT") x += innerW - it.fw;
          it.f.drawOn(c, x, top - it.y - it.fh);
        }
      }
    }
    // lignes
    const skipH = (r, col) => { const a = this._spanAt.get((r - 1) + "," + col), b = this._spanAt.get(r + "," + col); return a && a === b; };
    const skipV = (col, r) => { const a = this._spanAt.get(r + "," + (col - 1)), b = this._spanAt.get(r + "," + col); return a && a === b; };
    const same = (a, b) => a.w === b.w && a.cap === b.cap && a.color.equals(b.color) && String(a.dash) === String(b.dash);
    c.saveState();
    const stroke = (ln, x1, y1, x2, y2) => { c.setLineWidth(ln.w); c.setStrokeColor(ln.color); c.setLineCap(ln.cap); c.setDash(ln.dash || []); c.line(x1, y1, x2, y2); };
    for (let r = 0; r <= nr; r++) {
      let col = 0;
      while (col < nc) {
        const ln = this._h.get(r + "," + col);
        if (!ln || skipH(r, col)) { col++; continue; }
        let e = col; while (e + 1 < nc && this._h.get(r + "," + (e + 1)) && !skipH(r, e + 1) && same(this._h.get(r + "," + (e + 1)), ln)) e++;
        stroke(ln, xs[col], ys[r], xs[e + 1], ys[r]); col = e + 1;
      }
    }
    for (let col = 0; col <= nc; col++) {
      let r = 0;
      while (r < nr) {
        const ln = this._v.get(col + "," + r);
        if (!ln || skipV(col, r)) { r++; continue; }
        let e = r; while (e + 1 < nr && this._v.get(col + "," + (e + 1)) && !skipV(col, e + 1) && same(this._v.get(col + "," + (e + 1)), ln)) e++;
        stroke(ln, xs[col], ys[r], xs[col], ys[e + 1]); r = e + 1;
      }
    }
    c.restoreState();
  }
}

/** Raccourci : tableau de listes déjà en Paragraph pour une colonne de texte long. */
export function paragraphCells(rows, style) { return rows.map((r) => r.map((v) => (typeof v === "string" ? new Paragraph(v, style) : v))); }
