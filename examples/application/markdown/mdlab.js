/*! mdLab 1.0 — fichiers Markdown en JavaScript : lecture, écriture, génération, mise en forme (BERKIOS). Licence MIT. */
(function (global) {
"use strict";

// ───── utils.mjs ─────
const __m_utils = (() => {
// mdLab — utilitaires communs : erreurs, retours à la ligne, encodage, entités HTML, slugs, largeur de texte.
const MDLAB_VERSION = "1.0.0";

class MdLabError extends Error {
  constructor(message, code = "MDLAB") {
    super(message);
    this.name = "MdLabError";
    this.code = code;
  }
}

/** CRLF / CR → LF. */
function normalizeNewlines(s) {
  return String(s).replace(/\r\n?/g, "\n");
}

function stripBom(s) {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** Retour à la ligne dominant d'un texte : "\r\n" ou "\n". */
function detectEol(s) {
  const crlf = (String(s).match(/\r\n/g) || []).length;
  const lf = (String(s).match(/(?<!\r)\n/g) || []).length;
  return crlf > lf ? "\r\n" : "\n";
}

const HTML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function escapeHtml(s) {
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
function decodeEntity(entity) {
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

function decodeEntities(s) {
  return String(s).replace(/&(?:#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/g, (e) => decodeEntity(e) ?? e);
}

/** Retire les antislashs devant la ponctuation ASCII. */
function unescapeBackslashes(s) {
  return String(s).replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

function isWhitespaceChar(ch) {
  return ch === "" || /\s/u.test(ch);
}
function isPunctuationChar(ch) {
  return ch !== "" && /[\p{P}\p{S}]/u.test(ch);
}

/** Identifiant de titre à la manière de GitHub : minuscules, ponctuation retirée, espaces → « - ». */
function slugify(text) {
  const s = String(text).toLowerCase().trim().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "").replace(/\s/g, "-");
  return s || "section";
}

/** Largeur d'affichage d'une chaîne (caractères larges = 2, marques combinantes = 0). */
function stringWidth(s) {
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
function decodeText(bytes) {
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
function encodeText(text, { bom = false } = {}) {
  const body = new TextEncoder().encode(String(text));
  if (!bom) return body;
  const out = new Uint8Array(body.length + 3);
  out.set([0xef, 0xbb, 0xbf]);
  out.set(body, 3);
  return out;
}

function toBytes(x) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  if (typeof x === "string") return encodeText(x);
  throw new MdLabError("Octets attendus (Uint8Array, ArrayBuffer ou texte).", "BAD_INPUT");
}

return { MDLAB_VERSION, MdLabError, normalizeNewlines, stripBom, detectEol, escapeHtml, decodeEntity, decodeEntities, unescapeBackslashes, isWhitespaceChar, isPunctuationChar, slugify, stringWidth, decodeText, encodeText, toBytes };
})();

// ───── frontmatter.mjs ─────
const __m_frontmatter = (() => {
// mdLab — front matter YAML (sous-ensemble) : lecture, écriture, découpage d'un document.
const { MdLabError, normalizeNewlines, stripBom } = __m_utils;
// ───────── Lecture YAML (sous-ensemble : maps, listes, scalaires, flux [..] {..}, blocs | et >) ─────────
function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === "\\" && q === '"') i++; else if (c === q) q = null; }
    else if (c === '"' || c === "'") { if (i === 0 || /[\s[{,:]/.test(s[i - 1])) q = c; }
    else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}

function parseDoubleQuoted(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, e) => {
    if (e[0] === "u" && e.length === 5) return String.fromCharCode(parseInt(e.slice(1), 16));
    if (e[0] === "x" && e.length === 3) return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: "\n", t: "\t", r: "\r", "0": "\0", '"': '"', "\\": "\\", "/": "/", " ": " " }[e] ?? e;
  });
}

function parseScalar(raw) {
  const s = raw.trim();
  if (s === "" || s === "~" || /^null$/i.test(s)) return null;
  if (s[0] === '"') {
    const m = /^"((?:[^"\\]|\\.)*)"$/.exec(s);
    if (!m) throw new MdLabError(`Texte entre guillemets non fermé : ${s}`, "YAML");
    return parseDoubleQuoted(m[1]);
  }
  if (s[0] === "'") {
    const m = /^'((?:[^']|'')*)'$/.exec(s);
    if (!m) throw new MdLabError(`Texte entre apostrophes non fermé : ${s}`, "YAML");
    return m[1].replace(/''/g, "'");
  }
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === "true";
  if (/^[-+]?(\d[\d_]*\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s) && !/^[-+]?0\d/.test(s)) return Number(s.replace(/_/g, ""));
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s, 16);
  return s;
}

function parseFlow(src) {
  let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  function value(stop) {
    ws();
    if (src[i] === "[") {
      i++; const arr = [];
      ws();
      if (src[i] === "]") { i++; return arr; }
      for (;;) {
        arr.push(value(",]")); ws();
        if (src[i] === ",") { i++; ws(); if (src[i] === "]") { i++; return arr; } continue; }
        if (src[i] === "]") { i++; return arr; }
        throw new MdLabError("Liste [..] mal formée.", "YAML");
      }
    }
    if (src[i] === "{") {
      i++; const obj = {};
      ws();
      if (src[i] === "}") { i++; return obj; }
      for (;;) {
        const k = scalarToken(":,}"); ws();
        let v = null;
        if (src[i] === ":") { i++; v = value(",}"); ws(); }
        obj[String(k)] = v;
        if (src[i] === ",") { i++; ws(); if (src[i] === "}") { i++; return obj; } continue; }
        if (src[i] === "}") { i++; return obj; }
        throw new MdLabError("Objet {..} mal formé.", "YAML");
      }
    }
    return scalarToken(stop);
  }
  function scalarToken(stop) {
    ws();
    const q = src[i];
    if (q === '"' || q === "'") {
      let j = i + 1;
      for (; j < src.length; j++) {
        if (q === '"' && src[j] === "\\") { j++; continue; }
        if (src[j] === q) { if (q === "'" && src[j + 1] === "'") { j++; continue; } break; }
      }
      const tok = src.slice(i, j + 1); i = j + 1;
      return parseScalar(tok);
    }
    let j = i;
    while (j < src.length && !stop.includes(src[j])) j++;
    const tok = src.slice(i, j); i = j;
    return parseScalar(tok);
  }
  const v = value("");
  ws();
  if (i < src.length) throw new MdLabError("Texte inattendu après la valeur.", "YAML");
  return v;
}

function parseValueText(text) {
  const t = stripComment(text).trim();
  if (t[0] === "[" || t[0] === "{") return parseFlow(t);
  return parseScalar(t);
}

const KEY_RE = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s:#[{-][^:]*?|-[^\s:][^:]*?)\s*:(?:\s+(.*)|\s*)$/;

/** Lit un sous-ensemble de YAML. Lève MdLabError("YAML") si le texte n'est pas pris en charge. */
function parseYaml(src) {
  const L = normalizeNewlines(src).split("\n").map((line) => {
    const m = /^( *)(.*)$/.exec(line.replace(/\t/g, "  "));
    return { indent: m[1].length, text: m[2], blank: m[2].trim() === "" || m[2].trimStart().startsWith("#") };
  });
  let pos = 0;
  const skip = () => { while (pos < L.length && L[pos].blank) pos++; };
  const isSeqLine = (l) => l.text === "-" || l.text.startsWith("- ");

  function block(indent) {
    skip();
    if (pos >= L.length) return null;
    const cur = L[pos];
    return isSeqLine(cur) ? seq(cur.indent) : map(cur.indent);
  }

  function blockScalar(style, parentIndent) {
    const fold = style[0] === ">";
    const chomp = style.includes("-") ? "strip" : style.includes("+") ? "keep" : "clip";
    const lines = [];
    let ind = null;
    while (pos < L.length) {
      const l = L[pos];
      if (l.text.trim() === "") { lines.push(""); pos++; continue; }
      if (l.indent <= parentIndent) break;
      if (ind === null) ind = l.indent;
      lines.push(" ".repeat(Math.max(0, l.indent - ind)) + l.text);
      pos++;
    }
    const total = lines.length;
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    const trailing = total - lines.length;
    let out;
    if (fold) {
      out = "";
      lines.forEach((ln, k) => {
        if (k === 0) out = ln;
        else if (ln === "") out += "\n";
        else out += lines[k - 1] === "" ? ln : " " + ln;
      });
    } else out = lines.join("\n");
    if (chomp === "clip") out += lines.length ? "\n" : "";
    else if (chomp === "keep") out += "\n".repeat(Math.max(1, trailing));
    return out;
  }

  function map(indent) {
    const obj = {};
    for (;;) {
      skip();
      if (pos >= L.length || L[pos].indent !== indent || isSeqLine(L[pos])) break;
      const { text } = L[pos];
      const m = KEY_RE.exec(text);
      if (!m) throw new MdLabError(`Ligne YAML non reconnue : « ${text} »`, "YAML");
      const key = String(parseScalar(m[1]));
      const rest = m[2] === undefined ? "" : stripComment(m[2]);
      pos++;
      if (rest === "") {
        skip();
        if (pos < L.length && L[pos].indent > indent) obj[key] = block(L[pos].indent);
        else if (pos < L.length && L[pos].indent === indent && isSeqLine(L[pos])) obj[key] = seq(indent);
        else obj[key] = null;
      } else if (/^[|>][+-]?\d*[+-]?$/.test(rest)) obj[key] = blockScalar(rest, indent);
      else {
        let full = rest;
        if (!/^["'[{]/.test(rest)) {
          while (pos < L.length && !L[pos].blank && L[pos].indent > indent) { full += " " + stripComment(L[pos].text); pos++; }
        }
        obj[key] = parseValueText(full);
      }
    }
    return obj;
  }

  function seq(indent) {
    const arr = [];
    for (;;) {
      skip();
      if (pos >= L.length || L[pos].indent !== indent || !isSeqLine(L[pos])) break;
      const rest = L[pos].text === "-" ? "" : L[pos].text.slice(2);
      const body = rest.trimStart();
      const innerIndent = indent + 2 + (rest.length - body.length);
      if (body === "") {
        pos++; skip();
        arr.push(pos < L.length && L[pos].indent > indent ? block(L[pos].indent) : null);
      } else if (!/^[[{"']/.test(body) && KEY_RE.test(body)) {
        L[pos] = { indent: innerIndent, text: body, blank: false };
        arr.push(map(innerIndent));
      } else { pos++; arr.push(parseValueText(body)); }
    }
    return arr;
  }

  const result = block(0);
  skip();
  if (pos < L.length) throw new MdLabError(`YAML : contenu inattendu à la ligne ${pos + 1}.`, "YAML");
  return result ?? {};
}

// ───────── Écriture YAML ─────────
function needsQuotes(s) {
  return (
    s === "" || /^\s|\s$/.test(s) || /[\n\r\t]/.test(s) || /^[-?:,[\]{}#&*!|>'"%@`]/.test(s) || /:\s|\s#|:$/.test(s) ||
    /^(true|false|null|~)$/i.test(s) || /^[-+]?(\d[\d_]*\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s) || /^0x[0-9a-f]+$/i.test(s)
  );
}
function yamlScalar(v) {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : Number.isNaN(v) ? ".nan" : v > 0 ? ".inf" : "-.inf";
  if (v instanceof Date) {
    const iso = v.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
  }
  const s = String(v);
  return needsQuotes(s) ? JSON.stringify(s) : s;
}
function yamlKey(k) {
  return /^[A-Za-z_][\w.-]*$/.test(k) ? k : JSON.stringify(k);
}
const isObj = (v) => v && typeof v === "object" && !(v instanceof Date);

/** Écrit un objet JavaScript en YAML (sans les « --- »). */
function stringifyYaml(data, indent = 0) {
  const pad = " ".repeat(indent);
  const lines = [];
  if (Array.isArray(data)) {
    if (!data.length) return pad + "[]";
    for (const item of data) {
      if (isObj(item) && (Array.isArray(item) ? item.length : Object.keys(item).length)) {
        const inner = stringifyYaml(item, indent + 2);
        lines.push(Array.isArray(item) ? `${pad}-\n${inner}` : `${pad}- ${inner.slice(indent + 2)}`);
      } else lines.push(`${pad}- ${isObj(item) ? (Array.isArray(item) ? "[]" : "{}") : yamlScalar(item)}`);
    }
    return lines.join("\n");
  }
  if (isObj(data)) {
    const keys = Object.keys(data);
    if (!keys.length) return pad + "{}";
    for (const k of keys) {
      const v = data[k];
      if (isObj(v)) {
        const empty = Array.isArray(v) ? !v.length : !Object.keys(v).length;
        lines.push(empty ? `${pad}${yamlKey(k)}: ${Array.isArray(v) ? "[]" : "{}"}` : `${pad}${yamlKey(k)}:\n${stringifyYaml(v, indent + 2)}`);
      } else if (typeof v === "string" && v.includes("\n")) {
        lines.push(`${pad}${yamlKey(k)}: |${v.endsWith("\n") ? "" : "-"}\n${v.replace(/\n$/, "").split("\n").map((l) => (l ? pad + "  " + l : "")).join("\n")}`);
      } else lines.push(`${pad}${yamlKey(k)}: ${yamlScalar(v)}`);
    }
    return lines.join("\n");
  }
  return pad + yamlScalar(data);
}

// ───────── Découpage d'un document ─────────
/**
 * Sépare le front matter (« --- … --- » en tête de fichier) du corps.
 * @returns {{data:object|null, raw:string|null, body:string, error:string|null}}
 */
function splitFrontMatter(text) {
  const src = normalizeNewlines(stripBom(String(text)));
  if (!src.startsWith("---\n")) return { data: null, raw: null, body: src, error: null };
  const m = /^---\n(?:([\s\S]*?)\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(src);
  if (!m) return { data: null, raw: null, body: src, error: null };
  const raw = m[1] ?? "";
  const first = raw.split("\n").find((l) => l.trim() !== "" && !l.trim().startsWith("#"));
  if (first !== undefined && !KEY_RE.test(first)) return { data: null, raw: null, body: src, error: null };
  let data = null;
  let error = null;
  try {
    data = parseYaml(raw);
    if (data === null || typeof data !== "object" || Array.isArray(data)) { data = null; error = "Le front matter doit être un objet."; }
  } catch (e) { error = e.message; }
  return { data, raw, body: src.slice(m[0].length), error };
}

/** « --- » + YAML + « --- » (avec saut de ligne final). */
function stringifyFrontMatter(data) {
  const y = data && Object.keys(data).length ? stringifyYaml(data) : "";
  return `---\n${y}${y ? "\n" : ""}---\n`;
}

/** Fusionne `patch` dans le front matter d'un document (créé s'il n'existe pas) ; une valeur `undefined` supprime la clé. */
function updateFrontMatter(text, patch) {
  const { data, body } = splitFrontMatter(text);
  const next = { ...(data || {}) };
  for (const [k, v] of Object.entries(patch || {})) { if (v === undefined) delete next[k]; else next[k] = v; }
  const fm = Object.keys(next).length ? stringifyFrontMatter(next) + (body.startsWith("\n") ? "" : "\n") : "";
  return fm + body;
}

return { parseYaml, stringifyYaml, splitFrontMatter, stringifyFrontMatter, updateFrontMatter };
})();

// ───── parser.mjs ─────
const __m_parser = (() => {
// mdLab — analyseur Markdown (CommonMark + GFM : tableaux, tâches, ~~barré~~, liens automatiques, notes, alertes) → AST.
// Nœuds de bloc : root, frontMatter, heading, paragraph, blockquote, list, listItem, code, thematicBreak, html, table,
//                 tableRow, tableCell, definition, footnoteDefinition.
// Nœuds en ligne : text, emphasis, strong, delete, inlineCode, link, image, break, html, footnoteReference.
const { decodeEntities, decodeEntity, isPunctuationChar, isWhitespaceChar, normalizeNewlines, unescapeBackslashes } = __m_utils;
const { splitFrontMatter } = __m_frontmatter;
const BLANK = Symbol("blankBefore");
const MAX_DEPTH = 48;

const BLOCK_TAGS = new Set(
  "address article aside base basefont blockquote body caption center col colgroup dd details dialog dir div dl dt fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr html iframe legend li link main menu menuitem nav noframes ol optgroup option p param section source summary table tbody td tfoot th thead title tr track ul".split(" "),
);

const RE_FENCE = /^( {0,3})(`{3,}|~{3,})[ \t]*(.*)$/;
const RE_ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const RE_HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const RE_SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const RE_BQ = /^ {0,3}>/;
const RE_LIST = /^( {0,3})([-+*]|\d{1,9}[.)])(?:([ \t]+)(.*)|$)/;
const RE_DELIM = /^ {0,3}\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/;
const RE_FOOTNOTE_DEF = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]*(.*)$/;
const RE_HTML_BLOCK6 = new RegExp(`^ {0,3}<\\/?(?:${[...BLOCK_TAGS].join("|")})(?:[ \\t]|\\/?>|$)`, "i");
const RE_HTML_BLOCK1 = /^ {0,3}<(?:script|pre|style|textarea)(?:[ \t>]|$)/i;
const RE_HTML_BLOCK7 = /^ {0,3}(?:<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[A-Za-z][A-Za-z0-9-]*\s*>)[ \t]*$/;
const RE_DEFINITION = /^ {0,3}\[((?:[^\]\\]|\\.)+)\]:[ \t]*\n?[ \t]*(<[^<>\n]*>|[^\s<]\S*)(?:[ \t]*\n?[ \t]+(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\(((?:[^)\\]|\\.)*)\)))?[ \t]*(?:\n|$)/;

const isBlank = (l) => /^[ \t]*$/.test(l);
const leadingSpaces = (l) => /^ */.exec(l)[0].length;
const stripIndent = (l, n) => { let k = 0; while (k < n && l[k] === " ") k++; return l.slice(k); };

function normalizeLabel(s) {
  return String(s).trim().replace(/\s+/g, " ").toLowerCase();
}

function htmlBlockEnd(first) {
  if (RE_HTML_BLOCK1.test(first)) return { re: /<\/(?:script|pre|style|textarea)>/i };
  if (/^ {0,3}<!--/.test(first)) return { re: /-->/ };
  if (/^ {0,3}<\?/.test(first)) return { re: /\?>/ };
  if (/^ {0,3}<!\[CDATA\[/.test(first)) return { re: /\]\]>/ };
  if (/^ {0,3}<![A-Z]/.test(first)) return { re: />/ };
  return null;
}

function startsHtmlBlock(l, canInterrupt) {
  if (RE_HTML_BLOCK1.test(l) || /^ {0,3}<(?:!--|\?|![A-Z]|!\[CDATA\[)/.test(l) || RE_HTML_BLOCK6.test(l)) return true;
  return !canInterrupt && RE_HTML_BLOCK7.test(l);
}

function listMarkerInterrupts(l) {
  const m = RE_LIST.exec(l);
  if (!m || m[4] === undefined || m[4].trim() === "") return false;
  return /^[-+*]/.test(m[2]) || parseInt(m[2], 10) === 1;
}

/** Une ligne peut-elle interrompre un paragraphe ? */
function interruptsParagraph(l) {
  const f = RE_FENCE.exec(l);
  if (f && !(f[2][0] === "`" && f[3].includes("`"))) return true;
  return RE_ATX.test(l) || RE_HR.test(l) || RE_BQ.test(l) || listMarkerInterrupts(l) || startsHtmlBlock(l, true);
}

/** Ligne de début de bloc, pour décider d'une continuation « paresseuse ». */
function startsBlock(l) {
  return interruptsParagraph(l) || (RE_LIST.test(l) && /\S/.test(l));
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; }
    else if (s[i] === "|") { cells.push(cur.trim()); cur = ""; }
    else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

function extractDefinitions(raw, ctx, out) {
  let rest = raw;
  for (;;) {
    if (/^ {0,3}\[\^/.test(rest)) break;
    const m = RE_DEFINITION.exec(rest);
    if (!m) break;
    const label = m[1];
    let url = m[2];
    if (url.startsWith("<")) url = url.slice(1, -1);
    const titleRaw = m[3] ?? m[4] ?? m[5];
    const node = {
      type: "definition",
      identifier: normalizeLabel(label),
      label,
      url: decodeEntities(unescapeBackslashes(url)),
      title: titleRaw === undefined ? null : decodeEntities(unescapeBackslashes(titleRaw)),
    };
    if (!(node.identifier in ctx.defs)) ctx.defs[node.identifier] = node;
    out.push(node);
    rest = rest.slice(m[0].length);
  }
  return rest;
}

function parseBlocks(lines, ctx, depth = 0) {
  const out = [];
  let blank = false;
  let i = 0;
  const n = lines.length;
  const push = (node) => {
    if (blank && out.length) node[BLANK] = true;
    blank = false;
    out.push(node);
  };
  const plainParagraph = (text) => push({ type: "paragraph", raw: text });

  while (i < n) {
    const line = lines[i];
    if (isBlank(line)) { blank = true; i++; continue; }
    if (depth > MAX_DEPTH) { plainParagraph(line.trim()); i++; continue; }
    let m;

    // Code encadré
    if ((m = RE_FENCE.exec(line)) && !(m[2][0] === "`" && m[3].includes("`"))) {
      const indent = m[1].length, ch = m[2][0], len = m[2].length;
      const info = m[3].trim();
      const closeRe = new RegExp(`^ {0,3}\\${ch}{${len},}[ \\t]*$`);
      const body = [];
      i++;
      while (i < n && !closeRe.test(lines[i])) { body.push(stripIndent(lines[i], indent)); i++; }
      if (i < n) i++;
      const parts = info === "" ? [] : info.split(/\s+/);
      const lang = parts.length ? decodeEntities(unescapeBackslashes(parts[0])) : null;
      push({ type: "code", lang, meta: parts.length > 1 ? parts.slice(1).join(" ") : null, value: body.join("\n") });
      continue;
    }

    // Code indenté
    if (/^ {4,}\S/.test(line) || (/^\t/.test(line) && /\S/.test(line))) {
      const body = [];
      while (i < n && (isBlank(lines[i]) || /^ {4}/.test(lines[i]))) { body.push(lines[i].slice(4)); i++; }
      while (body.length && isBlank(body[body.length - 1])) body.pop();
      push({ type: "code", lang: null, meta: null, value: body.join("\n") });
      continue;
    }

    // Titre ATX
    if ((m = RE_ATX.exec(line))) {
      push({ type: "heading", depth: m[1].length, raw: (m[2] || "").trim() });
      i++;
      continue;
    }

    // Ligne horizontale
    if (RE_HR.test(line)) { push({ type: "thematicBreak" }); i++; continue; }

    // Citation
    if (RE_BQ.test(line)) {
      const inner = [];
      while (i < n) {
        const l = lines[i];
        if (RE_BQ.test(l)) { inner.push(l.replace(/^ {0,3}> ?/, "")); i++; continue; }
        const last = inner[inner.length - 1];
        if (!isBlank(l) && last !== undefined && !isBlank(last) && !startsBlock(l) && !RE_FENCE.test(last) && !RE_ATX.test(last) && !RE_HR.test(last) && !/^ {4}/.test(last)) { inner.push(l); i++; continue; }
        break;
      }
      const children = parseBlocks(inner, ctx, depth + 1);
      const node = { type: "blockquote", children };
      const first = children[0];
      const am = first && first.type === "paragraph" ? /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i.exec(first.raw) : null;
      if (am) {
        node.alert = am[1].toLowerCase();
        first.raw = first.raw.slice(am[0].length);
        if (first.raw.trim() === "") children.shift();
      }
      push(node);
      continue;
    }

    // Bloc HTML
    if (startsHtmlBlock(line, false)) {
      const end = htmlBlockEnd(line);
      const body = [];
      if (end) {
        while (i < n) {
          body.push(lines[i]);
          if (end.re.test(lines[i])) { i++; break; }
          i++;
        }
      } else {
        while (i < n && !isBlank(lines[i])) { body.push(lines[i]); i++; }
      }
      push({ type: "html", value: body.join("\n") });
      continue;
    }

    // Note de bas de page
    if ((m = RE_FOOTNOTE_DEF.exec(line))) {
      const inner = [m[2]];
      i++;
      while (i < n) {
        const l = lines[i];
        if (isBlank(l)) {
          let k = i;
          while (k < n && isBlank(lines[k])) k++;
          if (k < n && /^ {2,}\S/.test(lines[k])) { for (; i < k; i++) inner.push(""); continue; }
          break;
        }
        if (/^ {2,}\S/.test(l)) { inner.push(stripIndent(l, 4)); i++; continue; }
        if (!startsBlock(l) && !RE_FOOTNOTE_DEF.test(l) && !isBlank(inner[inner.length - 1])) { inner.push(l.trimStart()); i++; continue; }
        break;
      }
      ctx.footnotes.add(m[1]);
      push({ type: "footnoteDefinition", identifier: m[1], children: parseBlocks(inner, ctx, depth + 1) });
      continue;
    }

    // Tableau
    if (line.includes("|") && i + 1 < n && RE_DELIM.test(lines[i + 1]) && /[-]/.test(lines[i + 1])) {
      const header = splitRow(line);
      const delim = splitRow(lines[i + 1]);
      if (header.length === delim.length && delim.every((c) => /^:?-+:?$/.test(c))) {
        const align = delim.map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.startsWith(":") ? "left" : c.endsWith(":") ? "right" : null));
        const rows = [{ type: "tableRow", children: header.map((c) => ({ type: "tableCell", raw: c })) }];
        i += 2;
        while (i < n && !isBlank(lines[i]) && !RE_FENCE.test(lines[i]) && !RE_ATX.test(lines[i]) && !RE_BQ.test(lines[i]) && !RE_HR.test(lines[i])) {
          const cells = splitRow(lines[i]);
          while (cells.length < header.length) cells.push("");
          rows.push({ type: "tableRow", children: cells.slice(0, header.length).map((c) => ({ type: "tableCell", raw: c })) });
          i++;
        }
        push({ type: "table", align, children: rows });
        continue;
      }
    }

    // Liste
    if ((m = RE_LIST.exec(line))) {
      const r = parseList(lines, i, ctx, depth);
      push(r.node);
      i = r.next;
      if (r.endedWithBlank) blank = true;
      continue;
    }

    // Paragraphe (ou titre Setext, ou définitions de liens)
    const para = [line];
    i++;
    let setext = 0;
    while (i < n) {
      const l = lines[i];
      if (isBlank(l)) break;
      const sm = RE_SETEXT.exec(l);
      if (sm) { setext = sm[1][0] === "=" ? 1 : 2; i++; break; }
      if (interruptsParagraph(l)) break;
      para.push(l);
      i++;
    }
    let raw = para.map((l) => l.replace(/^[ \t]+/, "")).join("\n").replace(/[ \t]+$/, "");
    const defs = [];
    raw = extractDefinitions(raw, ctx, defs);
    for (const d of defs) push(d);
    if (raw.trim() === "") { if (setext) plainParagraph(setext === 1 ? "=" : "-"); continue; }
    push(setext ? { type: "heading", depth: setext, raw: raw.trim() } : { type: "paragraph", raw });
  }
  return out;
}

function parseList(lines, start, ctx, depth) {
  const n = lines.length;
  const first = RE_LIST.exec(lines[start]);
  const bullet = /^[-+*]/.test(first[2]);
  const delim = bullet ? first[2] : first[2].slice(-1);
  const items = [];
  let blankBetween = false;
  let endedWithBlank = false;
  let i = start;
  while (i < n) {
    const m = RE_LIST.exec(lines[i]);
    if (!m || RE_HR.test(lines[i])) break;
    if (bullet ? m[2] !== delim : /^[-+*]/.test(m[2]) || m[2].slice(-1) !== delim) break;
    const indent = m[1].length;
    const marker = m[2];
    const spaces = m[3] || "";
    let rest = m[4] ?? "";
    let contentIndent;
    if (rest.trim() === "") { contentIndent = indent + marker.length + 1; rest = ""; }
    else if (spaces.replace(/\t/g, "    ").length >= 5) { contentIndent = indent + marker.length + 1; rest = " ".repeat(spaces.replace(/\t/g, "    ").length - 1) + rest; }
    else contentIndent = indent + marker.length + spaces.replace(/\t/g, "    ").length;
    const itemLines = [rest];
    i++;
    for (; i < n; i++) {
      const l = lines[i];
      if (isBlank(l)) {
        if (itemLines.length === 1 && itemLines[0] === "") break;
        itemLines.push("");
        continue;
      }
      if (leadingSpaces(l) >= contentIndent) { itemLines.push(l.slice(contentIndent)); continue; }
      if (itemLines[itemLines.length - 1] !== "" && !startsBlock(l) && !RE_LIST.test(l)) { itemLines.push(l.replace(/^[ \t]+/, "")); continue; }
      break;
    }
    let trailing = 0;
    while (itemLines.length && itemLines[itemLines.length - 1] === "") { itemLines.pop(); trailing++; }
    const children = parseBlocks(itemLines, ctx, depth + 1);
    const item = { type: "listItem", checked: null, spread: false, children };
    const f = children[0];
    if (f && f.type === "paragraph") {
      const tm = /^\[([ xX])\](?:[ \t]+|$)/.exec(f.raw);
      if (tm) { item.checked = tm[1] !== " "; f.raw = f.raw.slice(tm[0].length); if (f.raw === "") children.shift(); }
    }
    item.spread = children.slice(1).some((c) => c[BLANK]);
    items.push(item);
    endedWithBlank = trailing > 0;
    if (trailing > 0 && i < n) {
      const nm = RE_LIST.exec(lines[i]);
      if (nm && !RE_HR.test(lines[i]) && (bullet ? nm[2] === delim : !/^[-+*]/.test(nm[2]) && nm[2].slice(-1) === delim)) blankBetween = true;
    }
  }
  const node = {
    type: "list",
    ordered: !bullet,
    start: bullet ? null : parseInt(first[2], 10),
    spread: blankBetween || items.some((it) => it.spread),
    children: items,
  };
  if (bullet) node.bullet = delim;
  else node.delimiter = delim;
  return { node, next: i, endedWithBlank };
}

// ───────── Analyse en ligne ─────────
const URL_RE = /(?:https?:\/\/|www\.)[^\s<]+/y;
const AUTOLINK_RE = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/;
const EMAIL_RE = /^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/;
const INLINE_HTML_RE = /^(?:<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[A-Za-z][A-Za-z0-9-]*\s*>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![A-Z][^>]*>|<!\[CDATA\[[\s\S]*?\]\]>)/;

function plainTextOf(nodes) {
  let s = "";
  for (const nd of nodes) {
    if (nd.type === "text" || nd.type === "inlineCode") s += nd.value;
    else if (nd.type === "image") s += nd.alt;
    else if (nd.type === "break") s += "\n";
    else if (nd.children) s += plainTextOf(nd.children);
  }
  return s;
}

function prevChar(s, i) {
  if (i === 0) return "";
  const c = s.charCodeAt(i - 1);
  return c >= 0xdc00 && c <= 0xdfff && i >= 2 ? s.slice(i - 2, i) : s[i - 1];
}

function parseLinkTail(s, pos) {
  // s[pos] === "("
  let i = pos + 1;
  const n = s.length;
  const skipWs = () => { while (i < n && /[ \t\n]/.test(s[i])) i++; };
  skipWs();
  let url = "";
  if (s[i] === "<") {
    const j = s.indexOf(">", i);
    if (j < 0 || /[\n<]/.test(s.slice(i + 1, j))) return null;
    url = s.slice(i + 1, j);
    i = j + 1;
  } else {
    let depth = 0;
    const st = i;
    while (i < n) {
      const c = s[i];
      if (c === "\\" && i + 1 < n) { i += 2; continue; }
      if (c === "(") depth++;
      else if (c === ")") { if (depth === 0) break; depth--; }
      else if (/[\s\u0000-\u001f]/.test(c)) break;
      i++;
    }
    if (depth !== 0) return null;
    url = s.slice(st, i);
  }
  const afterUrl = i;
  skipWs();
  let title = null;
  if (i > afterUrl && (s[i] === '"' || s[i] === "'" || s[i] === "(")) {
    const close = s[i] === "(" ? ")" : s[i];
    let j = i + 1;
    while (j < n && s[j] !== close) { if (s[j] === "\\") j++; j++; }
    if (j >= n) return null;
    title = decodeEntities(unescapeBackslashes(s.slice(i + 1, j)));
    i = j + 1;
    skipWs();
  }
  if (s[i] !== ")") return null;
  return { url: decodeEntities(unescapeBackslashes(url)), title, end: i + 1 };
}

function processEmphasis(nodes) {
  let ci = 0;
  while (ci < nodes.length) {
    const closer = nodes[ci];
    if (!closer.d || !closer.d.canClose || closer.d.count === 0) { ci++; continue; }
    let found = -1;
    for (let j = ci - 1; j >= 0; j--) {
      const o = nodes[j];
      if (!o.d || o.d.char !== closer.d.char || !o.d.canOpen || o.d.count === 0) continue;
      if (closer.d.char === "~" && (o.d.count < 2 || closer.d.count < 2)) continue;
      if ((o.d.canClose || closer.d.canOpen) && (o.d.orig + closer.d.orig) % 3 === 0 && !(o.d.orig % 3 === 0 && closer.d.orig % 3 === 0)) continue;
      found = j;
      break;
    }
    if (found < 0) { if (!closer.d.canOpen) closer.d = null; ci++; continue; }
    const opener = nodes[found];
    const ch = closer.d.char;
    const use = ch === "~" ? 2 : opener.d.count >= 2 && closer.d.count >= 2 ? 2 : 1;
    opener.d.count -= use;
    closer.d.count -= use;
    opener.value = ch.repeat(opener.d.count);
    closer.value = ch.repeat(closer.d.count);
    const inner = nodes.splice(found + 1, ci - found - 1);
    const node = { type: ch === "~" ? "delete" : use === 2 ? "strong" : "emphasis", children: inner };
    nodes.splice(found + 1, 0, node);
    ci = found + 2;
    if (opener.d.count === 0) { nodes.splice(found, 1); ci--; }
    if (closer.d.count === 0) nodes.splice(ci, 1);
  }
}

function cleanup(nodes) {
  const out = [];
  for (const nd of nodes) {
    if (nd.d) delete nd.d;
    if (nd.b) delete nd.b;
    if (nd.children) nd.children = cleanup(nd.children);
    if (nd.type === "text") {
      if (nd.value === "") continue;
      const last = out[out.length - 1];
      if (last && last.type === "text") { last.value += nd.value; continue; }
    }
    out.push(nd);
  }
  return out;
}

function parseInline(s, ctx = { defs: {}, footnotes: new Set() }) {
  const nodes = [];
  const brackets = [];
  let text = "";
  let i = 0;
  const n = s.length;
  const flush = () => { if (text) { nodes.push({ type: "text", value: text }); text = ""; } };

  while (i < n) {
    const c = s[i];
    if (c === "\\") {
      if (s[i + 1] === "\n") { flush(); nodes.push({ type: "break" }); i += 2; while (s[i] === " " || s[i] === "\t") i++; continue; }
      if (i + 1 < n && /[!-/:-@[-`{-~]/.test(s[i + 1])) { text += s[i + 1]; i += 2; continue; }
      text += c; i++; continue;
    }
    if (c === "`") {
      let k = i;
      while (s[k] === "`") k++;
      const len = k - i;
      let j = k;
      let close = -1;
      while (j < n) {
        const p = s.indexOf("`", j);
        if (p < 0) break;
        let q = p;
        while (s[q] === "`") q++;
        if (q - p === len) { close = p; break; }
        j = q;
      }
      if (close < 0) { text += s.slice(i, k); i = k; continue; }
      let code = s.slice(k, close).replace(/\n/g, " ");
      if (/^ .* $/s.test(code) && /[^ ]/.test(code)) code = code.slice(1, -1);
      flush();
      nodes.push({ type: "inlineCode", value: code });
      i = close + len;
      continue;
    }
    if (c === "*" || c === "_" || c === "~") {
      let k = i;
      while (s[k] === c) k++;
      const count = k - i;
      if (c === "~" && count < 2) { text += s.slice(i, k); i = k; continue; }
      const prev = prevChar(s, i);
      const next = k >= n ? "" : String.fromCodePoint(s.codePointAt(k));
      const wsP = isWhitespaceChar(prev), wsN = isWhitespaceChar(next);
      const puP = isPunctuationChar(prev), puN = isPunctuationChar(next);
      const left = !wsN && (!puN || wsP || puP);
      const right = !wsP && (!puP || wsN || puN);
      const canOpen = c === "_" ? left && (!right || puP) : left;
      const canClose = c === "_" ? right && (!left || puN) : right;
      flush();
      nodes.push({ type: "text", value: s.slice(i, k), d: { char: c, count, orig: count, canOpen, canClose } });
      i = k;
      continue;
    }
    if (c === "!" && s[i + 1] === "[") {
      flush();
      nodes.push({ type: "text", value: "![", b: { image: true, active: true, pos: i + 2 } });
      brackets.push(nodes.length - 1);
      i += 2;
      continue;
    }
    if (c === "[") {
      const fm = /^\[\^([^\]\s]+)\]/.exec(s.slice(i, i + 200));
      if (fm && ctx.footnotes && ctx.footnotes.has(fm[1])) { flush(); nodes.push({ type: "footnoteReference", identifier: fm[1] }); i += fm[0].length; continue; }
      flush();
      nodes.push({ type: "text", value: "[", b: { image: false, active: true, pos: i + 1 } });
      brackets.push(nodes.length - 1);
      i++;
      continue;
    }
    if (c === "]") {
      flush();
      const bi = brackets.pop();
      if (bi === undefined) { text += "]"; i++; continue; }
      const opener = nodes[bi];
      if (!opener.b.active) { delete opener.b; text += "]"; i++; continue; }
      const contentRaw = s.slice(opener.b.pos, i);
      let url = null, title = null, end = i + 1;
      if (s[i + 1] === "(") {
        const t = parseLinkTail(s, i + 1);
        if (t) { url = t.url; title = t.title; end = t.end; }
      }
      if (url === null) {
        let label = null;
        const rm = /^\[((?:[^\]\\]|\\.)*)\]/.exec(s.slice(i + 1));
        if (rm) { label = rm[1] === "" ? contentRaw : rm[1]; end = i + 1 + rm[0].length; }
        else { label = contentRaw; end = i + 1; }
        const def = ctx.defs[normalizeLabel(label)];
        if (def && label.trim() !== "") { url = def.url; title = def.title; } else end = i + 1;
      }
      if (url === null) { delete opener.b; text += "]"; i++; continue; }
      const children = nodes.splice(bi + 1);
      processEmphasis(children);
      const isImage = opener.b.image;
      nodes[bi] = isImage
        ? { type: "image", url, title, alt: plainTextOf(cleanup(children)) }
        : { type: "link", url, title, children };
      if (!isImage) for (const idx of brackets) if (!nodes[idx].b.image) nodes[idx].b.active = false;
      i = end;
      continue;
    }
    if (c === "<") {
      const rest = s.slice(i, i + 2000);
      let m = AUTOLINK_RE.exec(rest);
      if (m) { flush(); nodes.push({ type: "link", url: m[1], title: null, auto: true, children: [{ type: "text", value: m[1] }] }); i += m[0].length; continue; }
      m = EMAIL_RE.exec(rest);
      if (m) { flush(); nodes.push({ type: "link", url: "mailto:" + m[1], title: null, auto: true, children: [{ type: "text", value: m[1] }] }); i += m[0].length; continue; }
      m = INLINE_HTML_RE.exec(rest);
      if (m) { flush(); nodes.push({ type: "html", value: m[0] }); i += m[0].length; continue; }
      text += c; i++; continue;
    }
    if (c === "&") {
      const m = /^&(?:#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/.exec(s.slice(i, i + 40));
      if (m) { const d = decodeEntity(m[0]); if (d !== null) { text += d; i += m[0].length; continue; } }
      text += c; i++; continue;
    }
    if (c === "\n") {
      const hard = / {2,}$/.test(text);
      text = text.replace(/[ \t]+$/, "");
      if (hard) { flush(); nodes.push({ type: "break" }); } else text += "\n";
      i++;
      while (s[i] === " " || s[i] === "\t") i++;
      continue;
    }
    if ((c === "h" || c === "w") && brackets.length === 0 && (i === 0 || !/[\p{L}\p{N}]/u.test(s[i - 1]))) {
      URL_RE.lastIndex = i;
      const m = URL_RE.exec(s);
      if (m && (m[0].startsWith("http") || m[0].startsWith("www."))) {
        let u = m[0];
        for (;;) {
          const before = u;
          u = u.replace(/[?!.,:*_~'"]+$/, "").replace(/&[A-Za-z0-9]+;$/, "");
          while (u.endsWith(")") && (u.match(/\)/g) || []).length > (u.match(/\(/g) || []).length) u = u.slice(0, -1);
          if (u === before) break;
        }
        if (/^(?:https?:\/\/|www\.)[^\s/?#]+\.[^\s/?#]+|^https?:\/\/localhost/.test(u)) {
          flush();
          nodes.push({ type: "link", url: u.startsWith("www.") ? "http://" + u : u, title: null, auto: true, children: [{ type: "text", value: u }] });
          i += u.length;
          continue;
        }
      }
    }
    text += c;
    i++;
  }
  flush();
  processEmphasis(nodes);
  return cleanup(nodes);
}

function fillInlines(node, ctx) {
  if (node.type === "paragraph" || node.type === "heading" || node.type === "tableCell") {
    node.children = parseInline(node.raw, ctx);
    delete node.raw;
    return;
  }
  if (node.children) for (const c of node.children) fillInlines(c, ctx);
}

/**
 * Analyse un texte Markdown.
 * @param {string} markdown
 * @param {{frontMatter?:boolean}} [options]
 * @returns {object} AST « root » ; `root.definitions` liste les références de liens.
 */
function parse(markdown, options = {}) {
  let src = normalizeNewlines(String(markdown ?? ""));
  const root = { type: "root", children: [] };
  if (options.frontMatter !== false) {
    const fm = splitFrontMatter(src);
    if (fm.raw !== null) {
      root.children.push({ type: "frontMatter", raw: fm.raw, data: fm.data, error: fm.error });
      src = fm.body;
    } else src = fm.body;
  } else if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  const ctx = { defs: {}, footnotes: new Set() };
  const blocks = parseBlocks(src.split("\n"), ctx, 0);
  for (const b of blocks) fillInlines(b, ctx);
  root.children.push(...blocks);
  root.definitions = ctx.defs;
  return root;
}

return { normalizeLabel, plainTextOf, parseInline, parse };
})();

// ───── highlight.mjs ─────
const __m_highlight = (() => {
// mdLab — coloration syntaxique légère (sans dépendance) pour les blocs de code. Sortie : <span class="md-tok-…">.
const { escapeHtml } = __m_utils;
const KW_C = "abstract as async await break case catch class const continue debugger default delete do else enum export extends false final finally for from function get if implements import in instanceof interface let match mod mut namespace new null of override package private protected pub public readonly return self set static struct super switch this throw trait true try type typeof undefined unsafe use var void volatile while with yield fn func go defer chan select range impl where val fun when object data lateinit suspend init int long short byte char float double boolean string bool void unsigned signed auto extern inline sizeof typedef union template typename using virtual dynamic late required";
const KW_PY = "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self print";
const KW_SH = "if then else elif fi for while do done case esac function in return exit local export echo cd ls cat grep sed awk git npm node sudo apt pip source set unset read test";
const KW_SQL = "select from where insert into values update set delete create table drop alter add column index primary key foreign references join inner left right outer on group by order having limit offset as and or not null is in like between distinct union all case when then else end count sum avg min max default unique constraint view";
const KW_RUBY = "def end class module if elsif else unless while until for in do begin rescue ensure return yield require include extend attr_accessor self nil true false and or not then case when puts";

const FAMILIES = {
  c: { kw: KW_C, line: "//", block: ["/*", "*/"], strings: "\"'`" },
  py: { kw: KW_PY, line: "#", block: null, strings: "\"'" },
  sh: { kw: KW_SH, line: "#", block: null, strings: "\"'" },
  sql: { kw: KW_SQL, line: "--", block: ["/*", "*/"], strings: "\"'", ci: true },
  ruby: { kw: KW_RUBY, line: "#", block: null, strings: "\"'" },
  yaml: { kw: "true false null yes no", line: "#", block: null, strings: "\"'" },
  json: { kw: "true false null", line: null, block: null, strings: '"' },
  css: { kw: "important", line: null, block: ["/*", "*/"], strings: "\"'" },
};

const ALIASES = {
  js: "c", javascript: "c", jsx: "c", ts: "c", typescript: "c", tsx: "c", mjs: "c", cjs: "c", java: "c", c: "c", cpp: "c", "c++": "c", h: "c", cs: "c", csharp: "c",
  go: "c", golang: "c", rust: "c", rs: "c", kotlin: "c", kt: "c", swift: "c", dart: "c", php: "c", scala: "c",
  py: "py", python: "py", toml: "py", ini: "py", r: "py",
  sh: "sh", bash: "sh", shell: "sh", zsh: "sh", console: "sh", powershell: "sh", ps1: "sh", bat: "sh",
  sql: "sql", ruby: "ruby", rb: "ruby", yaml: "yaml", yml: "yaml", json: "json", jsonc: "json", css: "css", scss: "css", less: "css",
};

const kwCache = new Map();
function kwSet(fam) {
  if (!kwCache.has(fam)) kwCache.set(fam, new Set((FAMILIES[fam].ci ? FAMILIES[fam].kw.toUpperCase() : FAMILIES[fam].kw).split(" ")));
  return kwCache.get(fam);
}

const span = (cls, t) => `<span class="md-tok-${cls}">${escapeHtml(t)}</span>`;

function highlightMarkup(code) {
  const re = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][\w:-]*)|(\s[\w:@.-]+)(?==)|("[^"]*"|'[^']*')|(\/?>)/g;
  let out = "", last = 0, m;
  while ((m = re.exec(code))) {
    out += escapeHtml(code.slice(last, m.index));
    out += m[1] ? span("c", m[1]) : m[2] ? span("t", m[2]) : m[3] ? span("a", m[3]) : m[4] ? span("s", m[4]) : span("t", m[5]);
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

function highlightDiff(code) {
  return code.split("\n").map((l) => (l.startsWith("+") && !l.startsWith("+++") ? span("add", l) : l.startsWith("-") && !l.startsWith("---") ? span("del", l) : l.startsWith("@@") ? span("t", l) : escapeHtml(l))).join("\n");
}

/** Langages reconnus (noms et alias). */
const HIGHLIGHT_LANGUAGES = [...Object.keys(ALIASES), "html", "xml", "svg", "diff"];

/** Colore un extrait de code ; renvoie du HTML (texte échappé). Langage inconnu → simple échappement. */
function highlightCode(code, lang) {
  const l = String(lang || "").toLowerCase();
  if (l === "html" || l === "xml" || l === "svg" || l === "vue") return highlightMarkup(code);
  if (l === "diff" || l === "patch") return highlightDiff(code);
  const fam = ALIASES[l];
  if (!fam) return escapeHtml(code);
  const f = FAMILIES[fam];
  const kws = kwSet(fam);
  const parts = [];
  if (f.block) parts.push(`(${f.block[0].replace(/[*/]/g, "\\$&")}[\\s\\S]*?(?:${f.block[1].replace(/[*/]/g, "\\$&")}|$))`); else parts.push("([^\\s\\S])");
  if (f.line) parts.push(`(${f.line.replace(/[*/]/g, "\\$&")}[^\\n]*)`); else parts.push("([^\\s\\S])");
  parts.push(`(${[...f.strings].map((q) => `${q}(?:\\\\[\\s\\S]|[^${q === "\\" ? "\\\\" : q}\\\\${q === "`" ? "" : "\\n"}])*(?:${q}|$)`).join("|")})`);
  parts.push("(\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][-+]?\\d+)?\\b|\\b0x[0-9a-fA-F]+\\b)");
  parts.push("([A-Za-z_$][\\w$]*)");
  const re = new RegExp(parts.join("|"), "g");
  let out = "", last = 0, m;
  while ((m = re.exec(code))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    out += escapeHtml(code.slice(last, m.index));
    if (m[1]) out += span("c", m[1]);
    else if (m[2]) out += span("c", m[2]);
    else if (m[3]) out += span("s", m[3]);
    else if (m[4]) out += span("n", m[4]);
    else if (m[5]) out += kws.has(f.ci ? m[5].toUpperCase() : m[5]) ? span("k", m[5]) : escapeHtml(m[5]);
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

return { HIGHLIGHT_LANGUAGES, highlightCode };
})();

// ───── html.mjs ─────
const __m_html = (() => {
// mdLab — AST → HTML. HTML brut assaini par défaut (liste blanche de balises et d'attributs, URL contrôlées).
const { escapeHtml, slugify } = __m_utils;
const { parse, plainTextOf } = __m_parser;
const { highlightCode } = __m_highlight;
// ───────── Assainissement du HTML brut ─────────
const ALLOWED_TAGS = new Set(
  "a abbr b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s samp small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr".split(" "),
);
const VOID_TAGS = new Set(["br", "hr", "img", "col", "wbr"]);
const DROP_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "title", "textarea", "noscript", "template", "svg", "math", "select", "button", "form", "head", "applet"]);
const GLOBAL_ATTRS = new Set(["id", "class", "title", "lang", "dir", "align"]);
const TAG_ATTRS = {
  a: ["href", "name"], img: ["src", "alt", "width", "height", "loading"], td: ["colspan", "rowspan"], th: ["colspan", "rowspan", "scope"],
  ol: ["start", "type"], details: ["open"], time: ["datetime"], col: ["span"], colgroup: ["span"], blockquote: ["cite"], q: ["cite"],
};

/** Adresse acceptable ? (http, https, mailto, tel, relative, ancre ; data:image pour les images). */
function isSafeUrl(url, { image = false } = {}) {
  const u = String(url).replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "");
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(u);
  if (!m) return true;
  const scheme = m[1].toLowerCase();
  if (scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel") return true;
  if (image && scheme === "data") return /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i.test(u);
  return false;
}

const TAG_RE = /<!--[\s\S]*?-->|<\/([A-Za-z][A-Za-z0-9-]*)\s*>|<([A-Za-z][A-Za-z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
const ATTR_RE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function newHtmlState() {
  return { stack: [], dropping: null };
}

/** Assainit un fragment HTML ; `state` permet d'équilibrer les balises sur plusieurs fragments (voir closeHtmlState). */
function sanitizeHtml(html, state = newHtmlState()) {
  let out = "";
  let last = 0;
  TAG_RE.lastIndex = 0;
  let m;
  const text = (t) => { if (!state.dropping) out += t.replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  while ((m = TAG_RE.exec(html))) {
    text(html.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      if (state.dropping) { if (state.dropping === tag) state.dropping = null; continue; }
      const idx = state.stack.lastIndexOf(tag);
      if (idx < 0) continue;
      while (state.stack.length > idx) out += `</${state.stack.pop()}>`;
      continue;
    }
    const tag = m[2].toLowerCase();
    if (state.dropping) continue;
    if (!ALLOWED_TAGS.has(tag)) { if (DROP_CONTENT.has(tag) && !m[4]) state.dropping = tag; continue; }
    let attrs = "";
    const allowed = TAG_ATTRS[tag] || [];
    ATTR_RE.lastIndex = 0;
    let a;
    const seen = new Set();
    while ((a = ATTR_RE.exec(m[3]))) {
      const name = a[1].toLowerCase();
      if (seen.has(name) || (!GLOBAL_ATTRS.has(name) && !allowed.includes(name))) continue;
      seen.add(name);
      let v = a[2] ?? a[3] ?? a[4] ?? "";
      if (name === "href" || name === "src" || name === "cite") { if (!isSafeUrl(v, { image: tag === "img" })) continue; }
      if (name === "name" || name === "id") v = v.replace(/[^\w.:-]/g, "");
      attrs += a[2] === undefined && a[3] === undefined && a[4] === undefined ? ` ${name}` : ` ${name}="${escapeHtml(decodeBasic(v))}"`;
    }
    if (tag === "a" && /^https?:/i.test(/href="([^"]*)"/.exec(attrs)?.[1] ?? "")) attrs += ' rel="noopener noreferrer"';
    if (VOID_TAGS.has(tag)) out += `<${tag}${attrs} />`;
    else if (m[4]) out += `<${tag}${attrs}></${tag}>`;
    else { out += `<${tag}${attrs}>`; state.stack.push(tag); }
  }
  text(html.slice(last));
  return out;
}

function decodeBasic(v) {
  return v.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function closeHtmlState(state) {
  let out = "";
  while (state.stack.length) out += `</${state.stack.pop()}>`;
  return out;
}

// ───────── Identifiants de titres ─────────
/**
 * Liste des titres d'un AST avec leurs identifiants uniques (« titre », « titre-1 », …).
 * @returns {Array<{depth:number,text:string,id:string,node:object}>}
 */
function headingList(ast, { idPrefix = "" } = {}) {
  const out = [];
  const used = new Map();
  const walk = (nodes) => {
    for (const n of nodes) {
      if (n.type === "heading") {
        const text = plainTextOf(n.children);
        const base = idPrefix + slugify(text);
        const k = used.get(base);
        let id = base;
        if (k === undefined) used.set(base, 0);
        else { let j = k + 1; while (used.has(`${base}-${j}`)) j++; used.set(base, j); used.set(`${base}-${j}`, 0); id = `${base}-${j}`; }
        out.push({ depth: n.depth, text, id, node: n });
      } else if (n.type === "blockquote" || n.type === "list" || n.type === "listItem") walk(n.children);
    }
  };
  walk(ast.children);
  return out;
}

// ───────── Rendu ─────────
const ALERT_TITLES = { note: "Note", tip: "Astuce", important: "Important", warning: "Attention", caution: "Danger" };

/**
 * Rend un AST (ou un texte Markdown) en HTML.
 * @param {object|string} input
 * @param {object} [o]  html: "safe"|"escape"|"strip"|"allow" (défaut "safe") ; headingIds (true) ; idPrefix ; breaks (false) ;
 *                      highlight (false) ; linkTarget (null|"_blank") ; interactiveTasks (false) ; alertTitles (objet) ; unsafeUrls (false)
 */
function toHtml(input, o = {}) {
  const ast = typeof input === "string" ? parse(input) : input;
  const opts = { html: "safe", headingIds: true, idPrefix: "", breaks: false, highlight: false, linkTarget: null, interactiveTasks: false, unsafeUrls: false, ...o };
  const titles = { ...ALERT_TITLES, ...(o.alertTitles || {}) };
  const ids = new Map(headingList(ast, { idPrefix: opts.idPrefix }).map((h) => [h.node, h.id]));
  const footnoteOrder = [];
  const defs = new Map();
  const collect = (nodes) => { for (const n of nodes) { if (n.type === "footnoteDefinition") defs.set(n.identifier, n); else if (n.children && n.type !== "footnoteDefinition") collect(n.children); } };
  collect(ast.children);
  let taskIndex = 0;
  let state = newHtmlState();

  const url = (u, image) => (opts.unsafeUrls || isSafeUrl(u, { image }) ? escapeHtml(u) : "");

  function rawHtml(value, inline) {
    if (opts.html === "allow") return value;
    if (opts.html === "strip") return "";
    if (opts.html === "escape") return escapeHtml(value);
    if (inline) return sanitizeHtml(value, state);
    const st = newHtmlState();
    return sanitizeHtml(value, st) + closeHtmlState(st);
  }

  function inlines(nodes) {
    let s = "";
    for (const n of nodes) s += inline(n);
    return s;
  }

  function inlineBlock(nodes) {
    const saved = state;
    state = newHtmlState();
    const s = inlines(nodes) + closeHtmlState(state);
    state = saved;
    return s;
  }

  function inline(n) {
    switch (n.type) {
      case "text": return escapeHtml(n.value).replace(/\n/g, opts.breaks ? "<br />\n" : "\n");
      case "emphasis": return `<em>${inlines(n.children)}</em>`;
      case "strong": return `<strong>${inlines(n.children)}</strong>`;
      case "delete": return `<del>${inlines(n.children)}</del>`;
      case "inlineCode": return `<code>${escapeHtml(n.value)}</code>`;
      case "break": return "<br />\n";
      case "link": {
        const href = url(n.url, false);
        const title = n.title ? ` title="${escapeHtml(n.title)}"` : "";
        const ext = /^https?:/i.test(n.url);
        const target = opts.linkTarget && ext ? ` target="${escapeHtml(opts.linkTarget)}"` : "";
        const rel = ext ? ' rel="noopener noreferrer"' : "";
        return `<a href="${href}"${title}${target}${rel}>${inlines(n.children)}</a>`;
      }
      case "image": {
        const src = url(n.url, true);
        return `<img src="${src}" alt="${escapeHtml(n.alt)}"${n.title ? ` title="${escapeHtml(n.title)}"` : ""} loading="lazy" />`;
      }
      case "html": return rawHtml(n.value, true);
      case "footnoteReference": {
        let k = footnoteOrder.indexOf(n.identifier) + 1;
        if (!k) { footnoteOrder.push(n.identifier); k = footnoteOrder.length; }
        const id = escapeHtml(opts.idPrefix + n.identifier);
        return `<sup class="md-fnref"><a href="#fn-${id}" id="fnref-${id}">${k}</a></sup>`;
      }
      default: return "";
    }
  }

  function blocks(nodes, tight = false) {
    let s = "";
    for (const n of nodes) s += block(n, tight);
    return s;
  }

  function block(n, tight) {
    switch (n.type) {
      case "frontMatter": case "definition": case "footnoteDefinition": return "";
      case "heading": {
        const id = opts.headingIds ? ` id="${escapeHtml(ids.get(n) ?? "")}"` : "";
        return `<h${n.depth}${id}>${inlineBlock(n.children)}</h${n.depth}>\n`;
      }
      case "paragraph": return tight ? `${inlineBlock(n.children)}\n` : `<p>${inlineBlock(n.children)}</p>\n`;
      case "thematicBreak": return "<hr />\n";
      case "blockquote": {
        if (n.alert) return `<div class="md-alert md-alert-${n.alert}"><p class="md-alert-title">${escapeHtml(titles[n.alert])}</p>\n${blocks(n.children)}</div>\n`;
        return `<blockquote>\n${blocks(n.children)}</blockquote>\n`;
      }
      case "code": {
        const lang = n.lang ? ` class="language-${escapeHtml(n.lang.replace(/[^\p{L}\p{N}_+#.-]/gu, ""))}"` : "";
        const body = opts.highlight && n.lang ? highlightCode(n.value, n.lang) : escapeHtml(n.value);
        return `<pre><code${lang}>${body}${n.value === "" ? "" : "\n"}</code></pre>\n`;
      }
      case "html": return rawHtml(n.value, false) + "\n";
      case "list": {
        const tag = n.ordered ? "ol" : "ul";
        const start = n.ordered && n.start !== 1 ? ` start="${n.start}"` : "";
        const hasTask = n.children.some((it) => it.checked !== null);
        const cls = hasTask ? ' class="md-tasklist"' : "";
        return `<${tag}${start}${cls}>\n${n.children.map((it) => block(it, !n.spread)).join("")}</${tag}>\n`;
      }
      case "listItem": {
        let pre = "";
        let cls = "";
        if (n.checked !== null) {
          const idx = taskIndex++;
          pre = `<input type="checkbox"${n.checked ? " checked" : ""}${opts.interactiveTasks ? "" : " disabled"} data-task="${idx}" /> `;
          cls = ' class="md-task"';
        }
        let body = blocks(n.children, tight);
        if (tight) body = body.replace(/\n$/, "");
        if (pre) body = body.startsWith("<p>") ? `<p>${pre}${body.slice(3)}` : pre + body;
        return `<li${cls}>${body}</li>\n`;
      }
      case "table": {
        const [head, ...rows] = n.children;
        const al = (i) => (n.align[i] ? ` style="text-align:${n.align[i]}"` : "");
        const th = head.children.map((c, i) => `<th${al(i)}>${inlineBlock(c.children)}</th>`).join("");
        const body = rows.map((r) => `<tr>${r.children.map((c, i) => `<td${al(i)}>${inlineBlock(c.children)}</td>`).join("")}</tr>\n`).join("");
        return `<table>\n<thead>\n<tr>${th}</tr>\n</thead>\n${rows.length ? `<tbody>\n${body}</tbody>\n` : ""}</table>\n`;
      }
      default: return "";
    }
  }

  let html = blocks(ast.children);
  if (footnoteOrder.length) {
    let notes = "";
    for (const id of footnoteOrder) {
      const def = defs.get(id);
      if (!def) continue;
      const eid = escapeHtml(opts.idPrefix + id);
      let body = blocks(def.children);
      const back = ` <a href="#fnref-${eid}" class="md-fnback" aria-label="Retour au texte">↩</a>`;
      body = /<\/p>\n$/.test(body) ? body.replace(/<\/p>\n$/, `${back}</p>\n`) : body + `<p>${back.trim()}</p>\n`;
      notes += `<li id="fn-${eid}">\n${body}</li>\n`;
    }
    if (notes) html += `<section class="md-footnotes">\n<hr />\n<ol>\n${notes}</ol>\n</section>\n`;
  }
  return html;
}

return { isSafeUrl, newHtmlState, sanitizeHtml, closeHtmlState, headingList, toHtml };
})();

// ───── stringify.mjs ─────
const __m_stringify = (() => {
// mdLab — AST → Markdown normalisé : c'est le moteur de « mise en forme » (format) et d'écriture.
const { stringWidth } = __m_utils;
const { parse } = __m_parser;
const { stringifyYaml } = __m_frontmatter;
const DEFAULT_FORMAT = {
  bullet: "-",            // "-" | "*" | "+"
  ordered: "increment",   // "increment" (1. 2. 3.) | "one" (1. 1. 1.)
  emphasis: "*",          // "*" | "_"
  strong: "**",           // "**" | "__"
  fence: "`",             // "`" | "~"
  rule: "---",            // "---" | "***" | "___"
  wrap: 0,                // largeur de ligne des paragraphes (0 = ne pas replier)
  hardBreak: "backslash", // "backslash" | "spaces"
  tableAlign: true,       // colonnes de tableau alignées par du remplissage
  normalizeFrontMatter: false, // réécrire le front matter depuis ses données (perd les commentaires)
  finalNewline: true,
  eol: "\n",
};

const ALT_BULLET = { "-": "*", "*": "-", "+": "-" };
const listMeta = new WeakMap();

// ───────── Échappement ─────────
function escapeText(s, ctx) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const prev = s[i - 1] ?? "";
    const next = s[i + 1] ?? "";
    switch (c) {
      case "\\": out += /[!-/:-@[-`{-~]/.test(next) || next === "" || next === "\n" ? "\\\\" : "\\"; break;
      case "`": case "*": case "[": out += "\\" + c; break;
      case "_": out += /[\p{L}\p{N}]/u.test(prev) && /[\p{L}\p{N}]/u.test(next) ? "_" : "\\_"; break;
      case "~": out += next === "~" || prev === "~" ? "\\~" : "~"; break;
      case "<": out += /[A-Za-z/!?]/.test(next) ? "\\<" : "<"; break;
      case "&": out += /^&(?:#[xX]?[0-9A-Fa-f]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/.test(s.slice(i, i + 40)) ? "\\&" : "&"; break;
      case "|": out += ctx.cell ? "\\|" : "|"; break;
      case "\u00a0": out += "&nbsp;"; break;
      default: out += c;
    }
  }
  return out;
}

function escapeLineStarts(text) {
  return text.split("\n").map((l) =>
    l
      .replace(/^(#{1,6})(?=\s|$)/, "\\$1")
      .replace(/^>/, "\\>")
      .replace(/^([-+])(?=\s|$)/, "\\$1")
      .replace(/^(\d{1,9})([.)])(?=\s|$)/, "$1\\$2")
      .replace(/^(={1,}|-{1,})[ \t]*$/, "\\$1")
      .replace(/^(\s*)\|/, "$1\\|"),
  ).join("\n");
}

function codeSpan(value) {
  let longest = 0;
  for (const m of value.matchAll(/`+/g)) longest = Math.max(longest, m[0].length);
  const fence = "`".repeat(longest + 1);
  const pad = /^`|`$/.test(value) || (/^ .* $/s.test(value) && /[^ ]/.test(value)) ? " " : "";
  return fence + pad + value + pad + fence;
}

function linkDest(url) {
  if (url === "" || /[\s<>()]/.test(url)) return `<${url.replace(/[<>]/g, (c) => "\\" + c)}>`;
  return url;
}
function quoteTitle(t) {
  return ` "${t.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

// ───────── En ligne ─────────
function inline(nodes, o, ctx = {}) {
  let s = "";
  for (const n of nodes) {
    switch (n.type) {
      case "text": s += escapeText(n.value, ctx); break;
      case "emphasis": s += o.emphasis + inline(n.children, o, ctx) + o.emphasis; break;
      case "strong": s += o.strong + inline(n.children, o, ctx) + o.strong; break;
      case "delete": s += "~~" + inline(n.children, o, ctx) + "~~"; break;
      case "inlineCode": s += ctx.cell ? codeSpan(n.value).replace(/\|/g, "\\|") : codeSpan(n.value); break;
      case "break": s += o.hardBreak === "spaces" ? "  \n" : "\\\n"; break;
      case "html": s += n.value; break;
      case "footnoteReference": s += `[^${n.identifier}]`; break;
      case "link": {
        const only = n.children.length === 1 && n.children[0].type === "text" ? n.children[0].value : null;
        if (n.auto && only !== null && (only === n.url || "mailto:" + only === n.url) && !/[\s<>]/.test(n.url)) { s += `<${only}>`; break; }
        s += `[${inline(n.children, o, ctx)}](${linkDest(n.url)}${n.title ? quoteTitle(n.title) : ""})`;
        break;
      }
      case "image": s += `![${escapeText(n.alt, ctx).replace(/\]/g, "\\]")}](${linkDest(n.url)}${n.title ? quoteTitle(n.title) : ""})`; break;
      default: break;
    }
  }
  return s;
}

/** Replie un paragraphe à `width` colonnes sans couper les codes, liens ni images. */
function wrapText(text, width) {
  const lines = text.split("\n");
  return lines.map((line) => wrapLine(line, width)).join("\n");
}
function wrapLine(line, width) {
  if (stringWidth(line) <= width) return line;
  const breaks = [];
  let inCode = 0;
  let bracket = 0;
  let paren = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\") { i++; continue; }
    if (c === "`") { let k = i; while (line[k] === "`") k++; const len = k - i; inCode = inCode === 0 ? len : inCode === len ? 0 : inCode; i = k - 1; continue; }
    if (inCode) continue;
    if (c === "[") bracket++;
    else if (c === "]" && bracket > 0) { bracket--; if (line[i + 1] === "(") paren = 1; }
    else if (c === "(" && paren > 0 && line[i - 1] !== "]") paren++;
    else if (c === ")" && paren > 0) paren--;
    else if (c === "<") { const j = line.indexOf(">", i); if (j > 0) i = j; }
    else if (c === " " && line[i - 1] !== " " && line[i + 1] !== " " && bracket === 0 && paren === 0) breaks.push(i);
  }
  const out = [];
  let start = 0;
  for (let k = 0; k < breaks.length; k++) {
    const b = breaks[k];
    const nextB = breaks[k + 1] ?? line.length;
    const seg = line.slice(start, b);
    if (stringWidth(line.slice(start, nextB)) > width && seg.length > 0) {
      const rest = line.slice(b + 1);
      if (/^(?:[-+>#]|\d{1,9}[.)])(?:\s|$)/.test(rest) || /^[-+>#]/.test(rest) && /^(?:#{1,6}|>)(?:\s|$)/.test(rest)) continue;
      out.push(seg);
      start = b + 1;
    }
  }
  out.push(line.slice(start));
  return out.join("\n");
}

// ───────── Blocs ─────────
function indentLines(text, first, rest) {
  return text.split("\n").map((l, i) => (i === 0 ? first + l : l === "" ? "" : rest + l)).join("\n");
}

function renderTable(n, o) {
  const rows = n.children.map((r) => r.children.map((c) => inline(c.children, o, { cell: true }).replace(/\n/g, " ")));
  const cols = n.align.length;
  const widths = Array.from({ length: cols }, (_, i) => Math.max(3, ...rows.map((r) => stringWidth(r[i] ?? ""))));
  const pad = (txt, i) => {
    if (!o.tableAlign) return txt;
    const gap = widths[i] - stringWidth(txt);
    if (gap <= 0) return txt;
    const a = n.align[i];
    if (a === "right") return " ".repeat(gap) + txt;
    if (a === "center") return " ".repeat(Math.floor(gap / 2)) + txt + " ".repeat(Math.ceil(gap / 2));
    return txt + " ".repeat(gap);
  };
  const line = (cells) => "| " + cells.map((c, i) => pad(c, i)).join(" | ") + " |";
  const delim = n.align.map((a, i) => {
    const w = o.tableAlign ? widths[i] : 3;
    if (a === "center") return ":" + "-".repeat(Math.max(1, w - 2)) + ":";
    if (a === "left") return ":" + "-".repeat(Math.max(2, w - 1));
    if (a === "right") return "-".repeat(Math.max(2, w - 1)) + ":";
    return "-".repeat(w);
  });
  return [line(rows[0]), "| " + delim.join(" | ") + " |", ...rows.slice(1).map(line)].join("\n");
}

function renderList(n, o, prevSibling) {
  let bullet = o.bullet;
  let delimiter = ".";
  if (prevSibling && prevSibling.type === "list" && prevSibling.ordered === n.ordered) {
    const pm = listMeta.get(prevSibling) || {};
    if (!n.ordered) bullet = pm.bullet === o.bullet ? ALT_BULLET[o.bullet] : o.bullet;
    else delimiter = pm.delimiter === "." ? ")" : ".";
  }
  listMeta.set(n, { bullet, delimiter });
  const parts = n.children.map((it, idx) => {
    const marker = n.ordered ? `${o.ordered === "one" ? n.start : n.start + idx}${delimiter}` : bullet;
    const pad = " ".repeat(marker.length + 1);
    const children = it.children.slice();
    if (it.checked !== null) {
      if (children[0] && children[0].type === "paragraph") children[0] = { ...children[0], children: [{ type: "text", value: "\u0000" + (it.checked ? "x" : " ") + "\u0000" }, ...children[0].children] };
      else children.unshift({ type: "paragraph", children: [{ type: "text", value: "\u0000" + (it.checked ? "x" : " ") + "\u0000" }] });
    }
    let body = renderBlocks(children, o, n.spread ? "\n\n" : "\n");
    body = body.replace(/\\?\u0000([ x])\\?\u0000 ?/, (_, c) => `[${c}] `);
    if (body === "") return marker;
    return indentLines(body, marker + " ", pad);
  });
  return parts.join(n.spread ? "\n\n" : "\n");
}

function renderBlock(n, o, prev) {
  switch (n.type) {
    case "frontMatter": {
      const y = o.normalizeFrontMatter && n.data ? stringifyYaml(n.data) : n.raw;
      return `---\n${y}${y ? "\n" : ""}---`;
    }
    case "heading": {
      const t = inline(n.children, o).replace(/\n/g, " ").replace(/\s+#+$/, (m) => m.replace(/#/g, "\\#"));
      return t === "" ? "#".repeat(n.depth) : `${"#".repeat(n.depth)} ${t}`;
    }
    case "paragraph": {
      let t = escapeLineStarts(inline(n.children, o));
      if (o.wrap > 0) t = wrapText(t, o.wrap);
      return t;
    }
    case "thematicBreak": return o.rule;
    case "blockquote": {
      let body = renderBlocks(n.children, o, "\n\n");
      if (n.alert) body = `[!${n.alert.toUpperCase()}]` + (body ? "\n" + body : "");
      return body.split("\n").map((l) => (l === "" ? ">" : "> " + l)).join("\n") || ">";
    }
    case "code": {
      const ch = o.fence;
      let longest = 0;
      for (const m of n.value.matchAll(ch === "`" ? /`{3,}/g : /~{3,}/g)) longest = Math.max(longest, m[0].length);
      const fence = ch.repeat(Math.max(3, longest + 1));
      const info = [n.lang, n.meta].filter(Boolean).join(" ");
      const safeInfo = ch === "`" ? info.replace(/`/g, "'") : info;
      return `${fence}${safeInfo}\n${n.value}${n.value === "" ? "" : "\n"}${fence}`;
    }
    case "html": return n.value;
    case "list": return renderList(n, o, prev);
    case "table": return renderTable(n, o);
    case "definition": return `[${n.label}]: ${linkDest(n.url)}${n.title ? quoteTitle(n.title) : ""}`;
    case "footnoteDefinition": {
      const body = renderBlocks(n.children, o, "\n\n");
      return indentLines(body, `[^${n.identifier}]: `, "    ");
    }
    default: return "";
  }
}

function renderBlocks(nodes, o, sep) {
  const out = [];
  let prev = null;
  let prevDef = false;
  for (const n of nodes) {
    const s = renderBlock(n, o, prev);
    if (s === "" && n.type !== "list" && n.type !== "html") { prev = n; continue; }
    const isDef = n.type === "definition";
    out.push({ s, glue: isDef && prevDef });
    prevDef = isDef;
    prev = n;
  }
  return out.map((b, i) => (i === 0 ? b.s : (b.glue ? "\n" : sep) + b.s)).join("");
}

/**
 * Sérialise un AST en Markdown normalisé.
 * @param {object} ast
 * @param {Partial<typeof DEFAULT_FORMAT>} [options]
 */
function stringify(ast, options = {}) {
  const o = { ...DEFAULT_FORMAT, ...options };
  let text = renderBlocks(ast.children, o, "\n\n");
  if (o.finalNewline && text !== "") text += "\n";
  return o.eol === "\n" ? text : text.replace(/\n/g, o.eol);
}

/** Met en forme un texte Markdown (analyse puis réécriture normalisée). */
function format(markdown, options = {}) {
  return stringify(parse(markdown), options);
}

return { DEFAULT_FORMAT, stringify, format };
})();

// ───── tools.mjs ─────
const __m_tools = (() => {
// mdLab — outils : parcours de l'AST, titres, sommaire, liens, statistiques, tableaux/CSV, tâches, contrôle (lint).
const { MdLabError, normalizeNewlines, stringWidth } = __m_utils;
const { parse, parseInline, plainTextOf } = __m_parser;
const { headingList } = __m_html;
const { stringify } = __m_stringify;
const { splitFrontMatter } = __m_frontmatter;
const asAst = (x) => (typeof x === "string" ? parse(x) : x);

// ───────── Parcours ─────────
/** Parcourt l'AST en profondeur ; `fn(node, parent, index)` renvoie false pour ne pas descendre. */
function walk(node, fn, parent = null, index = 0) {
  if (fn(node, parent, index) === false) return;
  if (node.children) node.children.forEach((c, i) => walk(c, fn, node, i));
}

/** Tous les nœuds d'un type (ou satisfaisant un prédicat). */
function select(input, test) {
  const pred = typeof test === "function" ? test : (n) => n.type === test;
  const out = [];
  walk(asAst(input), (n) => { if (pred(n)) out.push(n); });
  return out;
}

/** Copie profonde de l'AST, nœud par nœud transformé par `fn` (renvoyer un nœud, un tableau, ou null pour supprimer). */
function transform(node, fn) {
  const recur = (n) => {
    const copy = { ...n };
    if (n.children) copy.children = n.children.flatMap((c) => { const r = recur(c); return r === null ? [] : Array.isArray(r) ? r : [r]; });
    const r = fn(copy);
    return r === undefined ? copy : r;
  };
  return recur(node);
}

// ───────── Texte brut et statistiques ─────────
function plainText(input) {
  const ast = asAst(input);
  const parts = [];
  for (const n of ast.children) {
    if (n.type === "frontMatter" || n.type === "definition") continue;
    if (n.type === "code") parts.push(n.value);
    else if (n.type === "html") continue;
    else if (n.type === "table") parts.push(n.children.map((r) => r.children.map((c) => plainTextOf(c.children)).join("\t")).join("\n"));
    else parts.push(blockText(n));
  }
  return parts.filter((p) => p !== "").join("\n\n");
}
function blockText(n) {
  if (n.type === "list") return n.children.map((it) => blockText(it)).join("\n");
  if (n.type === "listItem" || n.type === "blockquote" || n.type === "footnoteDefinition") return n.children.map(blockText).filter(Boolean).join("\n");
  if (n.type === "code") return n.value;
  if (n.type === "table") return n.children.map((r) => r.children.map((c) => plainTextOf(c.children)).join("\t")).join("\n");
  if (n.children) return plainTextOf(n.children);
  return "";
}

/** Premiers mots du texte (sans mise en forme). */
function excerpt(input, maxChars = 160) {
  const t = plainText(input).replace(/\s+/g, " ").trim();
  if (t.length <= maxChars) return t;
  const cut = t.slice(0, maxChars);
  return cut.replace(/\s+\S*$/, "") + "…";
}

/** Mots, caractères, lignes, temps de lecture (200 mots/min), nombre de titres, liens, images, blocs de code, tâches. */
function stats(input, { wordsPerMinute = 200 } = {}) {
  const text = typeof input === "string" ? input : null;
  const ast = asAst(input);
  const body = plainText(ast);
  const words = (body.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
  const tasks = select(ast, "listItem").filter((i) => i.checked !== null);
  return {
    words,
    characters: body.length,
    lines: text !== null ? normalizeNewlines(text).split("\n").length : undefined,
    readingMinutes: Math.max(1, Math.round(words / wordsPerMinute)),
    headings: select(ast, "heading").length,
    paragraphs: select(ast, "paragraph").length,
    links: select(ast, "link").length,
    images: select(ast, "image").length,
    codeBlocks: select(ast, "code").length,
    tables: select(ast, "table").length,
    tasks: tasks.length,
    tasksDone: tasks.filter((t) => t.checked).length,
  };
}

// ───────── Titres et sommaire ─────────
/** @returns {Array<{depth:number,text:string,id:string}>} */
function headings(input, opts) {
  return headingList(asAst(input), opts).map(({ depth, text, id }) => ({ depth, text, id }));
}

function tocTree(items, { min, max }) {
  const root = { children: [] };
  const stack = [{ depth: min - 1, node: root }];
  for (const h of items) {
    if (h.depth < min || h.depth > max) continue;
    while (stack.length > 1 && stack[stack.length - 1].depth >= h.depth) stack.pop();
    const entry = { h, children: [] };
    stack[stack.length - 1].node.children.push(entry);
    stack.push({ depth: h.depth, node: entry });
  }
  return root.children;
}

/** Nœud « list » (AST) du sommaire. */
function tocNode(input, { min = 1, max = 3, ordered = false, links = true, idPrefix = "" } = {}) {
  const items = headings(input, { idPrefix });
  const build = (entries) => ({
    type: "list", ordered, start: ordered ? 1 : null, spread: false, ...(ordered ? { delimiter: "." } : { bullet: "-" }),
    children: entries.map((e) => {
      const label = parseInline(e.h.text.replace(/([\\`*_[\]<])/g, "\\$1"));
      const para = { type: "paragraph", children: links ? [{ type: "link", url: "#" + e.h.id, title: null, children: label }] : label };
      return { type: "listItem", checked: null, spread: false, children: e.children.length ? [para, build(e.children)] : [para] };
    }),
  });
  const tree = tocTree(items, { min, max });
  return tree.length ? build(tree) : null;
}

/** Sommaire en Markdown. */
function toc(input, opts = {}) {
  const node = tocNode(input, opts);
  return node ? stringify({ type: "root", children: [node] }, { bullet: "-" }) : "";
}

/** Insère/met à jour le sommaire entre `<!-- toc -->` et `<!-- /toc -->` (créé après le marqueur d'ouverture si besoin). */
function insertToc(markdown, opts = {}) {
  const src = normalizeNewlines(markdown);
  const open = /<!--\s*toc\s*-->/i.exec(src);
  if (!open) return src;
  const close = /<!--\s*\/toc\s*-->/i.exec(src.slice(open.index + open[0].length));
  const afterOpen = open.index + open[0].length;
  const end = close ? afterOpen + close.index : afterOpen;
  const tail = close ? src.slice(end + close[0].length) : src.slice(afterOpen);
  const without = src.slice(0, open.index) + src.slice(end + (close ? close[0].length : 0));
  const list = toc(without, opts).trimEnd();
  return `${src.slice(0, afterOpen)}\n\n${list}${list ? "\n\n" : ""}<!-- /toc -->${tail}`;
}

/** Décale tous les titres de `delta` niveaux (bornés à 1–6). */
function shiftHeadings(input, delta) {
  return transform(asAst(input), (n) => { if (n.type === "heading") n.depth = Math.min(6, Math.max(1, n.depth + delta)); });
}

// ───────── Liens, images, code, tâches ─────────
function links(input) {
  return select(input, "link").map((l) => ({ url: l.url, text: plainTextOf(l.children), title: l.title }));
}
function images(input) {
  return select(input, "image").map((i) => ({ url: i.url, alt: i.alt, title: i.title }));
}
function codeBlocks(input) {
  return select(input, "code").map((c) => ({ lang: c.lang, meta: c.meta, code: c.value }));
}
function tasks(input) {
  return select(input, "listItem").filter((i) => i.checked !== null).map((i) => ({ done: i.checked, text: plainTextOf(i.children.filter((c) => c.type === "paragraph").flatMap((p) => p.children)) }));
}

/** Coche/décoche (ou force `checked`) la n-ième tâche (0-based) du texte source ; renvoie le nouveau texte. */
function toggleTask(markdown, index, checked) {
  const lines = normalizeNewlines(markdown).split("\n");
  let fence = null;
  let k = 0;
  const re = /^((?:[ \t]*>)*[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+)\[([ xX])\]((?:[ \t]|$))/;
  for (let i = 0; i < lines.length; i++) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(lines[i].replace(/^(?:[ \t]*>)+/, ""));
    if (f) {
      if (!fence) fence = f[1];
      else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;
    const m = re.exec(lines[i]);
    if (!m) continue;
    if (k++ === index) {
      const now = checked === undefined ? m[2] === " " : !!checked;
      lines[i] = m[1] + (now ? "[x]" : "[ ]") + m[3] + lines[i].slice(m[0].length);
      return lines.join("\n");
    }
  }
  throw new MdLabError(`Tâche n° ${index} introuvable.`, "NO_TASK");
}

// ───────── Tableaux et CSV ─────────
/** Lit un tableau Markdown : { headers, rows, align }. */
function parseTable(markdown) {
  const t = select(markdown, "table")[0];
  if (!t) throw new MdLabError("Aucun tableau trouvé.", "NO_TABLE");
  const cells = t.children.map((r) => r.children.map((c) => plainTextOf(c.children)));
  return { headers: cells[0], rows: cells.slice(1), align: t.align.slice() };
}

const cellNode = (text) => ({ type: "tableCell", children: parseInline(String(text ?? "")) });
const literalCell = (text) => ({ type: "tableCell", children: String(text ?? "") === "" ? [] : [{ type: "text", value: String(text) }] });

/** Construit un tableau Markdown. `raw: true` = les cellules sont du Markdown ; sinon texte littéral (échappé). */
function tableToMarkdown(headers, rows, { align = [], raw = false, ...fmt } = {}) {
  const mk = raw ? cellNode : literalCell;
  const node = {
    type: "table",
    align: headers.map((_, i) => ({ left: "left", right: "right", center: "center" }[align[i]] ?? null)),
    children: [headers, ...rows].map((r) => ({ type: "tableRow", children: headers.map((_, i) => mk(r[i])) })),
  };
  return stringify({ type: "root", children: [node] }, fmt).trimEnd();
}

/** CSV (RFC 4180, séparateur `,` `;` ou tabulation détecté) → lignes de cellules. */
function parseCsv(text, delimiter) {
  const src = normalizeNewlines(text);
  const first = src.split("\n")[0] || "";
  const d = delimiter || ([";", "\t", ","].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0]);
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === "") q = true;
    else if (c === d) { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

function csvToMarkdownTable(csv, opts = {}) {
  const rows = parseCsv(csv, opts.delimiter);
  if (!rows.length) throw new MdLabError("CSV vide.", "EMPTY");
  return tableToMarkdown(rows[0], rows.slice(1), opts);
}

function tableToCsv(markdown, delimiter = ",") {
  const { headers, rows } = parseTable(markdown);
  const esc = (v) => (new RegExp(`["\\n${delimiter === "\t" ? "\\t" : delimiter}]`).test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [headers, ...rows].map((r) => r.map(esc).join(delimiter)).join("\n") + "\n";
}

// ───────── Contrôle (lint) ─────────
/**
 * Contrôle de qualité. Chaque problème : { rule, line?, message, severity }.
 * Règles : heading-increment, single-h1, duplicate-heading, empty-link, missing-alt, trailing-spaces, tabs, long-line,
 *          bare-url, no-final-newline, empty-heading.
 */
function lint(markdown, { maxLineLength = 0 } = {}) {
  const src = normalizeNewlines(markdown);
  const issues = [];
  const add = (rule, message, line, severity = "warning") => issues.push({ rule, message, line, severity });
  const lines = src.split("\n");
  let fence = null;
  lines.forEach((l, i) => {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(l);
    if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null; return; }
    if (fence) return;
    if (/[ \t]+$/.test(l) && !/ {2}$/.test(l)) add("trailing-spaces", "Espaces en fin de ligne.", i + 1, "info");
    if (/\t/.test(l)) add("tabs", "Tabulation (préférer des espaces).", i + 1, "info");
    if (maxLineLength > 0 && stringWidth(l) > maxLineLength && !/^\s*(?:\||\[.*\]:)/.test(l) && !/https?:\/\//.test(l)) add("long-line", `Ligne de ${stringWidth(l)} colonnes (max ${maxLineLength}).`, i + 1, "info");
  });
  if (src !== "" && !src.endsWith("\n")) add("no-final-newline", "Pas de saut de ligne final.", lines.length, "info");
  const ast = parse(src);
  const hs = headingList(ast);
  let prev = 0;
  const seen = new Map();
  let h1 = 0;
  for (const h of hs) {
    if (h.depth === 1) h1++;
    if (prev && h.depth > prev + 1) add("heading-increment", `Niveau de titre sauté (h${prev} → h${h.depth}) : « ${h.text} ».`, undefined);
    if (h.text.trim() === "") add("empty-heading", "Titre vide.", undefined);
    const key = h.text.trim().toLowerCase();
    if (key) { if (seen.has(key)) add("duplicate-heading", `Titre en double : « ${h.text} ».`, undefined, "info"); seen.set(key, true); }
    prev = h.depth;
  }
  if (h1 > 1) add("single-h1", `${h1} titres de niveau 1 (un seul recommandé).`, undefined);
  walk(ast, (n) => {
    if (n.type === "link" && !n.auto && (n.url.trim() === "" || n.url === "#")) add("empty-link", `Lien sans destination : « ${plainTextOf(n.children)} ».`, undefined, "error");
    if (n.type === "image" && n.alt.trim() === "") add("missing-alt", `Image sans texte alternatif : ${n.url}.`, undefined);
    if (n.type === "text" && /(?:^|\s)https?:\/\/\S+/.test(n.value)) add("bare-url", "Adresse brute (préférer un lien ou <adresse>).", undefined, "info");
  });
  return issues;
}

/** Résumé d'un document : front matter, titre (front matter ou premier h1), extrait, statistiques, titres. */
function describe(markdown) {
  const fm = splitFrontMatter(markdown);
  const ast = parse(markdown);
  const hs = headings(ast);
  const title = (fm.data && typeof fm.data.title === "string" && fm.data.title) || (hs.find((h) => h.depth === 1) || hs[0] || {}).text || null;
  return { title, frontMatter: fm.data, excerpt: excerpt(ast), stats: stats(markdown), headings: hs };
}


return { walk, select, transform, plainText, excerpt, stats, headings, tocNode, toc, insertToc, shiftHeadings, links, images, codeBlocks, tasks, toggleTask, parseTable, tableToMarkdown, parseCsv, csvToMarkdownTable, tableToCsv, lint, describe };
})();

// ───── builder.mjs ─────
const __m_builder = (() => {
// mdLab — génération de Markdown : générateur fluide (MdBuilder), spécification JSON (generate) et aides en ligne.
const { MdLabError } = __m_utils;
const { parse, parseInline } = __m_parser;
const { stringify } = __m_stringify;
const { tocNode } = __m_tools;
const { toHtml } = __m_html;
const { stringifyFrontMatter } = __m_frontmatter;
// ───────── Aides en ligne (renvoient du Markdown) ─────────
/** Échappe un texte pour qu'il soit lu tel quel (sans mise en forme). */
function escapeMarkdown(text) {
  const n = { type: "paragraph", children: [{ type: "text", value: String(text) }] };
  return stringify({ type: "root", children: [n] }, { finalNewline: false });
}
const bold = (t) => `**${t}**`;
const italic = (t) => `*${t}*`;
const strike = (t) => `~~${t}~~`;
function code(t) {
  return stringify({ type: "root", children: [{ type: "paragraph", children: [{ type: "inlineCode", value: String(t) }] }] }, { finalNewline: false });
}
function link(text, url, title) {
  return stringify({ type: "root", children: [{ type: "paragraph", children: [{ type: "link", url: String(url), title: title ?? null, children: parseInline(String(text)) }] }] }, { finalNewline: false });
}
function image(alt, url, title) {
  return stringify({ type: "root", children: [{ type: "paragraph", children: [{ type: "image", url: String(url), alt: String(alt), title: title ?? null }] }] }, { finalNewline: false });
}

// ───────── Fabrique de nœuds ─────────
const P = (md) => ({ type: "paragraph", children: parseInline(String(md)) });
const T = (txt) => ({ type: "paragraph", children: [{ type: "text", value: String(txt) }] });

function listNode(items, { ordered = false, start = 1, tasks = false } = {}) {
  return {
    type: "list", ordered, start: ordered ? start : null, spread: false, ...(ordered ? { delimiter: "." } : { bullet: "-" }),
    children: items.map((it) => {
      let text = it, kids = [], checked = null;
      if (it && typeof it === "object" && !Array.isArray(it)) {
        text = it.text ?? "";
        if (it.done !== undefined) checked = !!it.done;
        if (it.items) kids = [listNode(it.items, { ordered: !!it.ordered, tasks })];
        if (it.children) kids = it.children.map(specBlock);
      } else if (tasks) {
        const m = /^\[([ xX])\]\s*(.*)$/s.exec(String(it));
        checked = m ? m[1] !== " " : false;
        text = m ? m[2] : it;
      }
      return { type: "listItem", checked, spread: false, children: [P(text), ...kids] };
    }),
  };
}

function tableNode(headers, rows, align = [], raw = false) {
  const mk = (v) => ({ type: "tableCell", children: raw ? parseInline(String(v ?? "")) : String(v ?? "") === "" ? [] : [{ type: "text", value: String(v) }] });
  return {
    type: "table",
    align: headers.map((_, i) => ({ left: "left", right: "right", center: "center" }[align[i]] ?? null)),
    children: [headers, ...rows].map((r) => ({ type: "tableRow", children: headers.map((_, i) => mk(r[i])) })),
  };
}

// ───────── Générateur fluide ─────────
class MdBuilder {
  constructor() {
    this.fm = null;
    this.blocks = [];
  }

  /** Front matter YAML. */
  frontMatter(data) { this.fm = data && Object.keys(data).length ? { ...data } : null; return this; }
  heading(level, text) {
    if (!(level >= 1 && level <= 6)) throw new MdLabError("Niveau de titre : 1 à 6.", "BAD_ARG");
    this.blocks.push({ type: "heading", depth: level, children: parseInline(String(text)) });
    return this;
  }
  h1(t) { return this.heading(1, t); }
  h2(t) { return this.heading(2, t); }
  h3(t) { return this.heading(3, t); }
  h4(t) { return this.heading(4, t); }
  /** Paragraphe : le texte est du Markdown (**gras**, [liens](…), `code`…). */
  p(markdown) { this.blocks.push(P(markdown)); return this; }
  /** Paragraphe littéral : aucun caractère n'est interprété. */
  text(literal) { this.blocks.push(T(literal)); return this; }
  quote(markdown) { this.blocks.push({ type: "blockquote", children: String(markdown).split(/\n{2,}/).map(P) }); return this; }
  /** Alerte GitHub : kind = note | tip | important | warning | caution. */
  alert(kind, markdown) {
    const k = String(kind).toLowerCase();
    if (!["note", "tip", "important", "warning", "caution"].includes(k)) throw new MdLabError(`Alerte inconnue : ${kind}`, "BAD_ARG");
    this.blocks.push({ type: "blockquote", alert: k, children: String(markdown).split(/\n{2,}/).map(P) });
    return this;
  }
  ul(items) { this.blocks.push(listNode(items)); return this; }
  ol(items, start = 1) { this.blocks.push(listNode(items, { ordered: true, start })); return this; }
  /** Liste de tâches : chaînes « [x] texte » ou objets { text, done }. */
  tasks(items) { this.blocks.push(listNode(items, { tasks: true })); return this; }
  table(headers, rows, opts = {}) {
    if (!Array.isArray(headers) || !headers.length) throw new MdLabError("Un tableau a besoin d'en-têtes.", "BAD_ARG");
    this.blocks.push(tableNode(headers, rows || [], opts.align, opts.raw));
    return this;
  }
  /** Tableau depuis une liste d'objets : colonnes = clés (ou `columns`). */
  tableFromObjects(list, columns) {
    const cols = columns || [...new Set(list.flatMap((o) => Object.keys(o)))];
    return this.table(cols, list.map((o) => cols.map((c) => o[c] ?? "")));
  }
  code(lang, source, meta) { this.blocks.push({ type: "code", lang: lang || null, meta: meta || null, value: String(source ?? "").replace(/\n$/, "") }); return this; }
  hr() { this.blocks.push({ type: "thematicBreak" }); return this; }
  image(alt, url, title) { this.blocks.push({ type: "paragraph", children: [{ type: "image", url: String(url), alt: String(alt), title: title ?? null }] }); return this; }
  html(raw) { this.blocks.push({ type: "html", value: String(raw) }); return this; }
  /** Insère du Markdown existant tel quel (analysé puis ajouté). */
  raw(markdown) { this.blocks.push(...parse(markdown, { frontMatter: false }).children); return this; }
  footnote(id, markdown) { this.blocks.push({ type: "footnoteDefinition", identifier: String(id), children: [P(markdown)] }); return this; }
  definition(label, url, title) { this.blocks.push({ type: "definition", identifier: String(label).toLowerCase(), label: String(label), url: String(url), title: title ?? null }); return this; }
  /** Sommaire automatique des titres du document (remplacé à la génération). */
  toc(opts = {}) { this.blocks.push({ type: "toc", opts }); return this; }

  /** AST final (sommaire résolu). */
  toAst() {
    const root = { type: "root", children: [] };
    if (this.fm) root.children.push({ type: "frontMatter", raw: stringifyFrontMatter(this.fm).replace(/^---\n/, "").replace(/\n?---\n$/, ""), data: this.fm, error: null });
    const body = this.blocks.filter((b) => b.type !== "toc");
    for (const b of this.blocks) {
      if (b.type === "toc") {
        const node = tocNode({ type: "root", children: body }, b.opts);
        if (node) root.children.push(node);
      } else root.children.push(b);
    }
    return root;
  }
  toString(options) { return stringify(this.toAst(), options); }
  toHtml(options) { return toHtml(this.toAst(), options); }
}

/** Nouveau générateur : `md().h1("Titre").p("Texte").toString()`. */
function md() { return new MdBuilder(); }

// ───────── Spécification JSON ─────────
function specBlock(b) {
  if (typeof b === "string") return P(b);
  const t = String(b.type || "").toLowerCase();
  switch (t) {
    case "heading": case "titre": return { type: "heading", depth: b.level ?? b.depth ?? 1, children: parseInline(String(b.text ?? "")) };
    case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": return { type: "heading", depth: Number(t[1]), children: parseInline(String(b.text ?? "")) };
    case "paragraph": case "p": case "texte": return P(b.text ?? "");
    case "literal": return T(b.text ?? "");
    case "quote": case "citation": return { type: "blockquote", children: String(b.text ?? "").split(/\n{2,}/).map(P) };
    case "alert": return { type: "blockquote", alert: String(b.kind || "note").toLowerCase(), children: String(b.text ?? "").split(/\n{2,}/).map(P) };
    case "list": case "liste": return listNode(b.items || [], { ordered: !!b.ordered, start: b.start ?? 1 });
    case "ul": return listNode(b.items || []);
    case "ol": return listNode(b.items || [], { ordered: true, start: b.start ?? 1 });
    case "tasks": case "taches": return listNode(b.items || [], { tasks: true });
    case "table": case "tableau": return tableNode(b.headers || b.entetes || [], b.rows || b.lignes || [], b.align || [], !!b.raw);
    case "code": return { type: "code", lang: b.lang || null, meta: b.meta || null, value: String(b.text ?? b.code ?? "").replace(/\n$/, "") };
    case "hr": case "rule": case "ligne": return { type: "thematicBreak" };
    case "image": return { type: "paragraph", children: [{ type: "image", url: String(b.url), alt: String(b.alt ?? ""), title: b.title ?? null }] };
    case "html": return { type: "html", value: String(b.value ?? b.html ?? "") };
    case "toc": case "sommaire": return { type: "toc", opts: b };
    case "raw": case "markdown": return { type: "raw", value: String(b.text ?? b.markdown ?? "") };
    default: throw new MdLabError(`Type de bloc inconnu : « ${b.type} ».`, "BAD_SPEC");
  }
}

/**
 * Génère du Markdown depuis une spécification JSON :
 * `{ frontMatter?, content: [ {type:"heading", level:1, text}, {type:"paragraph", text}, {type:"list", items, ordered},
 *   {type:"tasks", items}, {type:"table", headers, rows, align}, {type:"code", lang, text}, {type:"quote"}, {type:"alert", kind},
 *   {type:"image", url, alt}, {type:"hr"}, {type:"toc"}, {type:"raw", text} ] }` (une simple chaîne = paragraphe).
 */
function generate(spec, options) {
  const b = new MdBuilder();
  if (spec.frontMatter) b.frontMatter(spec.frontMatter);
  for (const block of spec.content || []) {
    const node = specBlock(block);
    if (node.type === "raw") b.raw(node.value);
    else b.blocks.push(node);
  }
  return b.toString(options);
}

return { escapeMarkdown, bold, italic, strike, code, link, image, MdBuilder, md, generate };
})();

// ───── css.mjs ─────
const __m_css = (() => {
// mdLab — feuille de style par défaut (clair/sombre) et page HTML autonome.
const { escapeHtml } = __m_utils;
const { parse } = __m_parser;
const { toHtml, headingList } = __m_html;
/** Styles du rendu : à appliquer sur un conteneur de classe `md-body`. Variables CSS surchargeables (--md-*). */
const DEFAULT_CSS = `
.md-body{--md-fg:#1f2328;--md-bg:#fff;--md-muted:#656d76;--md-border:#d0d7de;--md-link:#0969da;--md-code-bg:#f6f8fa;--md-quote:#57606a;
--md-accent:#0969da;--md-mark:#fff3a3;--md-tok-k:#cf222e;--md-tok-s:#0a3069;--md-tok-c:#6e7781;--md-tok-n:#0550ae;--md-tok-t:#116329;--md-tok-a:#953800;
color:var(--md-fg);background:var(--md-bg);font:16px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;word-wrap:break-word;overflow-wrap:anywhere}
@media (prefers-color-scheme:dark){.md-body:not([data-theme="light"]){--md-fg:#e6edf3;--md-bg:#0d1117;--md-muted:#8b949e;--md-border:#30363d;--md-link:#58a6ff;--md-code-bg:#161b22;--md-quote:#9da7b3;--md-accent:#58a6ff;--md-mark:#5a4a00;--md-tok-k:#ff7b72;--md-tok-s:#a5d6ff;--md-tok-c:#8b949e;--md-tok-n:#79c0ff;--md-tok-t:#7ee787;--md-tok-a:#ffa657}}
.md-body[data-theme="dark"]{--md-fg:#e6edf3;--md-bg:#0d1117;--md-muted:#8b949e;--md-border:#30363d;--md-link:#58a6ff;--md-code-bg:#161b22;--md-quote:#9da7b3;--md-accent:#58a6ff;--md-mark:#5a4a00;--md-tok-k:#ff7b72;--md-tok-s:#a5d6ff;--md-tok-c:#8b949e;--md-tok-n:#79c0ff;--md-tok-t:#7ee787;--md-tok-a:#ffa657}
.md-body>:first-child{margin-top:0}.md-body>:last-child{margin-bottom:0}
.md-body h1,.md-body h2,.md-body h3,.md-body h4,.md-body h5,.md-body h6{margin:1.6em 0 .6em;line-height:1.25;font-weight:650;scroll-margin-top:1rem}
.md-body h1{font-size:2em;padding-bottom:.3em;border-bottom:1px solid var(--md-border)}
.md-body h2{font-size:1.5em;padding-bottom:.3em;border-bottom:1px solid var(--md-border)}
.md-body h3{font-size:1.25em}.md-body h4{font-size:1em}.md-body h5{font-size:.9em}.md-body h6{font-size:.85em;color:var(--md-muted)}
.md-body p,.md-body ul,.md-body ol,.md-body pre,.md-body table,.md-body blockquote,.md-body .md-alert{margin:0 0 1em}
.md-body a{color:var(--md-link);text-decoration:none}.md-body a:hover{text-decoration:underline}
.md-body ul,.md-body ol{padding-left:2em}.md-body li+li{margin-top:.25em}
.md-body ul.md-tasklist{list-style:none;padding-left:1.4em}.md-body li.md-task input{margin:0 .5em .15em -1.4em;vertical-align:middle}
.md-body blockquote{padding:0 1em;color:var(--md-quote);border-left:.25em solid var(--md-border)}
.md-body hr{height:.2em;border:0;background:var(--md-border);margin:1.5em 0}
.md-body code{font:.875em ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;background:var(--md-code-bg);padding:.15em .4em;border-radius:6px}
.md-body pre{background:var(--md-code-bg);padding:1em;border-radius:8px;overflow:auto;line-height:1.45}
.md-body pre code{background:none;padding:0;font-size:.85em;white-space:pre}
.md-body table{border-collapse:collapse;display:block;max-width:100%;overflow:auto}
.md-body th,.md-body td{border:1px solid var(--md-border);padding:.4em .8em}.md-body th{background:var(--md-code-bg);font-weight:600}
.md-body tr:nth-child(even) td{background:color-mix(in srgb,var(--md-code-bg) 55%,transparent)}
.md-body img{max-width:100%;height:auto}
.md-body mark,.md-body mark.md-hit{background:var(--md-mark);color:inherit;border-radius:2px}
.md-body .md-alert{padding:.6em 1em;border-left:.25em solid var(--md-accent);border-radius:0 6px 6px 0;background:color-mix(in srgb,var(--md-accent) 9%,transparent)}
.md-body .md-alert>:last-child{margin-bottom:0}.md-body .md-alert-title{font-weight:650;margin:0 0 .3em;color:var(--md-accent)}
.md-body .md-alert-tip{--md-accent:#1a7f37}.md-body .md-alert-important{--md-accent:#8250df}.md-body .md-alert-warning{--md-accent:#9a6700}.md-body .md-alert-caution{--md-accent:#cf222e}
.md-body .md-footnotes{font-size:.9em;color:var(--md-muted)}.md-body .md-footnotes hr{margin:2em 0 1em}.md-body .md-fnref{font-size:.75em}
.md-body .md-tok-k{color:var(--md-tok-k)}.md-body .md-tok-s{color:var(--md-tok-s)}.md-body .md-tok-c{color:var(--md-tok-c);font-style:italic}
.md-body .md-tok-n{color:var(--md-tok-n)}.md-body .md-tok-t{color:var(--md-tok-t)}.md-body .md-tok-a{color:var(--md-tok-a)}
.md-body .md-tok-add{color:#1a7f37;background:rgba(46,160,67,.15)}.md-body .md-tok-del{color:#cf222e;background:rgba(248,81,73,.15)}
`.trim();

/**
 * Page HTML autonome (CSS incluse, clair/sombre automatique). Le titre vient de `options.title`, du front matter ou du premier titre.
 * @param {string|object} input Markdown ou AST
 * @param {object} [o] title, lang ("fr"), css (CSS supplémentaire), maxWidth ("46rem"), + options de toHtml
 */
function htmlDocument(input, o = {}) {
  const ast = typeof input === "string" ? parse(input) : input;
  const fm = ast.children[0] && ast.children[0].type === "frontMatter" ? ast.children[0].data : null;
  const h1 = headingList(ast).find((h) => h.depth === 1);
  const title = o.title || (fm && typeof fm.title === "string" && fm.title) || (h1 && h1.text) || "Document";
  const { title: _ignored, lang, css, maxWidth, ...renderOpts } = o;
  const body = toHtml(ast, { highlight: true, ...renderOpts });
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang || (fm && fm.lang) || "fr")}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="mdLab" />
<title>${escapeHtml(title)}</title>
<style>
body{margin:0;background:#fff}@media (prefers-color-scheme:dark){body{background:#0d1117}}
.md-page{box-sizing:border-box;max-width:${escapeHtml(maxWidth || "46rem")};margin:0 auto;padding:2rem 1.25rem 4rem}
${DEFAULT_CSS}
@media print{.md-page{max-width:none;padding:0}.md-body pre{white-space:pre-wrap}}
${css || ""}
</style>
</head>
<body>
<main class="md-page md-body">
${body}</main>
</body>
</html>
`;
}


return { DEFAULT_CSS, htmlDocument };
})();

// ───── session.mjs ─────
const __m_session = (() => {
// mdLab — session à état : un document Markdown construit par actions nommées (fr/en), à la manière de PdfSession.
// Prévue pour une commande native `md <action> …` de BERKIOS CODE (non branchée ici : voir docs/mdlab.md).
const { MdLabError } = __m_utils;
const { MdBuilder } = __m_builder;
const { format } = __m_stringify;
const { parse } = __m_parser;
const { toHtml } = __m_html;
const { htmlDocument } = __m_css;
const { stats, toggleTask, toc: makeToc, lint } = __m_tools;
const { splitFrontMatter } = __m_frontmatter;
const splitList = (v) => String(v ?? "").split(/;|\n/).map((s) => s.trim()).filter((s) => s !== "");
const splitTable = (v) => String(v ?? "").split(/\||\n/).filter((r) => r.trim() !== "").map((r) => r.split(";").map((c) => c.trim()));
const truthy = (v) => /^(1|oui|vrai|true|yes|o|y)$/i.test(String(v ?? "").trim());

/** Noms d'actions (français → anglais). */
const MD_ACTIONS = {
  nouveau: "new", titre: "title", section: "section", "sous-section": "subsection", texte: "text", citation: "quote", alerte: "alert",
  puces: "bullets", numerotee: "numbered", taches: "tasks", tableau: "table", code: "code", image: "image", ligne: "rule", sommaire: "toc",
  "front-matter": "frontmatter", html: "html", brut: "raw", note: "footnote",
  generer: "generate", formater: "format", apercu: "preview", page: "page", statistiques: "stats", controler: "lint", cocher: "toggle",
};
const ALIAS = {};
for (const [fr, en] of Object.entries(MD_ACTIONS)) { ALIAS[fr] = fr; ALIAS[en] = fr; }

class MdSession {
  constructor() { this.reset(); }

  reset(title) {
    this.builder = new MdBuilder();
    this.title = title || "";
    if (title) this.builder.h1(title);
    return this;
  }

  /** Exécute une action. Renvoie du texte pour les actions qui produisent une valeur (generer, apercu, statistiques…). */
  run(action, ...args) {
    const a = ALIAS[String(action).toLowerCase()];
    if (!a) throw new MdLabError(`Action inconnue : « ${action} ».`, "BAD_ACTION");
    const b = this.builder;
    switch (a) {
      case "nouveau": this.reset(args[0]); return "";
      case "titre": b.h1(args[0] ?? ""); return "";
      case "section": b.h2(args[0] ?? ""); return "";
      case "sous-section": b.h3(args[0] ?? ""); return "";
      case "texte": args[1] !== undefined && truthy(args[1]) ? b.text(args[0] ?? "") : b.p(args[0] ?? ""); return "";
      case "citation": b.quote(args[0] ?? ""); return "";
      case "alerte": b.alert(args[0] || "note", args[1] ?? ""); return "";
      case "puces": b.ul(splitList(args[0])); return "";
      case "numerotee": b.ol(splitList(args[0]), Number(args[1]) || 1); return "";
      case "taches": b.tasks(splitList(args[0])); return "";
      case "tableau": {
        const rows = splitTable(args[0]);
        if (!rows.length) throw new MdLabError("Tableau vide.", "BAD_ARG");
        b.table(rows[0], rows.slice(1), { align: splitList(args[1]).map((x) => ({ g: "left", gauche: "left", left: "left", d: "right", droite: "right", right: "right", c: "center", centre: "center", center: "center" }[x.toLowerCase()])) });
        return "";
      }
      case "code": b.code(args[1] || "", String(args[0] ?? "").replace(/\\n/g, "\n")); return "";
      case "image": b.image(args[1] ?? "", args[0] ?? "", args[2]); return "";
      case "ligne": b.hr(); return "";
      case "sommaire": b.toc({ min: Number(args[0]) || 1, max: Number(args[1]) || 3 }); return "";
      case "front-matter": {
        let data;
        try { data = typeof args[0] === "string" ? JSON.parse(args[0]) : args[0]; } catch { throw new MdLabError("Front matter : JSON attendu (ex. {\"title\":\"Mon titre\"}).", "BAD_ARG"); }
        b.frontMatter(data);
        return "";
      }
      case "html": b.html(args[0] ?? ""); return "";
      case "brut": b.raw(args[0] ?? ""); return "";
      case "note": b.footnote(args[0] ?? "1", args[1] ?? ""); return "";
      case "generer": return b.toString();
      case "apercu": return b.toHtml({ highlight: true });
      case "page": return htmlDocument(b.toAst(), { title: args[0] || this.title || undefined });
      case "formater": return format(String(args[0] ?? ""));
      case "statistiques": return JSON.stringify(stats(String(args[0] ?? b.toString())));
      case "controler": return lint(String(args[0] ?? b.toString())).map((i) => `${i.line ? "l." + i.line + " " : ""}${i.message}`).join("\n");
      case "cocher": return toggleTask(String(args[0] ?? ""), Number(args[1]) || 0);
      default: throw new MdLabError(`Action non gérée : ${a}`, "BAD_ACTION");
    }
  }

  /** Raccourcis. */
  toString() { return this.builder.toString(); }
  toHtml(o) { return this.builder.toHtml(o); }
  toc(o) { return makeToc(this.builder.toAst(), o); }
}

/** Convertit du Markdown en HTML (raccourci : analyse + rendu). */
function markdownToHtml(markdown, options) {
  return toHtml(parse(markdown), options);
}

/** Lit un document : { text, ast, frontMatter, body }. */
function readDocument(markdown) {
  const fm = splitFrontMatter(markdown);
  return { text: String(markdown), ast: parse(markdown), frontMatter: fm.data, body: fm.body };
}

return { MD_ACTIONS, MdSession, markdownToHtml, readDocument };
})();

// ───── browser.mjs ─────
const __m_browser = (() => {
// mdLab — aides navigateur : lecture de fichiers (File API), enregistrement, impression, ouverture. Sans effet hors navigateur.
const { MdLabError, decodeText, encodeText } = __m_utils;
/** Lit un `File`/`Blob` en texte (détection BOM / UTF-8 / windows-1252). */
async function readFileAsText(file) {
  if (!file || typeof file.arrayBuffer !== "function") throw new MdLabError("Fichier attendu (File ou Blob).", "BAD_INPUT");
  const { text, encoding, bom } = decodeText(new Uint8Array(await file.arrayBuffer()));
  return { text, encoding, bom, name: file.name || "", size: file.size, lastModified: file.lastModified };
}

/** Nom de fichier sûr (`.md` ajouté si absent). */
function mdFileName(name, ext = ".md") {
  const base = String(name || "document").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim() || "document";
  return /\.[A-Za-z0-9]{1,8}$/.test(base) ? base : base + ext;
}

function needDom() {
  if (typeof document === "undefined") throw new MdLabError("Cette fonction nécessite un navigateur.", "NO_DOM");
}

/** Télécharge un texte comme fichier. */
function downloadText(text, filename = "document.md", mime = "text/markdown;charset=utf-8", { bom = false } = {}) {
  needDom();
  const blob = new Blob([encodeText(text, { bom })], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = mdFileName(filename, mime.startsWith("text/html") ? ".html" : ".md");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const downloadMarkdown = (text, filename) => downloadText(text, filename || "document.md");
const downloadHtml = (html, filename) => downloadText(html, filename || "document.html", "text/html;charset=utf-8");

/** Ouvre une page HTML dans un nouvel onglet. */
function openHtml(html) {
  needDom();
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const w = window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

/** Imprime une page HTML complète via un cadre invisible. */
function printHtml(html) {
  needDom();
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => {
    try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 2000); }
  };
}

/** Copie un texte dans le presse-papiers (renvoie true si réussi). */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

return { readFileAsText, mdFileName, downloadText, downloadMarkdown, downloadHtml, openHtml, printHtml, copyText };
})();

global.mdLab = { MdLabError: __m_utils.MdLabError, MDLAB_VERSION: __m_utils.MDLAB_VERSION, normalizeNewlines: __m_utils.normalizeNewlines, stripBom: __m_utils.stripBom, detectEol: __m_utils.detectEol, escapeHtml: __m_utils.escapeHtml, decodeEntities: __m_utils.decodeEntities, slugify: __m_utils.slugify, stringWidth: __m_utils.stringWidth, decodeText: __m_utils.decodeText, encodeText: __m_utils.encodeText, toBytes: __m_utils.toBytes, parseYaml: __m_frontmatter.parseYaml, stringifyYaml: __m_frontmatter.stringifyYaml, splitFrontMatter: __m_frontmatter.splitFrontMatter, stringifyFrontMatter: __m_frontmatter.stringifyFrontMatter, updateFrontMatter: __m_frontmatter.updateFrontMatter, parse: __m_parser.parse, parseInline: __m_parser.parseInline, plainTextOf: __m_parser.plainTextOf, normalizeLabel: __m_parser.normalizeLabel, highlightCode: __m_highlight.highlightCode, HIGHLIGHT_LANGUAGES: __m_highlight.HIGHLIGHT_LANGUAGES, toHtml: __m_html.toHtml, sanitizeHtml: __m_html.sanitizeHtml, isSafeUrl: __m_html.isSafeUrl, headingList: __m_html.headingList, stringify: __m_stringify.stringify, format: __m_stringify.format, DEFAULT_FORMAT: __m_stringify.DEFAULT_FORMAT, walk: __m_tools.walk, select: __m_tools.select, transform: __m_tools.transform, plainText: __m_tools.plainText, excerpt: __m_tools.excerpt, stats: __m_tools.stats, headings: __m_tools.headings, tocNode: __m_tools.tocNode, toc: __m_tools.toc, insertToc: __m_tools.insertToc, shiftHeadings: __m_tools.shiftHeadings, links: __m_tools.links, images: __m_tools.images, codeBlocks: __m_tools.codeBlocks, tasks: __m_tools.tasks, toggleTask: __m_tools.toggleTask, parseTable: __m_tools.parseTable, tableToMarkdown: __m_tools.tableToMarkdown, parseCsv: __m_tools.parseCsv, csvToMarkdownTable: __m_tools.csvToMarkdownTable, tableToCsv: __m_tools.tableToCsv, lint: __m_tools.lint, describe: __m_tools.describe, MdBuilder: __m_builder.MdBuilder, md: __m_builder.md, generate: __m_builder.generate, escapeMarkdown: __m_builder.escapeMarkdown, bold: __m_builder.bold, italic: __m_builder.italic, strike: __m_builder.strike, code: __m_builder.code, link: __m_builder.link, image: __m_builder.image, DEFAULT_CSS: __m_css.DEFAULT_CSS, htmlDocument: __m_css.htmlDocument, MdSession: __m_session.MdSession, MD_ACTIONS: __m_session.MD_ACTIONS, markdownToHtml: __m_session.markdownToHtml, readDocument: __m_session.readDocument, readFileAsText: __m_browser.readFileAsText, mdFileName: __m_browser.mdFileName, downloadText: __m_browser.downloadText, downloadMarkdown: __m_browser.downloadMarkdown, downloadHtml: __m_browser.downloadHtml, openHtml: __m_browser.openHtml, printHtml: __m_browser.printHtml, copyText: __m_browser.copyText };
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this);
