import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateFlutterProject } from "../generator.mjs";
import { checkDartStructure } from "./dart-structure.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const scriptDart = readFileSync(path.join(root, "bridge/runtime/berkios_script.dart"), "utf8");

const project = {
  schemaVersion: "1.3", mode: "standalone", name: "Défilement", targets: ["windows"],
  widgets: [{ id: "title", type: "label", name: "titre", text: "Défilement", x: 0, y: 0, width: 200, height: 40, visible: true }],
  interfaces: [
    { id: "fiche", name: "Fiche", windowSettings: { scrollable: true, scrollDirection: "vertical" }, canvas: { width: 600, height: 400, background: "#ffffff" }, widgets: [
      { id: "haut", type: "label", name: "haut", text: "Haut", x: 10, y: 10, width: 200, height: 30 },
      { id: "bas", type: "button", name: "bas", text: "Bas", x: 10, y: 1500, width: 200, height: 40 },
    ] },
    { id: "fixe", name: "Fixe", canvas: { width: 600, height: 400, background: "#ffffff" }, widgets: [
      { id: "t", type: "label", name: "t", text: "T", x: 0, y: 0, width: 100, height: 30 },
    ] },
  ],
};

test("la propriété de défilement est transmise à l'application Flutter (désactivée par défaut)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-scroll-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const unescaped = main.replace(/\\"/g, '"');
    assert.match(unescaped, /"scrollable":true,"scrollDirection":"vertical"/);
    assert.match(unescaped, /"scrollable":false,"scrollDirection":"vertical"/); // interface « Fixe » : comportement historique
    const verdict = checkDartStructure(main);
    assert.equal(verdict.ok, true, verdict.message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("le rendu Flutter fait défiler le contenu à taille naturelle et expose des contrôleurs aux commandes", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-scroll-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /bool _isScrollable\(Map<String, dynamic> iface\)/);
    assert.match(main, /scrollOverrides\[iface\['id'\]\?\.toString\(\) \?\? ''\] \?\? \(ws\['scrollable'\] == true\)/);
    assert.match(main, /if \(scrollable\) \{/);
    assert.match(main, /FittedBox\(fit: BoxFit\.fill, alignment: Alignment\.topLeft, child: inner\)/);
    assert.match(main, /scrollScales\[ifaceId\] = scale;/);
    assert.match(main, /Scrollbar\(controller: vc, child: SingleChildScrollView\(controller: vc, child: stage\)\)/);
    assert.match(main, /scrollDirection: Axis\.horizontal, child: stage/);
    // la disposition flex et la grille reçoivent aussi un contrôleur : « defiler bas » y fonctionne
    assert.match(main, /SingleChildScrollView\(controller: _ifaceScroll\(ifaceId, false\), child: body\)/);
    assert.match(main, /controller: _ifaceScroll\(ifaceId, false\),\s*children: visibleWidgets/);
    assert.match(main, /for \(final c in ifaceScrolls\.values\) \{ c\.dispose\(\); \}/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("l'hôte Flutter exécute defilement et defiler", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-scroll-"));
  try {
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main, /case 'defilement': \{/);
    assert.match(main, /case 'defiler': \{/);
    assert.match(main, /scrollOverrides\[id\] = how == 'basculer' \? !current : how != 'faux';/);
    assert.match(main, /await vc\.animateTo\(/);
    assert.match(main, /Le défilement de cette interface est désactivé/);
    assert.match(main, /defiler vers » est pris en charge avec une disposition libre/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("l'interpréteur Dart reconnaît les deux commandes (alias, syntaxe, arguments minimaux, répartition)", () => {
  assert.match(scriptDart, /'defilement': 0,\s*'defiler': 1,/);
  for (const alias of ["defilement", "défilement", "scrolling"]) assert.match(scriptDart, new RegExp(`'${alias}': 'defilement'`));
  for (const alias of ["defiler", "défiler", "scroll-to"]) assert.match(scriptDart, new RegExp(`'${alias}': 'defiler'`));
  assert.match(scriptDart, /'defilement': 'defilement \["Interface"\] \[vrai\|faux\|basculer\] \[vertical\|horizontal\|les-deux\]'/);
  assert.match(scriptDart, /case 'plein-ecran':\s*case 'defilement':\s*case 'defiler':\s*case 'parametre-route':/);
  assert.equal(checkDartStructure(scriptDart).ok, true);
});

test("la taille de contenu demandée (scrollContentWidth/Height) est transmise et appliquée par le Dart généré", async () => {
  const sized = { ...project, interfaces: [{ ...project.interfaces[0], windowSettings: { scrollable: true, scrollDirection: "both", scrollContentWidth: 3000, scrollContentHeight: 2400 } }, project.interfaces[1]] };
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-scroll-"));
  try {
    await generateFlutterProject(sized, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main.replace(/\\"/g, '"'), /"scrollContentWidth":3000,"scrollContentHeight":2400/);
    assert.match(main, /if \(wantW > contentW\) contentW = wantW;/);
    assert.match(main, /if \(wantH > contentH\) contentH = wantH;/);
    const verdict = checkDartStructure(main);
    assert.equal(verdict.ok, true, verdict.message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("un panneau défilant et ses composants hébergés sont générés", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-panel-"));
  try {
    const copy = structuredClone(project);
    copy.interfaces[0].widgets.push(
      { id: "barre", type: "panel", name: "barre", text: "", x: 0, y: 0, width: 200, height: 300, panelScroll: "vertical" },
      { id: "lien", type: "button", name: "lien", text: "Lien", x: 10, y: 600, width: 150, height: 40, hostId: "barre" });
    await generateFlutterProject(copy, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    assert.match(main.replace(/\\"/g, '"'), /"panelScroll":"vertical"/);
    assert.match(main, /Widget _buildPlainWidget/);
    const verdict = checkDartStructure(main);
    assert.equal(verdict.ok, true, verdict.message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("barre latérale et pied de page sont transmis à l'application Flutter", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "berkios-bridge-footer-"));
  try {
    const copy = structuredClone(project);
    Object.assign(copy.interfaces[0], { sidebarWidgetId: "haut", footerWidgetId: "barre" });
    copy.interfaces[0].widgets.push({ id: "barre", type: "panel", name: "barre", text: "Prêt", x: 0, y: 370, width: 600, height: 30 });
    await generateFlutterProject(copy, dir);
    const main = await readFile(path.join(dir, "lib", "main.dart"), "utf8");
    const unescaped = main.replace(/\\"/g, '"');
    assert.match(unescaped, /"sidebarWidgetId":"haut","footerWidgetId":"barre"/);
    assert.match(main, /bool _inFooter/);
    const verdict = checkDartStructure(main);
    assert.equal(verdict.ok, true, verdict.message);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
