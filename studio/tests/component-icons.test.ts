import test from "node:test";
import assert from "node:assert/strict";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";
import {
  COMPONENT_ICON_BY_ID, COMPONENT_ICON_NAMES, categoryIcon, categoryIconName, ciIcon, componentIcon, componentIconName, hasComponentIcon,
} from "../src/component-icons.ts";

const canonicalCategories = [...new Set(COMPONENT_CATALOG.map((item) => item.category))];

test("chaque composant du catalogue a une icône dédiée (id exact, pas le repli)", () => {
  const missing = COMPONENT_CATALOG.filter((item) => !COMPONENT_ICON_BY_ID[item.id.toLowerCase()]).map((item) => item.id);
  assert.deepEqual(missing, [], `ids sans icône : ${missing.join(", ")}`);
});

test("toutes les icônes référencées par la table existent", () => {
  const unknown = [...new Set(Object.values(COMPONENT_ICON_BY_ID))].filter((name) => !hasComponentIcon(name));
  assert.deepEqual(unknown, [], `icônes inconnues : ${unknown.join(", ")}`);
});

test("la table ne référence pas d'id absent du catalogue (pas de ligne orpheline)", () => {
  const ids = new Set(COMPONENT_CATALOG.map((item) => item.id.toLowerCase()));
  const orphans = Object.keys(COMPONENT_ICON_BY_ID).filter((id) => !ids.has(id));
  assert.deepEqual(orphans, [], `ids orphelins : ${orphans.join(", ")}`);
});

test("les icônes sont du vrai SVG : aucune icône vide, pas de glyphe texte, couleur héritée", () => {
  for (const name of COMPONENT_ICON_NAMES) {
    const svg = ciIcon(name);
    assert.match(svg, /^<svg [^>]*viewBox="0 0 24 24"/, name);
    assert.match(svg, /stroke="currentColor"/, name);
    assert.match(svg, /<(path|rect|circle|ellipse)\b/, `icône vide : ${name}`);
    assert.doesNotMatch(svg, /<text\b/, name);
    assert.doesNotMatch(svg, /#[0-9a-f]{3,6}/i, `couleur codée en dur dans ${name} (casse le thème sombre)`);
  }
});

test("les balises SVG sont bien formées (équilibre des attributs et des guillemets)", () => {
  for (const name of COMPONENT_ICON_NAMES) {
    const svg = ciIcon(name);
    assert.equal((svg.match(/"/g) ?? []).length % 2, 0, `guillemets déséquilibrés : ${name}`);
    assert.doesNotMatch(svg, /undefined|NaN/, name);
    assert.equal((svg.match(/<svg/g) ?? []).length, 1, name);
    assert.equal((svg.match(/<\/svg>/g) ?? []).length, 1, name);
  }
});

test("les composants proches se distinguent : peu de doublons d'icône dans une même catégorie", () => {
  const perCategory = new Map<string, Map<string, number>>();
  for (const item of COMPONENT_CATALOG) {
    const name = componentIconName(item);
    const counts = perCategory.get(item.category) ?? new Map<string, number>();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    perCategory.set(item.category, counts);
  }
  for (const [category, counts] of perCategory) {
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    assert.ok(counts.size / total >= 0.7, `${category} : ${counts.size} icônes différentes pour ${total} composants`);
  }
});

test("un composant inconnu retombe sur son type natif, puis des mots-clés, puis sa catégorie", () => {
  assert.equal(componentIconName({ id: "ext.truc.inconnu", native: "chart" }), "chart");
  assert.equal(componentIconName({ id: "ext.camembert.stats", name: "Camembert des ventes" }), "pie");
  assert.equal(componentIconName({ id: "ext.zzz", name: "Zzz", category: "Site web" }), "globe");
  assert.equal(componentIconName({ id: "ext.zzz", name: "Zzz", category: "Catégorie inconnue" }), "puzzle");
  assert.match(componentIcon({ id: "ext.zzz" }), /<svg /);
});

test("toutes les catégories du catalogue ont une icône de catégorie dédiée", () => {
  for (const category of canonicalCategories) {
    assert.notEqual(categoryIconName(category), "puzzle", `catégorie sans icône : ${category}`);
    assert.match(categoryIcon(category), /<svg /);
  }
  for (const category of ["Actions", "Navigation", "Retours & notifications", "Texte & contenu", "Médias"]) {
    assert.notEqual(categoryIconName(category), "puzzle", category);
  }
});

test("un nom d'icône inconnu ne produit jamais de glyphe texte", () => {
  const svg = ciIcon("n-existe-pas");
  assert.match(svg, /<path /);
  assert.doesNotMatch(svg, /<text|[▦⠿×✕]/);
});
