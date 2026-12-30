// Étape 3 : classeur Excel dans le moteur. Source unique des formules : excel_engine (le même code que le Studio).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BrpEngine } from "../engine.mjs";

const script = (...lines) => ({ language: "berkios", source: lines.join("\n") + "\n" });

function project() {
  return {
    name: "Classeur", mainInterfaceId: "main",
    excelWorkbook: { sheets: [{ name: "Ventes", state: "visible", cells: {
      A1: { type: "n", value: 4 }, A2: { type: "n", value: 3 },
      B1: { type: "n", value: { value: null, formula: "=SUM(A1:A2)" } },
    } }] },
    excelTables: [],
    interfaces: [{ id: "main", name: "Ventes", kind: "page", widgets: [
      { id: "qte", name: "qte", type: "input", text: "Quantité", excelBinding: { sheet: "Ventes", cell: "A1", property: "value", mode: "two-way" } },
      { id: "total", name: "total", type: "label", text: "?", excelBinding: { worksheet: "Ventes", address: "B1", mode: "read" } },
      { id: "etat", name: "etat", type: "label", text: "-" },
      { id: "ecrire", name: "ecrire", type: "button", text: "Écrire", script: script("quand clic", "  cellule-ecrire \"A2\" 10") },
      { id: "lire", name: "lire", type: "button", text: "Lire", script: script("quand clic", '  cellule-lire "B1" "$v"', '  valeur "etat" "B1={$v}"') },
      { id: "sauve", name: "sauve", type: "button", text: "Sauver", script: script("quand clic", "  classeur-enregistrer") },
    ] }],
  };
}

function setup(opts = {}, proj = project()) {
  const out = [];
  const engine = new BrpEngine(proj, (m) => out.push(m), { timers: { setInterval: () => 0, clearInterval: () => {} }, ...opts });
  return { engine, out, proj,
    hello: async () => { engine.receive({ t: "hello", v: 1, client: "test" }); await engine.idle(); },
    click: async (id) => { engine.receive({ t: "event", iface: "main", id, name: "click" }); await engine.idle(); },
    change: async (id, value) => { engine.receive({ t: "event", iface: "main", id, name: "change", value }); await engine.idle(); },
    patches: () => out.filter((m) => m.t === "patch").flatMap((m) => m.ops),
    toasts: () => out.filter((m) => m.t === "cmd" && m.name === "toast").map((m) => m.args),
    text: (id) => engine.tree.get("main", id).text,
    value: (id) => engine.tree.get("main", id).value };
}

test("au démarrage : cellules liées lues, formules recalculées par excel_engine (B1 = SUM(A1:A2) = 7)", async () => {
  const s = setup(); await s.hello();
  assert.equal(s.out[0].t, "init");
  assert.equal(s.value("qte"), "4");
  assert.equal(s.text("total"), "7");
  const ops = s.patches();
  assert.ok(ops.some((o) => o.id === "qte" && o.path === "value" && o.value === "4"));
  assert.ok(ops.some((o) => o.id === "total" && o.path === "text" && o.value === "7"));
});

test("saisie dans un champ lié : la cellule A1 est écrite, B1 recalculé, le total est patché — sans écho sur le champ saisi", async () => {
  const s = setup(); await s.hello(); s.out.length = 0;
  await s.change("qte", "10");
  const total = s.patches().find((o) => o.id === "total");
  assert.ok(total, "le total doit être mis à jour");
  assert.equal(total.value, "13"); // 10 saisi (converti en nombre) + A2 = 3
  assert.ok(!s.patches().some((o) => o.id === "qte"), "le champ saisi ne reçoit pas de patch en écho");
});

test("saisie numérique : virgule décimale acceptée ; un texte non numérique reste du texte (SUM l'ignore)", async () => {
  const s = setup(); await s.hello();
  s.out.length = 0;
  await s.change("qte", "1,5");
  assert.equal(s.text("total"), "4.5");
  assert.equal(s.engine.values.get("qte"), "1,5");
  assert.ok(!s.patches().some((o) => o.id === "qte"), "la saisie de l'utilisateur n'est pas réécrite (« 1,5 » ne devient pas « 1.5 »)");
  await s.change("qte", "abc");
  assert.equal(s.text("total"), "3");
});

test("commande « cellule-ecrire » : écrit A2, formule recalculée, composant lié mis à jour", async () => {
  const s = setup(); await s.hello(); s.out.length = 0;
  await s.click("ecrire");
  assert.equal(s.text("total"), "14");
  assert.deepEqual(s.patches().filter((o) => o.id === "total"), [{ op: "set", iface: "main", id: "total", path: "text", value: "14" }]);
});

test("commande « cellule-lire » : lit la valeur calculée dans une variable", async () => {
  const s = setup(); await s.hello(); await s.click("ecrire"); await s.click("lire");
  assert.equal(s.text("etat"), "B1=14");
});

test("le projet d'origine n'est jamais modifié (le moteur travaille sur une copie)", async () => {
  const s = setup(); await s.hello(); await s.click("ecrire");
  assert.equal(s.proj.excelWorkbook.sheets[0].cells.A2.value, 3);
});

test("enregistrement : refusé avec un message clair sans --workbook-out, écrit avec", async () => {
  const a = setup(); await a.hello(); await a.click("sauve");
  assert.match(a.toasts().at(-1).text, /workbook-out/);
  const out = join(mkdtempSync(join(tmpdir(), "brp-")), "classeur.berkios.json");
  const b = setup({ workbookOut: out }); await b.hello(); await b.click("ecrire"); await b.click("sauve");
  assert.ok(existsSync(out), "le fichier doit être écrit");
});

test("sans classeur importé : les commandes Excel échouent clairement, sans planter", async () => {
  const p = project(); delete p.excelWorkbook;
  p.interfaces[0].widgets = p.interfaces[0].widgets.filter((w) => !w.excelBinding);
  const s = setup({}, p); await s.hello(); await s.click("ecrire");
  assert.equal(s.toasts().at(-1).kind, "error");
});

test("un message client reçu pendant le chargement d'Excel est traité dans l'ordre, une fois prêt", async () => {
  const s = setup();
  s.engine.receive({ t: "hello", v: 1, client: "test" });
  s.engine.receive({ t: "event", iface: "main", id: "ecrire", name: "click" }); // arrive avant la fin du chargement
  await s.engine.idle(); await new Promise((r) => setTimeout(r, 20)); await s.engine.idle();
  assert.equal(s.text("total"), "14");
});
