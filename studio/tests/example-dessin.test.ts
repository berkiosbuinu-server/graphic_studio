// Exemple examples/berkios-code/1.3/education/atelier-dessin-pedagogique.berkios.json : projet valide, quatre dessins fidèles aux préréglages, aucun chevauchement.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject } from "../src/model/project.ts";
import { presetScene } from "../src/model/drawing-presets.ts";
import { drawingToSvg } from "../src/model/drawing-render.ts";
import { sanitizeDrawingScene, type DrawingScene } from "../src/model/drawing.ts";

const raw = readFileSync(new URL("../../examples/berkios-code/1.3/education/atelier-dessin-pedagogique.berkios.json", import.meta.url), "utf8");
const parsed: any = parseProject(JSON.parse(raw));
const project = parsed.project;
const drawings = (): any[] => project.widgets.filter((w: any) => w.type === "drawing");

test("atelier-dessin : projet valide avec quatre composants de dessin", () => {
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  assert.equal(drawings().length, 4);
  assert.deepEqual(drawings().map((w) => w.name), ["cellule_legendes", "carte_reperes", "traceur_fonctions", "tableau_blanc"]);
});

test("atelier-dessin : chaque scène est stable à la resanitisation et correspond à son préréglage", () => {
  const preset: Record<string, Parameters<typeof presetScene>[0]> = { cellule_legendes: "labeling", carte_reperes: "map", traceur_fonctions: "functions", tableau_blanc: "whiteboard" };
  for (const w of drawings()) {
    const scene = w.drawing as DrawingScene;
    assert.deepEqual(sanitizeDrawingScene(scene), scene, w.name);
    assert.deepEqual(scene, presetScene(preset[w.name]).scene, w.name);
    assert.match(drawingToSvg(scene, { id: w.id }), /^<svg [^>]*role="img"/);
  }
});

test("atelier-dessin : les activités interactives sont réglées (vérification, main levée)", () => {
  const by = (n: string) => drawings().find((w) => w.name === n).drawing as DrawingScene;
  assert.equal(by("cellule_legendes").interaction.check, true);
  assert.equal(by("cellule_legendes").shapes.filter((s) => s.answer).length, 5);
  assert.equal(by("tableau_blanc").interaction.freehand, true);
  assert.equal(by("traceur_fonctions").plot!.functions.length, 2);
  assert.equal(by("carte_reperes").shapes.filter((s) => s.kind === "pin").length, 3);
});

test("atelier-dessin : les composants tiennent dans le canevas et ne se chevauchent pas", () => {
  const c = project.canvas, ws = project.widgets as any[];
  for (const w of ws) assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.width <= c.width && w.y + w.height <= c.height, `${w.name} déborde`);
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const a = ws[i], b = ws[j];
    const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    assert.equal(overlap, false, `${a.name} chevauche ${b.name}`);
  }
});
