import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createStarterProject, serializeProject, withSyncedInterfaces, type BerkiosProject, type BerkiosWidget } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";
import {
  applyEventScripts, projectWithEventCode, generateEventScripts, previewEventCode, translateEventToCode, quoteScriptText, parseCellStoreKey, GENERATED_BEGIN, GENERATED_END,
} from "../../excel_engine/src/events-to-berkios-code.mjs";

const widget = (id: string, type: string, name: string, extra: Record<string, unknown> = {}): BerkiosWidget =>
  ({ id, type, name, text: "", x: 0, y: 0, width: 120, height: 32, visible: true, locked: false, style: {}, ...extra } as never);

function fixture(status = "enabled"): BerkiosProject {
  const p = createStarterProject("standalone");
  p.widgets.length = 0;
  p.widgets.push(widget("btn1", "button", "btn_valider", { text: "Valider" }), widget("lbl1", "label", "lbl_statut"), widget("txt1", "input", "txt_qte"));
  p.excelWorkbook = { sheets: [{ name: "Ventes", cells: {} }] };
  p.procedures = [{ name: "Marquer", status: "enabled", actions: [{ type: "ui-set-property", componentName: "lbl_statut", property: "text", value: "Enregistré" }, { type: "excel-write", sheet: "Ventes", cell: "c1", value: "validé" }] }];
  p.events = [
    { id: "valider", name: "btn_valider_Click", trigger: "ui.click", componentId: "btn1", status, actions: [{ type: "run-procedure", name: "Marquer" }, { type: "ui-message", message: 'Dit "ok"\nFin' }, { type: "ui-set-property", componentName: "txt_qte", property: "enabled", value: false }] },
    { id: "qte", name: "txt_qte_Change", trigger: "ui.change", componentId: "txt1", status, actions: [{ type: "ui-set-property", componentName: "lbl_statut", property: "visible", value: true }] },
    { id: "start", name: "Workbook_Open", trigger: "application.start", status, actions: [{ type: "excel-write", sheet: "Ventes", cell: "A1", value: 42 }] },
  ];
  return p;
}
const src = (p: BerkiosProject) => withSyncedInterfaces(p);

function hostFor(names: string[]) {
  const values = new Map<string, string>(); const store = new Map<string, string>(); const log: string[] = [];
  const host = {
    has: (r: string) => r.startsWith("$") || names.includes(r), get: (r: string) => values.get(r) ?? "", set: (r: string, v: string) => { values.set(r, v); log.push(`set ${r}=${v}`); },
    visibility: (r: string, m: string) => { log.push(`${m} ${r}`); }, notify: (m: string) => { log.push(`message ${m}`); }, open() {},
    store: (k: string, v: string) => { store.set(k, v); }, recall: (k: string) => store.get(k) ?? null,
    enable: (r: string, on: boolean) => { log.push(`${on ? "activer" : "desactiver"} ${r}`); },
  } as unknown as ScriptHost;
  return { host, values, store, log };
}

test("le code généré est du BERKIOS CODE valide pour le Studio", () => {
  const p = fixture(); const g = generateEventScripts(p, src(p));
  assert.equal(g.components.length, 2); assert.equal(g.interfaces.length, 1);
  for (const c of [...g.components, ...g.interfaces]) {
    const body = c.block.split("\n").filter((l: string) => !l.startsWith("# >>>") && !l.startsWith("# <<<")).join("\n");
    const parsed = parseComponentScript(body, c === g.interfaces[0] ? { scope: "interface" } : {});
    assert.deepEqual(parsed.diagnostics, [], `${c.id}\n${body}`);
  }
});

test("un clic exécute le code généré : procédure développée, cellule mémorisée, message, composant désactivé", async () => {
  const p = fixture(); applyEventScripts(p, src(p));
  const button = src(p).interfaces[0].widgets.find((w) => w.id === "btn1")!;
  const { host, store, log } = hostFor(["lbl_statut", "txt_qte", "btn_valider"]);
  const r = await runComponentScriptSource(button.script!.source, "click", host);
  assert.equal(r.ok, true, r.error);
  assert.equal(store.get("excel:Ventes!C1"), "validé");
  assert.ok(log.includes("set lbl_statut=Enregistré"));
  assert.ok(log.includes('message Dit "ok"\nFin'), "guillemets et retour à la ligne échappés puis décodés");
  assert.ok(log.includes("desactiver txt_qte"));
});

test("« quand chargement » de l'interface écrit la cellule", async () => {
  const { project: p } = projectWithEventCode(fixture());
  const iface = src(p).interfaces[0];
  const { host, store } = hostFor([]);
  const r = runInterfaceScript(iface.script!.source, host);
  assert.equal(r.ok, true, r.error);
  assert.equal(store.get("excel:Ventes!A1"), "42");
});

test("seuls les événements activés sont appliqués ; un événement à valider est prévisualisé mais inerte", () => {
  const p = fixture("needs_review");
  const r = applyEventScripts(p, src(p));
  assert.equal(r.applied, 0);
  assert.ok(src(p).interfaces[0].widgets.every((w) => !w.script));
  assert.equal(src(p).interfaces[0].script, undefined);
  const preview = previewEventCode(p, src(p));
  assert.equal(preview.length, 3);
  assert.match(preview[0].code, /^quand clic\n  # Événement Excel/);
  assert.ok(preview.every((e) => e.status === "needs_review" && e.executable));
});

test("idempotent ; le code de l'utilisateur hors repères est conservé ; désactiver retire le bloc", () => {
  const p = fixture();
  const btn = () => p.widgets.find((w) => w.id === "btn1")!;
  btn().script = { language: "fr", source: '# à moi\nquand clic\n  message "perso"\n' };
  applyEventScripts(p, src(p)); const once = btn().script!.source;
  applyEventScripts(p, src(p));
  assert.equal(btn().script!.source, once);
  assert.ok(once.includes('message "perso"') && once.includes(GENERATED_BEGIN) && once.includes(GENERATED_END));
  (p.events as Array<Record<string, unknown>>)[0].status = "disabled";
  const r = applyEventScripts(p, src(p));
  assert.equal(r.removed, 1);
  assert.equal(btn().script!.source.trim(), '# à moi\nquand clic\n  message "perso"');
  assert.ok(p.widgets.find((w) => w.id === "txt1")!.script?.source.includes(GENERATED_BEGIN), "l'événement qte, resté activé, garde son code");
});

test("cas non traduisibles : composant non résolu, déclencheur sheet.*, action hors liste blanche, procédure non activée", () => {
  const p = fixture();
  const events = p.events as Array<Record<string, unknown>>;
  events.push({ id: "orph", name: "x_Click", trigger: "ui.click", status: "enabled", actions: [{ type: "ui-message", message: "x" }] });
  events.push({ id: "feuille", name: "Worksheet_Change", trigger: "sheet.change", status: "enabled", actions: [{ type: "ui-message", message: "x" }] });
  events.push({ id: "mauvais", name: "m", trigger: "ui.click", componentId: "btn1", status: "enabled", actions: [{ type: "shell", cmd: "calc" }] });
  (p.procedures as Array<Record<string, unknown>>)[0].status = "needs_review";
  const codes = Object.fromEntries(events.map((e) => [e.id as string, translateEventToCode(e, p, src(p))]));
  assert.equal(codes.orph.executable, false); assert.equal(codes.orph.diagnostics[0].code, "EVENT_CODE_COMPONENT_UNRESOLVED");
  assert.equal(codes.feuille.diagnostics[0].code, "EVENT_CODE_TRIGGER_UNSUPPORTED");
  assert.equal(codes.mauvais.executable, false); assert.equal(codes.mauvais.diagnostics[0].code, "EVENT_CODE_INVALID_ACTION");
  assert.ok(codes.valider.diagnostics.some((d) => d.code === "EVENT_CODE_PROCEDURE_NOT_ENABLED"));
  const g = generateEventScripts(p, src(p));
  assert.deepEqual(g.skipped.map((s) => s.eventId).sort(), ["feuille", "mauvais", "orph"]);
});

test("procédures récursives : arrêt net avec diagnostic", () => {
  const p = fixture();
  p.procedures = [{ name: "A", status: "enabled", actions: [{ type: "run-procedure", name: "B" }] }, { name: "B", status: "enabled", actions: [{ type: "run-procedure", name: "A" }] }];
  (p.events as Array<Record<string, unknown>>)[0].actions = [{ type: "run-procedure", name: "A" }];
  const t = translateEventToCode((p.events as object[])[0], p, src(p));
  assert.equal(t.executable, false);
  assert.ok(t.diagnostics.some((d) => d.code === "EVENT_CODE_PROCEDURE_RECURSION"));
});

test("la copie d'export reçoit le code, le projet de travail reste intact", () => {
  const p = fixture(); const before = JSON.stringify(p);
  const { project: copy, report } = projectWithEventCode(p);
  assert.equal(JSON.stringify(p), before);
  assert.equal(report.applied, 3);
  assert.ok(copy.interfaces[0].widgets.find((w) => w.id === "btn1")!.script?.source.includes("stocker"));
  // La sérialisation (ce que reçoit le générateur) garde bien les scripts : widgets de l'interface active et interface principale.
  const sent = JSON.parse(serializeProject(copy)) as BerkiosProject;
  assert.ok(sent.interfaces[0].widgets.find((w) => w.id === "btn1")!.script?.source.includes("stocker"));
  assert.ok(sent.interfaces[0].script?.source.includes("quand chargement"));
});

test("utilitaires : échappements et clé de cellule", () => {
  assert.equal(quoteScriptText('a"b\\c\nd'), '"a\\"b\\\\c\\nd"');
  assert.deepEqual(parseCellStoreKey("excel:Ventes!C1"), { sheet: "Ventes", cell: "C1" });
  assert.equal(parseCellStoreKey("autre:clé"), null);
});

const main = readFileSync(resolve("src/main.ts"), "utf8");
test("le Studio : écran d'activation, export avec code d'événements, cellules « excel: » reliées au classeur", () => {
  assert.match(main, /id="menu-excel-events"/);
  assert.match(main, /id="excel-events-modal"/);
  assert.match(main, /buildEventReview\(project, withSyncedInterfaces\(project\)\)/);
  assert.match(main, /setExcelEventState\(project, eventButton\.dataset\.evId/);
  assert.match(main, /setExcelProcedureState\(project, procButton\.dataset\.procName/);
  assert.match(main, /associateExcelEvent\(project, select\.dataset\.evAssoc/);
  // export : le code des événements est ajouté à une copie, jamais au projet de travail
  assert.match(main, /const exportCopy = project\.events\?\.length \? projectWithEventCode\(project\) : null;\s+const raw = await createBerkiosPackage\(exportCopy \? exportCopy\.project : project\);/);
  assert.match(main, /const cellKey = parseCellStoreKey\(key\);[\s\S]{0,300}setImportedExcelCell\(cellSheet, cellKey\.cell, value\)/);
});
