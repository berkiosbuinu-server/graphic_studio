import test from "node:test";
import assert from "node:assert/strict";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";

test("le catalogue contient 339 composants (321 + 13 composants Site web + 5 styles de sélecteur de date) avec une icône non vide chacun", () => {
  assert.equal(COMPONENT_CATALOG.length, 339);
  assert.ok(COMPONENT_CATALOG.every((item) => item.icon.trim().length > 0));
});

test("les noms de composants du catalogue sont uniques", () => {
  assert.equal(new Set(COMPONENT_CATALOG.map((item) => item.name)).size, COMPONENT_CATALOG.length);
});

test("chaque entrée du registre a un identifiant stable et un statut explicite", () => {
  assert.ok(COMPONENT_CATALOG.every((item) => /^[a-z0-9]+(?:[.][a-z0-9]+)*$/.test(item.id)));
  assert.equal(new Set(COMPONENT_CATALOG.map((item) => item.id)).size, COMPONENT_CATALOG.length);
  assert.ok(COMPONENT_CATALOG.every((item) => ["ready", "preview", "planned"].includes(item.status)));
});

test("les contrôles natifs principaux utilisent une base cohérente", () => {
  assert.equal(COMPONENT_CATALOG.find((item) => item.id === "input.checkbox")?.base, "checkbox");
  assert.equal(COMPONENT_CATALOG.find((item) => item.id === "input.switch")?.base, "checkbox");
  assert.equal(COMPONENT_CATALOG.find((item) => item.id === "input.radio")?.base, "checkbox");
  assert.equal(COMPONENT_CATALOG.find((item) => item.id === "input.dropdown")?.base, "input");
  assert.ok(COMPONENT_CATALOG.filter((item) => item.id.startsWith("chart.")).every((item) => item.base === "panel"));
});

import { LEGACY_COMPONENT_IDS, resolveComponentId } from "../src/model/component-legacy-ids.ts";
import { parseProject, WIDGET_TYPES } from "../src/model/project.ts";

test("chaque composant a une description utile pour l'info-bulle", () => {
  for (const item of COMPONENT_CATALOG) {
    assert.ok(item.description.trim().length >= 15, `description trop courte : ${item.id}`);
    assert.ok(item.description.length <= 120, `description trop longue : ${item.id}`);
  }
});

test("aucun identifiant ne contient de fragment issu d'une suppression d'accent", () => {
  for (const item of COMPONENT_CATALOG) {
    const segs = item.id.split(".").slice(1);
    assert.ok(segs.length >= 1 && segs.length <= 4, item.id);
    assert.ok(segs.every((s) => s.length >= 2 || /^\d+$/.test(s)), `fragment suspect : ${item.id}`);
  }
});

test("les anciens identifiants sont migrés vers des identifiants existants et ne masquent aucun identifiant actuel", () => {
  const ids = new Set(COMPONENT_CATALOG.map((item) => item.id));
  for (const [oldId, newId] of Object.entries(LEGACY_COMPONENT_IDS)) {
    assert.ok(ids.has(newId), `cible inconnue : ${oldId} → ${newId}`);
    assert.ok(!ids.has(oldId), `l'ancien identifiant ${oldId} est encore un identifiant actuel`);
  }
  assert.equal(resolveComponentId("input.champ.de.num.ro.de.t.l.phone"), "input.champ.numero.telephone");
  assert.equal(resolveComponentId("input.textfield"), "input.textfield");
  assert.equal(resolveComponentId("inconnu"), "inconnu");
});

test("les composants natifs déclarent un vrai type et une configuration cohérente", () => {
  for (const item of COMPONENT_CATALOG.filter((c) => c.native)) {
    assert.ok((WIDGET_TYPES as readonly string[]).includes(item.native!), item.id);
    if (item.native === "chart") assert.ok(item.chartKind, `chartKind manquant : ${item.id}`);
  }
  for (const item of COMPONENT_CATALOG.filter((c) => c.chartKind)) assert.equal(item.native, "chart", item.id);
  for (const item of COMPONENT_CATALOG.filter((c) => c.inputKind)) assert.equal(item.native ?? item.base, "input", item.id);
  const byId = (id: string) => COMPONENT_CATALOG.find((c) => c.id === id);
  assert.equal(byId("input.slider")?.native, "slider");
  assert.equal(byId("input.slider")?.status, "ready");
  assert.equal(byId("chart.barchart")?.native, "chart");
  assert.equal(byId("chart.piechart")?.chartKind, "pie");
  const excelIds = [
    "excel.formula.bar", "excel.name.box", "excel.worksheet.tab", "excel.cell.grid",
    "excel.data.validation.list", "excel.slicer", "excel.timeline.filter", "excel.vba.command.button",
    "excel.form.checkbox", "excel.form.option.button", "excel.form.listbox", "excel.form.scrollbar",
    "excel.pivot.table", "excel.chart", "excel.cell.note",
  ];
  for (const id of excelIds) assert.ok(byId(id), `composant Excel manquant : ${id}`);
  assert.equal(COMPONENT_CATALOG.filter((item) => item.category === "Excel & feuilles de calcul").length, 15);
});

test("un projet enregistré avec un ancien componentId est migré à l'ouverture", () => {
  const raw = {
    schemaVersion: "1.3", name: "P", canvas: { width: 800, height: 600 },
    widgets: [{ id: "w1", type: "input", name: "tel", text: "Téléphone", x: 10, y: 10, width: 200, height: 40, componentId: "input.champ.de.num.ro.de.t.l.phone" }],
  };
  const res = parseProject(raw);
  assert.ok(res.ok, res.ok ? "" : res.error);
  if (res.ok) assert.equal(res.project.widgets[0].componentId, "input.champ.numero.telephone");
});

test("chaque composant a une icône qui lui est propre", () => {
  const norm = (s: string) => s.replace(/️/g, "");
  const seen = new Map<string, string>();
  for (const item of COMPONENT_CATALOG) {
    const key = norm(item.icon.trim());
    assert.ok(key.length > 0, `icône vide : ${item.id}`);
    assert.ok(!seen.has(key), `icône ${item.icon} partagée par ${seen.get(key)} et ${item.id}`);
    seen.set(key, item.id);
  }
  assert.equal(seen.size, COMPONENT_CATALOG.length);
});

test("la calculatrice scientifique est un exemple d’application et non un composant", () => {
  assert.ok(!COMPONENT_CATALOG.some((item) => item.id === "utility.calculator.scientific"));
  assert.ok(!COMPONENT_CATALOG.some((item) => item.name === "Calculatrice scientifique"));
});
