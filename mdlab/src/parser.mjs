// mdLab — analyseur Markdown (CommonMark + GFM : tableaux, tâches, ~~barré~~, liens automatiques, notes, alertes) → AST.
// Nœuds de bloc : root, frontMatter, heading, paragraph, blockquote, list, listItem, code, thematicBreak, html, table,
//                 tableRow, tableCell, definition, footnoteDefinition.
// Nœuds en ligne : text, emphasis, strong, delete, inlineCode, link, image, break, html, footnoteReference.
import { decodeEntities, decodeEntity, isPunctuationChar, isWhitespaceChar, normalizeNewlines, unescapeBackslashes } from "./utils.mjs";
import { splitFrontMatter } from "./frontmatter.mjs";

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

export function normalizeLabel(s) {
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

export function plainTextOf(nodes) {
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

export function parseInline(s, ctx = { defs: {}, footnotes: new Set() }) {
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
export function parse(markdown, options = {}) {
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
