import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canvasBackgroundCss, canvasBackgroundIsLayered, canvasBackgroundOpacity, createEmptyProject, parseProject, serializeProject } from "../src/model/project.ts";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("image de fond opaque : propriétés background-* ; modes cover / zoom / stretch / clip", () => {
  const css = (backgroundSize: any, extra = {}) => canvasBackgroundCss({ backgroundImage: PNG, backgroundSize, ...extra });
  assert.match(css("cover"), /background-size:cover;/);
  assert.match(css("zoom"), /background-size:contain;/);
  assert.match(css("stretch"), /background-size:100% 100%;/);
  assert.match(css("clip"), /background-size:auto;/);
  assert.match(css("cover", { backgroundPosition: "bottom right", backgroundRepeat: "repeat" }), /background-position:bottom right;background-repeat:repeat;/);
  assert.match(css("cover", { backgroundPosition: "n'importe quoi" }), /background-position:center;/);
  assert.equal(canvasBackgroundIsLayered({ backgroundImage: PNG }), false);
});

test("opacité < 100 : variables --bg-* pour le calque ::before, la couleur de fond reste pleine", () => {
  const c = { backgroundImage: PNG, backgroundSize: "cover" as const, backgroundOpacity: 35 };
  const css = canvasBackgroundCss(c);
  assert.match(css, /--bg-op:0\.35;/);
  assert.match(css, /--bg-size:cover;/);
  assert.doesNotMatch(css, /(^|;)background-image:/);
  assert.equal(canvasBackgroundIsLayered(c), true);
  assert.equal(canvasBackgroundOpacity({ backgroundOpacity: 250 }), 100);
  assert.equal(canvasBackgroundOpacity({ backgroundOpacity: -5 }), 0);
  assert.equal(canvasBackgroundOpacity({}), 100);
  assert.equal(canvasBackgroundCss({ backgroundImage: "https://evil/x.png" }), "", "seule une image data: raster est acceptée");
  assert.equal(canvasBackgroundIsLayered({ backgroundOpacity: 10 }), false, "sans image, pas de calque");
});

test("enregistrement et relecture du projet : image, mode, alignement, mosaïque et opacité sont conservés (valeurs invalides écartées)", () => {
  const p = createEmptyProject("excel");
  Object.assign(p.canvas, { backgroundImage: PNG, backgroundSize: "cover", backgroundPosition: "center left", backgroundRepeat: "repeat", backgroundOpacity: 55 });
  p.interfaces[0].canvas = { ...p.canvas };
  const back = parseProject(JSON.parse(serializeProject(p)));
  assert.ok(back.ok);
  if (!back.ok) return;
  assert.deepEqual({ ...back.project.canvas, backgroundImage: "…" }, { ...p.canvas, backgroundImage: "…" });
  const bad = JSON.parse(serializeProject(p));
  for (const canvas of [bad.canvas, bad.interfaces[0].canvas]) { canvas.backgroundSize = "enorme"; canvas.backgroundOpacity = 100; }
  const again = parseProject(bad);
  assert.ok(again.ok);
  if (again.ok) { assert.equal(again.project.canvas.backgroundSize, undefined); assert.equal(again.project.canvas.backgroundOpacity, undefined); }
});

test("Studio : panneau Interface (image, taille, alignement, mosaïque, opacité) et rendu du calque", () => {
  for (const marker of ['id="iface-bg-file"', "data-bg-remove", "data-bg-pos=", 'data-p="bgSize"', 'data-p="bgRepeat"', 'data-p="bgOpacity"', "importCanvasBackground", "removeCanvasBackground", 'toggleAttribute("data-bg-layer"']) assert.ok(main.includes(marker), `manquant : ${marker}`);
});

test("accueil : le mode Excel ouvre d'abord « Paramètres du projet » (nom, logo…) avant la connexion Excel", () => {
  assert.match(main, /start: \(mode: StartMode\) => \{[\s\S]{0,400}openProjectSettings\(mode\);/);
  assert.match(main, /function openProjectSettings\(mode: StartMode = "standalone"\)/);
  assert.match(main, /createProjectFromStart\(mode, \{ \.\.\.draft/);
  assert.match(main, /if \(mode !== "excel"\) fresh\.targets = settings\.targets;/);
  // Étape suivante : connexion au classeur (chemin du fichier), PAS la liaison d'une cellule ou d'une plage.
  assert.match(main, /if \(mode === "excel"\) openWorkbookLinkDialog\(\{ firstRun: true \}\);/);
  assert.doesNotMatch(main, /if \(mode === "excel"\) showExcelManager\(\);/);
  assert.match(main, /function openWorkbookLinkDialog\(/);
});
