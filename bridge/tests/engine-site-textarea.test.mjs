// Export site web du composant « Zone de texte multiligne (TextArea) » : contenu indexable, mise en page du Studio, repli sans JavaScript, script sûr.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { generateSiteFiles } from "../engines/site/index.mjs";
import { buildGenerated } from "../../scripts/generate-site-textarea.mjs";
import { readFileSync } from "node:fs";

const st = { color: "#111111", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 6, borderColor: "#d0d5dd", borderWidth: 1 };
const w = (o) => ({ id: o.id, name: o.id, text: "", x: 0, y: 0, width: 400, height: 160, visible: true, locked: false, style: st, type: "input", componentId: "input.textarea", catalogType: "TextArea", ...o });
const site = (widgets) => generateSiteFiles({ project: { name: "Démo", description: "Démo", author: "T", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"], interfaces: [{ id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 900 }, widgets }] } });
const read = (g, f) => String(g.files.get(f));

test("le composant est publié : contenu initial dans la page, textarea.js et feuille de style", () => {
  const g = site([w({ id: "msg", text: "Votre message", textArea: { rich: true, html: "<b>Bonjour</b> <mark>le monde</mark>", placeholder: "Écrivez…" } })]);
  const html = read(g, "index.html");
  assert.match(html, /data-ta-site="ta-msg"/);
  assert.match(html, /<b>Bonjour<\/b> <mark>le monde<\/mark>/); // lisible et indexable
  assert.match(html, /<label class="ta-label" id="ta-msg-label" for="ta-msg-fallback">Votre message<\/label>/);
  assert.match(html, /<script src="textarea\.js" defer><\/script>/);
  assert.ok(g.files.has("textarea.js"));
  assert.match(read(g, "site.css"), /\.ta-toolbar/); assert.match(read(g, "site.css"), /\.ta-site/);
  assert.doesNotMatch(read(g, "site.css"), /\.ta-designer/); // éditeur de l'inspecteur exclu
  assert.ok(!g.warnings.some((x) => /non publié/.test(x)), g.warnings.join("|")); // plus d'avertissement « composant non publié »
});

test("un TextArea de type « panel » n'est pas pris pour un conteneur et ne fait pas disparaître ses voisins", () => {
  const g = site([
    w({ id: "zone", type: "panel", x: 0, y: 0, width: 600, height: 300, textArea: { html: "Contenu" } }),
    { ...w({ id: "t", x: 20, y: 20, width: 100, height: 30 }), type: "label", componentId: undefined, catalogType: undefined, text: "Titre voisin" },
  ]);
  const html = read(g, "index.html");
  assert.match(html, /data-ta-site="ta-zone"/); assert.match(html, /Titre voisin/);
  assert.doesNotMatch(html, /<section[^>]*data-wid="zone"/);
});

test("mise en page : alignement vertical, orientation, bordures et effets viennent du moteur du Studio", () => {
  const g = site([w({ id: "a", textArea: { vAlign: "bottom", hAlign: "center", orientation: "vertical-rl", borderStyle: "dashed", borderWidth: 3, borderSides: "b", textEffect: "neon", boxEffect: "shadow", lineHeight: 2, resize: "vertical" } })]);
  const html = read(g, "index.html");
  assert.match(html, /writing-mode:vertical-rl/);
  assert.match(html, /border-bottom:3px dashed/); assert.doesNotMatch(html, /border-left:3px/);
  assert.match(html, /text-shadow:0 0 4px #fff/); assert.match(html, /box-shadow:0 4px 14px/);
  assert.match(html, /line-height:2/); assert.match(html, /resize:vertical/);
});

test("sans JavaScript : une zone modifiable se replie sur un <textarea> natif ; la lecture seule n'en a pas", () => {
  const edit = read(site([w({ id: "e", textArea: { rich: false, html: "Ligne 1<br>Ligne 2", maxLength: 50 } })]), "index.html");
  assert.match(edit, /<textarea class="ta-fallback"[^>]*name="e"[^>]*maxlength="50"[^>]*>Ligne 1\nLigne 2<\/textarea>/);
  const ro = site([w({ id: "r", text: "Lecture", textArea: { readOnly: true, html: "<i>Fixe</i>" } })]);
  const html = read(ro, "index.html");
  assert.doesNotMatch(html, /ta-fallback/); assert.doesNotMatch(html, /data-ta-editable/);
  assert.match(html, /aria-readonly="true"/); assert.match(html, /<i>Fixe<\/i>/);
  assert.doesNotMatch(html, /<label class="ta-label"[^>]* for=/); // pas de « for » vers un élément absent
});

test("contenu piégé : scripts, gestionnaires d'événements et styles dangereux sont retirés ; la configuration ne ferme pas la balise", () => {
  const evil = '<img src=x onerror=alert(1)><script>alert(1)</script><span style="background:url(javascript:alert(1));color:red" onclick="x()">ok</span><a href="javascript:alert(1)">l</a>';
  const g = site([w({ id: "x", text: "</script><b>T</b>", textArea: { html: evil, placeholder: '"><script>alert(2)</script>' } })]);
  const html = read(g, "index.html");
  assert.doesNotMatch(html, /<script>alert/); assert.doesNotMatch(html, /onerror|onclick|javascript:|url\(/i);
  assert.doesNotMatch(html, /<img src=x/); assert.match(html, /color:red/);
  assert.match(html, /&lt;\/script&gt;&lt;b&gt;T&lt;\/b&gt;/);
  assert.deepEqual(html.match(/<script[^>]*>/g), ["<script type=\"application/ld+json\">", "<script src=\"textarea.js\" defer>"]); // aucune balise script issue du contenu
});

test("un ancien projet sans configuration reçoit les valeurs par défaut ; une configuration hors limites est normalisée", () => {
  const html = read(site([w({ id: "old" }), w({ id: "bad", textArea: { padding: 9999, borderColor: "red;x", orientation: "diagonale", tabSize: -4 } })]), "index.html");
  assert.match(html, /data-ta-site="ta-old"/); assert.match(html, /padding:48px/); assert.doesNotMatch(html, /diagonale|9999|red;x/);
});

test("sans TextArea, ni script ni feuille de style supplémentaires", () => {
  const g = site([{ ...w({ id: "t" }), type: "label", componentId: undefined, catalogType: undefined, text: "Bonjour" }]);
  assert.ok(!g.files.has("textarea.js")); assert.doesNotMatch(read(g, "index.html"), /textarea\.js/); assert.doesNotMatch(read(g, "site.css"), /\.ta-toolbar/);
});

test("le script publié est du JavaScript valide, autonome (sans import/export) ; il active l'éditeur, la barre d'outils et le collage nettoyé", () => {
  const g = site([w({ id: "a" })]);
  const js = read(g, "textarea.js");
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /^\s*(import|export)\s/m);
  for (const needle of ["data-ta-site", "berkios:textinput", "sanitizeRichHtml", "tabInsertion", "beforeinput", "paste", "data-ta-cmd"]) assert.ok(js.includes(needle), needle);
});

test("le fichier généré est à jour avec studio/src/model/textarea.ts", () => {
  const current = readFileSync(new URL("../engines/site/textarea.generated.mjs", import.meta.url), "utf8");
  assert.equal(current, buildGenerated());
});

test("le script s'exécute dans un DOM minimal : activation, attribut contenteditable et suppression du repli", () => {
  const g = site([w({ id: "a", textArea: { rich: false, html: "abc", toolbar: false } })]);
  const listeners = {}; let removed = false; const classes = new Set(); const attrs = new Map([["data-ta-config", JSON.stringify({ rich: false, toolbar: false, html: "" })]]);
  const editor = { innerHTML: "abc", classList: { toggle() {}, add() {} }, setAttribute(k, v) { editor[k] = v; }, removeAttribute() {}, addEventListener(t, f) { listeners[t] = f; }, contentEditable: "plaintext-only", querySelector: () => null, contains: () => false };
  const el = (extra = {}) => ({ addEventListener() {}, ...extra });
  const root = {
    getAttribute: (k) => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, v), classList: { add: (c) => classes.add(c) }, dispatchEvent() {},
    querySelector: (sel) => ({ ".ta-editor": editor, ".ta-frame": el(), ".ta-scroll": el(), "textarea.ta-shadow": { value: "" }, ".ta-fallback": { parentNode: { removeChild() { removed = true; } } }, ".ta-status": { textContent: "" } }[sel] ?? null),
  };
  const document = { readyState: "complete", querySelectorAll: () => [root], addEventListener() {} };
  vm.runInNewContext(read(g, "textarea.js"), { document, window: { getSelection: () => ({}) }, setTimeout, CustomEvent: class {}, Array, String, Number, JSON });
  assert.ok(classes.has("ta-js")); assert.ok(removed); assert.equal(editor.contenteditable, "plaintext-only"); assert.ok(listeners.input && listeners.keydown && listeners.paste);
});

test("un clic sur l'étiquette place le curseur dans la zone activée (le repli natif est supprimé)", () => {
  const g = site([w({ id: "lbl", text: "Message", textArea: { html: "x" } })]);
  const js = read(g, "textarea.js");
  assert.match(js, /\.ta-label/); assert.match(js, /label\.removeAttribute\("for"\)/); assert.match(js, /label\.addEventListener\("click"/);
  assert.doesNotThrow(() => new vm.Script(js));
});
