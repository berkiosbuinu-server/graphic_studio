// DataTable (v0.7.307) : les commandes « dt-* » exécutées par le vrai interpréteur BERKIOS CODE.
import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS, runComponentScriptSource, type ScriptHost } from "../src/model/component-script.ts";
import { DataTable, runDataTableOp } from "../src/model/datatable.ts";

function run(lines: string | string[], opts: { initial?: Record<string, string>; table?: DataTable; noHost?: boolean } = {}) {
  const values = new Map<string, string>(Object.entries(opts.initial ?? {}));
  const table = opts.table ?? new DataTable();
  const host: ScriptHost = {
    has: (ref) => ref.startsWith("$") || values.has(ref) || ref === "Ventes",
    get: (ref) => values.get(ref) ?? "",
    set: (ref, v) => { values.set(ref, v); },
    visibility: () => {}, notify: () => {}, open: () => {}, beep: () => {},
    ...(opts.noHost ? {} : { datatable: (_t: string, op: string, args: string[]) => runDataTableOp(table, op, args) }),
  };
  const body = (Array.isArray(lines) ? lines : [lines]).map((l) => `  ${l}`).join("\n");
  const result = runComponentScriptSource(`quand clic\n${body}`, "click", host);
  return { result, values, table };
}
const ok = (lines: string | string[], opts: Parameters<typeof run>[1] = {}) => { const r = run(lines, opts); assert.equal(r.result.ok, true, r.result.error); return r; };
const fails = (lines: string | string[], re: RegExp, opts: Parameters<typeof run>[1] = {}) => { const r = run(lines, opts); assert.equal(r.result.ok, false); assert.match(r.result.error ?? "", re); };

test("catalogue : 32 commandes, alias français et anglais, catégorie documentée", () => {
  const list = EXTRA_COMMANDS.filter((c) => c.category === "Tableau de données");
  assert.equal(list.length, 32);
  for (const c of list) { assert.ok(c.names[0].startsWith("dt-") || c.names[0] === "dt-page"); assert.ok(c.names.some((n) => n.startsWith("datatable-")), c.id); assert.ok(c.summary.length > 20); }
});

test("script : colonnes, remplissage JSON, ajout avec interpolation, calculs, tri, export", () => {
  const { values, table } = ok([
    'dt-colonnes "Ventes" "produit:Produit, qte:Qté:nombre, prix:Prix:monnaie:EUR"',
    `dt-remplir "Ventes" '[{"produit":"Stylo","qte":10,"prix":1.5},{"produit":"Cahier","qte":4,"prix":3}]'`,
    'dt-ajouter "Ventes" "{$nom}" 7 "2,25"',
    'dt-derniere-ligne "Ventes" "$id"',
    'dt-compter "Ventes" "$n"',
    'dt-calculer "Ventes" "$somme" qte somme',
    'dt-trier "Ventes" prix decroissant',
    'dt-valeur "Ventes" "#1" produit "$premier"',
    'dt-exporter "Ventes" "$csv" csv',
  ], { initial: { $nom: "Gomme" } });
  assert.equal(table.rows.length, 3);
  assert.equal(values.get("$id"), "r3"); assert.equal(values.get("$n"), "3"); assert.equal(values.get("$somme"), "21");
  assert.equal(values.get("$premier"), "Stylo"); // « #1 » = position dans l'ordre d'ajout
  assert.match(values.get("$csv") ?? "", /^Produit;Qté;Prix\r\nCahier;4;3\r\nGomme;7;2.25\r\nStylo;10;1.5$/);
});

test("script : JSON lu depuis une variable, recherche, filtre, sélection, suppression", () => {
  const { values, table } = ok([
    'dt-colonnes "Ventes" "n:Nom, v:Valeur:nombre"',
    'dt-remplir "Ventes" "$json"',
    'dt-option "Ventes" selection multiple',
    'dt-filtrer "Ventes" v ">5"',
    'dt-compter "Ventes" "$f"',
    'dt-selectionner "Ventes" tout',
    'dt-selection "Ventes" "$sel"',
    'dt-supprimer-selection "Ventes" "$sup"',
    'dt-filtres-effacer "Ventes"',
    'dt-compter "Ventes" "$reste" total',
  ], { initial: { $json: '[{"n":"a","v":3},{"n":"b","v":9},{"n":"c","v":12}]' } });
  assert.equal(values.get("$f"), "2"); assert.equal(values.get("$sel"), "r2,r3"); assert.equal(values.get("$sup"), "2"); assert.equal(values.get("$reste"), "1");
  assert.equal(table.rows[0].values.n, "a");
});

test("script : CSV, pagination, pied, options, chargement", () => {
  const { values, table } = ok([
    'dt-importer-csv "Ventes" "Ville;Habitants\\nLagos;15000000\\nKinshasa;17000000\\nAbidjan;6000000"',
    'dt-taille-page "Ventes" 2', 'dt-page "Ventes" suivante', 'dt-page-info "Ventes" "$p"',
    'dt-pied "Ventes" Habitants somme', 'dt-option "Ventes" densite compacte', 'dt-chargement "Ventes" vrai',
  ]);
  assert.equal(table.rows.length, 3); assert.equal(values.get("$p"), "2/2"); assert.equal(table.footer.Habitants, "sum");
  assert.equal(table.options.density, "compact"); assert.equal(table.loading, true);
});

test("script : erreurs lisibles (colonne inconnue, type, hôte absent, arguments)", () => {
  fails(['dt-colonnes "Ventes" "a:A:nombre"', 'dt-ajouter "Ventes" "abc"'], /pas un nombre/);
  fails(['dt-colonnes "Ventes" "a:A"', 'dt-trier "Ventes" zz'], /Colonne introuvable/);
  fails('dt-colonnes "Ventes" "a:A:bizarre"', /Type de colonne inconnu/);
  fails('dt-vider "Ventes"', /pas pris en charge/, { noHost: true });
  fails('dt-vider "Inexistant"', /./);
  fails('dt-colonnes "Ventes"', /./);
  fails(['dt-colonnes "Ventes" "a:A"', 'dt-selectionner "Ventes" tout'], /désactivée/);
});

test("script : un argument de colonne ou de ligne peut venir d'un composant (liste déroulante), une vraie colonne l'emporte", () => {
  const { table, values } = ok([
    'dt-colonnes "Ventes" "nom:Nom, stock:Stock:nombre"',
    'dt-remplir "Ventes" \'[{"nom":"b","stock":2},{"nom":"a","stock":9}]\'',
    'dt-trier "Ventes" "Choix" decroissant',   // « Choix » est un composant contenant « stock »
    'dt-valeur "Ventes" "Ligne" stock "$v"',    // « Ligne » est un composant contenant « r2 »
    'dt-largeur "Ventes" nom 150',
  ], { initial: { Choix: "stock", Ligne: "r2" } });
  assert.equal(table.sort?.key, "stock"); assert.equal(table.sort?.dir, "desc");
  assert.equal(values.get("$v"), "9"); assert.equal(table.columns[0].width, 150);
  // « stock » est à la fois une colonne et un composant : la colonne gagne
  const r = ok(['dt-colonnes "Ventes" "nom:Nom, stock:Stock:nombre"', 'dt-trier "Ventes" stock'], { initial: { stock: "nom" } });
  assert.equal(r.table.sort?.key, "stock");
});
