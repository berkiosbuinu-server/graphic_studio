import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cloneProject, createEmptyProject, parseProject, serializeProject } from "../src/model/project.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("la propriété de défilement est enregistrée dans windowSettings et survit à la réouverture", () => {
  const p = createEmptyProject("standalone");
  p.interfaces[0].windowSettings = { scrollable: true, scrollDirection: "horizontal" };
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.equal(back.ok, true);
  if (back.ok) {
    assert.equal(back.project.interfaces[0].windowSettings?.scrollable, true);
    assert.equal(back.project.interfaces[0].windowSettings?.scrollDirection, "horizontal");
  }
  assert.deepEqual(cloneProject(p).interfaces[0].windowSettings, { scrollable: true, scrollDirection: "horizontal" });
});

test("le panneau de l'interface propose la case Défilement et le sens, et le traitement les enregistre", () => {
  assert.match(main, /DÉFILEMENT DE L'INTERFACE/);
  assert.match(main, /check\("scrollable","Activer le défilement de l'interface"\)/);
  assert.match(main, /data-p="iface:scrollDirection"/);
  assert.match(main, /booleanFields = new Set\(\[[^\]]*"scrollable"\]\)/);
  assert.match(main, /field === "scrollDirection"/);
});

test("l'aperçu et l'application affichent le contenu à sa taille naturelle quand le défilement est actif", () => {
  assert.match(main, /function scrollSpec\(\)/);
  assert.match(main, /ws\?\.scrollable !== true\) return null/);
  assert.match(main, /function scrollExtentCanvas\(/);
  // la scène (effectiveCanvas) s'agrandit jusqu'au composant le plus bas / le plus à droite
  assert.match(main, /if \(sc\) return scrollExtentCanvas\(sc\.dir\);\s*const ed = editScrollSpec\(\);\s*return ed \? editorExtentCanvas\(ed\.dir\) : project\.canvas/);
  // le zoom n'ajuste que la largeur (vertical) ou la hauteur (horizontal)
  assert.match(main, /sc\.dir === "vertical" \? body\.clientWidth \/ c\.width : sc\.dir === "horizontal" \? body\.clientHeight \/ c\.height : 1/);
  assert.match(main, /body\.classList\.toggle\("scroll-v", sc\?\.dir === "vertical"\)/);
  assert.match(css, /\.app-body\.scroll-v \{ overflow-x: hidden; overflow-y: scroll; \}/);
  assert.match(css, /\.app-body\.scroll-h \{ overflow-x: scroll; overflow-y: hidden; \}/);
  assert.match(css, /\.app-body\.scroll-b \{ overflow: scroll; \}/);
});

test("l'édition ne change jamais : le défilement ne s'applique qu'à l'aperçu et à l'application", () => {
  assert.match(main, /if \(mode !== "preview" && !appVisible\(\)\) return null;/);
  assert.match(main, /if \(overlayChain\(\) \|\| responsiveOn\(\)\) return null;/);
});

test("les commandes defilement et defiler pilotent l'hôte du Studio, et le réglage du code est annulé en quittant l'aperçu", () => {
  assert.match(main, /case "defilement": \{/);
  assert.match(main, /case "defiler": \{/);
  assert.match(main, /scrollable: iface\.windowSettings\?\.scrollable, scrollDirection: iface\.windowSettings\?\.scrollDirection/);
  assert.match(main, /if \(g\.scrollable === undefined\) delete ws\.scrollable; else ws\.scrollable = g\.scrollable;/);
  assert.match(main, /Le défilement de cette interface est désactivé/);
  assert.match(main, /box\.scrollTo\(opts\)/);
});
