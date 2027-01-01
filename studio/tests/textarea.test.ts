import { paragraphCss } from "../src/model/paragraph.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TEXTAREA, boxEffectCss, clampInsertion, defaultTextAreaConfig, htmlToPlainText, isTextAreaComponent, normalizeTextAreaConfig,
  plainTextToHtml, sanitizeRichHtml, selectionEffectCss, tabInsertion, textAreaConfigOf, textAreaLayout, textEffectCss,
} from "../src/model/textarea.ts";
import { parseProject, createEmptyProject, createWidget } from "../src/model/project.ts";

test("le HTML enrichi est nettoyé : liste blanche stricte, aucun script ni attribut dangereux", () => {
  const dirty = '<b onclick="x()">a</b><script>alert(1)</script><span style="color:red;background:url(javascript:1);font-size:20px;position:fixed">b</span><img src=x onerror=1><a href="javascript:1">l</a><iframe src=x>f</iframe><style>*{}</style>';
  const clean = sanitizeRichHtml(dirty);
  assert.equal(clean, '<b>a</b><span style="color:red;font-size:20px">b</span>l');
  for (const bad of ["script", "onclick", "onerror", "javascript", "url(", "iframe", "position"]) assert.ok(!clean.includes(bad), bad);
});

test("le nettoyeur conserve gras, italique, surlignage, listes et effets, et referme les balises", () => {
  const html = '<i>x</i><mark style="background-color:#fff59d">h</mark><span style="text-shadow:0 0 6px #2563eb,0 0 14px #2563eb;font-weight:700">e</span><ul><li>un</li><li>deux';
  const clean = sanitizeRichHtml(html);
  assert.match(clean, /<mark style="background-color:#fff59d">h<\/mark>/);
  assert.match(clean, /text-shadow:0 0 6px #2563eb,0 0 14px #2563eb/);
  assert.match(clean, /<ul><li>un<\/li><li>deux<\/li><\/ul>$/);
});

test("le texte saisi est échappé, les entités existantes conservées", () => {
  assert.equal(sanitizeRichHtml("a < b & c &amp; d"), "a &lt; b &amp; c &amp; d");
  assert.equal(plainTextToHtml("a<b>\n&c"), "a&lt;b&gt;<br>&amp;c");
});

test("conversion HTML → texte brut : retours à la ligne, blocs, entités", () => {
  assert.equal(htmlToPlainText("a<br>b"), "a\nb");
  assert.equal(htmlToPlainText("<div>a</div><div><br></div><div>b</div>"), "a\n\nb");
  assert.equal(htmlToPlainText("a<div>b</div>"), "a\nb");
  assert.equal(htmlToPlainText("<b>x</b> &lt;y&gt; &amp; &#233;"), "x <y> & é");
  assert.equal(htmlToPlainText("<ul><li>un</li><li>deux</li></ul>"), "un\ndeux");
  assert.equal(htmlToPlainText(plainTextToHtml("l1\n\tl2\n")), "l1\n\tl2");
});

test("alignement horizontal : haut, milieu, bas et alignement du texte", () => {
  const top = textAreaLayout({ ...DEFAULT_TEXTAREA, vAlign: "top", hAlign: "center" });
  const mid = textAreaLayout({ ...DEFAULT_TEXTAREA, vAlign: "middle" });
  const bot = textAreaLayout({ ...DEFAULT_TEXTAREA, vAlign: "bottom", hAlign: "right" });
  assert.match(top.editor, /margin-block-end:auto/); assert.match(top.editor, /text-align:center/);
  assert.match(mid.editor, /margin-block:auto/);
  assert.match(bot.editor, /margin-block-start:auto/); assert.match(bot.editor, /text-align:right/);
});

test("orientation : horizontale, verticale (deux sens) et pivotée de bas en haut", () => {
  const sw = (o: "horizontal" | "vertical-rl" | "vertical-lr" | "bottom-up") => textAreaLayout({ ...DEFAULT_TEXTAREA, orientation: o }).scroll;
  assert.match(sw("horizontal"), /writing-mode:horizontal-tb/);
  assert.match(sw("vertical-rl"), /writing-mode:vertical-rl/);
  assert.match(sw("vertical-lr"), /writing-mode:vertical-lr/);
  assert.match(sw("bottom-up"), /writing-mode:sideways-lr/);
  // En vertical, « haut » = début de ligne ; en bas → haut, « haut » = fin de ligne.
  assert.match(textAreaLayout({ ...DEFAULT_TEXTAREA, orientation: "vertical-rl", vAlign: "top" }).editor, /text-align:start/);
  assert.match(textAreaLayout({ ...DEFAULT_TEXTAREA, orientation: "vertical-rl", vAlign: "bottom" }).editor, /text-align:end/);
  assert.match(textAreaLayout({ ...DEFAULT_TEXTAREA, orientation: "bottom-up", vAlign: "top" }).editor, /text-align:end/);
  assert.match(textAreaLayout({ ...DEFAULT_TEXTAREA, orientation: "vertical-rl", vAlign: "middle" }).editor, /text-align:center/);
});

test("barre de défilement : automatique, toujours visible, masquée, fine ; retour à la ligne", () => {
  assert.match(textAreaLayout({ ...DEFAULT_TEXTAREA, scroll: "always" }).scroll, /overflow-y:scroll/);
  assert.match(textAreaLayout({ ...DEFAULT_TEXTAREA, scroll: "auto" }).scroll, /overflow-y:auto/);
  assert.ok(textAreaLayout({ ...DEFAULT_TEXTAREA, scroll: "hidden" }).classes.includes("ta-scroll-hidden"));
  assert.ok(textAreaLayout({ ...DEFAULT_TEXTAREA, scrollThin: true }).classes.includes("ta-thin"));
  const nowrap = textAreaLayout({ ...DEFAULT_TEXTAREA, wrap: false });
  assert.match(nowrap.editor, /white-space:pre(;|$)/); assert.match(nowrap.scroll, /overflow-x:auto/);
  assert.match(textAreaLayout(DEFAULT_TEXTAREA).editor, /white-space:pre-wrap/);
});

test("bordures : style, épaisseur, couleur, côtés choisis et arrondi", () => {
  const f = textAreaLayout({ ...DEFAULT_TEXTAREA, borderStyle: "dashed", borderWidth: 3, borderColor: "#ff0000", borderSides: "b", borderRadius: 12 }).frame;
  assert.match(f, /border-bottom:3px dashed #ff0000/); assert.ok(!/border-top:/.test(f)); assert.match(f, /border-radius:12px/);
  const none = textAreaLayout({ ...DEFAULT_TEXTAREA, borderStyle: "none" }).frame;
  assert.ok(!/border-(top|right|bottom|left):/.test(none));
});

test("effets de texte et de cadre", () => {
  assert.match(textEffectCss("glow", "#00ff00"), /text-shadow:0 0 6px #00ff00/);
  assert.match(textEffectCss("outline", "#112233"), /-webkit-text-stroke:1px #112233/);
  assert.match(textEffectCss("neon", "#2563eb"), /0 0 32px #2563eb/);
  assert.equal(textEffectCss("none", "#000000"), "");
  assert.match(selectionEffectCss("none", "#000000"), /text-shadow:none/);
  assert.match(boxEffectCss("inset", "#2563eb"), /inset/);
  for (const e of ["shadow", "glow", "outline", "emboss", "engrave", "neon"] as const) {
    const css = textEffectCss(e, "#2563eb");
    assert.equal(sanitizeRichHtml(`<span style="${css}">x</span>`), `<span style="${css}">x</span>`, `l'effet ${e} doit survivre au nettoyage`);
  }
});

test("Entrée / Tabulation : insertion selon le mode, longueur maximale", () => {
  assert.equal(tabInsertion({ tabMode: "tab", tabSize: 4 }), "\t");
  assert.equal(tabInsertion({ tabMode: "spaces", tabSize: 3 }), "   ");
  assert.equal(tabInsertion({ tabMode: "focus", tabSize: 4 }), null);
  assert.equal(clampInsertion(8, "abcdef", 0, 10), "ab");
  assert.equal(clampInsertion(10, "x", 0, 10), "");
  assert.equal(clampInsertion(10, "x", 3, 10), "x");
  assert.equal(clampInsertion(100, "xyz", 0, 0), "xyz");
});

test("la configuration est validée : valeurs inconnues ou hors limites ramenées aux défauts", () => {
  const c = normalizeTextAreaConfig({ vAlign: "diagonal", hAlign: "justify", orientation: "vertical-rl", scroll: "x", tabSize: 99, lineHeight: 9, borderColor: "red", borderSides: "xbbt", maxLength: -4, html: "<script>1</script><b>ok</b>" });
  assert.equal(c.vAlign, "top"); assert.equal(c.hAlign, "justify"); assert.equal(c.orientation, "vertical-rl"); assert.equal(c.scroll, "auto");
  assert.equal(c.tabSize, 16); assert.equal(c.lineHeight, 3); assert.equal(c.borderColor, DEFAULT_TEXTAREA.borderColor);
  assert.equal(c.borderSides, "tb"); assert.equal(c.maxLength, 0); assert.equal(c.html, "<b>ok</b>");
  assert.deepEqual(textAreaConfigOf({}), defaultTextAreaConfig());
});

test("le composant est reconnu par son identifiant ou son ancien libellé", () => {
  assert.ok(isTextAreaComponent({ componentId: "input.textarea" }));
  assert.ok(isTextAreaComponent({ catalogType: "Zone de texte multiligne (TextArea)" }));
  assert.ok(!isTextAreaComponent({ componentId: "input.textfield", catalogType: "Champ texte" }));
});

test("la configuration survit à l'enregistrement du projet et le HTML dangereux est purgé à la relecture", () => {
  const p = createEmptyProject();
  p.edition = "premium";
  const w = createWidget("input", p.widgets, p.canvas);
  w.componentId = "input.textarea"; w.catalogType = "Zone de texte multiligne (TextArea)";
  w.textArea = normalizeTextAreaConfig({ vAlign: "bottom", orientation: "vertical-lr", textEffect: "glow", borderStyle: "dotted", html: "<b>Bonjour</b>" });
  p.widgets.push(w);
  const raw = JSON.parse(JSON.stringify(p));
  raw.widgets[0].textArea.html = '<b onmouseover="x()">Bonjour</b><script>1</script>';
  const back = parseProject(raw);
  assert.ok(back.ok);
  if (back.ok) {
    const t = back.project.widgets[0].textArea!;
    assert.equal(t.vAlign, "bottom"); assert.equal(t.orientation, "vertical-lr"); assert.equal(t.textEffect, "glow"); assert.equal(t.borderStyle, "dotted");
    assert.equal(t.html, "<b>Bonjour</b>");
  }
});

// ── Paragraphes et import Word ──
test("paragraphes : retraits conservés par le nettoyage, y compris la forme courte de Word", () => {
  assert.equal(sanitizeRichHtml('<p style="margin:0cm 0cm 6pt 1.5cm;text-indent:-.5in;position:fixed">a</p>'),
    '<p style="margin-top:0cm;margin-right:0cm;margin-bottom:6pt;margin-left:1.5cm;text-indent:-.5in">a</p>');
});

test("paragraphes : 1re ligne et lignes suivantes -> margin-left + text-indent", () => {
  const zero = { first: 0, following: 0, right: 0, before: 0, after: 0 };
  assert.deepEqual(paragraphCss(zero, { first: 1.25 }), { "margin-left": "0cm", "text-indent": "1.25cm" });
  assert.deepEqual(paragraphCss(zero, { first: 0, following: 1 }), { "margin-left": "1cm", "text-indent": "-1cm" });
});
