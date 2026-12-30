// mdLab — feuille de style par défaut (clair/sombre) et page HTML autonome.
import { escapeHtml } from "./utils.mjs";
import { parse } from "./parser.mjs";
import { toHtml, headingList } from "./html.mjs";

/** Styles du rendu : à appliquer sur un conteneur de classe `md-body`. Variables CSS surchargeables (--md-*). */
export const DEFAULT_CSS = `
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
export function htmlDocument(input, o = {}) {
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

