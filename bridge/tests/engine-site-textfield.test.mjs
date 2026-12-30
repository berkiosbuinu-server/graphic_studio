// Export site web du composant « Champ de texte simple (TextField) » : même HTML que le Studio, repli sans JavaScript, script sûr.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { generateSiteFiles } from "../engines/site/index.mjs";
import { buildGenerated } from "../../scripts/generate-site-textfield.mjs";
import { readFileSync } from "node:fs";

const st = { color: "#111111", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 8, borderColor: "#cbd5e1", borderWidth: 1 };
const w = (o) => ({ id: o.id, name: o.id, text: "Ville", x: 0, y: 0, width: 300, height: 56, visible: true, locked: false, style: st, type: "input", componentId: "input.textfield", catalogType: "Champ de texte simple (TextField)", ...o });
const site = (widgets) => generateSiteFiles({ project: { name: "Démo", description: "Démo", author: "T", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"], interfaces: [{ id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 600 }, widgets }] } });
const read = (g, f) => String(g.files.get(f));

test("le champ est publié avec le HTML du Studio, textfield.js et la feuille de style", () => {
  const g = site([w({ id: "ville", textField: { helper: "Votre ville", suffix: "RDC", showCounter: true }, validation: { maxLength: 30, required: true, minLength: 2 } })]);
  const html = read(g, "index.html");
  assert.match(html, /data-textfield-root/); assert.match(html, /class="tf-root tf-outlined tf-md tf-label-floating tf-site"/);
  assert.match(html, /<label class="tf-float" for="tf-ville-input">Ville/);
  assert.match(html, /name="ville"/); assert.match(html, /maxlength="30"/); assert.match(html, /minlength="2"/); assert.match(html, /required/);
  assert.match(html, /<span class="tf-suffix">RDC<\/span>/); assert.match(html, /tf-helper/); assert.match(html, /data-tf-counter/);
  assert.match(html, /<script src="textfield\.js" defer><\/script>/);
  assert.ok(g.files.has("textfield.js"));
  assert.match(read(g, "site.css"), /\.tf-float/); assert.match(read(g, "site.css"), /\.tf-site/);
});

test("sans champ de texte, ni script ni feuille de style supplémentaires", () => {
  const g = site([{ ...w({ id: "t" }), type: "label", componentId: undefined, catalogType: undefined, text: "Titre" }]);
  assert.ok(!g.files.has("textfield.js")); assert.doesNotMatch(read(g, "site.css"), /\.tf-float/); assert.doesNotMatch(read(g, "index.html"), /textfield\.js/);
});

test("anciens projets (sans configuration) : champ moderne par défaut ; les autres champs de saisie restent inchangés", () => {
  const g = site([w({ id: "a" }), w({ id: "b", componentId: "input.passwordinput", catalogType: "Champ de mot de passe (PasswordInput)", text: "Mot de passe", y: 80 })]);
  const html = read(g, "index.html");
  assert.match(html, /data-textfield-root/);
  assert.match(html, /<input type="password" placeholder="Mot de passe">/);
  assert.equal((html.match(/data-textfield-root/g) || []).length, 1);
});

test("suggestions : <datalist> native sans JavaScript, retirée par le script au profit de la liste du champ", () => {
  const g = site([w({ id: "c", textField: { suggestions: ["Kinshasa", "Goma"] } })]);
  const html = read(g, "index.html");
  assert.match(html, /list="tf-c-dl"/); assert.match(html, /<datalist id="tf-c-dl"><option value="Kinshasa"><\/option><option value="Goma"><\/option><\/datalist>/);
  assert.match(html, /role="combobox"/);
  assert.match(read(g, "textfield.js"), /removeAttribute\("list"\)/);
});

test("contenu piégé : scripts et attributs dangereux sont neutralisés, la configuration ne ferme pas la balise", () => {
  const evil = '"><script>alert(1)</script>';
  const g = site([w({ id: "x", text: evil, textField: { helper: evil, prefix: evil, placeholder: evil, suggestions: [evil] }, validation: { pattern: evil }, style: { ...st, color: "red;background:url(javascript:1)", fontFamily: evil } })]);
  const html = read(g, "index.html");
  assert.doesNotMatch(html, /<script>alert/); assert.doesNotMatch(html, /url\(javascript/);
  assert.equal((html.match(/<script src=/g) || []).length, 1); // seulement textfield.js (le JSON-LD n'est pas du code)
  assert.doesNotMatch(html, /<script>/);
});

test("le script est valide, autonome et sans export ; le fichier généré est à jour", () => {
  const js = String(site([w({ id: "j" })]).files.get("textfield.js"));
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /^\s*(import|export)\s/m); assert.doesNotMatch(js, /from\s+["']\.\//);
  assert.equal(buildGenerated(), readFileSync(new URL("../engines/site/textfield.generated.mjs", import.meta.url), "utf8"));
});

test("le script s'exécute dans un DOM minimal : le comportement ne dépend pas du Studio", () => {
  const js = String(site([w({ id: "k" })]).files.get("textfield.js"));
  const listeners = {}; let hydrated = 0;
  const root = { closest: () => null, getAttribute: (n) => (n === "data-tf-bound" ? null : JSON.stringify({ transform: "none", suggestions: [] })), setAttribute: () => { hydrated += 1; }, querySelector: () => null, classList: { toggle() {} } };
  const doc = { readyState: "complete", querySelectorAll: () => [root], addEventListener: (n, f) => { listeners[n] = f; } };
  vm.runInNewContext(js, { document: doc, WeakMap, JSON, Array, Number, Event: class {}, setTimeout });
  assert.ok(hydrated >= 1);
});

test("champ de saisie ordinaire de la palette : rendu moderne ; nombre et date inchangés", () => {
  const plain = (o) => ({ ...w({ id: o.id }), componentId: undefined, catalogType: undefined, text: "Saisir une valeur…", ...o });
  const g = site([plain({ id: "p" }), plain({ id: "n", inputKind: "number", y: 70 }), plain({ id: "d", inputKind: "date", y: 140 }), plain({ id: "m", inputKind: "email", y: 210 })]);
  const html = read(g, "index.html");
  assert.equal((html.match(/data-textfield-root/g) || []).length, 2); // texte + e-mail
  assert.match(html, /type="email"/);
  assert.equal((html.match(/<input type="text" placeholder="Saisir une valeur…">/g) || []).length, 2); // nombre et date : rendu générique du site, inchangé
});
