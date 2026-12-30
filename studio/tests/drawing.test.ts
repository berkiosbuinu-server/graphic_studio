// Composants de dessin : noyau pur (assainissement, formes, formules, géographie), rendu SVG, préréglages, catalogue, modèle projet.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  blankDrawingScene, checkPlacements, compileExpression, describeDrawing, DRAWING_LIMITS, geoToScene, hitTestShape, isDrawingImageSource, isValidGeo,
  nextShapeId, normalizeDrawingColor, newDrawingRuntime, sanitizeDrawingScene, sanitizeShape, sceneToGeo, samplePlot, scaleShape, shapeAnchor, shapeBounds,
  simplifyPath, translateShape, type DrawingScene, type DrawShape,
} from "../src/model/drawing.ts";
import { drawingBodyHtml, drawingToSvg, drawingToolbarHtml, escapeXml } from "../src/model/drawing-render.ts";
import { DRAWING_PRESETS, presetScene } from "../src/model/drawing-presets.ts";
import { COMPONENT_CATALOG } from "../src/model/component-catalog.ts";
import { createEmptyProject, createWidget, defaultStyle, parseProject, serializeProject, WIDGET_TYPES } from "../src/model/project.ts";
import { canAddWidget } from "../src/model/editions.ts";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const evalAt = (src: string, x: number): number => { const c = compileExpression(src); assert.equal(c.ok, true, src); return (c as { fn: (x: number) => number }).fn(x); };

/** Vérifie qu'une chaîne SVG est bien formée : balises appariées, attributs entre guillemets, aucune balise ou attribut dangereux. */
function assertWellFormed(svg: string): void {
  const stack: string[] = [];
  const re = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    assert.equal(svg.slice(last, m.index).includes("<"), false, `« < » non échappé près de : ${svg.slice(last, last + 60)}`);
    last = re.lastIndex;
    const [, closing, name, , selfClose] = m;
    if (closing) assert.equal(stack.pop(), name, `balise fermante inattendue </${name}>`);
    else if (!selfClose) stack.push(name);
  }
  assert.equal(svg.slice(last).includes("<"), false);
  assert.deepEqual(stack, [], "balises non fermées");
  // Les balises dangereuses n'existent pas ; aucun attribut réel n'est un gestionnaire d'évènement ou un lien « javascript: ».
  // (Un texte comme « onerror=… » est admis tant qu'il est ÉCHAPPÉ : il est alors inerte, dans une valeur entre guillemets ou un nœud texte.)
  assert.doesNotMatch(svg, /<(script|foreignObject|iframe|img|object|embed|a|style)\b/i);
  for (const tag of svg.match(/<[^>]+>/g) ?? []) {
    const bare = tag.replace(/"[^"]*"/g, '""');
    assert.doesNotMatch(bare, /\son\w+\s*=/i, tag.slice(0, 80));
  }
  assert.doesNotMatch(svg, /="\s*javascript:/i);
}

// ───────────────────────── Assainissement ─────────────────────────
test("une valeur invalide donne une scène vide, jamais une erreur", () => {
  for (const bad of [undefined, null, 42, "x", [], { shapes: "non" }]) {
    const s = sanitizeDrawingScene(bad);
    assert.equal(s.version, 1);
    assert.deepEqual(s.shapes, []);
    assert.ok(s.width >= DRAWING_LIMITS.minView && s.height <= DRAWING_LIMITS.maxView);
  }
});

test("les couleurs sont limitées à #rrggbb, none ou transparent : aucune injection possible", () => {
  assert.equal(normalizeDrawingColor("#ABC", "#000000"), "#aabbcc");
  assert.equal(normalizeDrawingColor("#112233", "#000000"), "#112233");
  assert.equal(normalizeDrawingColor("none", "#000000"), "none");
  assert.equal(normalizeDrawingColor("red", "#123456"), "#123456");
  assert.equal(normalizeDrawingColor('#fff" onload="alert(1)', "#123456"), "#123456");
  assert.equal(normalizeDrawingColor("url(#x)", "#123456"), "#123456");
  assert.equal(normalizeDrawingColor("none", "#123456", false), "#123456");
  const s = sanitizeShape({ kind: "rect", x: 0, y: 0, w: 10, h: 10, stroke: '"/><script>alert(1)</script>', fill: "javascript:1" }, new Set());
  assert.equal(s?.stroke, "#1f2937");
  assert.equal(s?.fill, "none");
});

test("les nombres sont bornés, les formes inconnues ou vides sont ignorées", () => {
  const s = sanitizeDrawingScene({
    width: 1e9, height: -5,
    shapes: [
      { kind: "rect", x: 1e12, y: NaN, w: Infinity, h: 5, strokeWidth: 9999 },
      { kind: "script", src: "x" }, { kind: "polygon", points: [[0, 0], [1, 1]] }, { kind: "text", text: "   " }, null, 12,
      { kind: "text", x: 1, y: 2, text: "ok", size: 100000 },
    ],
  });
  assert.equal(s.width, DRAWING_LIMITS.maxView);
  assert.equal(s.height, DRAWING_LIMITS.minView);
  assert.equal(s.shapes.length, 2);
  assert.ok((s.shapes[0] as { strokeWidth: number }).strokeWidth <= 40);
  assert.ok((s.shapes[0] as { x: number }).x <= DRAWING_LIMITS.coord);
  assert.equal((s.shapes[1] as { size: number }).size, 200);
});

test("les identifiants de formes sont uniques et valides ; nextShapeId ne réutilise jamais un identifiant", () => {
  const s = sanitizeDrawingScene({ shapes: [
    { id: "a", kind: "line", x1: 0, y1: 0, x2: 5, y2: 5 }, { id: "a", kind: "line", x1: 0, y1: 0, x2: 9, y2: 9 },
    { id: "bad id<>", kind: "line", x1: 0, y1: 0, x2: 1, y2: 1 },
  ] });
  const ids = s.shapes.map((x) => x.id);
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every((id) => /^[A-Za-z0-9_-]{1,40}$/.test(id)));
  assert.ok(!ids.includes(nextShapeId(s.shapes)));
});

test("les limites de nombre de formes et de points sont appliquées", () => {
  const many = Array.from({ length: DRAWING_LIMITS.maxShapes + 50 }, (_, i) => ({ kind: "ellipse", x: i, y: 0, w: 5, h: 5 }));
  assert.equal(sanitizeDrawingScene({ shapes: many }).shapes.length, DRAWING_LIMITS.maxShapes);
  const pts = Array.from({ length: DRAWING_LIMITS.maxPoints + 300 }, (_, i) => [i, i]);
  const path = sanitizeDrawingScene({ shapes: [{ kind: "path", points: pts }] }).shapes[0] as { points: unknown[] };
  assert.equal(path.points.length, DRAWING_LIMITS.maxPoints);
  const fns = Array.from({ length: 30 }, (_, i) => ({ expr: `x+${i}` }));
  assert.equal(sanitizeDrawingScene({ plot: { functions: fns } }).plot!.functions.length, DRAWING_LIMITS.maxFunctions);
});

test("l'image de fond : data URI raster uniquement (jamais SVG, jamais d'adresse distante)", () => {
  assert.equal(isDrawingImageSource(PNG), true);
  for (const bad of ["https://exemple.org/a.png", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", "data:text/html;base64,PHNjcmlwdD4=", "javascript:alert(1)", `${PNG}"onload="x`, "", 42, null]) {
    assert.equal(isDrawingImageSource(bad), false, String(bad));
  }
  assert.equal(sanitizeDrawingScene({ image: PNG, imageFit: "cover", imageOpacity: 0.5 }).image, PNG);
  assert.equal(sanitizeDrawingScene({ image: "https://exemple.org/a.png" }).image, undefined);
});

test("la sanitisation est idempotente", () => {
  const once = sanitizeDrawingScene({ ...presetScene("labeling").scene, alt: "  texte   alt  ", extra: "ignoré" });
  assert.deepEqual(sanitizeDrawingScene(once), once);
  assert.equal(once.alt, "texte alt");
  assert.equal((once as unknown as Record<string, unknown>).extra, undefined);
});

// ───────────────────────── Rendu SVG ─────────────────────────
test("le rendu échappe tous les textes (étiquettes, info-bulles, texte alternatif, légende de courbe)", () => {
  const evil = `<img src=x onerror=alert(1)> & "q" 'a'`;
  const scene = sanitizeDrawingScene({
    alt: evil,
    shapes: [{ kind: "text", x: 5, y: 20, text: evil, tip: evil }, { kind: "pin", x: 5, y: 40, label: evil, tip: evil }],
    plot: { functions: [{ expr: "x", label: evil }], points: [{ x: 1, y: 1, label: evil }], xLabel: evil, yLabel: evil },
  });
  const svg = drawingToSvg(scene, { id: 'a"b<c', label: evil });
  assertWellFormed(svg);
  assert.doesNotMatch(svg, /<img/);
  assert.match(svg, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.equal(escapeXml(`<>&"'`), "&lt;&gt;&amp;&quot;&#39;");
});

test("les textes multilignes donnent un tspan par ligne ; un fond de texte dessine une pastille", () => {
  const s = sanitizeDrawingScene({ shapes: [{ kind: "text", x: 10, y: 30, text: "ligne 1\nligne 2", size: 20, bg: "#fef3c7" }] });
  const svg = drawingToSvg(s);
  assert.equal((svg.match(/<tspan/g) ?? []).length, 2);
  assert.match(svg, /<rect x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" rx="[^"]+" fill="#fef3c7"/);
});

test("une flèche a une pointe pleine ; en mode étiré la pointe est calculée en pixels réels", () => {
  const arrow = presetScene("shape-arrow").scene;
  const plain = drawingToSvg(arrow);
  const sized = drawingToSvg(arrow, { pixelSize: { width: 220, height: 40 } });
  assert.match(plain, /<polygon /);
  const poly = (svg: string) => (/<polygon points="([^"]+)"/.exec(svg)?.[1] ?? "").split(" ").map((p) => p.split(",").map(Number));
  const w = (pts: number[][]) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
  const h = (pts: number[][]) => Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
  // dans le repère 100×100 étiré sur 220×40 : la pointe doit mesurer ~ (longueur en px / 2.2) de large et (largeur en px / 0.4) de haut
  const a = poly(sized);
  assert.ok(Math.abs(w(a) * 2.2 - Math.max(10, 4 * 4)) < 1.2, `largeur px ${w(a) * 2.2}`);
  assert.ok(Math.abs(h(a) * 0.4 - 2 * 16 * 0.42) < 1.2, `hauteur px ${h(a) * 0.4}`);
  assert.notDeepEqual(poly(plain), a);
});

test("la grille Seyès, millimétrée, à points et à carreaux se rend ; le nombre de lignes reste borné", () => {
  for (const kind of ["square", "dots", "seyes", "millimeter"] as const) {
    const s = sanitizeDrawingScene({ width: 4000, height: 4000, grid: { kind, size: 4, color: "#93c5fd" } });
    const svg = drawingToSvg(s);
    assertWellFormed(svg);
    assert.match(svg, /class="dw-grid"/);
    assert.ok(svg.length < (kind === "dots" ? 160_000 : 400_000), `${kind}: ${svg.length} octets`);
  }
  assert.doesNotMatch(drawingToSvg(sanitizeDrawingScene({ grid: { kind: "none" } })), /dw-grid/);
});

test("le repère cartésien trace les courbes, coupe aux asymptotes et ignore les formules invalides", () => {
  const sc = sanitizeDrawingScene({ plot: { xmin: -5, xmax: 5, ymin: -5, ymax: 5, functions: [{ expr: "tan(x)" }, { expr: "1/x", color: "#dc2626" }, { expr: "foo(" }, { expr: "x^2" }] } });
  const svg = drawingToSvg(sc, { id: "p1" });
  assertWellFormed(svg);
  assert.match(svg, /<clipPath id="dw-p1-clip">/);
  const paths = svg.match(/<path d="[^"]*" fill="none" stroke="#[0-9a-f]{6}" stroke-width="2\.5"/g) ?? [];
  assert.equal(paths.length, 3, "3 courbes valides sur 4");
  const tanPath = /<path d="([^"]*)"[^>]*stroke="#2563eb"/.exec(svg)![1];
  assert.ok((tanPath.match(/M/g) ?? []).length >= 3, "tan(x) est coupée à chaque asymptote");
});

test("deux composants de dessin n'utilisent jamais le même identifiant de découpe", () => {
  const sc = presetScene("functions").scene;
  const a = drawingToSvg(sc, { id: "w1" }), b = drawingToSvg(sc, { id: "w2" });
  assert.match(a, /dw-w1-clip/); assert.match(b, /dw-w2-clip/);
  assert.doesNotMatch(a, /dw-w2/);
});

test("le texte alternatif prime, sinon un résumé automatique décrit le dessin", () => {
  const sc = presetScene("map").scene;
  assert.match(drawingToSvg({ ...sc, alt: undefined }), /aria-label="Dessin : [^"]*3 repère\(s\)[^"]*École/);
  assert.match(drawingToSvg(sc), /aria-label="Carte schématique/);
  assert.match(drawingToSvg(sc), /role="img"/);
  assert.equal(describeDrawing(blankDrawingScene()), "Dessin vide.");
});

test("la barre d'outils : tableau blanc = crayon ; légendes = Vérifier ; zone libre = aucune", () => {
  const wb = drawingToolbarHtml(presetScene("whiteboard").scene, undefined);
  assert.match(wb, /data-drawing-act="color"/); assert.match(wb, /data-drawing-act="undo"/); assert.doesNotMatch(wb, /data-drawing-act="check"/);
  const lb = drawingToolbarHtml(presetScene("labeling").scene, undefined);
  assert.match(lb, /data-drawing-act="check"/); assert.doesNotMatch(lb, /data-drawing-act="color"/);
  assert.equal(drawingToolbarHtml(presetScene("sketch").scene, undefined), "");
  const rt = newDrawingRuntime(presetScene("labeling").scene); rt.checked = true;
  assert.match(drawingToolbarHtml(presetScene("labeling").scene, rt), /class="dw-score"[^>]*>0 \/ 5 bien placé/);
  assert.equal(drawingBodyHtml(presetScene("whiteboard").scene, { id: "w" }).includes("dw-bar"), false, "pas de barre hors aperçu");
  assert.equal(drawingBodyHtml(presetScene("whiteboard").scene, { id: "w", interactive: true }).includes("dw-bar"), true);
});

test("en aperçu, les formes déplaçables sont marquées et les tracés de l'utilisateur sont rendus ; jamais dans l'édition", () => {
  const sc = presetScene("labeling").scene;
  const rt = newDrawingRuntime(sc);
  rt.offsets[sc.shapes.find((s) => s.draggable)!.id] = { x: 10, y: -20 };
  rt.strokes.push({ id: "k1", kind: "path", points: [[1, 1], [5, 9]], stroke: "#dc2626", fill: "none", strokeWidth: 4 });
  const live = drawingToSvg(sc, { interactive: true, runtime: rt, id: "w" });
  assert.match(live, /data-draggable="1"/); assert.match(live, /translate\(10 -20\)/); assert.match(live, /data-stroke="k1"/);
  assert.doesNotMatch(drawingToSvg(sc, { id: "w" }), /data-draggable/);
  assert.doesNotMatch(drawingToSvg(sc, { id: "w" }), /data-answer|dw-answer/, "les réponses ne sont jamais rendues hors éditeur");
  assert.match(drawingToSvg(sc, { id: "w", showAnswers: true }), /dw-answer/);
});

// ───────────────────────── Formules ─────────────────────────
test("les formules usuelles donnent les bonnes valeurs", () => {
  assert.equal(evalAt("x^2/4 - 2", 4), 2);
  assert.equal(evalAt("2x+1", 3), 7);
  assert.equal(evalAt("3(x+1)", 1), 6);
  assert.equal(evalAt("x(x-1)", 4), 12);
  assert.equal(evalAt("-x^2", 3), -9);
  assert.equal(evalAt("2^-1", 0), 0.5);
  assert.equal(evalAt("2^3^2", 0), 512);
  assert.equal(evalAt("10 - 2 - 3", 0), 5);
  assert.equal(evalAt("1/2x", 4), 2);
  assert.ok(Math.abs(evalAt("sin(pi/2)", 0) - 1) < 1e-12);
  assert.equal(evalAt("sqrt(x)", 9), 3);
  assert.equal(evalAt("√x", 16), 4);
  assert.equal(evalAt("racine(x)", 25), 5);
  assert.equal(evalAt("abs(x)", -7), 7);
  assert.equal(evalAt("max(1, x, 3)", 5), 5);
  assert.equal(evalAt("log(100)", 0), 2);
  assert.equal(evalAt("log(8, 2)", 0), 3);
  assert.equal(evalAt("mod(-1, 5)", 0), 4);
  assert.equal(evalAt("x²", 5), 25);
  assert.equal(evalAt("y = 2x", 4), 8);
  assert.equal(evalAt("f(x) = x+1", 4), 5);
  assert.equal(evalAt("2×x÷4", 6), 3);
  assert.ok(Math.abs(evalAt("e^1", 0) - Math.E) < 1e-12);
  assert.equal(evalAt("1e3 + x", 1), 1001);
});

test("la virgule décimale française est acceptée, sans casser les fonctions à deux arguments", () => {
  assert.equal(evalAt("0,5x", 4), 2);
  assert.equal(evalAt("1,5 + x", 1), 2.5);
  assert.equal(evalAt("max(1,5)", 0), 5);
  assert.equal(evalAt("min(2, x)", 1), 1);
});

test("les formules invalides renvoient une erreur française claire, jamais une exception", () => {
  const msg = (s: string) => { const c = compileExpression(s); assert.equal(c.ok, false, s); return (c as { error: string }).error; };
  assert.match(msg("foo(x)"), /Nom inconnu/);
  assert.match(msg("xx"), /Nom inconnu/);
  assert.match(msg("sin"), /parenthèses/);
  assert.match(msg("(x+1"), /Parenthèse fermante/);
  assert.match(msg("2 +"), /incomplète/);
  assert.match(msg("2 $ 3"), /Caractère non reconnu/);
  assert.match(msg("pow(2)"), /attend 2 argument/);
  assert.match(msg(""), /vide/);
  assert.match(msg("x)"), /inattendu/);
});

test("l'évaluateur n'exécute jamais de code : accès au prototype, globaux, fonctions fléchées, constructeurs", () => {
  const hostile = [
    "constructor", "__proto__", "this", "process", "globalThis", "window", "eval(1)", "Function('return 1')()", "x.constructor",
    "(()=>1)()", "[1][0]", "x['a']", "`1`", "import('x')", "alert(1)", "toString(x)", "hasOwnProperty", "valueOf",
  ];
  for (const src of hostile) assert.equal(compileExpression(src).ok, false, src);
  assert.equal((globalThis as Record<string, unknown>).__pwned, undefined);
});

test("les expressions démesurées sont refusées sans planter", () => {
  assert.equal(compileExpression("x+".repeat(150) + "1").ok, false, "trop longue");
  assert.equal(compileExpression("(".repeat(100) + "x" + ")".repeat(100)).ok, false, "trop imbriquée");
  assert.equal(compileExpression("-".repeat(100) + "x").ok, false, "unaires empilés");
  assert.equal(compileExpression("x".repeat(500)).ok, false);
});

test("l'échantillonnage coupe aux valeurs indéfinies et aux asymptotes", () => {
  const c = compileExpression("1/x");
  const pts = samplePlot((c as { fn: (x: number) => number }).fn, -2, 2, -5, 5, 400);
  assert.ok(pts.includes(null), "coupure en x = 0");
  const sq = compileExpression("sqrt(x)");
  const s2 = samplePlot((sq as { fn: (x: number) => number }).fn, -4, 4, -5, 5, 80);
  assert.equal(s2.slice(0, 40).every((p) => p === null), true, "racine d'un négatif : pas de point");
  assert.equal(s2.slice(41).every((p) => p !== null), true);
});

// ───────────────────────── Géographie, formes, tracés ─────────────────────────
test("le calibrage géographique est réversible et refuse les bornes incohérentes", () => {
  const geo = { north: 10, south: -10, west: 20, east: 40 };
  const view = { width: 800, height: 400 };
  assert.deepEqual(geoToScene(geo, view, 10, 20), [0, 0]);
  assert.deepEqual(geoToScene(geo, view, -10, 40), [800, 400]);
  assert.deepEqual(geoToScene(geo, view, 0, 30), [400, 200]);
  const [x, y] = geoToScene(geo, view, 3.25, 27.5);
  const back = sceneToGeo(geo, view, x, y);
  assert.ok(Math.abs(back.lat - 3.25) < 0.01 && Math.abs(back.lon - 27.5) < 0.01);
  assert.equal(isValidGeo({ north: 1, south: 2, west: 0, east: 1 }), false);
  assert.equal(isValidGeo({ north: 95, south: 0, west: 0, east: 1 }), false);
  assert.equal(isValidGeo({ north: 1, south: 0, west: 0, east: 1 }), true);
  assert.equal(sanitizeDrawingScene({ geo: { north: 0, south: 5, west: 0, east: 1 } }).geo, undefined);
});

const rect = (o: Record<string, unknown> = {}) => sanitizeShape({ kind: "rect", x: 10, y: 10, w: 100, h: 50, fill: "#dbeafe", ...o }, new Set())!;
test("sélection : une forme remplie se touche à l'intérieur, une forme creuse seulement sur son contour", () => {
  assert.equal(hitTestShape(rect(), 50, 30), true);
  assert.equal(hitTestShape(rect(), 500, 500), false);
  const hollow = rect({ fill: "none" });
  assert.equal(hitTestShape(hollow, 50, 30), false);
  assert.equal(hitTestShape(hollow, 10, 30), true);
  assert.equal(hitTestShape(hollow, 50, 11), true);
  const ell = sanitizeShape({ kind: "ellipse", x: 0, y: 0, w: 100, h: 50, fill: "#fff" }, new Set())!;
  assert.equal(hitTestShape(ell, 50, 25), true);
  assert.equal(hitTestShape(ell, 2, 2), false, "coin extérieur de l'ellipse");
  const line = sanitizeShape({ kind: "line", x1: 0, y1: 0, x2: 100, y2: 0 }, new Set())!;
  assert.equal(hitTestShape(line, 50, 3), true);
  assert.equal(hitTestShape(line, 50, 30), false);
  const tri = sanitizeShape({ kind: "polygon", points: [[0, 0], [100, 0], [50, 80]], fill: "#fff" }, new Set())!;
  assert.equal(hitTestShape(tri, 50, 20), true);
  assert.equal(hitTestShape(tri, 5, 70), false);
  const pin = sanitizeShape({ kind: "pin", x: 50, y: 60 }, new Set())!;
  assert.equal(hitTestShape(pin, 50, 40), true);
  assert.equal(hitTestShape(pin, 50, 100), false);
});

test("déplacement et redimensionnement conservent la forme (aller-retour exact)", () => {
  const shapes: DrawShape[] = [
    rect(), sanitizeShape({ kind: "ellipse", x: 5, y: 5, w: 40, h: 20 }, new Set())!, sanitizeShape({ kind: "arrow", x1: 0, y1: 0, x2: 30, y2: 40 }, new Set())!,
    sanitizeShape({ kind: "polygon", points: [[0, 0], [10, 0], [5, 9]] }, new Set())!, sanitizeShape({ kind: "text", x: 20, y: 30, text: "Abc", size: 20 }, new Set())!,
    sanitizeShape({ kind: "pin", x: 7, y: 8 }, new Set())!,
  ];
  for (const s of shapes) {
    assert.deepEqual(translateShape(translateShape(s, 13, -7), -13, 7), s, s.kind);
    const b = shapeBounds(s);
    assert.deepEqual(scaleShape(s, b, b), s, `identité ${s.kind}`);
    if (s.kind !== "text" && s.kind !== "pin") {
      const grown = shapeBounds(scaleShape(s, b, { x: b.x + 5, y: b.y + 5, w: b.w * 2 || 10, h: b.h * 2 || 10 }));
      assert.ok(Math.abs(grown.x - (b.x + 5)) < 0.02 && (b.w === 0 || Math.abs(grown.w - b.w * 2) < 0.05), s.kind);
    }
  }
  assert.ok(shapeBounds(scaleShape(shapes[4], shapeBounds(shapes[4]), { ...shapeBounds(shapes[4]), h: shapeBounds(shapes[4]).h * 2 })).h > shapeBounds(shapes[4]).h, "le texte grossit");
});

test("simplifyPath réduit un tracé sans perdre ses extrémités ni sa forme", () => {
  const line = Array.from({ length: 200 }, (_, i) => [i, i * 0.001] as [number, number]);
  const s = simplifyPath(line);
  assert.deepEqual(s[0], line[0]); assert.deepEqual(s[s.length - 1], line[199]);
  assert.ok(s.length <= 3);
  const zig = Array.from({ length: 50 }, (_, i) => [i, i % 2 ? 20 : 0] as [number, number]);
  assert.equal(simplifyPath(zig).length, 50, "un vrai zigzag est conservé");
  assert.equal(simplifyPath([[0, 0], [1, 1]]).length, 2);
});

test("vérification des légendes : position + déplacement comparés à la cible, selon la tolérance", () => {
  const sc = presetScene("labeling").scene;
  const answered = sc.shapes.filter((s) => s.answer);
  assert.equal(answered.length, 5);
  const rt = newDrawingRuntime(sc);
  assert.equal(checkPlacements(sc, rt).correct, 0);
  const first = answered[0], [ax, ay] = shapeAnchor(first);
  rt.offsets[first.id] = { x: first.answer!.x - ax + 10, y: first.answer!.y - ay - 10 };
  assert.equal(checkPlacements(sc, rt).results[first.id], true, "dans la tolérance");
  rt.offsets[first.id] = { x: first.answer!.x - ax + 60, y: first.answer!.y - ay };
  assert.equal(checkPlacements(sc, rt).results[first.id], false, "hors tolérance");
  const r = checkPlacements(sc, rt);
  assert.equal(r.total, 5);
});

// ───────────────────────── Préréglages et catalogue ─────────────────────────
test("les 18 préréglages donnent des scènes valides, stables, bien formées et dans leurs limites", () => {
  assert.equal(DRAWING_PRESETS.length, 18);
  for (const p of DRAWING_PRESETS) {
    const r = presetScene(p);
    assert.deepEqual(sanitizeDrawingScene(r.scene), r.scene, `${p} : stable à la resanitisation`);
    assert.ok(r.width >= 100 && r.height >= 24, p);
    const ids = r.scene.shapes.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, `${p} : identifiants uniques`);
    const svg = drawingToSvg(r.scene, { id: p, pixelSize: { width: r.width, height: r.height } });
    assertWellFormed(svg);
    assertWellFormed(drawingToSvg(r.scene, { id: p, standalone: true, showAnswers: true }));
    assert.ok(r.text.length > 2, p);
  }
});

test("les préréglages portent les bons réglages : formes étirées sans cadre, zones avec cadre, exercices vérifiables", () => {
  for (const p of DRAWING_PRESETS.filter((x) => x.startsWith("shape-"))) {
    const r = presetScene(p);
    assert.equal(r.frame, false, p); assert.equal(r.scene.fit, "stretch", p); assert.equal(r.scene.background, "transparent", p);
    assert.equal(r.scene.shapes.length, 1, p);
  }
  assert.equal(presetScene("whiteboard").scene.interaction.freehand, true);
  assert.equal(presetScene("labeling").scene.interaction.check, true);
  assert.ok(presetScene("labeling").scene.shapes.filter((s) => s.draggable).every((s) => s.answer));
  assert.equal(presetScene("functions").scene.plot!.functions.length, 2);
  assert.ok(presetScene("functions").scene.plot!.functions.every((f) => compileExpression(f.expr).ok));
  assert.equal(presetScene("map").scene.shapes.filter((s) => s.kind === "pin").length, 3);
  assert.equal(presetScene("numberline").scene.shapes.filter((s) => s.kind === "text").length, 12);
});

test("le catalogue : la catégorie « Dessin & cartographie » a 18 entrées cohérentes avec les préréglages", () => {
  const items = COMPONENT_CATALOG.filter((c) => c.category === "Dessin & cartographie");
  assert.equal(items.length, 18);
  assert.deepEqual(items.map((c) => c.drawPreset).sort(), [...DRAWING_PRESETS].sort(), "chaque préréglage a une entrée et inversement");
  for (const c of items) {
    assert.equal(c.native, "drawing", c.id);
    assert.ok(c.id.startsWith("draw."), c.id);
    assert.equal(c.status, "ready");
    assert.ok(c.description.length >= 15 && c.description.length <= 120, c.id);
  }
  const outside = COMPONENT_CATALOG.filter((c) => c.category !== "Dessin & cartographie");
  assert.equal(outside.some((c) => c.native === "drawing" || c.drawPreset !== undefined), false, "aucun composant de dessin hors de la catégorie");
  const icons = new Map<string, string[]>();
  for (const c of COMPONENT_CATALOG) { const k = c.icon.replace(/\uFE0F/g, "").trim(); icons.set(k, [...(icons.get(k) ?? []), c.id]); }
  assert.deepEqual([...icons.values()].filter((ids) => ids.length > 1 && ids.some((i) => i.startsWith("draw."))), [], "icônes uniques");
  const order = [...new Set(COMPONENT_CATALOG.map((c) => c.category))];
  assert.equal(order[order.indexOf("Graphiques & visualisation") + 1], "Dessin & cartographie", "placée juste après les graphiques");
});

// ───────────────────────── Modèle projet ─────────────────────────
test("le type « drawing » est déclaré, nommé et réservé aux éditions Pro et Premium", () => {
  assert.ok((WIDGET_TYPES as readonly string[]).includes("drawing"));
  const w = createWidget("drawing", [], { width: 1000, height: 800 });
  assert.equal(w.type, "drawing"); assert.equal(w.text, "Zone de dessin"); assert.match(w.name, /^dessin/);
  assert.equal(defaultStyle("drawing").borderWidth, 1);
  const free = createEmptyProject("standalone"); free.edition = "free";
  assert.equal(canAddWidget(free, "drawing").ok, false);
  const pro = createEmptyProject("standalone"); pro.edition = "pro";
  assert.equal(canAddWidget(pro, "drawing").ok, true);
});

function reparse(widget: Record<string, unknown>) {
  const raw = JSON.parse(serializeProject(createEmptyProject("standalone")));
  raw.interfaces[0].widgets = [{ id: "d1", name: "dessin_1", text: "Zone de dessin", x: 10, y: 10, width: 560, height: 380, visible: true, locked: false, style: defaultStyle("drawing"), type: "drawing", ...widget }];
  const r = parseProject(raw);
  assert.equal(r.ok, true, r.ok ? "" : r.error);
  return (r as { ok: true; project: { widgets: Array<Record<string, unknown>> } }).project.widgets[0];
}
test("un projet enregistré conserve la scène du dessin à l'identique (aller-retour)", () => {
  const scene = presetScene("labeling").scene;
  assert.deepEqual(reparse({ drawing: scene }).drawing, scene);
  const withPlot = presetScene("functions").scene;
  assert.deepEqual(reparse({ drawing: withPlot }).drawing, withPlot);
});
test("un projet ancien ou malveillant est assaini à l'ouverture", () => {
  assert.deepEqual((reparse({}).drawing as DrawingScene).shapes, [], "dessin absent : scène vide");
  const hostile = reparse({ drawing: { shapes: [{ kind: "rect", x: 0, y: 0, w: 9, h: 9, stroke: '"><script>x</script>' }, { kind: "text", x: 0, y: 0, text: "<b>t</b>" }], image: "https://pirate.example/x.png", alt: "a".repeat(5000) } }).drawing as DrawingScene;
  assert.equal(hostile.image, undefined);
  assert.equal(hostile.shapes[0].stroke, "#1f2937");
  assert.ok((hostile.alt ?? "").length <= 300);
  assertWellFormed(drawingToSvg(hostile));
  const other = reparse({ type: "label", drawing: presetScene("map").scene });
  assert.equal(other.drawing, undefined, "un autre type de composant n'emporte pas de scène");
});

test("le dessin n'utilise ni eval, ni Function, ni window.prompt, ni stockage navigateur, ni requête réseau", () => {
  for (const f of ["../src/model/drawing.ts", "../src/model/drawing-render.ts", "../src/model/drawing-presets.ts", "../src/drawing-ui.ts", "../src/drawing-editor.ts"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(src, /\beval\s*\(|new Function|\bFunction\s*\(|window\.prompt|\bprompt\s*\(|\bconfirm\s*\(|localStorage|sessionStorage|\bfetch\s*\(|XMLHttpRequest|innerHTML\s*=\s*[^`'"\s(]*\+/, f);
  }
});
