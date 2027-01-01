// Exemple examples/berkios-code/1.3/navigation/atelier-navigation.berkios.json : projet valide, 7 composants de navigation utilisés, liens et scripts corrects.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";
import { parseComponentScript, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/navigation/atelier-navigation.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const all: any[] = project.interfaces.flatMap((i: any) => i.widgets.map((w: any) => ({ ...w, iface: i.id })));
const NAV_IDS = COMPONENT_CATALOG.filter((c) => c.category === "Navigation & menus").map((c) => c.id);

test("projet valide : 5 interfaces, identifiants uniques", () => {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  assert.deepEqual(project.interfaces.map((i: any) => i.name), ["Accueil", "Catalogue", "Produit", "Panier", "Aide"]);
  assert.equal(project.mainInterfaceId, "accueil");
  assert.equal(new Set(all.map((w) => w.id)).size, all.length);
});

test("les 7 composants « Navigation & menus » (tous prêts) sont utilisés", () => {
  assert.equal(NAV_IDS.length, 7);
  for (const id of NAV_IDS) {
    assert.equal(COMPONENT_CATALOG.find((c) => c.id === id)?.status, "ready", `${id} doit être prêt`);
    assert.ok(all.some((w) => w.componentId === id), `${id} absent de l'exemple`);
  }
});

test("chaque interface a ses onglets, son fil d'Ariane et ses boutons précédent/suivant", () => {
  for (const iface of project.interfaces) {
    const ids = all.filter((w) => w.iface === iface.id).map((w) => w.componentId);
    for (const id of ["navigation.tabbar", "navigation.breadcrumb.trail", "navigation.back", "navigation.forward"]) assert.ok(ids.includes(id), `${iface.id} : ${id}`);
  }
});

test("toutes les cibles « @interface » des menus existent ; les cibles « #composant » existent", () => {
  const ifaceIds = new Set(project.interfaces.map((i: any) => i.id));
  const widgetIds = new Set(all.map((w) => w.id));
  let checked = 0;
  for (const w of all) for (const option of w.options ?? []) {
    const target = String(option).split("|")[1]?.trim() ?? "";
    if (target.startsWith("@")) { assert.ok(ifaceIds.has(target.slice(1)), `${w.id} → ${target}`); checked++; }
    if (target.startsWith("#")) { assert.ok(widgetIds.has(target.slice(1)), `${w.id} → ${target}`); checked++; }
  }
  assert.ok(checked >= 20, `${checked} cibles vérifiées`);
});

test("scripts sans diagnostic ; chaque « aller » vise une interface existante", () => {
  const names = project.interfaces.map((i: any) => i.name);
  for (const w of all) {
    if (!w.script?.source) continue;
    assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], w.id);
    for (const m of w.script.source.matchAll(/aller "([^"]+)"/g)) assert.ok(names.includes(m[1]), `${w.id} → ${m[1]}`);
  }
});

test("les boutons de navigation utilisent l'action « open-interface » vers une interface existante", () => {
  const ifaceIds = new Set(project.interfaces.map((i: any) => i.id));
  const goto = all.filter((w) => w.buttonAction?.type === "open-interface");
  assert.ok(goto.length >= 5);
  for (const w of goto) assert.ok(ifaceIds.has(w.buttonAction.targetInterfaceId), w.id);
});

test("la pagination du catalogue pilote le tableau et son script lit la page courante", () => {
  const pg = all.find((w) => w.id === "cat_pagination");
  const table = all.find((w) => w.id === "cat_tableau");
  assert.equal(pg.pageTargetId, "cat_tableau");
  assert.equal(table.tablePagination, true);
  const rows = table.tableRowsText.split("\n").length;
  assert.equal(pg.pageCount, Math.ceil(rows / 8), "autant de pages que de lignes / 8");
  const vars = new Map<string, string>(); const texts = new Map<string, string>([["cat_pagination", "3"], ["cat_info", ""]]);
  const host = {
    has: (r: string) => r.startsWith("$") || texts.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : texts.get(r) ?? ""),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else texts.set(r, v); },
    notify: () => {}, open: () => {}, store: () => {}, recall: () => null, forget: () => {}, style: () => {}, beep: () => {},
  } as unknown as ScriptHost;
  const r = runComponentScriptSource(pg.script.source, "change", host, "");
  assert.equal(r.ok, true, r.error);
  assert.equal(texts.get("cat_info"), `Page 3 sur ${pg.pageCount} — 8 produits par page`);
});
