// pdfLab — graphiques vectoriels (équivalent de reportlab.graphics) : Drawing, formes, histogrammes, courbes, secteurs.
import { PdfLabError, toRad } from "./utils.mjs";
import { toColor, colors, Color } from "./colors.mjs";
import { Flowable } from "./flowables.mjs";
import { getFont } from "./fonts.mjs";

export const DEFAULT_PALETTE = ["#2563eb", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"].map((h) => toColor(h));

class Shape {
  constructor(props = {}) { this.fillColor = colors.black; this.strokeColor = colors.black; this.strokeWidth = 1; this.strokeDashArray = null; Object.assign(this, props); }
  _style(c) {
    const fill = this.fillColor != null, stroke = this.strokeColor != null && this.strokeWidth > 0;
    if (fill) c.setFillColor(this.fillColor); if (stroke) { c.setStrokeColor(this.strokeColor); c.setLineWidth(this.strokeWidth); c.setDash(this.strokeDashArray || []); }
    return [stroke ? 1 : 0, fill ? 1 : 0];
  }
  render(c) { c.saveState(); this.draw(c); c.restoreState(); }
}
export class Rect extends Shape { constructor(x, y, width, height, props = {}) { super({ fillColor: colors.white, ...props }); Object.assign(this, { x, y, width, height, rx: props.rx || 0 }); } draw(c) { const [s, f] = this._style(c); if (this.rx) c.roundRect(this.x, this.y, this.width, this.height, this.rx, s, f); else c.rect(this.x, this.y, this.width, this.height, s, f); } }
export class Circle extends Shape { constructor(cx, cy, r, props = {}) { super(props); Object.assign(this, { cx, cy, r }); } draw(c) { const [s, f] = this._style(c); c.circle(this.cx, this.cy, this.r, s, f); } }
export class Ellipse extends Shape { constructor(cx, cy, rx, ry, props = {}) { super(props); Object.assign(this, { cx, cy, rx, ry }); } draw(c) { const [s, f] = this._style(c); c.ellipse(this.cx - this.rx, this.cy - this.ry, this.cx + this.rx, this.cy + this.ry, s, f); } }
export class Line extends Shape { constructor(x1, y1, x2, y2, props = {}) { super({ fillColor: null, ...props }); Object.assign(this, { x1, y1, x2, y2 }); } draw(c) { this._style(c); c.line(this.x1, this.y1, this.x2, this.y2); } }
export class PolyLine extends Shape { constructor(points, props = {}) { super({ fillColor: null, ...props }); this.points = points; } draw(c) { this._style(c); const p = c.beginPath(); this.points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); c.drawPath(p, 1, 0); } }
export class Polygon extends Shape { constructor(points, props = {}) { super(props); this.points = points; } draw(c) { const [s, f] = this._style(c); const p = c.beginPath(); this.points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.close(); c.drawPath(p, s, f); } }
export class Wedge extends Shape { constructor(cx, cy, r, startAngle, endAngle, props = {}) { super(props); Object.assign(this, { cx, cy, r, startAngle, endAngle }); } draw(c) { const [s, f] = this._style(c); c.wedge(this.cx - this.r, this.cy - this.r, this.cx + this.r, this.cy + this.r, this.startAngle, this.endAngle - this.startAngle, s, f); } }
export class StringShape extends Shape {
  constructor(x, y, text, props = {}) { super({ fontName: "Helvetica", fontSize: 10, textAnchor: "start", ...props }); Object.assign(this, { x, y, text: String(text) }); }
  draw(c) { c.setFillColor(this.fillColor || colors.black); c.setFont(this.fontName, this.fontSize); const t = this.text; if (this.textAnchor === "middle") c.drawCentredString(this.x, this.y, t); else if (this.textAnchor === "end") c.drawRightString(this.x, this.y, t); else c.drawString(this.x, this.y, t); }
}
export class Group { constructor(...shapes) { this.shapes = shapes; this.transform = null; } add(s) { this.shapes.push(s); return this; } render(c) { c.saveState(); if (this.transform) c.transform(...this.transform); for (const s of this.shapes) s.render(c); c.restoreState(); } }

function niceScale(min, max, ticks = 5) {
  if (max === min) { max = min + 1; }
  const raw = (max - min) / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step };
}
const numFmt = (v) => (Math.abs(v) >= 1000 ? v.toLocaleString("fr-FR").replace(/ | /g, " ") : String(Math.round(v * 100) / 100));

class Chart extends Shape {
  constructor(props = {}) { super({ x: 0, y: 0, width: 300, height: 150, data: [[]], categoryNames: [], colors: DEFAULT_PALETTE, fontName: "Helvetica", fontSize: 8, valueMin: null, valueMax: null, valueStep: null, showValues: false, legend: null, strokeColor: null, ...props }); }
  _color(i) { return toColor(this.colors[i % this.colors.length]); }
  _axes(c, horizontalBase = true) {
    const all = this.data.flat(), lo = Math.min(0, ...all), hi = Math.max(...all, 0);
    const sc = niceScale(this.valueMin ?? lo, this.valueMax ?? hi); if (this.valueStep) sc.step = this.valueStep;
    return sc;
  }
  _legend(c) {
    if (!this.legend || !this.legend.length) return;
    c.setFont(this.fontName, this.fontSize); let x = this.x;
    this.legend.forEach((l, i) => { c.setFillColor(this._color(i)); c.rect(x, this.y + this.height + 6, 7, 7, 0, 1); c.setFillColor(colors.black); c.drawString(x + 10, this.y + this.height + 6, String(l)); x += 18 + c.stringWidth(String(l)); });
  }
}

export class VerticalBarChart extends Chart {
  draw(c) {
    const { x, y, width: W, height: H } = this, sc = this._axes(c), n = Math.max(...this.data.map((s) => s.length)), series = this.data.length;
    const pad = 28, plotX = x + pad, plotW = W - pad, plotY = y + 14, plotH = H - 14;
    const yv = (v) => plotY + ((v - sc.min) / (sc.max - sc.min)) * plotH;
    c.setFont(this.fontName, this.fontSize); c.setLineWidth(0.4);
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) { c.setStrokeColor(colors.lightgrey); c.line(plotX, yv(v), plotX + plotW, yv(v)); c.setFillColor(colors.grey); c.drawRightString(plotX - 4, yv(v) - 2.5, numFmt(v)); }
    const group = plotW / n, bw = (group * 0.7) / series;
    this.data.forEach((s, si) => s.forEach((v, i) => {
      const bx = plotX + i * group + group * 0.15 + si * bw, y0 = yv(Math.max(0, sc.min)), y1 = yv(v);
      c.setFillColor(this._color(si)); c.rect(bx, Math.min(y0, y1), bw, Math.abs(y1 - y0), 0, 1);
      if (this.showValues) { c.setFillColor(colors.black); c.drawCentredString(bx + bw / 2, (v >= 0 ? y1 + 2 : y1 - 9), numFmt(v)); }
    }));
    c.setFillColor(colors.black); this.categoryNames.forEach((nm, i) => c.drawCentredString(plotX + i * group + group / 2, y + 3, String(nm)));
    c.setStrokeColor(colors.grey); c.setLineWidth(0.8); c.line(plotX, plotY, plotX + plotW, plotY); c.line(plotX, plotY, plotX, plotY + plotH);
    this._legend(c);
  }
}
export class HorizontalBarChart extends Chart {
  draw(c) {
    const { x, y, width: W, height: H } = this, sc = this._axes(c), n = Math.max(...this.data.map((s) => s.length)), series = this.data.length;
    const lab = Math.max(20, ...this.categoryNames.map((s) => c.stringWidth(String(s), this.fontName, this.fontSize))) + 6;
    const plotX = x + lab, plotW = W - lab - 6, plotY = y + 12, plotH = H - 12, xv = (v) => plotX + ((v - sc.min) / (sc.max - sc.min)) * plotW;
    c.setFont(this.fontName, this.fontSize); c.setLineWidth(0.4);
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) { c.setStrokeColor(colors.lightgrey); c.line(xv(v), plotY, xv(v), plotY + plotH); c.setFillColor(colors.grey); c.drawCentredString(xv(v), y + 2, numFmt(v)); }
    const group = plotH / n, bh = (group * 0.7) / series;
    this.data.forEach((s, si) => s.forEach((v, i) => {
      const by = plotY + plotH - (i + 1) * group + group * 0.15 + (series - 1 - si) * bh;
      c.setFillColor(this._color(si)); c.rect(xv(Math.max(0, sc.min)), by, xv(v) - xv(Math.max(0, sc.min)), bh, 0, 1);
      if (this.showValues) { c.setFillColor(colors.black); c.drawString(xv(v) + 3, by + bh / 2 - 2.5, numFmt(v)); }
    }));
    c.setFillColor(colors.black); this.categoryNames.forEach((nm, i) => c.drawRightString(plotX - 4, plotY + plotH - (i + 1) * group + group / 2 - 2.5, String(nm)));
    c.setStrokeColor(colors.grey); c.setLineWidth(0.8); c.line(plotX, plotY, plotX, plotY + plotH);
    this._legend(c);
  }
}
export class LineChart extends Chart {
  draw(c) {
    const { x, y, width: W, height: H } = this, sc = this._axes(c), n = Math.max(...this.data.map((s) => s.length));
    const pad = 28, plotX = x + pad, plotW = W - pad - 6, plotY = y + 14, plotH = H - 14, yv = (v) => plotY + ((v - sc.min) / (sc.max - sc.min)) * plotH;
    const xv = (i) => plotX + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    c.setFont(this.fontName, this.fontSize); c.setLineWidth(0.4);
    for (let v = sc.min; v <= sc.max + 1e-9; v += sc.step) { c.setStrokeColor(colors.lightgrey); c.line(plotX, yv(v), plotX + plotW, yv(v)); c.setFillColor(colors.grey); c.drawRightString(plotX - 4, yv(v) - 2.5, numFmt(v)); }
    this.data.forEach((s, si) => {
      c.setStrokeColor(this._color(si)); c.setLineWidth(1.6); c.setLineJoin(1);
      const p = c.beginPath(); s.forEach((v, i) => (i ? p.lineTo(xv(i), yv(v)) : p.moveTo(xv(i), yv(v)))); c.drawPath(p, 1, 0);
      c.setFillColor(this._color(si)); s.forEach((v, i) => c.circle(xv(i), yv(v), 2.2, 0, 1));
      if (this.showValues) { c.setFillColor(colors.black); s.forEach((v, i) => c.drawCentredString(xv(i), yv(v) + 5, numFmt(v))); }
    });
    c.setFillColor(colors.black); this.categoryNames.forEach((nm, i) => c.drawCentredString(xv(i), y + 3, String(nm)));
    c.setStrokeColor(colors.grey); c.setLineWidth(0.8); c.line(plotX, plotY, plotX + plotW, plotY); c.line(plotX, plotY, plotX, plotY + plotH);
    this._legend(c);
  }
}
export class Pie extends Chart {
  draw(c) {
    const vals = this.data.flat ? this.data.flat() : this.data, total = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const r = Math.min(this.width, this.height) / 2 - 2, cx = this.x + r + 2, cy = this.y + this.height / 2; let a = 90;
    c.setLineWidth(1); c.setStrokeColor(colors.white);
    vals.forEach((v, i) => { const ext = (Math.max(0, v) / total) * 360; if (ext > 0) { c.setFillColor(this._color(i)); c.wedge(cx - r, cy - r, cx + r, cy + r, a, -ext, 1, 1); } a -= ext; });
    c.setFont(this.fontName, this.fontSize + 1); let ly = this.y + this.height - 4;
    const lx = cx + r + 14; vals.forEach((v, i) => { c.setFillColor(this._color(i)); c.rect(lx, ly - 7, 8, 8, 0, 1); c.setFillColor(colors.black); c.drawString(lx + 12, ly - 6, `${this.categoryNames[i] ?? ""}  ${Math.round((v / total) * 1000) / 10} %`); ly -= 14; });
  }
}

/** Dessin vectoriel utilisable comme flowable ou via renderPDF.draw(). */
export class Drawing extends Flowable {
  constructor(width = 400, height = 200, ...shapes) { super(); this.width = width; this.height = height; this.contents = shapes; this.hAlign = "LEFT"; }
  add(shape) { this.contents.push(shape); return this; }
  wrap() { return [this.width, this.height]; }
  draw() { for (const s of this.contents) s.render(this.canv); }
}
export const renderPDF = { draw(drawing, canvas, x = 0, y = 0) { canvas.saveState(); canvas.translate(x, y); drawing.canv = canvas; drawing.draw(); canvas.restoreState(); return canvas; } };
