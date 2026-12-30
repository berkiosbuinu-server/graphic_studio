import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, parseProject, serializeProject, cloneProject, sanitizeSeo } from "../src/model/project.ts";

test("sanitizeSeo : limites, adresse normalisée, valeurs vides ignorées", () => {
  assert.equal(sanitizeSeo(undefined), undefined);
  assert.equal(sanitizeSeo({ title: "   ", description: "", slug: "---", noindex: false }), undefined);
  const s = sanitizeSeo({ title: "T".repeat(200), description: "d".repeat(500), slug: "Nos Offres Été / 2026 !", noindex: true })!;
  assert.equal(s.title!.length, 70); assert.equal(s.description!.length, 300);
  assert.equal(s.slug, "nos-offres-ete-2026"); assert.equal(s.noindex, true);
  assert.equal(sanitizeSeo({ title: "a\u0000b\n c" })!.title, "a b c");
  assert.equal(sanitizeSeo({ noindex: "true" }), undefined); // seul le booléen true compte
});

test("le référencement d'une page survit à l'enregistrement et à la réouverture", () => {
  const p = createEmptyProject("standalone");
  p.interfaces[0].seo = { title: "Accueil — Ma Boutique", description: "Pagnes de qualité à Kinshasa.", slug: "accueil" };
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.equal(back.ok, true);
  if (back.ok) assert.deepEqual(back.project.interfaces[0].seo, p.interfaces[0].seo);
  assert.deepEqual(cloneProject(p).interfaces[0].seo, p.interfaces[0].seo);
});

test("un fichier projet avec un référencement malformé est nettoyé, sans refuser le projet", () => {
  const p = createEmptyProject("standalone");
  const raw = JSON.parse(serializeProject(p));
  raw.interfaces[0].seo = { title: 42, description: "<b>ok</b>", slug: "../../etc", noindex: "oui", extra: "x" };
  const back = parseProject(raw);
  assert.equal(back.ok, true);
  if (back.ok) assert.deepEqual(back.project.interfaces[0].seo, { description: "<b>ok</b>", slug: "etc" });
});
