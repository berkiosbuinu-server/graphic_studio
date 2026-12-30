import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";
import { SITE_COMPONENTS, SITE_CATEGORY, siteComponentDef, isSiteComponentId } from "../src/model/site-components.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("le catalogue contient la catégorie « Site web » avec tous les composants", () => {
  const items = COMPONENT_CATALOG.filter((c) => c.category === SITE_CATEGORY);
  assert.equal(items.length, SITE_COMPONENTS.length);
  assert.ok(items.length >= 13);
  for (const c of items) { assert.ok(c.description.length > 15, c.id); assert.equal(c.status, "ready"); }
});

test("identifiants, noms et icônes des composants site n'entrent en collision avec aucun autre composant", () => {
  const site = new Set(SITE_COMPONENTS.map((c) => c.id));
  for (const key of ["id", "name", "icon"] as const) {
    const others = new Set(COMPONENT_CATALOG.filter((c) => !site.has(c.id)).map((c) => c[key]));
    const mine = new Set<string>();
    for (const c of SITE_COMPONENTS.map((d) => ({ id: d.id, name: d.name, icon: d.icon }))) {
      assert.ok(!others.has(c[key]), `${key} déjà utilisé : ${c[key]}`);
      assert.ok(!mine.has(c[key]), `${key} dupliqué : ${c[key]}`); mine.add(c[key]);
    }
  }
});

test("chaque composant site a un contenu par défaut, une aide et des options cohérentes", () => {
  for (const c of SITE_COMPONENTS) {
    assert.ok(c.text.length > 2, c.id); assert.ok(c.options.length >= 1, c.id); assert.ok(c.help.length > 10, c.id);
    assert.ok(c.width >= 100 && c.height >= 40, c.id);
    assert.equal(isSiteComponentId(c.id), true); assert.equal(siteComponentDef(c.id)?.id, c.id);
  }
  assert.equal(siteComponentDef("input.textfield"), undefined);
});

test("le bouton WhatsApp par défaut vise le +243 820 586 551", () => {
  assert.equal(siteComponentDef("site.whatsapp")?.options[0], "243820586551");
});

test("le Studio applique les valeurs par défaut, l'aperçu et le panneau de contenu des composants site", () => {
  assert.match(main, /const siteDef = siteComponentDef\(item\.id\)/);
  assert.match(main, /CONTENU DU COMPOSANT SITE WEB/);
  assert.match(main, /isSiteComponentId\(w\.componentId\) && \(w\.type === "panel" \|\| w\.type === "button"\)/);
});
