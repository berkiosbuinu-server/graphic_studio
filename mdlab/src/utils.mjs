// mdLab — utilitaires communs : erreurs, retours à la ligne, encodage, entités HTML, slugs, largeur de texte.
export const MDLAB_VERSION = "1.0.0";

export class MdLabError extends Error {
  constructor(message, code = "MDLAB") {
    super(message);
    this.name = "MdLabError";
    this.code = code;
  }
}

/** CRLF / CR → LF. */
export function normalizeNewlines(s) {
  return String(s).replace(/\r\n?/g, "\n");
}

export function stripBom(s) {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** Retour à la ligne dominant d'un texte : "\r\n" ou "\n". */
export function detectEol(s) {
  const crlf = (String(s).match(/\r\n/g) || []).length;
  const lf = (String(s).match(/(?<!\r)\n/g) || []).length;
  return crlf > lf ? "\r\n" : "\n";
}

const HTML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => HTML_ESC[c]);
}

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™", hellip: "…",
  mdash: "—", ndash: "–", laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•",
  middot: "·", deg: "°", plusmn: "±", times: "×", divide: "÷", euro: "€", pound: "£", yen: "¥", cent: "¢",
  sect: "§", para: "¶", larr: "←", rarr: "→", uarr: "↑", darr: "↓", harr: "↔", check: "✓", ne: "≠", le: "≤", ge: "≥",
  eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô", ucirc: "û", icirc: "î",
  Eacute: "É", Egrave: "È", Agrave: "À", Ccedil: "Ç", oelig: "œ", szlig: "ß", ntilde: "ñ", uuml: "ü", ouml: "ö", auml: "ä",
};

/** Décode une entité « &…; » complète (nommée ou numérique) ; renvoie null si inconnue. */
export function decodeEntity(entity) {
  const m = /^&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});$/.exec(entity);
  if (!m) return null;
  const body = m[1];
  if (body[0] === "#") {
    const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    if (!code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "\ufffd";
    return String.fromCodePoint(code);
  }
  return Object.prototype.hasOwnProperty.call(ENTITIES, body) ? ENTITIES[body] : null;
}

export function decodeEntities(s) {
  return String(s).replace(/&(?:#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/g, (e) => decodeEntity(e) ?? e);
}

/** Retire les antislashs devant la ponctuation ASCII. */
export function unescapeBackslashes(s) {
  return String(s).replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

export function isWhitespaceChar(ch) {
  return ch === "" || /\s/u.test(ch);
}
export function isPunctuationChar(ch) {
  return ch !== "" && /[\p{P}\p{S}]/u.test(ch);
}

/** Identifiant de titre à la manière de GitHub : minuscules, ponctuation retirée, espaces → « - ». */
export function slugify(text) {
  const s = String(text).toLowerCase().trim().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "").replace(/\s/g, "-");
  return s || "section";
}

/** Largeur d'affichage d'une chaîne (caractères larges = 2, marques combinantes = 0). */
export function stringWidth(s) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (c === 0x200d || (c >= 0xfe00 && c <= 0xfe0f) || /\p{M}/u.test(ch)) continue;
    if (
      (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) ||
      (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) ||
      (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f900 && c <= 0x1f9ff) ||
      (c >= 0x20000 && c <= 0x3fffd)
    ) w += 2;
    else w += 1;
  }
  return w;
}

/**
 * Décode des octets en texte : BOM UTF-8 / UTF-16 reconnus, UTF-8 sinon, windows-1252 en dernier recours.
 * @returns {{text:string, encoding:string, bom:boolean}}
 */
export function decodeText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) return { text: new TextDecoder("utf-8").decode(u8.subarray(3)), encoding: "utf-8", bom: true };
  if (u8[0] === 0xff && u8[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(u8.subarray(2)), encoding: "utf-16le", bom: true };
  if (u8[0] === 0xfe && u8[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(u8.subarray(2)), encoding: "utf-16be", bom: true };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(u8), encoding: "utf-8", bom: false };
  } catch {
    let text;
    try { text = new TextDecoder("windows-1252").decode(u8); } catch { text = Array.from(u8, (b) => String.fromCharCode(b)).join(""); }
    return { text, encoding: "windows-1252", bom: false };
  }
}

/** Texte → octets UTF-8 (avec BOM facultatif). */
export function encodeText(text, { bom = false } = {}) {
  const body = new TextEncoder().encode(String(text));
  if (!bom) return body;
  const out = new Uint8Array(body.length + 3);
  out.set([0xef, 0xbb, 0xbf]);
  out.set(body, 3);
  return out;
}

export function toBytes(x) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  if (typeof x === "string") return encodeText(x);
  throw new MdLabError("Octets attendus (Uint8Array, ArrayBuffer ou texte).", "BAD_INPUT");
}
