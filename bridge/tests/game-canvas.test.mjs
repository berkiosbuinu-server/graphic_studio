// Canevas de jeu (MyGame) dans l'application Flutter générée — contrôles structurels (Flutter n'est pas disponible dans la CI de l'archive).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const runtimeDart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");
const dino = JSON.parse(readFileSync(path.join(root, "examples/Library/mygame/06-dino-chrome.berkios.json"), "utf8"));
const solitaire = JSON.parse(readFileSync(path.join(root, "examples/Library/mygame/solitaire.berkios.json"), "utf8"));
const mygame = JSON.parse(readFileSync(path.join(root, "libraries-repo/libraries/mygame.bkl"), "utf8"));

test("l'application générée pour le Dino contient le canevas, le peintre, l'hôte canvasOp et les touches relâchées", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-game-"));
  try {
    await generateFlutterProject(dino, dir);
    const main = await readFile(path.join(dir, "lib/main.dart"), "utf8");
    assert.match(main, /class _BerkiosGameCanvasPainter extends CustomPainter/);
    assert.match(main, /case 'gamecanvas':/);
    assert.match(main, /@override void canvasOp\(String ref, Map<String, dynamic> op\)/);
    assert.match(main, /_dispatchScriptKeyUp\(event\)/);
    assert.match(main, /scriptEngine\.runKeyUp\(/);
    assert.match(main, /ValueNotifier<int>/);
    assert.equal(checkDartStructure(main).ok, true, checkDartStructure(main).message);
    assert.equal(checkDartStructure(await readFile(path.join(dir, "lib/berkios_script.dart"), "utf8")).ok, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("le runtime Dart sait lire « touche-relachee », les expressions avec $variable et les 7 commandes canevas-*", () => {
  assert.match(runtimeDart, /_keyUpHeaderRe/);
  assert.match(runtimeDart, /Future<bool> runKeyUp\(/);
  for (const id of ["canvas-clear", "canvas-rect", "canvas-line", "canvas-circle", "canvas-text", "canvas-sprite", "canvas-present"]) assert.match(runtimeDart, new RegExp(`case '${id}':`));
  assert.match(runtimeDart, /double compare\(\)/);
  assert.match(runtimeDart, /Variable non disponible ici/);
  assert.match(runtimeDart, /void canvasOp\(String ref, Map<String, dynamic> op\);/);
});


test("le canevas de jeu transmet les taps et les glissements au runtime BERKIOS", () => {
  assert.match(runtimeDart, /case 'solitaire-tap':/);
  const generator = readFileSync(path.join(root, "bridge/generator.mjs"), "utf8");
  assert.match(generator, /onTapUp: \(details\) => dispatchCanvasClick\(details\.localPosition, dragged: false\)/);
  assert.match(generator, /onPanStart: \(details\)/);
  assert.match(generator, /onPanUpdate: \(details\)/);
  assert.match(generator, /dispatchCanvasClick\(start, dragged: true\)/);
  assert.match(generator, /dispatchCanvasClick\(end, dragged: true\)/);
  assert.match(generator, /r'\$jeu_glisse'/);
});


test("l'exemple Solitaire est un projet BERKIOS avec commandes natives, pas un lien HTML", async () => {
  const gameWidget = solitaire.interfaces.flatMap((iface) => iface.widgets ?? []).find((widget) => widget.type === "gamecanvas");
  assert.ok(gameWidget, "le projet doit contenir un composant gamecanvas");
  assert.match(gameWidget.script.source, /jeu-solitaire-nouvelle/);
  assert.match(gameWidget.script.source, /jeu-solitaire-toucher/);
  assert.doesNotMatch(gameWidget.script.source, /https?:\/\//);
  const dir = await mkdtemp(path.join(tmpdir(), "berkios-solitaire-"));
  try {
    await generateFlutterProject(solitaire, dir);
    const main = await readFile(path.join(dir, "lib/main.dart"), "utf8");
    const runtime = await readFile(path.join(dir, "lib/berkios_script.dart"), "utf8");
    assert.match(main, /onPanStart/);
    assert.match(main, /onPanEnd/);
    assert.match(main, /case 'gamecanvas':/);
    assert.match(runtime, /case 'solitaire-tap':/);
    assert.match(runtime, /case 'solitaire-move':/);
    assert.equal(checkDartStructure(main).ok, true, checkDartStructure(main).message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("MyGame déclare jeu-solitaire-toucher et le relie au gestionnaire natif solitaire-tap", () => {
  const command = mygame.commands.find((item) => item.names.includes("jeu-solitaire-toucher"));
  assert.ok(command, "la bibliothèque MyGame doit déclarer jeu-solitaire-toucher");
  assert.equal(command.minArgs, 3);
  assert.equal(command.maxArgs, 3);
  assert.deepEqual(command.body, ["solitaire-tap %*"]);
  assert.match(runtimeDart, /case 'solitaire-tap':/);
});
