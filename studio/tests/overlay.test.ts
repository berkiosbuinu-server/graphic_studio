import test from "node:test";
import assert from "node:assert/strict";
import { OVERLAY_HEAD, overlayBaseIndex, placeOverlay } from "../src/model/overlay.ts";

test("overlayBaseIndex : une page seule est sa propre base", () => {
  assert.equal(overlayBaseIndex(["page"]), 0);
  assert.equal(overlayBaseIndex([]), 0);
});

test("overlayBaseIndex : une modale s'ouvre au-dessus de la page qui l'a appelée", () => {
  assert.equal(overlayBaseIndex(["page", "modal"]), 0);
  assert.equal(overlayBaseIndex(["page", "page", "drawer"]), 1);
});

test("overlayBaseIndex : modale ouverte depuis une modale, jusqu'à la page de base", () => {
  assert.equal(overlayBaseIndex(["page", "modal", "drawer"]), 0);
  assert.equal(overlayBaseIndex(["page", "modal", "page", "modal"]), 2);
});

test("overlayBaseIndex : une pile qui commence par une modale prend la première comme base", () => {
  assert.equal(overlayBaseIndex(["modal", "modal"]), 0);
});

test("placeOverlay centre une modale (barre de titre comprise)", () => {
  const p = placeOverlay("modal", 500, 300, 1000, 700, 1);
  assert.equal(p.frame.left, 250);
  assert.equal(p.frame.width, 500);
  assert.equal(p.frame.height, 300 + OVERLAY_HEAD);
  assert.equal(p.frame.top, (700 - 300 - OVERLAY_HEAD) / 2);
  assert.equal(p.content.left, 250);
  assert.equal(p.content.top, p.frame.top + OVERLAY_HEAD);
});

test("placeOverlay colle un panneau à droite sur toute la hauteur", () => {
  const p = placeOverlay("drawer", 380, 720, 1000, 600, 0.5);
  assert.equal(p.frame.left, 500 - 190);
  assert.equal(p.frame.top, 0);
  assert.equal(p.frame.width, 190);
  assert.equal(p.frame.height, 300);
  assert.equal(p.content.top, OVERLAY_HEAD);
});

test("placeOverlay ne sort pas à gauche / en haut quand la modale dépasse la page", () => {
  const p = placeOverlay("modal", 2000, 2000, 500, 400, 1);
  assert.equal(p.frame.left, 0);
  assert.equal(p.frame.top, 0);
});
