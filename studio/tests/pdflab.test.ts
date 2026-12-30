// pdfLab v1.0 : commande « pdf », bibliothèque « pdflab » (libraries-repo/libraries/pdflab.bkl) et moteur (../pdflab).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveScriptCommand, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { clearActiveLibraries, setActiveLibraries } from "../src/model/library-registry.ts";
import { inferPermissions, validateLibrary } from "../src/model/libraries.ts";
import { PdfSession } from "../src/pdflab-engine.mjs";

const lib = validateLibrary(JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/pdflab.bkl", import.meta.url), "utf8")));
const pdfreader = validateLibrary(JSON.parse(readFileSync(new URL("../../libraries-repo/libraries/pdfreader.bkl", import.meta.url), "utf8")));
const isBuiltin = (n: string) => resolveScriptCommand(n) !== undefined;

function run(source: string, withLib = true) {
  if (withLib) setActiveLibraries([lib.library!], isBuiltin); else clearActiveLibraries();
  const session = new PdfSession();
  const values = new Map<string, string>(); const calls: string[] = [];
  const host: ScriptHost = {
    has: (r) => r.startsWith("$") || values.has(r), get: (r) => values.get(r) ?? "", set: (r, v) => { values.set(r, v); },
    visibility: () => {}, notify: () => {}, open: () => {},
    pdf: (action, args) => { calls.push(`${action}|${args.join("¦")}`); const out = session.exec(action, args); return typeof out === "string" || typeof out === "number" ? String(out) : undefined; },
  };
  const result = runComponentScriptSource(source, "click", host);
  return { result, values, calls, session };
}

test("la bibliothèque pdflab est valide, déclare ses permissions et ne crée aucun conflit", () => {
  assert.equal(lib.ok, true, lib.errors.join("; "));
  assert.deepEqual(setActiveLibraries([lib.library!], isBuiltin), []);
  clearActiveLibraries();
  const conflicts = setActiveLibraries([pdfreader.library!, lib.library!], isBuiltin);
  assert.deepEqual(conflicts, [], JSON.stringify(conflicts));
  clearActiveLibraries();
  assert.deepEqual(inferPermissions(["pdf titre \"x\""]), ["impression"]);
});

test("commande native pdf : un document complet se construit et se compte", () => {
  const r = run(`quand clic
  pdf nouveau "Rapport"
  pdf titre "Rapport mensuel"
  pdf section "Ventes"
  pdf tableau "Produit;Qté;Prix|Clavier;2;45,00|Souris;1;19,90"
  pdf total "Total;3;109,90"
  pdf graphique "barres" "Jan;Fév;Mar" "10;25;15" "Ventes"
  pdf pages "$n"`, false);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$n"), "1");
  assert.equal(String.fromCharCode(...r.session.bytes!.slice(0, 5)), "%PDF-");
});

test("commandes de bibliothèque : macros FR et EN, arguments facultatifs ignorés", () => {
  const r = run(`quand clic
  pdf-nouveau "Facture"
  pdf-titre "Facture n° 1"
  pdf-texte "Bonjour <b>Awa</b>"
  pdf-puces "un;deux;trois"
  pdf-entete "Société" "" "{date}"
  pdf-numerotation
  pdf-pages "$n"`);
  assert.equal(r.result.ok, true, r.result.error);
  assert.equal(r.values.get("$n"), "1");
  assert.equal(r.session.spec.pageNumbers, true);
  assert.deepEqual(r.session.spec.header, { left: "Société", center: "", right: "{date}" });
  assert.ok(r.calls.includes("nouveau|Facture"));
});

test("une action inconnue ou un argument manquant donne une erreur claire", () => {
  const bad = run(`quand clic
  pdf danser`, false);
  assert.equal(bad.result.ok, false); assert.match(String(bad.result.error), /inconnue/);
  const missing = run(`quand clic
  pdf titre`, false);
  assert.equal(missing.result.ok, false);
});

test("l'hôte sans pdf refuse proprement la commande", () => {
  clearActiveLibraries();
  const host: ScriptHost = { has: () => false, get: () => "", set: () => {}, visibility: () => {}, notify: () => {}, open: () => {} };
  const r = runComponentScriptSource(`quand clic\n  pdf titre "x"`, "click", host);
  assert.equal(r.ok, false); assert.match(String(r.error), /non prise en charge/);
});

test("pdf recu / ticket : reçu A5 et ticket 80 mm avec total calculé, puis partage", async () => {
  const { result, session, calls } = run('pdf recu "Boutique Awa" "0012" "Pain;2;150|Eau;1;100,5" "FCFA" "Espèces" "Merci !"\npdf pages $n');
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(session.spec.pageSize, "A5");
  const table = session.spec.content.find((b: { type: string }) => b.type === "table");
  assert.deepEqual(table.totals, ["TOTAL", "", "", "400,50 FCFA"]);
  assert.equal(calls.length, 2);
  const ticket = run('pdf ticket "Kiosque" "T-9" "Café;3;250"');
  assert.equal(ticket.result.ok, true);
  assert.deepEqual(ticket.session.spec.pageSize, [80 * 2.834645669291339, 200 * 2.834645669291339]);
  assert.ok(ticket.session.build().length > 500);
  assert.throws(() => new PdfSession().exec("recu", ["Boutique", "1", "Pain;x;150"]), /invalide/);
  // Partage : feuille de partage du système quand elle existe (Web Share API), sinon téléchargement.
  const shared: unknown[] = [];
  const g = globalThis as Record<string, unknown>;
  const saved = { navigator: g.navigator, File: g.File };
  Object.defineProperty(globalThis, "navigator", { value: { canShare: () => true, share: async (d: unknown) => { shared.push(d); } }, configurable: true });
  g.File = class { parts: unknown[]; name: string; constructor(parts: unknown[], name: string) { this.parts = parts; this.name = name; } };
  return (async () => {
    try {
      const sess = new PdfSession(); sess.exec("recu", ["B", "1", "A;1;10"]);
      assert.equal(await sess.exec("partager", ["recu.pdf"]), true);
      assert.equal(shared.length, 1);
    } finally {
      Object.defineProperty(globalThis, "navigator", { value: saved.navigator, configurable: true });
      g.File = saved.File;
    }
  })();
});
