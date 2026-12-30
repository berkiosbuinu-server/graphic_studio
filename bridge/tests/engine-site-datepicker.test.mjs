// Export site web du composant « Sélecteur de date » (DatePicker) : HTML lisible sans JavaScript, configuration sûre, script et feuille de style publiés.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { generateSiteFiles } from "../engines/site/index.mjs";
import { buildGenerated } from "../../scripts/generate-site-datepicker.mjs";
import { readFileSync } from "node:fs";

const st = { color: "#111111", background: "#ffffff", fontSize: 14, fontWeight: "normal", align: "left", radius: 12, borderColor: "#d0d5dd", borderWidth: 1 };
const w = (o) => ({ id: o.id, name: o.id, text: "", x: 0, y: 0, width: 300, height: 74, visible: true, locked: false, style: st, type: "datepicker", ...o });
const site = (widgets) => generateSiteFiles({ project: { name: "Démo", description: "Démo", author: "T", primaryLanguage: "fr", mainInterfaceId: "home", targets: ["web"], interfaces: [{ id: "home", name: "Accueil", kind: "page", canvas: { width: 900, height: 900 }, widgets }] } });
const read = (g, f) => String(g.files.get(f));

test("les 5 styles sont publiés : HTML, configuration JSON, datepicker.js et feuille de style", () => {
  const g = site(["popup", "inline", "strip", "wheel", "fields"].map((s, i) => w({ id: `d${i}`, dpStyle: s, text: `Date ${i}`, dpValue: "2026-12-25", dpMarks: "2026-12-25|Noël|rouge" })));
  const html = read(g, "index.html");
  for (const s of ["popup", "inline", "strip", "wheel", "fields"]) assert.match(html, new RegExp(`dp2 dp2--${s} `), s);
  assert.equal((html.match(/data-dp-site=/g) ?? []).length, 5); assert.equal((html.match(/data-dp-config/g) ?? []).length, 5);
  assert.match(html, /<script src="datepicker\.js" defer><\/script>/);
  assert.ok(g.files.has("datepicker.js")); assert.match(read(g, "site.css"), /\.dp2 \{/); assert.match(read(g, "site.css"), /\.dp-site \.dp2/);
  assert.doesNotMatch(read(g, "site.css"), /\.w-datepicker/); // règles propres à l'éditeur du Studio exclues
  assert.match(html, /value="25\/12\/2026"/); // lisible sans JavaScript
});

test("sans sélecteur de date, ni script ni feuille de style supplémentaires", () => {
  const g = site([{ ...w({ id: "t" }), type: "label", text: "Bonjour" }]);
  assert.ok(!g.files.has("datepicker.js")); assert.doesNotMatch(read(g, "index.html"), /datepicker\.js/); assert.doesNotMatch(read(g, "site.css"), /\.dp2/);
});

test("la configuration JSON est incorporée sans pouvoir fermer la balise script (titre piégé)", () => {
  const g = site([w({ id: "x", text: "</script><img src=x onerror=alert(1)>", dpStyle: "inline" })]);
  const html = read(g, "index.html");
  assert.doesNotMatch(html, /<img src=x/); assert.equal((html.match(/<script type="application\/json" data-dp-config>/g) ?? []).length, 1);
  const cfg = html.match(/<script type="application\/json" data-dp-config>(.*?)<\/script>/s)[1];
  assert.equal(JSON.parse(cfg).title, "</script><img src=x onerror=alert(1)>"); // restitué à l'identique une fois décodé
});

test("une configuration invalide est signalée et le composant reste publié avec son message", () => {
  const g = site([w({ id: "bad", dpValue: "31/02/2026" }), w({ id: "bad2", dpMin: "2026-12-31", dpMax: "2026-01-01" })]);
  assert.ok(g.warnings.some((x) => /configuration invalide/.test(x)), g.warnings.join("|"));
  assert.match(read(g, "index.html"), /dp2-notice/);
});

test("le script publié est du JavaScript valide, autonome (sans import/export) et contient l'activation", () => {
  const g = site([w({ id: "a" })]);
  const js = read(g, "datepicker.js");
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /^\s*(import|export)\s/m); assert.match(js, /data-dp-site/); assert.match(js, /berkios:datechange/); assert.match(js, /dpDispatch/);
});

test("le script s'exécute avec un DOM minimal : le sélecteur est dessiné et réagit à un clic", () => {
  const g = site([w({ id: "a", dpStyle: "inline", dpMode: "range" })]);
  const js = read(g, "datepicker.js"), html = read(g, "index.html");
  const config = html.match(/<script type="application\/json" data-dp-config>(.*?)<\/script>/s)[1];
  const listeners = {};
  const attrs = {};
  const view = { innerHTML: "", addEventListener: (t, f) => { listeners[t] = f; }, querySelector: () => null };
  const host = { getAttribute: (n) => attrs[n] ?? null, setAttribute: (n, v) => { attrs[n] = v; }, querySelector: (sel) => (sel === "script[data-dp-config]" ? { textContent: JSON.parse(`"${config.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`) } : sel === ".dp-site-view" ? view : null), dispatchEvent: () => true };
  const doc = { readyState: "complete", querySelectorAll: () => [host], addEventListener: () => {} };
  vm.runInNewContext(js, { document: doc, window: { innerWidth: 1000, innerHeight: 800, addEventListener: () => {} }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail; } }, JSON, Math, Number, String, Object, Array, Set, Map, RegExp, Error, Date, parseFloat, parseInt, isNaN });
  assert.match(view.innerHTML, /dp2--inline/); assert.match(view.innerHTML, /data-dp-day=/);
  const day = view.innerHTML.match(/data-dp-day="(\d{4}-\d{2}-\d{2})"/)[1];
  const target = { closest: (sel) => (sel === "[data-dp-act]" ? { getAttribute: (n) => ({ "data-dp-act": "day", "data-dp-val": day })[n] ?? null } : null), getAttribute: () => null };
  listeners.click({ target, preventDefault() {} });
  assert.equal(attrs["data-value"], day, "plage : le clic sur l'arrivée est notifié (data-value = début) et le calendrier reste affiché");
  assert.match(view.innerHTML, /is-start/);
});

test("datepicker.generated.mjs est à jour par rapport à studio/src/model/datepicker.ts et à style.css", () => {
  const current = readFileSync(new URL("../engines/site/datepicker.generated.mjs", import.meta.url), "utf8");
  assert.equal(current, buildGenerated(), "régénérez avec : node scripts/generate-site-datepicker.mjs");
});
