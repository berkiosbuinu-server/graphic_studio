// pdfLab — noyau de sérialisation PDF 1.4 : objets, flux (Flate), table xref.
import { latin1Bytes, concatBytes, fmt, utf8Bytes } from "./utils.mjs";
import { deflate } from "./flate.mjs";

/** Objet PDF « nom » : /Nom (les caractères spéciaux sont codés #xx). */
export function pdfName(name) { return "/" + String(name).replace(/[^A-Za-z0-9_.\-+]/g, (c) => "#" + c.charCodeAt(0).toString(16).padStart(2, "0")); }

/** Chaîne de texte unicode (métadonnées, signets) : PDFDocEncoding si possible, sinon UTF-16BE avec BOM. */
export function pdfTextString(text) {
  const s = String(text);
  if (/^[\x20-\x7e]*$/.test(s)) return "(" + s.replace(/[\\()]/g, "\\$&") + ")";
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, "0");
  return "<" + hex.toUpperCase() + ">";
}

export function pdfDate(d = new Date()) {
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

export const pdfArray = (items) => "[" + items.map((v) => (typeof v === "number" ? fmt(v) : v)).join(" ") + "]";

/** Document PDF bas niveau : numérote les objets et écrit le fichier. */
export class PDFDoc {
  constructor({ compress = true, version = "1.4", encryption = null } = {}) { this.objs = [null]; this.compress = compress; this.version = version; this.encryption = encryption; }
  reserve() { this.objs.push(null); return this.objs.length - 1; }
  /** Définit le contenu d'un objet réservé. content : texte PDF, ou { dict, stream, raw?, filter? }. */
  set(n, content) { this.objs[n] = content; return n; }
  add(content) { this.objs.push(content); return this.objs.length - 1; }
  ref(n) { return `${n} 0 R`; }
  /** Ajoute un flux. dict = entrées du dictionnaire (sans << >>). */
  addStream(dict, data, { raw = false, compress } = {}) { return this.add({ dict, stream: data, raw, compress }); }

  serialize(rootN, infoN, id) {
    const parts = [];
    let offset = 0;
    const push = (u8) => { parts.push(u8); offset += u8.length; };
    push(latin1Bytes(`%PDF-${this.version}\n%\xE2\xE3\xCF\xD3\n`));
    const offsets = [0], enc = this.encryption;
    let encN = 0; if (enc) { encN = this.objs.length; this.objs.push(enc.dictionary()); } // objet /Encrypt (jamais chiffré)
    for (let n = 1; n < this.objs.length; n++) {
      let c = this.objs[n];
      offsets[n] = offset;
      if (c === null || c === undefined) { push(latin1Bytes(`${n} 0 obj\nnull\nendobj\n`)); continue; }
      if (enc && n !== encN && typeof c === "string") c = enc.encryptStrings(n, c);
      if (typeof c === "string") { push(latin1Bytes(`${n} 0 obj\n${c}\nendobj\n`)); continue; }
      let data = c.stream;
      let filter = c.filter || "";
      if (!c.raw && (c.compress ?? this.compress) && data.length > 24) {
        const z = deflate(data, 6);
        if (z.length < data.length) { data = z; filter = "/Filter /FlateDecode "; }
      }
      if (enc) data = enc.encryptBytes(n, data);
      push(latin1Bytes(`${n} 0 obj\n<< ${enc ? enc.encryptStrings(n, c.dict || "") : c.dict || ""} ${filter}/Length ${data.length} >>\nstream\n`));
      push(data);
      push(latin1Bytes("\nendstream\nendobj\n"));
    }
    const xrefPos = offset;
    let xref = `xref\n0 ${this.objs.length}\n0000000000 65535 f \n`;
    for (let n = 1; n < this.objs.length; n++) xref += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
    const idHex = enc ? enc.idHex() : id || "00112233445566778899AABBCCDDEEFF";
    xref += `trailer\n<< /Size ${this.objs.length} /Root ${rootN} 0 R${infoN ? ` /Info ${infoN} 0 R` : ""}${enc ? ` /Encrypt ${encN} 0 R` : ""} /ID [<${idHex}> <${idHex}>] >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    push(latin1Bytes(xref));
    return concatBytes(parts);
  }
}

export { utf8Bytes };
