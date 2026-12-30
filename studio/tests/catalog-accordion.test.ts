import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("bibliothèque : groupes repliables et composants en colonnes", () => {
  assert.match(source, /data-catalog-toggle/);
  assert.match(source, /aria-expanded="\$\{expanded\}"/);
  assert.match(source, /expandedCatalogGroups/);
  assert.match(source, /Boolean\(search\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});

test("bibliothèque : commandes globales et repères visuels par catégorie", () => {
  assert.match(source, /catalog-expand-all/);
  assert.match(source, /catalog-collapse-all/);
  assert.match(source, /expandedCatalogGroups\.add\(item\.category\)/);
  assert.match(source, /expandedCatalogGroups\.clear\(\)/);
  assert.match(source, /catalog-category-icon/);
  assert.match(source, /readyCount/);
  assert.match(styles, /\.catalog-group-actions/);
});


test("bibliothèque : recherche fonctionnelle et descriptions", () => {
  assert.match(source, /normalizeCatalogSearch/);
  assert.match(source, /CATALOG_SEARCH_ALIASES/);
  assert.match(source, /item\.id/);
  assert.match(source, /item\.base/);
  assert.match(source, /component-description/);
  assert.match(source, /Rechercher par nom, type ou fonction/);
  assert.match(styles, /\.component-description/);
});


test("bibliothèque : glisser-déposer vers le canevas et ajout partagé", () => {
  assert.match(source, /draggable="true"/);
  assert.match(source, /application\/x-berkios-component/);
  assert.match(source, /addCatalogComponent\(itemId, \{ x:/);
  assert.match(source, /canvasDropZone\.addEventListener\("drop"/);
  assert.match(source, /suppressCatalogClick/);
  assert.match(styles, /catalog-drop-active/);
});
