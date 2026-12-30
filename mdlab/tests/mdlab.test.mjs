// mdLab — tests du moteur : node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as md from "../src/index.mjs";
import { readMarkdown, writeMarkdown, formatFile, updateFileFrontMatter, findMarkdownFiles } from "../src/node.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const html = (s, o) => md.toHtml(s, o).trim();

// ───────── Analyse : blocs ─────────
test("titres ATX et Setext", () => {
  assert.equal(html("# A\n## B ##\n###### F"), '<h1 id="a">A</h1>\n<h2 id="b">B</h2>\n<h6 id="f">F</h6>');
  assert.equal(html("Titre\n=====\n\nSous\n-----"), '<h1 id="titre">Titre</h1>\n<h2 id="sous">Sous</h2>');
  assert.equal(html("#pasuntitre"), "<p>#pasuntitre</p>");
  assert.equal(html("####### sept"), "<p>####### sept</p>");
});

test("identifiants de titres uniques et accentués", () => {
  const h = md.headings("# Été\n# Été\n# Été\n## Ça va ?");
  assert.deepEqual(h.map((x) => x.id), ["été", "été-1", "été-2", "ça-va-"]);
});

test("paragraphes, sauts de ligne durs et mous", () => {
  assert.equal(html("a\nb"), "<p>a\nb</p>");
  assert.equal(html("a  \nb"), "<p>a<br />\nb</p>");
  assert.equal(html("a\\\nb"), "<p>a<br />\nb</p>");
  assert.equal(html("a\nb", { breaks: true }), "<p>a<br />\nb</p>");
});

test("ligne horizontale vs liste vs Setext", () => {
  assert.equal(html("***"), "<hr />");
  assert.equal(html("- - -"), "<hr />");
  assert.equal(html("a\n---"), '<h2 id="a">a</h2>');
});

test("code encadré, indenté, longueur de clôture et info", () => {
  assert.equal(html("```js title=x\nlet a;\n```"), '<pre><code class="language-js">let a;\n</code></pre>');
  assert.equal(html("````\n```\nx\n```\n````"), "<pre><code>```\nx\n```\n</code></pre>");
  assert.equal(html("    indenté\n    ici"), "<pre><code>indenté\nici\n</code></pre>");
  assert.equal(html("~~~\n<b>\n~~~"), "<pre><code>&lt;b&gt;\n</code></pre>");
  assert.equal(html("```\nnon fermé"), "<pre><code>non fermé\n</code></pre>");
});

test("listes : serrées, espacées, numérotées, imbriquées", () => {
  assert.equal(html("- a\n- b"), "<ul>\n<li>a</li>\n<li>b</li>\n</ul>");
  assert.equal(html("- a\n\n- b"), "<ul>\n<li><p>a</p>\n</li>\n<li><p>b</p>\n</li>\n</ul>");
  assert.equal(html("3. x\n4. y"), '<ol start="3">\n<li>x</li>\n<li>y</li>\n</ol>');
  assert.equal(html("- a\n  - b\n- c"), "<ul>\n<li>a\n<ul>\n<li>b</li>\n</ul></li>\n<li>c</li>\n</ul>");
  assert.equal(html("- a\n* b"), "<ul>\n<li>a</li>\n</ul>\n<ul>\n<li>b</li>\n</ul>");
});

test("listes de tâches", () => {
  const out = html("- [x] fait\n- [ ] à faire\n- [X] encore", { interactiveTasks: true });
  assert.match(out, /<input type="checkbox" checked data-task="0" \/> fait/);
  assert.match(out, /<input type="checkbox" data-task="1" \/> à faire/);
  assert.match(out, /checked data-task="2"/);
  assert.deepEqual(md.tasks("- [x] a\n- [ ] b"), [{ done: true, text: "a" }, { done: false, text: "b" }]);
});

test("citations, citations paresseuses et alertes", () => {
  assert.equal(html("> a\n> b"), "<blockquote>\n<p>a\nb</p>\n</blockquote>");
  assert.equal(html("> a\nb"), "<blockquote>\n<p>a\nb</p>\n</blockquote>");
  assert.match(html("> [!TIP]\n> Astuce"), /class="md-alert md-alert-tip"/);
});

test("tableaux GFM : alignement, cellules manquantes, barre échappée", () => {
  const out = html("| a | b |\n|:-:|--:|\n| 1 | 2 | 3 |\n| x |\n| `p\\|q` | y |");
  assert.match(out, /<th style="text-align:center">a<\/th><th style="text-align:right">b<\/th>/);
  assert.match(out, /<td style="text-align:center">1<\/td><td style="text-align:right">2<\/td>/);
  assert.match(out, /<td style="text-align:right"><\/td>/);
  assert.match(out, /<code>p\|q<\/code>/);
  assert.equal(html("a | b\nc").includes("<table"), false);
});

test("blocs HTML, commentaires et références", () => {
  assert.equal(html("<div>\n*non*\n</div>\n\n*oui*"), "<div>\n*non*\n</div>\n<p><em>oui</em></p>");
  assert.equal(html("<!-- note -->\n\nx").includes("note"), false);
  assert.equal(html("[a]: http://x.org 't'\n\n[a]"), '<p><a href="http://x.org" title="t" rel="noopener noreferrer">a</a></p>');
});

test("régressions issues du test différentiel (markdown-it)", () => {
  assert.equal(html("[foo]: <bar>(baz)\n\n[foo]", { html: "escape" }), "<p>[foo]: &lt;bar&gt;(baz)</p>\n<p>[foo]</p>");
  assert.match(html("``` f&ouml;&ouml;\nx\n```"), /class="language-föö"/);
});

test("notes de bas de page", () => {
  const out = html("Texte[^n] et[^m].\n\n[^n]: Première.\n[^m]: Seconde.");
  assert.match(out, /<sup class="md-fnref"><a href="#fn-n" id="fnref-n">1<\/a><\/sup>/);
  assert.match(out, /<li id="fn-m">/);
  assert.match(out, /class="md-fnback"/);
  assert.equal(html("sans [^x] définition"), "<p>sans [^x] définition</p>");
});

// ───────── Analyse : inline ─────────
test("emphase : cas limites CommonMark", () => {
  assert.equal(html("*a* **b** ***c***"), "<p><em>a</em> <strong>b</strong> <em><strong>c</strong></em></p>");
  assert.equal(html("snake_case_name"), "<p>snake_case_name</p>");
  assert.equal(html("foo*bar*baz"), "<p>foo<em>bar</em>baz</p>");
  assert.equal(html("_a_"), "<p><em>a</em></p>");
  assert.equal(html("2 * 3 * 4"), "<p>2 * 3 * 4</p>");
  assert.equal(html("**a *b* c**"), "<p><strong>a <em>b</em> c</strong></p>");
  assert.equal(html("*a **b***"), "<p><em>a <strong>b</strong></em></p>");
  assert.equal(html("~~barré~~ et ~simple~"), "<p><del>barré</del> et ~simple~</p>");
});

test("code en ligne", () => {
  assert.equal(html("`a`"), "<p><code>a</code></p>");
  assert.equal(html("`` a`b ``"), "<p><code>a`b</code></p>");
  assert.equal(html("`*pas em*`"), "<p><code>*pas em*</code></p>");
  assert.equal(html("`ouvert"), "<p>`ouvert</p>");
});

test("liens, images, références, liens automatiques", () => {
  assert.equal(html("[a](http://x.org)"), '<p><a href="http://x.org" rel="noopener noreferrer">a</a></p>');
  assert.equal(html('[a](</sp ace> "t")'), '<p><a href="/sp ace" title="t">a</a></p>');
  assert.equal(html("[a](b(c)d)"), '<p><a href="b(c)d">a</a></p>');
  assert.equal(html("![alt *x*](i.png)"), '<p><img src="i.png" alt="alt x" loading="lazy" /></p>');
  assert.equal(html("<https://x.org/a>"), '<p><a href="https://x.org/a" rel="noopener noreferrer">https://x.org/a</a></p>');
  assert.equal(html("<me@x.org>"), '<p><a href="mailto:me@x.org">me@x.org</a></p>');
  assert.match(html("Voir https://x.org/a?b=1."), /<a href="https:\/\/x\.org\/a\?b=1" [^>]*>https:\/\/x\.org\/a\?b=1<\/a>\.<\/p>/);
  assert.match(html("(www.exemple.org)"), /href="http:\/\/www\.exemple\.org"/);
  assert.equal(html("[https://a.org](https://a.org)").match(/<a /g).length, 1);
  assert.equal(html("[a [b](u) c](v)").match(/<a /g).length, 1);
});

test("échappements et entités", () => {
  assert.equal(html("\\*pas\\* &copy; &#65; &amp; &inconnu;"), "<p>*pas* © A &amp; &amp;inconnu;</p>");
  assert.equal(html("1 < 2 & 3 > 2"), "<p>1 &lt; 2 &amp; 3 &gt; 2</p>");
});

// ───────── Sécurité ─────────
test("HTML brut assaini par défaut", () => {
  const out = html('a <script>alert(1)</script> <img src=x onerror="evil()"> <a href="javascript:alert(1)">l</a> <b onclick="x()">b</b>');
  assert.equal(/<script|onerror|onclick|javascript:/i.test(out), false);
  assert.match(out, /<b>b<\/b>/);
  assert.equal(html("<iframe src='//evil'></iframe>\n\nok").includes("iframe"), false);
  assert.equal(html("<div>ouvert\n\n*suite*"), "<div>ouvert</div>\n<p><em>suite</em></p>");
});

test("URL dangereuses neutralisées dans liens et images", () => {
  assert.equal(html("[x](javascript:alert(1))"), '<p><a href="">x</a></p>');
  assert.equal(/href="[^"]*alert/.test(html("[x](JaVa\tScRiPt:alert(1))")), false);
  assert.equal(/href="[^"]*alert/.test(html("[x](&#106;avascript:alert(1))")), false);
  assert.equal(html("![x](data:text/html;base64,AAAA)").includes("data:"), false);
  assert.match(html("![x](data:image/svg+xml;utf8,%3Csvg%3E)"), /src="data:image\/svg\+xml/);
  assert.match(html("![x](data:image/png;base64,AAAA)"), /src="data:image\/png/);
  assert.equal(md.isSafeUrl("vbscript:x"), false);
  assert.equal(md.isSafeUrl("/chemin/relatif.md#ancre"), true);
});

test("modes html : escape, strip, allow", () => {
  assert.equal(html("<b>x</b>", { html: "escape" }), "<p>&lt;b&gt;x&lt;/b&gt;</p>");
  assert.equal(html("<b>x</b>", { html: "strip" }), "<p>x</p>");
  assert.equal(html("<u onclick=1>x</u>", { html: "allow" }), "<p><u onclick=1>x</u></p>");
});

// ───────── Front matter ─────────
test("front matter : lecture, absence, faux positifs", () => {
  const r = md.splitFrontMatter("---\ntitle: Test\ntags: [a, b]\n---\n# Corps");
  assert.deepEqual(r.data, { title: "Test", tags: ["a", "b"] });
  assert.equal(r.body, "# Corps");
  assert.equal(md.splitFrontMatter("---\nceci n'est pas du yaml\n---\nx").data, null);
  assert.equal(html("---\ntitle: x\n---\n\n# H").includes("title"), false);
  assert.equal(md.parse("---\nx: 1\n---\nA", { frontMatter: false }).children[0].type, "thematicBreak");
});

test("YAML : aller-retour", () => {
  const data = { titre: "a: b", liste: [1, "deux", { k: true }], vide: null, multi: "l1\nl2", nested: { x: { y: [] } }, num: "123" };
  assert.deepEqual(md.parseYaml(md.stringifyYaml(data)), data);
  assert.throws(() => md.parseYaml("a: 'non fermé"), /apostrophes/);
});

test("updateFrontMatter fusionne, ajoute et supprime", () => {
  assert.equal(md.updateFrontMatter("# T\n", { a: 1 }), "---\na: 1\n---\n\n# T\n");
  assert.equal(md.updateFrontMatter("---\na: 1\nb: 2\n---\nx", { a: 5, b: undefined }), "---\na: 5\n---\n\nx");
});

// ───────── Mise en forme ─────────
test("format : normalise listes, emphase, tableaux, code", () => {
  const src = "Titre\n=====\n\n* a\n* b\n\n__fort__ _it_\n\n1) un\n2) deux\n\n|a|b|\n|-|-:|\n|longue cellule|2|\n\n~~~js\nx\n~~~\n";
  const out = md.format(src);
  assert.equal(out, "# Titre\n\n- a\n- b\n\n**fort** *it*\n\n1. un\n2. deux\n\n| a              |   b |\n| -------------- | --: |\n| longue cellule |   2 |\n\n```js\nx\n```\n");
});

test("format : options (puces, emphase, repli, tableau compact)", () => {
  assert.equal(md.format("- a\n- b", { bullet: "*" }), "* a\n* b\n");
  assert.equal(md.format("*a* **b**", { emphasis: "_", strong: "__" }), "_a_ __b__\n");
  assert.equal(md.format("1. a\n2. b", { ordered: "one" }), "1. a\n1. b\n");
  assert.equal(md.format("un deux trois quatre cinq six sept", { wrap: 15 }), "un deux trois\nquatre cinq six\nsept\n");
  assert.equal(md.format("|a|b|\n|-|-|\n|1|2|", { tableAlign: false }), "| a | b |\n| --- | --- |\n| 1 | 2 |\n");
  assert.equal(md.format("a  \nb", { hardBreak: "spaces" }), "a  \nb\n");
  assert.equal(md.format("# a\r\n\r\nb", { eol: "\r\n" }), "# a\r\n\r\nb\r\n");
});

test("format : le repli ne coupe ni code, ni lien, ni début de bloc", () => {
  const out = md.format("aaa `code avec espaces` [un lien long](<http://exemple.org/a b>) fin - tiret", { wrap: 10 });
  assert.equal(out.includes("`code avec espaces`"), true);
  assert.equal(out.includes("[un lien long](<http://exemple.org/a b>)"), true);
  assert.equal(md.format(md.format("x ".repeat(30), { wrap: 12 })), md.format("x ".repeat(30), { wrap: 12 }).replace(/\n(?=x)/g, "\n"));
  for (const line of md.format("mot - mot # mot > mot 1. mot", { wrap: 3 }).split("\n")) assert.equal(/^(?:[-#>]|\d+\.)(?:\s|$)/.test(line), false, line);
});

test("format : échappement fidèle (le sens ne change pas)", () => {
  const samples = [
    "\\*pas em\\*", "1\\. pas liste", "\\# pas titre", "\\> pas citation", "\\- pas puce", "a \\[b\\] c", "snake_case et \\_x\\_",
    "a\\|b", "\\<div\\>", "&amp;copy; et &copy;", "C:\\\\dossier\\\\", "\\`pas code\\`", "\\~~pas barré\\~~", "https://exemple.org/a_b_c",
    "- [ ] tâche *x*\n- [x] fait", "> cite\n> > imbriquée", "- a\n\n  b\n\n- c", "1. a\n   - b\n     - c", "[a]: <http://x y> \"t\"\n\n[a] et [b][a]",
    "```\n````\n```", "````md\n```\ncode\n```\n````", "<div>x</div>\n\ntexte", "a<br>b", "|a|\n|-|\n|`x\\|y`|", "![i](a.png \"t\") [l](<u v> 'x')",
  ];
  for (const s of samples) {
    const once = md.format(s);
    assert.equal(md.toHtml(once), md.toHtml(s), `sens modifié : ${JSON.stringify(s)} → ${JSON.stringify(once)}`);
    assert.equal(md.format(once), once, `non idempotent : ${JSON.stringify(s)}`);
  }
});

test("format : listes successives séparées par un autre marqueur", () => {
  const ast = { type: "root", children: [md.md().ul(["a"]).blocks[0], md.md().ul(["b"]).blocks[0]] };
  const out = md.stringify(ast);
  assert.equal(out, "- a\n\n* b\n");
  assert.equal(md.parse(out).children.length, 2);
});

test("format : alertes, notes, définitions, front matter conservés", () => {
  const src = "---\ntitle: x # commentaire\n---\n\n> [!WARNING]\n> Attention\n\nTexte[^1]\n\n[^1]: Note.\n\n[a]: http://x.org\n[b]: http://y.org\n";
  assert.equal(md.format(src), src);
});

test("format : tout le contenu .md du dépôt est stable et sans perte de sens", { skip: !fs.existsSync(path.join(here, "..", "..", "libraries-repo")) }, () => {
  const root = path.join(here, "..", "..");
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "mdlab") walk(p); } else if (p.endsWith(".md")) files.push(p);
    }
  })(root);
  assert.ok(files.length > 20);
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const once = md.format(src);
    assert.equal(md.format(once), once, `non idempotent : ${f}`);
    assert.equal(md.toHtml(once), md.toHtml(src), `sens modifié : ${f}`);
  }
});

// ───────── Génération ─────────
test("générateur fluide", () => {
  const out = md.md()
    .frontMatter({ title: "Rapport", tags: ["a", "b"] })
    .h1("Rapport").p("Un **texte** avec `code`.")
    .toc({ min: 2, max: 2 })
    .h2("Données").table(["Nom", "Qté"], [["Clavier", 2], ["Souris | sans fil", 10]], { align: ["left", "right"] })
    .h2("À faire").tasks(["[x] fait", { text: "reste", done: false }]).ol(["un", { text: "deux", items: ["sous"] }])
    .alert("note", "Important").code("js", "let a = 1;").hr().quote("citation")
    .toString();
  assert.match(out, /^---\ntitle: Rapport\ntags:\n  - a\n  - b\n---\n\n# Rapport/);
  assert.match(out, /- \[Données\]\(#données\)\n- \[À faire\]\(#à-faire\)/);
  assert.match(out, /\| Souris \\\| sans fil \|/);
  assert.match(out, /- \[x\] fait\n- \[ \] reste/);
  assert.match(out, /1\. un\n2\. deux\n   - sous/);
  assert.match(out, /> \[!NOTE\]\n> Important/);
  assert.equal(md.format(out), out);
});

test("generate(spec) et aides en ligne", () => {
  const out = md.generate({
    frontMatter: { title: "T" },
    content: [{ type: "heading", level: 1, text: "Titre" }, "Paragraphe", { type: "list", items: ["a", "b"], ordered: true },
      { type: "table", headers: ["x"], rows: [["1"]] }, { type: "code", lang: "sh", text: "ls" }, { type: "raw", text: "## Brut\n\ntexte" }],
  });
  assert.equal(out, "---\ntitle: T\n---\n\n# Titre\n\nParagraphe\n\n1. a\n2. b\n\n| x   |\n| --- |\n| 1   |\n\n```sh\nls\n```\n\n## Brut\n\ntexte\n");
  assert.throws(() => md.generate({ content: [{ type: "inconnu" }] }), /inconnu/);
  assert.equal(md.link("a b", "http://x.org/a b"), "[a b](<http://x.org/a b>)");
  assert.equal(md.code("a`b"), "``a`b``");
  assert.equal(md.code("`a"), "`` `a ``");
  assert.equal(md.escapeMarkdown("*a* _b_ # c"), "\\*a\\* \\_b\\_ # c");
  assert.equal(md.toHtml(md.escapeMarkdown("*a* [b](c) `d` <e>")), "<p>*a* [b](c) `d` &lt;e&gt;</p>\n");
});

// ───────── Outils ─────────
test("sommaire et insertToc", () => {
  const src = "# Doc\n\n<!-- toc -->\n\n## A\n### A1\n## B\n";
  const out = md.insertToc(src, { min: 2, max: 3 });
  assert.match(out, /<!-- toc -->\n\n- \[A\]\(#a\)\n {2}- \[A1\]\(#a1\)\n- \[B\]\(#b\)\n\n<!-- \/toc -->/);
  assert.equal(md.insertToc(out, { min: 2, max: 3 }), out);
  assert.equal(md.toc("# x\n## y", { min: 2, ordered: true }), "1. [y](#y)\n");
});

test("décalage de titres, texte brut, extrait, statistiques", () => {
  const ast = md.shiftHeadings(md.parse("# A\n###### B"), 1);
  assert.deepEqual(md.select(ast, "heading").map((h) => h.depth), [2, 6]);
  const src = "# Titre\n\nUn *texte* avec [lien](http://x.org) et `code`.\n\n- a\n- [x] b\n\n```\ncode bloc\n```\n";
  assert.equal(md.plainText(src), "Titre\n\nUn texte avec lien et code.\n\na\nb\n\ncode bloc");
  assert.equal(md.excerpt("mot ".repeat(100), 20), "mot mot mot mot mot…");
  const s = md.stats(src);
  assert.deepEqual({ h: s.headings, l: s.links, t: s.tasks, d: s.tasksDone, c: s.codeBlocks }, { h: 1, l: 1, t: 1, d: 1, c: 1 });
  assert.equal(s.words > 8, true);
});

test("liens, images, blocs de code extraits", () => {
  const src = "[a](http://x.org) ![i](p.png) <https://z.org>\n\n```js\n1\n```";
  assert.deepEqual(md.links(src).map((l) => l.url), ["http://x.org", "https://z.org"]);
  assert.equal(md.images(src)[0].url, "p.png");
  assert.deepEqual(md.codeBlocks(src), [{ lang: "js", meta: null, code: "1" }]);
});

test("toggleTask : ignore le code, gère citations et listes ordonnées", () => {
  const src = "- [ ] a\n\n```\n- [ ] faux\n```\n\n> - [ ] b\n\n1. [x] c\n";
  assert.equal(md.toggleTask(src, 1), "- [ ] a\n\n```\n- [ ] faux\n```\n\n> - [x] b\n\n1. [x] c\n");
  assert.equal(md.toggleTask(src, 2), src.replace("[x] c", "[ ] c"));
  assert.equal(md.toggleTask(src, 0, true).startsWith("- [x] a"), true);
  assert.throws(() => md.toggleTask(src, 9), /introuvable/);
});

test("tableaux : lecture, CSV dans les deux sens", () => {
  const t = md.parseTable("| a | b |\n|---|--:|\n| 1 | **2** |");
  assert.deepEqual(t, { headers: ["a", "b"], rows: [["1", "2"]], align: [null, "right"] });
  const table = md.csvToMarkdownTable('nom;note\n"Awa; Diop";"12,5"\nKofi;"dit ""ok"""');
  assert.match(table, /\| Awa; Diop \| 12,5 +\|/);
  assert.equal(md.tableToCsv(table, ";"), 'nom;note\n"Awa; Diop";12,5\nKofi;"dit ""ok"""\n');
  assert.equal(md.parseCsv("a,b\n1,2\n").length, 2);
  assert.equal(md.tableToMarkdown(["x"], [["a|b"]], { tableAlign: false }), "| x |\n| --- |\n| a\\|b |");
});

test("lint", () => {
  const rules = (s, o) => md.lint(s, o).map((i) => i.rule).sort();
  assert.deepEqual(rules("# A\n\n### B\n\ntexte  \n"), ["heading-increment"]);
  assert.deepEqual(rules("texte \n"), ["trailing-spaces"]);
  assert.deepEqual(rules("# A\n# B\n"), ["single-h1"]);
  assert.deepEqual(rules("# A\n\n![](x.png) [v]()\n"), ["empty-link", "missing-alt"]);
  assert.deepEqual(rules("# A\n\n## A\n"), ["duplicate-heading"]);
  assert.deepEqual(rules("a\tb\nfin"), ["no-final-newline", "tabs"]);
  assert.deepEqual(rules("# A\n\n```\n  \n```\n"), []);
});

test("describe", () => {
  const d = md.describe("---\ntitle: Mon doc\n---\n# Autre\n\nCorps du texte.");
  assert.equal(d.title, "Mon doc");
  assert.equal(d.excerpt, "Autre Corps du texte.");
  assert.equal(md.describe("## Seul").title, "Seul");
});

test("coloration de code", () => {
  assert.equal(md.highlightCode("a < b", "inconnu"), "a &lt; b");
  assert.match(md.highlightCode('let x = "s"; // c', "js"), /<span class="md-tok-k">let<\/span>.*md-tok-s.*md-tok-c/);
  assert.match(md.highlightCode("<a href=\"x\">", "html"), /md-tok-t.*md-tok-a.*md-tok-s/);
  assert.match(md.highlightCode("+ a\n- b", "diff"), /md-tok-add.*md-tok-del/s);
  assert.equal(md.highlightCode("<script>", "js").includes("<script>"), false);
  assert.match(md.highlightCode('def f(x): # c\n    return "s"', "python"), /md-tok-k">def.*md-tok-c.*md-tok-k">return.*md-tok-s/s);
  assert.match(md.highlightCode("npm test && echo 'x' # fin", "bash"), /md-tok-k">echo.*md-tok-s.*md-tok-c/s);
  assert.match(md.highlightCode('{ "a": true, "b": 12 }', "json"), /md-tok-s.*md-tok-k">true.*md-tok-n">12/s);
  assert.match(md.highlightCode("SELECT 1 /* c */", "sql"), /md-tok-k">SELECT.*md-tok-n">1.*md-tok-c/s);
});

test("page HTML autonome", () => {
  const page = md.htmlDocument("---\ntitle: Mon <titre>\n---\n# Salut\n\n```js\nlet a\n```");
  assert.match(page, /<title>Mon &lt;titre&gt;<\/title>/);
  assert.match(page, /prefers-color-scheme:dark/);
  assert.match(page, /md-tok-k/);
  assert.match(md.htmlDocument("# Seul"), /<title>Seul<\/title>/);
});

// ───────── Session ─────────
test("MdSession : actions françaises et anglaises", () => {
  const s = new md.MdSession();
  s.run("nouveau", "Facture");
  s.run("texte", "Client : **Awa**");
  s.run("tableau", "Article;Prix|Clavier;45|Souris;15", "gauche;droite");
  s.run("puces", "un;deux");
  s.run("taches", "[x] a;b");
  s.run("alert", "tip", "Pensez à sauvegarder");
  s.run("code", "ls\\npwd", "sh");
  const out = s.run("generer");
  assert.match(out, /^# Facture\n\nClient : \*\*Awa\*\*\n\n\| Article \| Prix \|\n\| :-+ \| -+: \|/);
  assert.match(out, /- un\n- deux\n\n\* \[x\] a\n\* \[ \] b/);
  assert.match(out, /```sh\nls\npwd\n```/);
  assert.match(s.run("apercu"), /<h1 id="facture">Facture<\/h1>/);
  assert.match(s.run("page", "Titre"), /<title>Titre<\/title>/);
  assert.equal(s.run("format", "* a"), "- a\n");
  assert.equal(JSON.parse(s.run("statistiques", "# a\n\nb")).headings, 1);
  assert.equal(s.run("cocher", "- [ ] a", 0), "- [x] a");
  assert.throws(() => s.run("inconnue"), /Action inconnue/);
});

// ───────── Encodage et fichiers ─────────
test("décodage : BOM, UTF-16, windows-1252", () => {
  assert.deepEqual(md.decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])), { text: "a", encoding: "utf-8", bom: true });
  assert.equal(md.decodeText(new Uint8Array([0xff, 0xfe, 0x61, 0x00])).text, "a");
  const w = md.decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]));
  assert.deepEqual([w.text, w.encoding], ["café", "windows-1252"]);
  assert.equal(md.decodeText(md.encodeText("é€😀")).text, "é€😀");
  assert.equal(md.detectEol("a\r\nb\r\n"), "\r\n");
  assert.equal(md.detectEol("a\nb\r\n"), "\n");
});

test("fichiers Node : lecture, écriture, fins de ligne, mise en forme en place", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mdlab-"));
  try {
    const f = path.join(dir, "sous", "a.md");
    const w = await writeMarkdown(f, "---\ntitle: T\n---\n* a\r\n* b\n", { eol: "\r\n", bom: true });
    assert.equal(fs.readFileSync(f).subarray(0, 3).toString("hex"), "efbbbf");
    assert.equal(w.bytes, fs.statSync(f).size);
    const doc = await readMarkdown(f);
    assert.deepEqual([doc.eol, doc.bom, doc.frontMatter, doc.text.includes("\r")], ["\r\n", true, { title: "T" }, false]);
    assert.deepEqual(await formatFile(f, { check: true }), { path: f, changed: true });
    assert.equal(fs.readFileSync(f, "utf8").includes("* a"), true);
    assert.equal((await formatFile(f)).changed, true);
    const raw = fs.readFileSync(f);
    assert.equal(raw.subarray(0, 3).toString("hex"), "efbbbf");
    assert.equal(raw.toString("utf8").includes("- a\r\n- b"), true);
    assert.equal((await formatFile(f)).changed, false);
    await updateFileFrontMatter(f, { auteur: "Awa" });
    assert.equal((await readMarkdown(f)).frontMatter.auteur, "Awa");
    fs.writeFileSync(path.join(dir, "b.markdown"), "x");
    fs.writeFileSync(path.join(dir, "c.txt"), "x");
    assert.deepEqual((await findMarkdownFiles(dir)).map((p) => path.basename(p)), ["b.markdown", "a.md"]);
    await assert.rejects(readMarkdown(dir), /Pas un fichier/);
    await assert.rejects(readMarkdown(f, { maxBytes: 3 }), /volumineux/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ───────── Robustesse ─────────
test("entrées pathologiques : pas d'exception, temps raisonnable", () => {
  const t0 = Date.now();
  const bad = ["*".repeat(5000), "[".repeat(3000), "> ".repeat(500) + "x", "- ".repeat(300) + "x", "`".repeat(4000), "<".repeat(3000), "![".repeat(2000) + "x", "_a_ ".repeat(3000), "|".repeat(2000) + "\n" + "-|".repeat(1000), "\u0000\uffff\ud800", ""];
  for (const s of bad) { md.toHtml(s); md.format(s); }
  assert.ok(Date.now() - t0 < 8000, `trop lent : ${Date.now() - t0} ms`);
});

test("le texte source reste identique si aucune règle ne s'applique", () => {
  const src = "# Titre\n\nTexte simple.\n\n- a\n- b\n\n```js\nx\n```\n";
  assert.equal(md.format(src), src);
  assert.equal(md.format(""), "");
  assert.equal(md.format("\n\n\n"), "");
});

// ───────── Bundle ─────────
test("le bundle navigateur (dist/mdlab.js) donne les mêmes résultats que les sources", () => {
  const file = path.join(here, "..", "dist", "mdlab.js");
  assert.ok(fs.existsSync(file), "dist/mdlab.js absent : npm run build");
  const ctx = { TextEncoder, TextDecoder, URL, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx);
  const lib = ctx.mdLab;
  const names = Object.keys(md).sort();
  assert.deepEqual(Object.keys(lib).sort(), names);
  const sample = "# Titre\n\n* a\n* [x] b\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nlet x\n```\n";
  assert.equal(lib.format(sample), md.format(sample));
  assert.equal(lib.toHtml(sample, { highlight: true }), md.toHtml(sample, { highlight: true }));
});
