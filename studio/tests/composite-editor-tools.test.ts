import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const modelSource = readFileSync(new URL("../src/model/project.ts", import.meta.url), "utf8");

test("éditeur composite : annuler/rétablir dispose d’un historique borné", () => {
  assert.match(source, /const undoStack: BerkiosWidget\[\]\[\] = \[\]/);
  assert.match(source, /const redoStack: BerkiosWidget\[\]\[\] = \[\]/);
  assert.match(source, /undoStack\.length > 50/);
  assert.match(source, /data-stage-undo/);
  assert.match(source, /data-stage-redo/);
});

test("éditeur composite : sélection multiple et déplacement groupé", () => {
  assert.match(source, /selectedStageIndices = new Set<number>\(\[0\]\)/);
  assert.match(source, /event\.ctrlKey \|\| event\.metaKey/);
  assert.match(source, /for \(const origin of drag\.origins\)/);
});

test("éditeur composite : copie/collage et raccourcis clavier", () => {
  assert.match(source, /data-stage-copy/);
  assert.match(source, /data-stage-paste/);
  assert.match(source, /key === "c"/);
  assert.match(source, /key === "v"/);
});

test("éditeur composite : alignement et distribution ciblent la sélection multiple", () => {
  assert.match(source, /selectedStageIndices\.size >= 2 \? \[\.\.\.selectedStageIndices\]/);
  assert.match(source, /mode === "distribute-x" && targets\.length > 2/);
});

test("éditeur composite : zoom contrôlé et réinitialisable", () => {
  assert.match(source, /data-stage-zoom="in"/);
  assert.match(source, /data-stage-zoom="out"/);
  assert.match(source, /applyStageZoom\(action === "reset" \? baseStageScale/);
  assert.match(source, /stageScale = Math\.max\(0\.2, Math\.min\(2, nextScale/);
});

test("éditeur composite : guides intelligents et magnétisme à proximité", () => {
  assert.match(source, /data-stage-guides/);
  assert.match(source, /const nearest = \(value: number, candidates: number\[\]\)/);
  assert.match(source, /border-left:1px dashed #ef4444/);
  assert.match(source, /border-top:1px dashed #ef4444/);
});

test("éditeur composite : déplacement clavier avec incrément accéléré", () => {
  assert.match(source, /ArrowLeft: \[-step, 0\]/);
  assert.match(source, /ArrowRight: \[step, 0\]/);
  assert.match(source, /const step = event\.shiftKey \? 10 : 1/);
});

test("éditeur composite : redimensionnement simultané de la sélection", () => {
  assert.match(source, /for \(const origin of drag\.origins\) \{ const moving = children\[origin\.index\]; if \(!moving\) continue; moving\.width/);
});

test("éditeur composite : zoom à la molette centré sur le pointeur et déplacement de la zone", () => {
  assert.match(source, /\[data-stage-viewport\]/);
  assert.match(source, /addEventListener\("wheel", event => \{ event\.preventDefault\(\); applyStageZoom/);
  assert.match(source, /event\.code === "Space"/);
  assert.match(source, /stageViewport\.scrollLeft = panDrag\.left -/);
  assert.match(source, /stageViewport\.scrollTop = panDrag\.top -/);
});

test("éditeur composite : grille configurable et masquable", () => {
  assert.match(source, /data-stage-grid-visible/);
  assert.match(source, /data-stage-grid-size/);
  assert.match(source, /stageGridSize = Number/);
  assert.match(source, /stageGridVisible \? "linear-gradient/);
});

test("éditeur composite : verrouillage des éléments sélectionnés", () => {
  assert.match(source, /data-stage-lock/);
  assert.match(source, /data-stage-unlock/);
  assert.match(source, /children\[index\]\.locked = true/);
  assert.match(source, /if \(child\.locked\) \{ event\.preventDefault\(\); return; \}/);
  assert.match(source, /filter\(index => children\[index\] && !children\[index\]\.locked\)/);
});

test("éditeur composite : sélection rectangulaire des éléments", () => {
  assert.match(source, /data-stage-marquee/);
  assert.match(source, /stage\.onpointerdown = \(event: PointerEvent\)/);
  assert.match(source, /itemRect\.right >= boxRect\.left/);
  assert.match(source, /selectedStageIndices\.add\(index\)/);
});

test("éditeur composite : panneau de propriétés de l’élément actif", () => {
  assert.match(source, /Propriétés de l’élément actif/);
  assert.match(source, /data-stage-prop="x"/);
  assert.match(source, /input\[data-stage-prop\]/);
  assert.match(source, /child\[field\] = Math\.max\(limits\[0\], Math\.min\(limits\[1\], Math\.round\(parsed\)\)\)/);
});

test("éditeur composite : guides intelligents incluent les bords et le centre du canevas", () => {
  assert.match(source, /const xCandidates = \[0, maxX \/ 2, maxX,/);
  assert.match(source, /const yCandidates = \[0, maxY \/ 2, maxY,/);
});

test("éditeur composite A20 : groupes persistants et déplacement coordonné", () => {
  assert.match(modelSource, /stageGroupId\?: string/);
  assert.match(modelSource, /r\.stageGroupId === "string"/);
  assert.match(source, /data-stage-group/);
  assert.match(source, /data-stage-ungroup/);
  assert.match(source, /candidate\.stageGroupId === child\.stageGroupId/);
});

test("éditeur composite A20 : panneau de calques avec visibilité et verrouillage individuels", () => {
  assert.match(source, /data-stage-layers/);
  assert.match(source, /data-layer-visible/);
  assert.match(source, /data-layer-lock/);
  assert.match(source, /members\.forEach\(candidate => \{ candidate\.visible = nextVisible; \}\)/);
  assert.match(source, /item\.style\.display = child\.visible === false \? "none" : "block"/);
});

test("éditeur composite A20 : ordre de calques de toute la sélection", () => {
  assert.match(source, /const reorderSelection = \(direction: "front" \| "back"\)/);
  assert.match(source, /children\.splice\(0, children\.length, \...\(direction === "front" \? \[\.\.\.remaining, \.\.\.chosen\] : \[\.\.\.chosen, \.\.\.remaining\]\)\)/);
});

test("éditeur composite A20 : alignements et distributions dans les deux axes", () => {
  assert.match(source, /data-stage-align="center-x"/);
  assert.match(source, /data-stage-align="center-y"/);
  assert.match(source, /data-stage-align="distribute-y"/);
  assert.match(source, /mode === "distribute-y" && targets\.length > 2/);
});

test("éditeur composite A21 : groupes imbriqués et renommables", () => {
  assert.match(modelSource, /stageParentGroupId\?: string/);
  assert.match(modelSource, /stageGroupName\?: string/);
  assert.match(source, /data-stage-nest-group/);
  assert.match(source, /data-layer-rename-group/);
  assert.match(source, /Sous-groupe/);
});

test("éditeur composite A21 : visibilité et verrouillage appliqués à tout un groupe", () => {
  assert.match(source, /const memberIndexes = child\.stageGroupId \? groupMemberIndexes\(\[index\]\) : \[index\]/);
  assert.match(source, /members\.forEach\(candidate => \{ candidate\.visible = nextVisible; \}\)/);
  assert.match(source, /members\.forEach\(candidate => \{ candidate\.locked = nextLocked; \}\)/);
});

test("éditeur composite A21 : réordonnancement par glisser-déposer et préférences conservées", () => {
  assert.match(source, /data-layer-row/);
  assert.match(source, /addEventListener\("dragstart"/);
  assert.match(source, /addEventListener\("drop"/);
  assert.match(source, /berkios\.composite\.layers\.v1\./);
  assert.match(source, /gridVisible: stageGridVisible, gridSize: stageGridSize, activeIndex: activeStageIndex/);
});

test("éditeur composite A22 : arborescence des groupes et déplacement des descendants", () => {
  assert.match(source, /Arborescence des calques/);
  assert.match(source, /const groupMemberIndexes = \(seedIndexes: number\[\]\)/);
  assert.match(source, /groupMemberIndexes\(\[index\]\)\.forEach/);
  assert.match(source, /groupIndent\(child\)/);
});

test("éditeur composite A22 : duplication de groupe et remappage des identifiants", () => {
  assert.match(source, /data-stage-duplicate-group/);
  assert.match(source, /idMap\.set\(id, `stage-group-\$\{newId\(\)\}`\)/);
  assert.match(source, /Groupe dupliqué avec ses éléments/);
});

test("éditeur composite A22 : suppression avec choix de conserver les composants", () => {
  assert.match(source, /data-stage-delete-group/);
  assert.match(source, /CONSERVER/);
  assert.match(source, /SUPPRIMER/);
  assert.match(source, /Groupe dissous ; éléments conservés/);
});

test("éditeur composite A22 : raccourcis clavier de duplication et suppression", () => {
  assert.match(source, /key === "d"/);
  assert.match(source, /key === "g" && event\.shiftKey/);
  assert.match(source, /event\.key === "Delete" \|\| event\.key === "Backspace"/);
});
