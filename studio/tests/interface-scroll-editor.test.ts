// v0.7.353 — zone de contenu défilante dans l'éditeur + exemple « application défilante ».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseProject, cloneProject } from "../src/model/project.ts";
import { parseComponentScript } from "../src/model/component-script.ts";
import { moveRect, resizeRect } from "../src/model/geometry.ts";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("les tailles de contenu traversent le chargement et le clonage du projet", () => {
  const raw: any = JSON.parse(readFileSync(new URL("../../examples/berkios-code/1.3/defilement/application-defilante.berkios.json", import.meta.url), "utf8"));
  raw.interfaces[1].windowSettings.scrollContentHeight = 4000;
  const parsed: any = parseProject(raw);
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  assert.equal(parsed.project.interfaces[1].windowSettings.scrollContentHeight, 4000);
  assert.equal(cloneProject(parsed.project).interfaces[1].windowSettings.scrollContentHeight, 4000);
});

test("l'éditeur lève les bornes du canevas dans le sens du défilement", () => {
  assert.match(main, /function editScrollSpec\(\)/);
  assert.match(main, /function editBounds\(\): Size/);
  assert.doesNotMatch(main, /moveRect\(drag\.start, dx, dy, project\.canvas/);
  assert.doesNotMatch(main, /resizeRect\(drag\.start, drag\.handle!, dx, dy, project\.canvas/);
  assert.match(main, /moveRect\(drag\.start, dx, dy, bounds, grid\)/);
  assert.match(main, /return sc \? scrollExtentCanvas|if \(sc\) return scrollExtentCanvas\(sc\.dir\);/);
  assert.match(main, /editorExtentCanvas\(ed\.dir\)/);
  assert.match(main, /data-p="iface:scrollContentWidth"/);
  assert.match(main, /scrollGuidesHtml\(\)/);
  assert.match(css, /\.scroll-guides \{[^}]*pointer-events: none/);
  // la géométrie accepte de grandes bornes
  const big = { width: 800, height: 50000 };
  assert.deepEqual(moveRect({ x: 10, y: 10, width: 100, height: 40 }, 0, 3000, big, 1), { x: 10, y: 3010, width: 100, height: 40 });
  assert.equal(resizeRect({ x: 10, y: 10, width: 100, height: 40 }, "s", 0, 2000, big, 1).height, 2040);
  // sans défilement : toujours borné au canevas
  assert.equal(moveRect({ x: 10, y: 10, width: 100, height: 40 }, 0, 3000, { width: 800, height: 600 }, 1).y, 560);
});

test("exemple « application défilante » : valide, scripts sans diagnostic, contenu plus grand que la fenêtre", () => {
  const raw = readFileSync(new URL("../../examples/berkios-code/1.3/defilement/application-defilante.berkios.json", import.meta.url), "utf8");
  const parsed: any = parseProject(JSON.parse(raw));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  const faces: any[] = parsed.project.interfaces;
  const dirs = Object.fromEntries(faces.map((i) => [i.name, i.windowSettings?.scrollDirection ?? null]));
  assert.deepEqual(dirs, { Menu: null, Vertical: "vertical", Horizontal: "horizontal", "Deux sens": "both" });
  for (const f of faces) {
    for (const w of f.widgets) if (w.script?.source) assert.deepEqual(parseComponentScript(w.script.source).diagnostics, [], `${f.id}/${w.id}`);
    const maxX = Math.max(...f.widgets.map((w: any) => w.x + w.width)), maxY = Math.max(...f.widgets.map((w: any) => w.y + w.height));
    const d = f.windowSettings?.scrollDirection;
    if (d === "vertical" || d === "both") assert.ok(maxY > f.canvas.height, `${f.id} dépasse en hauteur`);
    if (d === "horizontal" || d === "both") assert.ok(maxX > f.canvas.width, `${f.id} dépasse en largeur`);
  }
});
