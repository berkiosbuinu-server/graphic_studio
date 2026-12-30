// Exemple examples/application/python/atelier-facturation-pdf-excel.berkios.json :
// BERKIOS CODE + blocs Python (Pillow, ReportLab, openpyxl) exécutés par le VRAI moteur Python du Bridge.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, existsSync, statSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseProject } from "../src/model/project.ts";
import { parseComponentScript, runComponentScriptSource, runInterfaceScript, type ScriptHost } from "../src/model/component-script.ts";
import { DataTable, runDataTableOp } from "../src/model/datatable.ts";
// @ts-ignore — module JavaScript du Bridge
import { executePython } from "../../bridge/python-engine.mjs";

const python = ["python3", "python"].find((bin) => spawnSync(bin, ["-c", "import PIL, reportlab, openpyxl"]).status === 0);
const raw = readFileSync(new URL("../../examples/application/python/atelier-facturation-pdf-excel.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const iface = project.interfaces[0];
const code: string = iface.script.source;
const widgetById = (id: string) => iface.widgets.find((w: any) => w.id === id);
const opts = { skip: python ? false : "Python avec Pillow, ReportLab et openpyxl requis" } as const;

function makeApp(workdir: string) {
  const state = new Map<string, any>(iface.widgets.map((w: any) => [w.id, { text: w.text ?? "" }]));
  for (const id of ["f_client", "f_designation", "f_qte", "f_prix"]) state.get(id).text = "";
  const vars = new Map<string, string>(); const errors: string[] = []; const messages: string[] = [];
  const tables: Record<string, DataTable> = {};
  for (const id of ["lignes", "factures"]) { const w = widgetById(id); tables[id] = new DataTable({ selection: w.dtSelection, pageSize: w.dtPageSize }); }
  const need = (r: string) => { const s = state.get(r); if (!s) throw new Error(`Composant introuvable : « ${r} »`); return s; };
  const host = {
    has: (r: string) => r.startsWith("$") || state.has(r),
    get: (r: string) => (r.startsWith("$") ? vars.get(r) ?? "" : String(need(r).text)),
    set: (r: string, v: string) => { if (r.startsWith("$")) vars.set(r, v); else need(r).text = v; },
    visibility: () => {}, open: () => {}, beep: () => {}, style: () => {},
    notify: (m: string, k?: string) => { if (k === "error") errors.push(m); else messages.push(m); },
    download: () => {},
    datatable: (t: string, op: string, args: string[]) => runDataTableOp(tables[t], op, args),
    python: (src: string) => executePython({ code: src, workingDirectory: workdir }),
  } as unknown as ScriptHost;
  const run = async (src: string, ev: "click" | "load" | "change" = "click") => {
    const r: any = runComponentScriptSource(src, ev, host, code);
    const done = r.pending ? await r.pending : r;
    if (!done.ok) errors.push(done.error ?? "erreur");
    return done;
  };
  const clickButton = (id: string) => run(widgetById(id).script.source);
  const init = async () => { const r: any = runInterfaceScript(code, host); if (r.pending) await r.pending; await run(widgetById("lignes").script.source, "load"); };
  return { state, vars, errors, messages, tables, run, clickButton, init };
}
const pdfText = (file: string) => spawnSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" });

test("le projet est valide : 2 DataTable, 3 blocs Python pour 3 bibliothèques", () => {
  assert.ok(project, JSON.stringify(parsed.errors));
  assert.equal(widgetById("lignes").type, "datatable"); assert.equal(widgetById("factures").type, "datatable");
  assert.equal((code.match(/^\s*python\s*:/gm) || []).length, 3);
  for (const lib of ["PIL", "reportlab", "openpyxl"]) assert.ok(code.includes(lib), lib);
});

test("tous les scripts s'analysent sans diagnostic (blocs Python compris)", () => {
  assert.deepEqual(parseComponentScript(code, { interfaceScope: true } as any).diagnostics, []);
  for (const w of iface.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source, { interfaceSource: code }).diagnostics, [], w.id);
});

test("démarrage : totaux calculés par BERKIOS (HT 2110, TVA 20 %)", opts, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berkios-fact-")); try {
    const app = makeApp(dir); await app.init();
    assert.deepEqual(app.errors, []);
    assert.equal(app.tables.lignes.rows.length, 2);
    assert.equal(app.state.get("k_ht").text, "2110 €");
    assert.equal(app.state.get("k_ttc").text, "2532 €");
    assert.equal(app.state.get("k_tva").text, "422 €");
    assert.equal(app.state.get("k_lignes").text, "2");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("ajout de ligne : validations, total de ligne, totaux, changement de TVA", opts, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berkios-fact-")); try {
    const app = makeApp(dir); await app.init();
    await app.clickButton("b_ajouter");
    assert.ok(app.errors.length >= 1); assert.equal(app.tables.lignes.rows.length, 2); app.errors.length = 0;
    app.state.get("f_designation").text = "Support"; app.state.get("f_qte").text = "abc"; app.state.get("f_prix").text = "50";
    await app.clickButton("b_ajouter"); assert.match(app.errors.join(" "), /quantité doit être un nombre/); app.errors.length = 0;
    app.state.get("f_qte").text = "3"; app.state.get("f_prix").text = "12,5";
    await app.clickButton("b_ajouter");
    assert.deepEqual(app.errors, []);
    assert.equal(app.tables.lignes.rows.length, 3);
    assert.equal(Number((app.tables.lignes.rows[2] as any).values.total), 37.5);
    assert.equal(app.state.get("k_ht").text, "2147.5 €");
    app.state.get("f_taux").text = "10";
    await app.run(widgetById("f_taux").script.source, "change");
    assert.equal(app.state.get("k_ttc").text, "2362.25 €");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Pillow crée un vrai logo PNG 240×240", opts, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berkios-fact-")); try {
    const app = makeApp(dir); await app.init();
    await app.clickButton("b_logo");
    assert.deepEqual(app.errors, []);
    const logo = app.vars.get("$logo")!;
    assert.equal(path.resolve(logo), path.join(dir, "factures", "logo.png"));
    const head = readFileSync(logo); assert.equal(head.subarray(1, 4).toString(), "PNG");
    assert.equal(head.readUInt32BE(16), 240); assert.equal(head.readUInt32BE(20), 240);
    assert.match(app.state.get("statut").text, /Logo créé/);
    // Entreprise vide : « obligatoire » refuse avant tout appel Python.
    app.state.get("f_entreprise").text = "";
    await app.clickButton("b_logo");
    assert.ok(app.errors.length >= 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("ReportLab : facture PDF numérotée par BERKIOS, avec logo Pillow, lignes et totaux exacts", opts, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berkios-fact-")); try {
    const app = makeApp(dir); await app.init();
    await app.clickButton("b_pdf");
    assert.ok(app.errors.length >= 1, "client obligatoire"); app.errors.length = 0;
    app.state.get("f_client").text = "Société Éclair";
    await app.clickButton("b_logo");
    await app.clickButton("b_pdf");
    assert.deepEqual(app.errors, []);
    assert.equal(app.vars.get("$numero"), "F-2026-0001");
    const pdf = path.join(dir, "factures", "F-2026-0001.pdf");
    assert.ok(existsSync(pdf) && statSync(pdf).size > 1500);
    assert.equal(readFileSync(pdf).subarray(0, 5).toString(), "%PDF-");
    assert.equal(app.tables.factures.rows.length, 1);
    assert.equal((app.tables.factures.rows[0] as any).values.client, "Société Éclair");
    assert.equal(app.state.get("k_numero").text, "F-2026-0001");
    const txt = pdfText(pdf);
    if (txt.status === 0) {
      for (const attendu of ["FACTURE", "F-2026-0001", "Société Éclair", "Atelier Berkios", "Développement applicatif", "Formation BERKIOS", "2 110,00 €", "422,00 €", "2 532,00 €", "TVA 20 %"]) assert.ok(txt.stdout.includes(attendu), `PDF : « ${attendu} » introuvable`);
    }
    // Deuxième facture : le compteur BERKIOS avance, le tableau de suivi grossit.
    await app.clickButton("b_pdf");
    assert.equal(app.vars.get("$numero"), "F-2026-0002");
    assert.equal(app.tables.factures.rows.length, 2);
    assert.ok(existsSync(path.join(dir, "factures", "F-2026-0002.pdf")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("une longue facture déborde proprement sur plusieurs pages", opts, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berkios-fact-")); try {
    const app = makeApp(dir); await app.init();
    app.state.get("f_client").text = "Client volumineux";
    for (let i = 1; i <= 40; i++) {
      app.state.get("f_designation").text = `Article ${i}`; app.state.get("f_qte").text = "1"; app.state.get("f_prix").text = "10";
      await app.clickButton("b_ajouter");
    }
    assert.deepEqual(app.errors, []); assert.equal(app.tables.lignes.rows.length, 42);
    await app.clickButton("b_pdf");
    assert.deepEqual(app.errors, []);
    const info = spawnSync("pdfinfo", [path.join(dir, "factures", "F-2026-0001.pdf")], { encoding: "utf8" });
    if (info.status === 0) assert.match(info.stdout, /Pages:\s+2/);
    assert.equal(app.state.get("k_ht").text, "2510 €");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("openpyxl : classeur Excel avec formules, relu et recalculé", opts, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "berkios-fact-")); try {
    const app = makeApp(dir); await app.init();
    await app.clickButton("b_xlsx");
    assert.deepEqual(app.errors, []);
    const file = path.join(dir, "factures", "lignes.xlsx");
    assert.ok(existsSync(file));
    const check = spawnSync(python!, ["-c", `
from openpyxl import load_workbook
ws = load_workbook(${JSON.stringify(file)}).active
assert ws["A1"].value == "Désignation"
assert ws["D2"].value == "=B2*C2" and ws["B2"].value == 3 and ws["C3"].value == 380
assert ws["A5"].value == "Total HT" and ws["D5"].value == "=SUM(D2:D3)"
assert "20" in ws["A6"].value
print("ok")`], { encoding: "utf8" });
    assert.equal(check.stdout.trim(), "ok", check.stderr);
    assert.match(app.state.get("statut").text, /Classeur Excel créé/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
