// Exemple examples/application/python/analyse-ventes-numpy-pandas.berkios.json :
// BERKIOS CODE + blocs Python (NumPy, pandas) exécutés par le VRAI moteur Python du Bridge (pas de simulation de Python).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";
import { DataTable, runDataTableOp } from "../src/model/datatable.ts";
// @ts-ignore — module JavaScript du Bridge
import { executePython } from "../../bridge/python-engine.mjs";

const hasLibs = ["python3", "python"].some((bin) => spawnSync(bin, ["-c", "import numpy, pandas"]).status === 0);
const raw = readFileSync(new URL("../../examples/application/python/analyse-ventes-numpy-pandas.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const iface = project.interfaces[0];
const code: string = iface.script.source;
const widgetById = (id: string) => iface.widgets.find((w: any) => w.id === id);

function makeApp() {
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "", color: w.style?.color }]));
  for (const id of ["f_produit", "f_montant", "f_qte", "f_expr"]) state.get(id).text = "";
  state.get("f_graine").text = "";
  state.get("f_region").text = "Nord";
  const vars = new Map<string, string>(); const errors: string[] = []; const messages: string[] = [];
  const dtw = widgetById("ventes");
  const table = new DataTable({ selection: dtw.dtSelection, pageSize: dtw.dtPageSize });
  const need = (r: string) => { const s = state.get(r); if (!s) throw new Error(`Composant introuvable : « ${r} »`); return s; };
  const host = {
    has: (r: string) => r.startsWith("$") || state.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : String(need(r).text)),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: () => {}, open: () => {}, beep: () => {}, style: (r: string, prop: string, v: string) => { if (prop === "color") need(r).color = v; },
    notify: (m: string, k?: string) => { if (k === "error") errors.push(m); else messages.push(m); },
    download: () => {},
    datatable: (_t: string, op: string, args: string[]) => runDataTableOp(table, op, args),
    python: (src: string) => executePython({ code: src }),
  } as unknown as ScriptHost;
  const run = async (src: string, ev: "click" | "load" | "change" = "click") => {
    const r: any = runComponentScriptSource(src, ev, host, code);
    const done = r.pending ? await r.pending : r;
    if (!done.ok) errors.push(done.error ?? "erreur");
    return done;
  };
  const clickButton = (id: string) => run(widgetById(id).script.source);
  const init = async () => { const r: any = runInterfaceScript(code, host); if (r.pending) await r.pending; await run(dtw.script.source, "load"); };
  return { state, vars, errors, messages, table, host, run, clickButton, init };
}
const opts = { skip: hasLibs ? false : "Python avec NumPy et pandas requis" } as const;

test("le projet est valide, avec un DataTable et des blocs Python", () => {
  assert.ok(project, JSON.stringify(parsed.errors));
  assert.equal(widgetById("ventes").type, "datatable");
  assert.equal((code.match(/^\s*python\s*:/gm) || []).length, 3);
});

test("tous les scripts s'analysent sans diagnostic (blocs Python compris)", () => {
  assert.deepEqual(parseComponentScript(code, { interfaceScope: true } as any).diagnostics, []);
  for (const w of iface.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: code }).diagnostics, [], w.id);
});

test("démarrage : NumPy génère 300 ventes, pandas calcule, BERKIOS affiche et colore", opts, async () => {
  const app = makeApp(); await app.init();
  assert.deepEqual(app.errors, []);
  assert.equal(app.table.rows.length, 300);
  assert.deepEqual(app.table.columns.map((c) => c.type), ["date", "badge", "text", "currency", "number"]);
  const total = app.table.rows.reduce((s, r: any) => s + Number(r.values.montant), 0);
  const shown = Number(app.state.get("k_total").text.replace(/[^0-9]/g, ""));
  assert.equal(shown, Math.round(total), "le total affiché par pandas = la somme des lignes du tableau");
  assert.match(app.state.get("k_moyenne").text, /€$/);
  assert.ok(["Nord", "Sud", "Est", "Ouest"].includes(app.state.get("k_top").text));
  assert.match(app.state.get("compte").text, /^300 ventes/);
  assert.equal(app.state.get("rapport").text.split("\n").length, 4);
  // La croissance simulée est positive : BERKIOS affiche la tendance en vert.
  assert.match(app.state.get("k_tendance").text, /^▲/);
  assert.equal(app.state.get("k_tendance").color, "#0b7a3e");
  assert.equal(app.table.sort?.key, "date");
  // L'autre branche de la décision BERKIOS (pente négative) : couleur rouge.
  app.vars.set("$pente", "-12.5");
  await app.run("quand clic\n  afficher_resultats");
  assert.equal(app.state.get("k_tendance").text, "▼ -12.5 €/sem.");
  assert.equal(app.state.get("k_tendance").color, "#b42318");
});

test("la graine NumPy rend la génération reproductible", opts, async () => {
  const a = makeApp(); await a.init();
  const b = makeApp(); await b.init();
  assert.equal(a.state.get("k_total").text, b.state.get("k_total").text);
  const c = makeApp(); c.state.get("f_graine").text = "7"; await c.init();
  assert.notEqual(a.state.get("k_total").text, c.state.get("k_total").text);
});

test("ajout : validations BERKIOS, puis recalcul pandas du total", opts, async () => {
  const app = makeApp(); await app.init();
  const avant = Number(app.state.get("k_total").text.replace(/[^0-9]/g, ""));
  await app.clickButton("b_ajouter");
  assert.equal(app.table.rows.length, 300); assert.ok(app.errors.length >= 1); app.errors.length = 0;
  app.state.get("f_produit").text = "Clavier"; app.state.get("f_montant").text = "abc"; app.state.get("f_qte").text = "2";
  await app.clickButton("b_ajouter"); assert.match(app.errors.join(" "), /montant doit être un nombre/); app.errors.length = 0;
  app.state.get("f_montant").text = "1000"; app.state.get("f_qte").text = "0";
  await app.clickButton("b_ajouter"); assert.match(app.errors.join(" "), /au moins 1/); app.errors.length = 0;
  app.state.get("f_qte").text = "2";
  await app.clickButton("b_ajouter");
  assert.deepEqual(app.errors, []);
  assert.equal(app.table.rows.length, 301);
  assert.match(app.state.get("compte").text, /^301 ventes/);
  const apres = Number(app.state.get("k_total").text.replace(/[^0-9]/g, ""));
  assert.ok(Math.abs(apres - avant - 1000) <= 1, `${avant} + 1000 ≈ ${apres}`);
  assert.equal(app.state.get("f_montant").text, "");
});

test("suppression de la sélection puis recalcul ; erreur claire sans sélection", opts, async () => {
  const app = makeApp(); await app.init();
  await app.clickButton("b_suppr");
  assert.match(app.errors.join(" "), /Aucune ligne sélectionnée/); app.errors.length = 0;
  const [first, second] = app.table.rows;
  runDataTableOp(app.table, "select", [String(first.id)]); runDataTableOp(app.table, "select", [String(second.id)]);
  await app.clickButton("b_suppr");
  assert.deepEqual(app.errors, []);
  assert.equal(app.table.rows.length, 298);
  assert.match(app.state.get("compte").text, /^298 ventes/);
});

test("filtre par région (BERKIOS) sur des données produites par Python", opts, async () => {
  const app = makeApp(); await app.init();
  await app.clickButton("b_sud");
  assert.deepEqual(app.errors, []);
  const regions = new Set(app.table.view().rows.map((r: any) => r.values.region));
  assert.deepEqual([...regions], ["Sud"]);
});

test("console pandas : expression évaluée sur le tableau, erreur Python rendue lisible sans casser l'app", opts, async () => {
  const app = makeApp(); await app.init();
  app.state.get("f_expr").text = "len(df[df.region == 'Nord'])";
  await app.clickButton("b_eval");
  assert.deepEqual(app.errors, []);
  const nord = app.table.rows.filter((r: any) => r.values.region === "Nord").length;
  assert.equal(app.state.get("resultat_expr").text, String(nord));
  app.state.get("f_expr").text = "df.colonne_inconnue.sum()";
  await app.clickButton("b_eval");
  assert.deepEqual(app.errors, []);
  assert.match(app.state.get("resultat_expr").text, /^Erreur Python/);
  app.state.get("f_expr").text = "";
  await app.clickButton("b_eval");
  assert.ok(app.errors.length >= 1, "expression vide refusée par « obligatoire »");
});
