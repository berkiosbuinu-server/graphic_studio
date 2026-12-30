// mdLab — front matter YAML (sous-ensemble) : lecture, écriture, découpage d'un document.
import { MdLabError, normalizeNewlines, stripBom } from "./utils.mjs";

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
export function parseYaml(src) {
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
export function stringifyYaml(data, indent = 0) {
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
export function splitFrontMatter(text) {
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
export function stringifyFrontMatter(data) {
  const y = data && Object.keys(data).length ? stringifyYaml(data) : "";
  return `---\n${y}${y ? "\n" : ""}---\n`;
}

/** Fusionne `patch` dans le front matter d'un document (créé s'il n'existe pas) ; une valeur `undefined` supprime la clé. */
export function updateFrontMatter(text, patch) {
  const { data, body } = splitFrontMatter(text);
  const next = { ...(data || {}) };
  for (const [k, v] of Object.entries(patch || {})) { if (v === undefined) delete next[k]; else next[k] = v; }
  const fm = Object.keys(next).length ? stringifyFrontMatter(next) + (body.startsWith("\n") ? "" : "\n") : "";
  return fm + body;
}
