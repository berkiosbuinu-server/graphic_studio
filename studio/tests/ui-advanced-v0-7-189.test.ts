import test from "node:test";
import assert from "node:assert/strict";
import { queryDataGrid, queryCalendarEvents, contrastRatio, checkContrast, renderBarChart } from "../src/model/ui-advanced.ts";

test("grille de données filtre, trie et borne la pagination", () => {
  const data = [{ nom: "Zulu", age: 8 }, { nom: "Élodie", age: 12 }, { nom: "Alice", age: 3 }];
  assert.deepEqual(queryDataGrid(data, { query: "élo" }).rows.map(x => x.nom), ["Élodie"]);
  const page = queryDataGrid(data, { sortBy: "age", direction: "desc", page: 1, pageSize: 2 });
  assert.deepEqual(page.rows.map(x => x.age), [12, 8]);
  assert.equal(page.total, 3);
  assert.equal(page.pageCount, 2);
  assert.equal(queryDataGrid(data, { page: 999, pageSize: 2 }).page, 2);
});

test("calendrier filtre le mois et trie les événements chronologiquement", () => {
  const events = [
    { date: "2026-05-20", title: "Deuxième" },
    { date: "2026-04-01", title: "Avril" },
    { date: "2026-05-02", title: "Premier" },
  ];
  assert.deepEqual(queryCalendarEvents(events, "2026-05").map(x => x.title), ["Premier", "Deuxième"]);
  assert.deepEqual(queryCalendarEvents(events, "2026-05", "deux").map(x => x.title), ["Deuxième"]);
});

test("contraste WCAG calcule les seuils AA et refuse les couleurs invalides", () => {
  assert.equal(contrastRatio("#000", "#fff"), 21);
  assert.equal(checkContrast("#000000", "#ffffff").normalTextAA, true);
  assert.equal(checkContrast("#777777", "#ffffff").normalTextAA, false);
  assert.equal(contrastRatio("red", "#fff"), null);
});

test("graphique SVG échappe les libellés et accepte un jeu vide", () => {
  const svg = renderBarChart([{ label: "<script>alert(1)</script>", value: 5 }]);
  assert.match(svg, /&lt;script&gt;/);
  assert.doesNotMatch(svg, /<script>/);
  assert.match(renderBarChart([]), /Aucune donnée/);
});
