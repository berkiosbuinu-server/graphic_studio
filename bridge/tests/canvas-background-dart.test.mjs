import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Le runtime Dart est un gabarit : on vérifie que le rendu de l'image de fond gère les quatre modes, l'alignement et l'opacité.
const src = readFileSync(new URL("../generator.mjs", import.meta.url), "utf8");
const start = src.indexOf("DecorationImage? _canvasImage(");
const body = src.slice(start, src.indexOf("TextStyle _excelTextExtras", start));

test("Dart : image de fond d'interface — modes de taille, alignement 3×3 et opacité", () => {
  assert.ok(start > 0);
  for (const piece of ["BoxFit.fill", "BoxFit.contain", "BoxFit.cover", "BoxFit.none", "backgroundOpacity", "BlendMode.modulate", "pos.startsWith('top')", "pos.startsWith('bottom')", "pos.endsWith('left')", "pos.endsWith('right')", "ImageRepeat.repeat"]) assert.ok(body.includes(piece), `manquant dans _canvasImage : ${piece}`);
  assert.match(body, /opacity < 1\.0 \? ColorFilter\.mode\(/, "aucun filtre à 100 % : rendu inchangé");
});
