// mdLab — génération de Markdown : générateur fluide (MdBuilder), spécification JSON (generate) et aides en ligne.
import { MdLabError } from "./utils.mjs";
import { parse, parseInline } from "./parser.mjs";
import { stringify } from "./stringify.mjs";
import { tocNode } from "./tools.mjs";
import { toHtml } from "./html.mjs";
import { stringifyFrontMatter } from "./frontmatter.mjs";

// ───────── Aides en ligne (renvoient du Markdown) ─────────
/** Échappe un texte pour qu'il soit lu tel quel (sans mise en forme). */
export function escapeMarkdown(text) {
  const n = { type: "paragraph", children: [{ type: "text", value: String(text) }] };
  return stringify({ type: "root", children: [n] }, { finalNewline: false });
}
export const bold = (t) => `**${t}**`;
export const italic = (t) => `*${t}*`;
export const strike = (t) => `~~${t}~~`;
export function code(t) {
  return stringify({ type: "root", children: [{ type: "paragraph", children: [{ type: "inlineCode", value: String(t) }] }] }, { finalNewline: false });
}
export function link(text, url, title) {
  return stringify({ type: "root", children: [{ type: "paragraph", children: [{ type: "link", url: String(url), title: title ?? null, children: parseInline(String(text)) }] }] }, { finalNewline: false });
}
export function image(alt, url, title) {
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
export class MdBuilder {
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
export function md() { return new MdBuilder(); }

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
export function generate(spec, options) {
  const b = new MdBuilder();
  if (spec.frontMatter) b.frontMatter(spec.frontMatter);
  for (const block of spec.content || []) {
    const node = specBlock(block);
    if (node.type === "raw") b.raw(node.value);
    else b.blocks.push(node);
  }
  return b.toString(options);
}
