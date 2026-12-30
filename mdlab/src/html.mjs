// mdLab — AST → HTML. HTML brut assaini par défaut (liste blanche de balises et d'attributs, URL contrôlées).
import { escapeHtml, slugify } from "./utils.mjs";
import { parse, plainTextOf } from "./parser.mjs";
import { highlightCode } from "./highlight.mjs";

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
export function isSafeUrl(url, { image = false } = {}) {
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

export function newHtmlState() {
  return { stack: [], dropping: null };
}

/** Assainit un fragment HTML ; `state` permet d'équilibrer les balises sur plusieurs fragments (voir closeHtmlState). */
export function sanitizeHtml(html, state = newHtmlState()) {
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

export function closeHtmlState(state) {
  let out = "";
  while (state.stack.length) out += `</${state.stack.pop()}>`;
  return out;
}

// ───────── Identifiants de titres ─────────
/**
 * Liste des titres d'un AST avec leurs identifiants uniques (« titre », « titre-1 », …).
 * @returns {Array<{depth:number,text:string,id:string,node:object}>}
 */
export function headingList(ast, { idPrefix = "" } = {}) {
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
export function toHtml(input, o = {}) {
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
