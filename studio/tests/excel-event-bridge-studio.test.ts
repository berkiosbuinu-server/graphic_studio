import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assembleProject, splitProject } from "../src/model/project-folder.ts";
import { createStarterProject, parseProject, serializeProject, withSyncedInterfaces, type BerkiosProject, type BerkiosWidget } from "../src/model/project.ts";
import { handleComponentEvent } from "../../excel_engine/src/component-event-bridge.mjs";

const main = readFileSync(resolve("src/main.ts"), "utf8");

const widget = (id: string, type: string, name: string, extra: Record<string, unknown> = {}): BerkiosWidget =>
  ({ id, type, name, text: "", x: 0, y: 0, width: 120, height: 32, visible: true, locked: false, style: {}, ...extra } as never);

/** Projet de Studio : classeur importé, deux composants et deux événements Excel (un activé, un à valider). */
function excelProject(status: "enabled" | "needs_review" = "enabled"): BerkiosProject {
  const p = createStarterProject("standalone");
  p.widgets.length = 0;
  p.widgets.push(
    widget("btn1", "button", "btn_valider", { text: "Valider" }),
    widget("lbl1", "label", "lbl_statut", { text: "" }),
    widget("txt1", "input", "txt_qte", { excelBinding: { worksheet: "Ventes", address: "A1" } }),
  );
  p.excelWorkbook = { sheets: [{ name: "Ventes", cells: { A1: { value: 2, type: "n" }, C1: { value: "", type: "s" } } }] };
  p.events = [
    { id: "valider", name: "btn_valider_Click", trigger: "ui.click", componentName: "btn_valider", componentId: "btn1", status, actions: [{ type: "excel-write", sheet: "Ventes", cell: "C1", value: "validé" }, { type: "ui-set-property", componentName: "lbl_statut", property: "text", value: "Enregistré" }, { type: "ui-message", message: "Terminé" }] },
    { id: "qte", name: "txt_qte_Change", trigger: "ui.change", componentName: "txt_qte", componentId: "txt1", status, actions: [{ type: "ui-set-property", componentName: "lbl_statut", property: "text", value: "Quantité modifiée" }] },
  ];
  p.procedures = [{ name: "Init", status: "needs_review", actions: [] }];
  return p;
}
const reload = (p: BerkiosProject): BerkiosProject => { const r = parseProject(JSON.parse(serializeProject(p))); assert.ok(r.ok); return (r as { project: BerkiosProject }).project; };
const cell = (p: BerkiosProject, address: string) => ((p.excelWorkbook as { sheets: Array<{ cells: Record<string, { value: unknown }> }> }).sheets[0].cells[address]).value;
const find = (p: BerkiosProject, id: string) => withSyncedInterfaces(p).interfaces.flatMap((i) => i.widgets).find((w) => w.id === id)!;

test("le modèle conserve events et procedures à travers serialize → parse", () => {
  const back = reload(excelProject());
  assert.equal(back.events?.length, 2);
  assert.equal(back.events?.[0].id, "valider");
  assert.deepEqual(back.events?.[0].actions, excelProject().events?.[0].actions);
  assert.deepEqual(back.procedures, [{ name: "Init", status: "needs_review", actions: [] }]);
});

test("un projet sans événement Excel ne gagne ni events ni procedures", () => {
  const back = reload(createStarterProject("standalone"));
  assert.equal("events" in back, false);
  assert.equal("procedures" in back, false);
  const junk = parseProject({ ...JSON.parse(serializeProject(createStarterProject("standalone"))), events: ["x", 3, null], procedures: "non" });
  assert.ok(junk.ok);
  if (junk.ok) { assert.equal("events" in junk.project, false); assert.equal("procedures" in junk.project, false); }
});

test("seuls les objets sont gardés dans events", () => {
  const raw = JSON.parse(serializeProject(excelProject()));
  raw.events = [...raw.events, "intrus", 7, null, [1]];
  const r = parseProject(raw);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.project.events?.length, 2);
});

test("le projet modulaire (dossier) conserve events et procedures", () => {
  const files = splitProject(excelProject());
  assert.ok(files["excel/events.json"] && files["excel/procedures.json"]);
  assert.equal("events" in JSON.parse(files["project.json"]), false, "pas de doublon dans les réglages");
  const back = assembleProject(files);
  assert.ok(back.ok);
  if (back.ok) { assert.equal(back.project.events?.length, 2); assert.equal(back.project.procedures?.length, 1); }
});

test("après rechargement, un clic exécute l’événement activé : cellule, composant et message", () => {
  const p = reload(excelProject("enabled"));
  const r = handleComponentEvent(p, withSyncedInterfaces(p), { componentId: "btn1", event: "click" });
  assert.equal(r.status, "ok");
  assert.equal(cell(p, "C1"), "validé");
  assert.equal(find(p, "lbl1").text, "Enregistré");
  assert.deepEqual(r.messages, ["Terminé"]);
  assert.ok(r.changes.some((c) => c.componentId === "lbl1" && c.property === "text"));
});

test("un événement importé non validé n’exécute rien et est signalé", () => {
  const p = reload(excelProject("needs_review"));
  const r = handleComponentEvent(p, withSyncedInterfaces(p), { componentId: "btn1", event: "click" });
  assert.deepEqual(r.pending, ["valider"]);
  assert.equal(cell(p, "C1"), "");
  assert.equal(find(p, "lbl1").text, "");
  assert.deepEqual(r.changes, []);
});

test("un changement sans valeur déclenche ui.change sans réécrire la cellule déjà écrite par le Studio", () => {
  const p = reload(excelProject("enabled"));
  const r = handleComponentEvent(p, withSyncedInterfaces(p), { componentId: "txt1", event: "change" });
  assert.equal(r.status, "ok");
  assert.equal(r.write, null);
  assert.equal(cell(p, "A1"), 2);
  assert.equal(find(p, "lbl1").text, "Quantité modifiée");
});

test("le Studio appelle le pont depuis runWidgetEvents, avec garde-fous", () => {
  assert.match(main, /import \{ handleComponentEvent \} from "\.\.\/\.\.\/excel_engine\/src\/component-event-bridge\.mjs"/);
  assert.match(main, /async function runWidgetEvents\([^)]*\)[^{]*\{\s*if \(!widget \|\| mode !== "preview"\) return;\s*void runExcelEventBridge\(widget, eventName\);/);
  const bridge = main.slice(main.indexOf("async function runExcelEventBridge"), main.indexOf("async function runWidgetEvents"));
  assert.match(bridge, /eventName !== "click" && eventName !== "change"/);
  assert.match(bridge, /!project\.events\?\.length \|\| !importedExcelSheets\(\)\.length \|\| officeAvailable\(\)/);
  assert.match(bridge, /handleComponentEvent\(project, withSyncedInterfaces\(project\), \{ componentId: widget\.id, event: eventName \}\)/);
  assert.doesNotMatch(bridge, /value:/, "aucune valeur transmise : pas de double écriture de la cellule liée");
  assert.match(bridge, /renderCanvas\(\)/);
});
