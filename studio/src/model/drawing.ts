// Composants de dessin — noyau pur (sans DOM, sans accès disque).
// Une « scène » décrit un dessin vectoriel : formes, grille, repère cartésien (fonctions y = f(x)), calibrage géographique.
// Tout ce qui vient d'un fichier projet est ASSAINI ici (couleurs, nombres, textes, images) avant d'atteindre le SVG :
// le rendu (drawing-render.ts) ne reçoit jamais de valeur brute.

export type Point = [number, number];
export interface Rect { x: number; y: number; w: number; h: number }

export const DRAWING_LIMITS = {
  minView: 100, maxView: 4000, maxShapes: 500, maxPoints: 1500, maxText: 300, maxTip: 300,
  maxFunctions: 8, maxPlotPoints: 100, maxExpression: 200, maxPalette: 8, coord: 100000,
} as const;

export const SHAPE_KINDS = ["rect", "ellipse", "line", "arrow", "polygon", "polyline", "path", "text", "pin"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];
export const GRID_KINDS = ["none", "square", "dots", "seyes", "millimeter"] as const;
export type GridKind = (typeof GRID_KINDS)[number];
export const DASH_STYLES = ["solid", "dashed", "dotted"] as const;
export type DashStyle = (typeof DASH_STYLES)[number];
export const DRAWING_IMAGE_FITS = ["contain", "cover", "fill"] as const;
export type DrawingImageFit = (typeof DRAWING_IMAGE_FITS)[number];

export interface ShapeAnswer { x: number; y: number; tol?: number }
interface ShapeBase {
  id: string;
  stroke: string; fill: string; strokeWidth: number;
  dash?: Exclude<DashStyle, "solid">;
  opacity?: number;
  /** Info-bulle (texte alternatif au survol). */
  tip?: string;
  /** Déplaçable par la personne qui utilise l'application (aperçu). */
  draggable?: boolean;
  /** Position attendue du centre de la forme (mode « Vérifier »). */
  answer?: ShapeAnswer;
}
export interface RectShape extends ShapeBase { kind: "rect"; x: number; y: number; w: number; h: number; r?: number }
export interface EllipseShape extends ShapeBase { kind: "ellipse"; x: number; y: number; w: number; h: number }
export interface LineShape extends ShapeBase { kind: "line" | "arrow"; x1: number; y1: number; x2: number; y2: number }
export interface PolyShape extends ShapeBase { kind: "polygon" | "polyline" | "path"; points: Point[] }
export interface TextShape extends ShapeBase { kind: "text"; x: number; y: number; text: string; size: number; anchor: "start" | "middle" | "end"; bold?: boolean; bg?: string }
export interface PinShape extends ShapeBase { kind: "pin"; x: number; y: number; label?: string }
export type DrawShape = RectShape | EllipseShape | LineShape | PolyShape | TextShape | PinShape;

export interface GridSettings { kind: GridKind; size: number; color: string; snap: boolean }
export interface PlotFunction { expr: string; color: string; width: number; label?: string }
export interface PlotPoint { x: number; y: number; label?: string; color: string }
export interface PlotSettings {
  xmin: number; xmax: number; ymin: number; ymax: number; xstep: number; ystep: number;
  axes: boolean; grid: boolean; labels: boolean; xLabel?: string; yLabel?: string;
  functions: PlotFunction[]; points: PlotPoint[];
}
export interface GeoBounds { north: number; south: number; west: number; east: number }
export interface DrawingInteraction { freehand: boolean; penColor: string; penWidth: number; palette: string[]; check: boolean }
export interface DrawingScene {
  version: 1;
  width: number; height: number;
  /** « meet » : proportions conservées ; « stretch » : le dessin remplit le cadre (formes simples, sans texte). */
  fit: "meet" | "stretch";
  background: string;
  image?: string; imageFit?: DrawingImageFit; imageOpacity?: number;
  grid: GridSettings;
  plot?: PlotSettings;
  geo?: GeoBounds;
  interaction: DrawingInteraction;
  alt?: string;
  shapes: DrawShape[];
}

// ───────────────────────── Outils d'assainissement ─────────────────────────
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const clampNumber = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
export const round2 = (v: number): number => Math.round(v * 100) / 100;

/** Couleur « #rrggbb » (les formes courtes #rgb sont étendues) ; « none » / « transparent » si autorisé ; sinon le repli. */
export function normalizeDrawingColor(v: unknown, fallback: string, allowNone = true): string {
  if (typeof v !== "string") return fallback;
  const s = v.trim().toLowerCase();
  if (allowNone && (s === "none" || s === "transparent")) return "none";
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (!m) return fallback;
  return s.length === 4 ? `#${[...m[1]].map((c) => c + c).join("")}` : s;
}
/** Fond de la scène : « #rrggbb » ou « transparent ». */
function backgroundColor(v: unknown, fallback: string): string {
  const c = normalizeDrawingColor(v, fallback);
  return c === "none" ? "transparent" : c;
}
function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F\u2028\u2029]/g, "").slice(0, max);
}
/** Image de fond : data URI raster uniquement (jamais de SVG, qui peut contenir du script, ni d'adresse distante). */
export const DRAWING_IMAGE_MAX_CHARS = 8_000_000;
export function isDrawingImageSource(v: unknown): v is string {
  return typeof v === "string" && v.length <= DRAWING_IMAGE_MAX_CHARS && /^data:image\/(png|jpeg|gif|webp|bmp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(v);
}
const coord = (v: unknown, fallback = 0): number => clampNumber(v, -DRAWING_LIMITS.coord, DRAWING_LIMITS.coord, fallback);
function sanitizePoints(raw: unknown, min: number): Point[] {
  if (!Array.isArray(raw)) return [];
  const out: Point[] = [];
  for (const p of raw) {
    if (out.length >= DRAWING_LIMITS.maxPoints) break;
    if (Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number" && Number.isFinite(p[0]) && Number.isFinite(p[1])) out.push([round2(coord(p[0])), round2(coord(p[1]))]);
  }
  return out.length >= min ? out : [];
}

/** Prochain identifiant libre (« s1 », « s2 »…) pour une nouvelle forme. */
export function nextShapeId(shapes: readonly { id: string }[]): string {
  const used = new Set(shapes.map((s) => s.id));
  let n = shapes.length + 1;
  while (used.has(`s${n}`)) n++;
  return `s${n}`;
}

export const DEFAULT_PALETTE = ["#111827", "#2563eb", "#dc2626", "#16a34a", "#ea580c", "#7c3aed"] as const;

export function sanitizeShape(raw: unknown, taken: Set<string>): DrawShape | null {
  if (!isRec(raw) || !(SHAPE_KINDS as readonly unknown[]).includes(raw.kind)) return null;
  const kind = raw.kind as ShapeKind;
  let id = typeof raw.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(raw.id) ? raw.id : "";
  if (!id || taken.has(id)) { let n = taken.size + 1; while (taken.has(`s${n}`)) n++; id = `s${n}`; }
  taken.add(id);
  const isText = kind === "text";
  const base: ShapeBase = {
    id,
    stroke: normalizeDrawingColor(raw.stroke, isText ? "none" : "#1f2937"),
    fill: normalizeDrawingColor(raw.fill, isText ? "#111827" : "none"),
    strokeWidth: round2(clampNumber(raw.strokeWidth, 0, 40, isText ? 1 : 2)),
  };
  if (raw.dash === "dashed" || raw.dash === "dotted") base.dash = raw.dash;
  const opacity = clampNumber(raw.opacity, 0.05, 1, 1);
  if (opacity < 1) base.opacity = round2(opacity);
  const tip = cleanText(raw.tip, DRAWING_LIMITS.maxTip).replace(/\s+/g, " ").trim();
  if (tip) base.tip = tip;
  if (raw.draggable === true) base.draggable = true;
  if (isRec(raw.answer) && typeof raw.answer.x === "number" && typeof raw.answer.y === "number" && Number.isFinite(raw.answer.x) && Number.isFinite(raw.answer.y)) {
    base.answer = { x: round2(coord(raw.answer.x)), y: round2(coord(raw.answer.y)) };
    if (typeof raw.answer.tol === "number" && Number.isFinite(raw.answer.tol)) base.answer.tol = round2(clampNumber(raw.answer.tol, 4, 400, 30));
  }
  switch (kind) {
    case "rect": case "ellipse": {
      const x1 = coord(raw.x), y1 = coord(raw.y);
      const x2 = x1 + coord(raw.w), y2 = y1 + coord(raw.h);
      const shape = { ...base, kind, x: round2(Math.min(x1, x2)), y: round2(Math.min(y1, y2)), w: round2(Math.abs(x2 - x1)), h: round2(Math.abs(y2 - y1)) };
      if (kind === "rect") return { ...shape, kind: "rect", ...(typeof raw.r === "number" && raw.r > 0 ? { r: round2(clampNumber(raw.r, 0, 1000, 0)) } : {}) };
      return { ...shape, kind: "ellipse" };
    }
    case "line": case "arrow":
      return { ...base, kind, x1: round2(coord(raw.x1)), y1: round2(coord(raw.y1)), x2: round2(coord(raw.x2)), y2: round2(coord(raw.y2)) };
    case "polygon": case "polyline": case "path": {
      const points = sanitizePoints(raw.points, kind === "polygon" ? 3 : 2);
      return points.length ? { ...base, kind, points } : null;
    }
    case "text": {
      const text = cleanText(raw.text, DRAWING_LIMITS.maxText);
      if (!text.trim()) return null;
      const bg = normalizeDrawingColor(raw.bg, "", true);
      return {
        ...base, kind, x: round2(coord(raw.x)), y: round2(coord(raw.y)), text,
        size: round2(clampNumber(raw.size, 6, 200, 16)),
        anchor: raw.anchor === "middle" || raw.anchor === "end" ? raw.anchor : "start",
        ...(raw.bold === true ? { bold: true } : {}),
        ...(bg && bg !== "none" ? { bg } : {}),
      };
    }
    case "pin": {
      const label = cleanText(raw.label, 80).replace(/\s+/g, " ").trim();
      return { ...base, kind, x: round2(coord(raw.x)), y: round2(coord(raw.y)), ...(label ? { label } : {}), fill: normalizeDrawingColor(raw.fill, "#dc2626", false), stroke: normalizeDrawingColor(raw.stroke, "#ffffff", false) };
    }
  }
}

function sanitizePlot(raw: unknown): PlotSettings | undefined {
  if (!isRec(raw)) return undefined;
  let xmin = clampNumber(raw.xmin, -1e9, 1e9, -10), xmax = clampNumber(raw.xmax, -1e9, 1e9, 10);
  let ymin = clampNumber(raw.ymin, -1e9, 1e9, -6), ymax = clampNumber(raw.ymax, -1e9, 1e9, 6);
  if (xmax - xmin < 1e-6) { xmin = -10; xmax = 10; }
  if (ymax - ymin < 1e-6) { ymin = -6; ymax = 6; }
  const functions: PlotFunction[] = [];
  if (Array.isArray(raw.functions)) {
    for (const f of raw.functions) {
      if (functions.length >= DRAWING_LIMITS.maxFunctions || !isRec(f) || typeof f.expr !== "string") continue;
      const expr = cleanText(f.expr, DRAWING_LIMITS.maxExpression).replace(/\n/g, " ").trim();
      if (!expr) continue;
      const label = cleanText(f.label, 60).replace(/\s+/g, " ").trim();
      functions.push({ expr, color: normalizeDrawingColor(f.color, "#2563eb", false), width: round2(clampNumber(f.width, 0.5, 12, 2.5)), ...(label ? { label } : {}) });
    }
  }
  const points: PlotPoint[] = [];
  if (Array.isArray(raw.points)) {
    for (const p of raw.points) {
      if (points.length >= DRAWING_LIMITS.maxPlotPoints || !isRec(p) || typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const label = cleanText(p.label, 40).replace(/\s+/g, " ").trim();
      points.push({ x: clampNumber(p.x, -1e9, 1e9, 0), y: clampNumber(p.y, -1e9, 1e9, 0), color: normalizeDrawingColor(p.color, "#dc2626", false), ...(label ? { label } : {}) });
    }
  }
  const xLabel = cleanText(raw.xLabel, 30).trim(), yLabel = cleanText(raw.yLabel, 30).trim();
  return {
    xmin, xmax, ymin, ymax,
    xstep: clampNumber(raw.xstep, 1e-6, 1e9, 1), ystep: clampNumber(raw.ystep, 1e-6, 1e9, 1),
    axes: raw.axes !== false, grid: raw.grid !== false, labels: raw.labels !== false,
    ...(xLabel ? { xLabel } : {}), ...(yLabel ? { yLabel } : {}),
    functions, points,
  };
}

export function isValidGeo(g: unknown): g is GeoBounds {
  return isRec(g) && [g.north, g.south, g.west, g.east].every((n) => typeof n === "number" && Number.isFinite(n))
    && (g.north as number) > (g.south as number) && (g.east as number) > (g.west as number)
    && (g.north as number) <= 90 && (g.south as number) >= -90 && (g.east as number) <= 180 && (g.west as number) >= -180;
}

export function blankDrawingScene(): DrawingScene {
  return {
    version: 1, width: 560, height: 380, fit: "meet", background: "#ffffff",
    grid: { kind: "square", size: 20, color: "#e2e8f0", snap: true },
    interaction: { freehand: false, penColor: DEFAULT_PALETTE[0], penWidth: 3, palette: [...DEFAULT_PALETTE], check: false },
    shapes: [],
  };
}

/** Normalise une scène lue d'un fichier ou produite par l'éditeur. Une valeur invalide donne une scène vide, jamais une erreur. */
export function sanitizeDrawingScene(raw: unknown): DrawingScene {
  const d = blankDrawingScene();
  if (!isRec(raw)) return d;
  const taken = new Set<string>();
  const shapes: DrawShape[] = [];
  if (Array.isArray(raw.shapes)) {
    for (const item of raw.shapes) {
      if (shapes.length >= DRAWING_LIMITS.maxShapes) break;
      const s = sanitizeShape(item, taken);
      if (s) shapes.push(s);
    }
  }
  const g = isRec(raw.grid) ? raw.grid : {};
  const i = isRec(raw.interaction) ? raw.interaction : {};
  const palette = Array.isArray(i.palette) ? [...new Set(i.palette.map((c) => normalizeDrawingColor(c, "", false)).filter(Boolean))].slice(0, DRAWING_LIMITS.maxPalette) : [];
  const alt = cleanText(raw.alt, 300).replace(/\s+/g, " ").trim();
  const plot = sanitizePlot(raw.plot);
  const scene: DrawingScene = {
    version: 1,
    width: Math.round(clampNumber(raw.width, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView, d.width)),
    height: Math.round(clampNumber(raw.height, DRAWING_LIMITS.minView, DRAWING_LIMITS.maxView, d.height)),
    fit: raw.fit === "stretch" ? "stretch" : "meet",
    background: backgroundColor(raw.background, d.background),
    grid: {
      kind: (GRID_KINDS as readonly unknown[]).includes(g.kind) ? (g.kind as GridKind) : "none",
      size: round2(clampNumber(g.size, 4, 1000, 20)),
      color: normalizeDrawingColor(g.color, "#e2e8f0", false),
      snap: g.snap === true,
    },
    interaction: {
      freehand: i.freehand === true,
      penColor: normalizeDrawingColor(i.penColor, DEFAULT_PALETTE[0], false),
      penWidth: round2(clampNumber(i.penWidth, 1, 30, 3)),
      palette: palette.length ? palette : [...DEFAULT_PALETTE],
      check: i.check === true,
    },
    shapes,
  };
  if (isDrawingImageSource(raw.image)) {
    scene.image = raw.image;
    scene.imageFit = (DRAWING_IMAGE_FITS as readonly unknown[]).includes(raw.imageFit) ? (raw.imageFit as DrawingImageFit) : "contain";
    const op = clampNumber(raw.imageOpacity, 0.05, 1, 1);
    if (op < 1) scene.imageOpacity = round2(op);
  }
  if (plot) scene.plot = plot;
  if (isValidGeo(raw.geo)) scene.geo = { north: raw.geo.north, south: raw.geo.south, west: raw.geo.west, east: raw.geo.east };
  if (alt) scene.alt = alt;
  return scene;
}

// ───────────────────────── Géométrie des formes ─────────────────────────
const LINE_HEIGHT = 1.2;
export const textLines = (s: Pick<TextShape, "text">): string[] => s.text.split("\n");
/** Largeur estimée d'un texte (aucune mesure réelle n'est possible hors navigateur) : 0,60 × la taille par caractère, 0,66 en gras. */
export function textWidth(text: string, size: number, bold = false): number {
  return Math.max(0, ...text.split("\n").map((l) => [...l].length)) * size * (bold ? 0.66 : 0.6);
}
export function textBounds(s: TextShape): Rect {
  const w = textWidth(s.text, s.size, s.bold === true), lines = textLines(s).length;
  const pad = s.bg ? s.size * 0.3 : 0;
  const x = s.anchor === "middle" ? s.x - w / 2 : s.anchor === "end" ? s.x - w : s.x;
  return { x: x - pad, y: s.y - s.size * 0.95 - pad, w: w + pad * 2, h: s.size * LINE_HEIGHT * lines + pad * 2 - s.size * 0.2 };
}
export const PIN_HALF_WIDTH = 12;
export const PIN_HEIGHT = 34;

export function shapeBounds(s: DrawShape): Rect {
  switch (s.kind) {
    case "rect": case "ellipse": return { x: s.x, y: s.y, w: s.w, h: s.h };
    case "line": case "arrow": return { x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) };
    case "polygon": case "polyline": case "path": {
      const xs = s.points.map((p) => p[0]), ys = s.points.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    case "text": return textBounds(s);
    case "pin": return { x: s.x - PIN_HALF_WIDTH, y: s.y - PIN_HEIGHT, w: PIN_HALF_WIDTH * 2, h: PIN_HEIGHT };
  }
}
export function shapeAnchor(s: DrawShape): Point {
  const b = shapeBounds(s);
  return s.kind === "pin" ? [s.x, s.y] : [round2(b.x + b.w / 2), round2(b.y + b.h / 2)];
}
export function translateShape<T extends DrawShape>(s: T, dx: number, dy: number): T {
  switch (s.kind) {
    case "rect": case "ellipse": case "text": case "pin": return { ...s, x: round2(s.x + dx), y: round2(s.y + dy) };
    case "line": case "arrow": return { ...s, x1: round2(s.x1 + dx), y1: round2(s.y1 + dy), x2: round2(s.x2 + dx), y2: round2(s.y2 + dy) };
    case "polygon": case "polyline": case "path": return { ...s, points: s.points.map(([x, y]) => [round2(x + dx), round2(y + dy)] as Point) };
  }
}
/** Étire une forme du rectangle `from` vers le rectangle `to` (poignées de redimensionnement). */
export function scaleShape<T extends DrawShape>(s: T, from: Rect, to: Rect): T {
  const sx = from.w > 1e-6 ? to.w / from.w : 1, sy = from.h > 1e-6 ? to.h / from.h : 1;
  const mx = (x: number) => round2(to.x + (x - from.x) * sx), my = (y: number) => round2(to.y + (y - from.y) * sy);
  switch (s.kind) {
    case "rect": case "ellipse": return { ...s, x: mx(s.x), y: my(s.y), w: round2(Math.max(1, s.w * sx)), h: round2(Math.max(1, s.h * sy)) };
    case "line": case "arrow": return { ...s, x1: mx(s.x1), y1: my(s.y1), x2: mx(s.x2), y2: my(s.y2) };
    case "polygon": case "polyline": case "path": return { ...s, points: s.points.map(([x, y]) => [mx(x), my(y)] as Point) };
    case "text": return { ...s, x: mx(s.x), y: my(s.y), size: round2(clampNumber(s.size * Math.max(0.2, sy), 6, 200, s.size)) };
    case "pin": return { ...s, x: mx(s.x), y: my(s.y) };
  }
}
function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function insidePolygon(px: number, py: number, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Vrai si le point (px, py) touche la forme (à `tol` unités près). */
export function hitTestShape(s: DrawShape, px: number, py: number, tol = 6): boolean {
  const half = Math.max(tol, s.strokeWidth / 2 + 2);
  switch (s.kind) {
    case "rect": {
      if (s.fill !== "none") return px >= s.x - half && px <= s.x + s.w + half && py >= s.y - half && py <= s.y + s.h + half;
      const dx = Math.max(s.x - px, 0, px - (s.x + s.w)), dy = Math.max(s.y - py, 0, py - (s.y + s.h));
      const outside = Math.hypot(dx, dy);
      if (outside > 0) return outside <= half; // près du bord, à l'extérieur
      return Math.min(px - s.x, s.x + s.w - px, py - s.y, s.y + s.h - py) <= half; // près du bord, à l'intérieur
    }
    case "ellipse": {
      const rx = s.w / 2, ry = s.h / 2, cx = s.x + rx, cy = s.y + ry;
      if (rx < 1e-6 || ry < 1e-6) return Math.hypot(px - cx, py - cy) <= half;
      const d = Math.hypot((px - cx) / (rx + half), (py - cy) / (ry + half));
      if (s.fill !== "none") return d <= 1;
      const dInner = Math.hypot((px - cx) / Math.max(1e-6, rx - half), (py - cy) / Math.max(1e-6, ry - half));
      return d <= 1 && dInner >= 1;
    }
    case "line": case "arrow": return distToSegment(px, py, s.x1, s.y1, s.x2, s.y2) <= half;
    case "polygon": {
      if (s.fill !== "none" && insidePolygon(px, py, s.points)) return true;
      for (let i = 0; i < s.points.length; i++) { const a = s.points[i], b = s.points[(i + 1) % s.points.length]; if (distToSegment(px, py, a[0], a[1], b[0], b[1]) <= half) return true; }
      return false;
    }
    case "polyline": case "path":
      for (let i = 0; i < s.points.length - 1; i++) { const a = s.points[i], b = s.points[i + 1]; if (distToSegment(px, py, a[0], a[1], b[0], b[1]) <= half) return true; }
      return false;
    case "text": { const b = textBounds(s); return px >= b.x - 2 && px <= b.x + b.w + 2 && py >= b.y - 2 && py <= b.y + b.h + 2; }
    case "pin": return px >= s.x - PIN_HALF_WIDTH - 2 && px <= s.x + PIN_HALF_WIDTH + 2 && py >= s.y - PIN_HEIGHT - 2 && py <= s.y + 2;
  }
}
/** Simplifie un tracé à main levée (Ramer–Douglas–Peucker) pour garder un fichier projet léger. */
export function simplifyPath(points: Point[], epsilon = 0.8): Point[] {
  if (points.length < 3) return points.slice();
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(points[i][0], points[i][1], points[a][0], points[a][1], points[b][0], points[b][1]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx >= 0 && maxD > epsilon) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}
export function snapValue(v: number, grid: number): number { return grid > 1 ? Math.round(v / grid) * grid : v; }

// ───────────────────────── Cartes : calibrage géographique ─────────────────────────
// Projection plate (équirectangulaire) : adaptée à une carte locale ou régionale dessinée dans cette projection.
export function geoToScene(g: GeoBounds, view: { width: number; height: number }, lat: number, lon: number): Point {
  return [round2(((lon - g.west) / (g.east - g.west)) * view.width), round2(((g.north - lat) / (g.north - g.south)) * view.height)];
}
export function sceneToGeo(g: GeoBounds, view: { width: number; height: number }, x: number, y: number): { lat: number; lon: number } {
  return { lat: Math.round((g.north - (y / view.height) * (g.north - g.south)) * 1e6) / 1e6, lon: Math.round((g.west + (x / view.width) * (g.east - g.west)) * 1e6) / 1e6 };
}

// ───────────────────────── Fonctions y = f(x) ─────────────────────────
// Évaluateur d'expressions SANS eval ni Function : analyse récursive vers des fermetures. Limites de taille et de profondeur.
type Node = (x: number) => number;
interface FnDef { min: number; max: number; fn: (...a: number[]) => number }
const MATH_FUNCTIONS: Record<string, FnDef> = {
  sin: { min: 1, max: 1, fn: Math.sin }, cos: { min: 1, max: 1, fn: Math.cos }, tan: { min: 1, max: 1, fn: Math.tan },
  asin: { min: 1, max: 1, fn: Math.asin }, acos: { min: 1, max: 1, fn: Math.acos }, atan: { min: 1, max: 1, fn: Math.atan },
  sinh: { min: 1, max: 1, fn: Math.sinh }, cosh: { min: 1, max: 1, fn: Math.cosh }, tanh: { min: 1, max: 1, fn: Math.tanh },
  sqrt: { min: 1, max: 1, fn: Math.sqrt }, racine: { min: 1, max: 1, fn: Math.sqrt }, cbrt: { min: 1, max: 1, fn: Math.cbrt },
  abs: { min: 1, max: 1, fn: Math.abs }, exp: { min: 1, max: 1, fn: Math.exp }, ln: { min: 1, max: 1, fn: Math.log },
  log: { min: 1, max: 2, fn: (a, b) => (b === undefined ? Math.log10(a) : Math.log(a) / Math.log(b)) },
  log10: { min: 1, max: 1, fn: Math.log10 }, log2: { min: 1, max: 1, fn: Math.log2 },
  floor: { min: 1, max: 1, fn: Math.floor }, ceil: { min: 1, max: 1, fn: Math.ceil }, round: { min: 1, max: 1, fn: Math.round }, sign: { min: 1, max: 1, fn: Math.sign },
  min: { min: 1, max: 8, fn: Math.min }, max: { min: 1, max: 8, fn: Math.max },
  pow: { min: 2, max: 2, fn: Math.pow }, atan2: { min: 2, max: 2, fn: Math.atan2 }, hypot: { min: 2, max: 2, fn: Math.hypot },
  mod: { min: 2, max: 2, fn: (a, b) => ((a % b) + b) % b },
};
const MATH_CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };

export class ExpressionError extends Error {
  constructor(message: string) { super(message); this.name = "ExpressionError"; }
}
type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " ") { i++; continue; }
    const num = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(src.slice(i));
    if (num) { toks.push({ t: "num", v: Number(num[0]) }); i += num[0].length; continue; }
    const id = /^[a-z_][a-z0-9_]*/.exec(src.slice(i));
    if (id) { toks.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
    if ("+-*/^%(),√".includes(c)) { toks.push({ t: "op", v: c }); i++; continue; }
    throw new ExpressionError(`Caractère non reconnu : « ${c} ».`);
  }
  if (toks.length > 400) throw new ExpressionError("Expression trop longue.");
  return toks;
}

function parseTokens(toks: Tok[]): Node {
  let pos = 0, depth = 0;
  const peek = () => toks[pos];
  const isOp = (v: string) => { const t = toks[pos]; return t?.t === "op" && t.v === v; };
  const enter = () => { if (++depth > 60) throw new ExpressionError("Expression trop imbriquée."); };
  const leave = () => { depth--; };
  const startsOperand = () => { const t = peek(); return !!t && (t.t === "num" || t.t === "id" || (t.t === "op" && (t.v === "(" || t.v === "√"))); };

  function expr(): Node {
    enter();
    let left = term();
    while (isOp("+") || isOp("-")) {
      const plus = (toks[pos++] as { v: string }).v === "+";
      const a = left, b = term();
      left = plus ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    leave();
    return left;
  }
  function term(): Node {
    let left = unary();
    for (;;) {
      if (isOp("*") || isOp("/") || isOp("%")) {
        const op = (toks[pos++] as { v: string }).v;
        const a = left, b = unary();
        left = op === "*" ? (x) => a(x) * b(x) : op === "/" ? (x) => a(x) / b(x) : (x) => { const d = b(x); return ((a(x) % d) + d) % d; };
      } else if (startsOperand()) { // multiplication implicite : 2x, 3(x+1), x(x-1), sin(x)cos(x)
        const a = left, b = unary();
        left = (x) => a(x) * b(x);
      } else return left;
    }
  }
  function unary(): Node {
    enter();
    let node: Node;
    if (isOp("-")) { pos++; const a = unary(); node = (x) => -a(x); }
    else if (isOp("+")) { pos++; node = unary(); }
    else node = power();
    leave();
    return node;
  }
  function power(): Node {
    const base = primary();
    if (isOp("^")) { pos++; const e = unary(); return (x) => Math.pow(base(x), e(x)); }
    return base;
  }
  function primary(): Node {
    enter();
    const t = toks[pos++];
    let node: Node;
    if (!t) throw new ExpressionError("Expression incomplète.");
    if (t.t === "num") { const v = t.v; node = () => v; }
    else if (t.t === "op" && t.v === "(") {
      const inner = expr();
      if (!isOp(")")) throw new ExpressionError("Parenthèse fermante manquante.");
      pos++; node = inner;
    } else if (t.t === "op" && t.v === "√") { const a = primary(); node = (x) => Math.sqrt(a(x)); }
    else if (t.t === "id") {
      const name = t.v;
      if (Object.hasOwn(MATH_FUNCTIONS, name) && isOp("(")) {
        pos++;
        const args: Node[] = [];
        if (!isOp(")")) { args.push(expr()); while (isOp(",")) { pos++; args.push(expr()); } }
        if (!isOp(")")) throw new ExpressionError("Parenthèse fermante manquante.");
        pos++;
        const def = MATH_FUNCTIONS[name];
        if (args.length < def.min || args.length > def.max) throw new ExpressionError(`« ${name} » attend ${def.min === def.max ? def.min : `${def.min} à ${def.max}`} argument(s).`);
        const fn = def.fn;
        node = args.length === 1 ? (() => { const a = args[0]; return (x: number) => fn(a(x)); })() : (x) => fn(...args.map((a) => a(x)));
      } else if (name === "x") node = (x) => x;
      else if (Object.hasOwn(MATH_CONSTANTS, name)) { const v = MATH_CONSTANTS[name]; node = () => v; }
      else if (Object.hasOwn(MATH_FUNCTIONS, name)) throw new ExpressionError(`« ${name} » doit être suivi de parenthèses : ${name}(…).`);
      else throw new ExpressionError(`Nom inconnu : « ${name} ». Seule la variable x est disponible.`);
    } else throw new ExpressionError(`Symbole inattendu : « ${t.v} ».`);
    leave();
    return node;
  }
  const root = expr();
  if (pos < toks.length) throw new ExpressionError(`Symbole inattendu : « ${(toks[pos] as { v: string | number }).v} ».`);
  return root;
}

function normalizeExpression(src: string): string {
  return src.toLowerCase()
    .replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/, "")
    .replace(/π/g, "pi").replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/\s+/g, " ").trim();
}
export type CompiledExpression = { ok: true; fn: (x: number) => number } | { ok: false; error: string };
/** Compile « x^2/4 - 1 », « 2sin(x) », « y = √x »… La virgule décimale française (0,5x) est acceptée si elle n'est pas un séparateur d'arguments. */
export function compileExpression(source: string): CompiledExpression {
  if (typeof source !== "string" || !source.trim()) return { ok: false, error: "Expression vide." };
  if (source.length > DRAWING_LIMITS.maxExpression) return { ok: false, error: "Expression trop longue." };
  const attempts = [normalizeExpression(source)];
  if (attempts[0].includes(",")) attempts.push(attempts[0].replace(/(\d),(\d)/g, "$1.$2"));
  let firstError = "";
  for (const attempt of attempts) {
    try { return { ok: true, fn: parseTokens(tokenize(attempt)) }; }
    catch (e) { if (!firstError) firstError = e instanceof ExpressionError ? e.message : "Expression invalide."; }
  }
  return { ok: false, error: firstError };
}

/** Échantillonne f sur [xmin, xmax] ; `null` marque une coupure (valeur non définie ou asymptote). */
export function samplePlot(fn: (x: number) => number, xmin: number, xmax: number, ymin: number, ymax: number, steps = 600): Array<Point | null> {
  const out: Array<Point | null> = [];
  const span = ymax - ymin;
  let prev: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const x = xmin + ((xmax - xmin) * i) / steps;
    let v: number;
    try { v = fn(x); } catch { v = NaN; }
    if (!Number.isFinite(v) || Math.abs(v) > 1e6) { out.push(null); prev = null; continue; }
    if (prev !== null && prev * v < 0 && Math.abs(v - prev) > span * 3) out.push(null); // asymptote (tan, 1/x…)
    out.push([x, v]);
    prev = v;
  }
  return out;
}

// ───────────────────────── État d'exécution (aperçu) ─────────────────────────
export interface DrawingRuntime {
  strokes: PolyShape[];
  offsets: Record<string, { x: number; y: number }>;
  checked: boolean;
  tool: "pen" | "eraser";
  penColor: string;
  penWidth: number;
}
export function newDrawingRuntime(scene: DrawingScene): DrawingRuntime {
  return { strokes: [], offsets: {}, checked: false, tool: "pen", penColor: scene.interaction.penColor, penWidth: scene.interaction.penWidth };
}
export interface PlacementReport { total: number; correct: number; results: Record<string, boolean> }
export const DEFAULT_ANSWER_TOLERANCE = 30;
/** Compare la position actuelle (position d'origine + déplacement) au centre attendu de chaque forme qui a une « cible ». */
export function checkPlacements(scene: DrawingScene, runtime: Pick<DrawingRuntime, "offsets">): PlacementReport {
  const results: Record<string, boolean> = {};
  let correct = 0;
  for (const s of scene.shapes) {
    if (!s.answer) continue;
    const [ax, ay] = shapeAnchor(s);
    const off = runtime.offsets[s.id] ?? { x: 0, y: 0 };
    const ok = Math.hypot(ax + off.x - s.answer.x, ay + off.y - s.answer.y) <= (s.answer.tol ?? DEFAULT_ANSWER_TOLERANCE);
    results[s.id] = ok;
    if (ok) correct++;
  }
  return { total: Object.keys(results).length, correct, results };
}
/** Résumé lisible pour les lecteurs d'écran quand aucun texte alternatif n'est fourni. */
export function describeDrawing(scene: DrawingScene): string {
  const count = (k: ShapeKind) => scene.shapes.filter((s) => s.kind === k).length;
  const parts: string[] = [];
  const pins = count("pin"), texts = count("text");
  const forms = scene.shapes.length - pins - texts;
  if (scene.plot) parts.push(`repère cartésien${scene.plot.functions.length ? ` avec ${scene.plot.functions.length} courbe(s)` : ""}`);
  if (forms) parts.push(`${forms} forme(s)`);
  if (texts) parts.push(`${texts} texte(s)`);
  if (pins) parts.push(`${pins} repère(s)`);
  const labels = scene.shapes.flatMap((s) => (s.kind === "text" ? [s.text.replace(/\n/g, " ")] : s.kind === "pin" && s.label ? [s.label] : [])).slice(0, 12);
  return `Dessin${parts.length ? ` : ${parts.join(", ")}` : " vide"}${labels.length ? `. Légendes : ${labels.join(", ")}` : ""}.`;
}
