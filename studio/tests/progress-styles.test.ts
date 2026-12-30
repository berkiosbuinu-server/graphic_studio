// Styles de barre de progression : moteur pur de rendu (model/progress-styles.ts) et assainissement du projet.
import test from "node:test";
import assert from "node:assert/strict";
import { PROGRESS_STYLES, batteryColor, clampPercent, defaultProgressStyleFor, formatPercent, isRoundProgressStyle, normalizeProgressStyle, pieSectorPath, polar, progressCount, renderProgress, type ProgressStyle } from "../src/model/progress-styles.ts";
import { parseProject } from "../src/model/project.ts";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";

const ids = PROGRESS_STYLES.map((s) => s.id);

test("12 styles, dont horloge et serpent Play Store, tous distincts", () => {
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, 12);
  for (const id of ["clock", "snake", "playstore", "circular", "gauge", "wave", "segments", "dots", "steps", "battery", "striped", "linear"]) assert.ok(ids.includes(id as ProgressStyle), id);
});

test("normalisation : identifiants, synonymes français, inconnu → classique", () => {
  assert.equal(normalizeProgressStyle("clock"), "clock");
  assert.equal(normalizeProgressStyle("Horloge"), "clock");
  assert.equal(normalizeProgressStyle("serpent"), "snake");
  assert.equal(normalizeProgressStyle("Étapes"), "steps");
  assert.equal(normalizeProgressStyle("play store"), "playstore");
  assert.equal(normalizeProgressStyle("n'importe quoi"), "linear");
  assert.equal(normalizeProgressStyle(undefined), "linear");
});

test("chaque style produit un rôle progressbar accessible, déterminé et indéterminé, sans valeur NaN", () => {
  for (const style of ids) for (const indeterminate of [false, true]) for (const percent of [0, 1, 37.5, 99, 100, 250, -5, Number.NaN]) {
    const r = renderProgress({ style, percent, indeterminate, showLabel: true, title: 'Titre "x" <b>', uid: "w1" });
    assert.match(r.html, /role="progressbar"/, style);
    assert.doesNotMatch(r.html, /NaN|undefined|Infinity/, `${style} ${percent}`);
    assert.doesNotMatch(r.html, /<b>/, "le titre est échappé");
    if (indeterminate) assert.doesNotMatch(r.html, /aria-valuenow/); else assert.match(r.html, /aria-valuenow="\d/);
    assert.equal(r.round, isRoundProgressStyle(style));
  }
});

test("linéaire : balisage historique conservé (w-progress-fill + largeur en %)", () => {
  const r = renderProgress({ style: "linear", percent: 42, indeterminate: false });
  assert.match(r.html, /class="w-progress"/); assert.match(r.html, /w-progress-fill" style="width:42%"/); assert.equal(r.labelInside, false);
});

test("horloge : secteur et aiguille suivent le pourcentage (25 % = 90°, 50 % = 180°, 100 % = tour complet)", () => {
  assert.match(renderProgress({ style: "clock", percent: 25, showLabel: true }).html, /rotate\(90deg\)/);
  assert.match(renderProgress({ style: "clock", percent: 50, showLabel: true }).html, /rotate\(180deg\)/);
  const full = renderProgress({ style: "clock", percent: 100 }).html; assert.match(full, /rotate\(360deg\)/); assert.match(full, /A33 33 0 1 1/);
  assert.equal((renderProgress({ style: "clock", percent: 10 }).html.match(/class="pg-tick/g) ?? []).length, 12, "12 graduations");
  assert.match(renderProgress({ style: "clock", percent: 0, indeterminate: true }).html, /is-indeterminate/);
  assert.deepEqual(polar(50, 50, 40, 0), { x: 50, y: 10 }); assert.deepEqual(polar(50, 50, 40, 90), { x: 90, y: 50 });
  assert.equal(pieSectorPath(0), ""); assert.match(pieSectorPath(270), /0 1 1/); assert.match(pieSectorPath(90), /0 0 1/);
});

test("serpent Play Store : barre à deux serpents (indéterminé) ; anneau à arc animé (indéterminé)", () => {
  const bar = renderProgress({ style: "playstore", percent: 0, indeterminate: true }).html; assert.match(bar, /pg-ps-a/); assert.match(bar, /pg-ps-b/);
  const det = renderProgress({ style: "playstore", percent: 60 }).html; assert.match(det, /pg-ps-body" style="width:60%"/); assert.match(det, /pg-ps-head/);
  const ring = renderProgress({ style: "snake", percent: 0, indeterminate: true }).html; assert.match(ring, /pg-snake-spin/); assert.doesNotMatch(ring, /stroke-dasharray=/, "la longueur de l'arc est animée en CSS");
  assert.match(renderProgress({ style: "snake", percent: 30 }).html, /stroke-dasharray="30 70"/);
});

test("segments, points et étapes : compte allumé et personnalisable", () => {
  const seg = renderProgress({ style: "segments", percent: 50, count: 10 }).html; assert.equal((seg.match(/class="pg-seg/g) ?? []).length, 10); assert.equal((seg.match(/pg-seg is-on/g) ?? []).length, 5);
  const part = renderProgress({ style: "segments", percent: 25, count: 10 }).html; assert.match(part, /is-part/); assert.match(part, /--pg-part:0\.5/);
  assert.equal((renderProgress({ style: "dots", percent: 100 }).html.match(/pg-dot is-on/g) ?? []).length, 5, "5 points par défaut");
  const st = renderProgress({ style: "steps", percent: 50, count: 4 }).html;
  assert.equal((st.match(/pg-step is-done/g) ?? []).length, 2); assert.equal((st.match(/pg-step is-current/g) ?? []).length, 1); assert.equal((st.match(/pg-step is-todo/g) ?? []).length, 1); assert.equal((st.match(/pg-step-link/g) ?? []).length, 3);
  assert.equal((renderProgress({ style: "steps", percent: 100, count: 3 }).html.match(/is-done/g) ?? []).length, 3 + 2, "3 étapes + 2 liens validés");
  assert.equal(progressCount("segments", 999), 50); assert.equal(progressCount("segments", 1), 10); assert.equal(progressCount("steps", undefined), 4);
});

test("batterie : couleur selon le niveau, couleur imposée prioritaire ; pourcentage dessiné dans le visuel", () => {
  assert.equal(batteryColor(10), "#dc2626"); assert.equal(batteryColor(30), "#f59e0b"); assert.equal(batteryColor(80), "#16a34a");
  assert.match(renderProgress({ style: "battery", percent: 10 }).html, /--pg-c1:#dc2626/);
  assert.match(renderProgress({ style: "battery", percent: 10, color: "#123456" }).html, /--pg-c1:#123456/);
  assert.match(renderProgress({ style: "battery", percent: 10, color: "javascript:alert(1)" }).html, /--pg-c1:#dc2626/, "couleur invalide ignorée");
  assert.equal(renderProgress({ style: "battery", percent: 10 }).labelInside, true);
});

test("jauge et vague : géométrie bornée ; identifiants de découpe uniques par composant", () => {
  assert.match(renderProgress({ style: "gauge", percent: 0, showLabel: true }).html, /rotate\(-90deg\)/);
  assert.match(renderProgress({ style: "gauge", percent: 100, showLabel: true }).html, /rotate\(90deg\)/);
  const a = renderProgress({ style: "wave", percent: 50, uid: "a" }).html, b = renderProgress({ style: "wave", percent: 50, uid: "b" }).html;
  assert.match(a, /id="pg-clip-a"/); assert.match(b, /id="pg-clip-b"/); assert.match(a, /clip-path="url\(#pg-clip-a\)"/);
  assert.match(renderProgress({ style: "wave", percent: 0 }).html, /M0 94 /); assert.match(renderProgress({ style: "wave", percent: 100 }).html, /M0 6 /);
});

test("pourcentage : borné, formaté, masqué en mode indéterminé ou si demandé", () => {
  assert.equal(clampPercent(150), 100); assert.equal(clampPercent(-3), 0); assert.equal(clampPercent("abc"), 0); assert.equal(formatPercent(40), "40 %"); assert.equal(formatPercent(12.5), "12.5 %");
  assert.doesNotMatch(renderProgress({ style: "circular", percent: 40, showLabel: false }).html, /pg-center/);
  assert.doesNotMatch(renderProgress({ style: "circular", percent: 40, indeterminate: true, showLabel: true }).html, /pg-center/);
  assert.match(renderProgress({ style: "circular", percent: 40, showLabel: true }).html, /40 %/);
});

test("projet : progressStyle / progressColor / progressCount assainis ; « circulaire » et « jauge » du catalogue sont prêts", () => {
  const raw: any = { schemaVersion: "1.3", name: "t", canvas: { width: 400, height: 300, background: "#fff" }, widgets: [
    { id: "a", type: "label", name: "a", text: "", x: 0, y: 0, width: 200, height: 30, componentId: "layout.linearprogress", progressStyle: "Horloge", progressColor: "#abcdef", progressCount: 999 },
    { id: "b", type: "label", name: "b", text: "", x: 0, y: 40, width: 200, height: 30, componentId: "layout.linearprogress", progressStyle: "<script>", progressColor: "red", progressCount: 1 },
  ] };
  const res: any = parseProject(raw);
  assert.equal(res.ok, true, JSON.stringify(res.error));
  const [a, b] = res.project.widgets;
  assert.equal(a.progressStyle, "clock"); assert.equal(a.progressColor, "#abcdef"); assert.equal(a.progressCount, 50);
  assert.equal(b.progressStyle, undefined); assert.equal(b.progressColor, undefined); assert.equal(b.progressCount, 2);
  assert.equal(defaultProgressStyleFor("layout.circularprogress"), "circular"); assert.equal(defaultProgressStyleFor("layout.gaugechart"), "gauge"); assert.equal(defaultProgressStyleFor("display.progress.bar"), "linear");
  for (const id of ["layout.circularprogress", "layout.gaugechart"]) assert.equal(COMPONENT_CATALOG.find((c) => c.id === id)?.status, "ready", id);
});
