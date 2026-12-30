// mdLab — AST → Markdown normalisé : c'est le moteur de « mise en forme » (format) et d'écriture.
import { stringWidth } from "./utils.mjs";
import { parse } from "./parser.mjs";
import { stringifyYaml } from "./frontmatter.mjs";

export const DEFAULT_FORMAT = {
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
export function stringify(ast, options = {}) {
  const o = { ...DEFAULT_FORMAT, ...options };
  let text = renderBlocks(ast.children, o, "\n\n");
  if (o.finalNewline && text !== "") text += "\n";
  return o.eol === "\n" ? text : text.replace(/\n/g, o.eol);
}

/** Met en forme un texte Markdown (analyse puis réécriture normalisée). */
export function format(markdown, options = {}) {
  return stringify(parse(markdown), options);
}
