// pdfLab — polices TrueType (équivalent de reportlab.pdfbase.ttfonts.TTFont) : lecture, largeurs,
// sous-ensemble des glyphes (les numéros de glyphes restent identiques) et incorporation PDF (Type0 / Identity-H).
import { PdfLabError, latin1Bytes, concatBytes, toBytes } from "./utils.mjs";
import { Font, registerFont } from "./fonts.mjs";
import { pdfName } from "./pdfcore.mjs";

const u16 = (d, o) => (d[o] << 8) | d[o + 1];
const i16 = (d, o) => { const v = u16(d, o); return v & 0x8000 ? v - 0x10000 : v; };
const u32 = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
const tag4 = (d, o) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);

export class TTFont extends Font {
  /** new TTFont("MaPolice", octets_du_fichier_ttf) — TrueType (.ttf) ou OpenType/CFF (.otf, incorporé en entier). */
  constructor(name, data, { subset = true } = {}) {
    super(name);
    this.data = toBytes(data);
    this.subset = subset;
    this.isTTF = true;
    this._parse();
    this.used = new Map(); // gid → code point
    this.used.set(0, 0);
  }
  _parse() {
    const d = this.data;
    let base = 0;
    let sig = tag4(d, 0);
    if (sig === "ttcf") { base = u32(d, 12); sig = tag4(d, base); }
    this.isCFF = sig === "OTTO"; // OpenType à contours PostScript (.otf) : incorporé en entier (FontFile3 /OpenType), sans sous-ensemble
    if (this.isCFF) this.subset = false;
    if (!(this.isCFF || u32(d, base) === 0x00010000 || sig === "true")) throw new PdfLabError("Fichier de police non reconnu (TrueType ou OpenType attendu).");
    const n = u16(d, base + 4);
    this.tables = {};
    for (let i = 0; i < n; i++) {
      const o = base + 12 + i * 16;
      this.tables[tag4(d, o)] = { offset: u32(d, o + 8), length: u32(d, o + 12) };
    }
    for (const t of this.isCFF ? ["head", "hhea", "maxp", "hmtx", "cmap", "CFF "] : ["head", "hhea", "maxp", "hmtx", "cmap", "loca", "glyf"]) if (!this.tables[t]) throw new PdfLabError(`Table TrueType « ${t} » absente.`);
    const head = this.tables.head.offset;
    this.unitsPerEm = u16(d, head + 18);
    this.bbox = [i16(d, head + 36), i16(d, head + 38), i16(d, head + 40), i16(d, head + 42)];
    this.locaFormat = i16(d, head + 50);
    const hhea = this.tables.hhea.offset;
    const k = 1000 / this.unitsPerEm;
    this.ascent = Math.round(i16(d, hhea + 4) * k); this.descent = Math.round(i16(d, hhea + 6) * k);
    this.numHMetrics = u16(d, hhea + 34);
    this.numGlyphs = u16(d, this.tables.maxp.offset + 4);
    this.capHeight = this.ascent;
    if (this.tables["OS/2"]) {
      const os = this.tables["OS/2"].offset;
      const ver = u16(d, os);
      if (ver >= 2 && this.tables["OS/2"].length >= 90) this.capHeight = Math.round(i16(d, os + 88) * k) || this.ascent;
      this.bold = u16(d, os + 4) >= 600;
    }
    this.italicAngle = this.tables.post ? i32f(d, this.tables.post.offset + 4) : 0;
    this.italic = this.italicAngle !== 0;
    this.psName = this._psName() || String(this.name).replace(/\s+/g, "");
    this._cmap = this._readCmap();
  }
  _psName() {
    const t = this.tables.name; if (!t) return "";
    const d = this.data, o = t.offset, count = u16(d, o + 2), so = o + u16(d, o + 4);
    for (let i = 0; i < count; i++) {
      const r = o + 6 + i * 12;
      if (u16(d, r + 6) === 6) {
        const plat = u16(d, r), len = u16(d, r + 8), off = so + u16(d, r + 10);
        let s = "";
        if (plat === 3 || plat === 0) for (let j = 0; j < len; j += 2) s += String.fromCharCode(u16(d, off + j));
        else for (let j = 0; j < len; j++) s += String.fromCharCode(d[off + j]);
        return s.replace(/[^A-Za-z0-9\-]/g, "");
      }
    }
    return "";
  }
  _readCmap() {
    const d = this.data, o = this.tables.cmap.offset, n = u16(d, o + 2);
    let best = null, bestScore = -1;
    for (let i = 0; i < n; i++) {
      const r = o + 4 + i * 8, plat = u16(d, r), enc = u16(d, r + 2), off = o + u32(d, r + 4), fmt = u16(d, off);
      const score = plat === 3 && enc === 10 && fmt === 12 ? 4 : plat === 3 && enc === 1 && fmt === 4 ? 3 : plat === 0 && (fmt === 4 || fmt === 12) ? 2 : fmt === 4 || fmt === 12 ? 1 : -1;
      if (score > bestScore) { bestScore = score; best = { off, fmt }; }
    }
    const map = new Map();
    if (!best) throw new PdfLabError("Aucune table cmap Unicode exploitable dans cette police.");
    const { off, fmt } = best;
    if (fmt === 4) {
      const segX2 = u16(d, off + 6), endO = off + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = u16(d, endO + s * 2), start = u16(d, startO + s * 2), delta = i16(d, deltaO + s * 2), ro = u16(d, rangeO + s * 2);
        for (let c = start; c <= end && c < 0xffff; c++) {
          let g;
          if (ro === 0) g = (c + delta) & 0xffff;
          else { const go = rangeO + s * 2 + ro + (c - start) * 2; g = u16(d, go); if (g) g = (g + delta) & 0xffff; }
          if (g) map.set(c, g);
        }
      }
    } else {
      const groups = u32(d, off + 12);
      for (let g = 0; g < groups; g++) {
        const go = off + 16 + g * 12, s = u32(d, go), e = u32(d, go + 4), gid = u32(d, go + 8);
        for (let c = s; c <= e && c - s < 70000; c++) map.set(c, gid + (c - s));
      }
    }
    return map;
  }
  glyphId(cp) { return this._cmap.get(cp) || 0; }
  advance(gid) {
    const d = this.data, h = this.tables.hmtx.offset;
    const idx = gid < this.numHMetrics ? gid : this.numHMetrics - 1;
    return Math.round(u16(d, h + idx * 4) * 1000 / this.unitsPerEm);
  }
  hasGlyph(cp) { return this._cmap.has(cp); }
  measure(text) { let t = 0; for (const ch of String(text)) t += this.advance(this.glyphId(ch.codePointAt(0))); return t; }
  /** Opérande PDF pour Tj : suite de numéros de glyphes en hexadécimal ; mémorise les glyphes utilisés. */
  textToPdf(text) {
    let hex = "";
    for (const ch of String(text)) {
      const cp = ch.codePointAt(0), g = this.glyphId(cp);
      if (g && !this.used.has(g)) this.used.set(g, cp);
      hex += g.toString(16).padStart(4, "0");
    }
    return "<" + hex + ">";
  }

  _glyphRange(gid) {
    const d = this.data, l = this.tables.loca.offset;
    return this.locaFormat === 0 ? [u16(d, l + gid * 2) * 2, u16(d, l + gid * 2 + 2) * 2] : [u32(d, l + gid * 4), u32(d, l + gid * 4 + 4)];
  }
  _closure() {
    const need = new Set(this.subset ? this.used.keys() : Array.from({ length: this.numGlyphs }, (_, i) => i));
    const d = this.data, g0 = this.tables.glyf.offset, queue = [...need];
    while (queue.length) {
      const gid = queue.pop();
      if (gid >= this.numGlyphs) continue;
      const [s, e] = this._glyphRange(gid);
      if (e - s < 10) continue;
      if (i16(d, g0 + s) >= 0) continue;
      let p = g0 + s + 10;
      for (;;) {
        const flags = u16(d, p), comp = u16(d, p + 2);
        if (!need.has(comp)) { need.add(comp); queue.push(comp); }
        p += 4 + (flags & 1 ? 4 : 2);
        if (flags & 8) p += 2; else if (flags & 0x40) p += 4; else if (flags & 0x80) p += 8;
        if (!(flags & 0x20)) break;
      }
    }
    return need;
  }
  /** Fichier TrueType réduit aux glyphes utilisés (mêmes numéros de glyphes). */
  _subsetFile() {
    const d = this.data, need = this._closure();
    const glyf = [], loca = new Uint8Array((this.numGlyphs + 1) * 4), lv = new DataView(loca.buffer);
    let pos = 0;
    for (let g = 0; g < this.numGlyphs; g++) {
      lv.setUint32(g * 4, pos);
      if (need.has(g)) {
        const [s, e] = this._glyphRange(g);
        if (e > s) { const chunk = d.subarray(this.tables.glyf.offset + s, this.tables.glyf.offset + e); const pad = (4 - (chunk.length % 4)) % 4; glyf.push(chunk); if (pad) glyf.push(new Uint8Array(pad)); pos += chunk.length + pad; }
      }
    }
    lv.setUint32(this.numGlyphs * 4, pos);
    const copy = (t) => d.slice(this.tables[t].offset, this.tables[t].offset + this.tables[t].length);
    const head = copy("head"); head[8] = head[9] = head[10] = head[11] = 0; head[50] = 0; head[51] = 1; // loca long
    const tables = { head, hhea: copy("hhea"), maxp: copy("maxp"), hmtx: copy("hmtx"), loca, glyf: concatBytes(glyf) };
    for (const t of ["cvt ", "fpgm", "prep"]) if (this.tables[t]) tables[t] = copy(t);
    const tags = Object.keys(tables).sort();
    const nt = tags.length, headerLen = 12 + nt * 16;
    let off = headerLen;
    const entries = [], bodies = [];
    for (const t of tags) {
      const b = tables[t], padded = (b.length + 3) & ~3;
      const body = new Uint8Array(padded); body.set(b);
      entries.push({ t, off, len: b.length, sum: tsum(body) });
      bodies.push(body); off += padded;
    }
    const out = new Uint8Array(off), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x00010000); dv.setUint16(4, nt);
    let sr = 1, es = 0; while (sr * 2 <= nt) { sr *= 2; es++; }
    dv.setUint16(6, sr * 16); dv.setUint16(8, es); dv.setUint16(10, nt * 16 - sr * 16);
    entries.forEach((e, i) => { const o = 12 + i * 16; out.set(latin1Bytes(e.t), o); dv.setUint32(o + 4, e.sum); dv.setUint32(o + 8, e.off); dv.setUint32(o + 12, e.len); });
    bodies.forEach((b, i) => out.set(b, entries[i].off));
    const adj = (0xb1b0afba - tsum(out)) >>> 0;
    const he = entries.find((e) => e.t === "head");
    dv.setUint32(he.off + 8, adj);
    return out;
  }
  embed(doc) {
    const sub = this.subset ? "PDFLAB+" : "";
    const baseName = sub + this.psName;
    const file = this.isCFF ? this.data : this._subsetFile();
    const fontFile = this.isCFF ? doc.addStream("/Subtype /OpenType", file) : doc.addStream(`/Length1 ${file.length}`, file);
    const flags = 4 | (this.italic ? 64 : 0);
    const k = 1000 / this.unitsPerEm;
    const bb = this.bbox.map((v) => Math.round(v * k)).join(" ");
    const desc = doc.add(`<< /Type /FontDescriptor /FontName ${pdfName(baseName)} /Flags ${flags} /FontBBox [${bb}] /ItalicAngle ${this.italicAngle} /Ascent ${this.ascent} /Descent ${this.descent} /CapHeight ${this.capHeight} /StemV 80 /${this.isCFF ? "FontFile3" : "FontFile2"} ${fontFile} 0 R >>`);
    const gids = [...this.used.keys()].sort((a, b) => a - b);
    const w = gids.map((g) => `${g} [${this.advance(g)}]`).join(" ");
    const cid = doc.add(`<< /Type /Font /Subtype /${this.isCFF ? "CIDFontType0" : "CIDFontType2"} /BaseFont ${pdfName(baseName)} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R ${this.isCFF ? "" : "/CIDToGIDMap /Identity "}/DW 1000 /W [${w}] >>`);
    let cm = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n";
    const entries = gids.filter((g) => g !== 0);
    for (let i = 0; i < entries.length; i += 100) {
      const chunk = entries.slice(i, i + 100);
      cm += `${chunk.length} beginbfchar\n`;
      for (const g of chunk) {
        const cp = this.used.get(g);
        let u = ""; if (cp > 0xffff) { const c = cp - 0x10000; u = (0xd800 + (c >> 10)).toString(16).padStart(4, "0") + (0xdc00 + (c & 1023)).toString(16).padStart(4, "0"); } else u = cp.toString(16).padStart(4, "0");
        cm += `<${g.toString(16).padStart(4, "0")}> <${u}>\n`;
      }
      cm += "endbfchar\n";
    }
    cm += "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
    const tu = doc.addStream("", latin1Bytes(cm));
    return doc.add(`<< /Type /Font /Subtype /Type0 /BaseFont ${pdfName(baseName)} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`);
  }
}

function i32f(d, o) { const v = u32(d, o); return ((v & 0x80000000 ? v - 0x100000000 : v) / 65536) || 0; }
function tsum(b) { let s = 0; for (let i = 0; i + 3 < b.length; i += 4) s = (s + u32(b, i)) >>> 0; return s; }

/** Raccourci : charge et enregistre une police TrueType. */
export function registerTTFont(name, data, options) { const f = new TTFont(name, data, options); registerFont(f); return f; }
