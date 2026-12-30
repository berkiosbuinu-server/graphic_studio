// Préréglages des composants de dessin : une scène de départ par entrée du catalogue « Dessin & cartographie ».
// Les scènes sont construites en données brutes puis passées par sanitizeDrawingScene : elles respectent donc les mêmes règles
// que n'importe quel fichier projet.
import { blankDrawingScene, DEFAULT_PALETTE, sanitizeDrawingScene, type DrawingScene } from "./drawing.ts";

export const DRAWING_PRESETS = [
  "sketch", "whiteboard", "annotated", "labeling", "cartesian", "functions", "map", "grid-paper",
  "numberline", "timeline", "flowchart", "mindmap",
  "shape-rect", "shape-ellipse", "shape-line", "shape-arrow", "shape-triangle", "shape-star",
] as const;
export type DrawingPreset = (typeof DRAWING_PRESETS)[number];
export const isDrawingPreset = (v: unknown): v is DrawingPreset => (DRAWING_PRESETS as readonly unknown[]).includes(v);

export interface PresetResult {
  scene: DrawingScene;
  /** Taille initiale du composant (égale à celle de la scène : pas de bandes vides autour). */
  width: number; height: number;
  /** Texte du composant (nom accessible). */
  text: string;
  /** Cadre arrondi autour du composant (zones de travail) ou aucun (formes simples). */
  frame: boolean;
}

type Raw = Record<string, unknown>;
const INK = "#1f2937", BLUE = "#2563eb", RED = "#dc2626", GREEN = "#16a34a", ORANGE = "#ea580c", PURPLE = "#7c3aed", GRAY = "#64748b";

/** Fabrique de formes brutes avec identifiants successifs. */
function maker() {
  let n = 0;
  const id = () => `s${++n}`;
  return {
    rect: (x: number, y: number, w: number, h: number, o: Raw = {}): Raw => ({ id: id(), kind: "rect", x, y, w, h, ...o }),
    ellipse: (x: number, y: number, w: number, h: number, o: Raw = {}): Raw => ({ id: id(), kind: "ellipse", x, y, w, h, ...o }),
    line: (x1: number, y1: number, x2: number, y2: number, o: Raw = {}): Raw => ({ id: id(), kind: "line", x1, y1, x2, y2, ...o }),
    arrow: (x1: number, y1: number, x2: number, y2: number, o: Raw = {}): Raw => ({ id: id(), kind: "arrow", x1, y1, x2, y2, ...o }),
    poly: (kind: "polygon" | "polyline", points: Array<[number, number]>, o: Raw = {}): Raw => ({ id: id(), kind, points, ...o }),
    text: (x: number, y: number, text: string, o: Raw = {}): Raw => ({ id: id(), kind: "text", x, y, text, ...o }),
    /** Texte centré en (cx, cy) : la ligne de base est décalée pour que le centre visuel tombe sur cy. */
    label: (cx: number, cy: number, text: string, o: Raw = {}): Raw => {
      const size = typeof o.size === "number" ? o.size : 16;
      return { id: id(), kind: "text", x: cx, y: cy + size * 0.35, text, anchor: "middle", size, ...o };
    },
    pin: (x: number, y: number, label: string, o: Raw = {}): Raw => ({ id: id(), kind: "pin", x, y, label, ...o }),
  };
}

function build(width: number, height: number, text: string, frame: boolean, extra: Raw, shapes: Raw[]): PresetResult {
  const scene = sanitizeDrawingScene({ ...blankDrawingScene(), width, height, grid: { kind: "none", size: 20, color: "#e2e8f0", snap: false }, ...extra, shapes });
  return { scene, width, height, text, frame };
}

/** Cellule animale simplifiée, commune au schéma annoté et aux légendes à placer. */
function cellShapes(m: ReturnType<typeof maker>): Raw[] {
  return [
    m.ellipse(120, 50, 400, 300, { fill: "#dcfce7", stroke: GREEN, strokeWidth: 3, tip: "Membrane : l'enveloppe de la cellule." }),
    m.ellipse(258, 144, 124, 112, { fill: "#bbf7d0", stroke: "#15803d", strokeWidth: 2, tip: "Noyau : il contient l'ADN." }),
    m.ellipse(302, 182, 36, 36, { fill: "#15803d", stroke: "none", tip: "Nucléole : fabrique les ribosomes." }),
    m.ellipse(180, 136, 60, 28, { fill: "#fed7aa", stroke: ORANGE, strokeWidth: 2, tip: "Mitochondrie : produit l'énergie de la cellule." }),
    m.ellipse(400, 251, 60, 28, { fill: "#fed7aa", stroke: ORANGE, strokeWidth: 2, tip: "Mitochondrie : produit l'énergie de la cellule." }),
    m.ellipse(400, 120, 80, 60, { fill: "#bfdbfe", stroke: BLUE, strokeWidth: 2, tip: "Vacuole : stocke de l'eau et des réserves." }),
  ];
}

function star(): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 === 0 ? 47 : 19;
    pts.push([Math.round((50 + r * Math.cos(a)) * 100) / 100, Math.round((50 + r * Math.sin(a)) * 100) / 100]);
  }
  return pts;
}

export function presetScene(preset: DrawingPreset): PresetResult {
  const m = maker();
  switch (preset) {
    case "sketch":
      return build(560, 380, "Zone de dessin", true, { grid: { kind: "square", size: 20, color: "#e2e8f0", snap: true } }, []);
    case "whiteboard":
      return build(640, 400, "Tableau blanc", true, {
        interaction: { freehand: true, penColor: DEFAULT_PALETTE[0], penWidth: 4, palette: [...DEFAULT_PALETTE], check: false },
        alt: "Tableau blanc : dessinez à main levée avec la souris ou le doigt.",
      }, []);
    case "annotated": {
      const cell = cellShapes(m);
      const lab = (x: number, y: number, t: string, anchor = "start") => m.text(x, y, t, { size: 16, bold: true, anchor, fill: INK });
      const lead = (x1: number, y1: number, x2: number, y2: number) => m.line(x1, y1, x2, y2, { stroke: GRAY, strokeWidth: 1.5 });
      return build(640, 420, "Schéma annoté : la cellule", true, { background: "#f8fafc", alt: "Schéma d'une cellule : membrane, noyau, nucléole, mitochondrie et vacuole." }, [
        ...cell,
        lead(104, 74, 156, 114), lab(24, 70, "Membrane"),
        lead(320, 40, 320, 144), lab(320, 30, "Noyau", "middle"),
        lead(538, 200, 336, 200), lab(546, 206, "Nucléole"),
        lead(142, 150, 182, 150), lab(12, 156, "Mitochondrie"),
        lead(536, 104, 474, 138), lab(542, 100, "Vacuole"),
      ]);
    }
    case "labeling": {
      const cell = cellShapes(m);
      const chip = (x: number, t: string, ax: number, ay: number) => m.text(x, 396, t, {
        size: 16, bold: true, bg: "#fef3c7", stroke: "#f59e0b", strokeWidth: 1.5, draggable: true, answer: { x: ax, y: ay, tol: 34 }, tip: "Glissez cette étiquette sur le bon élément.",
      });
      return build(640, 420, "Légendes à placer : la cellule", true, {
        background: "#f8fafc",
        interaction: { freehand: false, penColor: DEFAULT_PALETTE[0], penWidth: 3, palette: [...DEFAULT_PALETTE], check: true },
        alt: "Exercice : glisser les étiquettes Membrane, Noyau, Nucléole, Mitochondrie et Vacuole sur le schéma d'une cellule.",
      }, [...cell, chip(30, "Membrane", 150, 112), chip(150, "Noyau", 320, 125), chip(250, "Nucléole", 320, 200), chip(370, "Mitochondrie", 210, 150), chip(525, "Vacuole", 440, 150)]);
    }
    case "cartesian":
      return build(480, 360, "Repère cartésien", true, {
        plot: { xmin: -10, xmax: 10, ymin: -7, ymax: 7, xstep: 2, ystep: 1, axes: true, grid: true, labels: true, xLabel: "x", yLabel: "y", functions: [], points: [{ x: 3, y: 4, label: "A", color: RED }, { x: -4, y: -2, label: "B", color: BLUE }] },
      }, []);
    case "functions":
      return build(520, 360, "Traceur de fonctions", true, {
        plot: {
          xmin: -8, xmax: 8, ymin: -5, ymax: 5, xstep: 2, ystep: 1, axes: true, grid: true, labels: true, xLabel: "x", yLabel: "y",
          functions: [{ expr: "x^2/4 - 2", color: BLUE, width: 2.5 }, { expr: "2*sin(x)", color: RED, width: 2.5 }], points: [],
        },
      }, []);
    case "map":
      return build(640, 420, "Carte à repères", true, { background: "#bfdbfe", alt: "Carte schématique avec trois repères : l'école, le marché et la gare." }, [
        m.poly("polygon", [[40, 60], [200, 30], [380, 50], [520, 40], [610, 110], [600, 260], [540, 380], [380, 400], [220, 380], [90, 330], [30, 200]], { fill: "#dcfce7", stroke: "#86efac", strokeWidth: 3 }),
        m.ellipse(250, 150, 110, 70, { fill: "#93c5fd", stroke: "#60a5fa", strokeWidth: 3, tip: "Lac" }),
        m.poly("polyline", [[305, 220], [312, 270], [290, 320], [302, 370], [310, 405]], { stroke: "#3b82f6", strokeWidth: 5, tip: "Rivière" }),
        m.poly("polyline", [[70, 150], [170, 190], [260, 262], [400, 280], [520, 230]], { stroke: "#a16207", strokeWidth: 3, dash: "dashed", tip: "Route" }),
        m.pin(170, 190, "École", { fill: RED, tip: "Point de départ" }),
        m.pin(400, 280, "Marché", { fill: BLUE }),
        m.pin(520, 230, "Gare", { fill: GREEN }),
        m.arrow(580, 96, 580, 46, { stroke: INK, strokeWidth: 3 }), m.text(580, 36, "N", { size: 18, bold: true, anchor: "middle", fill: INK }),
        m.line(40, 392, 140, 392, { stroke: INK, strokeWidth: 3 }), m.line(40, 384, 40, 400, { stroke: INK, strokeWidth: 2 }), m.line(140, 384, 140, 400, { stroke: INK, strokeWidth: 2 }),
        m.text(90, 378, "Échelle", { size: 13, anchor: "middle", fill: INK, bold: true }),
      ]);
    case "grid-paper":
      return build(560, 380, "Papier quadrillé", true, { grid: { kind: "square", size: 20, color: "#93c5fd", snap: true } }, []);
    case "numberline": {
      const shapes: Raw[] = [m.arrow(320, 70, 616, 70, { stroke: INK, strokeWidth: 2.5 }), m.arrow(320, 70, 24, 70, { stroke: INK, strokeWidth: 2.5 })];
      for (let v = -5; v <= 5; v++) {
        const x = 320 + v * 50;
        shapes.push(m.line(x, v === 0 ? 58 : 62, x, v === 0 ? 82 : 78, { stroke: INK, strokeWidth: v === 0 ? 3 : 2 }), m.text(x, 104, String(v), { size: v === 0 ? 16 : 14, bold: v === 0, anchor: "middle", fill: INK }));
      }
      shapes.push(m.ellipse(413, 63, 14, 14, { fill: RED, stroke: "#ffffff", strokeWidth: 2, tip: "Point A d'abscisse 2" }), m.text(420, 46, "A", { size: 16, bold: true, anchor: "middle", fill: RED }));
      return build(640, 140, "Droite numérique", true, { alt: "Droite numérique graduée de -5 à 5 avec le point A en 2." }, shapes);
    }
    case "timeline": {
      const shapes: Raw[] = [m.arrow(24, 110, 700, 110, { stroke: GRAY, strokeWidth: 4 })];
      const colors = [BLUE, GREEN, ORANGE, PURPLE, RED];
      [90, 230, 370, 510, 650].forEach((x, i) => {
        const up = i % 2 === 0;
        shapes.push(
          m.line(x, up ? 100 : 120, x, up ? 84 : 136, { stroke: colors[i], strokeWidth: 2 }),
          m.ellipse(x - 9, 101, 18, 18, { fill: colors[i], stroke: "#ffffff", strokeWidth: 3 }),
          m.text(x, up ? 62 : 156, String(2021 + i), { size: 18, bold: true, anchor: "middle", fill: colors[i] }),
          m.text(x, up ? 42 : 178, `Étape ${i + 1}`, { size: 14, anchor: "middle", fill: INK }),
        );
      });
      return build(720, 220, "Frise chronologique", true, { alt: "Frise chronologique de cinq étapes, de 2021 à 2025." }, shapes);
    }
    case "flowchart": {
      const box = (x: number, y: number, w: number, h: number, fill: string, stroke: string, t: string, kind: "rect" | "ellipse") =>
        [kind === "rect" ? m.rect(x, y, w, h, { r: 8, fill, stroke, strokeWidth: 2 }) : m.ellipse(x, y, w, h, { fill, stroke, strokeWidth: 2 }), m.label(x + w / 2, y + h / 2, t, { size: 16, bold: true, fill: INK })];
      return build(640, 300, "Diagramme de flux", true, { alt: "Diagramme de flux : Début, Étape 1, Condition, Étape 2 ou Fin." }, [
        ...box(20, 110, 100, 50, "#dcfce7", GREEN, "Début", "ellipse"),
        m.arrow(120, 135, 170, 135, { stroke: INK, strokeWidth: 2 }),
        ...box(170, 105, 120, 60, "#dbeafe", BLUE, "Étape 1", "rect"),
        m.arrow(290, 135, 340, 135, { stroke: INK, strokeWidth: 2 }),
        m.poly("polygon", [[410, 85], [480, 135], [410, 185], [340, 135]], { fill: "#fef3c7", stroke: "#d97706", strokeWidth: 2 }),
        m.label(410, 135, "Condition ?", { size: 14, bold: true, fill: INK }),
        m.arrow(480, 135, 530, 135, { stroke: INK, strokeWidth: 2 }), m.text(505, 124, "Oui", { size: 13, anchor: "middle", fill: INK }),
        ...box(530, 105, 100, 60, "#dbeafe", BLUE, "Étape 2", "rect"),
        m.arrow(410, 185, 410, 235, { stroke: INK, strokeWidth: 2 }), m.text(424, 214, "Non", { size: 13, fill: INK }),
        ...box(360, 235, 100, 50, "#fee2e2", RED, "Fin", "ellipse"),
      ]);
    }
    case "mindmap": {
      const node = (x: number, y: number, fill: string, stroke: string, t: string) => [m.rect(x, y, 150, 44, { r: 10, fill, stroke, strokeWidth: 2 }), m.label(x + 75, y + 22, t, { size: 16, bold: true, fill: INK })];
      return build(640, 400, "Carte mentale", true, { alt: "Carte mentale : une idée centrale reliée à quatre idées." }, [
        m.line(255, 178, 190, 72, { stroke: BLUE, strokeWidth: 3 }), m.line(385, 178, 450, 72, { stroke: GREEN, strokeWidth: 3 }),
        m.line(255, 222, 190, 328, { stroke: "#db2777", strokeWidth: 3 }), m.line(385, 222, 450, 328, { stroke: PURPLE, strokeWidth: 3 }),
        m.ellipse(240, 170, 160, 60, { fill: "#fde68a", stroke: "#d97706", strokeWidth: 3 }), m.label(320, 200, "Idée centrale", { size: 17, bold: true, fill: INK }),
        ...node(40, 40, "#dbeafe", BLUE, "Idée 1"), ...node(450, 40, "#dcfce7", GREEN, "Idée 2"),
        ...node(40, 316, "#fce7f3", "#db2777", "Idée 3"), ...node(450, 316, "#ede9fe", PURPLE, "Idée 4"),
      ]);
    }
    case "shape-rect":
      return shape(160, 100, [m.rect(3, 3, 94, 94, { r: 6, fill: "#dbeafe", stroke: BLUE, strokeWidth: 3 })], "Rectangle");
    case "shape-ellipse":
      return shape(160, 100, [m.ellipse(3, 3, 94, 94, { fill: "#dcfce7", stroke: GREEN, strokeWidth: 3 })], "Ellipse");
    case "shape-line":
      return shape(220, 24, [m.line(2, 50, 98, 50, { stroke: "#334155", strokeWidth: 4 })], "Ligne");
    case "shape-arrow":
      return shape(220, 40, [m.arrow(2, 50, 98, 50, { stroke: "#334155", strokeWidth: 4 })], "Flèche");
    case "shape-triangle":
      return shape(120, 110, [m.poly("polygon", [[50, 5], [95, 95], [5, 95]], { fill: "#fed7aa", stroke: ORANGE, strokeWidth: 3 })], "Triangle");
    case "shape-star":
      return shape(120, 120, [m.poly("polygon", star(), { fill: "#fef08a", stroke: "#ca8a04", strokeWidth: 3 })], "Étoile");
  }
}

/** Forme simple : repère 100 × 100 étiré sur tout le composant, sans fond ni cadre. */
function shape(width: number, height: number, shapes: Raw[], text: string): PresetResult {
  return { scene: sanitizeDrawingScene({ ...blankDrawingScene(), width: 100, height: 100, fit: "stretch", background: "transparent", grid: { kind: "none", size: 20, color: "#e2e8f0", snap: false }, shapes }), width, height, text, frame: false };
}
