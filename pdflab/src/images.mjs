// pdfLab — images : JPEG (DCT direct), PNG (Flate + prédicteurs, canal alpha → SMask), pixels RGBA bruts.
import { PdfLabError, toBytes, concatBytes, latin1Bytes } from "./utils.mjs";
import { inflate, deflate, crc32 } from "./flate.mjs";

const u16 = (d, o) => (d[o] << 8) | d[o + 1];
const u32 = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
const hex2 = (b) => Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");

/** Image prête à être incorporée. width/height en pixels ; embed(doc) renvoie le numéro d'objet (mis en cache par document). */
export class PdfImage {
  constructor(width, height, build, format) { this.width = width; this.height = height; this._build = build; this.format = format; this._cache = new WeakMap(); }
  get aspect() { return this.width / this.height; }
  embed(doc) {
    if (!this._cache.has(doc)) this._cache.set(doc, this._build(doc));
    return this._cache.get(doc);
  }
}

export function loadImage(source) {
  if (source instanceof PdfImage) return source;
  if (source && typeof source === "object" && source.data && source.width && source.height && !(source instanceof Uint8Array) && !(source instanceof ArrayBuffer)) return imageFromRGBA(source.width, source.height, source.data);
  const d = toBytes(source);
  if (d[0] === 0xff && d[1] === 0xd8) return parseJpeg(d);
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return parsePng(d);
  throw new PdfLabError("Format d'image non pris en charge (JPEG et PNG sont directs ; convertissez les autres via un canvas : imageFromCanvas / loadImageAsync).");
}

function parseJpeg(d) {
  let p = 2, adobe = false, info = null;
  while (p < d.length) {
    if (d[p] !== 0xff) { p++; continue; }
    const m = d[p + 1];
    if (m === 0xff) { p++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { p += 2; continue; }
    const len = u16(d, p + 2);
    if (m === 0xee && len >= 12 && String.fromCharCode(d[p + 4], d[p + 5], d[p + 6], d[p + 7], d[p + 8]) === "Adobe") adobe = true;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (m !== 0xc0 && m !== 0xc1 && m !== 0xc2) throw new PdfLabError("JPEG non pris en charge (mode sans perte ou arithmétique).");
      info = { bpc: d[p + 4], height: u16(d, p + 5), width: u16(d, p + 7), comps: d[p + 9] };
      break;
    }
    p += 2 + len;
  }
  if (!info) throw new PdfLabError("JPEG invalide (SOF introuvable).");
  const cs = info.comps === 1 ? "/DeviceGray" : info.comps === 4 ? "/DeviceCMYK" : "/DeviceRGB";
  const decode = info.comps === 4 && adobe ? " /Decode [1 0 1 0 1 0 1 0]" : "";
  return new PdfImage(info.width, info.height, (doc) =>
    doc.addStream(`/Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace ${cs} /BitsPerComponent ${info.bpc} /Filter /DCTDecode${decode}`, d, { raw: true }), "jpeg");
}

function paeth(a, b, c) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }

function unfilter(raw, w, h, bpp, bpr) {
  const out = new Uint8Array(h * bpr);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (bpr + 1)], si = y * (bpr + 1) + 1, di = y * bpr;
    for (let x = 0; x < bpr; x++) {
      const v = raw[si + x];
      const a = x >= bpp ? out[di + x - bpp] : 0, b = y ? out[di - bpr + x] : 0, c = x >= bpp && y ? out[di - bpr + x - bpp] : 0;
      out[di + x] = f === 0 ? v : f === 1 ? (v + a) & 255 : f === 2 ? (v + b) & 255 : f === 3 ? (v + ((a + b) >> 1)) & 255 : (v + paeth(a, b, c)) & 255;
    }
  }
  return out;
}

const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]; // x0,y0,dx,dy
/** Reconstitue les pixels (sans octet de filtre) d'un PNG Adam7 décompressé. */
function deinterlace(raw, w, h, bitsPP) {
  const bpp = Math.max(1, bitsPP >> 3), bprFull = Math.ceil((w * bitsPP) / 8), out = new Uint8Array(h * bprFull);
  let pos = 0;
  for (const [x0, y0, dx, dy] of ADAM7) {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const bpr = Math.ceil((pw * bitsPP) / 8), pass = unfilter(raw.subarray(pos, pos + ph * (bpr + 1)), pw, ph, bpp, bpr); pos += ph * (bpr + 1);
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const X = x0 + i * dx, Y = y0 + j * dy;
      if (bitsPP >= 8) { const n = bitsPP >> 3; for (let k = 0; k < n; k++) out[Y * bprFull + X * n + k] = pass[j * bpr + i * n + k]; }
      else { const sb = i * bitsPP, v = (pass[j * bpr + (sb >> 3)] >> (8 - bitsPP - (sb & 7))) & ((1 << bitsPP) - 1), db = X * bitsPP; out[Y * bprFull + (db >> 3)] |= v << (8 - bitsPP - (db & 7)); }
    }
  }
  return out;
}

function parsePng(d) {
  let p = 8, ihdr = null, plte = null, trns = null; const idat = [];
  while (p + 8 <= d.length) {
    const len = u32(d, p), type = String.fromCharCode(d[p + 4], d[p + 5], d[p + 6], d[p + 7]), body = d.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") ihdr = { w: u32(body, 0), h: u32(body, 4), depth: body[8], ct: body[9], interlace: body[12] };
    else if (type === "PLTE") plte = body;
    else if (type === "tRNS") trns = body;
    else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  if (!ihdr) throw new PdfLabError("PNG invalide.");
  const { w, h, depth, ct } = ihdr;
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  if (!channels) throw new PdfLabError("Type de couleur PNG inconnu.");
  let z = concatBytes(idat), deint = null;
  if (ihdr.interlace) { // Adam7 : on reconstitue l'image complète, puis on la ré-encode sans entrelacement (filtre 0)
    const bitsPP0 = channels * depth;
    deint = deinterlace(inflate(z), w, h, bitsPP0);
    const bpr0 = Math.ceil((w * bitsPP0) / 8), rows = new Uint8Array(h * (bpr0 + 1));
    for (let y = 0; y < h; y++) rows.set(deint.subarray(y * bpr0, (y + 1) * bpr0), y * (bpr0 + 1) + 1);
    z = deflate(rows);
  }
  const hasAlpha = ct === 4 || ct === 6;
  const paletteAlpha = ct === 3 && trns && trns.some((v) => v !== 255);

  if (!hasAlpha && !paletteAlpha) {
    const cs = ct === 0 ? "/DeviceGray" : ct === 2 ? "/DeviceRGB" : `[/Indexed /DeviceRGB ${plte.length / 3 - 1} <${hex2(plte)}>]`;
    let mask = "";
    if (trns && ct === 0) mask = ` /Mask [${u16(trns, 0)} ${u16(trns, 0)}]`;
    if (trns && ct === 2) mask = ` /Mask [${u16(trns, 0)} ${u16(trns, 0)} ${u16(trns, 2)} ${u16(trns, 2)} ${u16(trns, 4)} ${u16(trns, 4)}]`;
    return new PdfImage(w, h, (doc) =>
      doc.addStream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${cs} /BitsPerComponent ${depth}${mask} /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${channels} /BitsPerComponent ${depth} /Columns ${w} >>`, z, { raw: true }), "png");
  }

  // Avec transparence : décompresser, séparer couleur et alpha.
  const bitsPP = channels * depth, bpp = Math.max(1, bitsPP >> 3), bpr = Math.ceil((w * bitsPP) / 8);
  const px = deint || unfilter(inflate(z), w, h, bpp, bpr);
  const sample = (row, idx) => { // lit l'échantillon idx (profondeur ≤ 8 ou 16 → octet fort)
    if (depth === 8) return px[row * bpr + idx];
    if (depth === 16) return px[row * bpr + idx * 2];
    const bit = idx * depth, byte = px[row * bpr + (bit >> 3)];
    return (byte >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
  };
  let color, alpha, cs, comps;
  if (ct === 3) {
    comps = 1; cs = `[/Indexed /DeviceRGB ${plte.length / 3 - 1} <${hex2(plte)}>]`;
    color = new Uint8Array(w * h); alpha = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = sample(y, x); color[y * w + x] = i; alpha[y * w + x] = i < trns.length ? trns[i] : 255; }
  } else {
    comps = ct === 4 ? 1 : 3; cs = comps === 1 ? "/DeviceGray" : "/DeviceRGB";
    color = new Uint8Array(w * h * comps); alpha = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      for (let c = 0; c < comps; c++) color[(y * w + x) * comps + c] = sample(y, x * channels + c);
      alpha[y * w + x] = sample(y, x * channels + comps);
    }
  }
  return new PdfImage(w, h, (doc) => {
    const sm = doc.addStream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8`, alpha);
    return doc.addStream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${cs} /BitsPerComponent 8 /SMask ${sm} 0 R`, color);
  }, "png-alpha");
}

/** Image à partir de pixels RGBA (ex. ImageData d'un canvas) : 4 octets par pixel. */
export function imageFromRGBA(width, height, rgba) {
  const src = rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray ? rgba : toBytes(rgba);
  if (src.length < width * height * 4) throw new PdfLabError("Pixels RGBA insuffisants.");
  const rgb = new Uint8Array(width * height * 3), a = new Uint8Array(width * height);
  let opaque = true;
  for (let i = 0, j = 0, k = 0; i < width * height; i++, j += 4, k += 3) {
    const al = src[j + 3];
    if (al !== 255) opaque = false;
    if (al === 0) { rgb[k] = rgb[k + 1] = rgb[k + 2] = 255; } else { rgb[k] = src[j]; rgb[k + 1] = src[j + 1]; rgb[k + 2] = src[j + 2]; }
    a[i] = al;
  }
  return new PdfImage(width, height, (doc) => {
    const sm = opaque ? "" : ` /SMask ${doc.addStream(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8`, a)} 0 R`;
    return doc.addStream(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8${sm}`, rgb);
  }, "rgba");
}

/** Écrit un PNG RGBA (utile pour les tests et les aperçus) à partir de pixels bruts. */
export function encodePng(width, height, rgba) {
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1); }
  const z = deflate(raw, 6);
  const chunk = (type, body) => {
    const out = new Uint8Array(12 + body.length), dv = new DataView(out.buffer);
    dv.setUint32(0, body.length); out.set(latin1Bytes(type), 4); out.set(body, 8);
    dv.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), hv = new DataView(ihdr.buffer);
  hv.setUint32(0, width); hv.setUint32(4, height); ihdr[8] = 8; ihdr[9] = 6;
  return concatBytes([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))]);
}
