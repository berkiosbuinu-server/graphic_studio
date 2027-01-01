// Exemple examples/berkios-code/1.3/donnees/suivi-stock-datatable.berkios.json : projet valide, scripts sans diagnostic, DataTable rempli et piloté par le code.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";
import { DataTable, DataTableError, renderDataTable, runDataTableOp } from "../src/model/datatable.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/donnees/suivi-stock-datatable.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const iface = project.interfaces[0];
const code: string = iface.script.source;
const widgetById = (id: string) => iface.widgets.find((w: any) => w.id === id);

function makeApp() {
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "", visible: w.visible !== false }]));
  // Les champs de saisie sont vides au départ (leur texte d'origine n'est qu'un indice de saisie).
  for (const id of ["f_nom", "f_prix", "f_qte"]) state.get(id).text = "";
  state.get("f_cat").text = "Bureau";
  const vars = new Map<string, string>(); const errors: string[] = []; const messages: string[] = []; const downloads: [string, string][] = [];
  const dtw = widgetById("stock");
  const table = new DataTable({ selection: dtw.dtSelection, pageSize: dtw.dtPageSize });
  const need = (r: string) => { const s = state.get(r); if (!s) throw new Error(`Composant introuvable : « ${r} »`); return s; };
  const host = {
    has: (r: string) => r.startsWith("$") || state.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : String(need(r).text)),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: () => {}, open: () => {}, beep: () => {}, style: () => {},
    notify: (m: string, k?: string) => { if (k === "error") errors.push(m); else messages.push(m); },
    download: (name: string, content: string) => { downloads.push([name, content]); },
    datatable: (_t: string, op: string, args: string[]) => runDataTableOp(table, op, args),
  } as unknown as ScriptHost;
  const run = (src: string, ev: "click" | "load" | "change" = "click") => { const r = runComponentScriptSource(src, ev, host, code); if (!r.ok) errors.push(r.error ?? "erreur"); return r; };
  const clickButton = (id: string) => run(widgetById(id).script.source);
  const init = () => { const r = runInterfaceScript(code, host); assert.ok(r.ok, r.error); run(dtw.script.source, "load"); };
  return { state, vars, errors, messages, downloads, table, host, run, clickButton, init };
}

test("le projet est valide et le composant DataTable est correctement configuré", () => {
  assert.ok(project, JSON.stringify(parsed.errors));
  const dt = widgetById("stock");
  assert.equal(dt.type, "datatable"); assert.equal(dt.dtSelection, "multiple"); assert.equal(dt.dtPageSize, 10);
  assert.equal(iface.widgets.length, 30);
});

test("tous les scripts (composants et code de l'interface) s'analysent sans diagnostic", () => {
  const interfaceDiag = parseComponentScript(code, { interfaceScope: true } as any).diagnostics;
  assert.deepEqual(interfaceDiag, []);
  for (const w of iface.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: code }).diagnostics, [], w.id);
});

test("démarrage : colonnes typées, 6 lignes JSON, total, tri, cartes de synthèse", () => {
  const app = makeApp(); app.init();
  assert.deepEqual(app.errors, []);
  assert.equal(app.table.rows.length, 6);
  assert.deepEqual(app.table.columns.map((c) => c.type), ["text", "text", "badge", "currency", "number", "badge", "date", "number"]);
  assert.equal(app.table.columns.at(-1)!.hidden, true);
  assert.equal(app.table.sort?.key, "produit");
  assert.deepEqual(app.table.view().rows.map((r) => r.values.produit).slice(0, 2), ["Câble HDMI 2 m", "Casque audio"]);
  assert.equal(app.state.get("k_articles").text, "6");
  assert.equal(app.state.get("k_unites").text, "193");
  assert.equal(app.state.get("k_alertes").text, "3");
  assert.equal(app.state.get("detail").text, "Cliquez sur une ligne pour la sélectionner.");
  const html = renderDataTable(app.table, { id: "stock" });
  assert.ok(html.includes("dt2-badge--red") && html.includes("dt2-badge--amber") && html.includes("Somme") && html.includes("89,90"));
});

test("ajout par formulaire : validations, ligne typée, sélection, cartes mises à jour", () => {
  const app = makeApp(); app.init();
  app.clickButton("b_ajouter");
  assert.equal(app.table.rows.length, 6, "champs vides : rien n'est ajouté"); assert.ok(app.errors.length >= 1); app.errors.length = 0;
  app.state.get("f_nom").text = "Clé USB 64 Go"; app.state.get("f_prix").text = "abc"; app.state.get("f_qte").text = "10";
  app.clickButton("b_ajouter"); assert.match(app.errors.join(" "), /prix doit être un nombre/); assert.equal(app.table.rows.length, 6); app.errors.length = 0;
  app.state.get("f_prix").text = "12,5"; app.state.get("f_qte").text = "-3";
  app.clickButton("b_ajouter"); assert.match(app.errors.join(" "), /négative/); app.errors.length = 0;
  app.state.get("f_qte").text = "3"; app.state.get("f_cat").text = "Audio";
  app.clickButton("b_ajouter");
  assert.deepEqual(app.errors, []);
  assert.equal(app.table.rows.length, 7);
  const added = app.table.rows.at(-1)!;
  assert.equal(added.values.produit, "Clé USB 64 Go"); assert.equal(added.values.prix, 12.5); assert.equal(added.values.stock, 3);
  assert.equal(added.values.etat, "Stock faible"); assert.equal(added.values.alerte, 1); assert.equal(added.values.categorie, "Audio");
  assert.deepEqual(app.table.selectedIds(), [added.id]);
  assert.equal(app.state.get("k_articles").text, "7"); assert.equal(app.state.get("k_alertes").text, "4"); assert.equal(app.state.get("k_unites").text, "196");
  assert.equal(app.state.get("f_nom").text, ""); assert.match(app.state.get("detail").text, /Sélection : Clé USB 64 Go — 3 en stock \(Stock faible\)/);
});

test("+10 au stock : modifie la cellule, le niveau, l'alerte ; refuse sans sélection", () => {
  const app = makeApp(); app.init();
  app.clickButton("b_reappro"); assert.match(app.errors.join(" "), /Sélectionnez d'abord/); app.errors.length = 0;
  app.table.select("r2"); // A-002 Souris : stock 0, rupture
  app.clickButton("b_reappro"); assert.deepEqual(app.errors, []);
  const r = app.table.record("r2").values;
  assert.equal(r.stock, 10); assert.equal(r.etat, "En stock"); assert.equal(r.alerte, 0);
  assert.equal(app.state.get("k_unites").text, "203"); assert.equal(app.state.get("k_alertes").text, "2");
});

test("filtres de niveau, suppression de la sélection, export CSV", () => {
  const app = makeApp(); app.init();
  app.clickButton("b_faible");
  assert.equal(app.table.view().filtered, 2);
  app.clickButton("b_rupture"); assert.deepEqual(app.table.view().rows.map((r) => r.values.ref), ["A-002"]);
  app.clickButton("b_tous"); assert.equal(app.table.view().filtered, 6);
  app.errors.length = 0; app.clickButton("b_suppr"); assert.match(app.errors.join(" "), /Aucune ligne sélectionnée/); app.errors.length = 0;
  app.table.select("r1"); app.table.select("r6");
  app.clickButton("b_suppr"); assert.deepEqual(app.errors, []); assert.equal(app.table.rows.length, 4); assert.equal(app.state.get("k_articles").text, "4");
  app.clickButton("b_csv");
  assert.equal(app.downloads.length, 1); assert.equal(app.downloads[0][0], "stock.csv");
  assert.match(app.downloads[0][1], /^Référence;Produit;Catégorie;Prix;Stock;Niveau;Mis à jour\r\n/);
  assert.equal(app.downloads[0][1].split("\r\n").length, 5);
});

test("génération de 200 articles au hasard : lignes valides, niveaux cohérents, cartes à jour", () => {
  const app = makeApp(); app.init();
  app.clickButton("b_gen");
  assert.deepEqual(app.errors, []);
  assert.equal(app.table.rows.length, 206); assert.equal(app.table.loading, false);
  for (const r of app.table.rows.slice(6)) {
    const q = r.values.stock as number;
    assert.ok(Number.isInteger(q) && q >= 0 && q <= 80, `quantité ${q}`);
    assert.equal(r.values.etat, q === 0 ? "Rupture" : q <= 5 ? "Stock faible" : "En stock");
    assert.equal(r.values.alerte, q <= 5 ? 1 : 0);
    assert.ok((r.values.prix as number) >= 5 && (r.values.prix as number) <= 400);
  }
  assert.equal(app.state.get("k_articles").text, "206");
  assert.equal(new Set(app.table.rows.map((r) => r.values.ref)).size, 206, "références uniques");
  assert.equal(app.table.view().pageCount, 21);
});

test("erreurs de données : message clair et aucune modification partielle du tableau", () => {
  const t = new DataTable(); t.setColumns("a:A:nombre");
  assert.throws(() => runDataTableOp(t, "fill", ['[{"a":1},{"a":"x"}]']), DataTableError);
  assert.equal(t.rows.length, 0);
});
