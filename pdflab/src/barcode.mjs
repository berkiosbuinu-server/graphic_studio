// pdfLab — code-barres Code 128 (jeux B et C automatiques), équivalent de reportlab.graphics.barcode.code128.
import { PdfLabError } from "./utils.mjs";
import { Flowable } from "./flowables.mjs";
import { toColor, colors } from "./colors.mjs";
import { getFont } from "./fonts.mjs";

const PATTERNS = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");

/** Texte → liste de valeurs de symboles Code 128 (avec départ, somme de contrôle et arrêt). */
export function code128Encode(text) {
  const s = String(text);
  if (!s.length) throw new PdfLabError("Code 128 : texte vide.");
  for (const ch of s) if (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126) throw new PdfLabError("Code 128 : caractères ASCII imprimables uniquement.");
  const out = []; let i = 0, mode = null;
  const digitsAhead = (k) => { let n = 0; while (k + n < s.length && /\d/.test(s[k + n])) n++; return n; };
  while (i < s.length) {
    const d = digitsAhead(i);
    const wantC = d >= 4 || (d >= 2 && i === 0 && d === s.length) || (d >= 2 && mode === "C");
    if (wantC) {
      if (mode !== "C") { out.push(mode === null ? 105 : 99); mode = "C"; }
      const n = d - (d % 2);
      for (let k = 0; k < n; k += 2) out.push(parseInt(s.substr(i + k, 2), 10));
      i += n;
    } else {
      if (mode !== "B") { out.push(mode === null ? 104 : 100); mode = "B"; }
      out.push(s.charCodeAt(i) - 32); i++;
    }
  }
  let sum = out[0]; for (let k = 1; k < out.length; k++) sum += out[k] * k;
  out.push(sum % 103, 106);
  return out;
}

export class Code128 extends Flowable {
  /** new Code128("ABC-123", { barWidth: 1, barHeight: 40, quiet: 10, humanReadable: true, color }) */
  constructor(value, { barWidth = 1, barHeight = 40, quiet = 10, humanReadable = true, color = colors.black, fontName = "Helvetica", fontSize = 8, hAlign = "CENTER" } = {}) {
    super(); Object.assign(this, { value: String(value), barWidth, barHeight, quiet, humanReadable, color: toColor(color), fontName, fontSize, hAlign });
    this.symbols = code128Encode(this.value);
    const modules = this.symbols.reduce((a, v) => a + PATTERNS[v].split("").reduce((x, y) => x + Number(y), 0), 0);
    this.width = modules * barWidth + 2 * quiet; this.height = barHeight + (humanReadable ? fontSize + 3 : 0);
  }
  wrap() { return [this.width, this.height]; }
  draw() {
    const c = this.canv; c.saveState(); c.setFillColor(this.color);
    let x = this.quiet; const y0 = this.humanReadable ? this.fontSize + 3 : 0;
    for (const v of this.symbols) {
      const p = PATTERNS[v];
      for (let k = 0; k < p.length; k++) { const w = Number(p[k]) * this.barWidth; if (k % 2 === 0) c.rect(x, y0, w, this.barHeight, 0, 1); x += w; }
    }
    if (this.humanReadable) { c.setFont(this.fontName, this.fontSize); c.drawCentredString(this.width / 2, 0, this.value); }
    c.restoreState();
  }
}
