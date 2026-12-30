/**
 * Décodeur statique du designer MSForms (MS-OFORMS) d'un UserForm stocké dans vbaProject.bin.
 *
 * Entrées : les flux du stockage CFB `<NomDuFormulaire>/` :
 *   - `f`         : propriétés du formulaire, objets Font/Picture, table des « sites » (contrôles) ;
 *   - `o`         : données propres à chaque contrôle (légende, taille, police), concaténées dans l'ordre des sites ;
 *   - `\x03VBFrame` : texte `VERSION 5.00 / Begin {GUID} Nom … End` (légende, ClientWidth/Height…).
 *
 * Principe de fiabilité : seul ce qui a été VÉRIFIÉ sur un classeur produit par Excel est décodé
 * (voir `tests/fixtures/facture-userform1`). Tout ce qui ne l'est pas est conservé en brut
 * (`rawBase64`, `dataBlockHex`) et signalé par un diagnostic ; aucun contrôle n'est inventé et
 * aucune valeur n'est devinée. Aucun code n'est exécuté, aucune dépendance Node (utilisable navigateur).
 *
 * Unités : positions/tailles en HiMetric (1/100 mm), comme stockées. `hiMetricToPoints` /
 * `hiMetricToPx` convertissent ; le format .frm utilise des points.
 */

const STD_FONT = '{0BE35203-8F91-11CE-9DE3-00AA004BB851}';
const STD_PICTURE = '{0BE35204-8F91-11CE-9DE3-00AA004BB851}';
const PICTURE_MAGIC = 0x0000746c; // « lt\0\0 »

/** Index de classe prédéfinis (SitePropMask.ClsidCacheIndex ≥ 7) VÉRIFIÉS sur fichier réel. */
const VERIFIED_CLASSES = new Map([[17, 'CommandButton'], [21, 'Label'], [23, 'TextBox']]);

/** Bits de SitePropMask pris en charge (vérifiés) : Name, ID, BitFlags, ObjectStreamSize, TabIndex, ClsidCacheIndex, Position. */
const SITE_SUPPORTED_MASK = (1 << 0) | (1 << 2) | (1 << 4) | (1 << 5) | (1 << 6) | (1 << 7) | (1 << 8);
/** Label / CommandButton : ForeColor(0) BackColor(1) VariousPropertyBits(2) Caption(3) PicturePosition(4) Size(5, stockée après les données variables). Vérifiés : 3 et 5. */
const BUTTON_LABEL_SUPPORTED_MASK = 0b111111;
const BUTTON_LABEL_UNVERIFIED_BITS = [0, 1, 2, 4];
const FONT_SUPPORTED_MASK = 0b11110111; // 0,1,2,4,5,6,7 (le bit 3 n'est pas vérifié)

const HIMETRIC_PER_POINT = 2540 / 72;
export function hiMetricToPoints(value) { return value / HIMETRIC_PER_POINT; }
export function hiMetricToPx(value) { return Math.round(value * 96 / 2540); }
/** Arrondi au quart de point, comme le fait l'export .frm d'Excel. */
function quarterPoint(value) { return Math.round(hiMetricToPoints(value) * 4) / 4; }

function toBytes(input) {
  if (input == null) return null;
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (typeof input === 'string') return Uint8Array.from(input, ch => ch.charCodeAt(0) & 0xff);
  return null;
}
function makeDecoder(codepage) {
  for (const label of [`windows-${codepage}`, 'windows-1252', 'latin1']) {
    try { return new TextDecoder(label); } catch { /* essai suivant */ }
  }
  return { decode: bytes => String.fromCharCode(...bytes) };
}
function hex(bytes) { return [...bytes].map(b => b.toString(16).padStart(2, '0')).join(''); }
function base64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}
function bitList(mask) { const out = []; for (let i = 0; i < 32; i++) if ((mask >>> i) & 1) out.push(i); return out; }
function align(offset, boundary) { return (offset + boundary - 1) & ~(boundary - 1); }

/** Couleurs système Windows (index OLE `0x800000nn`) → valeurs du thème Windows 10 courant. */
const SYSTEM_COLORS = ['#c8c8c8', '#000000', '#99b4d1', '#bfcddb', '#f0f0f0', '#ffffff', '#646464', '#000000', '#000000', '#000000', '#b4b4b4', '#f4f7fc', '#ababab', '#3399ff', '#ffffff', '#f0f0f0', '#a0a0a0', '#6d6d6d', '#000000', '#000000', '#ffffff', '#696969', '#e3e3e3', '#000000', '#ffffe1'];
/** OLE_COLOR → « #rrggbb » (couleur système ou 0x00BBGGRR) ; null si indéterminée. */
export function oleColorToHex(value) {
  if (value == null) return null;
  const v = value >>> 0;
  const kind = v >>> 24;
  if (kind === 0x80) return SYSTEM_COLORS[v & 0xff] ?? null;
  if (kind !== 0) return null;
  return `#${[v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff].map(c => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Bloc de données du FormControl (MS-OFORMS 2.2.10) : propriétés présentes d'après FormPropMask.
 * Ordre et alignement conformes à la spécification ; vérifié sur le flux réel de FACTURE_AUTOMATISEE.xlsm
 * (NextAvailableID, BooleanProperties, PictureSizeMode, ShapeCookie, DrawBuffer, tailles).
 */
function decodeFormDataBlock(block, mask) {
  const bit = n => ((mask >>> n) & 1) === 1;
  const out = { pictureTiling: bit(24) };
  const r = new Reader(block);
  const al = n => { r.pos = align(r.pos, n); };
  try {
    if (bit(1)) { al(4); out.backColor = r.u32('Form.BackColor'); }
    if (bit(2)) { al(4); out.foreColor = r.u32('Form.ForeColor'); }
    if (bit(3)) { al(4); out.nextAvailableId = r.u32('Form.NextAvailableID'); }
    if (bit(6)) { al(4); out.booleanProperties = r.u32('Form.BooleanProperties'); }
    if (bit(7)) out.borderStyle = r.u8('Form.BorderStyle');
    if (bit(8)) out.mousePointer = r.u8('Form.MousePointer');
    if (bit(9)) out.scrollBars = r.u8('Form.ScrollBars');
    if (bit(13)) { al(4); out.groupCnt = r.u32('Form.GroupCnt'); }
    if (bit(15)) { al(2); r.u16('Form.MouseIcon'); }
    if (bit(16)) out.cycle = r.u8('Form.Cycle');
    if (bit(17)) out.specialEffect = r.u8('Form.SpecialEffect');
    if (bit(18)) { al(4); out.borderColor = r.u32('Form.BorderColor'); }
    if (bit(19)) { al(4); out.captionSize = r.u32('Form.Caption'); }
    if (bit(20)) { al(2); r.u16('Form.Font'); }
    if (bit(21)) { al(2); r.u16('Form.Picture'); }
    if (bit(22)) { al(4); out.zoom = r.u32('Form.Zoom'); }
    if (bit(23)) out.pictureAlignment = r.u8('Form.PictureAlignment');
    if (bit(25)) out.pictureSizeMode = r.u8('Form.PictureSizeMode');
    if (bit(26)) { al(4); out.shapeCookie = r.u32('Form.ShapeCookie'); }
    if (bit(27)) { al(4); out.drawBuffer = r.u32('Form.DrawBuffer'); }
    out.complete = true;
  } catch { out.complete = false; }
  return out;
}

class Reader {
  constructor(bytes, pos = 0) { this.b = bytes; this.v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); this.pos = pos; }
  get left() { return this.b.length - this.pos; }
  need(n, what) { if (this.pos + n > this.b.length) throw new RangeError(`flux tronqué (${what}, ${n} octet(s) attendus à ${this.pos})`); }
  u8(what = 'u8') { this.need(1, what); return this.b[this.pos++]; }
  u16(what = 'u16') { this.need(2, what); const x = this.v.getUint16(this.pos, true); this.pos += 2; return x; }
  u32(what = 'u32') { this.need(4, what); const x = this.v.getUint32(this.pos, true); this.pos += 4; return x; }
  i32(what = 'i32') { this.need(4, what); const x = this.v.getInt32(this.pos, true); this.pos += 4; return x; }
  bytes(n, what = 'bytes') { this.need(n, what); const out = this.b.subarray(this.pos, this.pos + n); this.pos += n; return out; }
  guid(what = 'guid') {
    this.need(16, what); const p = this.pos; const v = this.v;
    const h = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
    const tail = [...this.b.subarray(p + 8, p + 16)].map(x => h(x, 2));
    this.pos += 16;
    return `{${h(v.getUint32(p, true), 8)}-${h(v.getUint16(p + 4, true), 4)}-${h(v.getUint16(p + 6, true), 4)}-${tail.slice(0, 2).join('')}-${tail.slice(2).join('')}}`;
  }
}

function diag(severity, code, message, extra = {}) { return { severity, code, message, ...extra }; }

/** Taille de chaîne MS-OFORMS : bit 31 = caractères 8 bits (compressés), reste = nombre d'octets. */
function splitStringSize(raw) { return { compressed: (raw >>> 31) === 1, length: raw & 0x7fffffff }; }
function readString(reader, size, decoder, what) {
  const bytes = reader.bytes(size.length, what);
  return size.compressed ? decoder.decode(bytes) : new TextDecoder('utf-16le').decode(bytes);
}

// ---------------------------------------------------------------------------------------------
// VBFrame (texte)
// ---------------------------------------------------------------------------------------------
export function parseVbFrame(input) {
  const bytes = toBytes(input);
  const text = bytes ? makeDecoder(1252).decode(bytes) : '';
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const result = { guid: null, name: null, props: {}, order: [], raw: {} };
  let inside = false;
  for (const line of lines) {
    const begin = /^Begin\s+(\{[0-9A-Fa-f-]+\})\s+(\w+)/.exec(line.trim());
    if (begin && !inside) { inside = true; result.guid = begin[1].toUpperCase(); result.name = begin[2]; continue; }
    if (!inside) continue;
    if (/^End\s*$/.test(line.trim())) break;
    const prop = /^\s*(\w+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!prop) continue;
    const key = prop[1]; let rest = prop[2]; let value;
    const quoted = /^"((?:[^"]|"")*)"(\s*'.*)?$/.exec(rest);
    if (quoted) { value = quoted[1].replace(/""/g, '"'); rest = `"${quoted[1]}"${quoted[2] ?? ''}`; }
    else { const num = /^(-?\d+(?:\.\d+)?)(\s*'.*)?$/.exec(rest); value = num ? Number(num[1]) : rest; }
    result.props[key] = value; result.raw[key] = rest; result.order.push(key);
  }
  return result;
}

// ---------------------------------------------------------------------------------------------
// Police et image
// ---------------------------------------------------------------------------------------------
function readStdFont(reader, decoder) {
  const version = reader.u8('StdFont.version');
  const charset = reader.u16('StdFont.charset');
  const flags = reader.u8('StdFont.flags');
  const weight = reader.u16('StdFont.weight');
  const size = reader.u32('StdFont.size');
  const nameLength = reader.u8('StdFont.nameLength');
  const name = decoder.decode(reader.bytes(nameLength, 'StdFont.name'));
  return { version, name, sizePt: size / 10000, weight, charset, bold: weight >= 700, italic: (flags & 2) !== 0, underline: (flags & 4) !== 0, strikeout: (flags & 8) !== 0 };
}

function detectImage(bytes) {
  const eq = (...sig) => sig.every((v, i) => bytes[i] === v);
  if (eq(0xff, 0xd8, 0xff)) return 'jpeg';
  if (eq(0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (eq(0x47, 0x49, 0x46, 0x38)) return 'gif';
  if (eq(0x42, 0x4d)) return 'bmp';
  if (eq(0x01, 0x00, 0x00, 0x00) || eq(0xd7, 0xcd, 0xc6, 0x9a)) return 'metafile';
  return 'unknown';
}
function jpegSize(bytes) {
  let i = 2;
  while (i + 9 < bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1];
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    }
    i += 2 + length;
  }
  return null;
}
function pngSize(bytes) { return bytes.length >= 24 ? { width: new DataView(bytes.buffer, bytes.byteOffset).getUint32(16), height: new DataView(bytes.buffer, bytes.byteOffset).getUint32(20) } : null; }

/** Font « FontNew » des flux `o` (sans GUID). Octets de remplissage de fin ignorés. */
function readControlFont(reader, decoder, diagnostics, control) {
  const start = reader.pos;
  const minor = reader.u8('Font.minor'); const major = reader.u8('Font.major'); const cb = reader.u16('Font.cb');
  if (major !== 2 || reader.left < cb) {
    diagnostics.push(diag('warning', 'OFORMS_FONT_UNRECOGNIZED', `Contrôle « ${control} » : structure de police non reconnue (version ${major}.${minor}, cb=${cb}) ; octets conservés.`, { control }));
    reader.pos = start; return null;
  }
  const body = new Reader(reader.bytes(cb, 'Font.body'));
  const mask = body.u32('Font.mask');
  const unsupported = mask & ~FONT_SUPPORTED_MASK;
  if (unsupported) {
    diagnostics.push(diag('warning', 'OFORMS_FONT_PROPERTY_UNSUPPORTED', `Contrôle « ${control} » : bits de police non vérifiés (${bitList(unsupported).join(', ')}) ; police non décodée.`, { control, bits: bitList(unsupported) }));
    return { decoded: false, maskHex: mask.toString(16) };
  }
  const font = { decoded: true, name: null, effects: 0, heightRaw: null, charset: null, pitchAndFamily: null, paragraphAlign: null, weight: null };
  let nameSize = null;
  if (mask & 1) nameSize = splitStringSize(body.u32('Font.nameSize'));
  if (mask & 2) font.effects = body.u32('Font.effects');
  if (mask & 4) font.heightRaw = body.u32('Font.height');
  if (mask & 16) font.charset = body.u8('Font.charset');
  if (mask & 32) font.pitchAndFamily = body.u8('Font.pitch');
  if (mask & 64) font.paragraphAlign = body.u8('Font.align');
  if (mask & 128) { body.pos = align(body.pos, 2); font.weight = body.u16('Font.weight'); }
  body.pos = align(body.pos, 4);
  if (nameSize) font.name = readString(body, nameSize, decoder, 'Font.name');
  font.bold = font.weight != null ? font.weight >= 700 : (font.effects & 1) === 1;
  // FontHeight est exprimé en vingtièmes de point (285 → 14,25 pt ; la police par défaut 8,25 pt vaut 165).
  // Cohérent avec la mise en page réelle (étiquette de 24 pt de haut portant du Tahoma gras) ; non confirmé par la spécification.
  font.sizePt = font.heightRaw != null ? Math.round(font.heightRaw / 20 * 4) / 4 : null;
  font.sizeVerified = false;
  return font;
}

// ---------------------------------------------------------------------------------------------
// Flux `f`
// ---------------------------------------------------------------------------------------------
function parseF(f, decoder, diagnostics, options) {
  const out = { header: null, formProps: null, font: null, picture: null, pictures: [], sites: [], designExtraBase64: null, classInfoCount: 0 };
  const r = new Reader(f);
  const minor = r.u8('FormControl.minor'); const major = r.u8('FormControl.major'); const cb = r.u16('FormControl.cb');
  if (major !== 4) diagnostics.push(diag('warning', 'OFORMS_FORM_VERSION', `Version FormControl ${major}.${minor} inattendue (4.0 vérifiée).`));
  const propMask = r.u32('FormControl.propMask');
  const dataBlock = r.bytes(Math.max(0, cb - 4), 'FormControl.dataBlock');
  out.header = { version: `${major}.${minor}`, cb, propMaskHex: propMask.toString(16).padStart(8, '0'), dataBlockHex: hex(dataBlock) };
  out.formProps = decodeFormDataBlock(dataBlock, propMask);

  // Objets Font / Picture, repérés par leur GUID (Font, puis Picture dans l'ordre de la spécification).
  while (r.left >= 16) {
    const save = r.pos; const guid = r.guid('stream-object');
    if (guid === STD_FONT) {
      try { out.font = readStdFont(r, decoder); } catch (error) { diagnostics.push(diag('error', 'OFORMS_FORM_FONT_TRUNCATED', String(error.message))); return out; }
    } else if (guid === STD_PICTURE) {
      const magic = r.u32('Picture.magic');
      if (magic !== PICTURE_MAGIC) { diagnostics.push(diag('warning', 'OFORMS_PICTURE_HEADER', `En-tête d'image inattendu (0x${magic.toString(16)}) ; image ignorée.`)); r.pos = save; break; }
      const size = r.u32('Picture.size');
      if (size > r.left) { diagnostics.push(diag('error', 'OFORMS_PICTURE_TRUNCATED', `Image annoncée à ${size} octets mais ${r.left} disponibles.`)); return out; }
      const bytes = r.bytes(size, 'Picture.data');
      const format = detectImage(bytes);
      const dims = format === 'jpeg' ? jpegSize(bytes) : format === 'png' ? pngSize(bytes) : null;
      out.pictures.push({ format, byteLength: size, width: dims?.width ?? null, height: dims?.height ?? null, bytes: options.includePictureBytes === false ? null : new Uint8Array(bytes) });
    } else { r.pos = save; break; }
  }
  if (out.pictures.length) out.picture = out.pictures.at(-1);
  if (out.pictures.length > 1) diagnostics.push(diag('info', 'OFORMS_MULTIPLE_PICTURES', `${out.pictures.length} objets image dans le formulaire ; le dernier est présenté comme image de fond, le rôle de chacun n'est pas vérifié.`));

  // Table des sites : CountOfSiteClassInfo(2) CountOfSites(4) CbSites(4)
  if (r.left < 10) { diagnostics.push(diag('warning', 'OFORMS_NO_SITE_TABLE', 'Pas de table de contrôles après les propriétés du formulaire (formulaire vide ?).')); return out; }
  const classInfoCount = r.u16('CountOfSiteClassInfo'); const siteCount = r.u32('CountOfSites'); const cbSites = r.u32('CbSites');
  out.classInfoCount = classInfoCount;
  if (siteCount > 4096 || cbSites > r.left + 16) { diagnostics.push(diag('error', 'OFORMS_SITE_TABLE_IMPLAUSIBLE', `Table de sites incohérente (sites=${siteCount}, cb=${cbSites}, restant=${r.left}) : disposition de formulaire non prise en charge, contrôles non décodés.`)); return out; }
  for (let i = 0; i < classInfoCount; i++) {
    r.u8(); r.u8(); const ciCb = r.u16('SiteClassInfo.cb'); r.bytes(ciCb, 'SiteClassInfo.body');
  }
  if (classInfoCount) diagnostics.push(diag('warning', 'OFORMS_SITE_CLASS_INFO_SKIPPED', `${classInfoCount} classe(s) personnalisée(s) ignorée(s) (non vérifié) : les contrôles qui y renvoient resteront de type inconnu.`));

  const regionStart = r.pos;
  // Profondeur et type de chaque site (compression : octet de type avec bit 7 = nombre de répétitions).
  const depthTypes = [];
  while (depthTypes.length < siteCount) {
    const depth = r.u8('site.depth'); const t = r.u8('site.typeOrCount');
    if (t & 0x80) { const count = t & 0x7f; const type = r.u8('site.type'); for (let i = 0; i < count && depthTypes.length < siteCount; i++) depthTypes.push({ depth, type }); }
    else depthTypes.push({ depth, type: t });
  }
  r.pos = regionStart + align(r.pos - regionStart, 4);

  for (let i = 0; i < siteCount; i++) {
    const siteStart = r.pos;
    const sMinor = r.u8('site.minor'); const sMajor = r.u8('site.major'); const siteCb = r.u16('site.cb');
    const mask = r.u32('site.mask');
    const bodyLength = siteCb - 4;
    if (bodyLength < 0 || bodyLength > r.left) { diagnostics.push(diag('error', 'OFORMS_SITE_TRUNCATED', `Site n°${i} : taille ${siteCb} incohérente.`)); break; }
    const body = new Reader(r.bytes(bodyLength, 'site.body'));
    const site = { index: i, depth: depthTypes[i].depth, type: depthTypes[i].type, version: `${sMajor}.${sMinor}`, maskHex: mask.toString(16), name: null, id: null, bitFlags: null, objectStreamSize: 0, tabIndex: null, classIndex: null, left: null, top: null, decoded: true, rawBase64: base64(f.subarray(siteStart, siteStart + 4 + siteCb)) };
    const unsupported = mask & ~SITE_SUPPORTED_MASK;
    if (unsupported) {
      site.decoded = false;
      diagnostics.push(diag('warning', 'OFORMS_SITE_PROPERTY_UNSUPPORTED', `Site n°${i} : propriétés non vérifiées (bits ${bitList(unsupported).join(', ')} : Tag, aide, groupe, source de données…) ; site conservé en brut, nom/position non décodés.`, { site: i, bits: bitList(unsupported) }));
      out.sites.push(site); continue;
    }
    try {
      let nameSize = null;
      if (mask & (1 << 0)) nameSize = splitStringSize(body.u32('site.nameSize'));
      if (mask & (1 << 2)) site.id = body.u32('site.id');
      if (mask & (1 << 4)) site.bitFlags = body.u32('site.bitFlags');
      if (mask & (1 << 5)) site.objectStreamSize = body.u32('site.objectStreamSize');
      if (mask & (1 << 6)) site.tabIndex = body.u16('site.tabIndex');
      if (mask & (1 << 7)) site.classIndex = body.u16('site.classIndex');
      body.pos = align(body.pos, 4);
      if (nameSize) site.name = readString(body, nameSize, decoder, 'site.name');
      body.pos = align(body.pos, 4);
      if (mask & (1 << 8)) { site.left = body.i32('site.left'); site.top = body.i32('site.top'); }
      if (body.left) diagnostics.push(diag('info', 'OFORMS_SITE_TRAILING_BYTES', `Site n°${i} : ${body.left} octet(s) non interprété(s) en fin d'enregistrement.`, { site: i }));
    } catch (error) { site.decoded = false; diagnostics.push(diag('warning', 'OFORMS_SITE_TRUNCATED', `Site n°${i} : ${error.message}.`, { site: i })); }
    out.sites.push(site);
  }
  const consumed = r.pos - regionStart;
  if (consumed !== cbSites) diagnostics.push(diag('warning', 'OFORMS_SITE_BLOCK_SIZE_MISMATCH', `Les sites occupent ${consumed} octets, la table en annonce ${cbSites} : la disposition n'est pas entièrement comprise, vérifier les contrôles.`));
  if (r.left) { out.designExtraBase64 = base64(r.bytes(r.left, 'designEx')); diagnostics.push(diag('info', 'OFORMS_DESIGNER_EXTRA_PRESERVED', 'Données de conception (DesignExData) conservées en brut, non interprétées.')); }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Flux `o`
// ---------------------------------------------------------------------------------------------
/**
 * TextBox = MorphDataControl (MS-OFORMS 2.2.5) : masque de 8 octets (bas puis haut), puis DataBlock, puis taille.
 * Seuls les bits 0–7 (VariousPropertyBits, BackColor, ForeColor, MaxLength, BorderStyle, ScrollBars, DisplayStyle, MousePointer),
 * 8 (taille) et 9 (PasswordChar) sont lus ; toute autre propriété → null (repli sur l'ancienne lecture prudente).
 * Le bit 31 (sans donnée dans le bloc) est toléré comme dans le flux réel de FACTURE_AUTOMATISEE.xlsm.
 */
function decodeMorphTextBox(maskLow, dataBlock) {
  if (dataBlock.length < 4) return null;
  const dv = new DataView(dataBlock.buffer, dataBlock.byteOffset, dataBlock.byteLength);
  if (dv.getUint32(0, true) !== 0) return null; // mot haut du masque
  const known = 0x3ff | 0x80000000;
  if ((maskLow & ~known) !== 0) return null;
  const r = new Reader(dataBlock, 4);
  const al = n => { r.pos = align(r.pos + 12, n) - 12; }; // le flux commence 12 octets avant (en-tête 4 + masque 8)
  const p = {};
  try {
    if (maskLow & 1) p.variousPropertyBits = r.u32();
    if (maskLow & 2) p.backColor = r.u32();
    if (maskLow & 4) p.foreColor = r.u32();
    if (maskLow & 8) p.maxLength = r.u32();
    if (maskLow & 16) p.borderStyle = r.u8();
    if (maskLow & 32) p.scrollBars = r.u8();
    if (maskLow & 64) p.displayStyle = r.u8();
    if (maskLow & 128) p.mousePointer = r.u8();
    if (maskLow & 512) { al(2); p.passwordChar = r.u16(); }
    al(4);
    if (!(maskLow & 256) || r.left !== 8) return null;
    const width = r.u32(), height = r.u32();
    return { properties: p, width, height };
  } catch { return null; }
}

function parseControlObject(bytes, type, name, decoder, diagnostics) {
  const props = { caption: null, width: null, height: null, font: null, properties: {}, unverified: [], decoded: false };
  const r = new Reader(bytes);
  const minor = r.u8('control.minor'); const major = r.u8('control.major'); const cb = r.u16('control.cb');
  if (major !== 2 || cb < 4 || cb > r.left) { diagnostics.push(diag('warning', 'OFORMS_CONTROL_HEADER', `Contrôle « ${name} » : en-tête ${major}.${minor} (cb=${cb}) non reconnu ; données conservées.`, { control: name })); return props; }
  const body = new Reader(r.bytes(cb, 'control.body'));
  const mask = body.u32('control.mask');
  props.properties.maskHex = mask.toString(16).padStart(8, '0');

  if (type === 'Label' || type === 'CommandButton') {
    // LabelPropMask (2.2.4.2) / CommandButtonPropMask (2.2.1.2) : Picture et MouseIcon (flux séparés) ne sont pas pris en charge.
    const isLabel = type === 'Label';
    const supportedMask = isLabel ? (0b1111111111 | (1 << 11)) : (0b1111111 | (1 << 8) | (1 << 9));
    const unsupported = mask & ~supportedMask;
    if (unsupported) {
      diagnostics.push(diag('warning', 'OFORMS_CONTROL_PROPERTY_UNSUPPORTED', `Contrôle « ${name} » (${type}) : propriétés non prises en charge (bits ${bitList(unsupported).join(', ')} : image, icône de souris…) ; légende et taille non décodées.`, { control: name, bits: bitList(unsupported) }));
    } else {
      let captionSize = null;
      const al = n => { body.pos = align(body.pos, n); };
      for (const bit of [0, 1, 2]) if (mask & (1 << bit)) props.properties[['foreColor', 'backColor', 'variousPropertyBits'][bit]] = body.u32(`control.bit${bit}`);
      if (mask & (1 << 3)) captionSize = splitStringSize(body.u32('control.captionSize'));
      if (mask & (1 << 4)) props.properties.picturePosition = body.u32('control.picturePosition');
      if (mask & (1 << 6)) props.properties.mousePointer = body.u8('control.mousePointer');
      if (isLabel) {
        if (mask & (1 << 7)) { al(4); props.properties.borderColor = body.u32('control.borderColor'); }
        if (mask & (1 << 8)) { al(2); props.properties.borderStyle = body.u16('control.borderStyle'); }
        if (mask & (1 << 9)) { al(2); props.properties.specialEffect = body.u16('control.specialEffect'); }
        if (mask & (1 << 11)) { al(2); props.properties.accelerator = body.u16('control.accelerator'); }
      } else {
        if (mask & (1 << 8)) { al(2); props.properties.accelerator = body.u16('control.accelerator'); }
        if (mask & (1 << 9)) props.properties.takeFocusOnClick = body.u8('control.takeFocusOnClick');
      }
      // Les données de longueur variable (légende) suivent le bloc fixe ; la taille (bit 5) vient APRÈS,
      // alignée sur 4 octets (même schéma que la position d'un site).
      al(4);
      if (captionSize) props.caption = readString(body, captionSize, decoder, 'control.caption');
      al(4);
      if (mask & (1 << 5)) { props.width = body.u32('control.width'); props.height = body.u32('control.height'); }
      props.unverified = (mask & (1 << 4)) ? ['picturePosition'] : [];
      props.decoded = true;
    }
  } else if (type === 'TextBox') {
    // Seule la combinaison observée sur fichier réel est reconnue ; les champs restent bruts.
    // Comme pour Label, la taille (8 octets) est le dernier élément du bloc de données.
    const dataBlock = body.bytes(body.left, 'control.dataBlock');
    props.properties.dataBlockHex = hex(dataBlock);
    const spec = decodeMorphTextBox(mask, dataBlock);
    if (spec) {
      Object.assign(props.properties, spec.properties);
      props.width = spec.width; props.height = spec.height; props.decoded = true;
      props.unverified = [];
    } else if (mask === 0x80000101 && dataBlock.length === 16) {
      const dv = new DataView(dataBlock.buffer, dataBlock.byteOffset, dataBlock.byteLength);
      props.width = dv.getUint32(8, true); props.height = dv.getUint32(12, true);
      props.properties.sizeSource = 'heuristic-last-8-bytes';
      props.unverified = ['size', 'dword0', 'variousPropertyBits'];
      props.decoded = true;
      diagnostics.push(diag('info', 'OFORMS_TEXTBOX_PARTIAL', `Contrôle « ${name} » (TextBox) : taille déduite des 8 derniers octets du bloc (cohérente avec la mise en page), autres propriétés conservées en brut.`, { control: name }));
    } else {
      diagnostics.push(diag('warning', 'OFORMS_CONTROL_PROPERTY_UNSUPPORTED', `Contrôle « ${name} » (TextBox) : masque 0x${mask.toString(16)} non vérifié ; propriétés conservées en brut, taille non décodée.`, { control: name }));
    }
  }
  // Police qui suit les propriétés (dans les contrôles vérifiés).
  if (props.decoded && r.left >= 8) props.font = readControlFont(r, decoder, diagnostics, name);
  if (props.decoded && r.left > 0) diagnostics.push(diag('info', 'OFORMS_CONTROL_TRAILING_BYTES', `Contrôle « ${name} » : ${r.left} octet(s) non interprété(s) après la police.`, { control: name }));
  return props;
}

// ---------------------------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------------------------
/**
 * @param {{ f: Uint8Array, o?: Uint8Array, vbFrame?: Uint8Array|string }} streams
 * @param {{ codepage?: number, includePictureBytes?: boolean, formName?: string }} [options]
 */
export function decodeMsFormsDesigner(streams, options = {}) {
  const diagnostics = [];
  const decoder = makeDecoder(options.codepage ?? 1252);
  const f = toBytes(streams?.f); const o = toBytes(streams?.o);
  const frame = parseVbFrame(streams?.vbFrame);
  const result = { ok: false, formName: options.formName ?? frame.name ?? null, form: { guid: frame.guid, props: frame.props, propOrder: frame.order, propRaw: frame.raw, caption: typeof frame.props.Caption === 'string' ? frame.props.Caption : null, clientWidthTwips: Number.isFinite(frame.props.ClientWidth) ? frame.props.ClientWidth : null, clientHeightTwips: Number.isFinite(frame.props.ClientHeight) ? frame.props.ClientHeight : null }, font: null, picture: null, controls: [], formProps: null, formHeader: null, designExtraBase64: null, diagnostics };
  if (!f || f.length < 8) { diagnostics.push(diag('error', 'OFORMS_STREAM_F_MISSING', 'Flux « f » absent ou trop court : designer non décodable.')); return result; }
  if (!frame.name) diagnostics.push(diag('warning', 'OFORMS_VBFRAME_MISSING', 'Flux VBFrame absent ou illisible : légende et taille du formulaire inconnues.'));
  let parsed;
  try { parsed = parseF(f, decoder, diagnostics, options); }
  catch (error) { diagnostics.push(diag('error', 'OFORMS_STREAM_F_TRUNCATED', `Flux « f » illisible : ${error.message}.`)); return result; }
  result.formHeader = parsed.header; result.formProps = parsed.formProps; result.font = parsed.font; result.picture = parsed.picture; result.designExtraBase64 = parsed.designExtraBase64;

  const needsO = parsed.sites.some(site => site.objectStreamSize > 0);
  if (needsO && !o) diagnostics.push(diag('warning', 'OFORMS_STREAM_O_MISSING', 'Flux « o » absent : légendes, tailles et polices des contrôles inconnues.'));
  let offset = 0;
  for (const site of parsed.sites) {
    const className = VERIFIED_CLASSES.get(site.classIndex) ?? null;
    const control = { index: site.index, id: site.id, name: site.name, type: className ?? 'Unknown', classIndex: site.classIndex, depth: site.depth, tabIndex: site.tabIndex, left: site.left, top: site.top, width: null, height: null, caption: null, font: null, bitFlags: site.bitFlags, objectStreamSize: site.objectStreamSize, properties: {}, unverified: [], decoded: false, rawSiteBase64: site.rawBase64 };
    if (site.decoded && !className) diagnostics.push(diag('warning', 'OFORMS_CLASS_UNVERIFIED', `Contrôle « ${site.name} » : classe d'index ${site.classIndex} non vérifiée sur fichier réel ; type laissé « Unknown », données conservées en brut.`, { control: site.name, classIndex: site.classIndex }));
    if (site.depth > 0) diagnostics.push(diag('warning', 'OFORMS_NESTED_CONTROL', `Contrôle « ${site.name} » imbriqué (profondeur ${site.depth}) : conteneurs Frame/MultiPage non vérifiés, position relative au parent non résolue.`, { control: site.name }));
    if (site.objectStreamSize > 0 && o) {
      if (offset + site.objectStreamSize > o.length) diagnostics.push(diag('warning', 'OFORMS_STREAM_O_SHORT', `Flux « o » trop court pour « ${site.name} » (${site.objectStreamSize} octets attendus à ${offset}).`, { control: site.name }));
      else {
        const slice = o.subarray(offset, offset + site.objectStreamSize);
        control.rawObjectBase64 = base64(slice);
        if (className && site.decoded && site.depth === 0) {
          try {
            const props = parseControlObject(slice, className, site.name, decoder, diagnostics);
            Object.assign(control, { width: props.width, height: props.height, caption: props.caption, font: props.font, properties: props.properties, unverified: props.unverified, decoded: props.decoded });
          } catch (error) { diagnostics.push(diag('warning', 'OFORMS_CONTROL_TRUNCATED', `Contrôle « ${site.name} » : ${error.message}.`, { control: site.name })); }
        }
      }
    }
    offset += site.objectStreamSize;
    result.controls.push(control);
  }
  if (o && offset !== o.length) diagnostics.push(diag('warning', 'OFORMS_STREAM_O_SIZE_MISMATCH', `Les contrôles annoncent ${offset} octets dans « o », le flux en compte ${o.length}.`));
  result.ok = !diagnostics.some(item => item.severity === 'error');
  return result;
}

const BASENAME = path => String(path).replace(/\\/g, '/').split('/').pop().replace(/[\u0000-\u001f]/g, '').toLowerCase();

/**
 * Forme renvoyée par `readVbaProject` : `designers: [{ formName, path, content }]`.
 * @returns {Map<string, ReturnType<typeof decodeMsFormsDesigner>>}
 */
export function decodeUserFormDesigners(designers = [], options = {}) {
  const byForm = new Map();
  for (const item of designers) {
    const name = String(item.formName ?? '');
    if (!name) continue;
    if (!byForm.has(name)) byForm.set(name, {});
    const streams = byForm.get(name); const base = BASENAME(item.path);
    const bytes = typeof item.content === 'string' ? Uint8Array.from(atob(item.content), c => c.charCodeAt(0)) : item.content;
    if (base === 'f') streams.f = bytes; else if (base === 'o') streams.o = bytes; else if (base === 'vbframe') streams.vbFrame = bytes;
  }
  const out = new Map();
  for (const [name, streams] of byForm) out.set(name, decodeMsFormsDesigner(streams, { ...options, formName: name }));
  return out;
}

const FRM_GUID = '{C62A69F0-16DC-11CE-9E98-00AA00574A4F}';
function frmString(value) { return `"${String(value).replace(/"/g, '""')}"`; }
function num(value) { return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2))); }

/**
 * Reconstruit un texte .frm (format d'échange d'Excel) à partir du designer décodé, pour le faire
 * passer par `parseUserForm` et la chaîne d'import existante. Les ressources binaires (.frx) ne sont pas
 * produites : l'image de fond reste disponible via `decoded.picture.bytes`.
 * Seuls les contrôles réellement décodés sont écrits ; les autres sont listés en commentaire.
 */
export function buildFrmSource(decoded, { codeBehind = '' } = {}) {
  const name = decoded.formName ?? 'UserForm1';
  const lines = ['VERSION 5.00', `Begin ${decoded.form.guid ?? FRM_GUID} ${name} `];
  for (const key of decoded.form.propOrder) {
    const raw = decoded.form.propRaw[key];
    lines.push(`   ${key.padEnd(15)} =   ${raw}`);
  }
  if (!decoded.form.propOrder.length) lines.push(`   Caption         =   ${frmString(name)}`);
  const emitted = [];
  const skipped = [];
  const controls = [...decoded.controls].sort((a, b) => (a.tabIndex ?? 1e9) - (b.tabIndex ?? 1e9) || a.index - b.index);
  for (const control of controls) {
    if (!control.decoded || control.type === 'Unknown' || !control.name || control.left == null) { skipped.push(control); continue; }
    emitted.push(control);
    lines.push(`   Begin Forms.${control.type}.1 ${control.name} `);
    if (control.caption != null) lines.push(`      Caption         =   ${frmString(control.caption)}`);
    if (control.font?.decoded && control.font.name) {
      lines.push('      BeginProperty Font ', `         Name            =   ${frmString(control.font.name)}`);
      if (control.font.sizePt != null) lines.push(`         Size            =   ${num(control.font.sizePt)}`);
      if (control.font.charset != null) lines.push(`         Charset         =   ${control.font.charset}`);
      if (control.font.weight != null) lines.push(`         Weight          =   ${control.font.weight}`);
      lines.push('      EndProperty ');
    }
    if (control.height != null) lines.push(`      Height          =   ${num(quarterPoint(control.height))}`);
    lines.push(`      Left            =   ${num(quarterPoint(control.left))}`);
    if (control.tabIndex != null) lines.push(`      TabIndex        =   ${control.tabIndex}`);
    lines.push(`      Top             =   ${num(quarterPoint(control.top))}`);
    if (control.width != null) lines.push(`      Width           =   ${num(quarterPoint(control.width))}`);
    lines.push('   End');
  }
  for (const control of skipped) lines.push(`   ' Contrôle non reconstruit (${control.type}, index ${control.index}${control.name ? `, « ${control.name} »` : ''}) : voir diagnostics du décodeur.`);
  lines.push('End');
  if (codeBehind) lines.push(String(codeBehind).replace(/\r\n?/g, '\n'));
  return { source: lines.join('\n') + '\n', emitted: emitted.map(c => c.name), skipped: skipped.map(c => ({ index: c.index, name: c.name, type: c.type })) };
}
