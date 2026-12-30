// DataTable (v0.7.307) : moteur pur — colonnes typées, remplissage par code, tri, recherche, filtres, pagination, sélection, agrégats, export, rendu.
import test from "node:test";
import assert from "node:assert/strict";
import { DataTable, DataTableError, parseColumns, parseCsv, renderDataTable, runDataTableOp, badgeColor } from "../src/model/datatable.ts";

const COLS = "ref:Référence, produit:Produit, etat:Statut:badge, prix:>Prix:monnaie:EUR, stock:Stock:nombre, dispo:Dispo:booleen, taux:Taux:pourcentage:1, ech:Échéance:date, avanc:Avancement:progression";
const DATA = [
  { ref: "A-001", produit: "Clavier", etat: "Payé", prix: 25, stock: 12, dispo: true, taux: 12.5, ech: "2026-12-31", avanc: 40 },
  { ref: "A-002", produit: "Souris", etat: "En attente", prix: "12,5", stock: "3", dispo: "non", taux: 5, ech: "05/01/2027", avanc: 100 },
  { ref: "A-003", produit: "Écran", etat: "Annulé", prix: 140, stock: 0, dispo: false, taux: 20, ech: "2026-01-15", avanc: 0 },
  { ref: "A-004", produit: "Câble HDMI", etat: "Payé", prix: 9.9, stock: 150, dispo: true, taux: 0, ech: null, avanc: 75 },
];
const make = (opts = {}) => { const t = new DataTable(opts); t.setColumns(COLS); t.setRows(DATA as unknown[]); return t; };
const fails = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: unknown) => e instanceof DataTableError && re.test(e.message));

test("colonnes : texte compact, alignement, devise, décimales, types et erreurs", () => {
  const cols = parseColumns(COLS);
  assert.equal(cols.length, 9);
  assert.deepEqual(cols.map((c) => c.type), ["text", "text", "badge", "currency", "number", "boolean", "percent", "date", "progress"]);
  assert.equal(cols[3].align, "right"); assert.equal(cols[3].label, "Prix"); assert.equal(cols[3].currency, "EUR");
  assert.equal(cols[6].decimals, 1);
  assert.deepEqual(parseColumns("nom, ville").map((c) => [c.key, c.label, c.type]), [["nom", "Nom", "text"], ["ville", "Ville", "text"]]);
  fails(() => parseColumns("a:A:inconnu"), /Type de colonne inconnu/);
  fails(() => parseColumns("a, a"), /double/);
  fails(() => parseColumns("__proto__"), /interdit/);
  fails(() => parseColumns("1abc"), /invalide/);
  const json = parseColumns('[{"key":"etat","label":"État","type":"badge","badges":{"Ouvert":"vert","Clos":"gris"},"width":120},{"cle":"prix","type":"devise","devise":"cdf","decimales":0}]');
  assert.equal(json[0].width, 120); assert.deepEqual(json[0].badges, { Ouvert: "green", Clos: "gray" });
  assert.equal(json[1].currency, "CDF"); assert.equal(json[1].decimals, 0);
});

test("remplissage : objets, listes, conversions de types, identifiants, CSV", () => {
  const t = make();
  assert.equal(t.rows.length, 4);
  assert.equal(t.rows[1].values.prix, 12.5); assert.equal(t.rows[1].values.stock, 3); assert.equal(t.rows[1].values.dispo, false);
  assert.equal(t.rows[1].values.ech, "2027-01-05"); assert.equal(t.rows[3].values.ech, null);
  assert.deepEqual(t.rows.map((r) => r.id), ["r1", "r2", "r3", "r4"]);
  const l = new DataTable(); l.setColumns("a:A, b:B:nombre");
  assert.equal(l.setRows('[["x", 1], ["y", "2,5"]]'), 2);
  assert.equal(l.rows[1].values.b, 2.5);
  fails(() => l.setRows('[{"b":"abc"}]'), /pas un nombre/);
  fails(() => l.setRows("pas du json"), /JSON invalide/);
  fails(() => l.setRows('{"a":1}'), /tableau JSON/);
  fails(() => l.setRows('[{"id":"z","a":1},{"id":"z","a":2}]'), /double/);
  // colonnes déduites quand aucune n'est définie
  const auto = new DataTable(); auto.setRows([{ nom: "Ada", age: 36, actif: true }, { nom: "Linus", age: 55, actif: false }]);
  assert.deepEqual(auto.columns.map((c) => [c.key, c.type]), [["nom", "text"], ["age", "number"], ["actif", "boolean"]]);
  const noCols = new DataTable(); fails(() => noCols.setRows("[[1,2]]"), /définissez d'abord les colonnes/);
  // CSV : entête → colonnes ; guillemets, séparateur « ; », nombres décimaux français
  const csv = new DataTable();
  assert.equal(csv.setCsv('Nom;Montant;Note\r\n"Dupont; Jean";12,5;"dit ""JD"""\r\nMartin;8;\r\n'), 2);
  assert.deepEqual(csv.columns.map((c) => [c.key, c.type]), [["Nom", "text"], ["Montant", "number"], ["Note", "text"]]);
  assert.equal(csv.rows[0].values.Nom, "Dupont; Jean"); assert.equal(csv.rows[0].values.Montant, 12.5); assert.equal(csv.rows[0].values.Note, 'dit "JD"');
  assert.deepEqual(parseCsv("a,b\n1,2"), [["a", "b"], ["1", "2"]]);
  fails(() => parseCsv('a;"b'), /guillemet/);
});

test("ajout, modification, suppression, vidage", () => {
  const t = make();
  const id = t.addRow(["A-005", "Hub USB", "Payé", 30, 8, "oui", 1, "2027-02-01", 10]);
  assert.equal(id, "r5"); assert.equal(t.lastId, "r5"); assert.equal(t.rows.length, 5);
  assert.equal(t.addRow({ id: "special", ref: "Z", produit: "Objet" }), "special");
  fails(() => t.addRow({ id: "special" }), /déjà utilisé/);
  fails(() => t.addRow([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), /Trop de valeurs/);
  t.setValue("r1", "stock", "99"); assert.equal(t.record("r1").values.stock, 99);
  t.setValue("#2", "Prix", "13,25"); assert.equal(t.record("r2").values.prix, 13.25);
  fails(() => t.setValue("r1", "inconnue", "x"), /Colonne introuvable/);
  fails(() => t.setValue("zz", "stock", "1"), /Ligne introuvable/);
  t.removeRow("r1"); assert.equal(t.rows.length, 5);
  t.clear(); assert.equal(t.rows.length, 0); assert.equal(t.view().filtered, 0);
  const nocol = new DataTable(); fails(() => nocol.addRow(["x"]), /colonnes/);
});

test("tri : nombres, texte accentué, dates, vides toujours en bas, bascule asc/desc", () => {
  const t = make();
  t.setSort("prix", "asc"); assert.deepEqual(t.view().rows.map((r) => r.values.ref), ["A-004", "A-002", "A-001", "A-003"]);
  t.setSort("prix", "desc"); assert.deepEqual(t.view().rows.map((r) => r.values.ref), ["A-003", "A-001", "A-002", "A-004"]);
  t.setSort("produit", "asc"); assert.deepEqual(t.view().rows.map((r) => r.values.produit), ["Câble HDMI", "Clavier", "Écran", "Souris"]);
  t.setSort("ech", "asc"); assert.deepEqual(t.view().rows.map((r) => r.values.ref), ["A-003", "A-001", "A-002", "A-004"]);
  t.setSort("ech", "desc"); assert.equal(t.view().rows.at(-1)!.values.ref, "A-004");
  t.setSort(null); assert.deepEqual(t.view().rows.map((r) => r.id), ["r1", "r2", "r3", "r4"]);
  t.setSort("stock"); assert.equal(t.sort!.dir, "asc"); t.setSort("stock"); assert.equal(t.sort!.dir, "desc");
  const cols = parseColumns('[{"key":"a","sortable":false}]'); const nt = new DataTable(); nt.columns = cols;
  fails(() => nt.setSort("a"), /pas triable/);
});

test("recherche (sans accents ni casse, tous les mots), filtres numériques et booléens, pagination", () => {
  const t = make({ pageSize: 2 });
  t.setQuery("ecran"); assert.deepEqual(t.view().rows.map((r) => r.values.ref), ["A-003"]);
  t.setQuery("PAYE clav"); assert.deepEqual(t.view().rows.map((r) => r.values.ref), ["A-001"]);
  t.setQuery("");
  t.setFilter("prix", ">20"); assert.equal(t.view().filtered, 2);
  t.setFilter("prix", ">=9,9"); assert.equal(t.view().filtered, 4);
  t.setFilter("prix", "!=25"); assert.equal(t.view().filtered, 3);
  t.setFilter("prix", ""); t.setFilter("dispo", "oui"); assert.deepEqual(t.view().rows.map((r) => r.values.ref), ["A-001", "A-004"]);
  t.clearFilters(); assert.equal(t.view().filtered, 4);
  assert.equal(t.view().pageCount, 2);
  t.goToPage(1); assert.deepEqual([t.view().from, t.view().to, t.view().rows.length], [3, 4, 2]);
  t.goToPage(99); assert.equal(t.view().page, 1);
  t.setQuery("zzz"); assert.deepEqual([t.view().filtered, t.view().pageCount, t.view().from, t.view().to], [0, 1, 0, 0]);
  t.setQuery(""); t.setPageSize(0); assert.equal(t.view().rows.length, 4); assert.equal(t.view().pageCount, 1);
  fails(() => t.setPageSize(-1), /Taille de page/);
  // supprimer la dernière ligne d'une dernière page ramène à la page précédente
  const p = make({ pageSize: 2 }); p.goToPage(1); p.removeRow("r3"); p.removeRow("r4"); assert.equal(p.view().page, 0);
});

test("sélection : aucune / simple / multiple, tout, suppression des sélectionnées", () => {
  const t = make();
  assert.equal(t.select("r1"), false); // désactivée par défaut
  t.options.selection = "single";
  t.select("r1"); t.select("r2"); assert.deepEqual(t.selectedIds(), ["r2"]);
  t.options.selection = "multiple";
  t.select("r1"); t.select("r3"); assert.deepEqual(t.selectedIds(), ["r1", "r2", "r3"]);
  t.select("r2", false); assert.deepEqual(t.selectedIds(), ["r1", "r3"]);
  t.selectAll(true); assert.equal(t.selected.size, 4);
  t.selectAll(false); assert.equal(t.selected.size, 0);
  t.select("r1"); t.select("r4"); assert.equal(t.removeSelected(), 2); assert.deepEqual(t.rows.map((r) => r.id), ["r2", "r3"]);
  t.options.selection = "none"; fails(() => t.selectAll(true), /désactivée/);
});

test("agrégats : somme, moyenne, min, max, compter sur les lignes filtrées ; refus sur texte", () => {
  const t = make();
  assert.equal(t.aggregate("prix", "sum"), 187.4);
  assert.equal(t.aggregate("stock", "avg"), (12 + 3 + 0 + 150) / 4);
  assert.equal(t.aggregate("prix", "min"), 9.9); assert.equal(t.aggregate("prix", "max"), 140);
  assert.equal(t.aggregate("ech", "count"), 3);
  t.setFilter("etat", "payé"); assert.equal(t.aggregate("prix", "sum"), 34.9); assert.equal(t.aggregate("prix", "sum", "all"), 187.4);
  fails(() => t.aggregate("produit", "sum"), /colonne numérique/);
});

test("export CSV (guillemets, séparateur) et JSON, respectant filtre et tri", () => {
  const t = new DataTable(); t.setColumns("n:Nom, v:Valeur:nombre"); t.setRows([{ n: 'A;"B"', v: 2 }, { n: "C", v: 1 }]);
  t.setSort("v", "asc");
  assert.equal(t.toCsv(), 'Nom;Valeur\r\nC;1\r\n"A;""B""";2');
  assert.deepEqual(JSON.parse(t.toJson()), [{ id: "r2", n: "C", v: 1 }, { id: "r1", n: 'A;"B"', v: 2 }]);
  t.setQuery("C"); assert.equal(JSON.parse(t.toJson()).length, 1); assert.equal(JSON.parse(t.toJson("all")).length, 2);
});

test("commandes (runDataTableOp) : chaîne complète pilotée par code", () => {
  const t = new DataTable();
  const run = (op: string, ...a: string[]) => runDataTableOp(t, op, a);
  run("columns", "nom:Nom, qte:Quantité:nombre, prix:Prix:monnaie:USD");
  assert.equal(run("fill", '[{"nom":"Vis","qte":10,"prix":0.5},{"nom":"Écrou","qte":5,"prix":0.25}]'), "2");
  assert.equal(run("add", "Rondelle", "7", "0,1"), "r3"); assert.equal(run("last-id"), "r3");
  run("set", "r1", "qte", "11"); assert.equal(run("value", "r1", "qte"), "11");
  assert.equal(run("count", "total"), "3");
  assert.equal(run("calc", "qte", "somme"), "23");
  assert.equal(run("calc", "prix", "moyenne"), "0.283333333333");
  run("sort", "qte", "decroissant"); assert.equal(t.view().rows[0].id, "r1");
  run("search", "ecrou"); assert.equal(run("count", "filtre"), "1"); run("filter-clear"); assert.equal(run("count"), "3");
  run("option", "selection", "multiple"); run("select", "r1"); run("select", "r2"); assert.equal(run("selection"), "r1,r2");
  assert.equal(run("selection-value", "nom"), "Vis");
  run("select", "tout"); assert.equal(run("count", "selection"), "3"); run("select", "aucun");
  assert.equal(JSON.parse(run("row", "r2") as string).nom, "Écrou");
  run("page-size", "2"); assert.equal(run("page-info"), "1/2"); run("page", "suivante"); assert.equal(run("page-info"), "2/2"); run("page", "1"); assert.equal(run("page-info"), "1/2");
  run("footer", "qte", "somme"); assert.equal(t.footer.qte, "sum"); run("footer", "qte", "aucun"); assert.equal(t.footer.qte, undefined);
  run("column-visible", "prix", "faux"); assert.equal(t.columns[2].hidden, true);
  run("option", "densite", "compacte"); assert.equal(t.options.density, "compact");
  run("loading", "vrai"); assert.equal(t.loading, true); run("loading", "faux");
  assert.match(run("export", "csv") as string, /^Nom;Quantité/);
  run("remove", "r3"); assert.equal(run("count", "total"), "2");
  run("clear"); assert.equal(run("count", "total"), "0");
  assert.equal(run("csv", "Ville;Habitants\nLagos;15000000\nKinshasa;17000000"), "2");
  fails(() => run("option", "inconnue", "1"), /Option inconnue/);
  fails(() => run("page", "0"), /Page/);
  fails(() => run("sort", "nom", "de travers"), /Ordre attendu/);
  fails(() => run("zzz"), /inconnue/);
});

test("rendu HTML : structure accessible, échappement, types, tri, pagination, sélection, pied, vide, chargement", () => {
  const t = make({ pageSize: 3, selection: "multiple" });
  t.rows[0].values.produit = '<img src=x onerror=alert(1)>';
  t.select("r1"); t.setSort("prix", "asc"); t.footer.prix = "sum"; t.footer.stock = "avg";
  const html = renderDataTable(t, { id: "w1", title: "Stock <b>", label: "Stock" });
  assert.ok(!html.includes("<img src=x"), "le contenu des cellules est échappé");
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes("Stock &lt;b&gt;"));
  assert.ok(html.includes('aria-sort="ascending"') && html.includes('aria-sort="none"'));
  assert.ok(html.includes("dt2-badge--green") && html.includes("dt2-badge--amber"));
  t.goToPage(1); assert.ok(renderDataTable(t, { id: "w1" }).includes("dt2-badge--red")); t.goToPage(0);
  assert.ok(html.includes("25,00") && html.includes("€"), "devise formatée fr-FR");
  assert.ok(html.includes('role="progressbar"'));
  assert.ok(html.includes("is-selected") && html.includes('aria-selected="true"') && html.includes("1 sélectionnée"));
  assert.ok(html.includes('data-dt-all') && html.includes('data-dt-check="r1"') && html.includes('data-dt-page="next"') && html.includes("1–3 sur 4"));
  assert.ok(html.includes("<tfoot>") && html.includes("Somme") && html.includes("Moyenne"));
  assert.ok(html.includes("dt2-empty"), "valeur vide visible");
  t.setQuery("zzz"); assert.ok(renderDataTable(t, { id: "w1" }).includes("Aucun résultat"));
  t.clear(); assert.ok(renderDataTable(t, { id: "w1" }).includes("Aucune donnée à afficher."));
  t.loading = true; assert.ok(renderDataTable(t, { id: "w1" }).includes("dt2-skeleton"));
  const bare = new DataTable(); assert.ok(renderDataTable(bare, { id: "x" }).includes("dt2-table"));
});

test("badges : mots usuels reconnus, couleurs explicites prioritaires, couleur stable sinon", () => {
  const col = parseColumns("e:E:badge")[0];
  assert.equal(badgeColor(col, "Payé"), "green"); assert.equal(badgeColor(col, "En attente"), "amber"); assert.equal(badgeColor(col, "Annulé"), "red");
  assert.equal(badgeColor(col, "Quelconque"), badgeColor(col, "Quelconque"));
  assert.equal(badgeColor({ ...col, badges: { Payé: "violet" } }, "payé"), "violet");
});

test("performance : 20 000 lignes (tri, recherche, vue) en moins de quelques secondes", () => {
  const t = new DataTable({ pageSize: 50 }); t.setColumns("id2:Id:nombre, nom:Nom, v:Valeur:monnaie:EUR");
  const rows = Array.from({ length: 20000 }, (_, i) => ({ id2: i, nom: `Élément ${i}`, v: (i * 7919) % 10007 }));
  const t0 = Date.now(); t.setRows(rows); t.setSort("v", "desc"); t.setQuery("élément 19"); const v = t.view(); const html = renderDataTable(t, { id: "p" });
  assert.ok(v.filtered > 1000 && v.rows.length === 50 && html.length > 1000);
  assert.ok(Date.now() - t0 < 4000, `trop lent : ${Date.now() - t0} ms`);
});

test("édition à la souris : démarrer, valider avec conversion, annuler, erreurs, Tab, cases booléennes", () => {
  const t = make({ pageSize: 10 });
  assert.equal(t.startEdit("r1", "produit"), false, "édition désactivée par défaut");
  t.options.editable = true;
  assert.equal(t.startEdit("r1", "produit"), true); assert.deepEqual(t.editing, { id: "r1", key: "produit" });
  assert.equal(t.commitEdit("Clavier RGB"), true); assert.equal(t.record("r1").values.produit, "Clavier RGB"); assert.equal(t.editing, null);
  assert.deepEqual(t.lastEdit, { id: "r1", column: "produit", value: "Clavier RGB", previous: "Clavier" });
  t.startEdit("r1", "prix"); assert.equal(t.commitEdit("39,9"), true); assert.equal(t.record("r1").values.prix, 39.9);
  t.startEdit("r1", "prix"); assert.equal(t.commitEdit("39.9"), false, "valeur inchangée : pas de modification");
  t.startEdit("r1", "prix"); assert.throws(() => t.commitEdit("abc"), DataTableError); assert.ok(t.editing, "la saisie invalide laisse la cellule en édition");
  assert.equal(t.commitEdit(""), true); assert.equal(t.record("r1").values.prix, null, "champ vidé = valeur vide pour un nombre");
  t.startEdit("r1", "ech"); t.commitEdit("15/03/2027"); assert.equal(t.record("r1").values.ech, "2027-03-15");
  t.startEdit("r1", "produit"); t.cancelEdit(); assert.equal(t.editing, null); assert.equal(t.record("r1").values.produit, "Clavier RGB");
  // case booléenne : un clic
  assert.equal(t.startEdit("r1", "dispo"), false); assert.equal(t.toggleBoolean("r1", "dispo"), true); assert.equal(t.record("r1").values.dispo, false);
  assert.equal(t.lastEdit!.previous, true);
  // colonne en lecture seule
  t.columns.find((c) => c.key === "ref")!.readonly = true; assert.equal(t.startEdit("r1", "ref"), false);
  // Tab : cellule modifiable suivante, passage à la ligne suivante
  assert.deepEqual(t.neighbourEditable("r1", "produit", 1), { id: "r1", key: "etat" });
  const last = t.editableColumns().filter((c) => c.type !== "boolean").at(-1)!.key;
  assert.deepEqual(t.neighbourEditable("r1", last, 1), { id: "r2", key: "produit" });
  assert.equal(t.neighbourEditable("r1", "produit", -1), null);
  // suppression de la ligne en cours d'édition
  t.startEdit("r2", "produit"); t.removeRow("r2"); assert.equal(t.editing, null);
});

test("rendu de l'édition : champ de saisie, liste des badges, cases cliquables, poignées de redimensionnement, largeurs fixes", () => {
  const t = make({ editable: true });
  let html = renderDataTable(t, { id: "w" });
  assert.ok(html.includes("dt2-editable") && html.includes('data-dt-toggle="r1"') && html.includes('data-dt-resize="produit"'));
  assert.ok(!html.includes("data-dt-editor"));
  t.startEdit("r1", "etat"); html = renderDataTable(t, { id: "w" });
  assert.ok(html.includes('data-dt-editor value="Payé"') && html.includes('<datalist id="dt-list-w-etat">') && html.includes('<option value="Annulé">'));
  t.cancelEdit(); t.startEdit("r1", "ech"); assert.ok(renderDataTable(t, { id: "w" }).includes('type="date" data-dt-editor value="2026-12-31"'));
  t.cancelEdit();
  assert.ok(!renderDataTable(t, { id: "w" }).includes("<colgroup>"), "largeurs automatiques tant qu'aucune n'est fixée");
  t.setColumnWidth("produit", 200); t.setColumnWidth("ref", 10);
  html = renderDataTable(t, { id: "w" });
  assert.ok(html.includes("<colgroup>") && html.includes('<col style="width:200px">') && html.includes('<col style="width:48px">') && html.includes("table-layout:fixed"));
  t.setColumnWidth("produit", null); t.setColumnWidth("ref", null); assert.ok(!renderDataTable(t, { id: "w" }).includes("<colgroup>"));
  t.options.resizable = false; t.options.editable = false;
  html = renderDataTable(t, { id: "w" }); assert.ok(!html.includes("data-dt-resize") && !html.includes("data-dt-toggle"));
  assert.throws(() => t.setColumnWidth("produit", NaN), DataTableError);
});

test("commandes : edition, redimensionnement, largeur, dernière modification", () => {
  const t = make(); const run = (op: string, ...a: string[]) => runDataTableOp(t, op, a);
  run("option", "edition", "vrai"); run("option", "redimensionnement", "faux");
  assert.equal(t.options.editable, true); assert.equal(t.options.resizable, false);
  assert.equal(run("last-edit-value", "valeur"), "");
  t.startEdit("r2", "stock"); t.commitEdit("42");
  assert.equal(run("last-edit-value"), "42"); assert.equal(run("last-edit-value", "avant"), "3"); assert.equal(run("last-edit-value", "ligne"), "r2"); assert.equal(run("last-edit-value", "colonne"), "stock");
  assert.deepEqual(JSON.parse(run("last-edit-value", "json") as string), { id: "r2", column: "stock", value: 42, previous: 3 });
  run("column-width", "produit", "180"); assert.equal(t.columns[1].width, 180); run("column-width", "produit", "auto"); assert.equal(t.columns[1].width, undefined);
  assert.equal(run("has-column", "stock"), "1"); assert.equal(run("has-column", "zz"), "0"); assert.equal(run("has-row", "r1"), "1"); assert.equal(run("has-row", "zz"), "0");
  fails(() => run("last-edit-value", "bizarre"), /Modification/);
  fails(() => run("option", "inconnue", "1"), /edition, redimensionnement/);
});
