// mdLab — outils : parcours de l'AST, titres, sommaire, liens, statistiques, tableaux/CSV, tâches, contrôle (lint).
import { MdLabError, normalizeNewlines, stringWidth } from "./utils.mjs";
import { parse, parseInline, plainTextOf } from "./parser.mjs";
import { headingList } from "./html.mjs";
import { stringify } from "./stringify.mjs";
import { splitFrontMatter } from "./frontmatter.mjs";

const asAst = (x) => (typeof x === "string" ? parse(x) : x);

// ───────── Parcours ─────────
/** Parcourt l'AST en profondeur ; `fn(node, parent, index)` renvoie false pour ne pas descendre. */
export function walk(node, fn, parent = null, index = 0) {
  if (fn(node, parent, index) === false) return;
  if (node.children) node.children.forEach((c, i) => walk(c, fn, node, i));
}

/** Tous les nœuds d'un type (ou satisfaisant un prédicat). */
export function select(input, test) {
  const pred = typeof test === "function" ? test : (n) => n.type === test;
  const out = [];
  walk(asAst(input), (n) => { if (pred(n)) out.push(n); });
  return out;
}

/** Copie profonde de l'AST, nœud par nœud transformé par `fn` (renvoyer un nœud, un tableau, ou null pour supprimer). */
export function transform(node, fn) {
  const recur = (n) => {
    const copy = { ...n };
    if (n.children) copy.children = n.children.flatMap((c) => { const r = recur(c); return r === null ? [] : Array.isArray(r) ? r : [r]; });
    const r = fn(copy);
    return r === undefined ? copy : r;
  };
  return recur(node);
}

// ───────── Texte brut et statistiques ─────────
export function plainText(input) {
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
export function excerpt(input, maxChars = 160) {
  const t = plainText(input).replace(/\s+/g, " ").trim();
  if (t.length <= maxChars) return t;
  const cut = t.slice(0, maxChars);
  return cut.replace(/\s+\S*$/, "") + "…";
}

/** Mots, caractères, lignes, temps de lecture (200 mots/min), nombre de titres, liens, images, blocs de code, tâches. */
export function stats(input, { wordsPerMinute = 200 } = {}) {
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
export function headings(input, opts) {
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
export function tocNode(input, { min = 1, max = 3, ordered = false, links = true, idPrefix = "" } = {}) {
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
export function toc(input, opts = {}) {
  const node = tocNode(input, opts);
  return node ? stringify({ type: "root", children: [node] }, { bullet: "-" }) : "";
}

/** Insère/met à jour le sommaire entre `<!-- toc -->` et `<!-- /toc -->` (créé après le marqueur d'ouverture si besoin). */
export function insertToc(markdown, opts = {}) {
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
export function shiftHeadings(input, delta) {
  return transform(asAst(input), (n) => { if (n.type === "heading") n.depth = Math.min(6, Math.max(1, n.depth + delta)); });
}

// ───────── Liens, images, code, tâches ─────────
export function links(input) {
  return select(input, "link").map((l) => ({ url: l.url, text: plainTextOf(l.children), title: l.title }));
}
export function images(input) {
  return select(input, "image").map((i) => ({ url: i.url, alt: i.alt, title: i.title }));
}
export function codeBlocks(input) {
  return select(input, "code").map((c) => ({ lang: c.lang, meta: c.meta, code: c.value }));
}
export function tasks(input) {
  return select(input, "listItem").filter((i) => i.checked !== null).map((i) => ({ done: i.checked, text: plainTextOf(i.children.filter((c) => c.type === "paragraph").flatMap((p) => p.children)) }));
}

/** Coche/décoche (ou force `checked`) la n-ième tâche (0-based) du texte source ; renvoie le nouveau texte. */
export function toggleTask(markdown, index, checked) {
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
export function parseTable(markdown) {
  const t = select(markdown, "table")[0];
  if (!t) throw new MdLabError("Aucun tableau trouvé.", "NO_TABLE");
  const cells = t.children.map((r) => r.children.map((c) => plainTextOf(c.children)));
  return { headers: cells[0], rows: cells.slice(1), align: t.align.slice() };
}

const cellNode = (text) => ({ type: "tableCell", children: parseInline(String(text ?? "")) });
const literalCell = (text) => ({ type: "tableCell", children: String(text ?? "") === "" ? [] : [{ type: "text", value: String(text) }] });

/** Construit un tableau Markdown. `raw: true` = les cellules sont du Markdown ; sinon texte littéral (échappé). */
export function tableToMarkdown(headers, rows, { align = [], raw = false, ...fmt } = {}) {
  const mk = raw ? cellNode : literalCell;
  const node = {
    type: "table",
    align: headers.map((_, i) => ({ left: "left", right: "right", center: "center" }[align[i]] ?? null)),
    children: [headers, ...rows].map((r) => ({ type: "tableRow", children: headers.map((_, i) => mk(r[i])) })),
  };
  return stringify({ type: "root", children: [node] }, fmt).trimEnd();
}

/** CSV (RFC 4180, séparateur `,` `;` ou tabulation détecté) → lignes de cellules. */
export function parseCsv(text, delimiter) {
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

export function csvToMarkdownTable(csv, opts = {}) {
  const rows = parseCsv(csv, opts.delimiter);
  if (!rows.length) throw new MdLabError("CSV vide.", "EMPTY");
  return tableToMarkdown(rows[0], rows.slice(1), opts);
}

export function tableToCsv(markdown, delimiter = ",") {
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
export function lint(markdown, { maxLineLength = 0 } = {}) {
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
export function describe(markdown) {
  const fm = splitFrontMatter(markdown);
  const ast = parse(markdown);
  const hs = headings(ast);
  const title = (fm.data && typeof fm.data.title === "string" && fm.data.title) || (hs.find((h) => h.depth === 1) || hs[0] || {}).text || null;
  return { title, frontMatter: fm.data, excerpt: excerpt(ast), stats: stats(markdown), headings: hs };
}

