// pdfLab — couche « document déclaratif » et session de commandes pour BERKIOS CODE.
// buildDocument(spec) : description JSON → PDF ; PdfSession : construit la description verbe par verbe (commande `pdf …`).
import { PdfLabError, base64Decode } from "./utils.mjs";
import { toColor, colors } from "./colors.mjs";
import { mm, resolvePageSize, landscape, portrait } from "./units.mjs";
import { getFont } from "./fonts.mjs";
import { ParagraphStyle, getSampleStyleSheet, TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY } from "./styles.mjs";
import { Spacer, PageBreak, HRFlowable, Image, Preformatted, KeepTogether, ActionFlowable } from "./flowables.mjs";
import { Paragraph, ListFlowable, escapeMarkup } from "./paragraph.mjs";
import { Table } from "./tables.mjs";
import { Frame, PageTemplate, BaseDocTemplate, TableOfContents } from "./doctemplate.mjs";
import { Drawing, VerticalBarChart, HorizontalBarChart, LineChart, Pie, DEFAULT_PALETTE } from "./graphics.mjs";
import { Code128 } from "./barcode.mjs";
import { QrCode } from "./qrcode.mjs";
import { FormField } from "./forms.mjs";
import { downloadPdf, printPdf, openPdf, sharePdf, pdfToObjectUrl, pdfFileName } from "./browser.mjs";

export const PDFLAB_VERSION = "1.0.0";
const ALIGN = { left: TA_LEFT, gauche: TA_LEFT, center: TA_CENTER, centre: TA_CENTER, centré: TA_CENTER, right: TA_RIGHT, droite: TA_RIGHT, justify: TA_JUSTIFY, justifie: TA_JUSTIFY, justifié: TA_JUSTIFY };
const TABLE_ALIGN = { left: "LEFT", gauche: "LEFT", center: "CENTER", centre: "CENTER", right: "RIGHT", droite: "RIGHT" };
const FONTS = { helvetica: "Helvetica", sans: "Helvetica", arial: "Helvetica", times: "Times-Roman", serif: "Times-Roman", courier: "Courier", mono: "Courier" };

function makeStyles(theme) {
  const font = FONTS[String(theme.font || "helvetica").toLowerCase()] || theme.font || "Helvetica";
  const bold = font === "Helvetica" ? "Helvetica-Bold" : font === "Times-Roman" ? "Times-Bold" : font === "Courier" ? "Courier-Bold" : font;
  const accent = toColor(theme.accent || "#2563eb"), ink = toColor(theme.ink || "#1f2937"), size = theme.fontSize || 10.5;
  const body = new ParagraphStyle("body", { fontName: font, fontSize: size, leading: size * 1.45, textColor: ink, spaceAfter: 6, alignment: TA_LEFT });
  return {
    font, bold, accent, ink, size, body,
    title: body.clone({ fontName: bold, fontSize: size * 2.4, leading: size * 2.8, textColor: accent, spaceAfter: 4 }, "title"),
    subtitle: body.clone({ fontSize: size * 1.25, leading: size * 1.7, textColor: toColor("#6b7280"), spaceAfter: 14 }, "subtitle"),
    h1: body.clone({ fontName: bold, fontSize: size * 1.7, leading: size * 2.1, textColor: accent, spaceBefore: 16, spaceAfter: 6, keepWithNext: 1 }, "Heading1"),
    h2: body.clone({ fontName: bold, fontSize: size * 1.3, leading: size * 1.7, textColor: ink, spaceBefore: 12, spaceAfter: 4, keepWithNext: 1 }, "Heading2"),
    h3: body.clone({ fontName: bold, fontSize: size * 1.1, leading: size * 1.5, textColor: ink, spaceBefore: 10, spaceAfter: 3, keepWithNext: 1 }, "Heading3"),
    small: body.clone({ fontSize: size * 0.85, leading: size * 1.2, textColor: toColor("#6b7280") }, "small"),
    code: body.clone({ fontName: "Courier", fontSize: size * 0.85, leading: size * 1.15, backColor: "#f3f4f6", borderPadding: 6, spaceBefore: 4, spaceAfter: 10 }, "code"),
    cell: body.clone({ fontSize: size * 0.95, leading: size * 1.25, spaceAfter: 0 }, "cell"),
    cellHead: body.clone({ fontName: bold, fontSize: size * 0.95, leading: size * 1.25, spaceAfter: 0, textColor: "#ffffff" }, "cellHead"),
  };
}

const lenMm = (v, fallback) => (v === undefined || v === null || v === "" ? fallback : Number(v) * mm);
function pageSizeOf(spec) {
  let ps = resolvePageSize(spec.pageSize || "A4");
  const o = String(spec.orientation || "").toLowerCase();
  if (o === "landscape" || o === "paysage") ps = landscape(ps); else if (o === "portrait") ps = portrait(ps);
  return ps;
}
function marginsOf(spec) {
  const m = spec.margins ?? 20;
  if (typeof m === "number") return { l: m * mm, r: m * mm, t: m * mm, b: m * mm };
  if (Array.isArray(m)) return { l: lenMm(m[0], 20 * mm), r: lenMm(m[1], 20 * mm), t: lenMm(m[2], 20 * mm), b: lenMm(m[3], 20 * mm) };
  return { l: lenMm(m.left, 20 * mm), r: lenMm(m.right, 20 * mm), t: lenMm(m.top, 20 * mm), b: lenMm(m.bottom, 20 * mm) };
}
const esc = (s) => escapeMarkup(String(s ?? ""));
/** Texte de contenu : balisage autorisé si markup:true, sinon échappé. */
const txt = (b) => (b.markup ? String(b.text ?? "") : esc(b.text).replace(/\r?\n/g, "<br/>"));

function parseNumber(v) { if (typeof v === "number") return v; const n = parseFloat(String(v).replace(/\s/g, "").replace(",", ".").replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : NaN; }

function tableFlowable(b, st, availW) {
  const rows = (b.rows || []).map((r) => r.map((v) => (v === null || v === undefined ? "" : v)));
  const header = b.header && b.header.length ? b.header : null;
  const ncols = Math.max(header ? header.length : 0, ...rows.map((r) => r.length), 1);
  const aligns = Array.from({ length: ncols }, (_, i) => (b.align && b.align[i]) || (rows.length && rows.every((r) => r[i] === "" || !Number.isNaN(parseNumber(r[i])) && /^[\s\d.,\-+€$%]+$/.test(String(r[i]))) ? "right" : "left"));
  const mk = (v, i, head) => new Paragraph(esc(v).replace(/\r?\n/g, "<br/>"), (head ? st.cellHead : st.cell).clone({ alignment: ALIGN[aligns[i]] ?? TA_LEFT }));
  const data = [];
  if (header) data.push(header.map((v, i) => mk(v, i, true)));
  for (const r of rows) data.push(Array.from({ length: ncols }, (_, i) => mk(r[i] ?? "", i, false)));
  if (b.totals && b.totals.length) data.push(Array.from({ length: ncols }, (_, i) => new Paragraph(`<b>${esc(b.totals[i] ?? "")}</b>`, st.cell.clone({ alignment: ALIGN[aligns[i]] ?? TA_LEFT }))));
  let widths = null;
  if (b.widths && b.widths.length) { const tot = b.widths.reduce((a, c) => a + Number(c), 0); widths = Array.from({ length: ncols }, (_, i) => ((Number(b.widths[i]) || 1) / tot) * availW); }
  else if (b.fullWidth !== false) {
    // largeurs proportionnelles au contenu, bornées
    const w = Array.from({ length: ncols }, (_, i) => Math.min(60, Math.max(6, ...[header ? header[i] : "", ...rows.map((r) => r[i])].map((v) => String(v ?? "").length))));
    const tot = w.reduce((a, c) => a + c, 0); widths = w.map((x) => (x / tot) * availW);
  }
  const cmds = [["VALIGN", [0, 0], [-1, -1], "MIDDLE"], ["TOPPADDING", [0, 0], [-1, -1], 4], ["BOTTOMPADDING", [0, 0], [-1, -1], 4], ["LINEBELOW", [0, 0], [-1, -1], 0.4, "#e5e7eb"]];
  const first = header ? 1 : 0;
  if (header) cmds.push(["BACKGROUND", [0, 0], [-1, 0], st.accent]);
  if (b.zebra !== false && data.length > first + 1) cmds.push(["ROWBACKGROUNDS", [0, first], [-1, -1], [null, "#f8fafc"]]);
  if (b.totals && b.totals.length) { cmds.push(["BACKGROUND", [0, -1], [-1, -1], "#eef2ff"]); cmds.push(["LINEABOVE", [0, -1], [-1, -1], 1, st.accent]); }
  if (b.border) cmds.push(["BOX", [0, 0], [-1, -1], 0.8, st.accent]);
  return new Table(data, { colWidths: widths, repeatRows: header ? 1 : 0, hAlign: "LEFT", style: cmds });
}

function chartFlowable(b, st, availW) {
  const w = Math.min(availW, (b.width ? Number(b.width) * mm : availW)), h = (b.height ? Number(b.height) : 60) * mm;
  const series = (b.series || []).map((s) => (Array.isArray(s) ? s : s.values || []).map(Number));
  const names = (b.series || []).map((s, i) => (s && s.name) || `Série ${i + 1}`);
  const d = new Drawing(w, h); d.hAlign = "CENTER";
  const common = { x: 4, y: 4, width: w - 8, height: h - (b.title ? 34 : 22), data: series, categoryNames: b.labels || [], showValues: b.showValues !== false, colors: b.colors ? b.colors.map((c) => toColor(c)) : [st.accent, ...DEFAULT_PALETTE.slice(1)], fontName: st.font };
  const kind = String(b.kind || "bar").toLowerCase();
  if (kind === "pie" || kind === "secteurs" || kind === "camembert") d.add(new Pie({ ...common, y: 2, height: h - (b.title ? 14 : 4), data: series[0] || [] }));
  else { const C = kind === "line" || kind === "courbe" ? LineChart : kind === "hbar" ? HorizontalBarChart : VerticalBarChart; d.add(new C({ ...common, legend: series.length > 1 ? names : null })); }
  if (b.title) d.contents.unshift({ render(c) { c.setFillColor(st.ink); c.setFont(st.bold, 10); c.drawString(4, h - 11, b.title); } });
  return d;
}

function blockToFlowables(b, st, ctx) {
  const t = String(b.type || "paragraph").toLowerCase();
  const al = b.align ? ALIGN[String(b.align).toLowerCase()] : undefined;
  switch (t) {
    case "title": case "titre": return [new Paragraph(txt(b), st.title.clone(al !== undefined ? { alignment: al } : {}))];
    case "subtitle": case "soustitre": case "sous-titre": return [new Paragraph(txt(b), st.subtitle)];
    case "heading": case "titre-section": case "section": { const lvl = Math.min(3, Math.max(1, Number(b.level) || 1)); return [new Paragraph(txt(b), st["h" + lvl])]; }
    case "paragraph": case "texte": case "text": return [new Paragraph(txt(b), st.body.clone({ ...(al !== undefined ? { alignment: al } : {}), ...(b.bold ? { fontName: st.bold } : {}), ...(b.color ? { textColor: b.color } : {}), ...(b.size ? { fontSize: Number(b.size), leading: Number(b.size) * 1.45 } : {}) }))];
    case "small": case "note": return [new Paragraph(txt(b), st.small)];
    case "quote": case "citation": return [new Paragraph(txt(b), st.body.clone({ leftIndent: 14, borderPadding: 6, backColor: "#f1f5f9", fontName: st.font === "Helvetica" ? "Helvetica-Oblique" : st.font, spaceBefore: 4, spaceAfter: 10 }))];
    case "list": case "liste": case "bullets": case "puces": case "numbered": case "numerotee": {
      const ordered = t === "numbered" || t === "numerotee" || b.ordered;
      return [new ListFlowable((b.items || []).map((i) => new Paragraph(esc(i), st.body.clone({ spaceAfter: 2 }))), { bulletType: ordered ? "1" : "bullet", start: ordered ? 1 : "•", leftIndent: 16, style: st.body, bulletFontName: st.font, bulletColor: st.accent, spaceAfter: 8 })];
    }
    case "table": case "tableau": return [tableFlowable(b, st, ctx.availW), new Spacer(0, 8)];
    case "keyvalue": case "fiche": return [tableFlowable({ rows: (b.rows || []).map(([k, v]) => [`${k}`, `${v}`]), widths: [1, 2], zebra: true, align: ["left", "left"] }, st, ctx.availW), new Spacer(0, 8)];
    case "image": {
      const bytes = typeof b.src === "string" && !/^data:/.test(b.src) ? base64Decode(b.src) : b.src;
      const w = b.width ? (String(b.width).endsWith("%") ? ctx.availW * parseFloat(b.width) / 100 : Number(b.width) * mm) : null;
      return [new Image(bytes, w, b.height ? Number(b.height) * mm : null, { kind: "bound", hAlign: (b.align || "center").toUpperCase(), spaceBefore: 4, spaceAfter: 8 })];
    }
    case "spacer": case "espace": return [new Spacer(0, (Number(b.height) || 6) * mm)];
    case "hr": case "ligne": return [new HRFlowable({ width: "100%", thickness: 0.8, color: b.color || "#d1d5db", spaceBefore: 6, spaceAfter: 6 })];
    case "pagebreak": case "saut": case "saut-page": return [new PageBreak()];
    case "chart": case "graphique": return [chartFlowable(b, st, ctx.availW), new Spacer(0, 8)];
    case "qr": case "qrcode": { const c = new QrCode(String(b.value ?? b.text ?? ""), { size: (Number(b.size) || 30) * mm, ecl: b.ecl || "M" }); c.hAlign = (b.align || "left").toUpperCase(); return [c, new Spacer(0, 6)]; }
    case "field": case "champ": case "checkbox": case "case": case "select": case "liste": {
      const kind = /^(checkbox|case)$/.test(b.type) ? "case" : /^(select|liste)$/.test(b.type) ? "liste" : "texte";
      const label = b.label ? [new Paragraph(escapeMarkup(String(b.label)), st.BodyText)] : [];
      const f = new FormField(kind, String(b.name || ""), kind === "case" ? 14 : (Number(b.width) || 120) * mm, kind === "case" ? 14 : (Number(b.height) || (b.multiline ? 20 : 7)) * mm, { value: b.value, checked: !!b.checked, multiline: !!b.multiline, options: b.options, tooltip: b.label });
      return [...label, f, new Spacer(0, 6)];
    }
    case "barcode": case "code-barres": { const c = new Code128(String(b.value ?? b.text ?? ""), { barWidth: Number(b.barWidth) || 1.1, barHeight: (Number(b.height) || 14) * mm }); c.hAlign = (b.align || "left").toUpperCase(); return [c, new Spacer(0, 6)]; }
    case "code": case "pre": return [new Preformatted(String(b.text ?? ""), st.code)];
    case "toc": case "sommaire": { ctx.toc = ctx.toc || new TableOfContents(); return [new Paragraph(esc(b.title || "Sommaire"), st.h1.clone({ keepWithNext: 0 }, "TocTitle")), ctx.toc, new PageBreak()]; }
    case "columns2": return [];
    default: throw new PdfLabError(`Bloc inconnu : « ${b.type} ».`);
  }
}

const subst = (s, v) => String(s ?? "").replace(/\{(page|pages|titre|title|date|auteur|author)\}/g, (m, k) => ({ page: v.page, pages: v.pages ?? "?", titre: v.title, title: v.title, date: v.date, auteur: v.author, author: v.author })[k] ?? "");
const frDate = (d = new Date()) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

function renderOnce(spec, totalPages, invariant) {
  const theme = spec.theme || {}, st = makeStyles(theme), ps = pageSizeOf(spec), m = marginsOf(spec);
  const hdr = spec.header ? (typeof spec.header === "string" ? { center: spec.header } : spec.header) : null;
  const pageNumbers = spec.pageNumbers !== false;
  const ftr = spec.footer ? (typeof spec.footer === "string" ? { center: spec.footer } : spec.footer) : null;
  const date = spec.date || frDate(), vars = (page) => ({ page, pages: totalPages, title: spec.title || "", date, author: spec.author || "" });
  const doc = new BaseDocTemplate(spec.filename || "document.pdf", { pagesize: ps, encrypt: spec.encrypt || null, title: spec.title, author: spec.author, subject: spec.subject, keywords: spec.keywords, creator: spec.creator || "BERKIOS pdfLab", invariant, autoOutline: spec.outline !== false, leftMargin: m.l, rightMargin: m.r, topMargin: m.t, bottomMargin: m.b });
  const headH = hdr ? 10 * mm : 0, footH = (ftr || pageNumbers) ? 10 * mm : 0;
  const frame = new Frame(m.l, m.b + footH * 0.6, ps[0] - m.l - m.r, ps[1] - m.t - m.b - headH * 0.6 - footH * 0.6, { leftPadding: 0, rightPadding: 0, topPadding: 0, bottomPadding: 0, id: "main" });
  const wm = spec.watermark;
  const onPage = (c, d) => {
    const v = vars(d.page);
    if (wm) { c.saveState(); c.setFillColor(st.ink, 0.07); c.setFont(st.bold, Math.min(ps[0], ps[1]) / (Math.max(6, String(wm).length) * 0.45)); c.translate(ps[0] / 2, ps[1] / 2); c.rotate(45); c.drawCentredString(0, 0, String(wm)); c.restoreState(); }
    c.saveState(); c.setFont(st.font, 8); c.setFillColor("#6b7280"); c.setStrokeColor("#e5e7eb"); c.setLineWidth(0.5);
    if (hdr) { const y = ps[1] - m.t + 4 * mm; if (hdr.left) c.drawString(m.l, y, subst(hdr.left, v)); if (hdr.center) c.drawCentredString(ps[0] / 2, y, subst(hdr.center, v)); if (hdr.right) c.drawRightString(ps[0] - m.r, y, subst(hdr.right, v)); c.line(m.l, y - 2.5 * mm, ps[0] - m.r, y - 2.5 * mm); }
    if (ftr || pageNumbers) {
      const y = m.b - 5 * mm; c.line(m.l, y + 3.5 * mm, ps[0] - m.r, y + 3.5 * mm);
      const f = ftr || {}; if (f.left) c.drawString(m.l, y, subst(f.left, v)); if (f.center) c.drawCentredString(ps[0] / 2, y, subst(f.center, v));
      const right = f.right ? subst(f.right, v) : pageNumbers ? `Page ${v.page}${totalPages ? " / " + totalPages : ""}` : "";
      if (right) c.drawRightString(ps[0] - m.r, y, right);
    }
    c.restoreState();
  };
  doc.addPageTemplates(new PageTemplate("main", [frame], onPage));
  const ctx = { availW: frame._aW, st };
  const story = [];
  for (const b of spec.content || []) story.push(...blockToFlowables(b, st, ctx));
  const bytes = ctx.toc ? doc.multiBuild(story) : doc.build(story);
  return { bytes, pages: doc.page };
}

/** Construit un PDF à partir d'une description JSON (voir docs/pdflab.md). Renvoie un Uint8Array. */
export function buildDocument(spec, { invariant = false } = {}) {
  if (!spec || typeof spec !== "object") throw new PdfLabError("buildDocument : description manquante.");
  const needsTotal = /\{pages\}/.test(JSON.stringify([spec.header, spec.footer])) || spec.pageNumbers !== false;
  const first = renderOnce(spec, null, invariant);
  if (!needsTotal) return first.bytes;
  return renderOnce(spec, first.pages, invariant).bytes;
}

// ———— table depuis du texte ————
export function parseTableText(text) {
  const s = String(text ?? "").trim();
  if (!s) return [];
  if (s.startsWith("[")) { try { const v = JSON.parse(s); if (Array.isArray(v)) return v.map((r) => (Array.isArray(r) ? r : Object.values(r))); } catch { /* texte */ } }
  const lines = s.split(/\r?\n|\|/).map((l) => l.trim()).filter(Boolean);
  const sep = lines.some((l) => l.includes(";")) ? ";" : lines.some((l) => l.includes("\t")) ? "\t" : ",";
  return lines.map((l) => l.split(sep).map((c) => c.trim()));
}


// ———— reçu / ticket de caisse ————
/** Montant à la française : « 1 250 » ou « 1 250,50 » (décimales seulement si nécessaires). Même règle que le runtime Flutter. */
export function formatAmount(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100, neg = v < 0, abs = Math.abs(v);
  const whole = Math.floor(abs), cents = Math.round((abs - whole) * 100);
  const int = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (neg ? "-" : "") + int + (cents ? "," + String(cents).padStart(2, "0") : "");
}
/** « Désignation;Qté;Prix|… » (Qté facultative = 1) → lignes calculées et total. */
export function parseReceiptLines(text) {
  const rows = parseTableText(text).filter((r) => r.length && String(r[0]).trim() !== "");
  const items = rows.map((r) => {
    const label = String(r[0]).trim();
    const hasQty = r.length >= 3;
    const qty = hasQty ? parseNumber(r[1]) : 1, unit = parseNumber(hasQty ? r[2] : r[1]);
    if (!Number.isFinite(qty) || !Number.isFinite(unit)) throw new PdfLabError(`Reçu : quantité ou prix invalide sur la ligne « ${label} ».`);
    return { label, qty, unit, total: Math.round(qty * unit * 100) / 100 };
  });
  const total = Math.round(items.reduce((a, i) => a + i.total, 0) * 100) / 100;
  return { items, total };
}
/** Blocs d'un reçu (A5) ou d'un ticket de caisse étroit (80 mm), selon `narrow`. */
export function receiptSpec(spec, a, narrow) {
  need(a, 3, `${narrow ? "ticket" : "recu"} "Commerce" "N° ou référence" "Désignation;Qté;Prix|…" ["Devise"] ["Paiement"] ["Message"]`);
  const { items, total } = parseReceiptLines(a[2]);
  if (!items.length) throw new PdfLabError("Reçu : aucune ligne d'article.");
  const cur = String(a[3] ?? "").trim(), money = (n) => formatAmount(n) + (cur ? " " + cur : "");
  spec.title = String(a[0]);
  spec.pageNumbers = false;
  if (narrow) { spec.pageSize = [80 * mm, 200 * mm]; spec.margins = 4; spec.theme = { ...spec.theme, fontSize: 8.5 }; }
  else { spec.pageSize = "A5"; spec.margins = 14; }
  spec.content = [
    { type: "title", text: a[0], align: "center" },
    { type: "note", text: `${/^\d/.test(String(a[1])) ? "Reçu n° " : ""}${a[1]} — ${frDate()}`, align: "center" },
    { type: "hr" },
    { type: "table", header: ["Désignation", "Qté", "P.U.", "Montant"], rows: items.map((i) => [i.label, formatAmount(i.qty), formatAmount(i.unit), formatAmount(i.total)]), totals: ["TOTAL", "", "", money(total)], align: ["left", "right", "right", "right"], widths: narrow ? [5, 1.4, 2, 2.4] : [6, 1.4, 2, 2.6], zebra: false },
    ...(a[4] ? [{ type: "paragraph", text: `Paiement : ${a[4]}` }] : []),
    { type: "hr" },
    { type: "note", text: String(a[5] || "Merci de votre confiance."), align: "center" },
  ];
  return spec;
}

const A = (names, fn) => ({ names, fn });
/**
 * Session de commandes : accumule des blocs puis produit le PDF.
 *   const s = new PdfSession(); s.exec("titre", ["Facture"]); s.exec("texte", ["Bonjour"]); const octets = s.build();
 * Les noms d'actions existent en français et en anglais (voir ACTIONS).
 */
export class PdfSession {
  constructor() { this.reset(); }
  reset(title = "") { this.spec = { title, pageSize: "A4", orientation: "portrait", margins: 20, theme: { accent: "#2563eb", font: "helvetica" }, pageNumbers: true, outline: true, content: [] }; this.bytes = null; this.url = null; this.lastName = "document.pdf"; return this; }
  _add(b) { this.spec.content.push(b); return this; }
  build() { this.bytes = buildDocument({ ...this.spec, filename: this.lastName }); return this.bytes; }
  _ensure() { return this.bytes || this.build(); }
  get pageCount() { const m = this.bytes ? new TextDecoder("latin1").decode(this.bytes).match(/\/Type \/Pages \/Count (\d+)/) : null; return m ? Number(m[1]) : 0; }
  revoke() { if (this.url && typeof URL !== "undefined") { URL.revokeObjectURL(this.url); this.url = null; } }
  /** Exécute une action (nom FR/EN) ; renvoie le résultat éventuel (URL d'aperçu, nombre de pages…). */
  exec(action, args = []) {
    const key = String(action || "").toLowerCase().replace(/_/g, "-");
    const a = ACTIONS.find((x) => x.names.includes(key));
    if (!a) throw new PdfLabError(`Action pdf inconnue : « ${action} ». Actions : ${ACTIONS.map((x) => x.names[0]).join(", ")}.`);
    if (!/^(apercu|preview|apercu-url|telecharger|download|enregistrer|save|imprimer|print|partager|share|ouvrir|open|pages|generer|generate|build)$/.test(key)) this.bytes = null; // contenu modifié : l'aperçu devra être régénéré
    return a.fn(this, args.map((v) => (v === undefined || v === null ? "" : v)));
  }
}
const on = (v) => /^(oui|yes|true|1|on|vrai|si)$/i.test(String(v).trim());
const need = (args, n, usage) => { if (args.length < n) throw new PdfLabError(`Arguments manquants — usage : pdf ${usage}`); };
const ACTIONS = [
  A(["nouveau", "new", "reset"], (s, a) => { s.reset(a[0] || ""); if (a[0]) s.spec.title = String(a[0]); return true; }),
  A(["titre", "title"], (s, a) => { need(a, 1, 'titre "Texte"'); if (!s.spec.title) s.spec.title = String(a[0]); s._add({ type: "title", text: a[0] }); }),
  A(["sous-titre", "soustitre", "subtitle"], (s, a) => { need(a, 1, 'sous-titre "Texte"'); s._add({ type: "subtitle", text: a[0] }); }),
  A(["section", "titre1", "heading", "h1"], (s, a) => { need(a, 1, 'section "Texte"'); s._add({ type: "heading", level: 1, text: a[0] }); }),
  A(["sous-section", "titre2", "h2"], (s, a) => { need(a, 1, 'sous-section "Texte"'); s._add({ type: "heading", level: 2, text: a[0] }); }),
  A(["titre3", "h3"], (s, a) => { need(a, 1, 'titre3 "Texte"'); s._add({ type: "heading", level: 3, text: a[0] }); }),
  A(["texte", "text", "paragraphe", "paragraph"], (s, a) => { need(a, 1, 'texte "Texte" [alignement]'); s._add({ type: "paragraph", text: a[0], align: a[1] || undefined }); }),
  A(["note"], (s, a) => { need(a, 1, 'note "Texte"'); s._add({ type: "note", text: a[0] }); }),
  A(["citation", "quote"], (s, a) => { need(a, 1, 'citation "Texte"'); s._add({ type: "quote", text: a[0] }); }),
  A(["puces", "bullets", "liste"], (s, a) => { need(a, 1, 'puces "un;deux;trois"'); s._add({ type: "list", items: String(a[0]).split(/[;\n]/).map((x) => x.trim()).filter(Boolean) }); }),
  A(["numerotee", "numbered"], (s, a) => { need(a, 1, 'numerotee "un;deux;trois"'); s._add({ type: "numbered", items: String(a[0]).split(/[;\n]/).map((x) => x.trim()).filter(Boolean) }); }),
  A(["tableau", "table"], (s, a) => { need(a, 1, 'tableau "En-tête1;En-tête2|a;b|c;d" [sans-en-tete]'); const rows = parseTableText(a[0]); const noHead = a[1] && /sans|no/i.test(a[1]); s._add({ type: "table", header: noHead ? null : rows[0], rows: noHead ? rows : rows.slice(1) }); }),
  A(["total", "totals"], (s, a) => { need(a, 1, 'total "Total;;;123,00"'); const t = [...s.spec.content].reverse().find((b) => b.type === "table"); if (!t) throw new PdfLabError("pdf total : aucun tableau avant."); t.totals = String(a[0]).split(";"); }),
  A(["fiche", "keyvalue"], (s, a) => { need(a, 1, 'fiche "Clé;Valeur|Clé;Valeur"'); s._add({ type: "keyvalue", rows: parseTableText(a[0]) }); }),
  A(["image"], (s, a) => { need(a, 1, 'image "data:image/png;base64,…" [largeur_mm]'); s._add({ type: "image", src: a[0], width: a[1] || undefined }); }),
  A(["graphique", "chart"], (s, a) => { need(a, 3, 'graphique "barres|courbe|secteurs" "Jan;Fév;Mar" "10;20;15" ["Titre"]'); const kind = /courb|line/i.test(a[0]) ? "line" : /sect|pie|camem/i.test(a[0]) ? "pie" : /hbar|horiz/i.test(a[0]) ? "hbar" : "bar"; s._add({ type: "chart", kind, labels: String(a[1]).split(";").map((x) => x.trim()), series: [{ name: a[3] || "", values: String(a[2]).split(";").map(parseNumber) }], title: a[3] || undefined }); }),
  A(["champ", "field"], (s, a) => { need(a, 1, 'champ "nom" ["libellé"] [valeur] [largeur-mm] [hauteur-mm] [multiligne]'); s._add({ type: "field", name: a[0], label: a[1], value: a[2], width: a[3], height: a[4], multiline: /^(1|oui|true|multi)/i.test(String(a[5] ?? "")) }); }),
  A(["case-a-cocher", "checkbox"], (s, a) => { need(a, 1, 'case-a-cocher "nom" ["libellé"] [coche : oui]'); s._add({ type: "checkbox", name: a[0], label: a[1], checked: /^(1|oui|true)/i.test(String(a[2] ?? "")) }); }),
  A(["liste-deroulante", "select"], (s, a) => { need(a, 2, 'liste-deroulante "nom" "choix1;choix2" ["libellé"] [valeur]'); s._add({ type: "select", name: a[0], options: String(a[1]).split(";").map((x) => x.trim()).filter(Boolean), label: a[2], value: a[3] }); }),
  A(["qr", "qrcode"], (s, a) => { need(a, 1, 'qr "https://exemple.org" [taille-mm] [niveau]'); s._add({ type: "qr", value: a[0], size: a[1], ecl: a[2] }); }),
  A(["code-barres", "barcode"], (s, a) => { need(a, 1, 'code-barres "ABC-123"'); s._add({ type: "barcode", value: a[0] }); }),
  A(["code", "pre"], (s, a) => { need(a, 1, 'code "texte"'); s._add({ type: "code", text: a[0] }); }),
  A(["espace", "space"], (s, a) => { s._add({ type: "spacer", height: parseNumber(a[0]) || 6 }); }),
  A(["ligne", "hr", "separateur"], (s) => { s._add({ type: "hr" }); }),
  A(["saut-page", "saut", "pagebreak"], (s) => { s._add({ type: "pagebreak" }); }),
  A(["sommaire", "toc"], (s, a) => { s._add({ type: "toc", title: a[0] || undefined }); }),
  A(["format", "pagesize"], (s, a) => { need(a, 1, 'format "A4|A5|Letter"'); s.spec.pageSize = String(a[0]); }),
  A(["orientation"], (s, a) => { need(a, 1, 'orientation "portrait|paysage"'); s.spec.orientation = String(a[0]); }),
  A(["marges", "margins"], (s, a) => { need(a, 1, "marges mm"); const n = a.map(parseNumber); s.spec.margins = n.length === 1 ? n[0] : n; }),
  A(["auteur", "author"], (s, a) => { s.spec.author = String(a[0] ?? ""); }),
  A(["sujet", "subject"], (s, a) => { s.spec.subject = String(a[0] ?? ""); }),
  A(["couleur", "accent", "color"], (s, a) => { need(a, 1, 'couleur "#2563eb"'); s.spec.theme.accent = String(a[0]); }),
  A(["police", "font"], (s, a) => { need(a, 1, 'police "helvetica|times|courier"'); s.spec.theme.font = String(a[0]); }),
  A(["taille-texte", "fontsize"], (s, a) => { s.spec.theme.fontSize = parseNumber(a[0]) || 10.5; }),
  A(["entete", "header"], (s, a) => { s.spec.header = a.length > 1 ? { left: a[0], center: a[1], right: a[2] } : String(a[0] ?? ""); }),
  A(["pied", "footer"], (s, a) => { s.spec.footer = a.length > 1 ? { left: a[0], center: a[1], right: a[2] } : String(a[0] ?? ""); }),
  A(["numerotation", "pagenumbers"], (s, a) => { s.spec.pageNumbers = a.length && a[0] !== "" ? on(a[0]) : true; }),
  A(["proteger", "protect", "encrypt"], (s, a) => { // proteger "mot-de-passe-ouverture" ["mot-de-passe-proprietaire"] ["copie,modification,impression"] : interdit les droits listés
    const denied = String(a[2] ?? "").toLowerCase().split(/[,;\s]+/).filter(Boolean), map = { copie: "copy", copy: "copy", modification: "modify", modify: "modify", impression: "print", print: "print", annotation: "annotate", annotate: "annotate" };
    const permissions = {}; for (const d of denied) { if (!map[d]) throw new PdfLabError(`Droit inconnu : « ${d} » (copie, modification, impression, annotation).`); permissions[map[d]] = false; }
    s.spec.encrypt = { userPassword: String(a[0] ?? ""), ownerPassword: a[1] ? String(a[1]) : undefined, permissions };
  }),
  A(["filigrane", "watermark"], (s, a) => { s.spec.watermark = String(a[0] ?? ""); }),
  A(["nom", "filename", "fichier"], (s, a) => { s.lastName = pdfFileName(a[0] || "document.pdf"); }),
  A(["generer", "build", "generate"], (s) => { s.revoke(); s.build(); return s.pageCount; }),
  A(["pages", "pagecount"], (s) => { s._ensure(); return s.pageCount; }),
  A(["apercu", "preview", "apercu-url"], (s) => { s._ensure(); s.revoke(); s.url = pdfToObjectUrl(s.bytes); return s.url; }),
  A(["telecharger", "download", "enregistrer", "save"], (s, a) => { if (a[0]) s.lastName = pdfFileName(a[0]); s.build(); return downloadPdf(s.bytes, s.lastName); }),
  A(["imprimer", "print"], (s) => { s._ensure(); return printPdf(s.bytes); }),
  A(["recu", "receipt"], (s, a) => { receiptSpec(s.spec, a, false); return true; }),
  A(["ticket"], (s, a) => { receiptSpec(s.spec, a, true); return true; }),
  A(["partager", "share"], async (s, a) => { if (a[0]) s.lastName = pdfFileName(a[0]); s.build(); return sharePdf(s.bytes, s.lastName); }),
  A(["ouvrir", "open"], (s) => { s._ensure(); openPdf(s.bytes); return true; }),
];
export const PDF_ACTIONS = ACTIONS.map((a) => a.names);
